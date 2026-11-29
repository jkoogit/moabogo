import React, { useState, useRef, useEffect } from 'react';
import { Copy, X } from 'lucide-react';

/** [ELM-TIP-01] 롱프레스 툴팁 & 클립보드 복사 Props */
export interface ElmTip01Props {
  /** [원본 텍스트] 말줄임 시 전체 팝오버로 노출하고 복사할 문자열 */
  text: string;
  /** [자식 요소] 커스텀 트리거 콘텐츠 */
  children?: React.ReactNode;
  /** [추가 클래스] 외부 래퍼 클래스 */
  className?: string;
  /** [텍스트 클래스] 기본 text span 스타일 */
  badgeClassName?: string;
  /** [복사 알림 콜백] 복사 완료 토스트 메시지 전달 */
  onCopyNotice?: (msg: string) => void;
}

/**
 * [ELM-TIP-01] 롱프레스 툴팁 & 원클릭 복사 컴포넌트
 * - 목적: 450ms 길게 누르면 잘린(truncate) 원본 전문을 팝오버로 펼치고 원클릭 클립보드 복사를 지원한다.
 * - 반응형 & 생명주기: 모바일(360px)에서는 `fixed inset-x-3`으로 잘림을 방지하고 언마운트 시 모든 타이머를 정리한다.
 */
export const ElmTip01: React.FC<ElmTip01Props> = ({
  text,
  children,
  className = '',
  badgeClassName = '',
  onCopyNotice,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPressTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearPressTimer();
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const startPress = () => {
    clearPressTimer();
    timerRef.current = setTimeout(() => {
      setIsOpen(true);
    }, 450);
  };

  const cancelPress = () => {
    clearPressTimer();
  };

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
      }
      setCopied(true);
      onCopyNotice?.(`✓ 클립보드에 복사되었습니다: "${text}"`);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div
      className={`relative inline-flex items-center ${className}`}
      onMouseDown={startPress}
      onMouseUp={cancelPress}
      onMouseLeave={cancelPress}
      onTouchStart={startPress}
      onTouchEnd={cancelPress}
      onTouchCancel={cancelPress}
    >
      {children ? (
        children
      ) : (
        <span
          className={`truncate cursor-help select-text ${badgeClassName}`}
          title="길게 누르면 전체보기 및 복사"
        >
          {text}
        </span>
      )}

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-50 bg-black/15"
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(false);
            }}
          />
          <div
            role="dialog"
            aria-label="전체 텍스트 툴팁"
            className="fixed inset-x-3 bottom-20 sm:inset-auto sm:absolute sm:left-0 sm:bottom-full sm:mb-1.5 z-50 w-auto sm:min-w-[200px] sm:max-w-[320px] p-3 rounded-xl bg-slate-900 text-white dark:bg-zinc-800 border border-slate-700 dark:border-zinc-700 shadow-2xl text-xs space-y-1.5 animate-in fade-in zoom-in-95 select-text"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 dark:border-zinc-700 pb-1 text-[10px] text-slate-400 font-bold">
              <span>전체 내용 (롱프레스)</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[44px] sm:min-h-[32px] flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                  title="클립보드 복사"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copied ? '복사됨' : '복사'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="툴팁 닫기"
                  className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center text-slate-400 hover:text-white rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <p className="text-[11px] font-mono leading-relaxed break-all select-all text-slate-100">
              {text}
            </p>
          </div>
        </>
      )}
    </div>
  );
};
