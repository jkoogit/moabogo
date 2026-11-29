import React from 'react';
import { X } from 'lucide-react';

/** [ELM-TXT-01] 다줄 텍스트 입력필드 Props */
export interface ElmTxt01Props {
  /** [라벨] 텍스트 영역 상단 제목 */
  label?: string;
  /** [입력값] 현재 본문 문자열 */
  value: string;
  /** [변경 콜백] 본문 변경 또는 초기화 시 호출 */
  onChange: (val: string) => void;
  /** [플레이스홀더] 미입력 안내 문구 */
  placeholder?: string;
  /** [기본 행 수] 초기 세로 행 수 */
  rows?: number;
  /** [비활성 여부] 읽기/수정 제한 여부 */
  disabled?: boolean;
  /** [추가 클래스] 외부 래퍼 클래스 */
  className?: string;
  /** [도움말] 하단 보조 안내 문구 */
  helperText?: string;
  /** [최대 글자수] 입력 상한 및 카운터 표기 */
  maxLength?: number;
}

/**
 * [ELM-TXT-01] 다줄 텍스트 입력필드 (Textarea) 컴포넌트
 * - 목적: 당번 상세 설명, 완수 기준, 메모 등 여러 줄 텍스트를 입력하고 우상단 클리어·글자수 카운터를 제공한다.
 */
export const ElmTxt01: React.FC<ElmTxt01Props> = ({
  label,
  value,
  onChange,
  placeholder = '',
  rows = 4,
  disabled = false,
  className = '',
  helperText,
  maxLength,
}) => (
  <div className={`w-full ${className}`}>
    {label && (
      <div className="flex items-center justify-between mb-1">
        <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 leading-none">
          {label}
        </label>
        {maxLength && (
          <span className="text-[11px] text-slate-400">
            {value.length}/{maxLength}
          </span>
        )}
      </div>
    )}
    <div className="relative">
      <textarea
        value={value}
        rows={rows}
        disabled={disabled}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full p-3 pr-8 text-sm text-slate-900 dark:text-zinc-100 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all placeholder-slate-400 disabled:bg-slate-100 dark:disabled:bg-zinc-800 disabled:cursor-not-allowed leading-relaxed resize-y min-h-[80px]"
      />
      {value && !disabled && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-2.5 top-2.5 w-5 h-5 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
          title="입력 내용 지우기"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
    {helperText && (
      <p className="mt-1 text-[11px] text-slate-400 dark:text-zinc-500">{helperText}</p>
    )}
  </div>
);
