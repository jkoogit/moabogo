import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  Edit2,
  Menu,
  AlertCircle,
  Flag,
  CornerDownRight,
} from 'lucide-react';
import type { TreeNode } from '../../../contracts/ui';
import { ElmCnt01 } from '../badges/ElmCnt01';

export type { TreeNode };

/** [ELM-TRE-01] 목록 데이터 트리 (뷰/인라인 편집/드래그 재배치) Props */
export interface ElmTre01Props {
  /** [트리 데이터] 계층형 노드 배열 */
  data: TreeNode[];
  /** [편집 모드] 드래그 이동 및 이름 수정·추가·삭제 활성화 여부 */
  isEditMode: boolean;
  /** [이름 저장 콜백] 노드 인라인 수정 완료 시 실행 */
  onSaveNode?: (id: string, newName: string) => void;
  /** [삭제 콜백] 노드 삭제 버튼 클릭 시 실행 */
  onDeleteNode?: (id: string) => void;
  /** [자식 추가 콜백] 하위 항목 추가 클릭 시 실행 */
  onAddChildNode?: (parentId: string) => void;
  /** [이동 콜백] 드래그 앤 드롭 이동 완료 시 실행 */
  onMoveNode?: (draggedId: string, targetId: string, position: 'before' | 'after' | 'inside') => void;
  /** [데이터 변경 콜백] 내부 트리 재배치 결과 전체 전달 */
  onDataChange?: (newData: TreeNode[]) => void;
}

/**
 * [ELM-TRE-01] 목록 데이터 트리 컴포넌트
 * - 목적: 가계부/카테고리 계층 목록을 펼침/접힘으로 조회하고, 편집 모드에서 순환 참조를 방어하며 드래그 재배치를 지원한다.
 */
export const ElmTre01: React.FC<ElmTre01Props> = ({
  data,
  isEditMode,
  onSaveNode,
  onDeleteNode,
  onAddChildNode,
  onMoveNode,
  onDataChange,
}) => {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({ '1': true, '2': true });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');

  const [draggedNodeId, setDraggedNodeId] = useState<string | null>(null);
  const [dragOverInfo, setDragOverInfo] = useState<{
    targetId: string;
    position: 'before' | 'after' | 'inside';
    isInvalid?: boolean;
  } | null>(null);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const startEdit = (node: TreeNode) => {
    setEditingId(node.id);
    setEditVal(node.name);
  };

  const handleSave = (id: string) => {
    if (onSaveNode) onSaveNode(id, editVal);
    setEditingId(null);
  };

  const checkContains = (nodes: TreeNode[], targetId: string): boolean => {
    for (const n of nodes) {
      if (n.id === targetId) return true;
      if (n.children && checkContains(n.children, targetId)) return true;
    }
    return false;
  };

  // 자기 자신 또는 후손 노드로 드롭해 무한 순환 트리가 생성되는 것을 차단한다.
  const isNodeDescendant = (nodes: TreeNode[], parentId: string, searchId: string): boolean => {
    for (const n of nodes) {
      if (n.id === parentId) {
        return checkContains(n.children || [], searchId);
      }
      if (n.children && isNodeDescendant(n.children, parentId, searchId)) {
        return true;
      }
    }
    return false;
  };

  const moveTreeNode = (
    tree: TreeNode[],
    draggedId: string,
    targetId: string,
    position: 'before' | 'after' | 'inside'
  ): TreeNode[] => {
    let extractedNode: TreeNode | null = null;

    const remove = (nodes: TreeNode[]): TreeNode[] => {
      const res: TreeNode[] = [];
      for (const n of nodes) {
        if (n.id === draggedId) {
          extractedNode = JSON.parse(JSON.stringify(n));
        } else {
          const item = { ...n };
          if (item.children) {
            item.children = remove(item.children);
          }
          res.push(item);
        }
      }
      return res;
    };

    const cleanedTree = remove(tree);
    if (!extractedNode) return tree;

    const insert = (nodes: TreeNode[]): TreeNode[] => {
      const res: TreeNode[] = [];
      for (const n of nodes) {
        if (n.id === targetId) {
          if (position === 'before') {
            res.push(extractedNode!);
            res.push(n);
          } else if (position === 'after') {
            res.push(n);
            res.push(extractedNode!);
          } else if (position === 'inside') {
            const item = { ...n };
            item.children = [...(item.children || []), extractedNode!];
            res.push(item);
          }
        } else {
          const item = { ...n };
          if (item.children) {
            item.children = insert(item.children);
          }
          res.push(item);
        }
      }
      return res;
    };

    return insert(cleanedTree);
  };

  const renderTree = (nodes: TreeNode[], depth = 0) =>
    nodes.map((node) => {
      const isExpanded = expandedIds[node.id] ?? false;
      const hasChildren = node.children && node.children.length > 0;
      const isEditing = editingId === node.id;
      const isBeingDragged = draggedNodeId === node.id;
      const isDragOver = dragOverInfo?.targetId === node.id;
      const dropPos = isDragOver ? dragOverInfo.position : null;
      const isInvalidDrop = isDragOver && dragOverInfo.isInvalid;

      return (
        <div key={node.id} className="w-full relative select-none">
          {isDragOver && dropPos === 'before' && !isInvalidDrop && (
            <div className="absolute -top-2.5 left-0 right-0 z-30 flex items-center gap-1.5 pointer-events-none px-2 animate-in fade-in">
              <div className="h-0.5 bg-indigo-600 dark:bg-indigo-400 flex-1 rounded-full shadow-xs" />
              <span className="shrink-0 flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold shadow-md animate-bounce">
                <Flag className="w-2.5 h-2.5 fill-current" />
                <span>▲ [위치 플래그] '{node.name}' 앞에 삽입</span>
              </span>
              <div className="h-0.5 bg-indigo-600 dark:bg-indigo-400 w-6 rounded-full" />
            </div>
          )}

          {isDragOver && isInvalidDrop && (
            <div className="absolute -top-2.5 left-0 right-0 z-30 flex items-center gap-1.5 pointer-events-none px-2 animate-in fade-in">
              <div className="h-0.5 bg-rose-500 flex-1 rounded-full shadow-xs" />
              <span className="shrink-0 flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shadow-md">
                <AlertCircle className="w-2.5 h-2.5" />
                <span>🚫 이동 불가 (자기 자신 또는 하위 경로)</span>
              </span>
              <div className="h-0.5 bg-rose-500 w-6 rounded-full" />
            </div>
          )}

          <div
            onDragOver={(e) => {
              if (!isEditMode || !draggedNodeId) return;
              e.preventDefault();
              e.stopPropagation();

              if (draggedNodeId === node.id) {
                setDragOverInfo(null);
                return;
              }

              const isInvalid = isNodeDescendant(data, draggedNodeId, node.id);
              const rect = e.currentTarget.getBoundingClientRect();
              const offsetY = e.clientY - rect.top;
              const ratio = offsetY / rect.height;

              let pos: 'before' | 'after' | 'inside' = 'inside';
              if (ratio < 0.28) {
                pos = 'before';
              } else if (ratio > 0.72) {
                pos = 'after';
              }

              setDragOverInfo({
                targetId: node.id,
                position: pos,
                isInvalid,
              });
            }}
            onDragLeave={(e) => {
              if (dragOverInfo?.targetId === node.id) {
                const rect = e.currentTarget.getBoundingClientRect();
                if (
                  e.clientY < rect.top ||
                  e.clientY > rect.bottom ||
                  e.clientX < rect.left ||
                  e.clientX > rect.right
                ) {
                  setDragOverInfo(null);
                }
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!draggedNodeId || !dragOverInfo) return;
              const { targetId, position, isInvalid } = dragOverInfo;
              setDraggedNodeId(null);
              setDragOverInfo(null);

              if (isInvalid || draggedNodeId === targetId) return;

              const newTree = moveTreeNode(data, draggedNodeId, targetId, position);
              if (position === 'inside') {
                setExpandedIds((prev) => ({ ...prev, [targetId]: true }));
              }
              if (onMoveNode) onMoveNode(draggedNodeId, targetId, position);
              if (onDataChange) onDataChange(newTree);
            }}
            className={`flex items-center justify-between p-2 rounded-lg border transition-all text-xs relative ${
              depth > 0 ? 'ml-4' : ''
            } ${
              isBeingDragged
                ? 'opacity-40 bg-slate-100 dark:bg-zinc-800 border-dashed border-indigo-400'
                : isDragOver && dropPos === 'inside' && !isInvalidDrop
                  ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 shadow-sm'
                  : isDragOver && isInvalidDrop
                    ? 'border-rose-400 bg-rose-50/60 dark:bg-rose-950/30'
                    : 'border-transparent hover:border-slate-200 dark:hover:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800/60'
            }`}
          >
            {isDragOver && dropPos === 'inside' && !isInvalidDrop && (
              <div className="absolute right-2 top-1/2 -translate-y-1/2 z-20 pointer-events-none flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shadow-md animate-pulse">
                <CornerDownRight className="w-2.5 h-2.5" />
                <span>🚩 [위치 플래그] '{node.name}'의 하위(자식) 노드로 이동</span>
              </div>
            )}

            <div className="flex items-center gap-2 min-w-0 flex-1">
              {isEditMode && (
                <span
                  draggable
                  onDragStart={(e) => {
                    e.stopPropagation();
                    setDraggedNodeId(node.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', node.id);
                  }}
                  onDragEnd={() => {
                    setDraggedNodeId(null);
                    setDragOverInfo(null);
                  }}
                  className="cursor-grab active:cursor-grabbing p-1 -m-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors shrink-0"
                  title="드래그하여 항목의 위치 및 상위/하위 경로를 수정하세요"
                >
                  <Menu className="w-3.5 h-3.5" />
                </span>
              )}

              {hasChildren ? (
                <button
                  type="button"
                  onClick={() => toggleExpand(node.id)}
                  className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                </button>
              ) : (
                <div className="w-4.5" />
              )}

              {isEditing ? (
                <div className="flex items-center gap-1.5 flex-1 max-w-xs">
                  <input
                    type="text"
                    value={editVal}
                    onChange={(e) => setEditVal(e.target.value)}
                    className="h-7 px-2 text-xs bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 border border-indigo-400 rounded focus:outline-none flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => handleSave(node.id)}
                    className="px-2 py-1 bg-indigo-600 text-white rounded text-[10px] font-semibold cursor-pointer"
                  >
                    저장
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="px-1.5 py-1 text-slate-500 rounded text-[10px] cursor-pointer"
                  >
                    취소
                  </button>
                </div>
              ) : (
                <span className="font-medium text-slate-800 dark:text-zinc-200 truncate leading-none">
                  {node.name}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {node.count !== undefined && <ElmCnt01 count={`${node.count}건`} />}
              {node.amount !== undefined && (
                <span className="font-mono text-xs font-bold text-slate-900 dark:text-zinc-100 whitespace-nowrap">
                  ₩{node.amount.toLocaleString()}
                </span>
              )}

              {isEditMode && !isEditing && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(node)}
                    className="p-1 rounded text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                    title="이름 수정"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                  {onAddChildNode && (
                    <button
                      type="button"
                      onClick={() => onAddChildNode(node.id)}
                      className="p-1 rounded text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                      title="하위 항목 추가"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  )}
                  {onDeleteNode && (
                    <button
                      type="button"
                      onClick={() => onDeleteNode(node.id)}
                      className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="삭제"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {isDragOver && dropPos === 'after' && !isInvalidDrop && (
            <div className="absolute -bottom-2.5 left-0 right-0 z-30 flex items-center gap-1.5 pointer-events-none px-2 animate-in fade-in">
              <div className="h-0.5 bg-indigo-600 dark:bg-indigo-400 flex-1 rounded-full shadow-xs" />
              <span className="shrink-0 flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold shadow-md animate-bounce">
                <Flag className="w-2.5 h-2.5 fill-current" />
                <span>▼ [위치 플래그] '{node.name}' 뒤에 삽입</span>
              </span>
              <div className="h-0.5 bg-indigo-600 dark:bg-indigo-400 w-6 rounded-full" />
            </div>
          )}

          {hasChildren && isExpanded && (
            <div className="border-l border-slate-200 dark:border-zinc-800 ml-3 pl-1">
              {renderTree(node.children!, depth + 1)}
            </div>
          )}
        </div>
      );
    });

  return (
    <div className="w-full bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-800 rounded-xl p-3 space-y-1">
      {renderTree(data)}
    </div>
  );
};
