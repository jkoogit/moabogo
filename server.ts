import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  type Ledger,
  type OCRTask,
  type StandaloneEvent,
  type Transaction,
  type User,
} from './src/contracts/index';
import {
  cloneDecoySeedState,
  createReadOnlyDecoySnapshot,
  getDecoyAuditLogs,
} from './server/decoy/decoyFixtures';
import { initDbPool } from './server/db/pool';
import { registerCoreV1Routes } from './server/routes/coreV1Routes';
import { registerStage2V1Routes } from './server/routes/stage2V1Routes';

// In-Memory Sandbox Store (Remaining domains pending 5P-03 Stage-3+)
const initialSeed = cloneDecoySeedState();
const DEFAULT_USER: User = initialSeed.defaultUser;
let LEDGERS: Ledger[] = initialSeed.ledgers;
let TRANSACTIONS: Transaction[] = initialSeed.transactions;
let OCR_TASKS: OCRTask[] = [];
let STANDALONE_EVENTS: StandaloneEvent[] = initialSeed.standaloneEvents;

async function startServer() {
  const dbPool = initDbPool();
  if (!dbPool) {
    console.warn(
      '[MoaBogo] DATABASE_URL 미설정: 메인화면 및 게스트 게임만 이용 가능하며 로그인·데이터 서비스는 503 차단됩니다.',
    );
  }

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '15mb' }));

  // Logging & CORS middleware
  app.use((req, res, next) => {
    res.setHeader('X-Application-Name', 'MoaBogo');
    next();
  });

  // -------------------------------------------------------------
  // REST API Endpoints (Stage-1 & Stage-2 PostgreSQL Persisted Routes)
  // -------------------------------------------------------------
  registerCoreV1Routes(app);
  registerStage2V1Routes(app);

  // 4. OCR 2-Stage Engine & Tasks
  app.post('/api/v1/ocr/upload', (req, res) => {
    const { image_base64, image_name = 'receipt.jpg', user_ocr_key } = req.body;

    const hash = crypto
      .createHash('sha256')
      .update(image_base64 || image_name + Date.now())
      .digest('hex');

    // Idempotency: If exact same hash processed, return existing
    const existing = OCR_TASKS.find((t) => t.image_hash === hash);
    if (existing) {
      return res.json({
        task_id: existing.task_id,
        status: existing.status,
        message: '이미 등록된 영수증 해시입니다. 기존 작업 결과를 반환합니다.',
      });
    }

    const taskId = `ocr-${Date.now()}`;

    // Sample recognition simulation (with realistic 1st OCR or 2nd OCR flow)
    const usesUserKey = Boolean(user_ocr_key || DEFAULT_USER.personal_ocr_key);

    const task: OCRTask = {
      task_id: taskId,
      user_id: DEFAULT_USER.user_id,
      image_hash: hash,
      status: 'PROCESSING',
      retry_count: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    OCR_TASKS.unshift(task);

    // Asynchronous parse simulation
    setTimeout(() => {
      // Simulate validation results:
      // If image_name includes 'error' or 'unclear', produce flagged fields for manual correction modal
      const isProblematic = image_name.toLowerCase().includes('blur') || image_name.toLowerCase().includes('fail');

      task.status = 'COMPLETED';
      task.updated_at = new Date().toISOString();
      task.ocr_result = {
        merchant_name: isProblematic ? '??마트 (인식불명)' : 'GS25 역삼디오빌점',
        amount: isProblematic ? 0 : 18500,
        transaction_date: isProblematic ? '' : '2026-10-05T12:30:00Z',
        items: [
          { name: '생수 2L 6입', price: 3600, qty: 1 },
          { name: '도시락 든든한 한끼', price: 5400, qty: 1 },
          { name: '아메리카노 헤이즐넛', price: 2500, qty: 2 },
          { name: '크림 롤케이크', price: 4500, qty: 1 },
        ],
        is_validated: !isProblematic,
        flagged_fields: isProblematic ? ['merchant_name', 'amount', 'transaction_date'] : [],
        engine_used: usesUserKey ? 'USER_KEY_OCR' : 'EASY_OCR_LOCAL',
      };
    }, 600);

    res.status(202).json({
      task_id: taskId,
      status: 'PROCESSING',
      message: '영수증이 접수되었습니다. (Ubuntu EasyOCR 세마포어 대기열 등록)',
    });
  });

  app.get('/api/v1/ocr/tasks/:taskId', (req, res) => {
    const { taskId } = req.params;
    const task = OCR_TASKS.find((t) => t.task_id === taskId);
    if (!task) {
      return res.status(404).json({ error: 'OCR 작업을 찾을 수 없습니다.' });
    }
    res.json(task);
  });

  // 5. Standalone Events & Games (1/N Settlement, Ladder, Tag)
  app.get('/api/v1/events', (req, res) => {
    res.json(STANDALONE_EVENTS);
  });

  app.post('/api/v1/events/settle', (req, res) => {
    const {
      event_type = 'SETTLEMENT_1_N',
      event_title,
      total_amount,
      participants,
      binding_option = 'ASK_AFTER',
    } = req.body;

    if (!event_title || !total_amount || !participants || participants.length === 0) {
      return res.status(400).json({ error: '정산 제목, 총액 및 참가자 명단을 입력해주세요.' });
    }

    const hasGuests = participants.some((p: any) => p.is_guest);
    const splitAmount = Math.round(Number(total_amount) / participants.length);

    const formattedParticipants = participants.map((p: any, idx: number) => ({
      participant_id: `p-${Date.now()}-${idx}`,
      user_id: p.user_id,
      name: p.name,
      is_guest: Boolean(p.is_guest),
      amount_due: splitAmount,
      is_settled: p.user_id === DEFAULT_USER.user_id,
      is_mapped: !p.is_guest,
    }));

    const newEvent: StandaloneEvent = {
      event_id: `evt-${Date.now()}`,
      created_by: DEFAULT_USER.user_id,
      event_type,
      event_title,
      total_amount: Number(total_amount),
      binding_option,
      has_guests: hasGuests,
      created_at: new Date().toISOString(),
      participants: formattedParticipants,
    };

    STANDALONE_EVENTS.unshift(newEvent);

    // If binding_option is AUTO_LINK and no guests, link to active ledger
    if (binding_option === 'AUTO_LINK' && !hasGuests) {
      const activeLedger = LEDGERS[0];
      TRANSACTIONS.unshift({
        transaction_id: `tx-evt-${Date.now()}`,
        ledger_id: activeLedger.ledger_id,
        user_id: DEFAULT_USER.user_id,
        transaction_type: 'EXPENSE',
        amount: Number(total_amount),
        merchant_name: event_title,
        category_name: '모임/정산',
        transaction_date: new Date().toISOString(),
        is_asset_transfer: false,
        created_at: new Date().toISOString(),
        note: `[자동 연동] ${event_title} (${participants.length}인 분할)`,
      });
    }

    res.status(201).json(newEvent);
  });

  // Participant settlement toggle
  app.post('/api/v1/events/:eventId/participants/:participantId/settle', (req, res) => {
    const { eventId, participantId } = req.params;
    const evt = STANDALONE_EVENTS.find((e) => e.event_id === eventId);
    if (!evt) return res.status(404).json({ error: '이벤트를 찾을 수 없습니다.' });

    const p = evt.participants.find((item) => item.participant_id === participantId);
    if (!p) return res.status(404).json({ error: '참가자를 찾을 수 없습니다.' });

    p.is_settled = !p.is_settled;
    res.json({ success: true, participant: p });
  });

  // Manual link verified member to ledger
  app.post('/api/v1/events/:eventId/link-to-ledger', (req, res) => {
    const { eventId } = req.params;
    const { ledger_id, participant_ids } = req.body;

    const evt = STANDALONE_EVENTS.find((e) => e.event_id === eventId);
    if (!evt) return res.status(404).json({ error: '이벤트를 찾을 수 없습니다.' });

    const selectedLedger = LEDGERS.find((l) => l.ledger_id === ledger_id) || LEDGERS[0];

    // Only allow verified members (not unmapped guests)
    const validParticipants = evt.participants.filter(
      (p) => !p.is_guest && (!participant_ids || participant_ids.includes(p.participant_id))
    );

    const sumAmount = validParticipants.reduce((acc, cur) => acc + cur.amount_due, 0);

    const newTx: Transaction = {
      transaction_id: `tx-link-${Date.now()}`,
      ledger_id: selectedLedger.ledger_id,
      user_id: DEFAULT_USER.user_id,
      transaction_type: 'EXPENSE',
      amount: sumAmount || evt.total_amount,
      merchant_name: evt.event_title,
      category_name: '모임/정산',
      transaction_date: new Date().toISOString(),
      is_asset_transfer: false,
      created_at: new Date().toISOString(),
      note: `[수동 연동] 정식 회원 ${validParticipants.length}명 분할`,
    };

    TRANSACTIONS.unshift(newTx);
    res.json({ success: true, transaction: newTx, linked_count: validParticipants.length });
  });

  // 6~8. MoaDuty / MoaAllowance / MoaLoan -> Stage-2 PostgreSQL Routes (server/routes/stage2V1Routes.ts)

  // 8.5 Life Domains API (모아부릉 / 모아루틴 / 모아목표 REST 엔드포인트 - WP-07)
  app.get('/api/v1/cars/logs', (_req, res) => {
    res.json([]);
  });

  app.get('/api/v1/routines', (_req, res) => {
    res.json([]);
  });

  app.get('/api/v1/goals', (_req, res) => {
    res.json([]);
  });

  // -------------------------------------------------------------
  // 9. Real-time Game Rooms & Cross-Device SSE Relay
  // (Supports: Ladder 'LAD-', Roulette 'ROU-', Settlement 'SET-')
  // -------------------------------------------------------------
  interface GameRoomState {
    roomId: string;
    gameType: 'LADDER' | 'ROULETTE' | 'SETTLEMENT';
    hostTabId: string;
    hostToken: string; // 🔑 [보안] 방장 권한 위조 방지 난수 인증 토큰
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

  // Background cleanup for stale rooms (TTL 2 hours)
  setInterval(() => {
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
  }, 10 * 60 * 1000);

  // 9.1 Create or Update Game Room
  app.post('/api/v1/games/rooms', (req, res) => {
    const { roomId, gameType = 'LADDER', hostTabId, hostName = '호스트', data } = req.body;
    if (!roomId) {
      return res.status(400).json({ error: '방 식별자(roomId)가 필요합니다.' });
    }

    let room = GAME_ROOMS.get(roomId);
    if (!room) {
      // 🔑 방장 고유 보안 인증 토큰 (64bit hex)
      const generatedHostToken = crypto.randomBytes(16).toString('hex');
      room = {
        roomId,
        gameType,
        hostTabId: hostTabId || 'host',
        hostToken: generatedHostToken,
        hostName,
        data: data || {},
        isClosed: false,
        connectedTabs: new Map(),
        lastActive: Date.now(),
        createdAt: Date.now(),
      };
      GAME_ROOMS.set(roomId, room);
    } else {
      room.lastActive = Date.now();
      if (hostTabId) room.hostTabId = hostTabId;
      if (hostName) room.hostName = hostName;
      if (data && !room.isClosed) {
        room.data = { ...room.data, ...data };
      }
    }

    res.json({
      success: true,
      roomId: room.roomId,
      gameType: room.gameType,
      isClosed: Boolean(room.isClosed),
      finalResult: room.finalResult,
      connectedClients: room.connectedTabs.size,
      hostToken: room.hostToken, // 🔑 [핵심] 방장 등록/재등록 시 방장의 hostToken을 100% 보장 반환하여 Race Condition 차단
      data: room.data,
    });
  });

  // 9.2 Get Room State
  app.get('/api/v1/games/rooms/:roomId', (req, res) => {
    const { roomId } = req.params;
    const room = GAME_ROOMS.get(roomId);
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
  app.get('/api/v1/games/rooms/:roomId/events', (req, res) => {
    const { roomId } = req.params;
    const { tabId } = req.query;
    const currentTab = String(tabId || `tab_${Math.random().toString(36).slice(2, 9)}`);

    let room = GAME_ROOMS.get(roomId);
    if (!room) {
      // Auto-initialize if joined directly via shared URL/QR
      const typePrefix = roomId.startsWith('ROU') ? 'ROULETTE' : 'LADDER';
      room = {
        roomId,
        gameType: typePrefix,
        hostTabId: currentTab,
        hostToken: crypto.randomBytes(16).toString('hex'),
        hostName: '호스트',
        data: {},
        connectedTabs: new Map(),
        lastActive: Date.now(),
        createdAt: Date.now(),
      };
      GAME_ROOMS.set(roomId, room);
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
  app.post('/api/v1/games/rooms/:roomId/action', (req, res) => {
    const { roomId } = req.params;
    const { action, senderTabId } = req.body;
    const providedHostToken = req.headers['x-host-token'] || req.body?.hostToken || req.query?.hostToken;

    const room = GAME_ROOMS.get(roomId);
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
      // room에 hostToken이 설정되어 있는데 요청자의 토큰과 일치하지 않는 경우
      if (room.hostToken && room.hostToken !== providedHostToken) {
        console.warn(`[Action 403 Forbidden] Action '${action.type}' denied for room '${roomId}'. room.hostToken=${room.hostToken?.slice(0, 6)}..., provided=${providedHostToken ? String(providedHostToken).slice(0, 6) + '...' : 'none'}`);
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
          const canEdit = !m.claimedBy || m.claimedBy === senderTabId || providedHostToken === room.hostToken;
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
          const canEdit = !m.claimedBy || m.claimedBy === senderTabId || providedHostToken === room.hostToken;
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

    res.json({ success: true, broadcastCount: room.connectedTabs.size });
  });

  // 9.5 Leave Room & Immediate Seat Release (Supports navigator.sendBeacon upon tab close)
  app.post('/api/v1/games/rooms/:roomId/leave', (req, res) => {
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

    const room = GAME_ROOMS.get(roomId);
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

  // 10. Read-Only Isolated AI Honeypot / Decoy Sandbox Routes (WP-03)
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

  app.get('/api/v1/decoy/audit-logs', (_req, res) => {
    res.json(getDecoyAuditLogs());
  });

  // -------------------------------------------------------------
  // Dev & Static Serving Setup
  // -------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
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
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[MoaBogo] Server is running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[MoaBogo] Fatal startup error:', err);
  process.exit(1);
});
