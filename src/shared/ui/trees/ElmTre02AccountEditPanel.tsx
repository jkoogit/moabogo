import React from 'react';
import { Settings2, Plus, Edit2, Trash2, CornerDownRight, X } from 'lucide-react';
import type { TreeNodeItem } from '../../../contracts/ui';

/** [ELM-TRE-02 Account] 계좌 트리 하단 편집 패널 Props */
export interface ElmTre02AccountEditPanelProps {
  /** [패널 열림 여부] 편집 패널 노출 상태 */
  isOpen: boolean;
  /** [선택 노드] 현재 편집 대상 노드 */
  selectedNode: TreeNodeItem | null;
  /** [하위 추가 모드] 신규 노드 추가 폼 표시 여부 */
  isAdding: boolean;
  /** [이름 수정 모드] 노드명 변경 폼 표시 여부 */
  isRenaming: boolean;
  /** [입력 텍스트] 추가/수정 입력창 문자열 */
  inputText: string;
  /** [입력 텍스트 변경] */
  onInputChange: (val: string) => void;
  /** [편집 모드 진입] */
  onEnterEditMode: () => void;
  /** [편집 완료] */
  onCloseEditPanel: () => void;
  /** [하위 추가 시작] */
  onStartAdd: () => void;
  /** [이름 수정 시작] */
  onStartRename: () => void;
  /** [노드 삭제 실행] */
  onDelete: () => void;
  /** [추가 저장] */
  onSaveAdd: (e: React.FormEvent) => void;
  /** [수정 저장] */
  onSaveRename: (e: React.FormEvent) => void;
  /** [인라인 폼 취소] */
  onCancelInline: () => void;
}

/**
 * [ELM-TRE-02 AccountEditPanel] 계좌 폴더 트리 하단 편집 패널
 * - 목적: 선택된 폴더의 하위 노드 추가·이름 수정·삭제 컨트롤을 본체 트리 컴포넌트에서 분리해 500줄 이하 모듈성을 유지한다.
 */
export const ElmTre02AccountEditPanel: React.FC<ElmTre02AccountEditPanelProps> = ({
  isOpen,
  selectedNode,
  isAdding,
  isRenaming,
  inputText,
  onInputChange,
  onEnterEditMode,
  onCloseEditPanel,
  onStartAdd,
  onStartRename,
  onDelete,
  onSaveAdd,
  onSaveRename,
  onCancelInline,
}) => (
  <div className="border-t border-slate-200 dark:border-zinc-800 bg-slate-50/90 dark:bg-zinc-900/90">
    {!isOpen ? (
      <div className="p-2.5">
        <button
          type="button"
          onClick={onEnterEditMode}
          className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 hover:bg-white dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <Settings2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>트리 분류 편집 / 관리</span>
        </button>
      </div>
    ) : (
      <div className="p-3 space-y-2.5 animate-in slide-in-from-bottom-2">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 pb-2">
          <span className="text-xs font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1">
            <span>🛠️ 트리 분류 편집</span>
            <span className="text-[10px] text-slate-400 font-normal">(노드 사이 드래그)</span>
          </span>
          <button
            type="button"
            onClick={onCloseEditPanel}
            className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold hover:bg-indigo-700 transition-colors cursor-pointer"
          >
            완료
          </button>
        </div>

        <div className="flex items-center justify-between text-xs bg-white dark:bg-zinc-800 p-2 rounded-lg border border-slate-200 dark:border-zinc-700">
          <span className="text-slate-400 text-[11px]">선택 노드:</span>
          <span className="font-bold text-slate-800 dark:text-zinc-100 truncate max-w-[170px]">
            {selectedNode ? `${selectedNode.icon || '📁'} ${selectedNode.name}` : '선택 없음'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={onStartAdd}
            className="min-h-[34px] px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>하위 추가</span>
          </button>

          <button
            type="button"
            onClick={onStartRename}
            disabled={!selectedNode || selectedNode.id === 'root'}
            className="min-h-[34px] px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-[11px] font-bold flex items-center justify-center gap-1 transition-colors disabled:opacity-40 cursor-pointer"
          >
            <Edit2 className="w-3 h-3" />
            <span>이름 수정</span>
          </button>

          <button
            type="button"
            onClick={onDelete}
            disabled={!selectedNode || selectedNode.id === 'root'}
            className="min-h-[34px] px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900 text-rose-700 dark:text-rose-300 text-[11px] font-bold flex items-center justify-center gap-1 transition-colors disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>삭제</span>
          </button>
        </div>

        {(isAdding || isRenaming) && (
          <form onSubmit={isAdding ? onSaveAdd : onSaveRename} className="space-y-1.5 pt-1 animate-in fade-in">
            <div className="flex items-center gap-1 text-[10px] font-bold text-slate-500">
              <CornerDownRight className="w-3 h-3 text-indigo-500" />
              <span>{isAdding ? '새 하위 노드명 입력:' : '변경할 노드명 입력:'}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => onInputChange(e.target.value)}
                  placeholder={isAdding ? '예: 교육비, 단골카페' : '노드명 입력'}
                  autoFocus
                  className="w-full min-h-[34px] pl-2.5 pr-7 py-1 text-xs bg-white dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-zinc-100"
                />
                {inputText && (
                  <button
                    type="button"
                    onClick={() => onInputChange('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                    title="입력 내용 초기화"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="min-h-[34px] px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shrink-0 cursor-pointer"
              >
                저장
              </button>
              <button
                type="button"
                onClick={onCancelInline}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-xs font-bold hover:bg-slate-300 transition-colors cursor-pointer"
              >
                취소
              </button>
            </div>
          </form>
        )}
      </div>
    )}
  </div>
);
