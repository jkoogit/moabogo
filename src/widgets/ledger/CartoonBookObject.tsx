/**
 * [역할] 3D 책등/북커버 장부 카드 시각화 위젯 컴포넌트
 */

// ============================================================================
// src/widgets/ledger/CartoonBookObject.tsx
// 카툰 북 스택 오브젝트 위젯 (WP-04: SCR_LED_01에서 분리해 대시보드/가계부 공용 제공)
// ============================================================================

import React from 'react';
import { Bookmark } from 'lucide-react';
import type { LedgerBook } from './types';

export const COVER_COLOR_PRESETS = [
  { name: '클래식 블루', color: '#3a7bbd' },
  { name: '포레스트 그린', color: '#5f8430' },
  { name: '어텀 앰버', color: '#e5a622' },
  { name: '브릭 레드', color: '#b73c26' },
  { name: '로열 버건디', color: '#9e242f' },
  { name: '슬레이트 차콜', color: '#475569' },
  { name: '바이올렛 퍼플', color: '#7c3aed' },
  { name: '피치 코랄', color: '#f97316' },
];

export interface CartoonBookObjectProps {
  book: LedgerBook;
  idx: number;
  total: number;
  thicknessScale: number;
  isSelected: boolean;
  onSelect: () => void;
  isDragging?: boolean;
  isDragOver?: boolean;
}

export function adjustBrightness(hex: string, percent: number): string {
  const cleanHex = hex.replace('#', '');
  if (cleanHex.length !== 6) return hex;
  const num = parseInt(cleanHex, 16);
  if (isNaN(num)) return hex;
  const r = Math.min(255, Math.max(0, (num >> 16) + Math.round(255 * (percent / 100))));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00ff) + Math.round(255 * (percent / 100))));
  const b = Math.min(255, Math.max(0, (num & 0x0000ff) + Math.round(255 * (percent / 100))));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function getThicknessScale(balance: number, maxBal: number): number {
  if (maxBal <= 0) return 1.0;
  const ratio = Math.max(0, Math.min(1, Math.abs(balance) / maxBal));
  return 1.0 + ratio * 1.0;
}

export const CartoonStackedBookObject: React.FC<CartoonBookObjectProps> = ({
  book,
  idx,
  total,
  thicknessScale = 1.0,
  isSelected,
  onSelect,
  isDragging = false,
}) => {
  const theme = (() => {
    if (book.customCoverColor) {
      const base = book.customCoverColor;
      return {
        id: `cartoon-custom-${book.id}`,
        coverTop: adjustBrightness(base, 24),
        coverSpine: base,
        coverBottom: adjustBrightness(base, -28),
        pageColor: '#fdfbf2',
        pageLine: '#cfc6b0',
        ribbon: '#fbbf24',
        accent: adjustBrightness(base, 36),
        labelBg: '#ffffff',
        labelBorder: adjustBrightness(base, -40),
        labelText: adjustBrightness(base, -60),
        badgeBg: adjustBrightness(base, -20),
        badgeText: '#ffffff',
        cornerDeco: '#fbbf24',
      };
    }
    switch (book.designStyle) {
      case 'HARDCOVER':
        return {
          id: `cartoon-blue-${book.id}`,
          coverTop: '#6ba3d6',
          coverSpine: '#3a7bbd',
          coverBottom: '#275b94',
          pageColor: '#fbf7ee',
          pageLine: '#cfc6b0',
          ribbon: '#f59e0b',
          accent: '#93c5fd',
          labelBg: '#ffffff',
          labelBorder: '#1e40af',
          labelText: '#1e3a8a',
          badgeBg: '#1e3a8a',
          badgeText: '#ffffff',
          cornerDeco: '#fbbf24',
        };
      case 'LEATHER':
        return {
          id: `cartoon-green-${book.id}`,
          coverTop: '#84a953',
          coverSpine: '#5f8430',
          coverBottom: '#425f1e',
          pageColor: '#faf6ea',
          pageLine: '#c9be9f',
          ribbon: '#ef4444',
          accent: '#86efac',
          labelBg: '#fefce8',
          labelBorder: '#166534',
          labelText: '#14532d',
          badgeBg: '#15803d',
          badgeText: '#ffffff',
          cornerDeco: '#fbbf24',
        };
      case 'KRAFT':
        return {
          id: `cartoon-yellow-${book.id}`,
          coverTop: '#f6c344',
          coverSpine: '#e5a622',
          coverBottom: '#b7790b',
          pageColor: '#fdfbf2',
          pageLine: '#d5cca7',
          ribbon: '#3b82f6',
          accent: '#fef08a',
          labelBg: '#ffffff',
          labelBorder: '#b45309',
          labelText: '#78350f',
          badgeBg: '#b45309',
          badgeText: '#ffffff',
          cornerDeco: '#78350f',
        };
      case 'FABRIC':
        return {
          id: `cartoon-brick-${book.id}`,
          coverTop: '#d75841',
          coverSpine: '#b73c26',
          coverBottom: '#8f2916',
          pageColor: '#faf3e3',
          pageLine: '#cfbea0',
          ribbon: '#10b981',
          accent: '#fca5a5',
          labelBg: '#fff7ed',
          labelBorder: '#991b1b',
          labelText: '#7f1d1d',
          badgeBg: '#991b1b',
          badgeText: '#ffffff',
          cornerDeco: '#fef08a',
        };
      case 'SLATE':
        return {
          id: `cartoon-slate-${book.id}`,
          coverTop: '#64748b',
          coverSpine: '#475569',
          coverBottom: '#334155',
          pageColor: '#f8fafc',
          pageLine: '#cbd5e1',
          ribbon: '#f97316',
          accent: '#94a3b8',
          labelBg: '#ffffff',
          labelBorder: '#334155',
          labelText: '#1e293b',
          badgeBg: '#334155',
          badgeText: '#ffffff',
          cornerDeco: '#cbd5e1',
        };
      case 'VINTAGE_BURGUNDY':
      default:
        return {
          id: `cartoon-burgundy-${book.id}`,
          coverTop: '#be3944',
          coverSpine: '#9e242f',
          coverBottom: '#74151e',
          pageColor: '#faf4e4',
          pageLine: '#cfbf9f',
          ribbon: '#fbbf24',
          accent: '#fca5a5',
          labelBg: '#fff1f2',
          labelBorder: '#881337',
          labelText: '#881337',
          badgeBg: '#881337',
          badgeText: '#ffffff',
          cornerDeco: '#fbbf24',
        };
    }
  })();

  const stackOffsets = [
    { x: -5, rot: -0.5 },
    { x: 6, rot: 0.6 },
    { x: -3, rot: -0.3 },
    { x: 4, rot: 0.4 },
    { x: 0, rot: 0.0 },
  ];
  const offset = stackOffsets[idx % stackOffsets.length];
  const bookHeight = Math.round(54 * thicknessScale);
  const svgHeight = Math.round(76 * thicknessScale);

  return (
    <div
      onClick={onSelect}
      className={`cursor-pointer relative w-full transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 ${
        isDragging ? 'opacity-50' : ''
      }`}
      style={{
        height: `${bookHeight}px`,
        transform: isDragging
          ? 'scale(1.02) translateY(-2px)'
          : isSelected
          ? 'translateX(-10px) scale(1.015)'
          : `translateX(${offset.x}px) rotate(${offset.rot}deg)`,
      }}
      title={`"${book.title}" 가계부 선택 (두께: ${thicknessScale.toFixed(2)}배, 잔액: ${book.balance.toLocaleString()}원)`}
    >
      <svg
        viewBox={`0 0 760 ${svgHeight}`}
        preserveAspectRatio="none"
        className="w-full h-full overflow-visible"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={`spine-${theme.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={theme.coverTop} />
            <stop offset="35%" stopColor={theme.coverSpine} />
            <stop offset="100%" stopColor={theme.coverBottom} />
          </linearGradient>

          <linearGradient id={`pages-${theme.id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#ded3b8" />
            <stop offset="30%" stopColor={theme.pageColor} />
            <stop offset="90%" stopColor={theme.pageColor} />
            <stop offset="100%" stopColor="#cfc1a0" />
          </linearGradient>

          <filter id={`shadow-${theme.id}`} x="-6%" y="-10%" width="112%" height="150%">
            <feDropShadow
              dx="0"
              dy={isSelected ? 8 : 4}
              stdDeviation={isSelected ? 6 : 2.5}
              floodColor="#1e1b18"
              floodOpacity={isSelected ? 0.45 : 0.28}
            />
          </filter>
        </defs>

        <ellipse
          cx="380"
          cy={svgHeight - 10}
          rx="360"
          ry="6"
          fill="#1e170f"
          opacity={isSelected ? 0.4 : idx === total - 1 ? 0.3 : 0.12}
        />

        <g filter={`url(#shadow-${theme.id})`}>
          <path
            d={
              isSelected
                ? `M 88,38 C 88,${svgHeight - 16} 98,${svgHeight - 8} 94,${svgHeight + 12} L 84,${svgHeight + 6} L 74,${svgHeight + 14} C 76,${svgHeight - 6} 74,${svgHeight - 20} 74,38 Z`
                : `M 86,40 C 86,${svgHeight - 22} 92,${svgHeight - 16} 90,${svgHeight - 2} L 82,${svgHeight - 7} L 74,${svgHeight - 1} C 76,${svgHeight - 16} 74,${svgHeight - 26} 74,40 Z`
            }
            fill={theme.ribbon}
            stroke="#1e1b18"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <line
            x1="81"
            y1="40"
            x2="81"
            y2={isSelected ? svgHeight + 5 : svgHeight - 6}
            stroke="#fef08a"
            strokeWidth="1.2"
            strokeDasharray="2 2"
          />
        </g>

        <g filter={`url(#shadow-${theme.id})`}>
          <path
            d={`M 660,14 L 734,14 C 740,14 744,18 744,24 L 744,${svgHeight - 24} C 744,${svgHeight - 18} 740,${svgHeight - 14} 734,${svgHeight - 14} L 660,${svgHeight - 14} Z`}
            fill={`url(#pages-${theme.id})`}
            stroke="#1e1b18"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {Array.from({ length: Math.max(5, Math.round(5 * thicknessScale)) }).map((_, lineIdx, arr) => {
            const lineY = Math.round(22 + (lineIdx / Math.max(1, arr.length - 1)) * (svgHeight - 44));
            return (
              <line
                key={`page-line-${lineIdx}`}
                x1="664"
                y1={lineY}
                x2="736"
                y2={lineY}
                stroke={theme.pageLine}
                strokeWidth="1.2"
              />
            );
          })}

          <path
            d={`M 28,12 C 16,12 12,${Math.round(svgHeight * 0.3)} 12,${Math.round(svgHeight / 2)} C 12,${Math.round(svgHeight * 0.7)} 16,${svgHeight - 12} 28,${svgHeight - 12} L 672,${svgHeight - 12} C 676,${svgHeight - 12} 680,${svgHeight - 16} 680,${svgHeight - 20} L 680,20 C 680,16 676,12 672,12 Z`}
            fill={`url(#spine-${theme.id})`}
            stroke="#1e1b18"
            strokeWidth="3.4"
            strokeLinejoin="round"
          />

          <path
            d={`M 26,12 L 672,12 C 675,12 678,14 678,16 L 678,18 C 678,16 674,14 671,14 L 27,14 C 18,14 15,22 14,34 C 14,24 18,12 26,12 Z`}
            fill="rgba(255, 255, 255, 0.42)"
          />

          <path
            d={`M 27,${svgHeight - 14} L 672,${svgHeight - 14} C 675,${svgHeight - 14} 678,${svgHeight - 13} 678,${svgHeight - 12} L 28,${svgHeight - 12} C 17,${svgHeight - 12} 14,${svgHeight - 22} 14,${svgHeight - 34} C 14,${svgHeight - 22} 17,${svgHeight - 14} 27,${svgHeight - 14} Z`}
            fill="rgba(0, 0, 0, 0.4)"
          />

          <path
            d={`M 24,14 C 18,16 16,24 16,${Math.round(svgHeight / 2)} C 16,${svgHeight - 24} 18,${svgHeight - 16} 24,${svgHeight - 14} L 32,${svgHeight - 14} C 28,${svgHeight - 18} 26,${svgHeight - 26} 26,${Math.round(svgHeight / 2)} C 26,26 28,18 32,14 Z`}
            fill={theme.cornerDeco}
            stroke="#1e1b18"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {[70, 210, 520, 640].map((rx, rIdx) => (
            <g key={`rib-${rIdx}`}>
              <rect
                x={rx}
                y="12"
                width="14"
                height={svgHeight - 24}
                rx="3"
                fill="rgba(0, 0, 0, 0.25)"
                stroke="#1e1b18"
                strokeWidth="2.2"
              />
              <line
                x1={rx + 7}
                y1="14"
                x2={rx + 7}
                y2={svgHeight - 14}
                stroke={theme.cornerDeco}
                strokeWidth="2.5"
              />
            </g>
          ))}

          <g transform={`translate(560, ${Math.round((svgHeight - 30) / 2)})`}>
            <circle cx="15" cy="15" r="14" fill={theme.badgeBg} stroke="#1e1b18" strokeWidth="2.4" />
            <circle cx="15" cy="15" r="11" fill="none" stroke={theme.cornerDeco} strokeWidth="1" strokeDasharray="2 2" />
            <text x="15" y="19" textAnchor="middle" fill={theme.badgeText} fontSize="9" fontWeight="900" fontFamily="sans-serif">
              {book.type === 'PERSONAL' ? '개인' : book.type === 'GROUP' ? '장기' : '단기'}
            </text>
          </g>
        </g>

        {isSelected && (
          <g transform={`translate(0, ${Math.round((svgHeight - 28) / 2)})`}>
            <rect x="-8" y="0" width="18" height="28" rx="4" fill="#ef4444" stroke="#1e1b18" strokeWidth="2.2" />
            <polygon points="1,9 7,14 1,19" fill="#ffffff" />
          </g>
        )}
      </svg>

      <div className="absolute inset-y-0 left-[14%] right-[22%] sm:left-[15%] sm:right-[24%] flex items-center pointer-events-none z-10">
        <div
          className="w-full flex items-center gap-1.5 px-2.5 py-1 rounded-md border-[2.2px] border-[#1e1b18] shadow-xs select-none min-w-0"
          style={{
            backgroundColor: theme.labelBg,
            maxHeight: `${Math.min(bookHeight - 12, 38)}px`,
            outline: `1px dashed ${theme.labelBorder}`,
            outlineOffset: '-3px',
          }}
        >
          <span
            className={`text-[9.5px] sm:text-[10px] font-black font-sans px-1.5 py-0.5 rounded border border-[#1e1b18] text-white shrink-0 shadow-2xs leading-none select-none ${
              book.type === 'PERSONAL'
                ? 'bg-indigo-600'
                : book.type === 'GROUP'
                ? 'bg-emerald-600'
                : 'bg-amber-600'
            }`}
          >
            {book.type === 'PERSONAL' ? '개인' : book.type === 'GROUP' ? '장기' : '단기'}
          </span>

          <span
            className="font-black text-[12px] sm:text-[13px] tracking-tight truncate drop-shadow-xs block min-w-0 flex-1 whitespace-nowrap overflow-hidden text-ellipsis select-none"
            style={{ color: theme.labelText }}
            title={`장부명: ${book.title}`}
          >
            {book.title}
          </span>
        </div>
      </div>

      {isSelected && (
        <div className="absolute right-[3%] sm:right-[4%] inset-y-0 flex items-center pointer-events-none z-20">
          <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full bg-amber-400 text-stone-900 border-2 border-stone-900 text-[8.5px] sm:text-[9.5px] font-black shadow-xs select-none animate-pulse">
            <Bookmark className="w-2.5 h-2.5 sm:w-3 sm:h-3 fill-stone-900 stroke-[2.5]" />
            <span className="hidden xs:inline">열람중</span>
          </span>
        </div>
      )}
    </div>
  );
};
