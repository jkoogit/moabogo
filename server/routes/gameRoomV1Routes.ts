import crypto from 'crypto';
import type { Express, Request, RequestHandler, Response } from 'express';
import type { Pool } from 'pg';
import { requireAuth } from '../auth/authMiddleware';
import { getDbPool } from '../db/pool';
import {
  getActiveGameRoom,
  hashHostToken,
  purgeExpiredGameRooms,
  upsertGameRoom,
  type GameLiveType,
} from '../repositories/gameRoomRepository';
import {
  claimSeatAtomically,
  computeAuthoritativeLadder,
  computeAuthoritativeRoulette,
  GameSecurityError,
  verifyHostToken,
} from '../services/gameSecurityEngine';
import {
  asyncHandler,
  createRequireDbMiddleware,
  handleRouteError,
  resolveRequestUserId,
} from './routeHelpers';

export interface GameRoomRoutesOptions {
  resolvePool?: () => Pool | null;
}

export interface GameRoomRoutesHandle {
  closeAllStreams: () => void;
  stopCleanupTimer: () => void;
}

interface GameRoomState {
  roomId: string;
  gameType: GameLiveType;
  hostTabId: string;
  hostToken: string;
  hostTokenHash?: string;
  hostName: string;
  data: any;
  isClosed?: boolean;
  closedAt?: number;
  finalResult?: any;
  connectedTabs: Map<string, Response>;
  lastActive: number;
  createdAt: number;
}

function constantTimeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isHostTokenValid(room: GameRoomState, provided: unknown): boolean {
  if (typeof provided !== 'string' || !provided) {
    return false;
  }
  if (room.hostToken) {
    return constantTimeEqualStr(room.hostToken, provided);
  }
  if (!room.hostTokenHash) {
    return false;
  }
  return constantTimeEqualStr(hashHostToken(provided), room.hostTokenHash);
}

async function runMiddleware(
  req: Request,
  res: Response,
  middleware: RequestHandler,
): Promise<boolean> {
  await new Promise<void>((resolve, reject) => {
    middleware(req, res, (err?: unknown) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
  return !res.headersSent;
}

/**
 * 실시간 게스트 게임방(SSE)과 BKL-LAD-03 보안 영속 게임방 라우트를 단일 라우터로 통합 등록합니다.
 * - POST /api/v1/games/rooms:
 *   1) roomId 전달 시: 비로그인 게스트 실시간 방 생성/갱신 (200 OK)
 *   2) room_code 전달(또는 roomId 미포함) 시: 인증 회원 전용 BKL-LAD-03 영속 방 생성 (201 Created)
 */
export function registerGameRoomV1Routes(
  app: Express,
  options: GameRoomRoutesOptions = {},
): GameRoomRoutesHandle {
  const resolvePool = options.resolvePool ?? getDbPool;
  const requireDb = createRequireDbMiddleware(resolvePool);

  const GAME_ROOMS = new Map<string, GameRoomState>();
  const TAB_DISCONNECT_TIMERS = new Map<string, NodeJS.Timeout>();

  function persistRoomToDb(room: GameRoomState): void {
    const pool = resolvePool();
    if (!pool) return;
    const tokenHash =
      room.hostTokenHash ||
      (room.hostToken ? hashHostToken(room.hostToken) : '');
    if (!tokenHash) return;

    upsertGameRoom(pool, {
      roomCode: room.roomId,
      gameType: room.gameType,
      hostTokenHash: tokenHash,
      state: {
        hostTabId: room.hostTabId,
        hostName: room.hostName,
        isClosed: Boolean(room.isClosed),
        closedAt: room.closedAt,
        finalResult: room.finalResult,
        data: (room.data ?? {}) as Record<string, unknown>,
        lastActive: room.lastActive,
        createdAt: room.createdAt,
      },
    }).catch((err) => {
      console.warn('[MoaBogo GameRoom DB Sync Warning]', err);
    });
  }

  async function getOrHydrateGameRoom(
    roomId: string,
  ): Promise<GameRoomState | undefined> {
    const cached = GAME_ROOMS.get(roomId);
    if (cached) return cached;

    const pool = resolvePool();
    if (!pool) return undefined;

    try {
      const persisted = await getActiveGameRoom(pool, roomId);
      if (!persisted) return undefined;

      const hydrated: GameRoomState = {
        roomId: persisted.roomCode,
        gameType: persisted.gameType,
        hostTabId: persisted.state.hostTabId,
        hostToken: '',
        hostTokenHash: persisted.hostTokenHash,
        hostName: persisted.state.hostName,
        data: persisted.state.data ?? {},
        isClosed: Boolean(persisted.state.isClosed),
        closedAt: persisted.state.closedAt,
        finalResult: persisted.state.finalResult,
        connectedTabs: new Map(),
        lastActive: persisted.state.lastActive || Date.now(),
        createdAt: persisted.state.createdAt || Date.now(),
      };
      GAME_ROOMS.set(roomId, hydrated);
      return hydrated;
    } catch (err) {
      console.warn('[MoaBogo GameRoom DB Hydrate Warning]', err);
      return undefined;
    }
  }

  const roomCleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [roomId, room] of GAME_ROOMS.entries()) {
      if (now - room.lastActive > 2 * 60 * 60 * 1000) {
        for (const clientRes of room.connectedTabs.values()) {
          try {
            clientRes.end();
          } catch {
            // ignore
          }
        }
        GAME_ROOMS.delete(roomId);
      }
    }
    const pool = resolvePool();
    if (pool) {
      purgeExpiredGameRooms(pool).catch(() => undefined);
    }
  }, 10 * 60 * 1000);
  roomCleanupTimer.unref?.();

  // 1. 통합 게임방 생성/갱신 (게스트 roomId 모드 vs BKL-LAD-03 인증 room_code 모드)
  app.post(
    '/api/v1/games/rooms',
    asyncHandler(async (req, res) => {
      const body = req.body ?? {};

      // Branch A: 비로그인 게스트 실시간 게임방 (camelCase roomId 기반)
      if (typeof body.roomId === 'string' && body.roomId.trim()) {
        const {
          roomId,
          gameType = 'LADDER',
          hostTabId,
          hostName = '호스트',
          hostToken,
          data,
        } = body;

        let room = await getOrHydrateGameRoom(roomId);
        let isNewRoom = false;
        if (!room) {
          isNewRoom = true;
          const generatedHostToken = crypto.randomBytes(16).toString('hex');
          room = {
            roomId,
            gameType,
            hostTabId: hostTabId || 'host',
            hostToken: generatedHostToken,
            hostTokenHash: hashHostToken(generatedHostToken),
            hostName,
            data: data || {},
            isClosed: false,
            connectedTabs: new Map(),
            lastActive: Date.now(),
            createdAt: Date.now(),
          };
          GAME_ROOMS.set(roomId, room);
        } else {
          const providedToken = req.header('x-host-token') || hostToken;
          if (!isHostTokenValid(room, providedToken)) {
            res.status(403).json({
              error: '기존 게임방 수정 권한(hostToken)이 유효하지 않습니다.',
              code: 'INVALID_HOST_TOKEN',
            });
            return;
          }
          room.lastActive = Date.now();
          if (hostTabId) room.hostTabId = hostTabId;
          if (hostName) room.hostName = hostName;
          if (data && !room.isClosed) {
            room.data = { ...room.data, ...data };
          }
        }
        persistRoomToDb(room);

        res.json({
          success: true,
          roomId: room.roomId,
          gameType: room.gameType,
          isClosed: Boolean(room.isClosed),
          finalResult: room.finalResult,
          connectedClients: room.connectedTabs.size,
          ...(isNewRoom ? { hostToken: room.hostToken } : {}),
          data: room.data,
        });
        return;
      }

      // Branch B: BKL-LAD-03 인증 회원 영속 게임방 (snake_case room_code 기반)
      if (!(await runMiddleware(req, res, requireAuth))) return;
      if (!(await runMiddleware(req, res, requireDb))) return;

      const pool = res.locals.dbPool as Pool;
      const {
        room_code,
        game_type = 'LADDER',
        host_tab_id = 'host-tab',
        host_name = '방장',
        data = {},
      } = body;
      const gameType: GameLiveType =
        game_type === 'ROULETTE' || game_type === 'SETTLEMENT' ? game_type : 'LADDER';
      const roomCode =
        typeof room_code === 'string' && /^[A-Z0-9_-]{4,24}$/i.test(room_code.trim())
          ? room_code.trim().toUpperCase()
          : `LAD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const hostToken = crypto.randomBytes(16).toString('hex');
      const hostTokenHash = hashHostToken(hostToken);

      try {
        const userId = resolveRequestUserId(req, res);
        const now = Date.now();
        const record = await upsertGameRoom(
          pool,
          {
            roomCode,
            gameType,
            hostTokenHash,
            state: {
              hostTabId: String(host_tab_id),
              hostName: String(host_name).slice(0, 40),
              isClosed: false,
              data:
                typeof data === 'object' && data !== null
                  ? (data as Record<string, unknown>)
                  : {},
              lastActive: now,
              createdAt: now,
            },
          },
          userId ? { by: userId } : undefined,
        );
        res.status(201).json({
          room_id: record.roomId,
          room_code: record.roomCode,
          game_type: record.gameType,
          host_token: hostToken,
          expires_at: record.expiresAt,
        });
      } catch (err) {
        handleRouteError(res, err);
      }
    }),
  );

  // 2. 통합 게임방 상태 조회 (인메모리/DB 하이드레이션 + 대문자 roomCode 폴백)
  app.get(
    '/api/v1/games/rooms/:roomId',
    asyncHandler(async (req, res) => {
      const roomId = String(req.params.roomId);
      const room =
        (await getOrHydrateGameRoom(roomId)) ??
        (roomId !== roomId.toUpperCase()
          ? await getOrHydrateGameRoom(roomId.toUpperCase())
          : undefined);

      if (!room) {
        res.status(404).json({ error: '게임 방을 찾을 수 없습니다.' });
        return;
      }
      room.lastActive = Date.now();
      const roomPayload = {
        roomId: room.roomId,
        gameType: room.gameType,
        hostTabId: room.hostTabId,
        isClosed: Boolean(room.isClosed),
        finalResult: room.finalResult,
        connectedClients: room.connectedTabs.size,
        data: room.data,
      };
      res.json({
        ...roomPayload,
        room_code: room.roomId,
        game_type: room.gameType,
        room: roomPayload,
      });
    }),
  );

  // 3. Server-Sent Events (SSE) Stream for real-time room events
  app.get(
    '/api/v1/games/rooms/:roomId/events',
    asyncHandler(async (req, res) => {
      const roomId = String(req.params.roomId);
      const { tabId } = req.query;
      const currentTab = String(tabId || `tab_${Math.random().toString(36).slice(2, 9)}`);

      let room = await getOrHydrateGameRoom(roomId);
      if (!room) {
        const typePrefix: GameLiveType = roomId.startsWith('ROU') ? 'ROULETTE' : 'LADDER';
        const generatedHostToken = crypto.randomBytes(16).toString('hex');
        room = {
          roomId,
          gameType: typePrefix,
          hostTabId: currentTab,
          hostToken: generatedHostToken,
          hostTokenHash: hashHostToken(generatedHostToken),
          hostName: '호스트',
          data: {},
          connectedTabs: new Map(),
          lastActive: Date.now(),
          createdAt: Date.now(),
        };
        GAME_ROOMS.set(roomId, room);
        persistRoomToDb(room);
      }
      const currentRoom: GameRoomState = room;

      const timerKey = `${currentRoom.roomId}:${currentTab}`;
      if (TAB_DISCONNECT_TIMERS.has(timerKey)) {
        clearTimeout(TAB_DISCONNECT_TIMERS.get(timerKey)!);
        TAB_DISCONNECT_TIMERS.delete(timerKey);
      }

      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });

      const prevRes = currentRoom.connectedTabs.get(currentTab);
      if (prevRes && prevRes !== res) {
        try {
          prevRes.end();
        } catch {
          // ignore
        }
      }

      currentRoom.connectedTabs.set(currentTab, res);
      currentRoom.lastActive = Date.now();

      const initPayload = JSON.stringify({
        type: 'ROOM_CONNECTED',
        roomId: currentRoom.roomId,
        gameType: currentRoom.gameType,
        isClosed: Boolean(currentRoom.isClosed),
        finalResult: currentRoom.finalResult,
        connectedClients: currentRoom.connectedTabs.size,
        data: currentRoom.data,
      });
      res.write(`data: ${initPayload}\n\n`);

      const presencePayload = JSON.stringify({
        type: 'PRESENCE_CHANGE',
        connectedClients: currentRoom.connectedTabs.size,
      });
      for (const [tId, client] of currentRoom.connectedTabs.entries()) {
        if (tId !== currentTab && client !== res) {
          try {
            client.write(`data: ${presencePayload}\n\n`);
          } catch {
            // ignore
          }
        }
      }

      const heartbeatTimer = setInterval(() => {
        try {
          res.write(': heartbeat\n\n');
        } catch {
          clearInterval(heartbeatTimer);
        }
      }, 15000);

      req.on('close', () => {
        clearInterval(heartbeatTimer);
        const disconnectKey = `${currentRoom.roomId}:${currentTab}`;
        if (TAB_DISCONNECT_TIMERS.has(disconnectKey)) {
          clearTimeout(TAB_DISCONNECT_TIMERS.get(disconnectKey)!);
        }
        const disconnectTimer = setTimeout(() => {
          TAB_DISCONNECT_TIMERS.delete(disconnectKey);
          const activeRes = currentRoom.connectedTabs.get(currentTab);
          if (activeRes === res) {
            currentRoom.connectedTabs.delete(currentTab);
            currentRoom.lastActive = Date.now();

            let seatReleased = false;
            if (currentRoom.data?.members && Array.isArray(currentRoom.data.members)) {
              currentRoom.data.members = currentRoom.data.members.map((m: any) => {
                if (m.claimedBy === currentTab) {
                  seatReleased = true;
                  return { ...m, claimedBy: undefined };
                }
                return m;
              });
            }

            const leavePayload = JSON.stringify({
              type: 'PRESENCE_CHANGE',
              connectedClients: currentRoom.connectedTabs.size,
              seatReleasedTabId: seatReleased ? currentTab : undefined,
              members: seatReleased ? currentRoom.data.members : undefined,
            });

            for (const client of currentRoom.connectedTabs.values()) {
              try {
                client.write(`data: ${leavePayload}\n\n`);
              } catch {
                // ignore
              }
            }
          }
        }, 1500);
        TAB_DISCONNECT_TIMERS.set(disconnectKey, disconnectTimer);
      });
    }),
  );

  // 4. Action Relay
  app.post(
    '/api/v1/games/rooms/:roomId/action',
    asyncHandler(async (req, res) => {
      const roomId = String(req.params.roomId);
      const { action, senderTabId } = req.body ?? {};
      const providedHostToken =
        req.headers['x-host-token'] || req.body?.hostToken || req.query?.hostToken;

      const room = await getOrHydrateGameRoom(roomId);
      if (!room) {
        res.status(404).json({ error: '방을 찾을 수 없습니다.' });
        return;
      }

      if (!action || typeof action.type !== 'string') {
        res.status(400).json({ error: '유효한 action 객체가 필요합니다.' });
        return;
      }

      room.lastActive = Date.now();

      if (room.isClosed && action.type !== 'LEAVE_ROOM' && action.type !== 'CLOSE_ROOM') {
        res.status(403).json({
          error: '이미 종료된 방입니다. 더 이상 게임 조작이 불가능합니다.',
          code: 'ROOM_ALREADY_CLOSED',
        });
        return;
      }

      const HOST_ONLY_ACTIONS = [
        'UPDATE_SPEED',
        'UPDATE_WINNER_COUNT',
        'UPDATE_STORE',
        'UPDATE_LADDER_WEIGHT',
        'UPDATE_ROULETTE_CONFIG',
        'PLAY_LADDER',
        'LADDER_RUNNER_ARRIVED',
        'LADDER_PROCEED_NEXT',
        'LADDER_COMPLETE',
        'SPIN_ROULETTE',
        'ROULETTE_SPIN_COMPLETE',
        'CLOSE_ROOM',
        'RESET_GAME',
        'RESET_ROULETTE',
        'NAVIGATE_GAME_TAB',
        'SYNC_GAME_MODAL',
      ];

      if (HOST_ONLY_ACTIONS.includes(action.type)) {
        if (!isHostTokenValid(room, providedHostToken)) {
          console.warn(`[Action 403 Forbidden] Action '${action.type}' denied for room '${roomId}'.`);
          res.status(403).json({
            error: '방장 전용 권한입니다. 권한 토큰이 유효하지 않습니다.',
            code: 'FORBIDDEN_NOT_HOST',
          });
          return;
        }
      }

      if ((action.type === 'SYNC_STATE' || action.type === 'ROULETTE_SYNC_STATE') && action.state) {
        room.data = { ...room.data, ...action.state };
      } else if (action.type === 'SYNC_MEMBERS' && action.members) {
        if (room.data) room.data.members = action.members;
      } else if (action.type === 'UPDATE_MEMBER_NAME' && room.data?.members) {
        room.data.members = room.data.members.map((m: any) => {
          if (m.id === action.memberId) {
            const canEdit =
              !m.claimedBy ||
              m.claimedBy === senderTabId ||
              isHostTokenValid(room, providedHostToken);
            if (canEdit) {
              return { ...m, name: action.name };
            }
          }
          return m;
        });
      } else if (action.type === 'UPDATE_MEMBER_DETAILS' && room.data?.members) {
        room.data.members = room.data.members.map((m: any) => {
          if (m.id === action.memberId) {
            const canEdit =
              !m.claimedBy ||
              m.claimedBy === senderTabId ||
              isHostTokenValid(room, providedHostToken);
            if (canEdit) {
              return {
                ...m,
                name: action.name !== undefined ? action.name : m.name,
                avatarEmoji:
                  action.avatarEmoji !== undefined ? action.avatarEmoji : m.avatarEmoji,
                selectedMenu:
                  action.selectedMenu !== undefined ? action.selectedMenu : m.selectedMenu,
              };
            }
          }
          return m;
        });
      } else if (action.type === 'CLAIM_SEAT' && room.data?.members) {
        const targetMember = room.data.members.find((m: any) => m.id === action.memberId);
        if (targetMember && targetMember.claimedBy && targetMember.claimedBy !== action.tabId) {
          res.status(409).json({
            error: '이미 다른 참가자가 점유한 자리입니다.',
            code: 'SEAT_ALREADY_CLAIMED',
            claimedBy: targetMember.claimedBy,
          });
          return;
        }

        room.data.members = room.data.members.map((m: any) => {
          if (m.claimedBy === action.tabId && m.id !== action.memberId) {
            return { ...m, claimedBy: undefined };
          }
          if (m.id === action.memberId) {
            const isAlready = m.claimedBy === action.tabId;
            return { ...m, claimedBy: isAlready ? undefined : action.tabId };
          }
          return m;
        });
      } else if (action.type === 'SHUFFLE_MEMBERS' && action.members) {
        if (room.data) room.data.members = action.members;
      } else if (action.type === 'SHUFFLE_RUNGS') {
        if (room.data) {
          room.data.ladderSeed = action.seed;
          if (action.rungs) {
            room.data.ladderRungs = action.rungs;
          }
        }
      } else if (action.type === 'SHUFFLE_GOALS') {
        if (room.data) room.data.ladderGoals = action.goals;
      } else if (action.type === 'UPDATE_WINNER_COUNT') {
        if (room.data && typeof action.winnerCount === 'number') {
          room.data.winnerCount = action.winnerCount;
          if (action.goals) room.data.ladderGoals = action.goals;
        }
      } else if (action.type === 'UPDATE_STORE') {
        if (room.data) {
          room.data.selectedStore = action.store ?? null;
          if (action.members) {
            room.data.members = action.members;
          } else if (Array.isArray(room.data.members)) {
            room.data.members = room.data.members.map((m: any) => ({
              ...m,
              selectedMenu: undefined,
            }));
          }
        }
      } else if (action.type === 'UPDATE_LADDER_WEIGHT') {
        if (room.data && typeof action.useLadderWeight === 'boolean') {
          room.data.useLadderWeight = action.useLadderWeight;
        }
      } else if (action.type === 'UPDATE_SPEED') {
        if (room.data && typeof action.speed === 'number') {
          room.data.ladderSpeed = action.speed;
        }
      } else if (action.type === 'PLAY_LADDER') {
        if (room.data) {
          if (typeof action.speed === 'number') room.data.ladderSpeed = action.speed;
          if (action.seed !== undefined) room.data.ladderSeed = action.seed;
          if (action.rungs) room.data.ladderRungs = action.rungs;
          if (action.goals) room.data.ladderGoals = action.goals;
          if (action.members) room.data.members = action.members;
          if (action.skipTrace && action.results) {
            room.data.ladderResult = action.results;
          } else if (!action.skipTrace) {
            room.data.ladderResult = null;
          }
        }
      } else if (action.type === 'LADDER_PROCEED_NEXT') {
        if (room.data && typeof action.speed === 'number') {
          room.data.ladderSpeed = action.speed;
        }
      } else if (action.type === 'LADDER_COMPLETE' && action.results) {
        if (room.data) room.data.ladderResult = action.results;
      } else if (action.type === 'SPIN_ROULETTE') {
        if (room.data) {
          room.data.selectedWinner = null;
        }
      } else if (action.type === 'ROULETTE_SPIN_COMPLETE') {
        if (room.data) {
          room.data.selectedWinner = action.winner;
          if (action.items) room.data.rouletteItems = action.items;
        }
      } else if (action.type === 'SYNC_ROULETTE_ITEMS' || action.type === 'SHUFFLE_ROULETTE_ITEMS') {
        if (room.data) {
          if (action.items) room.data.rouletteItems = action.items;
          if (action.presetTitle) room.data.roulettePresetTitle = action.presetTitle;
        }
      } else if (action.type === 'UPDATE_ROULETTE_CONFIG') {
        if (room.data) {
          if (typeof action.useRouletteWeight === 'boolean') {
            room.data.useRouletteWeight = action.useRouletteWeight;
          }
          if (typeof action.excludeWinnerMode === 'boolean') {
            room.data.excludeWinnerMode = action.excludeWinnerMode;
          }
        }
      } else if (action.type === 'SYNC_ROULETTE_RESULT') {
        if (room.data) room.data.selectedWinner = action.winner;
      } else if (action.type === 'RESET_GAME') {
        room.isClosed = false;
        room.closedAt = undefined;
        room.finalResult = undefined;
        if (room.data) room.data.ladderResult = null;
      } else if (action.type === 'RESET_ROULETTE') {
        room.isClosed = false;
        room.closedAt = undefined;
        room.finalResult = undefined;
        if (room.data) room.data.selectedWinner = null;
      } else if (action.type === 'LEAVE_ROOM') {
        if (action.tabId) {
          room.connectedTabs.delete(action.tabId);
          if (room.data?.members && Array.isArray(room.data.members)) {
            room.data.members = room.data.members.map((m: any) =>
              m.claimedBy === action.tabId ? { ...m, claimedBy: undefined } : m,
            );
          }
        }
      } else if (action.type === 'CLOSE_ROOM') {
        room.isClosed = true;
        room.closedAt = Date.now();
        room.finalResult =
          action.finalResult || room.data?.ladderResult || room.data?.selectedWinner;
      } else if (action.type === 'NAVIGATE_GAME_TAB') {
        if (action.targetTab) {
          room.gameType = action.targetTab;
          if (room.data) room.data.currentGameTab = action.targetTab;
        }
      } else if (action.type === 'SYNC_GAME_MODAL') {
        if (room.data && action.modalType === 'RESULT_MODAL') {
          room.data.isResultModalOpen = !!action.isOpen;
        }
      }

      const payload = JSON.stringify({
        type: 'ACTION_RELAY',
        action,
        isClosed: room.isClosed,
        finalResult: room.finalResult,
        senderTabId,
        connectedClients: room.connectedTabs.size,
        members: room.data?.members,
        timestamp: Date.now(),
      });

      for (const client of room.connectedTabs.values()) {
        try {
          client.write(`data: ${payload}\n\n`);
        } catch {
          // ignore
        }
      }

      persistRoomToDb(room);

      res.json({ success: true, broadcastCount: room.connectedTabs.size });
    }),
  );

  // 5. Leave Room & Immediate Seat Release
  app.post(
    '/api/v1/games/rooms/:roomId/leave',
    asyncHandler(async (req, res) => {
      const roomId = String(req.params.roomId);
      let tabId = req.body?.tabId;
      if (!tabId && typeof req.body === 'string') {
        try {
          const parsed = JSON.parse(req.body);
          tabId = parsed.tabId;
        } catch {
          // ignore
        }
      }

      const room = await getOrHydrateGameRoom(roomId);
      if (!room) {
        res.status(404).json({ error: '방을 찾을 수 없습니다.' });
        return;
      }

      if (tabId) {
        const disconnectKey = `${roomId}:${tabId}`;
        if (TAB_DISCONNECT_TIMERS.has(disconnectKey)) {
          clearTimeout(TAB_DISCONNECT_TIMERS.get(disconnectKey)!);
          TAB_DISCONNECT_TIMERS.delete(disconnectKey);
        }

        const activeRes = room.connectedTabs.get(tabId);
        if (activeRes) {
          try {
            activeRes.end();
          } catch {
            // ignore
          }
          room.connectedTabs.delete(tabId);
        }

        let seatReleased = false;
        if (room.data?.members && Array.isArray(room.data.members)) {
          room.data.members = room.data.members.map((m: any) => {
            if (m.claimedBy === tabId) {
              seatReleased = true;
              return { ...m, claimedBy: undefined };
            }
            return m;
          });
        }

        const leavePayload = JSON.stringify({
          type: 'PRESENCE_CHANGE',
          connectedClients: room.connectedTabs.size,
          seatReleasedTabId: seatReleased ? tabId : undefined,
          members: seatReleased ? room.data.members : undefined,
        });

        for (const client of room.connectedTabs.values()) {
          try {
            client.write(`data: ${leavePayload}\n\n`);
          } catch {
            // ignore
          }
        }
      }

      res.json({ success: true, connectedClients: room.connectedTabs.size });
    }),
  );

  // 6. BKL-LAD-03: pg_advisory_xact_lock 원자적 좌석 점유
  app.post(
    '/api/v1/games/rooms/:roomCode/claim-seat',
    requireDb,
    asyncHandler(async (req, res) => {
      const pool = res.locals.dbPool as Pool;
      const { seat_index, participant_name, tab_id } = req.body ?? {};
      try {
        const claimed = await claimSeatAtomically(pool, {
          roomCode: String(req.params.roomCode).toUpperCase(),
          seatIndex: Number(seat_index),
          participantName: String(participant_name ?? ''),
          tabId: String(tab_id ?? ''),
        });
        res.json(claimed);
      } catch (err) {
        if (err instanceof GameSecurityError) {
          res.status(err.statusCode).json({ error: err.message, code: err.code });
          return;
        }
        handleRouteError(res, err);
      }
    }),
  );

  // 7. BKL-LAD-03: CSPRNG/HMAC 권위 결과 확정
  app.post(
    '/api/v1/games/rooms/:roomCode/resolve',
    requireDb,
    asyncHandler(async (req, res) => {
      const pool = res.locals.dbPool as Pool;
      const roomCode = String(req.params.roomCode).toUpperCase();
      const { host_token, participant_count = 4, winner_count = 1, items = [] } = req.body ?? {};
      try {
        const room = await getActiveGameRoom(pool, roomCode);
        if (!room) {
          res.status(404).json({ error: '활성화된 게임방을 찾을 수 없습니다.' });
          return;
        }
        if (!verifyHostToken(String(host_token ?? ''), room.hostTokenHash)) {
          res
            .status(403)
            .json({ error: '방장 인증 토큰이 유효하지 않습니다.', code: 'INVALID_HOST_TOKEN' });
          return;
        }
        if (room.state.isClosed === true) {
          res.status(409).json({
            error: '이미 결과가 확정된 게임방입니다.',
            code: 'GAME_ROOM_CLOSED',
            result: room.state.finalResult ?? null,
          });
          return;
        }
        const authoritativeResult =
          room.gameType === 'ROULETTE'
            ? computeAuthoritativeRoulette({
                roomCode,
                items: Array.isArray(items) ? items : [],
              })
            : computeAuthoritativeLadder({
                roomCode,
                participantCount: Number(participant_count),
                winnerCount: Number(winner_count),
              });

        const updated = await upsertGameRoom(pool, {
          roomCode,
          gameType: room.gameType,
          hostTokenHash: room.hostTokenHash,
          state: {
            ...room.state,
            isClosed: true,
            closedAt: Date.now(),
            finalResult: authoritativeResult,
            lastActive: Date.now(),
          },
        });
        res.json({
          room_code: updated.roomCode,
          result: authoritativeResult,
        });
      } catch (err) {
        handleRouteError(res, err);
      }
    }),
  );

  return {
    closeAllStreams: () => {
      for (const timer of TAB_DISCONNECT_TIMERS.values()) {
        clearTimeout(timer);
      }
      TAB_DISCONNECT_TIMERS.clear();
      for (const room of GAME_ROOMS.values()) {
        for (const clientRes of room.connectedTabs.values()) {
          try {
            clientRes.end();
          } catch {
            // ignore
          }
        }
        room.connectedTabs.clear();
      }
    },
    stopCleanupTimer: () => {
      clearInterval(roomCleanupTimer);
    },
  };
}
