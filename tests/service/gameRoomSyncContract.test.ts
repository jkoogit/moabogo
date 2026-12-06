import assert from 'node:assert/strict';
import test from 'node:test';
import { apiClient } from '../../src/services/apiClient';
import { createLadderSyncChannel } from '../../src/widgets/game/ladder/ladderSyncChannel';
import { createRouletteSyncChannel } from '../../src/widgets/game/roulette/rouletteSyncChannel';
import { dispatchLadderSyncMessage } from '../../src/widgets/game/ladder/ladderRoomMessageHandler';
import type { LadderGoal, LadderRung } from '../../src/widgets/game/ladder/types';
import type { Participant } from '../../src/widgets/game/types';

test('apiClient preserves camelCase request and dynamic Record keys when transformRequest/Response are false', async () => {
  const originalFetch = globalThis.fetch;
  let capturedBody: Record<string, unknown> | null = null;

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    capturedBody = JSON.parse(String(init?.body || '{}'));
    return new Response(
      JSON.stringify({
        success: true,
        hostToken: 'tok_abc123',
        room: {
          isClosed: false,
          data: {
            ladderResult: {
              m_171234_0: { goalIndex: 1, text: '당첨', isWinner: true },
            },
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const res = await apiClient.post<{
      hostToken: string;
      room: { data: { ladderResult: Record<string, { isWinner: boolean }> } };
    }>(
      '/api/v1/games/rooms',
      {
        roomId: 'LAD-999999',
        gameType: 'LADDER',
        hostTabId: 'tab_host_1',
        data: { ladderGoals: [{ text: '당첨', icon: '🎁' }] },
      },
      { transformRequest: false, transformResponse: false }
    );

    assert.equal(capturedBody?.['roomId'], 'LAD-999999');
    assert.equal(capturedBody?.['gameType'], 'LADDER');
    assert.equal(capturedBody?.['hostTabId'], 'tab_host_1');
    assert.equal('room_id' in (capturedBody || {}), false);
    assert.equal(res.hostToken, 'tok_abc123');
    assert.equal(res.room.data.ladderResult['m_171234_0']?.isWinner, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('createLadderSyncChannel & createRouletteSyncChannel dispatch camelCase action payloads to server', async () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = (globalThis as { window?: unknown }).window;
  const capturedPayloads: Array<{ url: string; body: Record<string, unknown>; hostHeader: string | null }> = [];

  (globalThis as { window?: unknown }).window = {
    localStorage: { setItem: () => undefined, getItem: () => null },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    capturedPayloads.push({
      url: String(input),
      body: JSON.parse(String(init?.body || '{}')),
      hostHeader: headers.get('x-host-token'),
    });
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const ladderCh = createLadderSyncChannel('LAD-ABC123', 'tab_host', () => undefined);
    ladderCh.send(
      {
        type: 'PLAY_LADDER',
        skipTrace: true,
        speed: 1.5,
        revealedGoals: { m_1: true },
      },
      'host_tok_1'
    );

    const rouletteCh = createRouletteSyncChannel('ROU-XYZ789', 'tab_host', () => undefined);
    rouletteCh.send(
      {
        type: 'SPIN_ROULETTE',
        targetAngle: 720,
        duration: 4000,
        chosenItem: { id: 'item_1', name: '아메리카노', avatar: '☕', color: '#000' },
      },
      'host_tok_2'
    );

    await new Promise((r) => setTimeout(r, 10));

    assert.equal(capturedPayloads.length, 2);
    assert.equal(capturedPayloads[0].body['senderTabId'], 'tab_host');
    assert.equal(capturedPayloads[0].body['hostToken'], 'host_tok_1');
    assert.equal((capturedPayloads[0].body['action'] as Record<string, unknown>)['skipTrace'], true);
    assert.equal('skip_trace' in (capturedPayloads[0].body['action'] as Record<string, unknown>), false);

    assert.equal(capturedPayloads[1].body['senderTabId'], 'tab_host');
    assert.equal((capturedPayloads[1].body['action'] as Record<string, unknown>)['targetAngle'], 720);
    assert.equal('target_angle' in (capturedPayloads[1].body['action'] as Record<string, unknown>), false);

    ladderCh.close();
    rouletteCh.close();
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  }
});

test('dispatchLadderSyncMessage syncs ladderRungs, prevStoreIdRef, and prevSettingsKeyRef cleanly', () => {
  const members: Participant[] = [
    { id: 'm_1', name: '참가자 1', avatar: '🐶', color: '#111', bgLight: '#eee', weight: 10 },
    { id: 'm_2', name: '참가자 2', avatar: '🐱', color: '#222', bgLight: '#ddd', weight: 10 },
  ];
  const goals: LadderGoal[] = [
    { text: '당첨', icon: '🎁' },
    { text: '통과', icon: '🎉' },
  ];
  const rungs: LadderRung[] = [{ col: 0, yRatio: 0.4 }];

  const sentMessages: unknown[] = [];
  let appliedRungs: LadderRung[] | null = null;
  const prevStoreIdRef = { current: undefined as string | undefined };
  const prevSettingsKeyRef = { current: '2:1:m_1:10,m_2:10' };

  const baseCtx = {
    roomId: 'LAD-TEST01',
    currentTabId: 'tab_host',
    channel: { send: (m: unknown) => sentMessages.push(m), close: () => undefined },
    members,
    isRoomHost: true,
    winnerCount: 1,
    useLadderWeight: false,
    customLadderRungs: rungs,
    ladderRungs: rungs,
    ladderGoals: goals,
    selectedStore: null,
    clearTracingTimers: () => undefined,
    ensureTracerVisible: () => undefined,
    membersRef: { current: members },
    ladderGoalsRef: { current: goals },
    ladderSeedRef: { current: 12345 },
    winnerCountRef: { current: 1 },
    useLadderWeightRef: { current: false },
    ladderSpeedRef: { current: 1 },
    selectedStoreRef: { current: null },
    ladderResultRef: { current: null },
    revealedGoalsRef: { current: {} },
    revealedGoalColsRef: { current: {} },
    isRoomClosedRef: { current: false },
    prevMembersCountRef: { current: 2 },
    prevWinnerCountRef: { current: 1 },
    prevStoreIdRef,
    prevSettingsKeyRef,
    showToastRef: { current: () => undefined },
    handlePlayLadderRef: { current: () => undefined },
    handleProceedRef: { current: () => undefined },
    setMembers: () => undefined,
    setLadderGoals: () => undefined,
    setWinnerCount: () => undefined,
    setUseLadderWeight: () => undefined,
    setLadderSpeed: () => undefined,
    setSelectedStore: () => undefined,
    setLadderSeed: () => undefined,
    setCustomLadderRungs: (val: LadderRung[] | null) => {
      if (typeof val !== 'function') appliedRungs = val;
    },
    setLadderResult: () => undefined,
    setRevealedGoals: () => undefined,
    setRevealedGoalCols: () => undefined,
    setArrivalPopup: () => undefined,
    setIsResultModalOpen: () => undefined,
    setIsLadderTracing: () => undefined,
    setActiveTracingMemberIndex: () => undefined,
    setCurrentTracerPosition: () => undefined,
    setCurrentTracedTrail: () => undefined,
    setIsRoomClosed: () => undefined,
    setIsGuestCloseNoticeOpen: () => undefined,
    setConnectedClients: () => undefined,
  };

  // 1) Host responds to SYNC_REQUEST with ladderRungs included
  dispatchLadderSyncMessage({ type: 'SYNC_REQUEST', senderTabId: 'tab_guest' }, baseCtx as never);
  assert.equal(sentMessages.length, 1);
  const reply = sentMessages[0] as { type: string; state: { ladderRungs?: LadderRung[] } };
  assert.equal(reply.type, 'SYNC_STATE');
  assert.deepEqual(reply.state.ladderRungs, rungs);

  // 2) Guest receives SYNC_STATE and updates ladderRungs & prevStoreIdRef
  dispatchLadderSyncMessage(
    {
      type: 'SYNC_STATE',
      state: {
        roomId: 'LAD-TEST01',
        hostTabId: 'tab_host',
        members,
        ladderGoals: goals,
        ladderSeed: 12345,
        ladderRungs: rungs,
        winnerCount: 1,
        useLadderWeight: false,
        ladderSpeed: 1,
        selectedStore: { id: 'store_99', name: '테스트카페', category: 'CAFE', menus: [] },
        timestamp: Date.now(),
      },
    },
    { ...baseCtx, isRoomHost: false } as never
  );
  assert.deepEqual(appliedRungs, rungs);
  assert.equal(prevStoreIdRef.current, 'store_99');

  // 3) Guest receives UPDATE_WINNER_COUNT and updates prevSettingsKeyRef
  dispatchLadderSyncMessage({ type: 'UPDATE_WINNER_COUNT', winnerCount: 2, goals }, {
    ...baseCtx,
    isRoomHost: false,
  } as never);
  assert.equal(prevSettingsKeyRef.current, '2:2:m_1:10,m_2:10');
});
