import React, { useState, useRef, useEffect } from 'react';
import { GripHorizontal, Zap, X, Coins, Clock } from 'lucide-react';

/** [ELM-QCK-01] 전역 플로팅 빠른등록 도크 Props */
export interface ElmQck01Props {
  /** [빠른 머니등록 콜백] 빠른 가계부/OCR 시트 오픈 */
  onOpenMoney: () => void;
  /** [빠른 수행등록 콜백] 빠른 당번 수행 시트 오픈 */
  onOpenDuty: () => void;
  /** [초기 Y 위치] 상단 헤더 아래 초기 top 오프셋(px) */
  initialTop?: number;
  /** [추가 클래스] 외부 스타일 클래스 */
  className?: string;
}

/**
 * [ELM-QCK-01] 플로팅 빠른등록 도크 컴포넌트
 * - 목적: 우측 벽면에 밀착된 미니멀 도크로 상하 위치 드래그(136px 상한)와 머니·수행 빠른 등록 시트 진입을 제공한다.
 */
export const ElmQck01: React.FC<ElmQck01Props> = ({
  onOpenMoney,
  onOpenDuty,
  initialTop = 136,
  className = '',
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [topPos, setTopPos] = useState(initialTop);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartY = useRef(0);
  const initialTopRef = useRef(initialTop);

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    dragStartY.current = e.clientY;
    initialTopRef.current = topPos;
  };

  useEffect(() => {
    if (!isDragging) return;

    const handlePointerMove = (e: PointerEvent) => {
      const deltaY = e.clientY - dragStartY.current;
      // 상단 헤더와 겹치지 않도록 136px 이상, 하단 내비게이션과 겹치지 않게 클램핑한다.
      const maxTop = typeof window !== 'undefined' ? Math.max(200, window.innerHeight - 80) : 600;
      const newTop = Math.max(136, Math.min(maxTop, initialTopRef.current + deltaY));
      setTopPos(newTop);
    };

    const handlePointerUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isDragging]);

  return (
    <aside
      aria-label="빠른등록 플로팅 메뉴"
      style={{ top: `${topPos}px` }}
      className={`fixed right-0 z-30 flex flex-col items-end select-none transition-shadow ${className}`}
    >
      <div
        onPointerDown={handlePointerDown}
        className="w-5 h-3.5 mb-1 flex items-center justify-center cursor-ns-resize bg-slate-800/85 hover:bg-slate-900 text-slate-300 hover:text-white rounded-l-md shadow-md backdrop-blur-md transition-all active:scale-95 touch-none"
        title="상하 위치 이동 핸들 (상단 헤더 경계선 상한 유지)"
      >
        <GripHorizontal className="w-3 h-3" />
      </div>

      {!isExpanded ? (
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          className="w-5 h-9 rounded-l-lg bg-gradient-to-br from-indigo-600 to-indigo-700 text-white shadow-md hover:shadow-indigo-500/25 flex items-center justify-center transition-all hover:w-6 active:scale-95 cursor-pointer"
          title="빠른등록 열기 (가로 슬림 컴팩트)"
        >
          <Zap className="w-3 h-3 fill-amber-300 text-amber-300" />
        </button>
      ) : (
        <div className="mr-1 sm:mr-2 max-w-[calc(100vw-16px)] flex flex-col gap-2 p-2 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 shadow-2xl animate-in fade-in zoom-in-95">
          <div className="flex items-center justify-between pb-1.5 px-1 border-b border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
              빠른등록
            </span>
            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="접기"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onOpenMoney();
              setIsExpanded(false);
            }}
            className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/80 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-xl transition-all min-h-[44px] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Coins className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="whitespace-nowrap shrink-0">빠른 머니 등록</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenDuty();
              setIsExpanded(false);
            }}
            className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/80 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-xl transition-all min-h-[44px] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Clock className="w-4 h-4 text-indigo-500 shrink-0" />
            <span className="whitespace-nowrap shrink-0">빠른 수행 등록</span>
          </button>
        </div>
      )}
    </aside>
  );
};
