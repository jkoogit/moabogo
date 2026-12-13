// ============================================================================
// src/shared/ui/ocr/OcrInlineImagePreview.tsx
// 인라인 펼침형 이미지 미리보기 컴포넌트
// ============================================================================

import React, { useState, useRef, useEffect } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  X,
  Image as ImageIcon,
} from 'lucide-react';

export interface RoutineAttachmentItem {
  attachmentId: string;
  fileName: string;
  uploadedAt: string;
  ocrSummary: string;
  previewUrl?: string;
  isImageOcr?: boolean;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * [OcrInlineImagePreview] 인라인 펼침형 이미지 미리보기 컴포넌트
 */
export const OcrInlineImagePreview: React.FC<{
  attachment: RoutineAttachmentItem;
  onOpenPopup: () => void;
  onClose: () => void;
}> = ({ attachment, onOpenPopup, onClose }) => {
  const [zoom, setZoom] = useState<number>(1);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const panStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ active: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });

  useEffect(() => {
    setZoom(1);
    if (viewportRef.current) {
      viewportRef.current.scrollTop = 0;
      viewportRef.current.scrollLeft = 0;
    }
  }, [attachment.attachmentId]);

  const handlePanStart = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = viewportRef.current;
    if (!el) return;
    panStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handlePanMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panStateRef.current.active || !viewportRef.current) return;
    const dx = e.clientX - panStateRef.current.startX;
    const dy = e.clientY - panStateRef.current.startY;
    viewportRef.current.scrollLeft = panStateRef.current.scrollLeft - dx;
    viewportRef.current.scrollTop = panStateRef.current.scrollTop - dy;
  };

  const handlePanEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panStateRef.current.active) return;
    panStateRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 overflow-hidden shadow-xs">
      <div className="px-3 py-2 bg-slate-50 dark:bg-zinc-800/80 border-b border-slate-200/80 dark:border-zinc-700 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <ImageIcon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span className="text-[11px] font-bold text-slate-800 dark:text-zinc-200 truncate max-w-[160px] sm:max-w-[220px]">
            {attachment.fileName}
          </span>
          <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 whitespace-nowrap">
            {Math.round(zoom * 100)}%
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => clamp(Number((z - ZOOM_STEP).toFixed(2)), MIN_ZOOM, MAX_ZOOM))}
            disabled={zoom <= MIN_ZOOM}
            title="축소"
            aria-label="이미지 축소"
            className="w-7 h-7 rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => clamp(Number((z + ZOOM_STEP).toFixed(2)), MIN_ZOOM, MAX_ZOOM))}
            disabled={zoom >= MAX_ZOOM}
            title="확대"
            aria-label="이미지 확대"
            className="w-7 h-7 rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            title="원래 비율(100%)"
            aria-label="배율 초기화"
            className="w-7 h-7 rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 inline-flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onOpenPopup}
            title="크기 조절 가능한 큰 이미지 팝업으로 보기"
            className="h-7 px-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            <span>큰 팝업</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="미리보기 접기"
            className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-200/70 dark:hover:bg-zinc-700 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={viewportRef}
        onPointerDown={handlePanStart}
        onPointerMove={handlePanMove}
        onPointerUp={handlePanEnd}
        onPointerCancel={handlePanEnd}
        className="relative h-56 sm:h-64 w-full overflow-auto bg-slate-100/90 dark:bg-zinc-950/90 select-none cursor-grab active:cursor-grabbing p-2"
      >
        {attachment.previewUrl ? (
          <div
            className="mx-auto transition-[width] duration-150"
            style={{ width: `${Math.round(zoom * 100)}%`, minWidth: zoom < 1 ? undefined : '100%' }}
          >
            <img
              src={attachment.previewUrl}
              alt={attachment.fileName}
              draggable={false}
              className="w-full h-auto rounded-lg border border-slate-200/80 dark:border-zinc-800 bg-white shadow-xs"
            />
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center p-4 space-y-1.5 text-slate-500 dark:text-zinc-400">
            <ImageIcon className="w-7 h-7 opacity-60" />
            <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              {attachment.fileName}
            </div>
            <p className="text-[11px] max-w-xs leading-relaxed">{attachment.ocrSummary}</p>
          </div>
        )}
      </div>

      <div className="px-3 py-1.5 bg-slate-50/70 dark:bg-zinc-900 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-zinc-400">
        <span className="truncate">{attachment.ocrSummary}</span>
        <span className="whitespace-nowrap shrink-0">드래그로 영역 이동</span>
      </div>
    </div>
  );
};
