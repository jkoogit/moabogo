// ============================================================================
// src/app/RepositoryContext.tsx
// 애플리케이션 최상위 Composition Root (WP-02 / WP-04 / WP-05)
// - DataSourceMode 전환에 따른 어댑터 주입 및 Repository·SyncEngine 생명주기 관리
// - useApiQuery + services/index 실연결 및 전역 QuickActionHost 제공
// ============================================================================

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Ledger } from '../contracts';
import { useApiQuery } from '../hooks/useApi';
import { authRepository } from '../services/repositories/authRepository';
import {
  carRepository,
  dutyRepository,
  financeRepository,
  gamePresetRepository,
  goalRepository,
  governanceRepository,
  initSyncEngine,
  ledgerRepository,
  offlineRepository,
  preferencesRepository,
  routineRepository,
  toLegacyLedger,
  type DataSourceMode,
  type ICarRepository,
  type IDutyRepository,
  type IFinanceRepository,
  type IGamePresetRepository,
  type IGoalRepository,
  type IGovernanceRepository,
  type ILedgerRepository,
  type IOfflineRepository,
  type IPreferencesRepository,
  type IRoutineRepository,
} from '../services';
import { registerRuntimeAdapters } from '../adapters/runtime/runtimeStorageAdapter';

export type QuickActionMode = 'MONEY' | 'DUTY' | null;

export interface RepositoryContextValue {
  /** 현재 데이터 소스 동작 모드 (LOCAL_ONLY | API_WITH_LOCAL_FALLBACK | API_ONLY) */
  dataSourceMode: DataSourceMode;
  setDataSourceMode: (mode: DataSourceMode) => void;
  /** 가계부 목록 (DI 경유 조회 결과, 장애 시 빈 배열 유지) */
  ledgers: Ledger[];
  isLedgersLoading: boolean;
  refreshLedgers: () => Promise<unknown>;
  /** 오프라인 동기화 큐 대기 건수 */
  pendingQueueCount: number;
  /** 전역 빠른 입력 팝업 제어 (SCR_DSH_01 등 수평 SCR_QCK_* import 해소용) */
  quickPopupMode: QuickActionMode;
  openQuickAction: (mode: Exclude<QuickActionMode, null>) => void;
  closeQuickAction: () => void;
  /** DI Repository 인스턴스 접근자 (FND-03-02 추상 포트 인터페이스 바인딩) */
  repositories: {
    ledger: ILedgerRepository;
    finance: IFinanceRepository;
    offline: IOfflineRepository;
    preferences: IPreferencesRepository;
    goal: IGoalRepository;
    car: ICarRepository;
    routine: IRoutineRepository;
    duty: IDutyRepository;
    gamePreset: IGamePresetRepository;
    governance: IGovernanceRepository;
  };
}

const IS_PRODUCTION =
  (import.meta as ImportMeta & { env?: { MODE?: string } }).env?.MODE === 'production';

const DEFAULT_FALLBACK_MODE: DataSourceMode = IS_PRODUCTION
  ? 'API_ONLY'
  : 'API_WITH_LOCAL_FALLBACK';

// 부트스트랩 시 순수 런타임 IndexedDB/LocalStorage 어댑터는 항상 동기 선등록 (Mock 시드 0건)
registerRuntimeAdapters();

const RepositoryContext = createContext<RepositoryContextValue | null>(null);

export interface RepositoryProviderProps {
  initialMode?: DataSourceMode;
  children: React.ReactNode;
}

export const RepositoryProvider: React.FC<RepositoryProviderProps> = ({
  initialMode = DEFAULT_FALLBACK_MODE,
  children,
}) => {
  const [dataSourceMode, setDataSourceMode] = useState<DataSourceMode>(initialMode);
  const [adaptersReady, setAdaptersReady] = useState<boolean>(
    () => IS_PRODUCTION || initialMode === 'API_ONLY'
  );
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(() =>
    offlineRepository.getPendingCount()
  );
  const [quickPopupMode, setQuickPopupMode] = useState<QuickActionMode>(null);

  useEffect(() => {
    if (IS_PRODUCTION) {
      registerRuntimeAdapters();
      setAdaptersReady(true);
      return;
    }
    let cancelled = false;
    void import('../adapters/local/localRepositoryAdapter')
      .then(({ registerLocalAdapters }) => {
        if (cancelled) return;
        if (dataSourceMode === 'API_ONLY') {
          registerLocalAdapters(false);
          registerRuntimeAdapters();
        } else {
          registerLocalAdapters(true);
        }
        setPendingQueueCount(offlineRepository.getPendingCount());
        setAdaptersReady(true);
      })
      .catch(() => {
        if (!cancelled) setAdaptersReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [dataSourceMode]);

  useEffect(() => {
    const cleanupSync = initSyncEngine();
    const unsubscribeQueue = offlineRepository.subscribeQueueChange(() => {
      setPendingQueueCount(offlineRepository.getPendingCount());
    });
    const handleQuickActionEvent = (event: Event) => {
      const custom = event as CustomEvent<'MONEY' | 'DUTY'>;
      if (custom.detail === 'MONEY' || custom.detail === 'DUTY') {
        setQuickPopupMode(custom.detail);
      }
    };
    window.addEventListener('moabogo:open-quick-action', handleQuickActionEvent);
    setPendingQueueCount(offlineRepository.getPendingCount());
    return () => {
      cleanupSync();
      unsubscribeQueue();
      window.removeEventListener('moabogo:open-quick-action', handleQuickActionEvent);
    };
  }, []);

  const {
    data: ledgerDtos,
    isLoading: isLedgersLoading,
    refetch: refreshLedgers,
  } = useApiQuery(
    (signal) => {
      if (dataSourceMode !== 'LOCAL_ONLY' && !authRepository.getAccessToken()) {
        return Promise.resolve([]);
      }
      return ledgerRepository.listLedgers({ mode: dataSourceMode, signal });
    },
    [dataSourceMode],
    { initialData: [] }
  );

  const ledgers = useMemo(
    () => (ledgerDtos || []).map(toLegacyLedger),
    [ledgerDtos]
  );

  const openQuickAction = useCallback((mode: Exclude<QuickActionMode, null>) => {
    setQuickPopupMode(mode);
  }, []);

  const closeQuickAction = useCallback(() => {
    setQuickPopupMode(null);
  }, []);

  const value = useMemo<RepositoryContextValue>(
    () => ({
      dataSourceMode,
      setDataSourceMode,
      ledgers,
      isLedgersLoading,
      refreshLedgers,
      pendingQueueCount,
      quickPopupMode,
      openQuickAction,
      closeQuickAction,
      repositories: {
        ledger: ledgerRepository,
        finance: financeRepository,
        offline: offlineRepository,
        preferences: preferencesRepository,
        goal: goalRepository,
        car: carRepository,
        routine: routineRepository,
        duty: dutyRepository,
        gamePreset: gamePresetRepository,
        governance: governanceRepository,
      },
    }),
    [
      dataSourceMode,
      ledgers,
      isLedgersLoading,
      refreshLedgers,
      pendingQueueCount,
      quickPopupMode,
      openQuickAction,
      closeQuickAction,
    ]
  );

  return (
    <RepositoryContext.Provider value={value}>
      {adaptersReady ? children : null}
    </RepositoryContext.Provider>
  );
};

/** Composition Root DI 컨텍스트 선택적 조회 훅 (테스트/독립 위젯 환경에서 Provider 미존재 시 null 반환) */
export function useOptionalRepositories(): RepositoryContextValue | null {
  return useContext(RepositoryContext);
}

/** Composition Root DI 컨텍스트 조회 훅 */
export function useRepositories(): RepositoryContextValue {
  const ctx = useContext(RepositoryContext);
  if (!ctx) {
    throw new Error('useRepositories는 RepositoryProvider 내부에서만 사용할 수 있습니다.');
  }
  return ctx;
}
