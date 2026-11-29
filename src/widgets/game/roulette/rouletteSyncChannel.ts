/**
 * [역할] 돌림판(룰렛) 실시간 멀티룸 동기화 채널
 */

import { RouletteSliceItem } from '../types';

export interface RouletteSyncState {
  roomId: string;
  hostTabId: string;
  roulettePresetTitle: string;
  rouletteItems: RouletteSliceItem[];
  selectedWinner: RouletteSliceItem | null;
  useRouletteWeight: boolean;
  excludeWinnerMode: boolean;
  timestamp: number;
}

export type RouletteSyncMessage =
  | { type: 'ROULETTE_SYNC_REQUEST'; senderTabId: string }
  | { type: 'ROULETTE_SYNC_STATE'; state: RouletteSyncState }
  | { type: 'SPIN_ROULETTE'; targetAngle: number; chosenItem: RouletteSliceItem; duration: number }
  | {
      type: 'ROULETTE_SPIN_COMPLETE';
      winner: RouletteSliceItem;
      items?: RouletteSliceItem[];
      excludedItems?: RouletteSliceItem[];
    }
  | { type: 'SYNC_ROULETTE_ITEMS'; items: RouletteSliceItem[]; presetTitle?: string }
  | { type: 'SHUFFLE_ROULETTE_ITEMS'; items: RouletteSliceItem[] }
  | { type: 'UPDATE_ROULETTE_CONFIG'; useRouletteWeight?: boolean; excludeWinnerMode?: boolean }
  | { type: 'SYNC_ROULETTE_RESULT'; winner: RouletteSliceItem | null }
  | { type: 'RESET_ROULETTE' }
  | { type: 'LEAVE_ROOM'; tabId: string }
  | { type: 'CLOSE_ROOM'; finalResult?: RouletteSliceItem | null }
  | { type: 'ROOM_CLOSED'; finalResult?: RouletteSliceItem | null }
  | { type: 'PRESENCE_CHANGE'; connectedClients: number }
  | { type: 'NAVIGATE_GAME_TAB'; targetTab: 'LADDER' | 'ROULETTE' }
  | { type: 'SYNC_GAME_MODAL'; modalType: 'RESULT_MODAL'; isOpen: boolean };

export interface RouletteChannelHandle {
  send: (msg: RouletteSyncMessage, hostToken?: string | null) => void;
  close: () => void;
}

const STORAGE_PREFIX = 'moabogo_roulette_sync_';

export function createRouletteSyncChannel(
  roomId: string,
  currentTabId: string,
  onMessage: (msg: RouletteSyncMessage) => void
): RouletteChannelHandle {
  const channelName = `moabogo_roulette_room_${roomId}`;
  const storageKey = `${STORAGE_PREFIX}${roomId}`;

  // 1. BroadcastChannel (0ms local tab, senderTabId self-echo guard)
  let broadcastChannel: BroadcastChannel | null = null;
  if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    try {
      broadcastChannel = new BroadcastChannel(channelName);
      broadcastChannel.onmessage = (event) => {
        if (event.data) {
          const raw = event.data as { msg?: RouletteSyncMessage; senderTabId?: string } | RouletteSyncMessage;
          if (raw && typeof raw === 'object' && 'msg' in raw && 'senderTabId' in raw) {
            if (raw.senderTabId !== currentTabId && raw.msg) {
              onMessage(raw.msg);
            }
          } else {
            onMessage(raw as RouletteSyncMessage);
          }
        }
      };
    } catch (e) {
      console.warn('Roulette BroadcastChannel failed', e);
    }
  }

  // 2. Server-Sent Events (SSE) remote cross-device stream
  let eventSource: EventSource | null = null;
  if (typeof window !== 'undefined' && 'EventSource' in window) {
    try {
      const sseUrl = `/api/v1/games/rooms/${encodeURIComponent(roomId)}/events?tabId=${encodeURIComponent(currentTabId)}`;
      eventSource = new EventSource(sseUrl);

      eventSource.onmessage = (e) => {
        if (!e.data) return;
        try {
          const payload = JSON.parse(e.data);
          if (payload.type === 'ACTION_RELAY' && payload.action) {
            if (payload.senderTabId !== currentTabId) {
              onMessage(payload.action as RouletteSyncMessage);
            }
          } else if (payload.type === 'PRESENCE_CHANGE') {
            onMessage({
              type: 'PRESENCE_CHANGE',
              connectedClients: payload.connectedClients || 1,
            });
          } else if (payload.type === 'ROOM_CONNECTED') {
            onMessage({
              type: 'PRESENCE_CHANGE',
              connectedClients: payload.connectedClients || 1,
            });
            if (payload.isClosed && payload.finalResult && typeof payload.finalResult === 'object' && 'name' in payload.finalResult) {
              onMessage({
                type: 'CLOSE_ROOM',
                finalResult: payload.finalResult,
              });
            }
            if (payload.data && Array.isArray(payload.data.rouletteItems) && payload.data.rouletteItems.length > 0) {
              onMessage({
                type: 'ROULETTE_SYNC_STATE',
                state: payload.data as RouletteSyncState,
              });
            }
          }
        } catch (err) {
          console.error('[Roulette SSE] Error parsing message', err);
        }
      };
    } catch (err) {
      console.warn('[Roulette SSE] EventSource init failed', err);
    }
  }

  // 3. Storage Event Fallback
  const handleStorageEvent = (e: StorageEvent) => {
    if (e.key === storageKey && e.newValue) {
      try {
        const payload = JSON.parse(e.newValue);
        if (payload && payload.senderTabId !== currentTabId) {
          onMessage(payload.msg as RouletteSyncMessage);
        }
      } catch (err) {
        // ignore
      }
    }
  };

  const handleBeforeUnload = () => {
    try {
      if (broadcastChannel) {
        broadcastChannel.postMessage({ senderTabId: currentTabId, msg: { type: 'LEAVE_ROOM', tabId: currentTabId } });
      }
      if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
        const payload = JSON.stringify({ tabId: currentTabId });
        const blob = new Blob([payload], { type: 'application/json' });
        navigator.sendBeacon(`/api/v1/games/rooms/${encodeURIComponent(roomId)}/leave`, blob);
      }
    } catch (e) {
      // ignore
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorageEvent);
    window.addEventListener('beforeunload', handleBeforeUnload);
  }

  const send = (msg: RouletteSyncMessage, hostToken?: string | null) => {
    if (broadcastChannel) {
      try {
        broadcastChannel.postMessage({ senderTabId: currentTabId, msg });
      } catch (err) {
        // ignore
      }
    }

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify({
            senderTabId: currentTabId,
            timestamp: Date.now(),
            msg,
          })
        );
      } catch (e) {
        // ignore
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (hostToken) {
        headers['x-host-token'] = hostToken;
      }
      const isUrgent = msg.type === 'CLOSE_ROOM' || msg.type === 'LEAVE_ROOM';

      fetch(`/api/v1/games/rooms/${encodeURIComponent(roomId)}/action`, {
        method: 'POST',
        headers,
        keepalive: isUrgent,
        body: JSON.stringify({
          action: msg,
          senderTabId: currentTabId,
          hostToken: hostToken || undefined,
        }),
      })
        .then(async (res) => {
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            console.error(`[Roulette Channel] Remote action dispatch failed (${res.status}):`, errData);
          }
        })
        .catch(() => {
          // ignore
        });
    }
  };

  const close = () => {
    if (broadcastChannel) {
      try {
        broadcastChannel.close();
      } catch (e) {
        // ignore
      }
    }
    if (eventSource) {
      try {
        eventSource.close();
      } catch (e) {
        // ignore
      }
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorageEvent);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    }
  };

  return { send, close };
}

export function saveRouletteRoomSnapshot(roomId: string, state: RouletteSyncState) {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`moabogo_roulette_snapshot_${roomId}`, JSON.stringify(state));
    } catch (e) {
      // ignore
    }
  }
}

export function loadRouletteRoomSnapshot(roomId: string): RouletteSyncState | null {
  if (typeof window !== 'undefined') {
    try {
      const data = window.localStorage.getItem(`moabogo_roulette_snapshot_${roomId}`);
      if (data) return JSON.parse(data) as RouletteSyncState;
    } catch (e) {
      // ignore
    }
  }
  return null;
}
