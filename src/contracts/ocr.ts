// ============================================================================
// src/contracts/ocr.ts
// 비동기 OCR 작업(OCRTask) 및 2단계/하이브리드 PDF 추출 결과 공유 계약 (SSOT)
// ============================================================================

/** [OCR 작업 상태] 비동기 영수증/증빙 인식 상태머신 */
export type OcrTaskStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'STALE';

/** [OCR 엔진 구분] 로컬 EasyOCR 또는 사용자 개인 API 키 엔진 */
export type OcrEngineType = 'EASY_OCR_LOCAL' | 'USER_KEY_OCR';

/** [하이브리드 추출 소스] 디지털 텍스트 레이어 우선 추출 vs 래스터/VLM 폴백 */
export type OcrExtractionSourceCode =
  | 'TEXT_LAYER_VISIBLE'
  | 'TEXT_LAYER_HIDDEN'
  | 'EASYOCR_LOCAL'
  | 'BYO_VISION_API';

/** [PDF ROI 영역 좌표] 절대 PDF 포인트 좌표 (좌상단 원점) */
export interface OcrRoiCoords {
  x: number;
  y: number;
  width: number;
  height: number;
  pageWidth?: number;
  pageHeight?: number;
}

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
  /** [추출 경로] 하이브리드 추출 출처 */
  extraction_source?: OcrExtractionSourceCode;
  /** [텍스트 깨짐 점수] textLayerQuality per100 계측값 */
  garble_score?: number;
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
  /** [원본 MIME 타입] image/jpeg | image/png | image/webp | application/pdf */
  source_mime_type?: string;
  /** [페이지 인덱스] 0-based PDF 페이지 번호 */
  page_index?: number | null;
  /** [전체 페이지 수] PDF 페이지 수 */
  page_count?: number | null;
  /** [ROI 좌표] 국소 영역 OCR 좌표 */
  roi_coords?: OcrRoiCoords | null;
  /** [우선순위 점수] 100: INTERACTIVE, 10: BATCH */
  priority_score?: number;
  /** [추출 출처] TEXT_LAYER_VISIBLE 등 */
  extraction_source_code?: OcrExtractionSourceCode | null;
  /** [텍스트 깨짐 점수] garbleSignals per100 */
  garble_score?: number | null;
  /** [캐시 규칙 버전] 캐시 무효화 버전 */
  cache_rule_version?: string;
}

/** [OCR 통합 검색 결과] pg_trgm + 초성 검색 응답 항목 */
export interface OcrSearchItem {
  task_id: string;
  result_id: string;
  merchant_name: string;
  amount: number;
  transaction_date: string;
  redacted_snippet: string;
  extraction_source_code: OcrExtractionSourceCode | null;
  page_index: number | null;
  roi_coords: OcrRoiCoords | null;
  created_at: string;
}
