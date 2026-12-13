/**
 * [역할] 룰렛 프리셋 적용, 아이콘 선택, 항목 셔플 및 결과 카드 복사/다운로드 훅
 */

import React from 'react';
import { Participant, RouletteSliceItem } from '../types';
import type { RoulettePreset, RoulettePresetItem } from '../../../contracts';
import {
  calculateRouletteSlices,
  pickRandomRouletteItem,
  calculateTargetRotation,
  formatRouletteResultText,
} from './rouletteEngine';
import type { RouletteChannelHandle } from './rouletteSyncChannel';
import {
  generateRouletteResultCardBlob,
  copyBlobToClipboard,
  downloadBlobAsFile,
} from '../../../shared/lib/gameResultCardCanvas';

/** [역할] 룰렛 프리셋·아이콘·결과 내보내기 훅 파라미터 */
export interface UseRoulettePresetsAndExportParams {
  members: Participant[];
  isGuest: boolean;
  isRoomHost: boolean;
  isRoomClosed: boolean;
  roulettePresetTitle: string;
  setRoulettePresetTitle: (title: string) => void;
  rouletteItems: RouletteSliceItem[];
  setRouletteItems: React.Dispatch<React.SetStateAction<RouletteSliceItem[]>>;
  selectedRouletteWinner: RouletteSliceItem | null;
  totalRouletteWeight: number;
  isSpinning: boolean;
  resolvedTheme: string;
  setSelectedRouletteWinner: (w: RouletteSliceItem | null) => void;
  setExcludedRouletteItems: React.Dispatch<React.SetStateAction<RouletteSliceItem[]>>;
  setIsResultModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsGeneratingCard: React.Dispatch<React.SetStateAction<boolean>>;
  iconPickerTargetId: string | null;
  setIconPickerTargetId: React.Dispatch<React.SetStateAction<string | null>>;
  setIsIconPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  newItemName: string;
  setNewItemName: React.Dispatch<React.SetStateAction<string>>;
  newItemIcon: string;
  setNewItemIcon: React.Dispatch<React.SetStateAction<string>>;
  setRouletteTransitionDuration: React.Dispatch<React.SetStateAction<number>>;
  setRouletteRotation: React.Dispatch<React.SetStateAction<number>>;
  setIsSpinning: React.Dispatch<React.SetStateAction<boolean>>;
  channelRef: React.MutableRefObject<RouletteChannelHandle | null>;
  rouletteItemsRef: React.MutableRefObject<RouletteSliceItem[]>;
  selectedRouletteWinnerRef: React.MutableRefObject<RouletteSliceItem | null>;
  excludedRouletteItemsRef: React.MutableRefObject<RouletteSliceItem[]>;
  excludeWinnerModeRef: React.MutableRefObject<boolean>;
  rouletteRotationRef: React.MutableRefObject<number>;
  isSpinningRef: React.MutableRefObject<boolean>;
  broadcastRouletteItems: (newItems: RouletteSliceItem[], presetTitle?: string) => void;
  clearSpinTimer: () => void;
  getHostToken: (targetId?: string | null) => string | null;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

/** [역할] 룰렛 프리셋 전환, 아이콘 편집 및 이미지 카드 생성/클립보드 복사 기능을 제공합니다. */
export function useRoulettePresetsAndExport(params: UseRoulettePresetsAndExportParams) {
  const {
    members,
    isGuest,
    isRoomHost,
    isRoomClosed,
    roulettePresetTitle,
    setRoulettePresetTitle,
    rouletteItems,
    setRouletteItems,
    selectedRouletteWinner,
    totalRouletteWeight,
    isSpinning,
    resolvedTheme,
    setSelectedRouletteWinner,
    setExcludedRouletteItems,
    setIsResultModalOpen,
    setIsGeneratingCard,
    iconPickerTargetId,
    setIconPickerTargetId,
    setIsIconPickerOpen,
    newItemName,
    setNewItemName,
    newItemIcon,
    setNewItemIcon,
    setRouletteTransitionDuration,
    setRouletteRotation,
    setIsSpinning,
    channelRef,
    rouletteItemsRef,
    selectedRouletteWinnerRef,
    excludedRouletteItemsRef,
    excludeWinnerModeRef,
    rouletteRotationRef,
    isSpinningRef,
    broadcastRouletteItems,
    clearSpinTimer,
    getHostToken,
    showToast,
  } = params;

  const handleApplyMembersToRoulette = () => {
    if (members.length < 2) {
      showToast('참여 멤버가 2명 이상이어야 합니다.', 'warning');
      return;
    }
    setSelectedRouletteWinner(null);
    setIsResultModalOpen(false);
    setRoulettePresetTitle('👥 참여 멤버 룰렛');
    const mapped = members.map((m) => ({
      id: m.id,
      name: m.name,
      avatar: m.avatar,
      weight: Math.max(0, m.weight ?? 10),
    }));
    setRouletteItems(mapped);
    if (channelRef.current) {
      channelRef.current.send(
        {
          type: 'SYNC_ROULETTE_ITEMS',
          items: mapped,
          presetTitle: '👥 참여 멤버 룰렛',
        },
        getHostToken()
      );
    }
    showToast(`참여 멤버 ${members.length}명이 룰렛 항목에 반영되었습니다.`);
  };

  const handleShuffleRouletteItems = () => {
    if (isSpinning) return;
    const shuffled = [...rouletteItems];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    setRouletteItems(shuffled);
    setSelectedRouletteWinner(null);
    if (channelRef.current) {
      channelRef.current.send(
        {
          type: 'SHUFFLE_ROULETTE_ITEMS',
          items: shuffled,
        },
        getHostToken()
      );
    }
    showToast('🎲 룰렛 항목 순서를 무작위로 섞었습니다!');
  };

  const handleSelectPreset = (preset: RoulettePreset) => {
    setSelectedRouletteWinner(null);
    setIsResultModalOpen(false);
    setRoulettePresetTitle(preset.title);
    const newItems = preset.items.map((it: RoulettePresetItem) => ({
      id: it.id,
      name: it.name,
      avatar: it.icon || '🎯',
      weight: it.weight ?? 10,
    }));
    setRouletteItems(newItems);
    if (channelRef.current) {
      channelRef.current.send(
        {
          type: 'SYNC_ROULETTE_ITEMS',
          items: newItems,
          presetTitle: preset.title,
        },
        getHostToken()
      );
    }
    showToast(`'${preset.title}' 프리셋이 적용되었습니다.`);
  };

  const handleCopyText = () => {
    if (!selectedRouletteWinner) return;
    const text = formatRouletteResultText(selectedRouletteWinner, roulettePresetTitle, rouletteItems);
    navigator.clipboard?.writeText(text);
    showToast('룰렛 결과 텍스트가 클립보드에 복사되었습니다.');
  };

  const handleCopyImageCard = async () => {
    if (!selectedRouletteWinner) return;
    setIsGeneratingCard(true);
    try {
      const blob = await generateRouletteResultCardBlob({
        title: roulettePresetTitle,
        winner: {
          name: selectedRouletteWinner.name,
          avatar: selectedRouletteWinner.avatar,
          weight: selectedRouletteWinner.weight,
        },
        presetTitle: roulettePresetTitle,
        candidates: rouletteItems.map((it) => {
          const w = Math.max(0, it.weight ?? 10);
          return {
            name: it.name,
            avatar: it.avatar,
            weight: w,
            pct: w <= 0 ? 0 : Math.round((w / Math.max(0.001, totalRouletteWeight)) * 100),
          };
        }),
        theme: resolvedTheme as 'light' | 'dark' | 'dawn',
      });
      const res = await copyBlobToClipboard(blob);
      if (res.success) {
        showToast('룰렛 결과 카드 이미지가 클립보드에 복사되었습니다.');
      } else {
        downloadBlobAsFile(blob, `moabogo_roulette_${Date.now()}.png`);
        showToast('클립보드 권한으로 인해 이미지 파일로 저장되었습니다.', 'info');
      }
    } catch (e) {
      console.error('Failed to generate roulette card:', e);
      showToast('카드 이미지 생성 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsGeneratingCard(false);
    }
  };

  const handleDownloadImageCard = async () => {
    if (!selectedRouletteWinner) return;
    setIsGeneratingCard(true);
    try {
      const blob = await generateRouletteResultCardBlob({
        title: roulettePresetTitle,
        winner: {
          name: selectedRouletteWinner.name,
          avatar: selectedRouletteWinner.avatar,
          weight: selectedRouletteWinner.weight,
        },
        presetTitle: roulettePresetTitle,
        candidates: rouletteItems.map((it) => {
          const w = Math.max(0, it.weight ?? 10);
          return {
            name: it.name,
            avatar: it.avatar,
            weight: w,
            pct: w <= 0 ? 0 : Math.round((w / Math.max(0.001, totalRouletteWeight)) * 100),
          };
        }),
        theme: resolvedTheme as 'light' | 'dark' | 'dawn',
      });
      downloadBlobAsFile(blob, `moabogo_roulette_${Date.now()}.png`);
      showToast('룰렛 결과 카드 이미지를 다운로드했습니다.');
    } catch (e) {
      console.error('Failed to download roulette card:', e);
      showToast('카드 이미지 다운로드 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsGeneratingCard(false);
    }
  };

  const handleOpenIconPicker = (itemId: string) => {
    setIconPickerTargetId(itemId);
    setIsIconPickerOpen(true);
  };

  const handleSelectIcon = (icon: string) => {
    if (iconPickerTargetId === 'new_item') {
      setNewItemIcon(icon);
    } else if (iconPickerTargetId) {
      const next = rouletteItemsRef.current.map((it) =>
        it.id === iconPickerTargetId ? { ...it, avatar: icon } : it
      );
      broadcastRouletteItems(next);
    }
  };

  const handleAddNewItem = () => {
    if (!newItemName.trim() || rouletteItemsRef.current.length >= 20) return;
    const item: RouletteSliceItem = {
      id: `item_custom_${Date.now()}`,
      name: newItemName.trim(),
      avatar: newItemIcon,
      weight: 10,
    };
    const next = [...rouletteItemsRef.current, item];
    broadcastRouletteItems(next);
    setNewItemName('');
  };

  const handleInstantResultInModal = () => {
    clearSpinTimer();
    isSpinningRef.current = false;
    setIsSpinning(false);
    const itemsToUse = rouletteItemsRef.current;
    const totalWeightToUse = itemsToUse.reduce((acc, it) => acc + Math.max(0, it.weight ?? 10), 0);
    const slicesToUse = calculateRouletteSlices(itemsToUse, totalWeightToUse);
    const chosen = pickRandomRouletteItem(itemsToUse, totalWeightToUse);
    const { nextRotation } = calculateTargetRotation(chosen, slicesToUse, rouletteRotationRef.current, true);
    setRouletteTransitionDuration(0);
    setRouletteRotation(nextRotation);
    rouletteRotationRef.current = nextRotation;
    setSelectedRouletteWinner(chosen);
    selectedRouletteWinnerRef.current = chosen;
    showToast(`즉시 결과: '${chosen.name}'(이)가 당첨되었습니다!`);

    let nextItems: RouletteSliceItem[] | undefined;
    let nextExcluded: RouletteSliceItem[] | undefined;
    if (excludeWinnerModeRef.current && itemsToUse.length > 2) {
      nextExcluded = [...excludedRouletteItemsRef.current, chosen];
      nextItems = itemsToUse.filter((it) => it.id !== chosen.id);
      setExcludedRouletteItems(nextExcluded);
      excludedRouletteItemsRef.current = nextExcluded;
      setRouletteItems(nextItems);
      rouletteItemsRef.current = nextItems;
    }

    if (isRoomHost && channelRef.current) {
      channelRef.current.send(
        {
          type: 'ROULETTE_SPIN_COMPLETE',
          winner: chosen,
          items: nextItems,
          excludedItems: nextExcluded,
        },
        getHostToken()
      );
    }
  };


  return {
    handleApplyMembersToRoulette,
    handleShuffleRouletteItems,
    handleSelectPreset,
    handleCopyText,
    handleCopyImageCard,
    handleDownloadImageCard,
    handleOpenIconPicker,
    handleSelectIcon,
    handleAddNewItem,
    handleInstantResultInModal,
  };
}
