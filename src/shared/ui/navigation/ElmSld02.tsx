import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** [ELM-SLD-02] 좌우 버튼형 슬라이드 트랙 Props */
export interface ElmSld02Props {
  /** [자식 요소] 가로 트랙에 나열할 카드/항목 */
  children: React.ReactNode;
  /** [버튼 노출] 좌우 이동 화살표 표시 여부 */
  showNavButtons?: boolean;
}

/**
 * [ELM-SLD-02] 좌우 이동 버튼형 가로 슬라이드 트랙 컴포넌트
 * - 목적: 스냅(snap-x)이 적용된 가로 스크롤 트랙 양측에 부드러운 이동 버튼을 결합한다.
 */
export const ElmSld02: React.FC<ElmSld02Props> = ({ children, showNavButtons = true }) => {
  const trackRef = useRef<HTMLDivElement>(null);

  const scrollLeft = () => {
    if (trackRef.current) {
      trackRef.current.scrollBy({ left: -260, behavior: 'smooth' });
    }
  };

  const scrollRight = () => {
    if (trackRef.current) {
      trackRef.current.scrollBy({ left: 260, behavior: 'smooth' });
    }
  };

  return (
    <div className="relative w-full group">
      {showNavButtons && (
        <>
          <button
            type="button"
            onClick={scrollLeft}
            className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-2 z-10 w-7 h-7 rounded-full bg-white shadow-md border border-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-all opacity-80 group-hover:opacity-100"
            title="왼쪽 이동"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={scrollRight}
            className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-2 z-10 w-7 h-7 rounded-full bg-white shadow-md border border-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-all opacity-80 group-hover:opacity-100"
            title="오른쪽 이동"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </>
      )}

      <div
        ref={trackRef}
        className="w-full flex items-center gap-3 overflow-x-auto py-2 px-1 scroll-smooth no-scrollbar snap-x snap-mandatory"
      >
        {children}
      </div>
    </div>
  );
};
