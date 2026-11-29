// ============================================================================
// src/widgets/shell/ScrollTopFloatingWidget.tsx
// 전역 스크롤 최상단/최하단 플로팅 제어 위젯 (WP-04 / WP-05)
// ============================================================================

import React, { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown } from 'lucide-react';

/** [ScrollTopFloatingWidget] 전역 플로팅 스크롤 제어 Props */
export interface ScrollTopFloatingWidgetProps {
  /** [노출 여부] 일정 스크롤(140px) 초과 시 표시 */
  visible: boolean;
  /** [해석된 테마] light | dark | dawn */
  resolvedTheme: string;
  /** [다크 테마 여부] */
  isDark: boolean;
  /** [최상단 이동 콜백] */
  onScrollToTop: () => void;
  /** [최하단 이동 콜백] */
  onScrollToBottom: () => void;
}

/**
 * [플로팅 스크롤 위젯] 화면 우하단에서 최상단/최하단 스크롤 이동 버튼을 제공한다.
 * - 표준 z-index 스케일(`z-30` floating)을 사용하여 모달(`z-50`) 및 토스트(`z-60`)와 겹치지 않는다.
 */
export const ScrollTopFloatingWidget: React.FC<ScrollTopFloatingWidgetProps> = ({
  visible,
  resolvedTheme,
  isDark,
  onScrollToTop,
  onScrollToBottom,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!visible) return null;

  return (
    <aside
      className="fixed right-3 sm:right-6 bottom-20 sm:bottom-6 z-30 flex flex-col items-end gap-1.5 animate-in fade-in slide-in-from-bottom-2 duration-200 select-none"
      aria-label="화면 스크롤 제어"
    >
      {expanded && (
        <div
          className={`p-1.5 rounded-2xl border shadow-xl flex flex-col gap-1 backdrop-blur-md animate-in zoom-in-95 duration-150 ${
            resolvedTheme === 'dawn'
              ? 'bg-[#f0f7ff]/95 border-[#aed2f8] text-[#0d2746] shadow-blue-200/50'
              : isDark
                ? 'bg-zinc-900/95 border-zinc-700 text-zinc-100 shadow-black/50'
                : 'bg-white/95 border-slate-200 text-slate-800 shadow-slate-300/50'
          }`}
        >
          <button
            type="button"
            onClick={onScrollToTop}
            className="min-h-[44px] sm:min-h-[36px] flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            title="페이지 맨 위로 이동"
          >
            <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>최상단으로</span>
          </button>
          <button
            type="button"
            onClick={onScrollToBottom}
            className="min-h-[44px] sm:min-h-[36px] flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            title="페이지 맨 아래로 이동"
          >
            <ArrowDown className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>최하단으로</span>
          </button>
        </div>
      )}

      <div
        className={`flex items-center p-1 rounded-full border shadow-lg backdrop-blur-md transition-all ${
          resolvedTheme === 'dawn'
            ? 'bg-[#f0f7ff]/95 border-[#aed2f8] text-[#0d2746] shadow-blue-200/50 hover:border-blue-400'
            : isDark
              ? 'bg-zinc-800/90 border-zinc-700 text-zinc-100 shadow-black/40 hover:border-zinc-500'
              : 'bg-white/95 border-slate-200 text-slate-800 shadow-slate-300/60 hover:border-indigo-300'
        }`}
      >
        <button
          type="button"
          onClick={onScrollToTop}
          aria-label="맨 위로 이동"
          className="min-w-[44px] min-h-[44px] px-2.5 rounded-full hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer flex items-center justify-center gap-1 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          title="맨 위로 이동 (Scroll to Top)"
        >
          <ArrowUp className="w-4 h-4 stroke-[2.5]" />
          <span className="text-[11px] font-bold px-0.5 hidden xs:inline">TOP</span>
        </button>

        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? '스크롤 이동 옵션 접기' : '스크롤 이동 옵션 펼치기'}
          onClick={() => setExpanded((prev) => !prev)}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 transition-colors cursor-pointer border-l border-slate-200 dark:border-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          title={expanded ? '옵션 접기' : '이동 옵션 펼치기'}
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              expanded ? 'rotate-180 text-indigo-500' : ''
            }`}
          />
        </button>
      </div>
    </aside>
  );
};
