// ============================================================================
// src/contracts/ledger.ts
// 가계부(Ledger) 및 거래내역(Transaction) 공유 계약 (SSOT)
// ============================================================================

/** [가계부 유형] 개인 가계부(PERSONAL) 또는 모임/가족 가계부(GROUP) 배타 귀속 구분 */
export type LedgerType = 'PERSONAL' | 'GROUP';

/** [가계부 권한] 가계부 구성원 역할 구분 */
export type LedgerRole = 'OWNER' | 'MEMBER' | 'VIEWER';

/** [가계부] 개인·가족·단기 모임 금전 관리 장부 계약 (ledgers 테이블 대응) */
export interface Ledger {
  /** [가계부 식별자] 장부 고유 ID */
  ledger_id: string;
  /** [소유자 식별자] 장부 개설자 사용자 ID */
  owner_id: string;
  /** [가계부 명칭] 화면 표시용 장부 제목 */
  ledger_name: string;
  /** [가계부 유형] PERSONAL(개인) 또는 GROUP(모임/가족) */
  ledger_type: LedgerType;
  /** [인스턴스 여부] 단기 모임·여행 등 일회성 인스턴스 장부 여부 */
  is_instance?: boolean;
  /** [구성원 권한] 현재 조회 사용자의 해당 가계부 내 권한 */
  role?: LedgerRole;
  /** [생성일시] ISO 8601 UTC 타임스탬프 또는 YYYY-MM-DD */
  created_at: string;
}

/** [거래 유형] 지출(EXPENSE) · 수입(INCOME) · 자산이동(TRANSFER) */
export type TransactionType = 'EXPENSE' | 'INCOME' | 'TRANSFER';

/** [거래] 단일 가계부에 배타적으로 귀속되는 회계 원장 거래 건 (transactions 테이블 대응) */
export interface Transaction {
  /** [거래 식별자] 거래 원장 고유 ID */
  transaction_id: string;
  /** [가계부 식별자] 단일 귀속 대상 가계부 ID (원칙 1: 1거래 1가계부 배타 귀속) */
  ledger_id: string;
  /** [사용자 식별자] 거래 등록/수행 사용자 ID */
  user_id: string;
  /** [거래 유형] EXPENSE(지출), INCOME(수입), TRANSFER(자산이동) */
  transaction_type: TransactionType;
  /** [거래 금액] 원화 기준 거래 금액 */
  amount: number;
  /** [가맹점 명칭] 결제처 또는 입출금 상대방 명칭 */
  merchant_name: string;
  /** [카테고리 명칭] 소비/수입/이동 분류명 */
  category_name: string;
  /** [거래 일시] 실제 결제/발생 일시 (ISO 8601) */
  transaction_date: string;
  /** [자산이동 여부] true 시 순수 지출/수입 통계 합산에서 제외 (이중계상 차단 원칙 2) */
  is_asset_transfer: boolean;
  /** [생성일시] 원장 기장 생성 일시 (ISO 8601) */
  created_at: string;
  /** [거래 메모] 사용자 추가 메모 또는 연동 출처 설명 */
  note?: string;
}
