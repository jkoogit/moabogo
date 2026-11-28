// ============================================================================
// src/app/QuickActionHost.tsx
// 전역 빠른 등록 호스트 (WP-04 수평 SCR_QCK_* 참조 해소 + WP-05 lazy 시트 분할)
// ============================================================================

import React, { Suspense, useState } from 'react';
import { ElmQck01, ElmToast01 } from '../sample/elements/Tokens';
import { useRepositories } from './RepositoryContext';
import { LazyQuickDutyScreen, LazyQuickMoneyScreen } from './screenRegistry';

export interface QuickActionHostProps {
  isLoggedIn: boolean;
  currentScreen: string;
  isOffline: boolean;
}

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
      )}

      {quickPopupMode === 'DUTY' && (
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
      )}

      <ElmToast01
        message={quickToast}
        type="success"
        onClose={() => setQuickToast(null)}
      />
    </>
  );
};
