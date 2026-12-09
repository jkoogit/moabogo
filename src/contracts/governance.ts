// ============================================================================
// src/contracts/governance.ts
// 시스템 운영 거버넌스·RBAC·약관·긴급공지·마스터 코드 도메인 계약 (SSOT)
// ============================================================================

/** [금융 기능 컴플라이언스 통제] 송금 URL 생성·일일 상한·해외 IP 차단 정책 계약 */
export interface SystemFinancialCompliance {
  enableRemitUrlGeneration: boolean;
  allowGoalCheerRemit: boolean;
  allowMoaMoneyRemit: boolean;
  maxDailyRemitLimit: number;
  blockForeignIpRemit: boolean;
  complianceNotice: string;
}

/** [긴급 공지 표시 형식] */
export type NoticeModeType = 'TEXT' | 'MD' | 'IMAGE';

/** [긴급 공지 버튼 이동 대상 유형] */
export type NoticeTargetType = 'INTERNAL_SCREEN' | 'CONTENT_PATH' | 'EXTERNAL_URL';

/** [시스템 긴급 공지] 전역 배너·모달 안내 항목 계약 */
export interface SystemNoticeItem {
  id: string;
  title: string;
  isEnabled: boolean;
  mode: NoticeModeType;
  content: string;
  imageUrl?: string;
  hasButton: boolean;
  buttonText?: string;
  buttonTargetType?: NoticeTargetType;
  buttonUrl?: string;
  createdAt: string;
}

/** [RBAC 메뉴 항목] GNB·사이드바 및 비로그인 서비스 배너 메뉴 구성 계약 */
export interface MenuItem {
  id: string;
  name: string;
  category: '금융서비스' | '라이프협업' | '빠른입력' | '시스템운영' | string;
  isEnabled: boolean;
  path: string;
  order: number;
  icon?: string;
  requiredRole?: string;
  /** [서비스 배너 노출 여부] SCR-GNT-01 핵심 회원 서비스 배너 노출 여부 */
  isBannerVisible?: boolean;
  /** [배너 라벨] 우측 상단 배지 라벨 (예: 1인 다중 가계부) */
  bannerLabel?: string;
  /** [배너 설명] 카드 본문 설명 문구 */
  bannerDescription?: string;
  /** [배너 대상 화면 ID] 로그인 후 이동할 화면 ID (예: SCR-LED-01) */
  targetScreenId?: string;
  /** [배너 테마] emerald | indigo | amber */
  bannerTheme?: 'emerald' | 'indigo' | 'amber';
}

/** [RBAC 화면 항목] 화면별 라우트·권한·Markdown 설명 계약 */
export interface ScreenItem {
  id: string;
  name: string;
  route: string;
  requiredRole: string;
  descriptionMd: string;
  isEnabled: boolean;
  mappedRoleIds: string[];
  category: string;
}

/** [RBAC 권한 그룹] 역할별 허용 화면 매핑 계약 */
export interface RoleGroupItem {
  id: string;
  name: string;
  isEnabled: boolean;
  description?: string;
  userCount?: number;
  mappedScreenIds: string[];
}

/** [마스킹 계좌 요약] 백오피스 회원 조회용 비식별 계좌 정보 */
export interface UserBankAccountMasked {
  bankName: string;
  maskedAccountNo: string;
  accountHolder: string;
  alias?: string;
  isDefault: boolean;
}

/** [회원 개인설정 요약] 백오피스 조회용 개인화·알림 채널 요약 */
export interface UserPersonalSettings {
  theme: 'light' | 'dark' | 'dawn' | 'system';
  favoriteStoreName: string;
  ocrEngineName: string;
  maskedBankAccounts: UserBankAccountMasked[];
  notificationChannels: {
    emailVerified: boolean;
    pushAllowed: boolean;
    marketingAgreed: boolean;
  };
}

/** [관리 대상 회원] RBAC·운영 백오피스 회원 정보 계약 */
export interface ManagedUser {
  id: string;
  name: string;
  email: string;
  roleCode: string;
  status: 'ACTIVE' | 'SUSPENDED';
  isEmailVerified: boolean;
  joinedAt: string;
  lastLoginAt: string;
  personalSettings: UserPersonalSettings;
}

/** [약관 구분] 서비스 이용약관·개인정보·마케팅 동의 */
export type TermsCategoryType = 'SERVICE' | 'PRIVACY' | 'MARKETING';

/** [약관 개정 이력] 버전별 시행일·변경 요약 */
export interface TermsHistoryItem {
  id: string;
  version: string;
  effectiveDate: string;
  summary: string;
  isCurrent?: boolean;
  contentMarkdown?: string;
}

/** [약관 문서] Markdown 본문·버전·개정 이력 포함 계약 */
export interface TermsDocument {
  id: string;
  type: TermsCategoryType;
  typeLabel: string;
  title: string;
  version: string;
  effectiveDate: string;
  isCurrent: boolean;
  /** [표시 우선순위] 낮을수록 먼저 표시 */
  priority?: number;
  /** [필수 동의 여부] true: 필수, false: 선택 */
  isRequired?: boolean;
  contentMarkdown: string;
  history: TermsHistoryItem[];
}

/** [마스터 그룹 코드] 서비스 도메인별 공통 코드 그룹 정의 */
export interface MasterGroupCode {
  groupCode: string;
  groupName: string;
  category:
    | '장부'
    | '금융'
    | '지출이동'
    | '모아당번'
    | '모아목표'
    | '정산'
    | '모아데이'
    | '모아루틴'
    | '모아부릉';
  description: string;
  isSystemReadOnly: boolean;
}

/** [마스터 상세 코드] 그룹 코드 하위 항목 계약 */
export interface MasterDetailCode {
  groupCode: string;
  code: string;
  codeName: string;
  enName?: string;
  sortOrder: number;
  isDefault: boolean;
  isEnabled: boolean;
  metaBadge?: string;
  metaColor?: string;
  priority?: number;
  userField1?: string;
  userField2?: string;
  userField3?: string;
}
