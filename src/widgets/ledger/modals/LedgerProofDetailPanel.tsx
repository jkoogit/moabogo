/**
 * [역할] 선택된 거래 증빙(명세서·영수증 OCR·수기/SMS) 상세 내역 및 썸네일 미리보기 패널
 */

import React from 'react';
import {
  Tag,
  CheckSquare,
  Receipt,
  Camera,
  Maximize2,
  RefreshCw,
  DownloadCloud,
} from 'lucide-react';
import { ElmTip01 } from '../../../shared/ui';
import type { ExpenseProofItem, LedgerTransaction } from '../types';

/** [역할] 증빙 상세 패널 Props */
export interface LedgerProofDetailPanelProps {
  /** [선택된 증빙 항목] */
  activeProof: ExpenseProofItem;
  /** [선택된 거래 원장] */
  selectedTx: LedgerTransaction;
  /** [원본 다운로드 진행 여부] */
  downloadingOriginal: boolean;
  /** [복사 알림 콜백] */
  onCopyNotice?: (msg: string) => void;
  /** [원본 다운로드 실행] */
  onDownloadOriginal: (title: string, merchant?: string) => void;
  /** [라이트박스 열기] */
  onOpenLightbox: (payload: {
    isOpen: boolean;
    title: string;
    imageUrl: string;
    merchant?: string;
    amount?: number;
  }) => void;
}

/** [역할] 증빙 상세 정보 및 미리보기 카드 패널 컴포넌트 */
export const LedgerProofDetailPanel: React.FC<LedgerProofDetailPanelProps> = ({
  activeProof,
  selectedTx,
  downloadingOriginal,
  onCopyNotice,
  onDownloadOriginal,
  onOpenLightbox,
}) => {
  const handleDownloadOriginalProof = onDownloadOriginal;
  const setLightboxModal = onOpenLightbox;
  return (
    <>
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-zinc-800/80 border border-indigo-200 dark:border-indigo-900/60 space-y-4 animate-in fade-in-50">
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 dark:border-zinc-700/60 pb-3">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-indigo-600 text-white text-xs font-black shadow-2xs shrink-0 whitespace-nowrap">
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>선택 수집 상세</span>
                  </span>
                  <ElmTip01
                    text={activeProof.title}
                    onCopyNotice={onCopyNotice}
                    className="max-w-full"
                  >
                    <span
                      className="font-extrabold text-xs sm:text-sm text-indigo-950 dark:text-indigo-100 truncate max-w-[200px] sm:max-w-[320px] block cursor-pointer hover:underline"
                      title="길게 누르면 전체보기 및 복사"
                    >
                      {activeProof.title}
                    </span>
                  </ElmTip01>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 ml-auto sm:ml-0">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-mono font-bold whitespace-nowrap">
                    <Tag className="w-3 h-3 text-slate-400" />
                    <span>수집출처: {activeProof.source}</span>
                  </span>
                </div>
              </div>

              {/* 1) 명세서 수집 항목인 경우 */}
              {activeProof.type === 'STATEMENT_LINE' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 space-y-1">
                      <span className="text-[10.5px] text-slate-400 block">카드사 및 카드명</span>
                      <span className="font-black text-slate-800 dark:text-zinc-100">
                        {activeProof.cardName || selectedTx.statementCardName || '우리카드'}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 space-y-1">
                      <span className="text-[10.5px] text-slate-400 block">카드 승인번호</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-zinc-100">
                        {activeProof.approvalNo || '83921028'}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 space-y-1">
                      <span className="text-[10.5px] text-slate-400 block">할부 회차</span>
                      <span className="font-bold text-slate-800 dark:text-zinc-100">
                        {activeProof.installmentMonths || '일시불'}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 space-y-1">
                      <span className="text-[10.5px] text-slate-400 block">청구할인 혜택</span>
                      <span className="font-bold text-emerald-600 font-mono">
                        -₩{(activeProof.statementDiscount || selectedTx.statementDiscount || 1000).toLocaleString()}원
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 space-y-1">
                      <span className="text-[10.5px] text-slate-400 block">결제예정일</span>
                      <span className="font-bold text-slate-800 dark:text-zinc-100">
                        {activeProof.paymentDueDate || '2026년 10월 23일'}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 space-y-1">
                      <span className="text-[10.5px] text-slate-400 block">결제 출금계좌</span>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-bold text-slate-800 dark:text-zinc-200 whitespace-nowrap">우리은행</span>
                        <span className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 text-[11px] whitespace-nowrap">(1002-***-918231)</span>
                      </div>
                    </div>
                  </div>
                  {activeProof.details && (
                    <div className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900 text-xs space-y-1">
                      <span className="font-bold text-indigo-900 dark:text-indigo-200 text-[11px] block">
                        📌 명세서 매핑 특이사항 및 골든 레코드 메모:
                      </span>
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-zinc-300 text-[11px]">
                        {activeProof.details.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* 2) 영수증 OCR 수집 항목인 경우 */}
              {activeProof.type === 'RECEIPT_OCR' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700">
                      <span className="text-[10px] text-slate-400 block">사업자등록번호</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-zinc-200">
                        {activeProof.businessNumber || '201-81-29182'}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700">
                      <span className="text-[10px] text-slate-400 block">대표자명 / 상호</span>
                      <span className="font-bold text-slate-800 dark:text-zinc-200">
                        {activeProof.ceoName || '이진우'} (스타벅스)
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700">
                      <span className="text-[10px] text-slate-400 block">부가세 분리</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-zinc-200">
                        세액 ₩{(activeProof.taxAmount || 745).toLocaleString()}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700">
                      <span className="text-[10px] text-slate-400 block">현금영수증 식별</span>
                      <span className="font-mono text-slate-700 dark:text-zinc-300">
                        {activeProof.cashReceiptNo || '010-****-9182'}
                      </span>
                    </div>
                  </div>

                  {/* 세부 품목 리스트 */}
                  <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 space-y-2">
                    <span className="font-bold text-slate-800 dark:text-zinc-200 text-xs block flex items-center gap-1.5">
                      <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                      <span>영수증 품목별 단가 및 수량 파싱 내역 (Itemized Lines)</span>
                    </span>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-zinc-800 text-[10.5px] text-slate-400 font-semibold border-b border-slate-100 dark:border-zinc-700">
                          <tr>
                            <th className="p-2">품목명</th>
                            <th className="p-2 text-center">수량</th>
                            <th className="p-2 text-right">단가</th>
                            <th className="p-2 text-right">금액</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                          {(activeProof.itemsList || [
                            { name: '아메리카노 T', qty: 1, unitPrice: 4500, totalPrice: 4500 },
                            { name: '바닐라 라떼 G', qty: 1, unitPrice: 5500, totalPrice: 5500 },
                            { name: '개인컵 친환경 할인', qty: 1, unitPrice: -1800, totalPrice: -1800 },
                          ]).map((item, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-zinc-800/30">
                              <td className="p-2 font-medium text-slate-800 dark:text-zinc-200">{item.name}</td>
                              <td className="p-2 text-center font-mono">{item.qty}</td>
                              <td className="p-2 text-right font-mono text-slate-500">
                                ₩{item.unitPrice.toLocaleString()}
                              </td>
                              <td className={`p-2 text-right font-mono font-bold ${item.totalPrice < 0 ? 'text-emerald-600' : 'text-slate-900 dark:text-white'
                                }`}>
                                ₩{item.totalPrice.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 3) 수기 / 문자 등록 항목인 경우 */}
              {(activeProof.type === 'MANUAL' || activeProof.type === 'SMS_NOTIFICATION') && (
                <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-xs space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800 dark:text-zinc-200">
                      {activeProof.type === 'MANUAL' ? '수기 등록 상세 메모' : '카드 승인 SMS 전문'}
                    </span>
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-zinc-300 text-[11px]">
                    {activeProof.details?.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 증빙 이미지 미리보기 & 온디맨드 다운로드 */}
              <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 dark:text-white">
                    <Camera className="w-3.5 h-3.5 text-indigo-600" />
                    <span>증빙 이미지 미리보기</span>
                    <span className="text-[10.5px] text-slate-400 font-normal">
                      (썸네일 클릭 시 확대 조회)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadOriginalProof(
                        activeProof.title,
                        activeProof.merchant || activeProof.cardName
                      )
                    }
                    disabled={downloadingOriginal}
                    className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
                  >
                    {downloadingOriginal ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>다운로드 중...</span>
                      </>
                    ) : (
                      <>
                        <DownloadCloud className="w-3.5 h-3.5" />
                        <span>원본 다운로드</span>
                      </>
                    )}
                  </button>
                </div>
                {/* 썸네일 카드 */}
                <div
                  onClick={() =>
                    setLightboxModal({
                      isOpen: true,
                      title: activeProof.title,
                      imageUrl:
                        activeProof.receiptImageUrl ||
                        'https://images.unsplash.com/photo-1554415707-9e4466bfe0dc?auto=format&fit=crop&w=1200&q=80',
                      merchant: activeProof.merchant || activeProof.cardName,
                      amount: activeProof.amount,
                    })
                  }
                  className="group relative w-full sm:w-64 h-36 rounded-xl overflow-hidden border border-slate-200 dark:border-zinc-700 cursor-pointer bg-slate-100 dark:bg-zinc-800 flex items-center justify-center transition-all hover:ring-2 hover:ring-indigo-500/50"
                >
                  <img
                    src={
                      activeProof.receiptImageUrl ||
                      'https://images.unsplash.com/photo-1554415707-9e4466bfe0dc?auto=format&fit=crop&w=400&q=75'
                    }
                    alt={activeProof.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white gap-1">
                    <Maximize2 className="w-5 h-5" />
                    <span className="text-[11px] font-bold">전체화면으로 조회</span>
                  </div>
                  <div className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-black/70 text-white font-mono text-[9px] font-bold">
                    썸네일 캐시
                  </div>
                </div>
              </div>
            </div>
    </>
  );
};
