import React, { useState, useRef, useEffect } from 'react';
import { X, ChevronDown } from 'lucide-react';
import type { ElmCmbOption } from '../../../contracts/ui';

export type { ElmCmbOption };

/** [ELM-CMB-01] 선택 및 직접입력 하이브리드 콤보박스 Props */
export interface ElmCmb01Props {
  /** [입력값] 현재 텍스트 값 */
  value: string;
  /** [변경 콜백] 직접 입력 또는 옵션 선택 시 텍스트 전달 */
  onChange: (val: string) => void;
  /** [옵션 목록] 선택 가능한 프리셋/액션 항목 목록 */
  options: ElmCmbOption[];
  /** [옵션 선택 콜백] 프리셋 항목 선택 시 전체 옵션 객체 전달 */
  onSelectOption?: (option: ElmCmbOption) => void;
  /** [플레이스홀더] 입력 안내 문구 */
  placeholder?: string;
  /** [라벨] 상단 라벨 */
  label?: string;
  /** [추가 클래스] 래퍼 스타일 클래스 */
  className?: string;
  /** [비활성 여부] 입력 및 드롭다운 잠금 여부 */
  disabled?: boolean;
  /** [선두 아이콘] 입력창 좌측에 표시할 이모지 아이콘 */
  selectedIcon?: string;
  /** [아이콘 변경 콜백] 옵션 아이콘 선택 시 동기화 */
  onIconChange?: (icon: string) => void;
  /** [선택 가능 아이콘] 확장용 아이콘 목록 */
  availableIcons?: string[];
  /** [크기] 컴팩트('sm') 또는 표준('md') */
  size?: 'sm' | 'md';
  /** [액션 항목 클릭 콜백] isAction=true 항목 클릭 시 실행 */
  onActionClick?: (actionVal: string) => void;
}

/**
 * [ELM-CMB-01] 선택 및 직접입력 콤보박스 컴포넌트
 * - 목적: 프리셋 드롭다운 선택과 자유 직접 타이핑을 동시에 지원하며, 뷰포트 경계에 맞춰 플로팅 목록 좌표를 자동 계산한다.
 */
export const ElmCmb01: React.FC<ElmCmb01Props> = ({
  value,
  onChange,
  options,
  onSelectOption,
  placeholder = '직접 입력 또는 선택...',
  label,
  className = '',
  disabled = false,
  selectedIcon,
  onIconChange,
  size = 'md',
  onActionClick,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 250,
  });

  const isSmall = size === 'sm';

  // 화면 좌우(12px 안전 마진) 및 하단 공간 부족 시 상단 반전 좌표를 계산한다.
  const updateDropdownPos = () => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const targetWidth = isSmall ? 250 : Math.max(250, rect.width);
      let left = isSmall ? rect.left - (targetWidth - rect.width) / 2 : rect.left;
      left = Math.max(12, Math.min(window.innerWidth - targetWidth - 12, left));

      const spaceBelow = window.innerHeight - rect.bottom;
      const top = spaceBelow < 240 && rect.top > 240 ? rect.top - 240 - 4 : rect.bottom + 4;

      setDropdownPos({ top, left, width: targetWidth });
    }
  };

  const handleToggleOpen = () => {
    if (disabled) return;
    if (!isOpen) {
      updateDropdownPos();
    }
    setIsOpen(!isOpen);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleReposition = () => {
      updateDropdownPos();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('scroll', handleReposition, { passive: true, capture: true });
    window.addEventListener('resize', handleReposition);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('scroll', handleReposition, { capture: true });
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isSmall]);

  const handleSelect = (opt: ElmCmbOption) => {
    if (opt.isAction) {
      if (onActionClick) onActionClick(opt.value);
      setIsOpen(false);
      return;
    }
    onChange(opt.label);
    if (opt.icon && onIconChange) {
      onIconChange(opt.icon);
    }
    if (onSelectOption) {
      onSelectOption(opt);
    }
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1 leading-none">
          {label}
        </label>
      )}
      <div
        className={`relative flex items-center bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-lg transition-all focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-500 ${
          isSmall ? 'min-h-[32px] h-8' : 'min-h-[44px] h-11'
        } ${disabled ? 'bg-slate-100 dark:bg-zinc-900 opacity-60 cursor-not-allowed' : ''}`}
      >
        {selectedIcon && (
          <div className="relative shrink-0 flex items-center">
            <span
              className={`flex items-center justify-center select-none ${
                isSmall ? 'pl-1.5 pr-0.5 text-xs' : 'pl-2.5 pr-1 text-sm'
              }`}
            >
              {selectedIcon}
            </span>
          </div>
        )}

        <input
          type="text"
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`flex-1 min-w-0 h-full bg-transparent text-slate-900 dark:text-zinc-100 outline-none leading-normal font-medium ${
            isSmall
              ? `text-[10px] ${selectedIcon ? 'pl-0.5 pr-7' : 'px-1.5 pr-7'}`
              : `text-sm ${selectedIcon ? 'pl-1 pr-12' : 'pl-3 pr-12'}`
          } placeholder-slate-400 dark:placeholder-zinc-500`}
        />

        <div className={`absolute right-1 flex items-center ${isSmall ? 'gap-0.5' : 'gap-1'}`}>
          {value && !disabled && (
            <button
              type="button"
              onClick={() => onChange('')}
              className={`flex items-center justify-center rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300 transition-colors cursor-pointer ${
                isSmall ? 'w-3.5 h-3.5' : 'w-5 h-5'
              }`}
              title="지우기"
            >
              <X className={isSmall ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'} />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            aria-expanded={isOpen}
            aria-haspopup="listbox"
            aria-label="선택 목록 열기/닫기"
            onClick={handleToggleOpen}
            className={`flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded ${
              isSmall ? 'w-4 h-4' : 'w-6 h-6'
            }`}
            title="목록 열기/닫기"
          >
            <ChevronDown
              className={`${isSmall ? 'w-3 h-3' : 'w-4 h-4'} transition-transform ${
                isOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-[90]"
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(false);
            }}
          />

          <div
            role="listbox"
            style={{
              position: 'fixed',
              top: `${dropdownPos.top}px`,
              left: `${dropdownPos.left}px`,
              width: `${dropdownPos.width}px`,
              zIndex: 100,
            }}
            className="max-h-60 overflow-y-auto bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl shadow-2xl py-1 scroll-smooth animate-in fade-in zoom-in-95"
          >
            {options.length > 0 ? (
              options.map((opt) => {
                const isSelected = opt.label === value;
                return (
                  <button
                    key={opt.value || opt.label}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(opt)}
                    className={`w-full min-h-[40px] px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      opt.isAction
                        ? 'border-t border-slate-100 dark:border-zinc-700 text-indigo-600 dark:text-indigo-400 font-bold mt-1 pt-2'
                        : isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 font-bold'
                          : 'text-slate-700 dark:text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {opt.icon && <span className="text-base shrink-0">{opt.icon}</span>}
                      <span className="font-semibold truncate">{opt.label}</span>
                    </div>
                    {opt.subtext && (
                      <span className="text-[10px] text-slate-400 dark:text-zinc-500 shrink-0 font-normal">
                        {opt.subtext}
                      </span>
                    )}
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-2 text-xs text-slate-400 text-center">선택 목록이 없습니다</div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
