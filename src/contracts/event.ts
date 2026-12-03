// ============================================================================
// src/contracts/event.ts
// 모아게임(독립 정산·게임 이벤트, StandaloneEvent) 공유 계약 (SSOT)
// ============================================================================

/** [모아게임(독립 이벤트) 유형] 1/N 정산 · 사다리타기 · 태그 모임 구분 */
export type StandaloneEventType = 'SETTLEMENT_1_N' | 'LADDER' | 'TAG';

/** [가계부 연동 옵션] 정산 완료 후 가계부 귀속 방식 */
export type LedgerBindingOption = 'ASK_AFTER' | 'AUTO_LINK' | 'SKIP';

/** [모아게임(독립 이벤트) 참여자] 정산/게임 이벤트 참여자(회원 또는 게스트) */
export interface StandaloneEventParticipant {
  /** [참여자 식별자] 이벤트 내 참여자 고유 ID */
  participant_id: string;
  /** [사용자 식별자] 정식 회원인 경우 사용자 ID */
  user_id?: string;
  /** [참여자 명칭] 표시 이름 */
  name: string;
  /** [게스트 여부] 비가입 게스트 여부 */
  is_guest: boolean;
  /** [부담 금액] 1/N 또는 게임 결과 분담액 */
  amount_due: number;
  /** [정산 완료 여부] 송금/입금 확인 완료 여부 */
  is_settled: boolean;
  /** [가계부 매핑 여부] 가계부 원장 연결 완료 여부 */
  is_mapped: boolean;
}

/** [독립 정산·게임 이벤트] 가계부 선귀속 없이 독립 실행 가능한 모임 정산 계약 */
export interface StandaloneEvent {
  /** [이벤트 식별자] 이벤트 고유 ID */
  event_id: string;
  /** [생성자 식별자] 이벤트 개설자 사용자 ID */
  created_by: string;
  /** [이벤트 유형] SETTLEMENT_1_N | LADDER | TAG */
  event_type: StandaloneEventType;
  /** [이벤트 제목] 모임/정산 제목 */
  event_title: string;
  /** [총 정산 금액] 분할 대상 총액 */
  total_amount: number;
  /** [가계부 연동 옵션] 사후 질의 / 자동 연결 / 생략 */
  binding_option: LedgerBindingOption;
  /** [게스트 포함 여부] 비로그인 게스트 포함 여부 */
  has_guests: boolean;
  /** [생성일시] ISO 8601 UTC 타임스탬프 */
  created_at: string;
  /** [참여자 목록] 분담 대상 참여자 배열 */
  participants: StandaloneEventParticipant[];
}
