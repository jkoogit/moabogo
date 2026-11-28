// ============================================================================
// src/contracts/routine.ts
// 모아루틴(MoaRoutine) 4대 생활·재무 루틴 공유 계약 (SSOT)
// ============================================================================

/** [루틴 카테고리] 약복용 · 알뜰폰 · 세금계산서 · 급여/카드정산 */
export type RoutineCategory =
  | 'HEALTH_MEDICINE'
  | 'LIFE_PHONE'
  | 'BIZ_TAX'
  | 'FINANCE_CARD_SETTLE';

/** [루틴 필터 카테고리] 전체 포함 목록 필터 구분 */
export type RoutineFilterCategory = 'ALL' | RoutineCategory;

/** [루틴 뷰 모드] 카드뷰 / 리스트뷰 */
export type RoutineViewMode = 'CARD' | 'LIST';

/** [루틴 긴급도 상태] 5단계 D-Day 긴급도 FSM */
export type RoutineUrgencyState = 'NORMAL' | 'NOTICE' | 'IMMINENT' | 'URGENT' | 'OVERDUE';

/** [루틴 긴급도 결과] FSM 계산 결과 요약 */
export interface UrgencyFSMResult {
  /** [긴급도 상태] NORMAL | NOTICE | IMMINENT | URGENT | OVERDUE */
  state: RoutineUrgencyState;
  /** [D-Day 잔여 일수] 기준일 대비 일수 차이 */
  dDay: number;
  /** [D-Day 표시 문구] D-Day / D-N / D+N */
  dDayText: string;
  /** [상태 라벨] 한국어 상태 라벨 */
  label: string;
  /** [톤 클래스] 배지 스타일링 클래스 */
  toneClass: string;
}

/** [OCR 검수 상태] 자동추출 미확인 / 확인됨 / 수정됨 */
export type OcrReviewState = 'AUTO_UNCONFIRMED' | 'CONFIRMED' | 'EDITED';

/** [OCR 필드 검수 맵] 필드명별 검수 상태 매핑 */
export type OcrFieldReviewMap = Record<string, OcrReviewState>;

/** [루틴 첨부파일] 약봉지·명세서·계산서 증빙 첨부 정보 */
export interface RoutineAttachmentItem {
  /** [첨부 식별자] 파일 ID */
  attachmentId: string;
  /** [파일명] 원본 파일명 */
  fileName: string;
  /** [업로드 일자] YYYY-MM-DD */
  uploadedAt: string;
  /** [OCR 요약] 추출 결과 요약 문자열 */
  ocrSummary: string;
  /** [미리보기 URL] 데이터/이미지 URL */
  previewUrl?: string;
  /** [이미지 여부] 이미지 파일 여부 */
  isImageOcr?: boolean;
}

/** [업로드 대기 파일] 폼 내 임시 업로드 파일 메타 */
export interface RoutineUploadedFile {
  /** [파일명] */
  fileName: string;
  /** [미리보기 URL] */
  previewUrl?: string;
  /** [이미지 여부] */
  isImage: boolean;
}

/** [루틴 공통 기본] 4대 루틴 공통 헤더 계약 */
export interface BaseRoutineItem {
  /** [루틴 식별자] 고유 ID */
  id: string;
  /** [루틴 카테고리] */
  category: RoutineCategory;
  /** [루틴 제목] */
  title: string;
  /** [부제목] 요약 설명 */
  subtitle: string;
  /** [활성 여부] 사용 중 여부 */
  isActive: boolean;
  /** [연속 일수] 스트릭 달성 일수 */
  streakDays: number;
  /** [수정일시] 최근 갱신 일자 */
  updatedAt: string;
  /** [첨부파일 목록] */
  attachments?: RoutineAttachmentItem[];
  /** [OCR 검수 맵] */
  ocrReviewMap?: OcrFieldReviewMap;
}

/** [복약 시간대 라벨] 아침 · 점심 · 저녁 · 취침전 */
export type MedicineSlotLabel = '아침' | '점심' | '저녁' | '취침전';

/** [복약 약품 항목] 처방 약품별 수량·복용 시점 정보 */
export interface MedicineDrugItem {
  /** [약품 식별자] */
  drugId: string;
  /** [약품명] */
  drugName: string;
  /** [효능 분류] */
  effectCategory: string;
  /** [1회 투약량] */
  dosePerTake: number;
  /** [1일 횟수] */
  dailyFrequency: number;
  /** [투약 일수] */
  prescribedDays: number;
  /** [총 처방 수량] */
  totalQty: number;
  /** [잔여 수량] */
  remainingQty: number;
  /** [단위 라벨] 정 | 캡슐 | 포 */
  unitLabel: '정' | '캡슐' | '포';
  /** [복용 시점 목록] */
  slotLabels: MedicineSlotLabel[];
  /** [보관 방법] */
  storageNote?: string;
  /** [주의 태그] */
  cautionTags?: string[];
  /** [OCR 검수 상태] */
  ocrReview?: OcrReviewState;
}

/** [복약 시점 슬롯] 1일 복용 체크인 슬롯 */
export interface MedicineTimeSlot {
  /** [슬롯 식별자] */
  slotId: string;
  /** [시점 라벨] */
  label: MedicineSlotLabel;
  /** [예정 시각] HH:mm */
  scheduledTime: string;
  /** [복용 규칙] */
  timingRule: string;
  /** [1회 복용 알약 수] */
  pillsPerDose: number;
  /** [복용 완료 여부] */
  taken: boolean;
  /** [복용 시각] */
  takenAt?: string;
}

/** [약복용 루틴] 약봉지 OCR 기반 다중 약품 복용 루틴 */
export interface MedicineRoutine extends BaseRoutineItem {
  category: 'HEALTH_MEDICINE';
  hospitalOrBrand: string;
  pharmacyName?: string;
  prescribedDate: string;
  completionDate?: string;
  prescribedDays?: number;
  receiptTotalAmount?: number;
  hasPrescriptionOcr: boolean;
  ocrSummaryText: string;
  totalPills: number;
  remainingPills: number;
  drugs: MedicineDrugItem[];
  slots: MedicineTimeSlot[];
}

/** [알뜰폰 체크리스트 단계] */
export interface MvnoChecklistStep {
  stepId: string;
  label: string;
  done: boolean;
}

/** [알뜰폰 OCR 단계 키] */
export type MvnoOcrStepKey = 'STEP_1_PLAN' | 'STEP_2_APPLY' | 'STEP_3_USIM' | 'STEP_4_OPEN';

/** [알뜰폰 OCR 캡처 단계] */
export interface MvnoOcrCaptureStep {
  stepKey: MvnoOcrStepKey;
  stepNo: 1 | 2 | 3 | 4;
  label: string;
  captureHint: string;
  captured: boolean;
  capturedAt?: string;
  extractedSummary?: string;
  ocrReview?: OcrReviewState;
}

/** [알뜰폰 회선 유형] 단기 프로모션 vs 장기 약정 */
export type MvnoLineMode = 'MNP_PROMO' | 'LONG_TERM_CONTRACT';

/** [알뜰폰 차수 회선 상태] */
export type MvnoRoundLineStatus =
  | 'PLANNED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'SKIPPED'
  | 'MAINTAINED';

/** [알뜰폰 차수 회선 항목] */
export interface MvnoRoundLineEntry {
  lineId: string;
  ownerName: string;
  lineAlias: string;
  phoneNumberMasked: string;
  lineMode: MvnoLineMode;
  roundStatus: MvnoRoundLineStatus;
  skipReason?: string;
  networkType: 'SKT망' | 'KT망' | 'LGU+망';
  carrierName: string;
  planName: string;
  dataCallSpec: string;
  promoMonthlyFee: number;
  normalMonthlyFee: number;
  promoMonths: number;
  openedDate: string;
  mnpRestrictionEndDate: string;
  promoEndDate: string;
  penaltyFreeDate?: string;
  contractInfo?: {
    contractType: 'SELECTIVE_DISCOUNT' | 'DEVICE_SUBSIDY';
    contractMonths: number;
    contractStartDate: string;
    contractEndDate: string;
    bundleMemo?: string;
  };
  usimType: 'USIM' | 'eSIM';
  usimSerialMasked?: string;
  autoPayMethod: string;
  benefitMemo?: string;
  ocrCaptureSteps?: MvnoOcrCaptureStep[];
  checklist?: MvnoChecklistStep[];
}

/** [알뜰폰 차수 그룹] 연도·차수별 회선 관리 그룹 */
export interface MvnoRoundGroup {
  roundId: string;
  year: number;
  roundNo: number;
  maxLineCount: number;
  lines: MvnoRoundLineEntry[];
}

/** [알뜰폰 환승 루틴] */
export interface MvnoRoutine extends BaseRoutineItem {
  category: 'LIFE_PHONE';
  lineOwner: string;
  phoneNumberMasked: string;
  networkType: 'SKT망' | 'KT망' | 'LGU+망';
  carrierName: string;
  planName: string;
  dataCallSpec: string;
  promoMonthlyFee: number;
  normalMonthlyFee: number;
  promoMonths: number;
  openedDate: string;
  mnpRestrictionEndDate: string;
  promoEndDate: string;
  penaltyFreeDate: string;
  usimType: 'USIM' | 'eSIM';
  usimSerialMasked?: string;
  autoPayMethod: string;
  benefitMemo?: string;
  recommendedCarrierHint: string;
  ocrCaptureSteps: MvnoOcrCaptureStep[];
  checklist: MvnoChecklistStep[];
  roundGroup?: MvnoRoundGroup;
  activeLineId?: string;
}

/** [세금계산서 거래처 항목] */
export interface TaxClientItem {
  clientId: string;
  companyName: string;
  bizNo: string;
  representativeName?: string;
  email?: string;
  writtenDate?: string;
  itemName?: string;
  claimType?: '청구' | '영수';
  supplyAmount: number;
  vatAmount: number;
  status: 'PENDING' | 'ISSUED';
  issuedAt?: string;
  ocrReview?: OcrReviewState;
}

/** [세금계산서 발급 루틴] */
export interface TaxInvoiceRoutine extends BaseRoutineItem {
  category: 'BIZ_TAX';
  targetYearMonth: string;
  deadlineDate: string;
  hometaxSyncReady: boolean;
  clients: TaxClientItem[];
}

/** [카드명세서 정산 항목] */
export interface CardStatementItem {
  cardId: string;
  cardName: string;
  itemCategory?: 'CARD' | 'FIXED';
  targetBank: string;
  targetAccountNo: string;
  paymentDay: number;
  depositDate?: string;
  amount: number;
  repaidAmount: number;
  prepaidMemo?: string;
  syncSource?: 'LEDGER' | 'OCR' | 'MANUAL';
  status: 'PENDING' | 'TRANSFERRED';
  transferredAt?: string;
  ocrReview?: OcrReviewState;
}

/** [급여·카드 정산 루틴] */
export interface CardSettlementRoutine extends BaseRoutineItem {
  category: 'FINANCE_CARD_SETTLE';
  settlementYearMonth: string;
  dueDate: string;
  sourceBankName: string;
  sourceAccountNo: string;
  settlementMemo?: string;
  isTransferredToLedger: boolean;
  idempotencyKey?: string;
  cards: CardStatementItem[];
}

/** [모아루틴 유니온 엔티티] 4대 루틴 통합 계약 */
export type RoutineItem =
  | MedicineRoutine
  | MvnoRoutine
  | TaxInvoiceRoutine
  | CardSettlementRoutine;
