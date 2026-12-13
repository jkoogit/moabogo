// ============================================================================
// src/sample/screen/routine/types.ts
// 모아루틴(SCR-ROU-01) 도메인 타입, 5단계 긴급도 FSM 및 PII 마스킹 유틸리티
// ============================================================================

import type {
  BaseRoutineItem,
  CardSettlementRoutine,
  CardStatementItem,
  MedicineDrugItem,
  MedicineRoutine,
  MedicineSlotLabel,
  MedicineTimeSlot,
  MvnoChecklistStep,
  MvnoLineMode,
  MvnoOcrCaptureStep,
  MvnoOcrStepKey,
  MvnoRoundGroup,
  MvnoRoundLineEntry,
  MvnoRoundLineStatus,
  MvnoRoutine,
  OcrFieldReviewMap,
  OcrReviewState,
  RoutineAttachmentItem,
  RoutineCategory,
  RoutineFilterCategory,
  RoutineItem,
  RoutineUploadedFile,
  RoutineUrgencyState,
  RoutineViewMode,
  TaxClientItem,
  TaxInvoiceRoutine,
  UrgencyFSMResult,
} from '../../../contracts';

export type {
  BaseRoutineItem,
  CardSettlementRoutine,
  CardStatementItem,
  MedicineDrugItem,
  MedicineRoutine,
  MedicineSlotLabel,
  MedicineTimeSlot,
  MvnoChecklistStep,
  MvnoLineMode,
  MvnoOcrCaptureStep,
  MvnoOcrStepKey,
  MvnoRoundGroup,
  MvnoRoundLineEntry,
  MvnoRoundLineStatus,
  MvnoRoutine,
  OcrFieldReviewMap,
  OcrReviewState,
  RoutineAttachmentItem,
  RoutineCategory,
  RoutineFilterCategory,
  RoutineItem,
  RoutineUploadedFile,
  RoutineUrgencyState,
  RoutineViewMode,
  TaxClientItem,
  TaxInvoiceRoutine,
  UrgencyFSMResult,
};

export const ROUTINE_CATEGORY_META: Record<
  RoutineCategory,
  {
    label: string;
    shortLabel: string;
    cycleBadge: string;
    tooltip: string;
    accentText: string;
    accentBg: string;
    accentBorder: string;
  }
> = {
  HEALTH_MEDICINE: {
    label: '약복용 루틴',
    shortLabel: '약복용',
    cycleBadge: '매일 · 약봉지 OCR',
    tooltip: '약봉지 이미지 첨부로 다중 약품·1일 횟수·보유수량·복용기간을 자동 세팅하고 시점별로 복용 체크합니다',
    accentText: 'text-emerald-700 dark:text-emerald-400',
    accentBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    accentBorder: 'border-emerald-200 dark:border-emerald-800/70',
  },
  LIFE_PHONE: {
    label: '알뜰폰 환승',
    shortLabel: '알뜰폰',
    cycleBadge: '6~7개월 주기',
    tooltip: '프로모션 할인 종료 전 위약금 없는 최적 번호이동 구간을 D-Day로 추적하고 캡처 OCR로 자동 등록합니다',
    accentText: 'text-sky-700 dark:text-sky-400',
    accentBg: 'bg-sky-50 dark:bg-sky-950/50',
    accentBorder: 'border-sky-200 dark:border-sky-800/70',
  },
  BIZ_TAX: {
    label: '세금계산서 발급',
    shortLabel: '세금계산서',
    cycleBadge: '매월 10일 마감',
    tooltip: '세금계산서 영수증 이미지 첨부만으로 거래처·품목·공급가액·세액을 자동 세팅하고 10일 마감을 방어합니다',
    accentText: 'text-amber-700 dark:text-amber-400',
    accentBg: 'bg-amber-50 dark:bg-amber-950/50',
    accentBorder: 'border-amber-200 dark:border-amber-800/70',
  },
  FINANCE_CARD_SETTLE: {
    label: '급여·카드 정산',
    shortLabel: '급여·카드정산',
    cycleBadge: '매월 급여일',
    tooltip: '카드명세서 첨부로 카드사별 결제금액·상환/잔액·은행별 합산을 자동 세팅하고 토스·카톡 이체 및 TRANSFER로 연동합니다',
    accentText: 'text-indigo-700 dark:text-indigo-400',
    accentBg: 'bg-indigo-50 dark:bg-indigo-950/50',
    accentBorder: 'border-indigo-200 dark:border-indigo-800/70',
  },
};

export const ROUTINE_TODAY_ISO = '2026-11-23';

export function calculateDDay(targetDateIso: string, baseDateIso: string = ROUTINE_TODAY_ISO): number {
  const base = new Date(`${baseDateIso}T00:00:00`);
  const target = new Date(`${targetDateIso}T00:00:00`);
  const diffMs = target.getTime() - base.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function evaluateUrgencyFSM(targetDateIso: string, baseDateIso: string = ROUTINE_TODAY_ISO): UrgencyFSMResult {
  const dDay = calculateDDay(targetDateIso, baseDateIso);
  const dDayText = dDay === 0 ? 'D-Day' : dDay > 0 ? `D-${dDay}` : `D+${Math.abs(dDay)}`;

  if (dDay < 0) {
    return {
      state: 'OVERDUE',
      dDay,
      dDayText,
      label: '기한초과',
      toneClass: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800',
    };
  }
  if (dDay <= 4) {
    return {
      state: 'URGENT',
      dDay,
      dDayText,
      label: '긴급',
      toneClass: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800',
    };
  }
  if (dDay <= 14) {
    return {
      state: 'IMMINENT',
      dDay,
      dDayText,
      label: '임박',
      toneClass: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800',
    };
  }
  if (dDay <= 30) {
    return {
      state: 'NOTICE',
      dDay,
      dDayText,
      label: '사전안내',
      toneClass: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800',
    };
  }
  return {
    state: 'NORMAL',
    dDay,
    dDayText,
    label: '여유',
    toneClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800',
  };
}

// --- PII 마스킹 유틸리티 (공통 보안 가드레일 SSOT 위임) ---
export {
  maskAccountNumber,
  maskBusinessNumber,
  maskPhoneNumber,
  maskUsimSerial,
} from '../../shared/securityGuards';

// 루틴 세부 엔티티 타입은 src/contracts/routine.ts SSOT에서 통합 관리 및 상단 재노출

export interface CreateRoutinePayload {
  category: RoutineCategory;
  title: string;
  subtitle: string;
  attachments?: RoutineAttachmentItem[];
  ocrReviewMap?: OcrFieldReviewMap;
  // Medicine (약봉지 OCR 기반 다중 약품)
  hospitalOrBrand?: string;
  pharmacyName?: string;
  prescribedDate?: string;
  prescribedDays?: number;
  receiptTotalAmount?: number;
  totalPills?: number;
  slotPreset?: '2_TIMES' | '3_TIMES' | '4_TIMES';
  drugs?: MedicineDrugItem[];
  // MVNO
  networkType?: 'SKT망' | 'KT망' | 'LGU+망';
  carrierName?: string;
  planName?: string;
  dataCallSpec?: string;
  promoMonthlyFee?: number;
  normalMonthlyFee?: number;
  promoMonths?: number;
  openedDate?: string;
  promoEndDate?: string;
  usimType?: 'USIM' | 'eSIM';
  usimSerial?: string;
  autoPayMethod?: string;
  benefitMemo?: string;
  ocrAutofilled?: boolean;
  // Tax (세금계산서 OCR 기반)
  targetYearMonth?: string;
  deadlineDate?: string;
  initialClientName?: string;
  initialBizNo?: string;
  initialRepresentative?: string;
  initialClientEmail?: string;
  initialWrittenDate?: string;
  initialItemName?: string;
  initialClaimType?: '청구' | '영수';
  initialSupplyAmount?: number;
  initialVatAmount?: number;
  // Card Settlement (카드명세서 OCR 기반 다중 카드/고정정산)
  settlementYearMonth?: string;
  sourceBankName?: string;
  sourceAccountNo?: string;
  dueDate?: string;
  settlementMemo?: string;
  initialCardName?: string;
  initialCardBank?: string;
  initialCardAmount?: number;
  initialRepaidAmount?: number;
  cards?: CardStatementItem[];
}
