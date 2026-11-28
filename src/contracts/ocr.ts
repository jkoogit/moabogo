// ============================================================================
// src/contracts/ocr.ts
// 비동기 OCR 작업(OCRTask) 및 2단계 추출 결과 공유 계약 (SSOT)
// ============================================================================

/** [OCR 작업 상태] 비동기 영수증/증빙 인식 상태머신 */
export type OcrTaskStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'STALE';

/** [OCR 엔진 구분] 로컬 EasyOCR 또는 사용자 개인 API 키 엔진 */
export type OcrEngineType = 'EASY_OCR_LOCAL' | 'USER_KEY_OCR';

/** [OCR 품목 항목] 추출된 영수증 세부 품목 */
export interface OcrLineItem {
  /** [품목 명칭] 상품 또는 서비스 이름 */
  name: string;
  /** [품목 단가] 단가 또는 소계 금액 */
  price: number;
  /** [수량] 구매 수량 */
  qty: number;
}

/** [OCR 추출 결과] 파싱 및 검증된 영수증 데이터 페이로드 */
export interface OcrResult {
  /** [가맹점 명칭] 추출된 상호명 */
  merchant_name: string;
  /** [결제 금액] 추출된 합계 금액 */
  amount: number;
  /** [거래 일시] 추출된 결제 일시 (ISO 8601) */
  transaction_date: string;
  /** [세부 품목 목록] 선택적 상세 품목 리스트 */
  items?: OcrLineItem[];
  /** [검증 통과 여부] 사용자 또는 규칙 검증 통과 여부 */
  is_validated: boolean;
  /** [보정 필요 필드 목록] 저신뢰도 경고 필드명 배열 (예: ['amount', 'merchant_name']) */
  flagged_fields: string[];
  /** [사용 OCR 엔진] EASY_OCR_LOCAL | USER_KEY_OCR */
  engine_used: OcrEngineType;
}

/** [OCR 작업] 영수증·증빙 비동기 인식 큐 작업 계약 (ocr_tasks 테이블 대응) */
export interface OCRTask {
  /** [작업 식별자] OCR 비동기 작업 고유 ID */
  task_id: string;
  /** [사용자 식별자] 요청 사용자 ID */
  user_id: string;
  /** [이미지 해시] SHA-256 중복 업로드 방지 및 멱등성 해시 */
  image_hash: string;
  /** [작업 상태] PENDING | PROCESSING | COMPLETED | FAILED | STALE */
  status: OcrTaskStatus;
  /** [추출 결과] 인식 완료 시 구조화 결과 객체 */
  ocr_result?: OcrResult;
  /** [재시도 횟수] OOM/일시 오류 재시도 카운트 */
  retry_count: number;
  /** [생성일시] ISO 8601 UTC 타임스탬프 */
  created_at: string;
  /** [수정일시] ISO 8601 UTC 타임스탬프 */
  updated_at: string;
}
