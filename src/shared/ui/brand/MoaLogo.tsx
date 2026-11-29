import React from 'react';
import { Layers } from 'lucide-react';
import { useTheme } from '../../../context/ThemeContext';

/** [MoaLogo] 모아보고 브랜드 로고 Props */
export interface MoaLogoProps {
  /** [추가 클래스] 외부 레이아웃 커스텀 클래스 */
  className?: string;
  /** [영문 태그 표시] sm 이상 뷰포트에서 `MoaBogo` 배지 표시 여부 */
  showTag?: boolean;
  /** [클릭 콜백] 홈 이동 등 클릭 동작 핸들러 (미지정 시 정적 로고로 렌더) */
  onClick?: () => void;
}

/**
 * [브랜드 로고] 모아보고(MoaBogo) 테마 연동 로고 컴포넌트
 * - 목적: light / dark / dawn(라이트 오션블루) 3종 테마에서 고대비 브랜드 심볼과 타이포그래피를 제공한다.
 */
export const MoaLogo: React.FC<MoaLogoProps> = ({
  className = '',
  showTag = true,
  onClick,
}) => {
  const { resolvedTheme } = useTheme();

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`flex items-center gap-2.5 select-none transition-all rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
        onClick ? 'cursor-pointer hover:opacity-85 active:scale-95 min-h-[44px] px-1' : ''
      } ${className}`}
      title={onClick ? '모아보고 홈으로 이동' : undefined}
    >
      <div
        className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold shrink-0 transition-all ${
          resolvedTheme === 'dawn'
            ? 'bg-gradient-to-tr from-blue-600 to-sky-400 text-white shadow-md shadow-blue-500/25 ring-1 ring-sky-400/30'
            : resolvedTheme === 'dark'
              ? 'bg-zinc-800 text-zinc-100 border border-zinc-700 shadow-sm ring-1 ring-zinc-600/30'
              : 'bg-gradient-to-tr from-indigo-600 to-blue-500 text-white shadow-md shadow-indigo-500/20'
        }`}
      >
        <Layers className="w-4 h-4" />
      </div>

      <div className="flex items-center gap-1.5">
        <span
          className={`font-black text-base tracking-tight transition-colors ${
            resolvedTheme === 'dawn'
              ? 'bg-gradient-to-r from-[#0d2746] via-blue-700 to-sky-600 bg-clip-text text-transparent font-extrabold'
              : resolvedTheme === 'dark'
                ? 'text-zinc-100 font-extrabold tracking-tight'
                : 'bg-gradient-to-r from-blue-600 via-indigo-600 to-teal-500 bg-clip-text text-transparent font-extrabold'
          }`}
        >
          모아보고
        </span>

        {showTag && (
          <span
            className={`hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded font-semibold border transition-colors ${
              resolvedTheme === 'dawn'
                ? 'bg-blue-100/90 text-blue-800 border-blue-300'
                : resolvedTheme === 'dark'
                  ? 'bg-zinc-800 text-zinc-400 border-zinc-700'
                  : 'bg-indigo-50 text-indigo-600 border-indigo-200/80'
            }`}
          >
            MoaBogo
          </span>
        )}
      </div>
    </div>
  );
};
