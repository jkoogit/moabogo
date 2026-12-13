import React, { useRef, useEffect } from 'react';
import { Minus, Plus } from 'lucide-react';

/** [ELM-RNG-01] 4-in-1 상태바 증감드래그휠 Props */
export interface ElmRng01Props {
  /** [현재값] 제어 수치 */
  value: number;
  /** [최솟값] 허용 하한 */
  min: number;
  /** [최댓값] 허용 상한 */
  max: number;
  /** [증감 단위] 버튼·휠 조작 시 증감 폭 */
  step?: number;
  /** [단위 라벨] 수치 우측 단위 (예: '명', '원') */
  unit?: string;
  /** [변경 콜백] 범위 내 클램핑된 신규 값 전달 */
  onChange: (val: number) => void;
  /** [컬러 테마] 강조 색상 팔레트 */
  colorScheme?: 'indigo' | 'rose' | 'emerald' | 'sky';
  /** [라벨] 상단 좌측 제목 */
  label?: string;
  /** [부가 액션] 라벨 우측 추가 컨트롤 슬롯 */
  labelExtra?: React.ReactNode;
  /** [숫자 입력창 노출] 직접 입력 input 표시 여부 */
  showInput?: boolean;
  /** [추가 클래스] 외부 래퍼 클래스 */
  className?: string;
  /** [비활성 여부] 조작 차단 여부 */
  disabled?: boolean;
  /** [툴팁] 마우스 오버 안내 문구 */
  title?: string;
  /** [상한 확장 콜백] +5 추가 버튼 클릭 핸들러 */
  onAddThreshold?: () => void;
}

/** SSR-safe Web Vibration API 햅틱 피드백 트리거 */
function triggerHapticFeedback(durationMs = 10): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(durationMs);
  } catch {
    // 일부 브라우저 정책상 사용자 제스처 외 차단 시 무시
  }
}

/**
 * [ELM-RNG-01] 상태바 증감드래그휠 컴포넌트
 * - 목적: [-]/[+] 버튼, range 슬라이더, 마우스 휠 ±step, 숫자 직접 입력, 키보드·햅틱 제어를 하나로 결합한다.
 * - 핵심 분기: DOM 레벨 `{ passive: false }` wheel 리스너로 상위 페이지 스크롤 간섭을 차단한다.
 */
export const ElmRng01: React.FC<ElmRng01Props> = ({
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
  colorScheme = 'indigo',
  label,
  labelExtra,
  showInput = true,
  className = '',
  disabled = false,
  title,
  onAddThreshold,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const commitValue = (rawNext: number) => {
    if (disabled) return;
    const clamped = Math.max(min, Math.min(max, rawNext));
    if (clamped !== value) {
      triggerHapticFeedback(10);
      onChange(clamped);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (disabled) return;
    switch (e.key) {
      case 'ArrowLeft':
      case 'ArrowDown':
        e.preventDefault();
        commitValue(value - step);
        break;
      case 'ArrowRight':
      case 'ArrowUp':
        e.preventDefault();
        commitValue(value + step);
        break;
      case 'PageDown':
        e.preventDefault();
        commitValue(value - step * 5);
        break;
      case 'PageUp':
        e.preventDefault();
        commitValue(value + step * 5);
        break;
      case 'Home':
        e.preventDefault();
        commitValue(min);
        break;
      case 'End':
        e.preventDefault();
        commitValue(max);
        break;
    }
  };

  // 브라우저 기본 상하 스크롤과 충돌하지 않도록 passive: false로 휠 이벤트를 직접 제어한다.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (disabled) return;
      if (e.deltaY < 0) {
        commitValue(value + step);
      } else if (e.deltaY > 0) {
        commitValue(value - step);
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
    };
  }, [value, min, max, step, disabled, onChange]);

  const colorStyles = {
    indigo: {
      accent: 'accent-indigo-600',
      text: 'text-indigo-600 dark:text-indigo-400',
      btnHover: 'hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:border-indigo-400',
      activeBorder: 'focus:border-indigo-500',
    },
    rose: {
      accent: 'accent-rose-600',
      text: 'text-rose-600 dark:text-rose-400',
      btnHover: 'hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-400',
      activeBorder: 'focus:border-rose-500',
    },
    emerald: {
      accent: 'accent-emerald-600',
      text: 'text-emerald-600 dark:text-emerald-400',
      btnHover: 'hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:border-emerald-400',
      activeBorder: 'focus:border-emerald-500',
    },
    sky: {
      accent: 'accent-sky-600',
      text: 'text-sky-600 dark:text-sky-400',
      btnHover: 'hover:bg-sky-50 dark:hover:bg-sky-950/40 hover:border-sky-400',
      activeBorder: 'focus:border-sky-500',
    },
  }[colorScheme];

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-slate-700 dark:text-zinc-300 whitespace-nowrap shrink-0">
              {label}
            </span>
            {labelExtra && <div className="flex items-center gap-2 shrink-0">{labelExtra}</div>}
          </div>

          {showInput && (
            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              {onAddThreshold && (
                <button
                  type="button"
                  onClick={onAddThreshold}
                  className="p-1 rounded-md border border-indigo-200 dark:border-indigo-800 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900 text-indigo-600 dark:text-indigo-300 transition-all cursor-pointer shadow-2xs active:scale-95 flex items-center justify-center shrink-0"
                  title="최대 인원수 5명 추가 (+5명)"
                  aria-label="최대 인원수 5명 추가"
                >
                  <Plus className="w-3 h-3" />
                </button>
              )}
              <input
                type="number"
                min={min}
                max={max}
                value={value}
                disabled={disabled}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!isNaN(val)) onChange(Math.max(min, Math.min(max, val)));
                }}
                className={`w-14 text-right pr-2 py-0.5 text-xs font-bold rounded-md border bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-700 ${colorStyles.text} ${colorStyles.activeBorder} outline-none font-mono`}
              />
              <span className={`text-xs font-bold ${colorStyles.text}`}>{unit}</span>
            </div>
          )}
        </div>
      )}

      <div
        ref={containerRef}
        title={title || '마우스 휠, 키보드 방향키, 좌우 드래그로 조절할 수 있습니다'}
        onKeyDown={handleKeyDown}
        className="flex items-center gap-2 select-none"
      >
        <button
          type="button"
          onClick={() => commitValue(value - step)}
          disabled={disabled || value <= min}
          aria-label={`${label || '값'} ${step} 감소`}
          className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border bg-white dark:bg-zinc-800 border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 disabled:opacity-30 disabled:pointer-events-none transition-all active:scale-95 cursor-pointer shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${colorStyles.btnHover}`}
          title={`${step} 감소`}
        >
          <Minus className="w-4 h-4" />
        </button>

        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-label={label || '수치 범위 슬라이더'}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={`${value}${unit}`}
          onChange={(e) => commitValue(Number(e.target.value))}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          style={{ touchAction: 'pan-x' }}
          className={`flex-1 min-h-[44px] ${colorStyles.accent} cursor-ew-resize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded`}
        />

        <button
          type="button"
          onClick={() => commitValue(value + step)}
          disabled={disabled || value >= max}
          aria-label={`${label || '값'} ${step} 증가`}
          className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border bg-white dark:bg-zinc-800 border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 disabled:opacity-30 disabled:pointer-events-none transition-all active:scale-95 cursor-pointer shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${colorStyles.btnHover}`}
          title={`${step} 증가`}
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
