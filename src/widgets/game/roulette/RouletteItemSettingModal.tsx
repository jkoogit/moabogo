/**
 * [역할] 룰렛 항목 개수·이름·가중치 세부 설정 모달 컴포넌트
 */

import React from 'react';
import { X, Plus, Trash2, SlidersHorizontal, RotateCcw, Copy, Camera, Download, Sparkles } from 'lucide-react';
import { RouletteSliceItem, ROULETTE_ICONS } from '../types';

/** [역할] 모달 Props */
export interface RouletteItemSettingModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: RouletteSliceItem[];
  setItems: React.Dispatch<React.SetStateAction<RouletteSliceItem[]>>;
  onUpdateItems?: (items: RouletteSliceItem[]) => void;
  useWeight: boolean;
  setUseWeight: React.Dispatch<React.SetStateAction<boolean>>;
  newItemName: string;
  setNewItemName: (name: string) => void;
  newItemIcon: string;
  setNewItemIcon: (icon: string) => void;
  onAddItem: () => void;
  resolvedTheme: string;
  isDark: boolean;
  isGuest?: boolean;
  onSelectIconTrigger: (itemId: string) => void;
}

/** [역할] 룰렛 항목 개수·이름·가중치 세부 설정 모달 컴포넌트 */
export const RouletteItemSettingModal: React.FC<RouletteItemSettingModalProps> = ({
  isOpen,
  onClose,
  items,
  setItems,
  onUpdateItems,
  newItemName,
  setNewItemName,
  newItemIcon,
  onAddItem,
  resolvedTheme,
  isDark,
  isGuest = false,
  onSelectIconTrigger,
}) => {
  if (!isOpen) return null;

  const handleUpdateItemWeight = (id: string, delta: number) => {
    if (isGuest) return;
    const target = items.find((it) => it.id === id);
    if (!target) return;
    const current = Math.max(0, target.weight ?? 10);

    if (delta < 0) {
      const nextW = Math.max(0, current + delta);
      if (current === 0 || nextW === 0) {
        const otherPositive = items.filter((it) => it.id !== id && (it.weight ?? 10) > 0);
        if (otherPositive.length > 0) {
          const minOtherW = Math.min(...otherPositive.map((it) => it.weight ?? 10));
          const updated = items.map((it) => {
            if (it.id === id) return { ...it, weight: 0 };
            const otherW = it.weight ?? 10;
            if (otherW <= 0) return it;
            const proportionalBonus = Math.max(1, Math.round(otherW / minOtherW));
            return { ...it, weight: Math.min(100, otherW + proportionalBonus) };
          });
          setItems(updated);
          onUpdateItems?.(updated);
          return;
        } else {
          const updated = items.map((it) => (it.id === id ? { ...it, weight: 0 } : { ...it, weight: 10 }));
          setItems(updated);
          onUpdateItems?.(updated);
          return;
        }
      } else {
        const updated = items.map((it) => (it.id === id ? { ...it, weight: nextW } : it));
        setItems(updated);
        onUpdateItems?.(updated);
        return;
      }
    } else {
      const nextW = Math.min(100, current + delta);
      const updated = items.map((it) => (it.id === id ? { ...it, weight: nextW } : it));
      setItems(updated);
      onUpdateItems?.(updated);
      return;
    }
  };

  const handleRemoveItem = (id: string) => {
    if (isGuest || items.length <= 2) return;
    const updated = items.filter((it) => it.id !== id);
    setItems(updated);
    onUpdateItems?.(updated);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="룰렛 항목 개수·이름·가중치 세부 설정 모달 컴포넌트"
        className={`w-full max-w-md max-h-[85vh] p-5 rounded-2xl border shadow-2xl flex flex-col gap-4 overflow-hidden ${
          resolvedTheme === 'dawn'
            ? 'bg-[#f0f7ff] border-[#bfdbfe] text-[#0d2746]'
            : isDark
            ? 'bg-[#18181b] border-[#27272a] text-slate-100'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-zinc-800 shrink-0">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-indigo-500" />
            <h3 className="text-sm font-bold">룰렛 항목 및 가중치 관리</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 게스트 모드 읽기 전용 안내 배너 */}
        {isGuest && (
          <div className="p-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center gap-2 shrink-0">
            <span className="text-sm">🔒</span>
            <span>참여자(게스트) 모드입니다. 항목 및 가중치는 방장만 변경할 수 있으며 실시간으로 동기화됩니다.</span>
          </div>
        )}

        {/* 새 항목 추가 폼 (방장 전용) */}
        {!isGuest && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectIconTrigger('new_item')}
              className="p-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-base shrink-0 bg-slate-50 dark:bg-zinc-800 hover:scale-105 transition-transform"
              title="새 항목 아이콘 변경"
            >
              {newItemIcon}
            </button>
            <input
              type="text"
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onAddItem();
              }}
              placeholder="추가할 항목명 입력..."
              className="flex-1 py-2 px-3 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-semibold outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={onAddItem}
              disabled={!newItemName.trim() || items.length >= 20}
              className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shrink-0 disabled:opacity-40 cursor-pointer"
              title="항목 추가"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 항목 목록 스크롤 뷰 */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 no-scrollbar">
          {items.map((it) => (
            <div
              key={it.id}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2 bg-white/60 dark:bg-zinc-900/40"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <button
                  type="button"
                  disabled={isGuest}
                  onClick={() => onSelectIconTrigger(it.id)}
                  className={`p-1 rounded bg-slate-100 dark:bg-zinc-800 text-sm shrink-0 ${
                    isGuest ? 'cursor-default opacity-80' : 'hover:scale-110 transition-transform cursor-pointer'
                  }`}
                >
                  {it.avatar}
                </button>
                <span className="text-xs font-bold truncate">{it.name}</span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!isGuest && (
                  <button
                    type="button"
                    onClick={() => handleUpdateItemWeight(it.id, -1)}
                    className="p-1 rounded bg-slate-100 dark:bg-zinc-800 text-slate-500 hover:bg-slate-200 cursor-pointer"
                  >
                    -
                  </button>
                )}
                <span className={`text-xs font-bold font-mono px-1 rounded ${
                  (it.weight ?? 10) <= 0 ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 font-bold' : ''
                }`}>
                  {(it.weight ?? 10) <= 0 ? '0x🎈' : `${it.weight ?? 10}x`}
                </span>
                {!isGuest && (
                  <button
                    type="button"
                    onClick={() => handleUpdateItemWeight(it.id, 1)}
                    className="p-1 rounded bg-slate-100 dark:bg-zinc-800 text-slate-500 hover:bg-slate-200 cursor-pointer"
                  >
                    +
                  </button>
                )}
                {!isGuest && items.length > 2 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveItem(it.id)}
                    className="p-1 text-slate-400 hover:text-rose-500 transition-colors ml-1 cursor-pointer"
                    title="항목 삭제"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs cursor-pointer shrink-0"
        >
          {isGuest ? '닫기' : '설정 완료'}
        </button>
      </div>
    </div>
  );
};

