import React from 'react';
import {
  FolderTree,
  Route,
  ChevronsUpDown,
  Settings2,
  PanelLeftClose,
} from 'lucide-react';

/** [ELM-TRE-02 AccountToolbar] 거래계좌 폴더 트리 상단 툴바 Props */
export interface ElmTre02AccountToolbarProps {
  /** [보기 모드] 트리보기('TREE') vs 경로보기('PATH') */
  viewMode: 'TREE' | 'PATH';
  /** [보기 모드 전환] */
  onToggleViewMode: () => void;
  /** [전체 펼침 여부] 2개 이상 펼침 상태인지 여부 */
  isAllExpanded: boolean;
  /** [전체 펼침/접힘 토글] */
  onToggleExpandAll: () => void;
  /** [편집 모드] 드래그/편집 활성화 여부 */
  isEditMode: boolean;
  /** [편집 모드 토글] */
  onToggleEditMode: () => void;
  /** [패널 접기 콜백] */
  onToggleCollapse?: () => void;
}

/**
 * [ELM-TRE-02 AccountToolbar] 거래계좌 폴더 트리 상단 툴바 컴포넌트
 * - 목적: 트리/경로 전환, 전체 펼침/접힘, 편집 모드, 패널 접기 버튼을 분리해 트리 본체 모듈 크기를 500줄 이하로 유지한다.
 */
export const ElmTre02AccountToolbar: React.FC<ElmTre02AccountToolbarProps> = ({
  viewMode,
  onToggleViewMode,
  isAllExpanded,
  onToggleExpandAll,
  isEditMode,
  onToggleEditMode,
  onToggleCollapse,
}) => (
  <div className="p-3 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-zinc-900/60">
    <div className="flex items-center gap-1">
      <span className="text-xs font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
        <FolderTree className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
        <span>분류 체계</span>
      </span>
    </div>

    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onToggleViewMode}
        className={`p-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
          viewMode === 'PATH'
            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
            : 'text-slate-500 hover:bg-slate-200 dark:text-zinc-400 dark:hover:bg-zinc-800'
        }`}
        title={viewMode === 'TREE' ? '경로보기(Path View)로 전환' : '트리보기(Tree View)로 전환'}
      >
        {viewMode === 'TREE' ? (
          <Route className="w-3.5 h-3.5" />
        ) : (
          <FolderTree className="w-3.5 h-3.5" />
        )}
      </button>

      {viewMode === 'TREE' && (
        <button
          type="button"
          onClick={onToggleExpandAll}
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:text-zinc-400 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          title={isAllExpanded ? '전체 접기' : '전체 펼치기'}
        >
          <ChevronsUpDown className="w-3.5 h-3.5" />
        </button>
      )}

      <button
        type="button"
        onClick={onToggleEditMode}
        className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
          isEditMode
            ? 'bg-indigo-600 text-white shadow-2xs'
            : 'text-slate-500 hover:bg-slate-200 dark:text-zinc-400 dark:hover:bg-zinc-800'
        }`}
        title="트리 편집/드래그 모드 토글"
      >
        <Settings2 className="w-3.5 h-3.5" />
      </button>

      {onToggleCollapse && (
        <button
          type="button"
          onClick={onToggleCollapse}
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:text-zinc-400 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          title="트리 패널 접어서 우측 컨텐츠 집중 조회"
        >
          <PanelLeftClose className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  </div>
);
