import React, { useState, useRef, useEffect } from 'react';
import { HelpCircle, X } from 'lucide-react';

/** [ELM-HLP-01] 반응형 기능안내 [?] 팝업레이어 Props */
export interface ElmHlp01Props {
  /** [제목] 팝업 상단 기능 안내 제목 */
  title: string;
  /** [본문] 안내 상세 내용 */
  children: React.ReactNode;
  /** [버튼 텍스트] 아이콘 옆 선택 라벨 (sm 이상 노출) */
  buttonText?: string;
  /** [트리거 아이콘] 커스텀 아이콘 컴포넌트 */
  icon?: React.ComponentType<{ className?: string }>;
  /** [헤더 아이콘] 팝업 내부 제목 아이콘 */
  headerIcon?: React.ComponentType<{ className?: string }>;
  /** [정렬 방향] 데스크톱 팝오버 좌/우 정렬 */
  align?: 'left' | 'right';
  /** [너비 클래스] 데스크톱 팝오버 폭 */
  width?: string;
  /** [배지] 헤더 우측 배지 텍스트 */
  badge?: string;
  /** [추가 클래스] 래퍼 클래스 */
  className?: string;
  /** [버튼 클래스] 트리거 버튼 커스텀 클래스 */
  buttonClassName?: string;
  /** [툴팁] 트리거 title 속성 */
  tooltip?: string;
  /** [컬러 테마] 강조 배색 */
  colorScheme?: 'indigo' | 'sky' | 'emerald' | 'amber' | 'purple' | 'slate';
  /** [제어 열림 상태] 외부 제어용 열림 여부 */
  isOpen?: boolean;
  /** [토글 콜백] 열림/닫힘 상태 변경 알림 */
  onToggle?: (open: boolean) => void;
}

/**
 * [ELM-HLP-01] 반응형 기능안내 [?] 팝업레이어 컴포넌트
 * - 목적: 모바일에서는 `fixed inset-x-3` 중앙 안전 레이아웃으로, 데스크톱에서는 플로팅 드롭다운으로 도움말을 노출한다.
 */
export const ElmHlp01: React.FC<ElmHlp01Props> = ({
  title,
  children,
  buttonText,
  icon: IconComponent = HelpCircle,
  headerIcon: HeaderIconComponent,
  align = 'right',
  width = 'sm:w-84',
  badge,
  className = '',
  buttonClassName = '',
  tooltip,
  colorScheme = 'indigo',
  isOpen: controlledIsOpen,
  onToggle,
}) => {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isControlled = controlledIsOpen !== undefined;
  const isOpen = isControlled ? controlledIsOpen : internalIsOpen;
  const containerRef = useRef<HTMLDivElement>(null);

  const setIsOpen = (open: boolean) => {
    if (!isControlled) {
      setInternalIsOpen(open);
    }
    if (onToggle) {
      onToggle(open);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const colorStyles = {
    indigo: {
      activeBtn: 'bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 shadow-2xs',
      hoverBtn: 'hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-[#1c1e26]',
      headerText: 'text-indigo-600 dark:text-indigo-400',
    },
    sky: {
      activeBtn: 'bg-sky-100 dark:bg-sky-950/80 text-sky-700 dark:text-sky-300 shadow-2xs',
      hoverBtn: 'hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-[#1c1e26]',
      headerText: 'text-sky-600 dark:text-sky-400',
    },
    emerald: {
      activeBtn: 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 shadow-2xs',
      hoverBtn: 'hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-[#1c1e26]',
      headerText: 'text-emerald-600 dark:text-emerald-400',
    },
    amber: {
      activeBtn: 'bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 shadow-2xs',
      hoverBtn: 'hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-[#1c1e26]',
      headerText: 'text-amber-600 dark:text-amber-400',
    },
    purple: {
      activeBtn: 'bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 shadow-2xs',
      hoverBtn: 'hover:text-purple-600 dark:hover:text-purple-400 hover:bg-slate-100 dark:hover:bg-[#1c1e26]',
      headerText: 'text-purple-700 dark:text-purple-300',
    },
    slate: {
      activeBtn: 'bg-slate-200 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200 shadow-2xs',
      hoverBtn: 'hover:text-slate-800 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-[#1c1e26]',
      headerText: 'text-slate-700 dark:text-zinc-200',
    },
  }[colorScheme];

  const EffectiveHeaderIcon = HeaderIconComponent || IconComponent;
  const alignClass = align === 'left' ? 'sm:left-0' : 'sm:right-0';

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={`min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] px-2 py-1.5 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1 text-xs font-semibold select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
          isOpen
            ? colorStyles.activeBtn
            : `text-slate-400 dark:text-slate-400 ${colorStyles.hoverBtn}`
        } ${buttonClassName}`}
        title={tooltip || `${title} 안내보기`}
      >
        <IconComponent className="w-4 h-4 shrink-0" />
        {buttonText && (
          <span className="text-[11px] font-semibold break-keep hidden sm:inline">{buttonText}</span>
        )}
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[1px] sm:hidden"
            onClick={() => setIsOpen(false)}
          />

          <div
            role="dialog"
            aria-label={`${title} 안내`}
            className={`fixed inset-x-3 top-24 sm:absolute sm:inset-auto ${alignClass} sm:top-full sm:mt-1.5 z-50 w-auto ${width} max-w-[calc(100vw-1.5rem)] p-4 sm:p-3.5 rounded-2xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-[#1e2029] shadow-2xl text-xs text-slate-600 dark:text-zinc-300 animate-in fade-in zoom-in-95 space-y-2.5`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#1e2029] font-extrabold text-slate-900 dark:text-white">
              <span className={`flex items-center gap-1.5 ${colorStyles.headerText} break-keep`}>
                <EffectiveHeaderIcon className="w-4 h-4 shrink-0" />
                <span className="text-xs sm:text-sm font-bold tracking-tight">{title}</span>
              </span>
              <div className="flex items-center gap-1 shrink-0">
                {badge && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-[#1c1e26] text-slate-500 dark:text-slate-400">
                    {badge}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="도움말 닫기"
                  className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1c1e26] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  title="닫기"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="text-[11px] leading-relaxed text-slate-600 dark:text-zinc-300 break-keep space-y-2">
              {children}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
