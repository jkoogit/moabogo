/**
 * [역할] 사다리 게임 최종 결과 텍스트 · 캔버스 이미지 카드 복사 및 다운로드 훅
 */

import React from 'react';
import { Participant } from '../types';
import type { StorePreset } from '../../../contracts';
import type { LadderResultMap } from './types';
import { formatLadderResultText, formatStoreOrderText, getStoreMenuEmoji } from './ladderEngine';
import {
  generateLadderResultCardBlob,
  copyBlobToClipboard,
  downloadBlobAsFile,
} from '../../../shared/lib/gameResultCardCanvas';

/** [역할] 사다리 결과 내보내기 훅 파라미터 */
export interface UseLadderResultExportParams {
  members: Participant[];
  ladderResult: LadderResultMap | null;
  selectedStore: StorePreset | null;
  resolvedTheme: string;
  setIsGeneratingCard: React.Dispatch<React.SetStateAction<boolean>>;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

/** [역할] 사다리 결과 텍스트 복사 및 PNG 카드 저장 핸들러를 반환합니다. */
export function useLadderResultExport(params: UseLadderResultExportParams) {
  const { members, ladderResult, selectedStore, resolvedTheme, setIsGeneratingCard, showToast } = params;

  const handleCopyText = () => {
    if (!ladderResult) return;
    const text = selectedStore
      ? formatStoreOrderText(ladderResult, members, selectedStore)
      : formatLadderResultText(ladderResult, members, null);
    navigator.clipboard?.writeText(text);
    showToast('사다리 결과 텍스트가 클립보드에 복사되었습니다.');
  };

  const handleCopyImageCard = async () => {
    if (!ladderResult) return;
    setIsGeneratingCard(true);
    try {
      const blob = await generateLadderResultCardBlob({
        title: selectedStore ? `${selectedStore.name} 주문 사다리` : '사다리타기 결과서',
        storeName: selectedStore?.name,
        totalAmount: selectedStore ? members.reduce((acc, m) => acc + (m.selectedMenu ? m.selectedMenu.price : 0), 0) : undefined,
        totalCount: members.length,
        participants: members.map((m) => {
          const res = ladderResult[m.id];
          return {
            id: m.id,
            name: m.name,
            avatar: m.avatar,
            imageUrl: m.selectedMenu?.imageUrl,
            goalText: res?.text || '대기',
            goalIcon: res?.icon || '❓',
            isWinner: res?.isWinner || false,
            orderItemName: m.selectedMenu ? `${getStoreMenuEmoji(m.selectedMenu)} ${m.selectedMenu.name}` : undefined,
            orderItemPrice: m.selectedMenu?.price,
          };
        }),
        theme: resolvedTheme as 'light' | 'dark' | 'dawn',
      });
      const res = await copyBlobToClipboard(blob);
      if (res.success) {
        showToast('사다리 결과 카드 이미지가 클립보드에 복사되었습니다.');
      } else {
        downloadBlobAsFile(blob, `moabogo_ladder_${Date.now()}.png`);
        showToast('클립보드 권한으로 인해 이미지 파일로 저장되었습니다.', 'info');
      }
    } catch (e) {
      console.error('Failed to generate ladder card:', e);
      showToast('카드 이미지 생성 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsGeneratingCard(false);
    }
  };

  const handleDownloadImageCard = async () => {
    if (!ladderResult) return;
    setIsGeneratingCard(true);
    try {
      const blob = await generateLadderResultCardBlob({
        title: selectedStore ? `${selectedStore.name} 주문 사다리` : '사다리타기 결과서',
        storeName: selectedStore?.name,
        totalAmount: selectedStore ? members.reduce((acc, m) => acc + (m.selectedMenu ? m.selectedMenu.price : 0), 0) : undefined,
        totalCount: members.length,
        participants: members.map((m) => {
          const res = ladderResult[m.id];
          return {
            id: m.id,
            name: m.name,
            avatar: m.avatar,
            imageUrl: m.selectedMenu?.imageUrl,
            goalText: res?.text || '대기',
            goalIcon: res?.icon || '❓',
            isWinner: res?.isWinner || false,
            orderItemName: m.selectedMenu ? `${getStoreMenuEmoji(m.selectedMenu)} ${m.selectedMenu.name}` : undefined,
            orderItemPrice: m.selectedMenu?.price,
          };
        }),
        theme: resolvedTheme as 'light' | 'dark' | 'dawn',
      });
      downloadBlobAsFile(blob, `moabogo_ladder_${Date.now()}.png`);
      showToast('사다리 결과 카드 이미지를 다운로드했습니다.');
    } catch (e) {
      console.error('Failed to download ladder card:', e);
      showToast('카드 이미지 다운로드 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsGeneratingCard(false);
    }
  };

  return {
    handleCopyText,
    handleCopyImageCard,
    handleDownloadImageCard,
  };
}
