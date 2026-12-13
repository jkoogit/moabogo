import React, { useState, useEffect } from 'react';
import { ArrowUp, Camera, Plus, Sparkles } from 'lucide-react';

/** [ELM-FAB-01] 우측 하단 스피드다이얼 & 최상단이동 FAB Props */
export interface ElmFab01Props {
  /** [상단이동 콜백] 위로가기 버튼 클릭 시 추가 실행 */
  onTopClick?: () => void;
  /** [OCR 콜백] 영수증 스캔 메뉴 선택 시 실행 */
  onOcrClick?: () => void;
  /** [빠른지출 콜백] 빠른 머니/지출 등록 메뉴 선택 시 실행 */
  onQuickExpenseClick?: () => void;
  /** [빠른당번 콜백] 당번 빠른수행 메뉴 선택 시 실행 */
  onQuickDutyClick?: () => void;
  /** [상단이동 버튼 노출] 외부 제어 스크롤 표시 여부 */
  showScrollTop?: boolean;
  /** [추가 클래스] 플로팅 위치 커스텀 클래스 */
  className?: string;
}

/**
 * [ELM-FAB-01] 상단이동 & 스피드다이얼 플로팅 액션 버튼 컴포넌트
 * - 목적: 스크롤 시 최상단 이동 버튼과 +/✕ 회전 토글 빠른 실행 메뉴(OCR·지출·당번)를 제공한다.
 */
export const ElmFab01: React.FC<ElmFab01Props> = ({
  onTopClick,
  onOcrClick,
  onQuickExpenseClick,
  onQuickDutyClick,
  showScrollTop,
  className = '',
}) => {
  const [expanded, setExpanded] = useState(false);
  const [internalScrolled, setInternalScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      setInternalScrolled(y > 80);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const isVisibleTop = showScrollTop !== undefined ? showScrollTop : internalScrolled;

  const scrollToTop = () => {
    if (onTopClick) onTopClick();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.documentElement.scrollTo({ top: 0, behavior: 'smooth' });
    const mainEl = document.querySelector('main');
    if (mainEl) mainEl.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <aside
      aria-label="빠른 실행 및 스크롤 플로팅 버튼"
      className={`fixed z-30 flex flex-col items-end gap-2.5 select-none ${
        className || 'bottom-20 sm:bottom-6 right-3 sm:right-6'
      }`}
    >
      {expanded && (
        <div className="flex flex-col items-end gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              onOcrClick && onOcrClick();
            }}
            className="flex items-center gap-2 px-3.5 py-2 bg-white/95 dark:bg-zinc-800/95 text-slate-800 dark:text-zinc-100 text-xs font-bold rounded-full shadow-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-700/80 transition-transform hover:scale-105 cursor-pointer backdrop-blur-md"
          >
            <Camera className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>📷 OCR 영수증 스캔</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              onQuickExpenseClick && onQuickExpenseClick();
            }}
            className="flex items-center gap-2 px-3.5 py-2 bg-white/95 dark:bg-zinc-800/95 text-slate-800 dark:text-zinc-100 text-xs font-bold rounded-full shadow-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-700/80 transition-transform hover:scale-105 cursor-pointer backdrop-blur-md"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>➕ 빠른 머니/지출 등록</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              onQuickDutyClick && onQuickDutyClick();
            }}
            className="flex items-center gap-2 px-3.5 py-2 bg-white/95 dark:bg-zinc-800/95 text-slate-800 dark:text-zinc-100 text-xs font-bold rounded-full shadow-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-700/80 transition-transform hover:scale-105 cursor-pointer backdrop-blur-md"
          >
            <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
            <span>🧹 당번 빠른수행</span>
          </button>
        </div>
      )}

      <div className="flex items-center gap-2">
        {isVisibleTop && (
          <button
            type="button"
            onClick={scrollToTop}
            title="화면 맨 위로"
            className="w-10 h-10 rounded-full bg-white/95 dark:bg-zinc-800/95 text-slate-700 dark:text-zinc-200 shadow-md border border-slate-200 dark:border-zinc-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-zinc-700 transition-all hover:scale-105 active:scale-95 cursor-pointer backdrop-blur-md animate-in fade-in zoom-in-95 duration-150"
          >
            <ArrowUp className="w-4 h-4 stroke-[2.5]" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className={`w-12 h-12 rounded-full shadow-xl flex items-center justify-center text-white transition-all transform hover:scale-105 active:scale-95 cursor-pointer ${
            expanded
              ? 'bg-slate-800 dark:bg-zinc-700 rotate-45'
              : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-500/25'
          }`}
          title={expanded ? '빠른 메뉴 닫기' : '빠른 메뉴 열기'}
        >
          <Plus className="w-6 h-6 stroke-[2.5] transition-transform duration-200" />
        </button>
      </div>
    </aside>
  );
};
