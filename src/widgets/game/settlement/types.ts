/**
 * [역할] 가계부/게임 위젯 공용 도메인 타입 정의 및 프리셋 상수
 */

export interface SettlementMemberShare {
  amount: number;
  weight: number;
  ratio: number;
}

export interface SettlementSummary {
  perPerson: number;
  baseUnitAmount: number;
  remainder: number;
  total: number;
  totalWeight: number;
  memberShares: Record<string, SettlementMemberShare>;
}
