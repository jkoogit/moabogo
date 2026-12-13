// ============================================================================
// src/contracts/user.ts
// 사용자(User) 및 인증 제공자 공유 계약 (SSOT)
// ============================================================================

/** [인증 제공자] 간편로그인 및 이메일 인증 공급자 유형 */
export type AuthProvider = 'KAKAO' | 'TOSS' | 'NAVER' | 'EMAIL';

/** [사용자] 모아보고 회원 마스터 계약 (users 테이블 대응) */
export interface User {
  /** [사용자 식별자] UUID v7 또는 회원 고유 ID */
  user_id: string;
  /** [이메일] 로그인 및 알림 수신 이메일 주소 */
  email: string;
  /** [닉네임] 화면 표시용 사용자 별칭 */
  nickname: string;
  /** [인증 제공자] 가입/로그인 채널 구분 */
  provider: AuthProvider;
  /** [제공자 식별자] 소셜 OAuth 또는 내부 공급자 연동 키 */
  provider_id: string;
  /** [개인 OCR API 키] 사용자 등록 외부 OCR 엔진 인증키 (선택) */
  personal_ocr_key?: string;
  /** [생성일시] ISO 8601 UTC 타임스탬프 */
  created_at: string;
}
