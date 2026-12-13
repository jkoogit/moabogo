/**
 * [역할] 정산(더치페이) 금액 입력 및 송금 결과 카드 생성 위젯
 */

import React, { useState } from 'react';
import {
  Coins,
  Copy,
  RotateCcw,
  SlidersHorizontal,
  Plus,
  Minus,
  Check,
  Camera,
  Download,
  HelpCircle,
} from 'lucide-react';
import { ElmInp01 } from '../../../shared/ui';
import { Participant } from '../types';
import { SettlementSummary } from './types';
import { formatSettlementShareText } from './settlementEngine';
import { usePresetDragScroll } from './usePresetDragScroll';
import { SettlementMemberList } from './SettlementMemberList';
import {
  generateSettlementResultCardBlob,
  copyBlobToClipboard,
  downloadBlobAsFile,
} from '../../../shared/lib/gameResultCardCanvas';

export interface SettlementGameZoneProps {
  members: Participant[];
  setMembers: React.Dispatch<React.SetStateAction<Participant[]>>;
  amount: string;
  setAmount: (val: string) => void;
  useSplitWeight: boolean;
  setUseSplitWeight: React.Dispatch<React.SetStateAction<boolean>>;
  settlementSummary: SettlementSummary;
  updateSplitMemberWeight: (id: string, delta: number, isAbsolute?: boolean) => void;
  toggleSentStatus: (id: string) => void;
  handleAdjustAmount: (delta: number) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  resolvedTheme: string;
  isDark: boolean;
}

export const SettlementGameZone: React.FC<SettlementGameZoneProps> = ({
  members,
  setMembers,
  amount,
  setAmount,
  useSplitWeight,
  setUseSplitWeight,
  settlementSummary,
  updateSplitMemberWeight,
  toggleSentStatus,
  handleAdjustAmount,
  showToast,
  resolvedTheme,
  isDark,
}) => {
  const [isGeneratingCard, setIsGeneratingCard] = useState<boolean>(false);
  const [showWeightHelp, setShowWeightHelp] = useState<boolean>(false);
  const [remainderMode, setRemainderMode] = useState<'discard' | 'assign'>('discard');
  const [remainderAssigneeId, setRemainderAssigneeId] = useState<string | null>(null);

  const validAssigneeId =
    remainderMode === 'assign' &&
    remainderAssigneeId &&
    members.some((m) => m.id === remainderAssigneeId)
      ? remainderAssigneeId
      : null;

  const effectiveSummary = React.useMemo(() => {
    if (!validAssigneeId || settlementSummary.remainder <= 0) {
      return settlementSummary;
    }
    const nextShares = { ...settlementSummary.memberShares };
    const targetShare = nextShares[validAssigneeId];
    if (targetShare) {
      nextShares[validAssigneeId] = {
        ...targetShare,
        amount: targetShare.amount + settlementSummary.remainder,
      };
    }
    return {
      ...settlementSummary,
      remainder: 0,
      memberShares: nextShares,
    };
  }, [settlementSummary, validAssigneeId]);

  const validateRemainderAssignee = (): boolean => {
    if (remainderMode === 'assign' && settlementSummary.remainder > 0 && !validAssigneeId) {
      showToast('자투리 배정 대상 참가자를 먼저 선택해 주세요.', 'warning');
      return false;
    }
    return true;
  };

  // 정산 만원 프리셋 슬라이드 드래그/휠 스크롤 Ref & 네이티브 논패시브 휠 리스너 (페이지 스크롤 전파 차단)
  const presetScroll = usePresetDragScroll();

  const handleCopyText = () => {
    if (!validateRemainderAssignee()) return;
    const text = formatSettlementShareText(effectiveSummary, members, useSplitWeight);
    navigator.clipboard?.writeText(text);
    showToast('정산 결과 텍스트가 클립보드에 복사되었습니다.');
  };

  const handleCopyImageCard = async () => {
    if (!validateRemainderAssignee()) return;
    setIsGeneratingCard(true);
    try {
      const blob = await generateSettlementResultCardBlob({
        title: useSplitWeight ? '가중치 차등 정산 결과서' : '모아보고 스마트 정산 결과서',
        totalAmount: effectiveSummary.total,
        totalCount: members.length,
        perPerson: useSplitWeight ? effectiveSummary.baseUnitAmount : effectiveSummary.perPerson,
        isWeighted: useSplitWeight,
        totalWeight: effectiveSummary.totalWeight,
        baseUnitAmount: effectiveSummary.baseUnitAmount,
        remainder: effectiveSummary.remainder,
        members: members.map((m) => {
          const share = effectiveSummary.memberShares[m.id];
          return {
            id: m.id,
            name: m.name,
            avatar: m.avatar,
            amount: share ? share.amount : effectiveSummary.perPerson,
            weight: share ? share.weight : 1,
            isSent: m.isSent,
          };
        }),
        theme: resolvedTheme as 'light' | 'dark' | 'dawn',
      });
      const res = await copyBlobToClipboard(blob);
      if (res.success) {
        showToast('정산 결과 카드 이미지가 클립보드에 복사되었습니다.');
      } else {
        downloadBlobAsFile(blob, `moabogo_settlement_${Date.now()}.png`);
        showToast('클립보드 권한으로 인해 이미지 파일로 저장되었습니다.', 'info');
      }
    } catch (e) {
      console.error('Failed to generate settlement card:', e);
      showToast('카드 이미지 생성 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsGeneratingCard(false);
    }
  };

  const handleDownloadImageCard = async () => {
    if (!validateRemainderAssignee()) return;
    setIsGeneratingCard(true);
    try {
      const blob = await generateSettlementResultCardBlob({
        title: useSplitWeight ? '가중치 차등 정산 결과서' : '모아보고 스마트 정산 결과서',
        totalAmount: effectiveSummary.total,
        totalCount: members.length,
        perPerson: useSplitWeight ? effectiveSummary.baseUnitAmount : effectiveSummary.perPerson,
        isWeighted: useSplitWeight,
        totalWeight: effectiveSummary.totalWeight,
        baseUnitAmount: effectiveSummary.baseUnitAmount,
        remainder: effectiveSummary.remainder,
        members: members.map((m) => {
          const share = effectiveSummary.memberShares[m.id];
          return {
            id: m.id,
            name: m.name,
            avatar: m.avatar,
            amount: share ? share.amount : effectiveSummary.perPerson,
            weight: share ? share.weight : 1,
            isSent: m.isSent,
          };
        }),
        theme: resolvedTheme as 'light' | 'dark' | 'dawn',
      });
      downloadBlobAsFile(blob, `moabogo_settlement_${Date.now()}.png`);
      showToast('정산 결과 카드 이미지를 다운로드했습니다.');
    } catch (e) {
      console.error('Failed to download settlement card:', e);
      showToast('카드 이미지 다운로드 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsGeneratingCard(false);
    }
  };

  return (
    <div className="space-y-6">
      <div
        className={`p-4 rounded-xl border space-y-3 ${
          resolvedTheme === 'dawn'
            ? 'bg-[#f0f7ff] border-[#bfdbfe]'
            : isDark
            ? 'bg-[#1a1a1e] border-[#27272a]'
            : 'bg-slate-50 border-slate-200/80'
        }`}
      >
        {/* 금액 입력 & 만원/천원 증감 */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <label className="text-xs font-bold flex items-center gap-1.5 shrink-0">
                <Coins className="w-4 h-4 text-indigo-400" />
                <span className="whitespace-nowrap">총 결제 금액 (원)</span>
              </label>

              {/* 가중치 모드 토글 버튼 */}
              <button
                type="button"
                onClick={() => setUseSplitWeight((prev) => !prev)}
                className={`text-xs px-2.5 py-1 rounded-lg font-bold border transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  useSplitWeight
                    ? 'bg-emerald-500 text-white border-emerald-600 shadow-2xs'
                    : resolvedTheme === 'dawn'
                    ? 'bg-white/80 border-[#bfdbfe] text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'
                    : isDark
                    ? 'bg-[#222226] border-[#333338] text-slate-300 hover:bg-[#2c2c32]'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>{useSplitWeight ? '가중치 ON' : '가중치 OFF'}</span>
              </button>

              {/* ? 아이콘 레이어 팝업 */}
              <div className="relative inline-flex items-center">
                <button
                  type="button"
                  onClick={() => setShowWeightHelp((prev) => !prev)}
                  className="p-1 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
                  title="정산 방식 안내"
                  aria-label="정산 방식 안내"
                >
                  <HelpCircle className="w-4 h-4" />
                </button>
                {showWeightHelp && (
                  <div className="absolute left-0 top-full mt-1.5 z-40 w-72 max-w-[85vw] p-3 rounded-xl border shadow-xl bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-700 text-[11px] leading-relaxed text-slate-700 dark:text-zinc-300 animate-in fade-in zoom-in-95">
                    <div className="flex items-center justify-between gap-1 pb-1 mb-1 border-b border-slate-100 dark:border-zinc-800 font-bold text-xs text-indigo-600 dark:text-indigo-400">
                      <span>{useSplitWeight ? '⚖️ 가중치 차등 정산 안내' : '⚡ 1/N 균등 정산 안내'}</span>
                      <button
                        type="button"
                        onClick={() => setShowWeightHelp(false)}
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 px-1"
                      >
                        ✕
                      </button>
                    </div>
                    <p>
                      {useSplitWeight
                        ? '참가자별로 0배(면제), 0.5배, 1배, 2배 등 차등 가중치를 부여하여 각자의 소비에 맞춰 공정하게 정산합니다.'
                        : '총 결제 금액을 전체 인원수로 나누어 100원 단위로 깔끔하게 절사하여 1인당 송금액을 산출합니다.'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {amount && (
              <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                ₩{parseInt(amount.replace(/[^0-9]/g, '') || '0', 10).toLocaleString()}원
              </span>
            )}
          </div>

          <ElmInp01
            value={amount}
            onChange={(val: string) => setAmount(val.replace(/[^0-9]/g, ''))}
            placeholder="예: 84000"
            type="text"
            inputMode="numeric"
            lang="ko"
            onFocus={(e: React.FocusEvent<HTMLInputElement>) => e.target.select()}
          />

          {/* 만원/천원 증감 퀵 인디케이터 */}
          <div className="flex flex-col gap-2 pt-1 w-full overflow-hidden">
            {/* 1행: 좌측 [+ 만원 -] [+ 천원 -] 인디케이터 & 우측 초기화 버튼 */}
            <div className="flex items-center justify-between gap-2 w-full shrink-0 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1.5 shrink-0">
                {/* 만원 인디케이터 */}
                <div
                  className={`inline-flex items-center rounded-lg border overflow-hidden shadow-2xs ${
                    resolvedTheme === 'dawn'
                      ? 'bg-blue-100/80 border-blue-300 text-blue-900'
                      : isDark
                      ? 'bg-indigo-950/60 border-indigo-700/60 text-indigo-300'
                      : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleAdjustAmount(10000)}
                    className="px-2 py-1 text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                    title="1만원 증가"
                  >
                    + 만원
                  </button>
                  <span className="w-px h-3.5 bg-indigo-200 dark:bg-indigo-700/60" />
                  <button
                    type="button"
                    onClick={() => handleAdjustAmount(-10000)}
                    className="px-2 py-1 text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                    title="1만원 감소"
                  >
                    - 만원
                  </button>
                </div>

                {/* 천원 인디케이터 */}
                <div
                  className={`inline-flex items-center rounded-lg border overflow-hidden shadow-2xs ${
                    resolvedTheme === 'dawn'
                      ? 'bg-sky-100/80 border-sky-300 text-sky-900'
                      : isDark
                      ? 'bg-zinc-800/80 border-zinc-700 text-zinc-300'
                      : 'bg-slate-100 border-slate-300 text-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleAdjustAmount(1000)}
                    className="px-2 py-1 text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                    title="1천원 증가"
                  >
                    + 천원
                  </button>
                  <span className="w-px h-3.5 bg-slate-300 dark:bg-zinc-600" />
                  <button
                    type="button"
                    onClick={() => handleAdjustAmount(-1000)}
                    className="px-2 py-1 text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                    title="1천원 감소"
                  >
                    - 천원
                  </button>
                </div>
              </div>

              {/* 우측 초기화 버튼 */}
              <button
                type="button"
                onClick={() => {
                  setAmount('');
                  setMembers((prev) => prev.map((m) => ({ ...m, weight: 1 })));
                  showToast('금액 및 가중치가 초기화되었습니다.');
                }}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-slate-500 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-all cursor-pointer shrink-0"
                title="금액 및 가중치 초기화"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 2행: 슬라이드 휠 칩 */}
            <div
              ref={presetScroll.scrollRef}
              {...presetScroll.handlers}
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth cursor-grab active:cursor-grabbing select-none py-1 -my-1"
            >
              {[10000, 20000, 30000, 50000, 100000, 200000, 300000, 500000, 1000000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleAdjustAmount(val)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-all shrink-0 cursor-pointer ${
                    resolvedTheme === 'dawn'
                      ? 'bg-white/80 border-[#bfdbfe] text-[#0d2746] hover:bg-blue-50'
                      : isDark
                      ? 'bg-[#222226] border-[#333338] text-slate-300 hover:bg-[#2c2c32]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  +{val >= 10000 ? `${val / 10000}만` : `${val / 1000}천`}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 정산 요약 수치 카드 */}
      <div
        className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-4 ${
          resolvedTheme === 'dawn'
            ? 'bg-gradient-to-r from-blue-50 to-indigo-50/60 border-blue-200'
            : isDark
            ? 'bg-[#18181b] border-indigo-950/60'
            : 'bg-indigo-50/50 border-indigo-100'
        }`}
      >
        <div>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {useSplitWeight ? '기준 1배 금액 (1인당 환산)' : '1인당 송금액'}
          </span>
          <p className="text-xl sm:text-2xl font-black text-indigo-600 dark:text-indigo-400 font-mono tracking-tight mt-0.5">
            ₩{settlementSummary.perPerson.toLocaleString()}원
          </p>
        </div>

        <div className="flex items-center gap-4 text-right">
          {useSplitWeight && (
            <div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">총 가중치</span>
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300 font-mono">
                {settlementSummary.totalWeight}배
              </p>
            </div>
          )}
          <div className="flex flex-col items-end gap-1">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">자투리 처리</span>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 overflow-hidden text-[11px] font-bold">
              <button
                type="button"
                onClick={() => {
                  setRemainderMode('discard');
                  setRemainderAssigneeId(null);
                }}
                className={`px-2 py-0.5 transition-colors cursor-pointer ${
                  remainderMode === 'discard'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white dark:bg-zinc-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                버림
              </button>
              <button
                type="button"
                onClick={() => setRemainderMode('assign')}
                className={`px-2 py-0.5 transition-colors cursor-pointer ${
                  remainderMode === 'assign'
                    ? 'bg-amber-500 text-white'
                    : 'bg-white dark:bg-zinc-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                자투리배정
              </button>
            </div>
          </div>
          <div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">자투리 잔액</span>
            <p className="text-sm font-bold text-amber-600 dark:text-amber-400 font-mono">
              ₩{settlementSummary.remainder.toLocaleString()}원
            </p>
          </div>
        </div>
      </div>


      <SettlementMemberList
        members={members}
        useSplitWeight={useSplitWeight}
        settlementSummary={effectiveSummary}
        isGeneratingCard={isGeneratingCard}
        resolvedTheme={resolvedTheme}
        isDark={isDark}
        remainderMode={remainderMode}
        remainderAssigneeId={validAssigneeId}
        remainderAmount={settlementSummary.remainder}
        onSelectRemainderAssignee={(id) =>
          setRemainderAssigneeId((prev) => (prev === id ? null : id))
        }
        onToggleSentStatus={toggleSentStatus}
        onUpdateSplitMemberWeight={updateSplitMemberWeight}
        onCopyText={handleCopyText}
        onCopyImageCard={handleCopyImageCard}
        onDownloadImageCard={handleDownloadImageCard}
        showToast={showToast}
      />
    </div>
  );
};
