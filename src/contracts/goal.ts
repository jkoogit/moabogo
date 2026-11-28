// ============================================================================
// src/contracts/goal.ts
// 모아목표(MoaGoal) 공유 도메인 계약 (SSOT)
// ============================================================================

/** [목표 카테고리] 생활습관 · 재무저축 · 자격증학습 · 도서문화 · 소비절약 */
export type GoalCategory = 'HABIT' | 'FINANCE' | 'STUDY' | 'BOOK' | 'SAVING';

/** [목표 참여 역할] 관리자 · 동행원 · 관람원 */
export type GoalRole = 'MANAGER' | 'PARTICIPANT' | 'VIEWER';

/** [목표 진행 상태] 진행중 · 달성완료 · 기한만료 */
export type GoalStatus = 'IN_PROGRESS' | 'COMPLETED' | 'EXPIRED';

/** [목표 댓글] 목표 또는 수행 기록에 작성된 응원/피드백 댓글 */
export interface GoalComment {
  /** [댓글 식별자] 고유 ID */
  id: string;
  /** [작성자 명칭] 작성자 표시 이름 */
  author: string;
  /** [작성자 역할] MANAGER | PARTICIPANT | VIEWER */
  role: GoalRole;
  /** [댓글 내용] 본문 텍스트 */
  text: string;
  /** [작성 시각] 표시용 작성 일시 */
  createdAt: string;
}

/** [목표 수행 기록] 동행원의 일별/건별 목표 인증 및 용돈이체 연계 이력 */
export interface ExecutionRecord {
  /** [기록 식별자] 수행 이력 ID */
  id: string;
  /** [목표 식별자] 소속 목표 ID */
  goalId: string;
  /** [동행원 식별자] 수행자 ID */
  companionId: string;
  /** [동행원 명칭] 수행자 이름 */
  companionName: string;
  /** [용돈 대상 여부] 자녀 등 용돈 보상 지급 대상 여부 */
  isAllowanceTarget?: boolean;
  /** [용돈 계좌 요약] 마스킹된 대표 입금계좌 표시 문자열 */
  allowanceAccount?: string;
  /** [수행 일자] 기록 날짜 */
  date: string;
  /** [수행 수치 문구] 화면 표시용 달성 수치 요약 */
  valueText: string;
  /** [수행 메모] 소감 및 상세 내용 */
  memo: string;
  /** [증빙 사진 URL] 첨부된 인증 사진 데이터/URL */
  photoUrl?: string;
  /** [사진 첨부 여부] 사진 인증 포함 여부 */
  hasPhoto?: boolean;
  /** [응원 수] 받은 응원 하트 수 */
  cheerCount: number;
  /** [사용자 응원 여부] 현재 사용자의 응원 토글 상태 */
  userCheered: boolean;
  /** [이력 댓글 목록] 해당 수행 기록의 댓글 피드 */
  comments: GoalComment[];
}

/** [목표 동행원] 목표 실천에 직접 참여하는 구성원 진행 현황 */
export interface CompanionUser {
  /** [동행원 식별자] 구성원 ID */
  id: string;
  /** [동행원 명칭] 표시 이름 */
  name: string;
  /** [용돈 대상 여부] 용돈 지급 대상 여부 */
  isAllowanceTarget?: boolean;
  /** [진행 문구] 현재 달성 요약 문구 */
  progress: string;
  /** [달성 상태] COMPLETED | IN_PROGRESS */
  status: 'COMPLETED' | 'IN_PROGRESS';
  /** [현재 누적 수치] 달성된 정량 수치 */
  currentValue: number;
  /** [개인 목표 수치] 개인별 할당 목표 수치 */
  targetValue: number;
  /** [달성률] 백분율(%) */
  achievementRate: number;
}

/** [목표 관람원] 목표 진행을 응원·조회하는 가족/지인 관람자 */
export interface ViewerUser {
  /** [관람원 식별자] 관람원 ID */
  id: string;
  /** [관람원 명칭] 표시 이름 */
  name: string;
  /** [관람 메모] 응원 역할/관계 메모 */
  note: string;
}

/** [모아목표 엔티티] 가족·모임 공동 목표 마스터 계약 */
export interface GoalItem {
  /** [목표 식별자] 목표 고유 ID */
  id: string;
  /** [목표 제목] 목표 명칭 */
  title: string;
  /** [목표 카테고리] HABIT | FINANCE | STUDY | BOOK | SAVING */
  category: GoalCategory;
  /** [카테고리 라벨] 화면 표시용 분류명 */
  categoryLabel: string;
  /** [진행 기간] 시작~종료 기간 문자열 */
  period: string;
  /** [잔여 일수] D-Day 표기 */
  dDay: string;
  /** [다음 일정] 차기 마감/브리핑 안내 문구 */
  nextSchedule: string;
  /** [내 역할] 현재 로그인 사용자의 목표 내 역할 */
  myRole: GoalRole;
  /** [진행 상태] IN_PROGRESS | COMPLETED | EXPIRED */
  status: GoalStatus;
  /** [전체 달성률] 백분율(%) */
  progressRate: number;
  /** [목표 기준값] 전체 목표 달성 기준 수치 */
  targetValue: number;
  /** [현재 누적값] 현재까지 누적된 달성 수치 */
  currentTotal: number;
  /** [측정 단위] 보 · 원 · 시간 · 권 등 */
  unit: string;
  /** [고정 규칙] 목표 달성 인정 규칙 */
  fixedRule: string;
  /** [입력 규칙] 수행 인증 시 입력 항목 안내 */
  inputRule: string;
  /** [동행원 목록] 실천 참여자 목록 */
  companions: CompanionUser[];
  /** [관람원 목록] 응원 참여자 목록 */
  viewers: ViewerUser[];
  /** [응원 수] 목표 전체 응원 횟수 */
  cheerCount: number;
  /** [사용자 응원 여부] 현재 사용자의 응원 상태 */
  userCheered: boolean;
  /** [목표 댓글 목록] 목표 공용 피드 댓글 */
  comments: GoalComment[];
  /** [수행 이력 목록] 인증 기록 타임라인 */
  records: ExecutionRecord[];
}
