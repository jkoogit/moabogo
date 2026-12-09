// ============================================================================
// src/shared/lib/passwordPolicy.ts
// 시스템 설정 기반 비밀번호 규칙 검증 순수 유틸리티 (프론트/백엔드 공용)
// ============================================================================

export interface PasswordPolicyRule {
  minLength: number;
  requireUppercase?: boolean;
  requireLowercase?: boolean;
  allowedSpecialChars?: string;
  requireSpecialChar?: boolean;
}

export interface PasswordValidationResult {
  valid: boolean;
  message?: string;
}

/**
 * [비밀번호 정책 검증]
 * - 최소 자리수(`minLength`) 검사
 * - 대문자(`requireUppercase`) / 소문자(`requireLowercase`) 포함 여부 검사
 * - 특수문자(`allowedSpecialChars`): 빈 문자열이면 무시(체크 안 함), 값이 있으면 해당 문자군 중 1자 이상 포함 필수
 */
export function validatePasswordAgainstPolicy(
  password: string,
  policy: PasswordPolicyRule,
): PasswordValidationResult {
  const minLen = Math.max(4, Number(policy.minLength) || 8);
  if (!password || password.length < minLen) {
    return {
      valid: false,
      message: `비밀번호는 최소 ${minLen}자 이상이어야 합니다.`,
    };
  }
  if (policy.requireUppercase && !/[A-Z]/.test(password)) {
    return {
      valid: false,
      message: '비밀번호에 영문 대문자(A-Z)를 1자 이상 포함해주세요.',
    };
  }
  if (policy.requireLowercase && !/[a-z]/.test(password)) {
    return {
      valid: false,
      message: '비밀번호에 영문 소문자(a-z)를 1자 이상 포함해주세요.',
    };
  }
  const allowedSpecial = (policy.allowedSpecialChars ?? '').trim();
  if (allowedSpecial.length > 0) {
    const hasAllowedSpecial = [...password].some((ch) => allowedSpecial.includes(ch));
    if (!hasAllowedSpecial) {
      return {
        valid: false,
        message: `비밀번호에 허용된 특수문자(${allowedSpecial})를 1자 이상 포함해주세요.`,
      };
    }
  }
  return { valid: true };
}
