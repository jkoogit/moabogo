import React from 'react';
import { WifiOff } from 'lucide-react';

/** [ELM-OFF-01] 오프라인 인디케이터 바 Props */
export interface ElmOff01Props {
  /** [오프라인 여부] 네트워크 단절 상태 */
  isOffline: boolean;
  /** [동기화 대기 건수] 로컬 큐에 남은 미동기화 항목 수 */
  pendingCount?: number;
}

/**
 * [ELM-OFF-01] 오프라인 인디케이터 바 컴포넌트
 * - 목적: 오프라인 전환 또는 미동기화 큐 존재 시 최상단 배너로 상태와 대기 건수를 투명하게 안내한다.
 */
export const ElmOff01: React.FC<ElmOff01Props> = ({ isOffline, pendingCount = 0 }) => {
  if (!isOffline && pendingCount === 0) return null;

  return (
    <div className="w-full bg-slate-700 dark:bg-slate-800 border-b border-slate-600 dark:border-slate-700 text-slate-200 text-xs font-medium py-1.5 px-4 flex items-center justify-between shadow-xs sticky top-0 z-40 leading-none transition-colors">
      <div className="flex items-center gap-2 max-w-7xl mx-auto w-full">
        <WifiOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span className="text-slate-200">
          오프라인 모드 활성화됨 : 네트워크 재연결 시 등록 내역이 자동 동기화됩니다.
        </span>
        {pendingCount > 0 && (
          <span className="ml-auto px-2 py-0.5 rounded-full bg-slate-600 dark:bg-slate-700 text-slate-200 text-[11px] font-semibold">
            동기화 대기 {pendingCount}건
          </span>
        )}
      </div>
    </div>
  );
};
