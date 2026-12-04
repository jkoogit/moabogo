import React, { useState, useEffect, useMemo } from 'react';
import { useTheme } from '../../../context/ThemeContext';
import { Ledger } from '../../../types';
import {
  ElmTyp01,
  ElmFlt01,
  ElmStt01,
  ElmCnt01,
  ElmSld03,
  ElmFab01,
  ElmToast01,
} from '../../../shared/ui';
import {
  CartoonStackedBookObject,
  getThicknessScale,
} from '../../../widgets/ledger/CartoonBookObject';
import type { LedgerBook } from '../../../widgets/ledger/types';
import {
  Wallet,
  Sparkles,
  Coins,
  Gamepad2,
  Plus,
  Camera,
  ArrowRight,
  Settings,
  Search,
  Check,
  Target,
  Send,
  Pin,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  BookOpen,
  Book,
  ArrowUpDown,
  Eye,
  EyeOff,
  Bell,
  Clock,
  UserCheck,
  AlertCircle,
  HelpCircle,
  ExternalLink,
  Shuffle,
  Users,
  CheckCircle2,
  X,
  Play,
  LayoutGrid,
  List,
  Copy,
  Share2,
  Calendar,
  CreditCard,
  Flame,
} from 'lucide-react';
import { LedgerNewLedgerModal } from '../../../widgets/ledger/modals';
import type {
  DashboardModuleId,
  DashboardPreset,
  ModuleConfig,
  UserLadderPreset,
  UserRoulettePreset,
} from '../../../contracts';
import { useRepositories } from '../../../app/RepositoryContext';
import {
  applyDashboardPreset,
  DASHBOARD_DEFAULT_MODULES,
} from '../../../shared/lib/preferencesDefaults';
import { DayBentoCard, RoutineBentoCard, CarBentoCard } from './BentoLifeServiceCards';
import { MoneyBalanceBentoCard, MyPageBentoCard } from './BentoFinanceProfileCards';
import { DashboardCustomizeSheet } from './DashboardCustomizeSheet';

// ============================================================================
// Types & Module Identifiers (SSOT: dashboardConfigPool.ts 재노출)
// ============================================================================





import type { DashboardState } from './useDashboardState';
import type {
  InboundRequestItem,
  ExtendedLedgerInfo,
  GamePreset,
  ActivityItem,
} from '../SCR_DSH_01_로그인메인대시보드';

interface DashboardModalsProps {
  state: DashboardState;
}

export const DashboardModals: React.FC<DashboardModalsProps> = ({ state }) => {
  const {
    applyPreset,
    currentPreset,
    floatingToast,
    gamePresets,
    handleCreateNewRequest,
    handleFinalizeRemittance,
    isCustomizeOpen,
    isGamePresetModalOpen,
    isNewLedgerOpen,
    isNewRequestModalOpen,
    modules,
    moveModule,
    newRequestForm,
    onNavigate,
    preferences,
    quickLadderResult,
    quickRouletteResult,
    remittanceModalData,
    runQuickLadder,
    runQuickRoulette,
    setActiveQuickModal,
    setCurrentPreset,
    setExtendedLedgers,
    setFloatingToast,
    setIsCustomizeOpen,
    setIsGamePresetModalOpen,
    setIsNewLedgerOpen,
    setIsNewRequestModalOpen,
    setModules,
    setNewRequestForm,
    setQuickLadderResult,
    setQuickRouletteResult,
    setRemittanceModalData,
    setSelectedQuickPreset,
    showToast,
    toggleModule
  } = state;

  return (
    <>
      {/* ===================================================================
          MODALS & DRAWERS
          =================================================================== */}

      {/* 1. 대시보드 개인화 위젯 배치/숨김 스위처 (ElmBsh01 고정 3분할 바텀시트) */}
      <DashboardCustomizeSheet
        isOpen={isCustomizeOpen}
        onClose={() => setIsCustomizeOpen(false)}
        modules={modules}
        currentPreset={currentPreset}
        onApplyPreset={applyPreset}
        onToggleModule={toggleModule}
        onToggleAll={(checked) => {
          setModules((prev) => {
            const updated = prev.map((m) => ({ ...m, enabled: checked }));
            preferences.saveDashboardModules(updated);
            return updated;
          });
        }}
        onMoveModule={moveModule}
        onResetDefault={() => {
          const resetModules = preferences.resetDashboardConfig();
          setModules(resetModules.length > 0 ? resetModules : DASHBOARD_DEFAULT_MODULES);
          setCurrentPreset('DEFAULT');
          setFloatingToast('대시보드 배치가 기본값으로 초기화되었습니다.');
        }}
        onSave={() => {
          preferences.saveDashboardPreset(currentPreset);
          preferences.saveDashboardModules(modules);
          setIsCustomizeOpen(false);
          setFloatingToast('✓ 대시보드 위젯 및 배치 설정이 영속 저장되었습니다.');
        }}
      />

      {/* 2. 신규 정산·머니 요청 등록 모달 (요청 5번) */}
      {isNewRequestModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-6 space-y-4 shadow-2xl animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Coins className="w-5 h-5 text-amber-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  새 정산·머니 요청 등록
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNewRequestModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateNewRequest} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-zinc-300">
                  요청 대상자
                </label>
                <input
                  type="text"
                  value={newRequestForm.requester_name}
                  onChange={(e) =>
                    setNewRequestForm({ ...newRequestForm, requester_name: e.target.value })
                  }
                  required
                  placeholder="예: 구민우 (자녀), 김은지 (배우자)"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-transparent text-slate-900 dark:text-white outline-none focus:border-amber-500 font-medium"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-zinc-300">
                  요청 제목
                </label>
                <input
                  type="text"
                  value={newRequestForm.title}
                  onChange={(e) =>
                    setNewRequestForm({ ...newRequestForm, title: e.target.value })
                  }
                  required
                  placeholder="예: 점심 식대 1/N 정산 요청, 문제집 구입"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-transparent text-slate-900 dark:text-white outline-none focus:border-amber-500 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-zinc-300">
                    요청 금액 (원)
                  </label>
                  <input
                    type="number"
                    value={newRequestForm.amount}
                    onChange={(e) =>
                      setNewRequestForm({ ...newRequestForm, amount: e.target.value })
                    }
                    required
                    placeholder="25000"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-transparent text-slate-900 dark:text-white outline-none focus:border-amber-500 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-zinc-300">
                    카테고리
                  </label>
                  <select
                    value={newRequestForm.category}
                    onChange={(e) =>
                      setNewRequestForm({ ...newRequestForm, category: e.target.value })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-transparent text-slate-900 dark:text-white outline-none focus:border-amber-500 font-medium cursor-pointer"
                  >
                    <option value="모임정산">모임 정산 (1/N)</option>
                    <option value="용돈청구">용돈 청구</option>
                    <option value="가계부대납">가계부 대납 정산</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-zinc-300">
                  수취 계좌 정보 (송금 딥링크용)
                </label>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  <input
                    type="text"
                    value={newRequestForm.bank_name}
                    onChange={(e) =>
                      setNewRequestForm({ ...newRequestForm, bank_name: e.target.value })
                    }
                    placeholder="은행명 (토스/카뱅)"
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-transparent outline-none focus:border-amber-500"
                  />
                  <input
                    type="text"
                    value={newRequestForm.account_number}
                    onChange={(e) =>
                      setNewRequestForm({ ...newRequestForm, account_number: e.target.value })
                    }
                    placeholder="계좌번호"
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-transparent outline-none focus:border-amber-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-zinc-300">
                  요청 메모
                </label>
                <textarea
                  rows={2}
                  value={newRequestForm.memo}
                  onChange={(e) =>
                    setNewRequestForm({ ...newRequestForm, memo: e.target.value })
                  }
                  placeholder="추가 전달사항이나 영수증 메모"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-transparent text-slate-900 dark:text-white outline-none focus:border-amber-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewRequestModalOpen(false)}
                  className="px-3 py-2 rounded-xl font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl font-bold bg-amber-500 hover:bg-amber-600 text-white cursor-pointer shadow-xs"
                >
                  요청 등록하기
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. 승인 후 송금 딥링크 & 계좌 안내 모달 (요청 6번) */}
      {remittanceModalData.open && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-6 space-y-4 shadow-2xl animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Send className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  간편 송금 딥링크 및 승인 마감
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRemittanceModalData({ open: false })}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 space-y-1.5">
                <div className="text-[11px] text-amber-800 dark:text-amber-300 font-bold">
                  {remittanceModalData.isBatch ? '일괄 승인 대상' : '승인 요청 건'}
                </div>
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {remittanceModalData.isBatch
                    ? `${remittanceModalData.batchItems?.length}건 일괄 승인`
                    : remittanceModalData.item?.title}
                </div>
                <div className="font-mono text-lg font-black text-amber-700 dark:text-amber-300">
                  ₩
                  {remittanceModalData.isBatch
                    ? remittanceModalData.batchItems
                        ?.reduce((s, x) => s + x.amount, 0)
                        .toLocaleString()
                    : remittanceModalData.item?.amount.toLocaleString()}
                  원
                </div>
                {!remittanceModalData.isBatch && remittanceModalData.item?.account_number && (
                  <div className="flex items-center justify-between pt-1 border-t border-amber-200/60 dark:border-amber-900/40 text-[11px]">
                    <span className="text-slate-600 dark:text-zinc-400">
                      수취 계좌: {remittanceModalData.item.bank_name}{' '}
                      {remittanceModalData.item.account_number}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(
                          `${remittanceModalData.item?.bank_name} ${remittanceModalData.item?.account_number}`
                        );
                        showToast('계좌번호가 클립보드에 복사되었습니다.');
                      }}
                      className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline flex items-center gap-0.5"
                    >
                      <Copy className="w-3 h-3" />
                      <span>복사</span>
                    </button>
                  </div>
                )}
              </div>

              {/* 송금 딥링크 액션 버튼 (토스, 카카오페이) */}
              <div className="space-y-2">
                <span className="font-bold text-slate-700 dark:text-zinc-300">
                  앱으로 간편 송금 실행
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={`supertoss://send?amount=${
                      remittanceModalData.isBatch
                        ? remittanceModalData.batchItems?.reduce((s, x) => s + x.amount, 0)
                        : remittanceModalData.item?.amount || 0
                    }`}
                    onClick={() => showToast('토스 송금 앱으로 연결을 시도합니다.')}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition-all"
                  >
                    <span>토스 송금 링크</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => showToast('카카오페이 송금 안내를 확인했습니다.')}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-yellow-400 hover:bg-yellow-500 text-yellow-950 font-bold text-xs shadow-xs transition-all cursor-pointer"
                  >
                    <span>카카오페이 송금</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-zinc-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRemittanceModalData({ open: false })}
                className="px-3 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
              >
                닫기
              </button>
              <button
                type="button"
                onClick={handleFinalizeRemittance}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer shadow-xs"
              >
                송금 완료 & 승인 마감 ✓
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. 로그인 전용 게임 프리셋 관리 모달 (요청 7번) */}
      {isGamePresetModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-6 space-y-4 shadow-2xl animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Gamepad2 className="w-5 h-5 text-purple-600" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  로그인 사용자 맞춤 게임 프리셋 관리
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsGamePresetModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-slate-500 dark:text-zinc-400">
                로그인 사용자는 인원과 벌칙 설정을 매번 다시 입력할 필요 없이 맞춤 프리셋으로 저장하여 1초 만에 실행할 수 있습니다.
              </p>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {gamePresets.map((pre) => (
                  <div
                    key={pre.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-850/50 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {pre.title}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 font-bold">
                          {pre.type}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                        멤버: {pre.participants.join(', ')}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        옵션: {pre.options.join(' / ')}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedQuickPreset(pre);
                          setIsGamePresetModalOpen(false);
                          showToast(`[${pre.title}] 프리셋이 대시보드 퀵런처에 적용되었습니다.`);
                        }}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white cursor-pointer shadow-2xs"
                      >
                        선택
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-zinc-800 flex justify-between items-center text-xs">
              <button
                type="button"
                onClick={() => {
                  setIsGamePresetModalOpen(false);
                  if (onNavigate) onNavigate('SCR-GNT-01');
                }}
                className="text-purple-600 dark:text-purple-400 font-bold hover:underline cursor-pointer"
              >
                게스트홈 게임센터 전체 열기 →
              </button>
              <button
                type="button"
                onClick={() => setIsGamePresetModalOpen(false)}
                className="px-4 py-2 rounded-xl font-bold bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 cursor-pointer"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. 퀵 사다리 결과 모달 */}
      {quickLadderResult.open && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setQuickLadderResult({ open: false })}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 border-2 border-purple-400 p-6 text-center space-y-4 shadow-2xl animate-in zoom-in-95"
          >
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              🪜 퀵 사다리 결과 매칭
            </h3>
            {quickLadderResult.isRolling ? (
              <div className="py-6 space-y-3">
                <div className="w-12 h-12 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs font-bold text-slate-500 animate-pulse">
                  사다리 그래프 이동 중...
                </p>
              </div>
            ) : (
              <div className="py-4 space-y-2">
                <div className="text-3xl">🎉</div>
                <div className="text-base font-black text-purple-600 dark:text-purple-400">
                  당첨: {quickLadderResult.winner}
                </div>
                <div className="text-sm font-bold text-slate-700 dark:text-zinc-200">
                  결과: {quickLadderResult.action}
                </div>
              </div>
            )}
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={runQuickLadder}
                disabled={quickLadderResult.isRolling}
                className="px-4 py-2 rounded-xl bg-purple-600 text-white font-bold text-xs hover:bg-purple-700 disabled:opacity-50 cursor-pointer"
              >
                다시 타기
              </button>
              <button
                type="button"
                onClick={() => setQuickLadderResult({ open: false })}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 font-bold text-xs hover:bg-slate-300 cursor-pointer"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. 퀵 룰렛 결과 모달 */}
      {quickRouletteResult.open && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setQuickRouletteResult({ open: false })}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 border-2 border-indigo-400 p-6 text-center space-y-4 shadow-2xl animate-in zoom-in-95"
          >
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              🎯 점심 메뉴 룰렛 결과
            </h3>
            {quickRouletteResult.isSpinning ? (
              <div className="py-6 space-y-3">
                <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs font-bold text-slate-500 animate-pulse">
                  룰렛을 힘차게 돌리는 중...
                </p>
              </div>
            ) : (
              <div className="py-4 space-y-2">
                <div className="text-3xl">🍲</div>
                <div className="text-lg font-black text-indigo-600 dark:text-indigo-400">
                  오늘의 추천: {quickRouletteResult.menu}
                </div>
                <p className="text-xs text-slate-500">
                  고민 끝! 맛있는 점심 식사하세요.
                </p>
              </div>
            )}
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={runQuickRoulette}
                disabled={quickRouletteResult.isSpinning}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                다시 돌리기
              </button>
              <button
                type="button"
                onClick={() => setQuickRouletteResult({ open: false })}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 font-bold text-xs hover:bg-slate-300 cursor-pointer"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7~8. 빠른 입력 팝업은 전역 QuickActionHost에서 통합 제어 (수평 SCR_QCK_* 참조 제거) */}
      {/* 8-1. 대시보드 플로팅 Speed Dial FAB (OCR / 빠른머니 / 당번빠른수행) */}
      <ElmFab01
        showScrollTop={false}
        className="bottom-32 sm:bottom-20 right-3 sm:right-6"
        onOcrClick={() => setActiveQuickModal('MONEY')}
        onQuickExpenseClick={() => setActiveQuickModal('MONEY')}
        onQuickDutyClick={() => setActiveQuickModal('DUTY')}
      />

      {/* 9. 새 가계부 생성 모달 */}
      <LedgerNewLedgerModal
        isOpen={isNewLedgerOpen}
        onClose={() => setIsNewLedgerOpen(false)}
        onCreated={(newLedger) => {
          setIsNewLedgerOpen(false);
          setExtendedLedgers((prev) => [
            ...prev,
            {
              ledger: newLedger,
              budget_total: 1000000,
              spent_amount: 0,
              total_asset: 0,
              income_amount: 0,
              asset_transfer_amount: 0,
              tx_count: 0,
              last_item: '가계부 개설 완료',
              is_pinned: false,
              accent_color: 'indigo',
            },
          ]);
          showToast(`✓ [${newLedger.ledger_name}] 가계부가 책꽂이에 등록되었습니다.`);
        }}
      />

      {/* 10. 플로팅 토스트 알림 (ElmToast01, 요청 1-a) */}
      <ElmToast01
        message={floatingToast}
        type="success"
        onClose={() => setFloatingToast(null)}
      />
    </>
  );
};
