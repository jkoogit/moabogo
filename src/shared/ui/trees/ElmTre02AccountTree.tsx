import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  GripVertical,
  PanelLeftOpen,
} from 'lucide-react';
import type { TreeNodeItem } from '../../../contracts/ui';
import { ElmToast01 } from '../overlays/ElmToast01';
import { ElmTre02AccountEditPanel } from './ElmTre02AccountEditPanel';
import { ElmTre02AccountToolbar } from './ElmTre02AccountToolbar';

export type { TreeNodeItem };

/** [ELM-TRE-02 Account] 거래계좌 계층형 폴더 관리 트리 Props */
export interface ElmTre02AccountProps {
  /** [노드 목록] 계좌 폴더 계층 데이터 */
  nodes: TreeNodeItem[];
  /** [선택 노드 ID] 현재 활성 폴더 식별자 */
  selectedNodeId: string;
  /** [노드 선택 콜백] 폴더 클릭 시 실행 */
  onSelectNode: (nodeId: string) => void;
  /** [노드 추가 콜백] 선택 노드 하위에 폴더 추가 */
  onAddNode?: (parentId: string, name: string) => void;
  /** [노드 수정 콜백] 선택 노드 이름 변경 */
  onUpdateNode?: (nodeId: string, newName: string) => void;
  /** [노드 삭제 콜백] 삭제 가능 여부 반환 */
  onDeleteNode?: (nodeId: string) => { success: boolean; reason?: string };
  /** [노드 이동 콜백] 드래그 앤 드롭 이동 처리 */
  onMoveNode?: (draggedId: string, targetId: string, position: 'inside' | 'before' | 'after') => void;
  /** [패널 접힘 여부] 사이드바 패널 접힘 상태 */
  isCollapsed?: boolean;
  /** [패널 접힘 토글] 접기/펼치기 전환 콜백 */
  onToggleCollapse?: () => void;
  /** [추가 클래스] 외부 aside 클래스 */
  className?: string;
  /** [인라인 스타일] 너비 등 커스텀 스타일 */
  style?: React.CSSProperties;
  /** [초기 펼침 노드 ID 목록] 도메인 기본값 대신 외부에서 주입 (미지정 시 최상위 노드 자동 펼침) */
  defaultExpandedIds?: string[];
  data?: never;
  selectedIds?: never;
  onSelect?: never;
  title?: never;
  totalCount?: never;
  heightPreset?: never;
  onHeightPresetChange?: never;
}

/**
 * [ELM-TRE-02 AccountTree] 거래계좌 계층형 폴더 관리 트리 컴포넌트
 * - 목적: 트리보기/경로보기 전환, 전체 펼침/접힘, 드래그 재배치 및 폴더 편집 패널을 제공한다.
 */
export const ElmTre02AccountTree: React.FC<ElmTre02AccountProps> = ({
  nodes,
  selectedNodeId,
  onSelectNode,
  onAddNode,
  onUpdateNode,
  onDeleteNode,
  onMoveNode,
  isCollapsed = false,
  onToggleCollapse,
  className = '',
  style,
  defaultExpandedIds,
}) => {
  const [viewMode, setViewMode] = useState<'TREE' | 'PATH'>('TREE');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    if (defaultExpandedIds && defaultExpandedIds.length > 0) {
      return new Set(defaultExpandedIds);
    }
    const topIds = nodes.flatMap((n) => [n.id, ...(n.children?.map((c) => c.id) ?? [])]);
    return new Set(topIds.length > 0 ? topIds : ['root']);
  });
  const [isEditMode, setIsEditMode] = useState(false);
  const [isEditPanelOpen, setIsEditPanelOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [inputText, setInputText] = useState('');

  const [toastNotice, setToastNotice] = useState<{
    msg: string;
    type: 'success' | 'warning' | 'error' | 'info';
  } | null>(null);

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverTargetId, setDragOverTargetId] = useState<string | null>(null);
  const [dropPosition, setDropPosition] = useState<'before' | 'after' | null>(null);
  const [dropIndent, setDropIndent] = useState<'same' | 'child' | null>(null);

  const toggleNodeExpand = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    const allIds = new Set<string>();
    const traverse = (items: TreeNodeItem[]) => {
      items.forEach((item) => {
        allIds.add(item.id);
        if (item.children) traverse(item.children);
      });
    };
    traverse(nodes);
    setExpandedIds(allIds);
  };

  const collapseAll = () => {
    setExpandedIds(new Set());
  };

  const findNode = (items: TreeNodeItem[], id: string): TreeNodeItem | null => {
    for (const item of items) {
      if (item.id === id) return item;
      if (item.children) {
        const found = findNode(item.children, id);
        if (found) return found;
      }
    }
    return null;
  };

  const selectedNode = findNode(nodes, selectedNodeId);

  const getPathList = (
    items: TreeNodeItem[],
    currentPath = ''
  ): { node: TreeNodeItem; fullPath: string }[] => {
    let result: { node: TreeNodeItem; fullPath: string }[] = [];
    items.forEach((item) => {
      const p = currentPath ? `${currentPath} / ${item.name}` : item.name;
      result.push({ node: item, fullPath: p });
      if (item.children && item.children.length > 0) {
        result = result.concat(getPathList(item.children, p));
      }
    });
    return result;
  };

  const handleSaveAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    if (onAddNode) {
      onAddNode(selectedNodeId, inputText.trim());
      setToastNotice({ msg: `✓ "${inputText.trim()}" 하위 노드가 추가되었습니다.`, type: 'success' });
    }
    setInputText('');
    setIsAdding(false);
  };

  const handleSaveRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    if (selectedNodeId === 'root') {
      setToastNotice({ msg: '루트(전체) 노드는 이름을 변경할 수 없습니다.', type: 'warning' });
      setIsRenaming(false);
      return;
    }
    if (onUpdateNode) {
      onUpdateNode(selectedNodeId, inputText.trim());
      setToastNotice({
        msg: `✓ 노드명이 "${inputText.trim()}"으로 변경되었습니다.`,
        type: 'success',
      });
    }
    setInputText('');
    setIsRenaming(false);
  };

  const handleDelete = () => {
    if (!selectedNode) return;
    if (selectedNode.id === 'root') {
      setToastNotice({ msg: '루트(전체) 노드는 삭제할 수 없습니다.', type: 'warning' });
      return;
    }
    if (onDeleteNode) {
      const res = onDeleteNode(selectedNode.id);
      if (!res.success) {
        setToastNotice({
          msg: res.reason || '하위 노드 또는 등록된 계좌가 존재하여 삭제할 수 없습니다.',
          type: 'warning',
        });
      } else {
        setToastNotice({ msg: `✓ "${selectedNode.name}" 노드가 삭제되었습니다.`, type: 'success' });
      }
    }
  };

  const handleDragStart = (e: React.DragEvent, id: string) => {
    e.stopPropagation();
    setDraggedId(id);
    e.dataTransfer.setData('text/plain', id);
  };

  const handleDragOver = (e: React.DragEvent, targetId: string, depth: number) => {
    e.preventDefault();
    e.stopPropagation();
    if (!draggedId || draggedId === targetId) return;

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const offsetY = e.clientY - rect.top;
    const offsetX = e.clientX - rect.left;
    const pos: 'before' | 'after' = offsetY < rect.height * 0.5 ? 'before' : 'after';

    // 수평 포인터가 현재 들여쓰기보다 오른쪽으로 이동하면 하위(자식) 삽입으로 판정한다.
    const baseIndent = depth * 14 + 10;
    const isChild = offsetX > baseIndent + 18;

    setDragOverTargetId(targetId);
    setDropPosition(pos);
    setDropIndent(isChild ? 'child' : 'same');
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (draggedId && draggedId !== targetId && dropPosition && onMoveNode) {
      const finalPosition: 'inside' | 'before' | 'after' =
        dropIndent === 'child' ? 'inside' : dropPosition;
      onMoveNode(draggedId, targetId, finalPosition);
      setToastNotice({
        msg: `✓ 분류 위치가 이동되었습니다 (${
          finalPosition === 'inside'
            ? '하위 자식으로 삽입'
            : finalPosition === 'before'
              ? '상단 형제로 배치'
              : '하단 형제로 배치'
        }).`,
        type: 'success',
      });
    }
    setDraggedId(null);
    setDragOverTargetId(null);
    setDropPosition(null);
    setDropIndent(null);
  };

  const renderTreeNodes = (items: TreeNodeItem[], depth = 0) => (
    <ul className="space-y-0.5">
      {items.map((node) => {
        const isSelected = selectedNodeId === node.id;
        const hasChildren = node.children && node.children.length > 0;
        const isExpanded = expandedIds.has(node.id);
        const isDraggingThis = draggedId === node.id;
        const isOverThis = dragOverTargetId === node.id;

        return (
          <li key={node.id} className="relative select-none">
            {isOverThis && dropPosition === 'before' && (
              <div
                className="absolute top-0 -translate-y-1/2 inset-x-0 z-20 flex items-center pointer-events-none transition-all duration-75"
                style={{
                  paddingLeft: `${dropIndent === 'child' ? (depth + 1) * 14 + 12 : depth * 14 + 8}px`,
                }}
              >
                <div className="w-2.5 h-2.5 rounded-full bg-indigo-600 dark:bg-indigo-400 shadow-sm shrink-0" />
                <div className="h-0.5 bg-indigo-600 dark:bg-indigo-400 flex-1 shadow-sm" />
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-600 text-white font-bold tracking-tight shadow-sm shrink-0 mr-2">
                  {dropIndent === 'child' ? '↳ 하위(자식) 이동' : '↑ 상단에 배치'}
                </span>
              </div>
            )}

            <div
              draggable={isEditMode && node.id !== 'root'}
              onDragStart={(e) => handleDragStart(e, node.id)}
              onDragOver={(e) => handleDragOver(e, node.id, depth)}
              onDrop={(e) => handleDrop(e, node.id)}
              onClick={() => onSelectNode(node.id)}
              style={{ paddingLeft: `${depth * 14 + 8}px` }}
              className={`min-h-[38px] pr-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-1.5 cursor-pointer transition-all border ${
                isSelected
                  ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 shadow-2xs font-bold'
                  : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800/60 border-transparent'
              } ${isDraggingThis ? 'opacity-30' : ''}`}
            >
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                {isEditMode && node.id !== 'root' ? (
                  <span
                    className="p-0.5 text-slate-400 hover:text-indigo-600 cursor-grab active:cursor-grabbing shrink-0"
                    title="드래그하여 노드 사이로 이동"
                  >
                    <GripVertical className="w-3.5 h-3.5" />
                  </span>
                ) : hasChildren ? (
                  <button
                    type="button"
                    onClick={(e) => toggleNodeExpand(node.id, e)}
                    className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 transition-transform shrink-0"
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                ) : (
                  <span className="w-4 shrink-0 text-slate-300 dark:text-zinc-600">•</span>
                )}

                <span className="text-sm shrink-0">
                  {node.icon ? (
                    node.icon
                  ) : isExpanded ? (
                    <FolderOpen className="w-4 h-4 text-amber-500 inline" />
                  ) : (
                    <Folder className="w-4 h-4 text-amber-500 inline" />
                  )}
                </span>

                <span className="truncate">{node.name}</span>
              </div>

              {typeof node.count === 'number' && (
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full shrink-0 ${
                    isSelected
                      ? 'bg-indigo-200/70 dark:bg-indigo-900 text-indigo-800 dark:text-indigo-200 font-bold'
                      : 'bg-slate-200/70 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {node.count}
                </span>
              )}
            </div>

            {isOverThis && dropPosition === 'after' && (
              <div
                className="absolute bottom-0 translate-y-1/2 inset-x-0 z-20 flex items-center pointer-events-none transition-all duration-75"
                style={{
                  paddingLeft: `${dropIndent === 'child' ? (depth + 1) * 14 + 12 : depth * 14 + 8}px`,
                }}
              >
                <div className="w-2.5 h-2.5 rounded-full bg-indigo-600 dark:bg-indigo-400 shadow-sm shrink-0" />
                <div className="h-0.5 bg-indigo-600 dark:bg-indigo-400 flex-1 shadow-sm" />
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-600 text-white font-bold tracking-tight shadow-sm shrink-0 mr-2">
                  {dropIndent === 'child' ? '↳ 하위(자식) 이동' : '↓ 하단에 배치'}
                </span>
              </div>
            )}

            {hasChildren && isExpanded && (
              <div className="mt-0.5">{renderTreeNodes(node.children!, depth + 1)}</div>
            )}
          </li>
        );
      })}
    </ul>
  );

  if (isCollapsed) {
    return (
      <aside
        className={`w-12 border-r border-slate-200 dark:border-zinc-800 flex flex-col items-center py-3 bg-slate-50 dark:bg-[#0B0F17] transition-all ${className}`}
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-indigo-600 dark:text-zinc-400 dark:hover:text-white rounded-xl hover:bg-slate-200 dark:hover:bg-zinc-800 transition-colors"
          title="트리 패널 펼치기"
        >
          <PanelLeftOpen className="w-5 h-5" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      style={style}
      className={`w-full ${
        style?.width ? '' : 'sm:w-72 md:w-80'
      } border-r border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#0f172a] flex flex-col shrink-0 ${className}`}
    >
      <ElmTre02AccountToolbar
        viewMode={viewMode}
        onToggleViewMode={() => setViewMode(viewMode === 'TREE' ? 'PATH' : 'TREE')}
        isAllExpanded={expandedIds.size > 1}
        onToggleExpandAll={expandedIds.size > 1 ? collapseAll : expandAll}
        isEditMode={isEditMode}
        onToggleEditMode={() => {
          setIsEditMode(!isEditMode);
          setIsEditPanelOpen(!isEditMode);
        }}
        onToggleCollapse={onToggleCollapse}
      />

      <div className="p-2 overflow-visible">
        {viewMode === 'TREE' ? (
          renderTreeNodes(nodes)
        ) : (
          <div className="space-y-1">
            {getPathList(nodes).map(({ node, fullPath }) => {
              const isSelected = selectedNodeId === node.id;
              return (
                <div
                  key={node.id}
                  onClick={() => onSelectNode(node.id)}
                  className={`p-2 rounded-xl text-xs flex items-center justify-between gap-1 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200 dark:border-indigo-800'
                      : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span className="truncate">{fullPath}</span>
                  {typeof node.count === 'number' && (
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-zinc-700">
                      {node.count}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ElmTre02AccountEditPanel
        isOpen={isEditPanelOpen}
        selectedNode={selectedNode}
        isAdding={isAdding}
        isRenaming={isRenaming}
        inputText={inputText}
        onInputChange={setInputText}
        onEnterEditMode={() => {
          setIsEditPanelOpen(true);
          setIsEditMode(true);
        }}
        onCloseEditPanel={() => {
          setIsEditPanelOpen(false);
          setIsEditMode(false);
          setIsAdding(false);
          setIsRenaming(false);
        }}
        onStartAdd={() => {
          setIsAdding(true);
          setIsRenaming(false);
          setInputText('');
        }}
        onStartRename={() => {
          if (!selectedNode || selectedNode.id === 'root') return;
          setIsRenaming(true);
          setIsAdding(false);
          setInputText(selectedNode.name);
        }}
        onDelete={handleDelete}
        onSaveAdd={handleSaveAdd}
        onSaveRename={handleSaveRename}
        onCancelInline={() => {
          setIsAdding(false);
          setIsRenaming(false);
        }}
      />

      <ElmToast01
        message={toastNotice?.msg || null}
        type={toastNotice?.type || 'warning'}
        onClose={() => setToastNotice(null)}
      />
    </aside>
  );
};
