// ============================================================================
// src/contracts/sync.ts
// 오프라인 동기화 큐(OfflineQueueItem) 및 오프라인 인증 세션(OfflineAuthSession) 공유 계약 (SSOT)
// ============================================================================

/** [오프라인 큐 엔티티 유형] 오프라인 대기열 대상 도메인 구분 */
export type OfflineQueueEntityType =
  | 'LEDGER_EXPENSE'
  | 'DUTY_RECORD'
  | 'GOAL_RECORD'
  | 'GENERAL';

/** [오프라인 큐 작업 유형] 생성 / 수정 / 삭제 구분 */
export type OfflineQueueOperationType = 'CREATE' | 'UPDATE' | 'DELETE';

/** [오프라인 큐 상태] 대기(PENDING) · 동기화 완료(SYNCED) · LWW 충돌(STALE_CONFLICT) */
export type OfflineQueueStatus = 'PENDING' | 'SYNCED' | 'STALE_CONFLICT';

/** [충돌 해결 결과] 수동 덮어쓰기 / 자동 덮어쓰기 / 로컬 폐기 */
export type OfflineConflictResolution = 'MANUAL_OVERWRITE' | 'AUTO_OVERWRITE' | 'DISCARDED';

/** [오프라인 동기화 큐 항목] IndexedDB(moabogo_sync_db) 멱등키·LWW 버전 메타 계약 */
export interface OfflineQueueItem {
  /** [큐 항목 식별자] 로컬 대기열 항목 고유 ID */
  id: string;
  /** [멱등키] 중복 실행 방지용 결정론적 키 (idempotency_key) */
  idempotencyKey: string;
  /** [엔티티 유형] LEDGER_EXPENSE | DUTY_RECORD | GOAL_RECORD | GENERAL */
  type: OfflineQueueEntityType;
  /** [작업 유형] CREATE | UPDATE | DELETE */
  operationType?: OfflineQueueOperationType;
  /** [대상 엔티티 식별자] 서버 원장 레코드 ID */
  entityId?: string;
  /** [요약 제목] 화면 표시용 작업 제목 */
  title: string;
  /** [금액] 관련 거래 금액 */
  amount: number;
  /** [가계부 명칭] 대상 가계부 표시명 */
  ledgerName?: string;
  /** [결제자 명칭] 지출/수행 주체 이름 */
  payerName?: string;
  /** [카테고리] 분류명 */
  category?: string;
  /** [메모] 상세 설명 */
  memo?: string;
  /** [생성 시각 문자열] 표시용 타임스탬프 */
  timestamp: string;
  /** [클라이언트 버전] 낙관적 잠금 버전 번호 */
  clientVersion?: number;
  /** [클라이언트 수정 시각] LWW 비교용 epoch 밀리초 */
  clientUpdatedAtMs?: number;
  /** [서버 버전] 서버가 보유한 최신 버전 번호 */
  serverVersion?: number;
  /** [서버 수정 시각] 서버 최신 수정 epoch 밀리초 */
  serverUpdatedAtMs?: number;
  /** [충돌 사유] STALE_CONFLICT 발생 시 상세 사유 */
  conflictReason?: string;
  /** [충돌 해결 방식] 적용된 충돌 해소 방법 */
  conflictResolution?: OfflineConflictResolution;
  /** [요청 URL] 재전송 대상 API 엔드포인트 */
  requestUrl?: string;
  /** [요청 메서드] HTTP 메서드 */
  requestMethod?: string;
  /** [요청 페이로드] 직렬화된 원문 바디 */
  payload?: unknown;
  /** [큐 상태] PENDING | SYNCED | STALE_CONFLICT */
  status: OfflineQueueStatus;
  /** [재시도 횟수] 동기화 재시도 누적 횟수 */
  retryCount: number;
}

/** [오프라인 인증 제공자] 오프라인 세션 캐시 발급 채널 */
export type OfflineAuthProvider = 'EMAIL' | 'KAKAO' | 'NAVER' | 'GOOGLE';

/** [오프라인 인증 세션] IndexedDB(moabogo_auth_db) 로컬 자동로그인 세션 토큰 계약 */
export interface OfflineAuthSession {
  /** [세션 식별자] 로컬/서버 세션 토큰 ID */
  sessionId: string;
  /** [사용자 식별자] 인증된 사용자 고유 ID */
  userId: string;
  /** [이메일] 인증 사용자 이메일 */
  email: string;
  /** [닉네임] 사용자 표시 이름 */
  nickname: string;
  /** [인증 제공자] EMAIL | KAKAO | NAVER | GOOGLE */
  provider: OfflineAuthProvider;
  /** [마스킹 토큰] UI 노출용 마스킹 토큰 문자열 */
  maskedToken: string;
  /** [발급 일시] 세션 발급 시각 */
  issuedAt: string;
  /** [만료 일시] 세션 만료 예정 시각 */
  expiresAt: string;
  /** [활성 여부] 유효 세션 활성화 상태 */
  isActive: boolean;
}
