import React, { useEffect } from 'react';
import { Check, Info, AlertCircle, X } from 'lucide-react';

/** [ELM-TOA-01] 플로팅 상태 피드백 토스트 레이어 Props */
export interface ElmToast01Props {
  /** [메시지] 표시할 알림 문자열 (null 이면 미노출) */
  message: string | null;
  /** [유형] 시맨틱 배색 타입 (success / info / warning / error) */
  type?: 'success' | 'info' | 'warning' | 'error';
  /** [닫기 콜백] 자동 타이머 만료 또는 수동 X 클릭 시 실행 */
  onClose?: () => void;
  /** [유지 시간] 자동 닫힘 밀리초 (기본 3000ms) */
  duration?: number;
  /** [추가 클래스] 외부 레이아웃 커스텀 클래스 */
  className?: string;
}

/**
 * [ELM-TOA-01] 플로팅 상태 피드백 토스트 컴포넌트
 * - 목적: 브라우저 내장 alert 대신 화면 하단 중앙에 비침습적 상태 알림을 제공한다.
 */
export const ElmToast01: React.FC<ElmToast01Props> = ({
  message,
  type = 'success',
  onClose,
  duration = 3000,
  className = '',
}) => {
  useEffect(() => {
    if (!message || !onClose) return;
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [message, onClose, duration]);

  if (!message) return null;

  const styleConfig = {
    success: {
      bg: 'bg-slate-900/95 dark:bg-zinc-800/95 border-emerald-500/40 text-white',
      badge: 'bg-emerald-500/20 text-emerald-400',
      icon: <Check className="w-4 h-4 text-emerald-400 shrink-0" />,
    },
    info: {
      bg: 'bg-slate-900/95 dark:bg-zinc-800/95 border-indigo-500/40 text-white',
      badge: 'bg-indigo-500/20 text-indigo-400',
      icon: <Info className="w-4 h-4 text-indigo-400 shrink-0" />,
    },
    warning: {
      bg: 'bg-slate-900/95 dark:bg-zinc-800/95 border-amber-500/40 text-white',
      badge: 'bg-amber-500/20 text-amber-400',
      icon: <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />,
    },
    error: {
      bg: 'bg-slate-900/95 dark:bg-zinc-800/95 border-rose-500/40 text-white',
      badge: 'bg-rose-500/20 text-rose-400',
      icon: <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />,
    },
  }[type];

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-60 flex items-center gap-2.5 px-4 py-2.5 rounded-full border shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-3 duration-200 select-none max-w-[94vw] sm:max-w-none w-auto ${styleConfig.bg} ${className}`}
    >
      <div className={`p-1 rounded-full ${styleConfig.badge}`}>{styleConfig.icon}</div>
      <span className="text-xs sm:text-sm font-semibold tracking-tight text-white whitespace-normal sm:whitespace-nowrap">
        {message}
      </span>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="ml-1 p-0.5 rounded-full text-slate-400 hover:text-white transition-colors cursor-pointer"
          title="닫기"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
