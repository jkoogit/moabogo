/**
 * [역할] 거래 등록 모달 내 지출(EXPENSE) 전용 OCR 영수증 및 결제 수단 입력 섹션
 */

import React from 'react';
import { Receipt, Camera, RefreshCw } from 'lucide-react';
import { ElmInp01, ElmSel01, ElmChk01, ElmSld03 } from '../../../shared/ui';
import { SAMPLE_RECEIPTS } from '../types';

/** [역할] 지출 등록 폼 섹션 Props */
export interface LedgerTxExpenseSectionProps {
  newTxTitle: string;
  setNewTxTitle: (v: string) => void;
  newTxAmount: string;
  setNewTxAmount: (v: string) => void;
  expensePayMethod: '신용카드' | '체크카드' | '계좌이체' | '현금' | '페이결제';
  setExpensePayMethod: (v: '신용카드' | '체크카드' | '계좌이체' | '현금' | '페이결제') => void;
  expenseCard: string;
  setExpenseCard: (v: string) => void;
  expenseInstallment: string;
  setExpenseInstallment: (v: string) => void;
  expenseCategory: string;
  setExpenseCategory: (v: string) => void;
  expenseAttachProof: boolean;
  setExpenseAttachProof: (v: boolean) => void;
  ocrScanning: boolean;
  ocrScanResult: (typeof SAMPLE_RECEIPTS)[0] | null;
  setOcrScanResult: (v: (typeof SAMPLE_RECEIPTS)[0] | null) => void;
  onApplyOcrSample: (sample: (typeof SAMPLE_RECEIPTS)[0]) => void;
  onSimulateOcrUpload: (fileName: string) => void;
}

/** [역할] 거래 등록 모달 - 지출 전용 입력 섹션 컴포넌트 */
export const LedgerTxExpenseSection: React.FC<LedgerTxExpenseSectionProps> = ({
  newTxTitle,
  setNewTxTitle,
  newTxAmount,
  setNewTxAmount,
  expensePayMethod,
  setExpensePayMethod,
  expenseCard,
  setExpenseCard,
  expenseInstallment,
  setExpenseInstallment,
  expenseCategory,
  setExpenseCategory,
  expenseAttachProof,
  setExpenseAttachProof,
  ocrScanning,
  ocrScanResult,
  setOcrScanResult,
  onApplyOcrSample: handleApplyOcrSample,
  onSimulateOcrUpload: handleSimulateOcrUpload,
}) => {
  return (
    <>
            <div className="space-y-3 animate-in fade-in duration-200">
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-50 via-teal-50/60 to-slate-50 dark:from-emerald-950/40 dark:via-teal-950/30 dark:to-zinc-900 border border-emerald-200 dark:border-emerald-800/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-2xs">
                      <Receipt className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-extrabold text-xs text-emerald-950 dark:text-emerald-100 flex items-center gap-1.5">
                        <span>영수증 사진 촬영 / OCR 파일 첨부</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-emerald-200 dark:bg-emerald-800 text-emerald-900 dark:text-emerald-100 font-bold">
                          자동 입력
                        </span>
                      </span>
                      <p className="text-[10.5px] text-emerald-800/80 dark:text-emerald-300">
                        영수증을 첨부하면 상호명, 결제금액, 카테고리가 입력란에 자동으로 매핑됩니다.
                      </p>
                    </div>
                  </div>
                  {expenseAttachProof && (
                    <button
                      type="button"
                      onClick={() => {
                        setExpenseAttachProof(false);
                        setOcrScanResult(null);
                      }}
                      className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      첨부 취소
                    </button>
                  )}
                </div>

                {ocrScanning ? (
                  <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-emerald-300 dark:border-emerald-700 flex items-center gap-3">
                    <RefreshCw className="w-4 h-4 text-emerald-600 animate-spin" />
                    <div className="text-xs">
                      <span className="font-bold text-emerald-900 dark:text-emerald-100 block">
                        EasyOCR 영수증 광학 인식 및 항목 파싱 중...
                      </span>
                      <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                        가맹점 상호, 결제금액, 세액을 추출하여 아래 입력 양식에 매핑하고 있습니다.
                      </span>
                    </div>
                  </div>
                ) : ocrScanResult ? (
                  <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-emerald-300 dark:border-emerald-700 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-black text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <span>✓ {ocrScanResult.merchant}</span>
                        <span className="font-mono text-slate-900 dark:text-white font-extrabold">
                          ({ocrScanResult.amountStr})
                        </span>
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold">
                        자동 매핑 완료
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 flex items-center justify-between">
                      <span>{ocrScanResult.fileName} ({ocrScanResult.category})</span>
                      <span>{ocrScanResult.cardName} 결제</span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold cursor-pointer shadow-2xs transition-all">
                        <Camera className="w-3.5 h-3.5" />
                        <span>영수증 촬영 / 파일 첨부</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            handleSimulateOcrUpload(file?.name || 'receipt_camera_photo.jpg');
                          }}
                        />
                      </label>
                      <span className="text-[11px] text-slate-400">또는 샘플 원클릭 인식:</span>
                    </div>
                    <ElmSld03
                      showNavButtons={false}
                      className="w-full"
                      innerClassName="items-center gap-1.5 pb-0.5 flex-nowrap"
                    >
                      {SAMPLE_RECEIPTS.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => handleApplyOcrSample(s)}
                          className="shrink-0 px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-slate-700 dark:text-zinc-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                          title={`${s.merchant} 영수증 자동 인식 시뮬레이션`}
                        >
                          <span>{s.icon}</span>
                          <span>{s.merchant}</span>
                          <span className="font-mono text-emerald-600 dark:text-emerald-400 font-extrabold">
                            {s.amountStr}
                          </span>
                        </button>
                      ))}
                    </ElmSld03>
                  </div>
                )}
              </div>

              <ElmInp01
                label="지출 항목명"
                value={newTxTitle}
                onChange={setNewTxTitle}
                placeholder="예: 주말 이마트 식료품 장보기"
              />

              <div className="grid grid-cols-2 gap-3">
                <ElmInp01
                  label="결제 금액 (원)"
                  value={newTxAmount}
                  onChange={setNewTxAmount}
                  placeholder="예: 58000"
                />
                <ElmSel01
                  label="결제 수단"
                  value={expensePayMethod}
                  onChange={(v) =>
                    setExpensePayMethod(v as '신용카드' | '체크카드' | '계좌이체' | '현금' | '페이결제')
                  }
                  options={[
                    { value: '신용카드', label: '💳 신용카드' },
                    { value: '체크카드', label: '💳 체크카드' },
                    { value: '계좌이체', label: '🏦 계좌이체' },
                    { value: '현금', label: '💵 현금' },
                    { value: '페이결제', label: '📱 간편결제(네이버/카카오)' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <ElmSel01
                  label="카드사 / 금융기관"
                  value={expenseCard}
                  onChange={setExpenseCard}
                  options={[
                    { value: '우리카드', label: '우리카드' },
                    { value: '현대카드', label: '현대카드' },
                    { value: 'KB국민카드', label: 'KB국민카드' },
                    { value: '신한카드', label: '신한카드' },
                    { value: '삼성카드', label: '삼성카드' },
                    { value: 'NH농협카드', label: 'NH농협카드' },
                    { value: '기타/직접입력', label: '기타' },
                  ]}
                />
                <ElmSel01
                  label="할부 구분"
                  value={expenseInstallment}
                  onChange={setExpenseInstallment}
                  options={[
                    { value: '일시불', label: '일시불' },
                    { value: '2개월', label: '2개월 무이자' },
                    { value: '3개월', label: '3개월 분납' },
                    { value: '6개월', label: '6개월' },
                    { value: '12개월', label: '12개월' },
                  ]}
                />
              </div>

              <ElmSel01
                label="지출 카테고리"
                value={expenseCategory}
                onChange={setExpenseCategory}
                options={[
                  { value: '식음료/외식', label: '☕ 외식/식음료' },
                  { value: '식료품/마트', label: '🛒 식료품/마트' },
                  { value: '주거/통신', label: '🏠 주거/관리비/통신' },
                  { value: '교통/차량', label: '🚗 교통/유류비' },
                  { value: '의료/건강', label: '💊 의료/약국' },
                  { value: '쇼핑/생활', label: '🛍️ 쇼핑/생활용품' },
                  { value: '문화/취미', label: '🎬 문화/취미' },
                ]}
              />

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/80 space-y-1.5">
                <ElmChk01
                  checked={expenseAttachProof}
                  onChange={setExpenseAttachProof}
                  label="영수증 결제 증빙 첨부 (멀티 증빙 체인 자동 생성)"
                />
                <p className="text-[10px] text-slate-500 dark:text-zinc-400 pl-6">
                  체크 시 단일 지출 3단 뷰어에 수기/영수증 증빙이 체이닝되어 명세서 대사를 지원합니다.
                </p>
              </div>
            </div>
    </>
  );
};
