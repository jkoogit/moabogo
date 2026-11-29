import React from 'react';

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
}) => (
  <nav
    className={`h-16 flex items-center justify-around px-2 w-full transition-colors border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md text-slate-700 dark:text-slate-300 shadow-lg ${className}`}
  >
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
