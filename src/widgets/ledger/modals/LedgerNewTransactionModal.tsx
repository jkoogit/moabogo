/**
 * [역할] 단건 지출/수입/이체 거래 등록 및 영수증 증빙 모달 위젯
 */

import React, { useState, useEffect } from 'react';
import {
  TrendingDown,
  TrendingUp,
  ArrowRightLeft,
  X,
  Receipt,
  Camera,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { ElmInp01 } from '../../../shared/ui';
import { LedgerTxExpenseSection } from './LedgerTxExpenseSection';
import { LedgerTxIncomeTransferSection } from './LedgerTxIncomeTransferSection';
import { SAMPLE_RECEIPTS } from '../types';
import type {
  LedgerBook,
  LedgerTransaction,
  FixedIncomeRule,
  ExpenseProofItem,
} from '../types';

export interface LedgerNewTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentLedger: LedgerBook;
  initialType?: 'EXPENSE' | 'INCOME' | 'TRANSFER';
  onAddTransaction: (transaction: LedgerTransaction) => void;
  onAddFixedIncomeRule?: (rule: FixedIncomeRule) => void;
  onNotice?: (msg: string) => void;
}

export const LedgerNewTransactionModal: React.FC<LedgerNewTransactionModalProps> = ({
  isOpen,
  onClose,
  currentLedger,
  initialType = 'EXPENSE',
  onAddTransaction,
  onAddFixedIncomeRule,
  onNotice,
}) => {
  const [newTxType, setNewTxType] = useState<'EXPENSE' | 'INCOME' | 'TRANSFER'>(initialType);
  const [newTxTitle, setNewTxTitle] = useState('');
  const [newTxAmount, setNewTxAmount] = useState('');
  const [newTxTags, setNewTxTags] = useState('');

  // 1) 지출 전용 독립 속성
  const [expensePayMethod, setExpensePayMethod] = useState<'신용카드' | '체크카드' | '계좌이체' | '현금' | '페이결제'>('신용카드');
  const [expenseCard, setExpenseCard] = useState('우리카드');
  const [expenseInstallment, setExpenseInstallment] = useState('일시불');
  const [expenseCategory, setExpenseCategory] = useState('식료품/마트');
  const [expenseAttachProof, setExpenseAttachProof] = useState(false);
  const [ocrScanning, setOcrScanning] = useState(false);
  const [ocrScanResult, setOcrScanResult] = useState<typeof SAMPLE_RECEIPTS[0] | null>(null);

  // 2) 수입 전용 독립 속성
  const [incomeSource, setIncomeSource] = useState('급여/상여');
  const [incomeAccount, setIncomeAccount] = useState('국민 주거래 급여통장');
  const [incomeIsFixedRule, setIncomeIsFixedRule] = useState(false);

  // 3) 자산이동 전용 독립 속성
  const [transferFrom, setTransferFrom] = useState('개인 가계부 (국민 주거래)');
  const [transferTo, setTransferTo] = useState('가족 모임 가계부 (신한)');
  const [transferReason, setTransferReason] = useState('가족 생활비 분담');

  useEffect(() => {
    if (isOpen) {
      setNewTxType(initialType);
    }
  }, [isOpen, initialType]);

  if (!isOpen) return null;

  const handleApplyOcrSample = (sample: typeof SAMPLE_RECEIPTS[0]) => {
    setOcrScanning(true);
    setTimeout(() => {
      setOcrScanning(false);
      setOcrScanResult(sample);
      setNewTxTitle(sample.merchant);
      setNewTxAmount(String(sample.amount));
      setExpenseCategory(sample.category);
      setExpenseCard(sample.cardName);
      setExpensePayMethod('신용카드');
      setExpenseInstallment('일시불');
      setExpenseAttachProof(true);
      setNewTxTags(`영수증인식, ${sample.category}`);
      onNotice?.(`✓ 영수증 OCR 분석 완료: "${sample.merchant}" (${sample.amountStr}) 정보가 자동 매핑되었습니다.`);
    }, 400);
  };

  const handleSimulateOcrUpload = (fileName: string) => {
    setOcrScanning(true);
    setTimeout(() => {
      setOcrScanning(false);
      const generatedSample = {
        id: `rc-custom-${Date.now()}`,
        icon: '🧾',
        merchant: '현대백화점 판교점',
        amount: 88000,
        amountStr: '88,000원',
        category: '쇼핑/생활',
        cardName: '현대카드',
        itemSummary: '의류 및 생활잡화 구매',
        fileName,
      };
      setOcrScanResult(generatedSample);
      setNewTxTitle(generatedSample.merchant);
      setNewTxAmount(String(generatedSample.amount));
      setExpenseCategory(generatedSample.category);
      setExpenseCard(generatedSample.cardName);
      setExpenseAttachProof(true);
      setNewTxTags('영수증첨부, 현대백화점');
      onNotice?.(`✓ "${fileName}" OCR 광학문자인식 완료: 상호명 및 결제금액이 자동 적용되었습니다.`);
    }, 500);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTxTitle.trim() || !newTxAmount) return;
    const amt = parseInt(newTxAmount.replace(/[^0-9]/g, '') || '0', 10);
    if (amt <= 0) return;

    const parsedTags = newTxTags
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter((t) => t.length > 0);

    const isTransfer = newTxType === 'TRANSFER';
    let finalCategory = expenseCategory;
    let finalNote = '';
    let finalCardName: string | undefined = undefined;
    let finalProofs: ExpenseProofItem[] = [];

    if (newTxType === 'EXPENSE') {
      finalCategory = expenseCategory;
      finalCardName = expensePayMethod === '신용카드' || expensePayMethod === '체크카드' ? expenseCard : undefined;
      finalNote = `[${expensePayMethod}] ${expenseCard || '일반'} · ${expenseInstallment}`;

      if (expenseAttachProof) {
        finalProofs = [
          {
            id: `prf-new-${Date.now()}`,
            title: ocrScanResult ? `[영수증OCR] ${ocrScanResult.merchant}` : `[수기증빙] ${newTxTitle.trim()} 영수증`,
            type: 'RECEIPT_OCR',
            amount: amt,
            date: new Date().toISOString().slice(0, 10),
            source: ocrScanResult ? 'EasyOCR 사진판독' : '모바일 업로드',
            merchant: ocrScanResult?.merchant || newTxTitle.trim(),
            receiptImageUrl:
              'https://images.unsplash.com/photo-1554415707-9e4466bfe0dc?auto=format&fit=crop&w=800&q=75',
            details: [
              `상호명: ${ocrScanResult?.merchant || newTxTitle.trim()}`,
              `결제수단: ${expensePayMethod}`,
              `카드사: ${expenseCard}`,
              `할부: ${expenseInstallment}`,
              ocrScanResult ? `영수증 파일: ${ocrScanResult.fileName}` : '모바일 영수증 촬영 증빙',
            ],
            rawFileName: ocrScanResult?.fileName || 'receipt_capture.jpg',
            businessNumber: '201-81-21515',
            ceoName: '강희석',
            supplyAmount: Math.round(amt / 1.1),
            taxAmount: Math.round(amt - amt / 1.1),
          },
        ];
      }
    } else if (newTxType === 'INCOME') {
      finalCategory = incomeSource;
      finalNote = `[입금계좌] ${incomeAccount}`;
      if (incomeIsFixedRule && onAddFixedIncomeRule) {
        const mappedCategory: '급여' | '배당금' | '이자' | '임대료' | '기타' =
          incomeSource.includes('급여') ? '급여' : incomeSource.includes('이자') ? '이자' : '기타';
        onAddFixedIncomeRule({
          id: `fix-${Date.now()}`,
          name: newTxTitle.trim(),
          amount: amt,
          dayOfMonth: new Date().getDate(),
          category: mappedCategory,
          targetLedgerTitle: currentLedger.title,
          targetLedgerId: currentLedger.id,
          notifyEnabled: true,
          account: incomeAccount,
        });
      }
    } else if (newTxType === 'TRANSFER') {
      finalCategory = '자산이동';
      finalNote = `[자산이동] ${transferFrom} ➔ ${transferTo} (${transferReason})`;
    }

    const newTx: LedgerTransaction = {
      id: `tx-${Date.now()}`,
      ledgerId: currentLedger.id,
      title: newTxTitle.trim(),
      type: newTxType,
      amount: amt,
      category: finalCategory,
      date: new Date().toISOString().slice(0, 10),
      payerName: '나(작성자)',
      note: finalNote,
      statementCardName: finalCardName,
      isAssetTransfer: isTransfer,
      relatedTransferId: isTransfer ? `rel-${Date.now()}` : undefined,
      reconciliationStatus: newTxType === 'EXPENSE' ? 'PENDING' : 'CONFIRMED',
      proofs: finalProofs,
      tagNames:
        parsedTags.length > 0
          ? parsedTags
          : isTransfer
          ? ['자산이동', transferReason]
          : newTxType === 'EXPENSE'
          ? ['지출', expensePayMethod]
          : ['수입', incomeSource],
    };

    onAddTransaction(newTx);
    setNewTxTitle('');
    setNewTxAmount('');
    setNewTxTags('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div role="dialog" aria-modal="true" aria-label="새 거래 등록" className="w-full max-w-lg rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4 shadow-2xl animate-in zoom-in-95 max-h-[92vh] overflow-y-auto">
        {/* 모달 헤더 */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
          <div className="flex items-center gap-2">
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs ${
                newTxType === 'EXPENSE'
                  ? 'bg-pink-100 text-pink-600 dark:bg-pink-950/80 dark:text-pink-300'
                  : newTxType === 'INCOME'
                  ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/80 dark:text-emerald-300'
                  : 'bg-purple-100 text-purple-600 dark:bg-purple-950/80 dark:text-purple-300'
              }`}
            >
              {newTxType === 'EXPENSE' ? (
                <TrendingDown className="w-4 h-4" />
              ) : newTxType === 'INCOME' ? (
                <TrendingUp className="w-4 h-4" />
              ) : (
                <ArrowRightLeft className="w-4 h-4" />
              )}
            </div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <span>거래 등록</span>
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                  newTxType === 'TRANSFER'
                    ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                    : newTxType === 'INCOME'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300'
                }`}
              >
                {newTxType === 'TRANSFER' ? '자산이동' : newTxType === 'INCOME' ? '수입' : '지출'}
              </span>
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold">
              {currentLedger.title}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 3단 탭 */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-zinc-800 text-xs font-bold">
          <button
            type="button"
            onClick={() => setNewTxType('EXPENSE')}
            className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              newTxType === 'EXPENSE'
                ? 'bg-white dark:bg-zinc-900 text-pink-600 dark:text-pink-400 shadow-2xs font-black'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5" />
            <span>지출 (-)</span>
          </button>
          <button
            type="button"
            onClick={() => setNewTxType('INCOME')}
            className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              newTxType === 'INCOME'
                ? 'bg-white dark:bg-zinc-900 text-emerald-600 dark:text-emerald-400 shadow-2xs font-black'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>수입 (+)</span>
          </button>
          <button
            type="button"
            onClick={() => setNewTxType('TRANSFER')}
            className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              newTxType === 'TRANSFER'
                ? 'bg-white dark:bg-zinc-900 text-purple-600 dark:text-purple-400 shadow-2xs font-black'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>자산이동 (↔)</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-1">
          {/* 지출 전용 입력 양식 */}
          {newTxType === 'EXPENSE' ? (
            <LedgerTxExpenseSection
              newTxTitle={newTxTitle}
              setNewTxTitle={setNewTxTitle}
              newTxAmount={newTxAmount}
              setNewTxAmount={setNewTxAmount}
              expensePayMethod={expensePayMethod}
              setExpensePayMethod={setExpensePayMethod}
              expenseCard={expenseCard}
              setExpenseCard={setExpenseCard}
              expenseInstallment={expenseInstallment}
              setExpenseInstallment={setExpenseInstallment}
              expenseCategory={expenseCategory}
              setExpenseCategory={setExpenseCategory}
              expenseAttachProof={expenseAttachProof}
              setExpenseAttachProof={setExpenseAttachProof}
              ocrScanning={ocrScanning}
              ocrScanResult={ocrScanResult}
              setOcrScanResult={setOcrScanResult}
              onApplyOcrSample={handleApplyOcrSample}
              onSimulateOcrUpload={handleSimulateOcrUpload}
            />
          ) : (
            <LedgerTxIncomeTransferSection
              mode={newTxType}
              newTxTitle={newTxTitle}
              setNewTxTitle={setNewTxTitle}
              newTxAmount={newTxAmount}
              setNewTxAmount={setNewTxAmount}
              incomeSource={incomeSource}
              setIncomeSource={setIncomeSource}
              incomeAccount={incomeAccount}
              setIncomeAccount={setIncomeAccount}
              incomeIsFixedRule={incomeIsFixedRule}
              setIncomeIsFixedRule={setIncomeIsFixedRule}
              transferFrom={transferFrom}
              setTransferFrom={setTransferFrom}
              transferTo={transferTo}
              setTransferTo={setTransferTo}
              transferReason={transferReason}
              setTransferReason={setTransferReason}
            />
          )}
          {/* 공통 태그 입력 */}
          <ElmInp01
            label="태그 입력 (쉼표로 구분)"
            value={newTxTags}
            onChange={setNewTxTags}
            placeholder="예: 대납, 정산요청, 가족외식"
          />

          {/* 하단 액션 버튼 */}
          <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              className={`px-5 py-2 text-xs font-bold text-white rounded-xl shadow-xs cursor-pointer active:scale-95 transition-all ${
                newTxType === 'EXPENSE'
                  ? 'bg-pink-600 hover:bg-pink-700 shadow-pink-600/20'
                  : newTxType === 'INCOME'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-purple-600 hover:bg-purple-700'
              }`}
            >
              {newTxType === 'EXPENSE'
                ? '지출 기록하기'
                : newTxType === 'INCOME'
                ? '수입 기록하기'
                : '자산이동 기록하기'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

