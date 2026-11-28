// ============================================================================
// src/app/ScrollTopFloatingWidget.tsx
// 전역 스크롤 최상단/최하단 플로팅 제어 위젯 (WP-05 App.tsx 분해)
// ============================================================================

import React, { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown } from 'lucide-react';

export interface ScrollTopFloatingWidgetProps {
  visible: boolean;
  resolvedTheme: string;
  isDark: boolean;
  onScrollToTop: () => void;
  onScrollToBottom: () => void;
}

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
      className="fixed right-3 sm:right-6 bottom-20 sm:bottom-6 z-35 flex flex-col items-end gap-1.5 animate-in fade-in slide-in-from-bottom-2 duration-200 select-none"
      aria-label="화면 스크롤 제어"
    >
      {expanded && (
        <div
          className={`p-1.5 rounded-2xl border shadow-xl flex flex-col gap-1 backdrop-blur-md animate-in zoom-in-95 duration-150 ${
            resolvedTheme === 'dawn'
              ? 'bg-[#0d1838]/95 border-[#1e3a6d] text-white shadow-blue-900/30'
              : isDark
              ? 'bg-zinc-900/95 border-zinc-700 text-zinc-100 shadow-black/50'
              : 'bg-white/95 border-slate-200 text-slate-800 shadow-slate-300/50'
          }`}
        >
          <button
            type="button"
            onClick={onScrollToTop}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
            title="페이지 맨 위로 이동"
          >
            <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>최상단으로</span>
          </button>
          <button
            type="button"
            onClick={onScrollToBottom}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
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
            ? 'bg-[#132247]/90 border-[#254680] text-white shadow-blue-900/30 hover:border-blue-400'
            : isDark
            ? 'bg-zinc-800/90 border-zinc-700 text-zinc-100 shadow-black/40 hover:border-zinc-500'
            : 'bg-white/95 border-slate-200 text-slate-800 shadow-slate-300/60 hover:border-indigo-300'
        }`}
      >
        <button
          type="button"
          onClick={onScrollToTop}
          className="p-2 rounded-full hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer flex items-center gap-1 active:scale-95"
          title="맨 위로 이동 (Scroll to Top)"
        >
          <ArrowUp className="w-4 h-4 stroke-[2.5]" />
          <span className="text-[11px] font-bold px-1 hidden xs:inline">TOP</span>
        </button>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 transition-colors cursor-pointer border-l border-slate-200 dark:border-zinc-700"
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
