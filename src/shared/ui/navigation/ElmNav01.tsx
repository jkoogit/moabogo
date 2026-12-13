import React, { useState, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const NAV_COLLAPSED_KEY = 'moabogo_elm_nav_collapsed';

/** [ELM-NAV-01] 모바일 하단 네비게이션 바 Props */
export interface ElmNav01Props {
  /** [활성 메뉴] 현재 화면 ID */
  activeItem: string;
  /** [선택 콜백] 메뉴 탭 시 화면 ID 전달 */
  onSelect: (item: string) => void;
  /** [메뉴 목록] id·라벨·아이콘 배열 */
  items: Array<{ id: string; label: string; icon: React.ReactNode }>;
  /** [추가 클래스] 고정 위치 또는 너비 커스텀 클래스 */
  className?: string;
}

/**
 * [ELM-NAV-01] 모바일 하단 네비게이션 바 컴포넌트
 * - 목적: 모바일 뷰포트에서 주요 서비스(대시보드·가계부·모아당번·모아머니·설정)로 즉시 이동하며 44px 이상 터치 타겟을 보장한다.
 */
export const ElmNav01: React.FC<ElmNav01Props> = ({
  activeItem,
  onSelect,
  items,
  className = '',
}) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(NAV_COLLAPSED_KEY) === 'true';
  });
  const touchStartX = useRef<number | null>(null);

  const updateCollapsed = (next: boolean) => {
    setIsCollapsed(next);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(NAV_COLLAPSED_KEY, String(next));
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    if (touchStartX.current - endX > 40) {
      updateCollapsed(true);
    }
    touchStartX.current = null;
  };

  if (isCollapsed) {
    return (
      <button
        type="button"
        onClick={() => updateCollapsed(false)}
        aria-label="하단 내비게이션 펼치기"
        title="하단 내비게이션 펼치기"
        className="fixed bottom-3 left-3 z-50 flex items-center justify-center w-11 h-11 rounded-full border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md text-indigo-600 dark:text-indigo-400 shadow-lg active:scale-95 transition-transform cursor-pointer"
      >
        <ChevronRight className="w-5 h-5" />
      </button>
    );
  }

  return (
    <nav
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`elm-nav-bar fixed bottom-0 left-0 right-0 z-40 h-16 flex items-center justify-evenly px-2 w-full transition-colors border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md text-slate-700 dark:text-slate-300 shadow-lg ${className}`}
    >
      <button
        type="button"
        onClick={() => updateCollapsed(true)}
        aria-label="하단 내비게이션 접기"
        title="하단 내비게이션 접기"
        className="flex items-center justify-center w-8 min-h-[44px] text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      {items.map((item) => {
        const isActive = activeItem === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`flex flex-col items-center justify-center min-w-[56px] min-h-[44px] transition-colors ${
              isActive
                ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                : 'text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            <div className="w-5 h-5 flex items-center justify-center">{item.icon}</div>
            <span className="text-[10px] mt-1 leading-none">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
