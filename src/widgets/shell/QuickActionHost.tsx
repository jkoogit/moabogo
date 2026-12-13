// ============================================================================
// src/widgets/shell/QuickActionHost.tsx
// 전역 빠른 등록 호스트 (WP-04 수평 SCR_QCK_* 참조 해소 + AppErrorBoundary 시트 격리)
// ============================================================================

import React, { Suspense, useState } from 'react';
import { AppErrorBoundary, ElmQck01, ElmToast01 } from '../../shared/ui';
import { useRepositories } from '../../app/RepositoryContext';
import { LazyQuickDutyScreen, LazyQuickMoneyScreen } from '../../app/screenRegistry';

/** [QuickActionHost] 전역 빠른 등록 도크 및 lazy 시트 호스트 Props */
export interface QuickActionHostProps {
  /** [로그인 여부] 회원 상태일 때 전 화면 도크 노출 */
  isLoggedIn: boolean;
  /** [현재 화면 ID] 게스트·인증 화면에서는 도크 숨김 판단에 사용 */
  currentScreen: string;
  /** [오프라인 여부] 시트 내부 오프라인 배너/저장 모드 전달 */
  isOffline: boolean;
}

/**
 * [전역 빠른 등록 호스트] 우측 플로팅 도크(`ElmQck01`)와 빠른 머니/수행 등록 lazy 시트를 관리한다.
 * - 각 lazy 시트를 독립 `AppErrorBoundary(variant="screen", onReset={closeQuickAction})`로 감싸
 *   시트 내부 오류 시 전체 앱 셸이 무너지지 않도록 격리한다.
 */
export const QuickActionHost: React.FC<QuickActionHostProps> = ({
  isLoggedIn,
  currentScreen,
  isOffline,
}) => {
  const { quickPopupMode, openQuickAction, closeQuickAction } = useRepositories();
  const [quickToast, setQuickToast] = useState<string | null>(null);

  const shouldShowDock =
    isLoggedIn || !['SCR-GNT-01', 'SCR-AUT-01', 'SCR-AUT-02'].includes(currentScreen);

  return (
    <>
      {shouldShowDock && (
        <ElmQck01
          onOpenMoney={() => openQuickAction('MONEY')}
          onOpenDuty={() => openQuickAction('DUTY')}
        />
      )}

      {quickPopupMode === 'MONEY' && (
        <AppErrorBoundary
          scopeLabel="빠른 머니 등록"
          variant="screen"
          onReset={closeQuickAction}
        >
          <Suspense fallback={null}>
            <LazyQuickMoneyScreen
              isOpen
              variant="sheet"
              isOffline={isOffline}
              onClose={closeQuickAction}
              onSuccess={() => {
                closeQuickAction();
                setQuickToast('✓ 빠른 머니등록이 완료되었습니다.');
              }}
            />
          </Suspense>
        </AppErrorBoundary>
      )}

      {quickPopupMode === 'DUTY' && (
        <AppErrorBoundary
          scopeLabel="빠른 수행 등록"
          variant="screen"
          onReset={closeQuickAction}
        >
          <Suspense fallback={null}>
            <LazyQuickDutyScreen
              isOpen
              variant="sheet"
              isOffline={isOffline}
              onClose={closeQuickAction}
              onSuccess={() => {
                closeQuickAction();
                setQuickToast('✓ 빠른 수행등록이 완료되었습니다.');
              }}
            />
          </Suspense>
        </AppErrorBoundary>
      )}

      <ElmToast01
        message={quickToast}
        type="success"
        onClose={() => setQuickToast(null)}
      />
    </>
  );
};
