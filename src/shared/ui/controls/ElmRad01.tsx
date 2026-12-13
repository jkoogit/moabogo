import React from 'react';

/** [ELM-RAD-01] 단일 선택 라디오 버튼 Props */
export interface ElmRad01Props {
  /** [선택 여부] 현재 라디오 항목 활성화 여부 */
  selected: boolean;
  /** [선택 콜백] 라디오 항목 선택 시 실행 */
  onSelect: () => void;
  /** [라벨] 우측 표시 문구 */
  label: string;
  /** [비활성 여부] 선택 제한 여부 */
  disabled?: boolean;
  /** [추가 클래스] 외부 래퍼 클래스 */
  className?: string;
}

/**
 * [ELM-RAD-01] 라디오 버튼 컴포넌트
 * - 목적: 원형 선택 인디케이터와 라벨 텍스트의 중심축을 일치시켜 단일 옵션 선택 UI를 제공한다.
 */
export const ElmRad01: React.FC<ElmRad01Props> = ({
  selected,
  onSelect,
  label,
  disabled = false,
  className = '',
}) => (
  <label
    className={`inline-flex items-center gap-2.5 cursor-pointer select-none min-h-[44px] py-1 ${
      disabled ? 'opacity-50 cursor-not-allowed' : 'hover:text-indigo-600'
    } ${className}`}
  >
    <input
      type="radio"
      checked={selected}
      disabled={disabled}
      onChange={() => !disabled && onSelect()}
      className="sr-only peer"
    />
    <div
      className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors shrink-0 peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 peer-focus-visible:ring-offset-2 ${
        selected
          ? 'border-indigo-600 bg-white'
          : 'border-slate-300 bg-white hover:border-indigo-400'
      }`}
    >
      {selected && <div className="w-2 h-2 rounded-full bg-indigo-600" />}
    </div>
    <span className="text-xs font-medium text-slate-800 leading-none break-keep">{label}</span>
  </label>
);
