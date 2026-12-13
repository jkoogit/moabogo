import React from 'react';

/** [ELM-SWT-01] ON/OFF 토글 스위치 Props */
export interface ElmSwt01Props {
  /** [활성 여부] 현재 스위치 켜짐 상태 */
  checked: boolean;
  /** [변경 콜백] 토글 시 다음 상태 전달 */
  onChange: (val: boolean) => void;
  /** [라벨] 스위치 좌측 제목 */
  label?: string;
  /** [설명] 라벨 하단 보조 설명 */
  description?: string;
  /** [추가 클래스] 외부 래퍼 클래스 */
  className?: string;
}

/**
 * [ELM-SWT-01] 토글 스위치 컴포넌트
 * - 목적: 설정의 켜기/끄기 상태를 즉각 전환하는 스위치와 설명 라벨을 수직 중앙 정렬한다.
 */
export const ElmSwt01: React.FC<ElmSwt01Props> = ({
  checked,
  onChange,
  label,
  description,
  className = '',
}) => (
  <div
    className={`flex items-center justify-between gap-3 min-h-[44px] select-none py-1 ${className}`}
  >
    {label && (
      <span
        onClick={() => onChange(!checked)}
        className="flex flex-col justify-center cursor-pointer"
      >
        <span className="text-xs font-semibold text-slate-800 leading-none break-keep">
          {label}
        </span>
        {description && (
          <span className="text-[10px] text-slate-400 mt-1 break-keep">{description}</span>
        )}
      </span>
    )}
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label || '상태 전환 스위치'}
      onClick={() => onChange(!checked)}
      className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${
        checked ? 'bg-indigo-600' : 'bg-slate-300'
      }`}
    >
      <span
        className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform absolute top-0.5 left-0.5 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);
