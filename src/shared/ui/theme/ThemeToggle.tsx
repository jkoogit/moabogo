import React, { useState, useRef, useEffect } from 'react';
import { Sun, Moon, Sparkles, Monitor, ChevronDown } from 'lucide-react';
import { useTheme, type ThemeMode } from '../../../context/ThemeContext';

/** [ThemeToggle] 전역 4종 테마 모드 전환 드롭다운 Props */
export interface ThemeToggleProps {
  /** [추가 클래스] 트리거 래퍼 커스텀 클래스 */
  className?: string;
}

/**
 * [테마 전환기] 주간(light)·야간(dark)·여명(dawn)·시스템(system) 4종 테마 전환 드롭다운
 * - 목적: ThemeContext와 연동해 앱 전체 테마를 즉시 전환하며, `role="listbox"`와 `Escape` 닫기 접근성을 제공한다.
 */
export const ThemeToggle: React.FC<ThemeToggleProps> = ({ className = '' }) => {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const options: Array<{
    mode: ThemeMode;
    label: string;
    subtext: string;
    icon: React.ReactNode;
    colorDot: string;
  }> = [
    {
      mode: 'light',
      label: '주간 (라이트)',
      subtext: '클린 화이트',
      icon: <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />,
      colorDot: 'bg-white border border-slate-300',
    },
    {
      mode: 'dark',
      label: '야간 (다크)',
      subtext: '딥 그레이',
      icon: <Moon className="w-3.5 h-3.5 text-zinc-300 shrink-0" />,
      colorDot: 'bg-zinc-800 border border-zinc-600',
    },
    {
      mode: 'dawn',
      label: '여명 (블루)',
      subtext: '오션 스카이 블루',
      icon: <Sparkles className="w-3.5 h-3.5 text-blue-500 shrink-0" />,
      colorDot: 'bg-blue-500 border border-blue-300',
    },
    {
      mode: 'system',
      label: '시스템 설정',
      subtext: '기기 OS 자동 동기화',
      icon: <Monitor className="w-3.5 h-3.5 text-slate-400 shrink-0" />,
      colorDot: 'bg-slate-500',
    },
  ];

  const currentOption = options.find((o) => o.mode === theme) || options[1];

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`테마 변경 (현재: ${currentOption.label})`}
        onClick={() => setOpen(!open)}
        className={`min-h-[44px] sm:min-h-[36px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
          resolvedTheme === 'dawn'
            ? 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200 hover:border-blue-300 shadow-2xs'
            : resolvedTheme === 'dark'
              ? 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border-zinc-700 hover:border-zinc-600'
              : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200 hover:border-slate-300 shadow-2xs'
        }`}
        title={`현재 테마: ${currentOption.label} (${currentOption.subtext})`}
      >
        {currentOption.icon}
        <span className="hidden sm:inline font-medium">{currentOption.label.split(' ')[0]}</span>
        <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="테마 선택 목록"
          className={`absolute right-0 mt-1.5 w-44 rounded-xl border shadow-2xl z-50 py-1 text-xs transition-all animate-in fade-in slide-in-from-top-1 ${
            resolvedTheme === 'dawn'
              ? 'bg-white border-blue-200 text-slate-800 shadow-blue-100/50 divide-y divide-blue-50'
              : resolvedTheme === 'dark'
                ? 'bg-zinc-900 border-zinc-700 text-zinc-200 divide-y divide-zinc-800'
                : 'bg-white border-slate-200 text-slate-800 shadow-slate-200/50 divide-y divide-slate-100'
          }`}
        >
          <div className="py-1">
            {options.map((opt) => {
              const active = theme === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    setTheme(opt.mode);
                    setOpen(false);
                  }}
                  className={`w-full min-h-[44px] sm:min-h-[36px] flex items-center justify-between px-3 py-2 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    active
                      ? resolvedTheme === 'dawn'
                        ? 'bg-blue-50 text-blue-700 font-bold'
                        : resolvedTheme === 'dark'
                          ? 'bg-zinc-800 text-zinc-100 font-bold'
                          : 'bg-indigo-50 text-indigo-700 font-bold'
                      : resolvedTheme === 'dawn'
                        ? 'hover:bg-blue-50/70 text-slate-700'
                        : resolvedTheme === 'dark'
                          ? 'hover:bg-zinc-800 text-zinc-300'
                          : 'hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${opt.colorDot}`} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate">{opt.label}</span>
                      </div>
                      <span className="text-[10px] opacity-70 block truncate">{opt.subtext}</span>
                    </div>
                  </div>
                  {active && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        resolvedTheme === 'dawn'
                          ? 'bg-blue-600'
                          : resolvedTheme === 'dark'
                            ? 'bg-zinc-300'
                            : 'bg-indigo-600'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
