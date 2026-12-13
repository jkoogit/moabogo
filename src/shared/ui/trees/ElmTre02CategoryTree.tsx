import React, { useState, useRef, useEffect } from 'react';
import { FolderTree, ChevronDown, ChevronRight, Check } from 'lucide-react';
import type { CategoryTreeNode } from '../../../contracts/ui';

export type { CategoryTreeNode };

/** [ELM-TRE-02 Category] 계층형 카테고리 필터 트리 Props */
export interface ElmTre02CategoryProps {
  /** [카테고리 목록] 트리 구조 데이터 */
  data: CategoryTreeNode[];
  /** [선택 ID 목록] 현재 활성화된 카테고리 ID 배열 */
  selectedIds: string[];
  /** [선택 콜백] 선택 목록 변경 시 호출 */
  onSelect: (selectedIds: string[], triggeredId?: string) => void;
  /** [제목] 카드 헤더 타이틀 */
  title?: string;
  /** [전체 건수] '전체 카테고리' 행에 표시할 총 건수 */
  totalCount?: number;
  /** [추가 클래스] 외부 카드 클래스 */
  className?: string;
  /** [인라인 스타일] 커스텀 스타일 */
  style?: React.CSSProperties;
  /** [접힘 여부] 외부 제어 접힘 상태 */
  isCollapsed?: boolean;
  /** [접힘 토글 콜백] 헤더 접기/펴기 클릭 핸들러 */
  onToggleCollapse?: () => void;
  /** [표시 높이 프리셋] 3건 / 5건 / 10건 / 전체 스크롤 높이 */
  heightPreset?: 3 | 5 | 10 | 'ALL';
  /** [높이 프리셋 콜백] 높이 변경 알림 */
  onHeightPresetChange?: (preset: 3 | 5 | 10 | 'ALL') => void;
  /** [초기 펼침 노드 ID 목록] 도메인 기본값 하드코딩 대신 외부에서 주입 */
  defaultExpandedIds?: string[];
  nodes?: never;
  selectedNodeId?: never;
  onSelectNode?: never;
  onAddNode?: never;
  onUpdateNode?: never;
  onDeleteNode?: never;
  onMoveNode?: never;
}

/**
 * [ELM-TRE-02 Category] 계층형 카테고리 필터 트리 컴포넌트
 * - 목적: 단일/다중 선택(Ctrl+클릭 및 모바일 480ms 롱프레스)과 표시 높이 프리셋(3/5/10/전체)을 제공한다.
 */
export const ElmTre02CategoryTree: React.FC<ElmTre02CategoryProps> = ({
  data,
  selectedIds,
  onSelect,
  title = '카테고리 분류',
  totalCount,
  isCollapsed: controlledCollapsed,
  onToggleCollapse,
  heightPreset: controlledHeightPreset,
  onHeightPresetChange,
  defaultExpandedIds,
  className = '',
}) => {
  const [internalCollapsed, setInternalCollapsed] = useState(true);
  const isCollapsed = controlledCollapsed !== undefined ? controlledCollapsed : internalCollapsed;

  const toggleCollapse = () => {
    if (onToggleCollapse) {
      onToggleCollapse();
    } else {
      setInternalCollapsed((prev) => !prev);
    }
  };

  const [internalHeightPreset, setInternalHeightPreset] = useState<3 | 5 | 10 | 'ALL'>(3);
  const currentHeightPreset =
    controlledHeightPreset !== undefined ? controlledHeightPreset : internalHeightPreset;

  const changeHeightPreset = (preset: 3 | 5 | 10 | 'ALL') => {
    if (onHeightPresetChange) {
      onHeightPresetChange(preset);
    } else {
      setInternalHeightPreset(preset);
    }
  };

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const initialIds = defaultExpandedIds ?? data.map((n) => n.id);
    return initialIds.reduce<Record<string, boolean>>((acc, id) => {
      acc[id] = true;
      return acc;
    }, {});
  });
  const [isMultiMode, setIsMultiMode] = useState(false);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLongPressTriggered = useRef(false);

  // 언마운트 시 보류 중인 롱프레스 타이머를 정리한다.
  useEffect(() => {
    return () => {
      if (longPressTimer.current) {
        clearTimeout(longPressTimer.current);
        longPressTimer.current = null;
      }
    };
  }, []);

  const toggleExpand = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleNodeClick = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    const isMultiKey = e.ctrlKey || e.metaKey || isMultiMode;

    if (nodeId === 'ALL') {
      onSelect([], 'ALL');
      return;
    }

    if (isMultiKey) {
      if (selectedIds.includes(nodeId)) {
        onSelect(
          selectedIds.filter((id) => id !== nodeId),
          nodeId
        );
      } else {
        onSelect([...selectedIds, nodeId], nodeId);
      }
    } else if (selectedIds.length === 1 && selectedIds[0] === nodeId) {
      onSelect([], nodeId);
    } else {
      onSelect([nodeId], nodeId);
    }
  };

  const handleTouchStart = (nodeId: string) => {
    isLongPressTriggered.current = false;
    longPressTimer.current = setTimeout(() => {
      isLongPressTriggered.current = true;
      setIsMultiMode(true);
      if (selectedIds.includes(nodeId)) {
        onSelect(
          selectedIds.filter((id) => id !== nodeId),
          nodeId
        );
      } else {
        onSelect([...selectedIds, nodeId], nodeId);
      }
      if (navigator.vibrate) {
        try {
          navigator.vibrate(50);
        } catch {
          // ignore vibration unsupported
        }
      }
    }, 480);
  };

  const handleTouchEnd = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const renderNode = (node: CategoryTreeNode, level = 0) => {
    const isSelected = selectedIds.includes(node.id);
    const hasChildren = node.children && node.children.length > 0;
    const isExpanded = expandedIds[node.id] ?? true;

    return (
      <div key={node.id} className="select-none">
        <div
          style={{ paddingLeft: `${Math.max(8, level * 16 + 8)}px` }}
          className={`group flex items-center justify-between pr-2 rounded-xl text-xs font-semibold transition-all min-h-[44px] ${
            isSelected
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800/70'
          }`}
        >
          {hasChildren ? (
            <button
              type="button"
              aria-expanded={isExpanded}
              aria-label={`${node.name} 하위 폴더 ${isExpanded ? '접기' : '펼치기'}`}
              onClick={(e) => toggleExpand(e, node.id)}
              className={`min-w-[28px] min-h-[36px] flex items-center justify-center rounded hover:bg-black/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                isSelected ? 'text-white' : 'text-slate-400'
              }`}
            >
              <ChevronRight
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  isExpanded ? 'rotate-90' : ''
                }`}
              />
            </button>
          ) : (
            <span className="w-3.5 shrink-0" />
          )}

          <button
            type="button"
            aria-pressed={isSelected}
            onClick={(e) => handleNodeClick(e, node.id)}
            onTouchStart={() => handleTouchStart(node.id)}
            onTouchEnd={handleTouchEnd}
            className="flex-1 min-w-0 min-h-[44px] py-2 pl-1 flex items-center justify-between gap-1.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 rounded-lg"
          >
            <div className="flex items-center gap-2 truncate">
              <span className="text-sm shrink-0">{node.icon || '📌'}</span>
              <span className="truncate">{node.name}</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 ml-1">
              {node.count !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/70 dark:bg-zinc-700 text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  {node.count}
                </span>
              )}
              {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
            </div>
          </button>
        </div>

        {hasChildren && isExpanded && (
          <div className="space-y-0.5 mt-0.5">
            {node.children!.map((child) => renderNode(child, level + 1))}
          </div>
        )}
      </div>
    );
  };

  const isAllSelected = selectedIds.length === 0;

  return (
    <div
      className={`p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-xs space-y-2.5 transition-all ${className}`}
    >
      <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-zinc-800">
        <div className="flex items-center gap-1.5">
          <FolderTree className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <h3 className="text-xs font-bold text-slate-900 dark:text-zinc-100">{title}</h3>
          {selectedIds.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
              {selectedIds.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleCollapse}
            className="flex items-center gap-0.5 px-2 py-0.5 rounded-lg text-[10px] font-bold text-slate-600 dark:text-zinc-300 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
            title={isCollapsed ? '카테고리 목록 펼치기' : '카테고리 목록 접기'}
          >
            <span>{isCollapsed ? '펴기' : '접기'}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                isCollapsed ? '-rotate-90 text-indigo-500' : ''
              }`}
            />
          </button>

          {!isCollapsed && (
            <>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSelect([])}
                  className="px-2 py-0.5 rounded-lg text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer"
                >
                  선택 해제
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsMultiMode(!isMultiMode)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                  isMultiMode
                    ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                    : 'text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300'
                }`}
                title="Ctrl/Cmd+클릭 또는 모바일 롱프레스로 다중 선택 지원"
              >
                {isMultiMode ? '다중 ON' : '다중'}
              </button>
            </>
          )}
        </div>
      </div>

      {!isCollapsed && (
        <div className="space-y-2.5 animate-in fade-in duration-150">
          <div className="flex items-center justify-between px-2 py-1 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-100 dark:border-zinc-800/80 text-[10px]">
            <span className="font-semibold text-slate-500 dark:text-zinc-400">표시 높이</span>
            <div className="flex items-center gap-1">
              {([3, 5, 10, 'ALL'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => changeHeightPreset(preset)}
                  className={`px-2 py-0.5 rounded-lg font-bold transition-all cursor-pointer ${
                    currentHeightPreset === preset
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-200 dark:hover:bg-zinc-700'
                  }`}
                >
                  {preset === 'ALL' ? '전체' : `${preset}건`}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            aria-pressed={isAllSelected}
            onClick={(e) => handleNodeClick(e, 'ALL')}
            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer text-xs font-semibold transition-all min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
              isAllSelected
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800/70'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="text-sm">🌟</span>
              <span>전체 카테고리</span>
            </div>
            {totalCount !== undefined && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  isAllSelected
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200/70 dark:bg-zinc-700 text-slate-600 dark:text-zinc-300'
                }`}
              >
                {totalCount}
              </span>
            )}
          </button>

          <div
            className={`space-y-0.5 custom-scrollbar ${
              currentHeightPreset === 3
                ? 'max-h-[145px] overflow-y-auto pr-1'
                : currentHeightPreset === 5
                  ? 'max-h-[235px] overflow-y-auto pr-1'
                  : currentHeightPreset === 10
                    ? 'max-h-[460px] overflow-y-auto pr-1'
                    : 'max-h-none overflow-visible'
            }`}
          >
            {data.map((node) => renderNode(node, 0))}
          </div>
        </div>
      )}
    </div>
  );
};
