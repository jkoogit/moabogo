import React from 'react';
import { ChevronDown } from 'lucide-react';

/** [ELM-SEL-01] 네이티브 선택 드롭다운 Props */
export interface ElmSel01Props {
  /** [선택값] 현재 선택된 옵션 value */
  value: string;
  /** [변경 콜백] 옵션 변경 시 호출 */
  onChange: (val: string) => void;
  /** [선택 목록] 드롭다운 옵션 배열 */
  options: Array<{ value: string; label: string }>;
  /** [라벨] 상단 라벨 텍스트 */
  label?: string;
  /** [추가 클래스] 래퍼 스타일 클래스 */
  className?: string;
}

/**
 * [ELM-SEL-01] 선택 목록 드롭다운 컴포넌트
 * - 목적: 브라우저 네이티브 select 접근성과 커스텀 ChevronDown 화살표를 단일 수평축으로 정렬한다.
 */
export const ElmSel01: React.FC<ElmSel01Props> = ({
  value,
  onChange,
  options,
  label,
  className = '',
}) => (
  <div className={`w-full ${className}`}>
    {label && (
      <label className="block text-xs font-semibold text-slate-700 mb-1 leading-none">
        {label}
      </label>
    )}
    <div className="relative flex items-center min-h-[44px]">
      <select
        value={value}
        aria-label={label || '선택 목록'}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-h-[44px] pl-3 pr-8 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg appearance-none focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus:border-indigo-500 transition-all cursor-pointer leading-normal"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 pointer-events-none" />
    </div>
  </div>
);
