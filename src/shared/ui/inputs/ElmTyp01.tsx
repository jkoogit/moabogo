import React from 'react';

/** [ELM-TYP-01] 화면 및 섹션 최상단 메인 타이틀 Props */
export interface ElmTyp01Props {
  /** [제목] 화면 또는 섹션 대표 제목 */
  title: string;
  /** [배지] 제목 우측에 표시할 상태/역할 배지 */
  badge?: string;
  /** [부제목] 제목 아래 보조 설명 문구 */
  subtitle?: string;
  /** [추가 클래스] 외부 레이아웃 커스텀 클래스 */
  className?: string;
  /** [우측 액션] 1행 우측에 배치할 버튼/컨트롤 노드 */
  actions?: React.ReactNode;
}

/**
 * [ELM-TYP-01] 메인 타이틀 컴포넌트
 * - 목적: 화면 및 주요 섹션의 최상단 제목을 수직 100% 중앙 정렬하고 배지·우측 액션·부제목을 일관 배치한다.
 * - 모바일(360px): 1행에 [제목+배지]와 [액션 버튼]을 두고 부제목은 2행 전폭으로 줄바꿈해 가독성을 확보한다.
 */
export const ElmTyp01: React.FC<ElmTyp01Props> = ({
  title,
  badge,
  subtitle,
  className = '',
  actions,
}) => {
  if (actions) {
    return (
      <div className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 w-full ${className}`}>
        {/* 1행 좌측: 타이틀 및 뱃지 */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <h2 className="text-base sm:text-lg md:text-xl font-bold text-slate-900 dark:text-zinc-100 tracking-tight leading-none flex items-center break-keep">
            {title}
          </h2>
          {badge && (
            <span className="inline-flex items-center px-2 py-0.5 text-xs font-semibold rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-800 leading-none whitespace-nowrap shrink-0">
              {badge}
            </span>
          )}
        </div>

        {/* 1행 우측: 액션 버튼 그룹 */}
        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          {actions}
        </div>

        {/* 2행: 화면 설명 문구 (버튼 다음 줄 전폭 줄바꿈 표시) */}
        {subtitle && (
          <p className="w-full text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-normal break-keep">
            {subtitle}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={`flex flex-col justify-center ${className}`}>
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-h-[32px]">
        <h2 className="text-base sm:text-lg md:text-xl font-bold text-slate-900 dark:text-zinc-100 tracking-tight leading-none flex items-center break-keep">
          {title}
        </h2>
        {badge && (
          <span className="inline-flex items-center px-2 py-0.5 text-xs font-semibold rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-800 leading-none whitespace-nowrap shrink-0">
            {badge}
          </span>
        )}
      </div>
      {subtitle && (
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 leading-normal break-keep">{subtitle}</p>
      )}
    </div>
  );
};
