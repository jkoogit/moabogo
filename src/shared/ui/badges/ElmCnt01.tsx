import React from 'react';

/** [ELM-CNT-01] 건수 카운트 뱃지 Props */
export interface ElmCnt01Props {
  /** [건수] 표시할 숫자 또는 포맷된 문자열 */
  count: number | string;
  /** [보조 라벨] 건수 앞에 붙는 짧은 레이블 */
  label?: string;
}

/**
 * [ELM-CNT-01] 건수 카운트 뱃지 컴포넌트
 * - 목적: 목록/섹션의 항목 개수를 줄바꿈 없이(whitespace-nowrap) 간결하게 표시한다.
 */
export const ElmCnt01: React.FC<ElmCnt01Props> = ({ count, label }) => (
  <span className="inline-flex items-center justify-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-600 border border-slate-200/80 leading-none whitespace-nowrap">
    {label && <span className="text-[10px] text-slate-400">{label}</span>}
    <span>{count}</span>
  </span>
);
