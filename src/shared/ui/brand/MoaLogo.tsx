import React from 'react';
import { useTheme } from '../../../context/ThemeContext';

/** [브랜드 리소스 경로] 테마 및 용도별 공식 브랜드 이미지 경로 SSOT */
export const BRAND_ASSET_PATHS = {
  appIcon: '/images/brand/pwa-icon-512.png',
  favicon: {
    light: '/images/brand/favicon-light-32.png',
    dark: '/images/brand/favicon-32.png',
    dawn: '/images/brand/favicon-32.png',
  },
  symbol: {
    light: '/images/brand/symbol-light-128.png',
    dark: '/images/brand/symbol-app-128.png',
    dawn: '/images/brand/symbol-app-128.png',
  },
  horizontal: {
    light: '/images/brand/logo-horizontal-light.jpg',
    dark: '/images/brand/logo-horizontal-dark.jpg',
    dawn: '/images/brand/logo-horizontal-dawn.jpg',
  },
  vertical: {
    light: '/images/brand/logo-vertical-light.jpg',
    dark: '/images/brand/logo-vertical-dark.jpg',
    dawn: '/images/brand/logo-vertical-dawn.jpg',
  },
  og: {
    light: '/images/brand/og-light.jpg',
    dark: '/images/brand/og-dark.jpg',
    dawn: '/images/brand/og-dawn.jpg',
  },
} as const;

/** [MoaLogo] 모아보고 브랜드 로고 Props */
export interface MoaLogoProps {
  /** [추가 클래스] 외부 레이아웃 커스텀 클래스 */
  className?: string;
  /** [영문 태그 표시] sm 이상 뷰포트에서 `MoaBogo` 배지 표시 여부 */
  showTag?: boolean;
  /** [표시 변형] compact(상단 메뉴 심볼+워드마크) | banner(가로형 브랜드 워드마크 이미지) */
  variant?: 'compact' | 'banner';
  /** [클릭 콜백] 홈 이동 등 클릭 동작 핸들러 (미지정 시 정적 로고로 렌더) */
  onClick?: () => void;
}

/**
 * [브랜드 로고] 모아보고(MoaBogo) 테마 연동 로고 컴포넌트
 * - 목적: light / dark / dawn(여명 오션블루) 3종 테마에 맞춘 공식 브랜드 심볼·워드마크를 제공한다.
 */
export const MoaLogo: React.FC<MoaLogoProps> = ({
  className = '',
  showTag = true,
  variant = 'compact',
  onClick,
}) => {
  const { resolvedTheme } = useTheme();
  const symbolSrc = BRAND_ASSET_PATHS.symbol[resolvedTheme];
  const horizontalSrc = BRAND_ASSET_PATHS.horizontal[resolvedTheme];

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
      {variant === 'banner' ? (
        <img
          src={horizontalSrc}
          alt="모아보고 (MoaBogo)"
          className="h-9 w-auto rounded-lg object-contain"
        />
      ) : (
        <>
          <div
            className={`w-8 h-8 rounded-xl overflow-hidden flex items-center justify-center shrink-0 transition-all ${
              resolvedTheme === 'dawn'
                ? 'ring-1 ring-sky-400/50 shadow-md shadow-blue-500/20'
                : resolvedTheme === 'dark'
                  ? 'ring-1 ring-amber-400/30 shadow-sm'
                  : 'border border-slate-200 bg-white shadow-xs'
            }`}
          >
            <img
              src={symbolSrc}
              alt="모아보고 심볼"
              className="w-full h-full object-cover"
            />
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
        </>
      )}
    </div>
  );
};
