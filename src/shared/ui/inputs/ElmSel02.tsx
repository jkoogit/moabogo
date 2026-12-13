import React, { useState, useRef, useEffect } from 'react';
import { X, ChevronDown } from 'lucide-react';

/** [ELM-SEL-02] 실시간 검색 필터 드롭다운 Props */
export interface ElmSel02Props {
  /** [선택값] 현재 선택된 옵션 value */
  value: string;
  /** [변경 콜백] 항목 선택 또는 초기화 시 호출 */
  onChange: (val: string) => void;
  /** [옵션 목록] 라벨·보조텍스트를 포함한 검색 대상 옵션 배열 */
  options: Array<{ value: string; label: string; subtext?: string }>;
  /** [라벨] 상단 제목 */
  label?: string;
  /** [플레이스홀더] 검색 입력 안내 문구 */
  placeholder?: string;
  /** [추가 클래스] 래퍼 스타일 클래스 */
  className?: string;
}

/**
 * [ELM-SEL-02] 실시간 선택 필터 드롭다운 컴포넌트
 * - 목적: 텍스트 입력과 동시에 옵션 목록을 필터링하며 상시 초기화(✕)와 드롭다운 선택을 지원한다.
 */
export const ElmSel02: React.FC<ElmSel02Props> = ({
  value,
  onChange,
  options,
  label,
  placeholder = '검색 또는 선택...',
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((o) => o.value === value);

  const filteredOptions = options.filter(
    (opt) =>
      opt.label.toLowerCase().includes(filterText.toLowerCase()) ||
      (opt.subtext && opt.subtext.toLowerCase().includes(filterText.toLowerCase()))
  );

  // 외부 영역 클릭 시 열려 있는 옵션 팝업을 닫는다.
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (optVal: string, optLabel: string) => {
    onChange(optVal);
    setFilterText(optLabel);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setFilterText('');
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      setActiveIndex((prev) =>
        filteredOptions.length === 0 ? -1 : (prev + 1) % filteredOptions.length
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      setActiveIndex((prev) =>
        filteredOptions.length === 0
          ? -1
          : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
    } else if (e.key === 'Enter' && isOpen && activeIndex >= 0 && filteredOptions[activeIndex]) {
      e.preventDefault();
      const target = filteredOptions[activeIndex];
      handleSelect(target.value, target.label);
    }
  };

  return (
    <div ref={containerRef} className={`w-full relative ${className}`}>
      {label && (
        <label className="block text-xs font-semibold text-slate-700 mb-1 leading-none">
          {label}
        </label>
      )}
      <div className="relative flex items-center min-h-[44px]">
        <input
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-label={label || placeholder}
          value={isOpen ? filterText : selectedOption ? selectedOption.label : filterText}
          onChange={(e) => {
            setFilterText(e.target.value);
            setActiveIndex(0);
            if (!isOpen) setIsOpen(true);
          }}
          onFocus={() => {
            setIsOpen(true);
            if (selectedOption) setFilterText(selectedOption.label);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full min-h-[44px] pl-3 pr-16 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus:border-indigo-500 transition-all placeholder-slate-400 leading-normal"
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          {(value || filterText) && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="선택 초기화"
              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              title="선택 초기화"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-label="옵션 목록 열기/닫기"
            aria-expanded={isOpen}
            onClick={() => setIsOpen(!isOpen)}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {isOpen && (
        <div
          role="listbox"
          className="absolute z-50 left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg py-1 scroll-smooth"
        >
          {filteredOptions.length > 0 ? (
            filteredOptions.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isFocused = idx === activeIndex;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(opt.value, opt.label)}
                  className={`w-full min-h-[44px] sm:min-h-[36px] px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-indigo-50/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    isSelected
                      ? 'bg-indigo-50 text-indigo-700 font-bold'
                      : isFocused
                        ? 'bg-slate-100 text-slate-900'
                        : 'text-slate-700'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {opt.subtext && (
                    <span className="text-[10px] text-slate-400 shrink-0">{opt.subtext}</span>
                  )}
                </button>
              );
            })
          ) : (
            <div className="px-3 py-3 text-xs text-slate-400 text-center">
              일치하는 목록이 없습니다
            </div>
          )}
        </div>
      )}
    </div>
  );
};
