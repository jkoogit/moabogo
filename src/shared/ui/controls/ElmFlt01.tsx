import React from 'react';

/** [ELM-FLT-01] 필터 선택 칩 Props */
export interface ElmFlt01Props {
  /** [라벨] 칩 내부 표시 텍스트 */
  label: string;
  /** [선택 여부] 활성 상태 토글 */
  selected?: boolean;
  /** [건수] 우측 배지에 표시할 항목 건수 */
  count?: number;
  /** [클릭 콜백] 필터 선택/해제 핸들러 */
  onClick: () => void;
  /** [추가 클래스] 외부 레이아웃 커스텀 클래스 */
  className?: string;
}

/**
 * [ELM-FLT-01] 필터 선택 칩 컴포넌트
 * - 목적: 가로 줄바꿈 없이 한 줄(whitespace-nowrap)로 유지되며 선택 상태와 건수를 직관적으로 토글한다.
 */
export const ElmFlt01: React.FC<ElmFlt01Props> = ({
  label,
  selected = false,
  count,
  onClick,
  className = '',
}) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onClick}
    className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3.5 py-2 text-xs font-medium rounded-full border transition-all whitespace-nowrap cursor-pointer select-none leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
      selected
        ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-semibold shadow-xs'
        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
    } ${className}`}
  >
    <span className="leading-none">{label}</span>
    {typeof count === 'number' && (
      <span
        className={`px-1.5 py-0.2 rounded-full text-[10px] leading-tight font-bold ${
          selected ? 'bg-indigo-200 text-indigo-900' : 'bg-slate-100 text-slate-600'
        }`}
      >
        {count}
      </span>
    )}
  </button>
);
