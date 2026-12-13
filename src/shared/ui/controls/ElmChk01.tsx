import React from 'react';
import { Check } from 'lucide-react';

/** [ELM-CHK-01] 다중 선택 체크박스 Props */
export interface ElmChk01Props {
  /** [체크 여부] 현재 선택 상태 */
  checked: boolean;
  /** [변경 콜백] 토글 시 다음 boolean 전달 */
  onChange: (checked: boolean) => void;
  /** [라벨] 체크박스 우측 기본 문구 */
  label?: string;
  /** [보조 설명] 라벨 하단 설명 문구 */
  description?: string;
  /** [비활성 여부] 클릭 및 상태 변경 차단 여부 */
  disabled?: boolean;
  /** [추가 클래스] 외부 래퍼 클래스 */
  className?: string;
}

/**
 * [ELM-CHK-01] 체크박스 컴포넌트
 * - 목적: 체크 인디케이터와 라벨·설명을 수직 100% 중앙 정렬하고 전체 라벨 영역 클릭으로 토글한다.
 */
export const ElmChk01: React.FC<ElmChk01Props> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className = '',
}) => (
  <label
    className={`inline-flex items-center gap-2.5 cursor-pointer select-none min-h-[44px] py-1 ${
      disabled ? 'opacity-50 cursor-not-allowed' : 'hover:text-indigo-600 dark:hover:text-indigo-400'
    } ${className}`}
  >
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={(e) => !disabled && onChange(e.target.checked)}
      className="sr-only peer"
    />
    <div
      className={`w-4 h-4 rounded border flex items-center justify-center transition-colors shrink-0 peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 peer-focus-visible:ring-offset-2 ${
        checked
          ? 'bg-indigo-600 border-indigo-600 text-white'
          : 'bg-white dark:bg-zinc-800 border-slate-300 dark:border-zinc-700 hover:border-indigo-400'
      }`}
    >
      {checked && <Check className="w-3 h-3 stroke-[3]" />}
    </div>
    {(label || description) && (
      <div className="flex flex-col justify-center">
        {label && (
          <span className="text-xs font-medium text-slate-800 dark:text-zinc-200 leading-none break-keep">
            {label}
          </span>
        )}
        {description && (
          <span className="text-[10px] text-slate-400 dark:text-zinc-500 mt-1 break-keep">
            {description}
          </span>
        )}
      </div>
    )}
  </label>
);
