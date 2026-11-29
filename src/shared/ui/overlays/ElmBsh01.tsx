import React, { useState, useRef, useEffect, useId } from 'react';
import { X } from 'lucide-react';

/** [ELM-BSH-01] 바텀시트 / 이동형 팝업 모달 Props */
export interface ElmBsh01Props {
  /** [열림 여부] 모달 표시 상태 */
  isOpen: boolean;
  /** [닫기 콜백] 닫기 버튼·Escape·백드롭 클릭 시 실행 */
  onClose: () => void;
  /** [제목] 상단 헤더 제목 */
  title: string;
  /** [배지] 제목 우측 배지 텍스트 */
  badge?: string;
  /** [최대 너비] Tailwind max-w-* 클래스 */
  maxWidth?: string;
  /** [드래그 가능] 상단 핸들로 화면 내 이동 허용 여부 */
  draggable?: boolean;
  /** [하단 푸터] 고정 하단 액션 영역 */
  footer?: React.ReactNode;
  /** [본문 콘텐츠] 단독 스크롤 본문 영역 */
  children: React.ReactNode;
}

/**
 * [ELM-BSH-01] 바텀시트 / 이동형 팝업 모달 컴포넌트
 * - 목적: 고정 3분할(헤더·단독 스크롤 본문·푸터)과 상단 드래그 핸들을 결합한 표준 시트 모달이다.
 * - 핵심 분기: 핸들 드래그 시 뷰포트 12px 안전 마진으로 클램핑하고, 이동 상태에서는 `rounded-2xl` 플로팅 외형으로 전환한다.
 */
export const ElmBsh01: React.FC<ElmBsh01Props> = ({
  isOpen,
  onClose,
  title,
  badge,
  maxWidth = 'max-w-lg',
  draggable = true,
  footer,
  children,
}) => {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const suppressBackdropCloseRef = useRef(false);
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setOffset({ x: 0, y: 0 });
      setIsDragging(false);
      suppressBackdropCloseRef.current = false;
      dragStateRef.current = null;
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (suppressTimerRef.current) {
        clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isDragging) return;

    const updatePosition = (clientX: number, clientY: number) => {
      const state = dragStateRef.current;
      if (!state) return;
      const rawX = state.originX + (clientX - state.startX);
      const rawY = state.originY + (clientY - state.startY);
      // 모달이 화면 경계를 벗어나지 않도록 min/max 범위로 클램핑한다.
      const nextX = Math.min(state.maxX, Math.max(state.minX, rawX));
      const nextY = Math.min(state.maxY, Math.max(state.minY, rawY));
      setOffset({ x: nextX, y: nextY });
    };

    const handlePointerMove = (e: MouseEvent) => {
      updatePosition(e.clientX, e.clientY);
    };
    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      e.preventDefault();
      updatePosition(e.touches[0].clientX, e.touches[0].clientY);
    };
    const handleEnd = () => {
      setIsDragging(false);
      dragStateRef.current = null;
      if (suppressTimerRef.current) clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = setTimeout(() => {
        suppressBackdropCloseRef.current = false;
      }, 80);
    };

    window.addEventListener('mousemove', handlePointerMove);
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleEnd);
    window.addEventListener('touchcancel', handleEnd);

    return () => {
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleEnd);
      window.removeEventListener('touchcancel', handleEnd);
    };
  }, [isDragging]);

  const startDrag = (clientX: number, clientY: number) => {
    if (!draggable || !sheetRef.current) return;
    const rect = sheetRef.current.getBoundingClientRect();
    const baseLeft = rect.left - offset.x;
    const baseTop = rect.top - offset.y;
    const margin = 12;

    const minX = margin - baseLeft;
    const maxX = Math.max(minX, window.innerWidth - margin - (baseLeft + rect.width));
    const minY = margin - baseTop;
    const maxY = Math.max(minY, window.innerHeight - margin - (baseTop + rect.height));

    suppressBackdropCloseRef.current = true;
    dragStateRef.current = {
      startX: clientX,
      startY: clientY,
      originX: offset.x,
      originY: offset.y,
      minX,
      maxX,
      minY,
      maxY,
    };
    setIsDragging(true);
  };

  if (!isOpen) return null;

  const isMoved = Math.abs(offset.x) > 2 || Math.abs(offset.y) > 2;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDragging && !suppressBackdropCloseRef.current) {
          onClose();
        }
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
        className={`w-full ${maxWidth} bg-white dark:bg-zinc-900 ${
          isMoved ? 'rounded-2xl border' : 'rounded-t-2xl border-t sm:border-x'
        } shadow-2xl max-h-[85vh] flex flex-col overflow-hidden border-slate-200 dark:border-zinc-800 ${
          isDragging ? 'select-none' : 'transition-[border-radius] duration-150'
        }`}
      >
        {/* 고정 상단 헤더 영역 (이동용 드래그 핸들 + 타이틀 + 닫기) */}
        <div className="px-6 pt-2 pb-3 border-b border-slate-100 dark:border-zinc-800 shrink-0 bg-white dark:bg-zinc-900">
          <div
            role="slider"
            aria-label="팝업 위치 이동 핸들 (드래그하여 이동, 더블클릭 또는 Enter 시 원위치)"
            aria-valuemin={-400}
            aria-valuemax={400}
            aria-valuenow={Math.round(offset.y)}
            tabIndex={0}
            title="드래그하여 화면 내 위치 이동 · 더블클릭 시 원위치"
            onMouseDown={(e) => {
              e.preventDefault();
              startDrag(e.clientX, e.clientY);
            }}
            onTouchStart={(e) => {
              if (e.touches.length > 0) {
                startDrag(e.touches[0].clientX, e.touches[0].clientY);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ' || e.key === '0') {
                e.preventDefault();
                setOffset({ x: 0, y: 0 });
              }
            }}
            onDoubleClick={() => setOffset({ x: 0, y: 0 })}
            className={`w-full py-2.5 flex items-center justify-center touch-none select-none group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg ${
              draggable
                ? isDragging
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : 'cursor-default'
            }`}
          >
            <div
              className={`w-14 h-1.5 rounded-full transition-colors ${
                isDragging
                  ? 'bg-indigo-500 dark:bg-indigo-400'
                  : 'bg-slate-300 dark:bg-zinc-700 group-hover:bg-indigo-400 dark:group-hover:bg-indigo-500'
              }`}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h3 id={titleId} className="text-base font-bold text-slate-900 dark:text-zinc-100 leading-none truncate">
                {title}
              </h3>
              {badge && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 whitespace-nowrap shrink-0">
                  {badge}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">{children}</div>

        {footer && (
          <div className="px-6 py-3 border-t border-slate-100 dark:border-zinc-800 shrink-0 bg-white dark:bg-zinc-900">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
