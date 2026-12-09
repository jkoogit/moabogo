/**
 * [역할] 매장 브랜드 및 참가자별 주문 메뉴 선택 모달 컴포넌트
 */

import React, { useState, useEffect, useRef } from 'react';
import { X, Check, Sparkles, Store, ChevronRight, Copy, Camera, Download, Trophy } from 'lucide-react';
import { TARGET_ICONS, GoalPresetItem, Participant } from '../types';
import { ArrivalPopupData, LadderGoal, LadderResultMap } from './types';
import type { StoreMenuItem, StorePreset } from '../../../contracts';
import { useRepositories } from '../../../app/RepositoryContext';
import { fetchPublicSystemCatalog } from '../../../services/repositories/governanceRepository';
import { getStoreMenuEmoji } from './ladderEngine';

/** [역할] 모달 Props */
export interface StoreMenuSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedStore: StorePreset | null;
  onSelectStore: (store: StorePreset | null) => void;
  members: Participant[];
  currentMemberId: string;
  onSelectMenuForMember: (memberId: string, item: StoreMenuItem) => void;
  mode?: 'STORE_ONLY' | 'MEMBER_MENU';
  resolvedTheme: string;
  isDark: boolean;
}


/** [역할] 매장 브랜드 및 참가자별 주문 메뉴 선택 모달 컴포넌트 */
export const StoreMenuSelectModal: React.FC<StoreMenuSelectModalProps> = ({
  isOpen,
  onClose,
  selectedStore,
  onSelectStore,
  onSelectMenuForMember,
  currentMemberId,
  mode = 'STORE_ONLY',
  members,
  resolvedTheme,
  isDark,
}) => {
  const { dataSourceMode, repositories: { gamePreset } } = useRepositories();
  const isStoreOnly = mode === 'STORE_ONLY';
  const targetMember = members.find((m) => m.id === currentMemberId);
  const [systemStores, setSystemStores] = useState<StorePreset[]>(() =>
    dataSourceMode === 'LOCAL_ONLY' ? gamePreset.getSystemStorePool() : []
  );
  const [activeTab, setActiveTab] = useState<'store' | 'menu'>(
    isStoreOnly ? 'store' : selectedStore ? 'menu' : 'store'
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('전체');

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetchPublicSystemCatalog({ mode: dataSourceMode })
      .then((catalog) => {
        if (!cancelled) {
          setSystemStores(catalog.stores);
        }
      })
      .catch(() => {
        if (!cancelled && dataSourceMode === 'LOCAL_ONLY') {
          setSystemStores(gamePreset.getSystemStorePool());
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, dataSourceMode, gamePreset]);

  const availableCategories = React.useMemo(() => {
    if (!selectedStore) return [];
    const set = new Set<string>(selectedStore.menuCategories || []);
    (selectedStore.menus || []).forEach((m) => {
      if (m.categoryName) set.add(m.categoryName);
    });
    return Array.from(set);
  }, [selectedStore]);

  const prevIsOpenRef = React.useRef(false);
  React.useEffect(() => {
    // 팝업이 최초 열릴 때만 초기 탭 결정 (isOpen false -> true 전환 시 1회만 실행)
    if (isOpen && !prevIsOpenRef.current) {
      setActiveTab(isStoreOnly ? 'store' : selectedStore ? 'menu' : 'store');
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, isStoreOnly, selectedStore]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="매장 브랜드 및 참가자별 주문 메뉴 선택 모달 컴포넌트"
        className={`w-full max-w-lg max-h-[85vh] p-5 rounded-2xl border shadow-2xl flex flex-col gap-4 overflow-hidden ${resolvedTheme === 'dawn'
            ? 'bg-[#f0f7ff] border-[#bfdbfe] text-[#0d2746]'
            : isDark
              ? 'bg-[#18181b] border-[#27272a] text-slate-100'
              : 'bg-white border-slate-200 text-slate-800'
          }`}
      >
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-zinc-800 shrink-0">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-bold">
              {isStoreOnly
                ? '매장 선택 및 연동'
                : targetMember
                  ? `${targetMember.name} 메뉴 선택`
                  : '매장 메뉴 연동'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 탭 버튼: 매장 변경 / 메뉴 목록 둘러보기 */}
        <div className="flex items-center gap-2 p-1 rounded-xl bg-slate-100 dark:bg-zinc-800/80 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('store')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${activeTab === 'store'
                ? 'bg-white dark:bg-zinc-700 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                : 'text-slate-500'
              }`}
          >
            매장 변경
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('menu')}
            disabled={!selectedStore}
            className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all disabled:opacity-40 cursor-pointer ${activeTab === 'menu'
                ? 'bg-white dark:bg-zinc-700 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                : 'text-slate-500'
              }`}
          >
            {isStoreOnly ? '메뉴보기' : '내 메뉴 고르기'}
          </button>
        </div>

        {activeTab === 'store' ? (
          <div className="flex-1 overflow-y-auto space-y-2 pr-1 no-scrollbar">
            <button
              type="button"
              onClick={() => {
                onSelectStore(null);
                onClose();
              }}
              className={`w-full p-3 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${!selectedStore
                  ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                  : 'border-slate-200 dark:border-zinc-800 hover:border-slate-300'
                }`}
            >
              <div>
                <p className="text-xs font-bold">매장 연동 해제 (일반 사다리타기)</p>
                <p className="text-[11px] text-slate-400">메뉴 주문서 없이 목표만으로 진행합니다.</p>
              </div>
              {!selectedStore && <Check className="w-4 h-4 text-indigo-600" />}
            </button>

            {systemStores.map((store: StorePreset) => {
              const isSelected = selectedStore?.id === store.id;
              return (
                <button
                  key={store.id}
                  type="button"
                  onClick={() => {
                    onSelectStore(store);
                    setActiveTab('menu');
                  }}
                  className={`w-full p-3 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${isSelected
                      ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                      : 'border-slate-200 dark:border-zinc-800 hover:border-indigo-300'
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{store.category === 'CAFE' ? '☕' : '🍽️'}</span>
                    <div>
                      <p className="text-xs font-bold flex items-center gap-1.5">
                        <span>{store.name}</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500">
                          {store.category}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-400">{store.menus.length}개 대표 메뉴</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto space-y-3 pr-1 no-scrollbar flex flex-col min-h-0">
            {/* 카테고리 필터 칩 바 (RTD, 커피, 티 등 원터치 필터) */}
            {selectedStore && availableCategories.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('전체')}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${selectedCategory === '전체'
                      ? 'bg-indigo-600 text-white shadow-2xs font-bold'
                      : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-200'
                    }`}
                >
                  전체 ({selectedStore.menus.length})
                </button>
                {availableCategories.map((cat) => {
                  const count = selectedStore.menus.filter((m) => m.categoryName === cat).length;
                  const isRTD = cat.includes('RTD');
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${selectedCategory === cat
                          ? isRTD
                            ? 'bg-sky-600 text-white shadow-2xs font-bold'
                            : 'bg-indigo-600 text-white shadow-2xs font-bold'
                          : isRTD
                            ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100'
                            : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-200'
                        }`}
                    >
                      {cat} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-2 flex-1">
              {selectedStore?.menus
                .filter((item) => selectedCategory === '전체' || item.categoryName === selectedCategory)
                .map((item: StoreMenuItem) => {
                  const fallbackIcon = getStoreMenuEmoji(item);
                  const isRTD = item.categoryName?.includes('RTD');

                  if (isStoreOnly) {
                    return (
                      <div
                        key={item.id}
                        className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 text-left flex items-center justify-between gap-3 bg-white dark:bg-zinc-800/40"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-100 dark:bg-zinc-800 flex items-center justify-center shrink-0 border border-slate-200/80 dark:border-zinc-700">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  (e.currentTarget as HTMLElement).style.display = 'none';
                                  const parent = e.currentTarget.parentElement;
                                  if (parent && !parent.querySelector('.fallback-icon')) {
                                    const span = document.createElement('span');
                                    span.className = 'text-xl select-none fallback-icon';
                                    span.innerText = fallbackIcon;
                                    parent.appendChild(span);
                                  }
                                }}
                              />
                            ) : (
                              <span className="text-xl select-none">{fallbackIcon}</span>
                            )}
                          </div>
                          <div className="min-w-0 truncate">
                            <p className="text-xs font-bold truncate">{item.name}</p>
                            {item.description && (
                              <p className="text-[10px] text-slate-400 dark:text-zinc-500 truncate mt-0.5">{item.description}</p>
                            )}
                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                              <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold ${isRTD
                                  ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 border border-sky-200 dark:border-sky-800'
                                  : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                                }`}>
                                {item.categoryName}
                              </span>
                              <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-semibold">
                                ₩{item.price.toLocaleString()}원
                              </span>
                              {item.badge && (
                                <span className="text-[9px] px-1.5 py-0.2 rounded-full font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                                  {item.badge}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-400 font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 shrink-0 select-none">
                          메뉴 참고
                        </span>
                      </div>
                    );
                  }

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectMenuForMember(currentMemberId, item);
                        onClose();
                      }}
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 hover:border-indigo-500 text-left transition-all flex items-center justify-between gap-3 cursor-pointer group hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-100 dark:bg-zinc-800 flex items-center justify-center shrink-0 border border-slate-200/80 dark:border-zinc-700">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                              onError={(e) => {
                                (e.currentTarget as HTMLElement).style.display = 'none';
                                const parent = e.currentTarget.parentElement;
                                if (parent && !parent.querySelector('.fallback-icon')) {
                                  const span = document.createElement('span');
                                  span.className = 'text-xl select-none fallback-icon';
                                  span.innerText = fallbackIcon;
                                  parent.appendChild(span);
                                }
                              }}
                            />
                          ) : (
                            <span className="text-xl select-none">{fallbackIcon}</span>
                          )}
                        </div>
                        <div className="min-w-0 truncate">
                          <p className="text-xs font-bold truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                            {item.name}
                          </p>
                          {item.description && (
                            <p className="text-[10px] text-slate-400 dark:text-zinc-500 truncate mt-0.5">{item.description}</p>
                          )}
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold ${isRTD
                                ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 border border-sky-200 dark:border-sky-800'
                                : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                              }`}>
                              {item.categoryName}
                            </span>
                            <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-semibold">
                              ₩{item.price.toLocaleString()}원
                            </span>
                            {item.badge && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded-full font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                                {item.badge}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-all shrink-0">
                        선택
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {/* 하단 고정 푸터: 스크롤 영역 외부로 격리하여 상시 접근성 보장 */}
        <div className="shrink-0 pt-3 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 truncate">
            {selectedStore ? (
              <div className="flex items-center gap-1.5 truncate">
                <span className="text-sm shrink-0">
                  {selectedStore.category === 'CAFE' ? '☕' : '🍽️'}
                </span>
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 truncate">
                  {selectedStore.name}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 font-medium shrink-0">
                  {selectedStore.menus.length}개 메뉴
                </span>
              </div>
            ) : (
              <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                연동된 매장 없음 (기본 사다리)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="py-2 px-3.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-slate-700 dark:text-slate-200 font-bold text-xs shadow-2xs transition-all cursor-pointer"
            >
              닫기
            </button>
            {isStoreOnly && (
              <button
                type="button"
                onClick={onClose}
                className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>매장 연동 완료</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};


/* =========================================================================
   사다리타기 최종 결과 정보 팝업 레이어 (LadderResultModal)
   ========================================================================= */
