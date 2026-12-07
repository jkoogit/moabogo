import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  createReadOnlyDecoySnapshot,
  getDecoyAuditLogs,
} from './server/decoy/decoyFixtures';
import { requireAdminOrOpsRole, requireAuth } from './server/auth/authMiddleware';
import {
  createAllowedHostsMiddleware,
  createRateLimitMiddleware,
  createSecurityHeadersAndCorsMiddleware,
} from './server/auth/securityMiddleware';
import { closeDbPool, closeOpsDbPool, getDbPool, initDbPool, initOpsDbPool } from './server/db/pool';
import { handleRouteError } from './server/routes/routeHelpers';
import {
  getActiveGameRoom,
  hashHostToken,
  purgeExpiredGameRooms,
  upsertGameRoom,
} from './server/repositories/gameRoomRepository';
import { registerCoreV1Routes } from './server/routes/coreV1Routes';
import { registerP05V1Routes } from './server/routes/p05V1Routes';
import { registerStage2V1Routes } from './server/routes/stage2V1Routes';
import { registerStage3V1Routes } from './server/routes/stage3V1Routes';
import { registerSysOpsV1Routes } from './server/routes/sysOpsV1Routes';
import { runRecurringIncomeSchedule } from './server/repositories/recurringRuleRepository';
import { assertProductionEnvPreflight } from './server/config/envPreflight';

async function startServer() {
  const preflight = assertProductionEnvPreflight();
  const dbPool = initDbPool();
  initOpsDbPool();
  if (!dbPool) {
    console.warn(
      '[MoaBogo] DATABASE_URL 미설정: 메인화면 및 게스트 게임만 이용 가능하며 로그인·데이터 서비스는 503 차단됩니다.',
    );
  }

  const app = express();
  app.set('trust proxy', preflight.trustProxy);
  const PORT = Number(process.env.PORT) || 3000;

  const jsonDefaultParser = express.json({ limit: '2mb' });
  const jsonOcrParser = express.json({ limit: '15mb' });
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/v1/ocr/')) {
      jsonOcrParser(req, res, next);
      return;
    }
    jsonDefaultParser(req, res, next);
  });

  // 호스트 허용 검증, 보안 헤더, CORS 및 API Rate Limit 미들웨어
  app.use(createAllowedHostsMiddleware());
  app.use(createSecurityHeadersAndCorsMiddleware());
  app.use(
    '/api/v1/',
    createRateLimitMiddleware({ windowMs: 60_000, maxRequests: 180, keyPrefix: 'api' }),
  );
  app.use(
    '/api/v1/auth/',
    createRateLimitMiddleware({ windowMs: 60_000, maxRequests: 30, keyPrefix: 'auth' }),
  );

  // -------------------------------------------------------------
  // REST API Endpoints (Stage-1, Stage-2, Stage-3 PostgreSQL Persisted Routes)
  // -------------------------------------------------------------
  registerCoreV1Routes(app);
  registerStage2V1Routes(app);
  registerStage3V1Routes(app);
  registerSysOpsV1Routes(app);

  // BKL-FIX-04: 고정수입 자동 스케줄러 (1시간 주기 멱등 실행, .unref()로 종료 블로킹 방지)
  if (dbPool && process.env.DISABLE_RECURRING_CRON !== 'true') {
    const cronTimer = setInterval(() => {
      const activePool = getDbPool();
      if (!activePool) return;
      void runRecurringIncomeSchedule(activePool).catch((err) => {
        console.error('[MoaBogo Recurring Cron Error]', err);
      });
    }, 60 * 60 * 1000);
    cronTimer.unref?.();
  }

  // -------------------------------------------------------------
  // 9. Real-time Game Rooms & Cross-Device SSE Relay
  // (Supports: Ladder 'LAD-', Roulette 'ROU-', Settlement 'SET-')
  // -------------------------------------------------------------
  interface GameRoomState {
    roomId: string;
    gameType: 'LADDER' | 'ROULETTE' | 'SETTLEMENT';
    hostTabId: string;
    hostToken: string; // 🔑 [보안] 방장 권한 위조 방지 난수 인증 토큰
    hostTokenHash?: string; // 🔑 [영속화] DB 복원 시 hostToken 단방향 해시 대조용
    hostName: string;
    data: any; // LadderSyncState or RouletteSyncState
    isClosed?: boolean; // 게임 종료 여부 (신규 유입 차단, 기존 최종 결과만 표시)
    closedAt?: number;
    finalResult?: any;
    connectedTabs: Map<string, express.Response>; // 🔑 [핵심] 고유 tabId별 SSE 스트림 매핑 (중복 카운트 방지 및 단일 탭 매핑)
    lastActive: number;
    createdAt: number;
  }

  const GAME_ROOMS = new Map<string, GameRoomState>();
  // 🔑 [안정화] 탭 단기 재연결/새로고침 시 1↔2 펄럭거림(Ping-pong) 방어용 Grace Period 타이머 (1.5초)
  const TAB_DISCONNECT_TIMERS = new Map<string, NodeJS.Timeout>();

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

  function persistRoomToDb(room: GameRoomState): void {
    const pool = getDbPool();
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

    const pool = getDbPool();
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

  // Background cleanup for stale rooms (TTL 2 hours)
  const roomCleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [roomId, room] of GAME_ROOMS.entries()) {
      if (now - room.lastActive > 2 * 60 * 60 * 1000) {
        // Close connected client SSE streams
        for (const clientRes of room.connectedTabs.values()) {
          try {
            clientRes.end();
          } catch (e) {
            // ignore
          }
        }
        GAME_ROOMS.delete(roomId);
      }
    }
    const pool = getDbPool();
    if (pool) {
      purgeExpiredGameRooms(pool).catch(() => undefined);
    }
  }, 10 * 60 * 1000);
  roomCleanupTimer.unref?.();

  // 9.1 Create or Update Game Room
  app.post('/api/v1/games/rooms', async (req, res) => {
    const { roomId, gameType = 'LADDER', hostTabId, hostName = '호스트', hostToken, data } = req.body;
    if (!roomId) {
      return res.status(400).json({ error: '방 식별자(roomId)가 필요합니다.' });
    }

    let room = await getOrHydrateGameRoom(roomId);
    let isNewRoom = false;
    if (!room) {
      isNewRoom = true;
      // 🔑 방장 고유 보안 인증 토큰 (128bit hex)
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
        return res.status(403).json({
          error: '기존 게임방 수정 권한(hostToken)이 유효하지 않습니다.',
          code: 'INVALID_HOST_TOKEN',
        });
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
      // 신규 방 생성 시에만 1회 반환하여 기존 방 탈취/재노출 차단
      ...(isNewRoom ? { hostToken: room.hostToken } : {}),
      data: room.data,
    });
  });

  // 9.2 Get Room State
  app.get('/api/v1/games/rooms/:roomId', async (req, res) => {
    const { roomId } = req.params;
    const room = await getOrHydrateGameRoom(roomId);
    if (!room) {
      return res.status(404).json({ error: '게임 방을 찾을 수 없습니다.' });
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
      room: roomPayload,
    });
  });

  // 9.3 Server-Sent Events (SSE) Stream for real-time room events
  app.get('/api/v1/games/rooms/:roomId/events', async (req, res) => {
    const { roomId } = req.params;
    const { tabId } = req.query;
    const currentTab = String(tabId || `tab_${Math.random().toString(36).slice(2, 9)}`);

    let room = await getOrHydrateGameRoom(roomId);
    if (!room) {
      // Auto-initialize if joined directly via shared URL/QR
      const typePrefix = roomId.startsWith('ROU') ? 'ROULETTE' : 'LADDER';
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

    // 🔑 [안정화] 재연결 인입 시 퇴장 대기 중이던 Grace Period 타이머 즉시 취소
    const timerKey = `${currentRoom.roomId}:${currentTab}`;
    if (TAB_DISCONNECT_TIMERS.has(timerKey)) {
      clearTimeout(TAB_DISCONNECT_TIMERS.get(timerKey)!);
      TAB_DISCONNECT_TIMERS.delete(timerKey);
    }

    // Configure headers for SSE
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    // 만약 동일 tabId로 이미 열려 있는 스트림이 있다면 정상 종료 후 교체
    const prevRes = currentRoom.connectedTabs.get(currentTab);
    if (prevRes && prevRes !== res) {
      try {
        prevRes.end();
      } catch (e) {
        // ignore
      }
    }

    currentRoom.connectedTabs.set(currentTab, res);
    currentRoom.lastActive = Date.now();

    // Send initial snapshot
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

    // Broadcast client count update to other peers
    const presencePayload = JSON.stringify({
      type: 'PRESENCE_CHANGE',
      connectedClients: currentRoom.connectedTabs.size,
    });
    for (const [tId, client] of currentRoom.connectedTabs.entries()) {
      if (tId !== currentTab && client !== res) {
        try {
          client.write(`data: ${presencePayload}\n\n`);
        } catch (e) {
          // ignore
        }
      }
    }

    // Keep-alive heartbeat every 15s to prevent Cloudflare/Proxy 524 timeouts
    const heartbeatTimer = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch (e) {
        clearInterval(heartbeatTimer);
      }
    }, 15000);

    req.on('close', () => {
      clearInterval(heartbeatTimer);
      if (room) {
        // 🔑 [안정화] 즉각 삭제하지 않고 1.5초(1500ms) 대기 후 단기 재연결이 없으면 최종 퇴장 처리
        const disconnectKey = `${room.roomId}:${currentTab}`;
        if (TAB_DISCONNECT_TIMERS.has(disconnectKey)) {
          clearTimeout(TAB_DISCONNECT_TIMERS.get(disconnectKey)!);
        }
        const disconnectTimer = setTimeout(() => {
          TAB_DISCONNECT_TIMERS.delete(disconnectKey);
          if (!room) return;
          const activeRes = room.connectedTabs.get(currentTab);
          if (activeRes === res) {
            room.connectedTabs.delete(currentTab);
            room.lastActive = Date.now();

            // 🔑 [핵심] 브라우저 탭 닫기/이탈 시 해당 tabId가 점유했던 자리 자동 해제
            let seatReleased = false;
            if (room.data?.members && Array.isArray(room.data.members)) {
              room.data.members = room.data.members.map((m: any) => {
                if (m.claimedBy === currentTab) {
                  seatReleased = true;
                  return { ...m, claimedBy: undefined };
                }
                return m;
              });
            }

            // Broadcast presence change and seat release on disconnect
            const leavePayload = JSON.stringify({
              type: 'PRESENCE_CHANGE',
              connectedClients: room.connectedTabs.size,
              seatReleasedTabId: seatReleased ? currentTab : undefined,
              members: seatReleased ? room.data.members : undefined,
            });

            for (const client of room.connectedTabs.values()) {
              try {
                client.write(`data: ${leavePayload}\n\n`);
              } catch (e) {
                // ignore
              }
            }
          }
        }, 1500);
        TAB_DISCONNECT_TIMERS.set(disconnectKey, disconnectTimer);
      }
    });
  });

  // 9.4 Action Relay (Clients dispatch actions, server updates state and broadcasts to all peers)
  app.post('/api/v1/games/rooms/:roomId/action', async (req, res) => {
    const { roomId } = req.params;
    const { action, senderTabId } = req.body;
    const providedHostToken = req.headers['x-host-token'] || req.body?.hostToken || req.query?.hostToken;

    const room = await getOrHydrateGameRoom(roomId);
    if (!room) {
      return res.status(404).json({ error: '방을 찾을 수 없습니다.' });
    }

    room.lastActive = Date.now();

    // 🔑 [항목 2-g: 게임 종료 후 동기화 완전 차단]
    if (room.isClosed && action.type !== 'LEAVE_ROOM' && action.type !== 'CLOSE_ROOM') {
      return res.status(403).json({
        error: '이미 종료된 방입니다. 더 이상 게임 조작이 불가능합니다.',
        code: 'ROOM_ALREADY_CLOSED',
      });
    }

    // 🔑 [보안] 방장 전용 액션 검증 (hostToken 불일치 시 403 Forbidden 차단)
    // 세션 0032: 게스트 상호작용 확대를 위해 SHUFFLE_RUNGS, SHUFFLE_GOALS, SHUFFLE_MEMBERS, SYNC_ROULETTE_ITEMS, SHUFFLE_ROULETTE_ITEMS 허용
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
      // room에 hostToken(또는 해시)이 설정되어 있는데 요청자의 토큰과 일치하지 않는 경우
      if (!isHostTokenValid(room, providedHostToken)) {
        console.warn(`[Action 403 Forbidden] Action '${action.type}' denied for room '${roomId}'.`);
        return res.status(403).json({
          error: '방장 전용 권한입니다. 권한 토큰이 유효하지 않습니다.',
          code: 'FORBIDDEN_NOT_HOST',
        });
      }
    }

    // State mutations on server
    if ((action.type === 'SYNC_STATE' || action.type === 'ROULETTE_SYNC_STATE') && action.state) {
      room.data = { ...room.data, ...action.state };
    } else if (action.type === 'SYNC_MEMBERS' && action.members) {
      if (room.data) room.data.members = action.members;
    } else if (action.type === 'UPDATE_MEMBER_NAME' && room.data?.members) {
      room.data.members = room.data.members.map((m: any) => {
        if (m.id === action.memberId) {
          const canEdit = !m.claimedBy || m.claimedBy === senderTabId || isHostTokenValid(room, providedHostToken);
          if (canEdit) {
            return { ...m, name: action.name };
          }
        }
        return m;
      });
    } else if (action.type === 'UPDATE_MEMBER_DETAILS' && room.data?.members) {
      // 🔑 [게스트 편집 허용] 본인이 점유한 참가자 아이콘/이름/메뉴 교체 실시간 반영
      room.data.members = room.data.members.map((m: any) => {
        if (m.id === action.memberId) {
          const canEdit = !m.claimedBy || m.claimedBy === senderTabId || isHostTokenValid(room, providedHostToken);
          if (canEdit) {
            return {
              ...m,
              name: action.name !== undefined ? action.name : m.name,
              avatarEmoji: action.avatarEmoji !== undefined ? action.avatarEmoji : m.avatarEmoji,
              selectedMenu: action.selectedMenu !== undefined ? action.selectedMenu : m.selectedMenu,
            };
          }
        }
        return m;
      });
    } else if (action.type === 'CLAIM_SEAT' && room.data?.members) {
      // 🔑 [원자적 자리 점유] 다른 사용자가 이미 점유 중인 자리는 점유 불가 처리
      const targetMember = room.data.members.find((m: any) => m.id === action.memberId);
      if (targetMember && targetMember.claimedBy && targetMember.claimedBy !== action.tabId) {
        return res.status(409).json({
          error: '이미 다른 참가자가 점유한 자리입니다.',
          code: 'SEAT_ALREADY_CLAIMED',
          claimedBy: targetMember.claimedBy,
        });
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
            m.claimedBy === action.tabId ? { ...m, claimedBy: undefined } : m
          );
        }
      }
    } else if (action.type === 'CLOSE_ROOM') {
      room.isClosed = true;
      room.closedAt = Date.now();
      room.finalResult = action.finalResult || room.data?.ladderResult || room.data?.selectedWinner;
    } else if (action.type === 'NAVIGATE_GAME_TAB') {
      if (action.targetTab) {
        room.gameType = action.targetTab;
        if (room.data) room.data.currentGameTab = action.targetTab;
      }
    } else if (action.type === 'SYNC_GAME_MODAL') {
      if (room.data) {
        if (action.modalType === 'RESULT_MODAL') {
          room.data.isResultModalOpen = !!action.isOpen;
        }
      }
    }

    // Broadcast action to all connected SSE clients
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
      } catch (e) {
        // ignore
      }
    }

    persistRoomToDb(room);

    res.json({ success: true, broadcastCount: room.connectedTabs.size });
  });

  // 9.5 Leave Room & Immediate Seat Release (Supports navigator.sendBeacon upon tab close)
  app.post('/api/v1/games/rooms/:roomId/leave', async (req, res) => {
    const { roomId } = req.params;
    let tabId = req.body?.tabId;
    if (!tabId && typeof req.body === 'string') {
      try {
        const parsed = JSON.parse(req.body);
        tabId = parsed.tabId;
      } catch (e) {
        // ignore
      }
    }

    const room = await getOrHydrateGameRoom(roomId);
    if (!room) {
      return res.status(404).json({ error: '방을 찾을 수 없습니다.' });
    }

    if (tabId) {
      // 🔑 명시적 이탈 시 유예 타이머 즉시 취소 및 삭제
      const disconnectKey = `${roomId}:${tabId}`;
      if (TAB_DISCONNECT_TIMERS.has(disconnectKey)) {
        clearTimeout(TAB_DISCONNECT_TIMERS.get(disconnectKey)!);
        TAB_DISCONNECT_TIMERS.delete(disconnectKey);
      }

      const activeRes = room.connectedTabs.get(tabId);
      if (activeRes) {
        try {
          activeRes.end();
        } catch (e) {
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
        } catch (e) {
          // ignore
        }
      }
    }

    res.json({ success: true, connectedClients: room.connectedTabs.size });
  });

  // 실시간 게임방 라우트(/api/v1/games/rooms*) 우선 매칭 후 P05 보조 라우트 등록
  registerP05V1Routes(app);

  // 10. Read-Only Isolated AI Honeypot / Decoy Sandbox Routes (프로덕션 비활성화)
  if (process.env.NODE_ENV !== 'production') {
    app.get('/api/v1/decoy/snapshot', (req, res) => {
      const snapshot = createReadOnlyDecoySnapshot({
        method: req.method,
        path: req.originalUrl,
        clientIp: req.ip || 'unknown',
        userAgent: req.get('user-agent') || 'unknown',
        reason: 'HONEYPOT_READONLY_SNAPSHOT',
      });
      res.json(snapshot);
    });

    app.get('/api/v1/decoy/audit-logs', requireAuth, requireAdminOrOpsRole, (_req, res) => {
      res.json(getDecoyAuditLogs());
    });
  }

  // -------------------------------------------------------------
  // Dev & Static Serving Setup
  // -------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      cacheDir: '/tmp/.vite', // 🔑 [핵심] EACCES 권한 에러 영구 해결
      server: {
        middlewareMode: true,
        allowedHosts: true, // 🔑 [핵심] AI Studio Cloud Run 및 임의 도메인 호스트 허용
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    // 🚀 [404 해결] index.html을 Vite로 변환하여 서빙하는 라우트 핸들러
    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      try {
        const indexPath = path.resolve('index.html');
        if (fs.existsSync(indexPath)) {
          let template = fs.readFileSync(indexPath, 'utf-8');
          template = await vite.transformIndexHtml(url, template);
          return res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
        }
        next();
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });

  } else {
    const distPath = path.resolve('dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({
          error: '요청한 API 경로를 찾을 수 없습니다.',
          code: 'API_NOT_FOUND',
        });
      }
      if (!fs.existsSync(indexHtmlPath)) {
        return res.status(503).json({
          error: '프론트엔드 빌드 산출물(dist/index.html)이 없습니다. npm run build를 먼저 실행하세요.',
          code: 'DIST_NOT_READY',
        });
      }
      return res.sendFile(indexHtmlPath);
    });
  }

  // 전역 Express 에러 핸들러 (미처리 동기/비동기 예외 JSON 응답 보장)
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (res.headersSent) return;
    handleRouteError(res, err);
  });

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[MoaBogo] Server is running on http://0.0.0.0:${PORT}`);
  });

  let shuttingDown = false;
  const shutdown = (signal: NodeJS.Signals) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[MoaBogo] ${signal} received. Starting graceful shutdown...`);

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

    const forceTimer = setTimeout(() => {
      console.error('[MoaBogo] Graceful shutdown timed out. Forcing exit.');
      process.exit(1);
    }, 10_000);
    forceTimer.unref?.();

    httpServer.close(async () => {
      try {
        await Promise.allSettled([closeDbPool(), closeOpsDbPool()]);
      } finally {
        clearTimeout(forceTimer);
        process.exit(0);
      }
    });
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('[MoaBogo] Fatal startup error:', err);
  process.exit(1);
});
