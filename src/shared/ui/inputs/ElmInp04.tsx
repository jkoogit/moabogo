import React from 'react';
import { Search, X } from 'lucide-react';

/** [ELM-INP-04] 검색 입력필드 (좌측 Search + 우측 상시 X) Props */
export interface ElmInp04Props {
  /** [검색어] 현재 검색 문자열 */
  value: string;
  /** [변경 콜백] 검색어 변경 또는 초기화 시 호출 */
  onChange: (val: string) => void;
  /** [플레이스홀더] 검색 안내 문구 */
  placeholder?: string;
  /** [추가 클래스] 래퍼 스타일 클래스 */
  className?: string;
}

/**
 * [ELM-INP-04] 검색 입력필드 컴포넌트
 * - 목적: 실시간 목록/거래 검색에 사용하는 표준 검색 입력창으로 돋보기 아이콘과 원터치 클리어 버튼을 결합한다.
 */
export const ElmInp04: React.FC<ElmInp04Props> = ({
  value,
  onChange,
  placeholder = '검색어를 입력하세요...',
  className = '',
}) => (
  <div className={`relative flex items-center min-h-[44px] w-full ${className}`}>
    <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
    <input
      type="text"
      value={value}
      aria-label={placeholder}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full min-h-[44px] pl-9 pr-10 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus:border-indigo-500 transition-all placeholder-slate-400 leading-normal"
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange('')}
        aria-label="검색어 지우기"
        className="absolute right-1 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        title="검색어 지우기"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);
