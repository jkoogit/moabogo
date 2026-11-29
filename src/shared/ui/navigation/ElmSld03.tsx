import React, { useState, useRef, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** [ELM-SLD-03] 슬라이드드래그휠(버튼) Props */
export interface ElmSld03Props {
  /** [자식 요소] 가로 트랙 내부 아이템 */
  children: React.ReactNode;
  /** [버튼 노출] 좌우 단계 이동 버튼 표시 여부 */
  showNavButtons?: boolean;
  /** [이동 폭] 화살표 클릭 시 이동할 px 폭 */
  stepWidth?: number;
  /** [추가 클래스] 외부 컨테이너 클래스 */
  className?: string;
  /** [내부 트랙 클래스] 스크롤 컨테이너 클래스 */
  innerClassName?: string;
  /** [외부 Ref] 상위 위젯에서 스크롤 위치를 직접 제어하기 위한 ref */
  externalRef?: React.RefObject<HTMLDivElement | null>;
}

/**
 * [ELM-SLD-03] 슬라이드드래그휠(버튼) 컴포넌트
 * - 목적: 스크롤바를 숨기고 마우스·터치 드래그, 휠 가로 스크롤 변환, ◀/▶ 이동 버튼을 결합한다.
 * - 핵심 분기: `{ passive: false }` wheel 리스너로 횡스크롤 구간에서 배경 페이지 세로 스크롤을 차단한다.
 */
export const ElmSld03: React.FC<ElmSld03Props> = ({
  children,
  showNavButtons = true,
  stepWidth = 240,
  className = '',
  innerClassName = '',
  externalRef,
}) => {
  const localContainerRef = useRef<HTMLDivElement>(null);
  const [node, setNode] = useState<HTMLDivElement | null>(null);

  const setRef = (el: HTMLDivElement | null) => {
    (localContainerRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
    if (externalRef && 'current' in externalRef) {
      (externalRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
    }
    setNode(el);
  };

  const [isDragging, setIsDragging] = useState(false);
  const isDown = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftRef = useRef(0);
  const hasDraggedRef = useRef(false);

  // DOM 레벨 { passive: false } 리스너로 상하 휠을 가로 스크롤로 전환하되 양 끝 경계에서는 통과시킨다.
  useEffect(() => {
    if (!node) return;

    const handleWheel = (e: WheelEvent) => {
      const canScroll = node.scrollWidth > node.clientWidth + 2;
      if (!canScroll) {
        return;
      }

      const rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (rawDelta === 0) return;

      const isAtStart = node.scrollLeft <= 2;
      const isAtEnd = node.scrollLeft >= Math.floor(node.scrollWidth - node.clientWidth) - 2;

      if ((isAtStart && rawDelta < 0) || (isAtEnd && rawDelta > 0)) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      const multiplier = e.deltaMode === 1 ? 24 : 1;
      node.scrollLeft += rawDelta * multiplier;
    };

    node.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      node.removeEventListener('wheel', handleWheel);
    };
  }, [node]);

  useEffect(() => {
    const onWindowMouseUp = () => {
      if (isDown.current) {
        isDown.current = false;
        setIsDragging(false);
      }
    };
    window.addEventListener('mouseup', onWindowMouseUp);
    return () => window.removeEventListener('mouseup', onWindowMouseUp);
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    isDown.current = true;
    hasDraggedRef.current = false;
    setIsDragging(true);
    if (!node) return;
    startXRef.current = e.pageX - node.offsetLeft;
    scrollLeftRef.current = node.scrollLeft;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDown.current || !node) return;
    const x = e.pageX - node.offsetLeft;
    const walk = (x - startXRef.current) * 1.5;
    if (Math.abs(walk) > 4) {
      hasDraggedRef.current = true;
      node.scrollLeft = scrollLeftRef.current - walk;
    }
  };

  const handleMouseUp = () => {
    if (!isDown.current) return;
    isDown.current = false;
    setIsDragging(false);
  };

  const handleMouseLeave = () => {
    if (isDown.current) {
      isDown.current = false;
      setIsDragging(false);
    }
  };

  const touchStartX = useRef(0);
  const touchStartY = useRef(0);
  const touchScrollLeft = useRef(0);
  const isHorizontalTouch = useRef<boolean | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!node) return;
    touchStartX.current = e.touches[0].pageX;
    touchStartY.current = e.touches[0].pageY;
    touchScrollLeft.current = node.scrollLeft;
    hasDraggedRef.current = false;
    isHorizontalTouch.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!node) return;
    const x = e.touches[0].pageX;
    const y = e.touches[0].pageY;
    const diffX = x - touchStartX.current;
    const diffY = y - touchStartY.current;

    if (isHorizontalTouch.current === null && (Math.abs(diffX) > 5 || Math.abs(diffY) > 5)) {
      isHorizontalTouch.current = Math.abs(diffX) > Math.abs(diffY);
    }

    if (isHorizontalTouch.current) {
      hasDraggedRef.current = true;
      node.scrollLeft = touchScrollLeft.current - diffX * 1.2;
    }
  };

  const handleTouchEnd = () => {
    isHorizontalTouch.current = null;
  };

  const handleNavPrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (node) {
      node.scrollBy({ left: -stepWidth, behavior: 'smooth' });
    }
  };

  const handleNavNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (node) {
      node.scrollBy({ left: stepWidth, behavior: 'smooth' });
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`relative w-full group select-none ${className}`}
    >
      {showNavButtons && (
        <>
          <button
            type="button"
            onClick={handleNavPrev}
            className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-2 sm:-translate-x-3 z-20 w-8 h-8 rounded-full bg-white dark:bg-[#1a1a1e] shadow-lg border border-slate-200 dark:border-[#27272a] flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-50 dark:hover:bg-[#27272a] transition-all opacity-85 group-hover:opacity-100 cursor-pointer"
            title="이전 항목 (1개 이동)"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleNavNext}
            className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-2 sm:translate-x-3 z-20 w-8 h-8 rounded-full bg-white dark:bg-[#1a1a1e] shadow-lg border border-slate-200 dark:border-[#27272a] flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-50 dark:hover:bg-[#27272a] transition-all opacity-85 group-hover:opacity-100 cursor-pointer"
            title="다음 항목 (1개 이동)"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </>
      )}

      <div
        ref={setRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClickCapture={(e) => {
          // 드래그 후 손가락/마우스를 뗄 때 내부 항목의 오작동 클릭을 차단한다.
          if (hasDraggedRef.current) {
            e.stopPropagation();
            e.preventDefault();
            hasDraggedRef.current = false;
          }
        }}
        className={`w-full flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden [scroll-snap-type:none] snap-none touch-pan-x ${
          isDragging ? 'cursor-grabbing select-none' : 'cursor-grab'
        } ${innerClassName}`}
        style={{
          scrollBehavior: 'auto',
          scrollSnapType: 'none',
        }}
      >
        {children}
      </div>
    </div>
  );
};
