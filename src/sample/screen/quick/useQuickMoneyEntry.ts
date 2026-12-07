import React, { useRef, useState } from 'react';
import { useRepositories } from '../../../app/RepositoryContext';
import { ApiError } from '../../../services/apiClient';
import {
  buildOcrPreviewSvgDataUrl,
  createIdempotencyKey,
  LEDGER_OPTIONS,
  MoneyEntryType,
  ReceiptOcrPreset,
} from './quickEntryData';

export interface MoneySubmitResult {
  merchant: string;
  amount: string;
  type: string;
  idempotencyKey: string;
  queuedOffline: boolean;
}

/** SCR_QCK_01 비즈니스 상태 · OCR 2단계 추출 · 실 DB/오프라인 큐 제출 훅 */
export function useQuickMoneyEntry(isOffline: boolean, onSuccess?: () => void) {
  const {
    dataSourceMode,
    ledgers,
    repositories: { ledger, finance, offline },
  } = useRepositories();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [entryType, setEntryType] = useState<MoneyEntryType>('RECEIPT_EXPENSE');
  const [amount, setAmount] = useState('18500');
  const [merchant, setMerchant] = useState('GS25 역삼디오빌점');
  const [paidAt, setPaidAt] = useState('2026-11-25 09:10');
  const [targetLedger, setTargetLedger] = useState<'PERSONAL' | 'GROUP' | 'INSTANCE'>('GROUP');
  const [payer, setPayer] = useState('구본영(호스트)');
  const [consumer, setConsumer] = useState('가족 전체');
  const [isAssetTransfer, setIsAssetTransfer] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>(['#생활비']);

  const [isScanning, setIsScanning] = useState(false);
  const [ocrStage, setOcrStage] = useState<'IDLE' | 'SCANNING' | 'PREVIEW_READY'>('IDLE');
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [ocrConfidence, setOcrConfidence] = useState<string>('97.9%');
  const [ocrRawLines, setOcrRawLines] = useState<string[]>([]);
  const [isPreviewExpanded, setIsPreviewExpanded] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<MoneySubmitResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const selectedLedgerMeta =
    LEDGER_OPTIONS.find((opt) => opt.value === targetLedger) || LEDGER_OPTIONS[0];

  const handleModeChange = (nextType: MoneyEntryType) => {
    setEntryType(nextType);
    if (nextType === 'TRANSFER_PAYMENT') {
      setIsAssetTransfer(true);
    }
  };

  const runMockOcrStage = (preset: ReceiptOcrPreset) => {
    setIsScanning(true);
    setOcrStage('SCANNING');
    setSubmitSuccess(null);

    window.setTimeout(() => {
      setIsScanning(false);
      setOcrStage('PREVIEW_READY');
      setEntryType(preset.entryType);
      setMerchant(preset.merchant);
      setAmount(preset.amount);
      setPaidAt(preset.paidAt);
      setTargetLedger(preset.ledger);
      setPayer(preset.payer);
      setConsumer(preset.consumer);
      setIsAssetTransfer(preset.isTransfer);
      setSelectedTags(preset.tags);
      setOcrConfidence(preset.confidence);
      setOcrRawLines(preset.rawLines);
      setPreviewImageUrl(
        buildOcrPreviewSvgDataUrl(preset.merchant, preset.amount, preset.rawLines, preset.isTransfer)
      );
    }, 450);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      setIsScanning(true);
      setOcrStage('SCANNING');
      setSubmitSuccess(null);
      setSubmitError(null);

      const networkOffline =
        isOffline || (typeof navigator !== 'undefined' && navigator.onLine === false);
      if (!networkOffline && dataSourceMode !== 'LOCAL_ONLY' && dataUrl) {
        try {
          const ocrRes = await finance.uploadOcrReceipt(
            {
              imageName: file.name,
              imageBase64: dataUrl,
            },
            { mode: dataSourceMode, idempotencyKey: createIdempotencyKey('qck_ocr') }
          );
          const task = ocrRes.taskId
            ? await finance.getOcrTask(ocrRes.taskId, { mode: dataSourceMode }).catch(() => null)
            : null;
          setIsScanning(false);
          setOcrStage('PREVIEW_READY');
          setPreviewImageUrl(dataUrl);
          if (task?.ocrResult?.merchantName) setMerchant(task.ocrResult.merchantName);
          if (task?.ocrResult?.amount) setAmount(String(task.ocrResult.amount));
          setOcrConfidence('98.1%');
          setOcrRawLines([
            `파일명: ${file.name}`,
            `추출 가맹점: ${task?.ocrResult?.merchantName || merchant || '신규 영수증'}`,
            `확인 금액: ₩${Number(task?.ocrResult?.amount || amount || 0).toLocaleString()}원`,
          ]);
          return;
        } catch {
          // OCR 서버 미응답 시 로컬 미리보기 유지
        }
      }

      window.setTimeout(() => {
        setIsScanning(false);
        setOcrStage('PREVIEW_READY');
        setPreviewImageUrl(dataUrl);
        setOcrConfidence('96.4%');
        setOcrRawLines([
          `파일명: ${file.name}`,
          `추출 가맹점: ${merchant || '신규 영수증'}`,
          `확인 금액: ₩${Number(amount || 0).toLocaleString()}원`,
        ]);
      }, 300);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleToggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleClearOcrPreview = () => {
    setOcrStage('IDLE');
    setPreviewImageUrl(null);
    setOcrRawLines([]);
    setIsPreviewExpanded(false);
  };

  const handleSubmitForm = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSubmitError(null);
    const numericAmount = Math.max(0, Number(amount) || 0);
    if (numericAmount <= 0 || !merchant.trim()) {
      setSubmitError('0원보다 큰 금액과 가맹점명을 입력해주세요.');
      return;
    }

    const idempotencyKey = createIdempotencyKey('qck_mon');
    const networkOffline =
      isOffline || (typeof navigator !== 'undefined' && navigator.onLine === false);

    const enqueueToOffline = () => {
      offline.enqueueItem({
        idempotencyKey,
        type: 'LEDGER_EXPENSE',
        title: `${isAssetTransfer ? '[TRANSFER] ' : ''}${merchant || '빠른 머니등록'}`,
        amount: numericAmount,
        ledgerName: selectedLedgerMeta.label,
        payerName: payer,
        category: selectedTags.join(', ') || '일반',
        memo: `소비자: ${consumer} · ${isAssetTransfer ? '자산이동 분리' : '생활비 반영'}`,
      });
    };

    let queuedOffline = networkOffline;
    if (networkOffline) {
      enqueueToOffline();
    } else if (dataSourceMode !== 'LOCAL_ONLY') {
      const matchedLedger =
        ledgers.find((l) => l.ledger_type === targetLedger) || ledgers[0];
      const targetLedgerId = matchedLedger?.ledger_id || selectedLedgerMeta.value;
      try {
        await ledger.createTransaction(
          targetLedgerId,
          {
            transactionType: entryType === 'TRANSFER_PAYMENT' ? 'TRANSFER' : 'EXPENSE',
            amount: numericAmount,
            merchantName: merchant.trim(),
            categoryName: selectedTags[0]?.replace('#', '') || '생활비',
            transactionDate: paidAt.slice(0, 10) || new Date().toISOString().split('T')[0],
            isAssetTransfer,
            note: `결제자: ${payer} · 소비자: ${consumer}`,
          },
          { mode: dataSourceMode, isOffline: networkOffline, idempotencyKey }
        );
      } catch (err) {
        if (err instanceof ApiError && !err.isNetworkError && err.status !== 503) {
          setSubmitError(err.message);
          return;
        }
        enqueueToOffline();
        queuedOffline = true;
      }
    }

    setSubmitSuccess({
      merchant: merchant || '미지정 가맹점',
      amount: numericAmount.toLocaleString(),
      type: entryType === 'RECEIPT_EXPENSE' ? '영수증 지출' : '이체 지급',
      idempotencyKey,
      queuedOffline,
    });
    if (onSuccess) onSuccess();
  };

  return {
    fileInputRef,
    entryType,
    amount,
    setAmount,
    merchant,
    setMerchant,
    paidAt,
    targetLedger,
    setTargetLedger,
    payer,
    setPayer,
    consumer,
    setConsumer,
    isAssetTransfer,
    setIsAssetTransfer,
    selectedTags,
    isScanning,
    ocrStage,
    previewImageUrl,
    ocrConfidence,
    ocrRawLines,
    isPreviewExpanded,
    setIsPreviewExpanded,
    submitSuccess,
    setSubmitSuccess,
    submitError,
    setSubmitError,
    selectedLedgerMeta,
    handleModeChange,
    runMockOcrStage,
    handleFileUpload,
    handleToggleTag,
    handleClearOcrPreview,
    handleSubmitForm,
  };
}
