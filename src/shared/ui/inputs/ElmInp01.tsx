import React from 'react';
import { X } from 'lucide-react';

/** [ELM-INP-01] 상시 X 클리어 버튼 내장 일반 입력필드 Props */
export interface ElmInp01Props {
  /** [입력값] 현재 제어 문자열 */
  value: string;
  /** [변경 콜백] 입력 또는 초기화 시 호출 */
  onChange: (val: string) => void;
  /** [플레이스홀더] 미입력 시 안내 문구 */
  placeholder?: string;
  /** [입력 타입] HTML input type (text, password, number 등) */
  type?: string;
  /** [라벨] 입력필드 상단 라벨 */
  label?: string;
  /** [비활성 여부] true 시 입력 및 초기화 차단 */
  disabled?: boolean;
  /** [추가 클래스] 래퍼 스타일 클래스 */
  className?: string;
  /** [포커스 핸들러] 입력창 포커스 진입 시 실행 */
  onFocus?: (e: React.FocusEvent<HTMLInputElement>) => void;
  /** [가상 키보드 모드] 모바일 입력 키패드 힌트 */
  inputMode?: 'text' | 'none' | 'tel' | 'url' | 'email' | 'numeric' | 'decimal' | 'search';
  /** [언어 힌트] IME 입력 언어 속성 */
  lang?: string;
}

/**
 * [ELM-INP-01] 일반 입력필드 컴포넌트
 * - 목적: 값이 있을 때 우측 상시 X 클리어 버튼을 제공하여 한 번의 터치로 입력값을 비울 수 있는 표준 인풋이다.
 */
export const ElmInp01: React.FC<ElmInp01Props> = ({
  value,
  onChange,
  placeholder = '',
  type = 'text',
  label,
  disabled = false,
  className = '',
  onFocus,
  inputMode,
  lang,
}) => (
  <div className={`w-full ${className}`}>
    {label && (
      <label className="block text-xs font-semibold text-slate-700 mb-1 leading-none">
        {label}
      </label>
    )}
    <div className="relative flex items-center min-h-[44px]">
      <input
        type={type}
        value={value}
        disabled={disabled}
        lang={lang}
        inputMode={inputMode}
        onFocus={onFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full min-h-[44px] pl-3 pr-10 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus:border-indigo-500 transition-all placeholder-slate-400 disabled:bg-slate-100 disabled:cursor-not-allowed leading-normal"
      />
      {value && !disabled && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="입력 내용 지우기"
          className="absolute right-1 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          title="입력 내용 지우기"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  </div>
);
