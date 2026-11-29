/**
 * [역할] 거래 등록 모달 내 수입(INCOME) 및 자산이동(TRANSFER) 전용 입력 섹션
 */

import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { ElmInp01, ElmSel01, ElmChk01 } from '../../../shared/ui';

/** [역할] 수입/자산이동 등록 폼 섹션 Props */
export interface LedgerTxIncomeTransferSectionProps {
  mode: 'INCOME' | 'TRANSFER';
  newTxTitle: string;
  setNewTxTitle: (v: string) => void;
  newTxAmount: string;
  setNewTxAmount: (v: string) => void;
  incomeSource: string;
  setIncomeSource: (v: string) => void;
  incomeAccount: string;
  setIncomeAccount: (v: string) => void;
  incomeIsFixedRule: boolean;
  setIncomeIsFixedRule: (v: boolean) => void;
  transferFrom: string;
  setTransferFrom: (v: string) => void;
  transferTo: string;
  setTransferTo: (v: string) => void;
  transferReason: string;
  setTransferReason: (v: string) => void;
}

/** [역할] 거래 등록 모달 - 수입/자산이동 전용 입력 섹션 컴포넌트 */
export const LedgerTxIncomeTransferSection: React.FC<LedgerTxIncomeTransferSectionProps> = ({
  mode: newTxType,
  newTxTitle,
  setNewTxTitle,
  newTxAmount,
  setNewTxAmount,
  incomeSource,
  setIncomeSource,
  incomeAccount,
  setIncomeAccount,
  incomeIsFixedRule,
  setIncomeIsFixedRule,
  transferFrom,
  setTransferFrom,
  transferTo,
  setTransferTo,
  transferReason,
  setTransferReason,
}) => {
  return (
    <>
          {newTxType === 'INCOME' && (
            <div className="space-y-3 animate-in fade-in duration-200">
              <ElmInp01
                label="수입 항목명"
                value={newTxTitle}
                onChange={setNewTxTitle}
                placeholder="예: 10월 정기 급여 입금"
              />
              <div className="grid grid-cols-2 gap-3">
                <ElmInp01
                  label="입금 금액 (원)"
                  value={newTxAmount}
                  onChange={setNewTxAmount}
                  placeholder="예: 4200000"
                />
                <ElmSel01
                  label="수입 분류"
                  value={incomeSource}
                  onChange={setIncomeSource}
                  options={[
                    { value: '급여/상여', label: '💼 급여 / 상여금' },
                    { value: '용돈/지원금', label: '🎁 용돈 / 회비입금' },
                    { value: '사업/부업', label: '📈 사업 / 프리랜서' },
                    { value: '금융이자', label: '🏦 이자 / 배당 소득' },
                    { value: '중고거래/기타', label: '📦 당근 / 중고판매' },
                  ]}
                />
              </div>
              <ElmSel01
                label="입금 계좌 / 자산"
                value={incomeAccount}
                onChange={setIncomeAccount}
                options={[
                  { value: '국민 주거래 급여통장', label: 'KB국민 주거래 급여통장' },
                  { value: '신한 생활비통장', label: '신한 생활비 전용통장' },
                  { value: '카카오 비상금통장', label: '카카오뱅크 세이프박스' },
                  { value: '현금 보유', label: '현금 보유' },
                ]}
              />
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1.5">
                <ElmChk01
                  checked={incomeIsFixedRule}
                  onChange={setIncomeIsFixedRule}
                  label="매월 정기 고정수입으로 규칙 동시 등록"
                />
                <p className="text-[10px] text-emerald-800 dark:text-emerald-300 pl-6">
                  체크 시 고정수입내역에 자동 등록되어 매월 입금 예정 알림과 자동 귀속이 활성화됩니다.
                </p>
              </div>
            </div>
          )}

          {/* 자산이동 전용 입력 양식 */}
          {newTxType === 'TRANSFER' && (
            <div className="space-y-3 animate-in fade-in duration-200">
              <ElmInp01
                label="이동 적요 / 제목"
                value={newTxTitle}
                onChange={setNewTxTitle}
                placeholder="예: 가족 모임 통장으로 10월 생활비 이체"
              />
              <ElmInp01
                label="이체 금액 (원)"
                value={newTxAmount}
                onChange={setNewTxAmount}
                placeholder="예: 500000"
              />
              <div className="grid grid-cols-2 gap-3">
                <ElmSel01
                  label="출금처 (From)"
                  value={transferFrom}
                  onChange={setTransferFrom}
                  options={[
                    { value: '개인 가계부 (국민 주거래)', label: '개인 가계부 (국민)' },
                    { value: '신한 생활비통장', label: '신한 생활비통장' },
                    { value: '모아머니 잔액', label: '모아머니 잔액' },
                  ]}
                />
                <ElmSel01
                  label="입금처 (To)"
                  value={transferTo}
                  onChange={setTransferTo}
                  options={[
                    { value: '가족 모임 가계부 (신한)', label: '가족 모임 가계부' },
                    { value: '자녀 용돈 통장', label: '자녀 용돈 통장' },
                    { value: '청약 저축 계좌', label: '주택청약 저축' },
                    { value: '모아머니 잔액', label: '모아머니 충전' },
                  ]}
                />
              </div>
              <ElmSel01
                label="이동 사유 / 목적"
                value={transferReason}
                onChange={setTransferReason}
                options={[
                  { value: '가족 생활비 분담', label: '가족 생활비 분담' },
                  { value: '모임 정산 대납 상계', label: '모임 정산 대납 상계' },
                  { value: '목돈 저축/투자', label: '목돈 저축 / 투자금 이동' },
                  { value: '자녀 용돈 지급', label: '자녀 용돈 지급' },
                ]}
              />
              <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-[11px] text-purple-900 dark:text-purple-300 space-y-1">
                <div className="font-extrabold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-purple-600" />
                  <span>모아보고 금전관리 3대 원칙 자동 적용</span>
                </div>
                <p className="text-[10px] text-purple-700 dark:text-purple-300 leading-relaxed">
                  자산이동(TRANSFER)은 순수 생활비 지출/수입 집계에서 제외되며, 1:1 자기참조 페어링(`related_transfer_id`)으로 등록되어 양쪽 장부 간 이중계상을 원천 차단합니다.
                </p>
              </div>
            </div>
          )}

    </>
  );
};
