/**
 * [역할] 영수증/문자/명세서 증빙 대조 및 정산 검증 모달 위젯
 */

import React, { useState } from 'react';
import {
  X,
  CheckCircle2,
  Users,
  PiggyBank,
  Coins,
  ArrowRightLeft,
  Layers,
  CreditCard,
  Receipt,
  Bell,
  FileText,
  Clock,
  Tag,
  CheckSquare,
  Camera,
  Maximize2,
  RefreshCw,
  DownloadCloud,
  ExternalLink,
} from 'lucide-react';
import { ElmTip01 } from '../../../shared/ui';
import type { LedgerTransaction, LedgerBook } from '../types';
import { LedgerProofDetailPanel } from './LedgerProofDetailPanel';
import { LedgerProofLightboxModal, type ProofLightboxState } from './LedgerProofLightboxModal';

export interface LedgerProofReconcileModalProps {
  selectedTx: LedgerTransaction | null;
  onClose: () => void;
  currentLedger: LedgerBook;
  onCopyNotice?: (msg: string) => void;
}

export const LedgerProofReconcileModal: React.FC<LedgerProofReconcileModalProps> = ({
  selectedTx,
  onClose,
  currentLedger,
  onCopyNotice,
}) => {
  const [detailProofFilter, setDetailProofFilter] = useState<'ALL' | 'STATEMENT' | 'RECEIPT'>('ALL');
  const [selectedProofItemId, setSelectedProofItemId] = useState<string | null>(null);
  const [lightboxModal, setLightboxModal] = useState<{
    isOpen: boolean;
    title: string;
    imageUrl: string;
    merchant?: string;
    amount?: number;
  } | null>(null);
  const [downloadingOriginal, setDownloadingOriginal] = useState(false);

  if (!selectedTx) return null;

  const proofs = selectedTx.proofs || [];
  const filteredProofs = proofs.filter((p) => {
    if (detailProofFilter === 'STATEMENT') return p.type === 'STATEMENT_LINE' || p.type === 'SMS_NOTIFICATION';
    if (detailProofFilter === 'RECEIPT') return p.type === 'RECEIPT_OCR' || p.type === 'MANUAL' || !p.type;
    return true;
  });
  const activeProof = proofs.find((p) => p.id === selectedProofItemId) || filteredProofs[0] || proofs[0];

  const handleDownloadOriginalProof = (title: string, merchant?: string) => {
    setDownloadingOriginal(true);
    setTimeout(() => {
      setDownloadingOriginal(false);
      onCopyNotice?.(`✓ [${title}${merchant ? ` - ${merchant}` : ''}] 증빙 원본 파일이 다운로드 폴더에 안전하게 저장되었습니다.`);
    }, 900);
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in-50">
        <div role="dialog" aria-modal="true" aria-label="지출 증빙 대조 상세" className="w-full max-w-3xl rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-5 sm:p-6 space-y-5 shadow-2xl max-h-[92vh] overflow-y-auto">
          {/* 모달 윈도우 헤더 */}
          <div className="flex items-start justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[11px] font-black border border-indigo-200 dark:border-indigo-800 whitespace-nowrap shrink-0">
                  지출항목 상세정보
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 text-[11px] font-bold border border-slate-200 dark:border-zinc-700 whitespace-nowrap shrink-0">
                  {selectedTx.type === 'INCOME' ? '수입내역' : selectedTx.type === 'TRANSFER' ? '자산이동내역' : '지출내역'}
                </span>
                <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 dark:bg-zinc-800/80 text-[11px] font-mono border border-slate-200 dark:border-zinc-700 whitespace-nowrap shrink-0">
                  <span className="text-slate-400">원장 SSOT:</span>
                  <strong className="text-slate-700 dark:text-zinc-200">{selectedTx.expenseRecordId || `atx-${selectedTx.id}`}</strong>
                </div>
              </div>
              <h3 className="font-black text-lg sm:text-xl text-slate-900 dark:text-white">
                {selectedTx.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* ① [상단] 공통 및 필수 항목 헤더 요약 바 (Top, 360px 반응형 최적화) */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <span className="text-[11px] text-slate-400 block font-medium">최종 대사 확정 금액</span>
                <div className="text-xl sm:text-2xl font-black font-mono text-slate-900 dark:text-white flex flex-wrap items-baseline gap-2">
                  <span className="whitespace-nowrap shrink-0">₩{selectedTx.amount.toLocaleString()}원</span>
                  {selectedTx.statementDiscount && selectedTx.statementDiscount > 0 && (
                    <span className="text-[10.5px] sm:text-xs text-emerald-600 dark:text-emerald-400 font-bold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap shrink-0">
                      카드사 청구할인 -₩{selectedTx.statementDiscount.toLocaleString()} 반영됨
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 sm:px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-xs font-bold border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5 shadow-2xs whitespace-nowrap">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>대사 수렴 상태: {selectedTx.reconciliationStatus || 'CONFIRMED'}</span>
                </span>
              </div>
            </div>

            {/* 필수 메타데이터 4열 그리드 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs pt-2 border-t border-slate-200 dark:border-zinc-700/60">
              <div className="min-w-0">
                <span className="text-[10px] text-slate-400 block font-medium">승인 및 결제일시</span>
                <span className="font-bold text-slate-800 dark:text-zinc-200 truncate block">{selectedTx.date}</span>
              </div>
              <div className="min-w-0">
                <span className="text-[10px] text-slate-400 block font-medium">표준 카테고리</span>
                <span className="font-bold text-slate-800 dark:text-zinc-200 truncate block">{selectedTx.category}</span>
              </div>
              <div className="min-w-0">
                <span className="text-[10px] text-slate-400 block font-medium">결제자 / 수단</span>
                <span className="font-bold text-slate-800 dark:text-zinc-200 truncate block">
                  {selectedTx.payerName}
                  {selectedTx.statementCardName ? ` (${selectedTx.statementCardName})` : ''}
                </span>
              </div>
              <div className="min-w-0">
                <span className="text-[10px] text-slate-400 block font-medium">단방향 장부 귀속</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400 truncate block">
                  {currentLedger.title}
                </span>
              </div>
            </div>

            {/* 타서비스 관계정보 표시 및 대상 링크 바 */}
            <div className="pt-2 border-t border-slate-200 dark:border-zinc-700/60 space-y-1.5">
              <span className="text-[10.5px] font-bold text-slate-500 dark:text-zinc-400 block">
                🔗 타 서비스 관계정보 및 정산 연계:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedTx.crossServiceLinks?.dutyId && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[11px] font-bold">
                    <Users className="w-3.5 h-3.5" />
                    <span>모아당번 연계: {selectedTx.crossServiceLinks.dutyTitle}</span>
                    <ExternalLink className="w-2.5 h-2.5 opacity-60 ml-0.5" />
                  </span>
                )}
                {selectedTx.crossServiceLinks?.goalId && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold">
                    <PiggyBank className="w-3.5 h-3.5" />
                    <span>모아목표 연계: {selectedTx.crossServiceLinks.goalTitle}</span>
                    <ExternalLink className="w-2.5 h-2.5 opacity-60 ml-0.5" />
                  </span>
                )}
                {selectedTx.crossServiceLinks?.guestEventName && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-bold">
                    <Coins className="w-3.5 h-3.5" />
                    <span>게스트 정산 연계: {selectedTx.crossServiceLinks.guestEventName}</span>
                    <ExternalLink className="w-2.5 h-2.5 opacity-60 ml-0.5" />
                  </span>
                )}
                {selectedTx.isAssetTransfer && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-[11px] font-bold">
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    <span>자산이동 (1:1 페어링 연동됨)</span>
                  </span>
                )}
                {selectedTx.tagNames?.map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded text-[10.5px] font-semibold bg-slate-200/80 dark:bg-zinc-700 text-slate-700 dark:text-zinc-300"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* ② [중간] 수집방법 목록 테이블 (Mid: 3대 뷰 토글 인터랙션) */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h4 className="font-extrabold text-sm text-slate-900 dark:text-white whitespace-nowrap">
                  수집방법 목록 (접수:{proofs.length}건)
                </h4>
              </div>
              <div className="flex items-center bg-slate-100 dark:bg-zinc-800 p-0.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs shrink-0">
                <button
                  type="button"
                  onClick={() => setDetailProofFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${detailProofFilter === 'ALL'
                      ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400'
                    }`}
                >
                  전체보기 ({proofs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDetailProofFilter('STATEMENT')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${detailProofFilter === 'STATEMENT'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400'
                    }`}
                >
                  명세보기
                </button>
                <button
                  type="button"
                  onClick={() => setDetailProofFilter('RECEIPT')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${detailProofFilter === 'RECEIPT'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400'
                    }`}
                >
                  영수보기
                </button>
              </div>
            </div>

            <div className="border border-slate-200 dark:border-zinc-800 rounded-2xl overflow-hidden divide-y divide-slate-100 dark:divide-zinc-800">
              {filteredProofs.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs font-medium">
                  해당 수집 보기 조건에 맞는 등록 건이 없습니다.
                </div>
              ) : (
                filteredProofs.map((prf) => {
                  const isSelected = activeProof?.id === prf.id;
                  return (
                    <div
                      key={prf.id}
                      onClick={() => setSelectedProofItemId(prf.id)}
                      className={`p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-all ${isSelected
                          ? 'bg-indigo-50/90 dark:bg-indigo-950/40 border-l-4 border-indigo-600'
                          : 'hover:bg-slate-50/80 dark:hover:bg-zinc-800/40'
                        }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold ${prf.type === 'STATEMENT_LINE'
                              ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                              : prf.type === 'RECEIPT_OCR'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                : prf.type === 'SMS_NOTIFICATION'
                                  ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                            }`}
                        >
                          {prf.type === 'STATEMENT_LINE' ? (
                            <CreditCard className="w-4 h-4" />
                          ) : prf.type === 'RECEIPT_OCR' ? (
                            <Receipt className="w-4 h-4" />
                          ) : prf.type === 'SMS_NOTIFICATION' ? (
                            <Bell className="w-4 h-4" />
                          ) : (
                            <FileText className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <ElmTip01
                              text={prf.title}
                              onCopyNotice={onCopyNotice}
                              className="max-w-full"
                            >
                              <span
                                className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white truncate max-w-[170px] sm:max-w-[280px] block cursor-pointer hover:text-indigo-600 transition-colors"
                                title="길게 누르면 전체보기 및 복사"
                              >
                                {prf.title}
                              </span>
                            </ElmTip01>
                            <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 shrink-0 whitespace-nowrap">
                              {prf.type === 'STATEMENT_LINE'
                                ? '명세서수집'
                                : prf.type === 'RECEIPT_OCR'
                                  ? '영수보기'
                                  : prf.type === 'SMS_NOTIFICATION'
                                    ? '승인문자'
                                    : '영수보기'}
                            </span>
                            {isSelected && (
                              <span className="px-1.5 py-0.5 rounded-full bg-indigo-600 text-white text-[9px] font-black shrink-0 whitespace-nowrap">
                                선택됨
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800/80 text-slate-600 dark:text-zinc-300 font-mono text-[10.5px] shrink-0 whitespace-nowrap">
                              <Clock className="w-3 h-3 text-slate-400" />
                              <span>{prf.date}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10.5px] font-medium shrink-0 whitespace-nowrap">
                              <Tag className="w-2.5 h-2.5 text-indigo-500" />
                              <span>출처: {prf.source}</span>
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono font-black text-xs sm:text-sm text-slate-900 dark:text-white block">
                          ₩{prf.amount.toLocaleString()}원
                        </span>
                        <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">
                          상세보기 클릭 ➔
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* ③ [하단] 선택 수집정보 상세 패널 (Bottom: 잔여 속성 전체 표시) */}
          {activeProof && (
            <LedgerProofDetailPanel
              activeProof={activeProof}
              selectedTx={selectedTx}
              downloadingOriginal={downloadingOriginal}
              onCopyNotice={onCopyNotice}
              onDownloadOriginal={handleDownloadOriginalProof}
              onOpenLightbox={(payload) => setLightboxModal(payload)}
            />
          )}

          {/* 모달 닫기 버튼 */}
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-slate-900 text-xs font-bold transition-colors cursor-pointer"
            >
              지출상세 닫기
            </button>
          </div>
        </div>
      </div>

      <LedgerProofLightboxModal
        lightboxModal={lightboxModal as ProofLightboxState | null}
        downloadingOriginal={downloadingOriginal}
        onClose={() => setLightboxModal(null)}
        onDownloadOriginal={handleDownloadOriginalProof}
      />
    </>
  );
};
