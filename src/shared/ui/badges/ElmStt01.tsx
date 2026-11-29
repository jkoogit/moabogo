import React from 'react';
import type { ElmStatusType } from '../../../contracts/ui';

export type { ElmStatusType };

/** [ELM-STT-01] 상태 Pills 뱃지 Props */
export interface ElmStt01Props {
  /** [상태 색상 유형] 6종 시맨틱 상태 (EMERALD/AMBER/ROSE/PURPLE/INDIGO/SLATE) */
  type: ElmStatusType;
  /** [상태 문구] 뱃지 내부 텍스트 */
  label: string;
  /** [아이콘] 좌측 보조 아이콘 */
  icon?: React.ReactNode;
}

/**
 * [ELM-STT-01] 시맨틱 상태 Pills 뱃지 컴포넌트
 * - 목적: 완료(Emerald)·대기(Amber)·반려(Rose)·자산이동(Purple)·진행(Indigo)·개인(Slate) 6종 상태를 통일 배색으로 표기한다.
 */
export const ElmStt01: React.FC<ElmStt01Props> = ({ type, label, icon }) => {
  const styles: Record<ElmStatusType, string> = {
    EMERALD: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    AMBER: 'bg-amber-50 text-amber-700 border-amber-200/80',
    ROSE: 'bg-rose-50 text-rose-700 border-rose-200/80',
    PURPLE: 'bg-purple-50 text-purple-700 border-purple-200/80',
    INDIGO: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    SLATE: 'bg-slate-100 text-slate-700 border-slate-200/80',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium rounded-full border leading-none whitespace-nowrap shrink-0 ${styles[type]}`}
    >
      {icon && <span className="w-3 h-3 flex items-center justify-center shrink-0">{icon}</span>}
      <span className="leading-none">{label}</span>
    </span>
  );
};
