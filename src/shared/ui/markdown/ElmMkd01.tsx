import React, { useState } from 'react';
import { Check, Eye, Columns, FileText, Table, Network, Code, Edit2 } from 'lucide-react';
import { ElmMkdViewer } from './ElmMkdViewer';

/** [ELM-MKD-01] 마크다운 에디터 & 실시간 미리보기 Props */
export interface ElmMkd01Props {
  /** [마크다운 본문] 현재 편집/표시 문자열 */
  value: string;
  /** [변경 콜백] 본문 수정 또는 템플릿 삽입 시 호출 */
  onChange?: (val: string) => void;
  /** [플레이스홀더] 에디터 빈 상태 안내 */
  placeholder?: string;
  /** [행 수] textarea 기본 rows */
  rows?: number;
  /** [읽기 전용] true 시 뷰어 전용 렌더링 */
  readOnly?: boolean;
  /** [라벨] 상단 에디터 제목 */
  label?: string;
  /** [추가 클래스] 외부 래퍼 클래스 */
  className?: string;
  /** [최소 높이 클래스] 편집/미리보기 영역 높이 */
  heightClass?: string;
  /** [초기 모드] edit / preview / split 중 기본 탭 */
  defaultMode?: 'edit' | 'preview' | 'split';
}

/**
 * [ELM-MKD-01] 마크다운 에디터 & 미리보기 컴포넌트
 * - 목적: 편집·미리보기·분할 보기 모드 전환과 표/Mermaid/코드블록/체크리스트 프리셋 삽입을 제공한다.
 */
export const ElmMkd01: React.FC<ElmMkd01Props> = ({
  value,
  onChange,
  placeholder = 'Markdown 포맷으로 입력하세요...',
  rows = 10,
  readOnly = false,
  label,
  className = '',
  heightClass = 'min-h-[200px]',
  defaultMode = 'edit',
}) => {
  const [mode, setMode] = useState<'edit' | 'preview' | 'split'>(defaultMode);

  const handleInsertPreset = (template: string) => {
    if (!onChange) return;
    const prefix = value ? `${value.trimEnd()}\n\n` : '';
    onChange(`${prefix}${template}`);
  };

  if (readOnly) {
    return (
      <div className={`space-y-1.5 ${className}`}>
        {label && (
          <label className="text-xs font-bold text-slate-700 dark:text-zinc-300">{label}</label>
        )}
        <div
          className={`p-4 rounded-xl bg-slate-50 dark:bg-[#0E131F] border border-slate-200 dark:border-zinc-800 overflow-y-auto ${heightClass}`}
        >
          <ElmMkdViewer content={value} />
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {label && (
            <label className="text-xs font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-indigo-500" />
              <span>{label}</span>
            </label>
          )}

          <div className="hidden sm:flex items-center gap-1 pl-1 border-l border-slate-200 dark:border-zinc-700 text-[10px]">
            <button
              type="button"
              onClick={() =>
                handleInsertPreset(
                  '| 항목명 | 설명 | 비고 |\n| --- | --- | --- |\n| 기능1 | 상세내용 기술 | 정상 |'
                )
              }
              className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 hover:border-indigo-400 text-slate-600 dark:text-zinc-400 font-medium flex items-center gap-1 cursor-pointer"
              title="마크다운 표(Table) 템플릿 삽입"
            >
              <Table className="w-3 h-3 text-indigo-500" />
              <span>표</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleInsertPreset(
                  '```mermaid\nflowchart LR\n  A[요청 접수] --> B[검증 및 처리]\n  B --> C[완료 승급]\n```'
                )
              }
              className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 hover:border-indigo-400 text-slate-600 dark:text-zinc-400 font-medium flex items-center gap-1 cursor-pointer"
              title="Mermaid 다이어그램 템플릿 삽입"
            >
              <Network className="w-3 h-3 text-emerald-500" />
              <span>Mermaid</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleInsertPreset('```typescript\n// 코드 예시\nconst status = "SUCCESS";\n```')
              }
              className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 hover:border-indigo-400 text-slate-600 dark:text-zinc-400 font-medium flex items-center gap-1 cursor-pointer"
              title="코드 블록 템플릿 삽입"
            >
              <Code className="w-3 h-3 text-purple-500" />
              <span>코드</span>
            </button>
            <button
              type="button"
              onClick={() => handleInsertPreset('- [ ] 첫 번째 실천 항목\n- [ ] 두 번째 실천 항목')}
              className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 hover:border-indigo-400 text-slate-600 dark:text-zinc-400 font-medium flex items-center gap-1 cursor-pointer"
              title="체크리스트 템플릿 삽입"
            >
              <Check className="w-3 h-3 text-amber-500" />
              <span>체크</span>
            </button>
          </div>
        </div>

        <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700">
          <button
            type="button"
            onClick={() => setMode('edit')}
            title="편집 모드"
            aria-label="편집 모드"
            className={`p-1.5 rounded transition-all cursor-pointer ${
              mode === 'edit'
                ? 'bg-white dark:bg-zinc-700 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
            }`}
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMode('preview')}
            title="미리보기 모드"
            aria-label="미리보기 모드"
            className={`p-1.5 rounded transition-all cursor-pointer ${
              mode === 'preview'
                ? 'bg-white dark:bg-zinc-700 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMode('split')}
            title="분할 보기 모드"
            aria-label="분할 보기 모드"
            className={`hidden sm:flex p-1.5 rounded transition-all cursor-pointer ${
              mode === 'split'
                ? 'bg-white dark:bg-zinc-700 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
            }`}
          >
            <Columns className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        className={`rounded-xl border border-slate-200 dark:border-zinc-700 overflow-hidden bg-white dark:bg-[#0E131F] ${heightClass}`}
      >
        {mode === 'edit' && (
          <textarea
            value={value}
            onChange={(e) => onChange?.(e.target.value)}
            placeholder={placeholder}
            rows={rows}
            className="w-full h-full p-3 text-xs font-mono bg-transparent text-slate-900 dark:text-zinc-100 focus:outline-none resize-y leading-relaxed"
          />
        )}

        {mode === 'preview' && (
          <div className="p-4 overflow-y-auto max-h-[380px] bg-slate-50/50 dark:bg-[#0E131F]">
            {value.trim() ? (
              <ElmMkdViewer content={value} />
            ) : (
              <p className="text-xs text-slate-400 dark:text-zinc-500 italic">
                미리보기할 내용이 없습니다.
              </p>
            )}
          </div>
        )}

        {mode === 'split' && (
          <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-zinc-700 h-full min-h-[220px]">
            <textarea
              value={value}
              onChange={(e) => onChange?.(e.target.value)}
              placeholder={placeholder}
              rows={rows}
              className="w-full p-3 text-xs font-mono bg-transparent text-slate-900 dark:text-zinc-100 focus:outline-none resize-none leading-relaxed"
            />
            <div className="p-3 overflow-y-auto max-h-[360px] bg-slate-50/50 dark:bg-[#0E131F]">
              {value.trim() ? (
                <ElmMkdViewer content={value} />
              ) : (
                <p className="text-xs text-slate-400 dark:text-zinc-500 italic">
                  미리보기할 내용이 없습니다.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
