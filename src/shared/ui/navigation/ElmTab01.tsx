import React, { useRef, useEffect } from 'react';

/** [ELM-TAB-01] 수평 스크롤 탭 네비게이션 Props */
export interface ElmTab01Props {
  /** [탭 목록] 식별자·라벨·건수 배열 */
  tabs: Array<{ id: string; label: string; count?: number }>;
  /** [활성 탭] 현재 선택된 탭 id */
  activeTab: string;
  /** [변경 콜백] 탭 클릭 시 id 전달 */
  onTabChange: (id: string) => void;
  /** [추가 클래스] 외부 래퍼 클래스 */
  className?: string;
}

/**
 * [ELM-TAB-01] 탭 네비게이션 컴포넌트
 * - 목적: 좁은 모바일에서도 줄바꿈 없이 가로 스크롤 가능한 탭 바를 제공하며 양 끝 경계에서는 상하 스크롤을 허용한다.
 */
export const ElmTab01: React.FC<ElmTab01Props> = ({
  tabs,
  activeTab,
  onTabChange,
  className = '',
}) => {
  const tabRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = tabRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      const rawDelta = Math.abs(e.deltaX) > 0 ? e.deltaX : e.deltaY;
      if (rawDelta === 0) return;

      const isAtStart = el.scrollLeft <= 1;
      const isAtEnd = el.scrollLeft >= Math.floor(el.scrollWidth - el.clientWidth) - 2;

      // 첫/끝 지점 경계에 도달한 방향의 휠은 상위 페이지 세로 스크롤로 넘긴다.
      if ((isAtStart && rawDelta < 0) || (isAtEnd && rawDelta > 0)) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      el.scrollLeft += rawDelta;
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  return (
    <div
      ref={tabRef}
      className={`w-full max-w-full overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden flex items-center border-b border-slate-200 bg-white shrink-0 scroll-smooth ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`relative px-3 sm:px-4 py-2.5 sm:py-3 text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 shrink-0 ${
              isActive ? 'text-indigo-600 font-bold' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                  isActive ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {tab.count}
              </span>
            )}
            {isActive && (
              <div className="absolute bottom-0 inset-x-0 h-0.5 bg-indigo-600 rounded-t" />
            )}
          </button>
        );
      })}
    </div>
  );
};
