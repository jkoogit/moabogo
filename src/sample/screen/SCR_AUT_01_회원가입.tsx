import React, { useEffect, useState } from 'react';
import {
  ElmChk01,
  ElmInp01,
  ElmMkd01,
  ElmStt01,
  ElmTyp01,
} from '../../shared/ui';
import {
  CheckCircle2,
  Clock,
  FileText,
  Home,
  UserPlus,
  WifiOff,
  X,
} from 'lucide-react';
import type { OfflineAuthProvider, TermsDocument } from '../../contracts';
import { useRepositories } from '../../app/RepositoryContext';
import { authRepository, offlineRepository } from '../../services/repositories';
import { fetchPublicSystemCatalog } from '../../services/repositories/governanceRepository';
import { ApiError } from '../../services/apiClient';
import {
  validatePasswordAgainstPolicy,
  type PasswordPolicyRule,
} from '../../shared/lib/passwordPolicy';
import {
  AuthFeedbackAlert,
  AuthFeedbackState,
  SocialAuthButtons,
} from './auth/AuthSharedParts';

export interface SCR_AUT_01_Props {
  onGoLogin?: () => void;
  onSuccessSignup?: () => void;
  onGoHome?: () => void;
  isOffline?: boolean;
}

export const SCR_AUT_01_회원가입: React.FC<SCR_AUT_01_Props> = ({
  onGoLogin,
  onSuccessSignup,
  onGoHome,
  isOffline: externalIsOffline,
}) => {
  const { dataSourceMode, repositories: { governance } } = useRepositories();
  const [internalOffline, setInternalOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const isOffline =
    externalIsOffline !== undefined ? externalIsOffline : internalOffline;

  const [email, setEmail] = useState('');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [nickname, setNickname] = useState('');
  const [passwordPolicy, setPasswordPolicy] = useState<PasswordPolicyRule>(() =>
    governance.getAuthSecurityConfig().passwordPolicy,
  );
  const [emailCode, setEmailCode] = useState('');
  const [isCodeSent, setIsCodeSent] = useState(false);
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [verificationToken, setVerificationToken] = useState('');
  const [timerSeconds, setTimerSeconds] = useState(180);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  const [managedTerms, setManagedTerms] = useState<TermsDocument[]>(() =>
    governance.listManagedTerms()
  );
  const [agreedMap, setAgreedMap] = useState<Record<string, boolean>>({});
  const [activeTermModal, setActiveTermModal] = useState<TermsDocument | null>(null);
  const [feedback, setFeedback] = useState<AuthFeedbackState | null>(null);
  const [socialSignupState, setSocialSignupState] = useState<{
    token: string;
    provider: OfflineAuthProvider;
  } | null>(null);

  useEffect(() => {
    try {
      if (typeof sessionStorage === 'undefined') return;
      let signupToken = sessionStorage.getItem('moabogo_oauth_signup_token');
      if (signupToken) {
        sessionStorage.removeItem('moabogo_oauth_signup_token');
      } else if (typeof window !== 'undefined') {
        const sp = new URLSearchParams(window.location.search);
        const urlToken = sp.get('oauth_signup');
        if (urlToken) {
          signupToken = urlToken;
          sp.delete('oauth_signup');
          const nextSearch = sp.toString();
          window.history.replaceState({}, '', `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`);
        }
      }
      if (!signupToken) return;
      void authRepository
        .getOAuthSignupProfile(signupToken)
        .then((res) => {
          const p = res.profile;
          setSocialSignupState({ token: signupToken, provider: p.provider });
          const isDefaultSocialName =
            p.nickname === '카카오 회원' || p.nickname === '네이버 회원' || p.nickname === 'Google 회원';
          if (p.nickname && !isDefaultSocialName) setNickname(p.nickname);
          if (p.email) setEmail(p.email);
          setFeedback({
            type: 'success',
            message: `[${p.provider}] 본인인증이 완료되었습니다. 아래 회원 정보와 약관을 확인한 뒤 [회원가입]을 완료해주세요.`,
          });
        })
        .catch((err) => {
          setFeedback({
            type: 'error',
            message: err instanceof ApiError ? err.message : '소셜 인증 정보를 불러오지 못했습니다.',
          });
        });
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchPublicSystemCatalog({ mode: dataSourceMode, isOffline })
      .then((catalog) => {
        if (cancelled) return;
        const resolved =
          catalog.terms.length > 0 ? catalog.terms : governance.listManagedTerms();
        const sorted = [...resolved].sort(
          (a, b) => (a.priority ?? 999) - (b.priority ?? 999),
        );
        setManagedTerms(sorted);
        if (catalog.passwordPolicy) {
          setPasswordPolicy(catalog.passwordPolicy);
        }
        setAgreedMap((prev) => {
          const next = { ...prev };
          for (const t of sorted) {
            if (next[t.id] === undefined) {
              const required = t.isRequired ?? t.type !== 'MARKETING';
              next[t.id] = required;
            }
          }
          return next;
        });
      })
      .catch(() => {
        if (cancelled) return;
        const fallback = governance.listManagedTerms();
        setManagedTerms(fallback);
      });
    return () => {
      cancelled = true;
    };
  }, [dataSourceMode, isOffline, governance]);

  useEffect(() => {
    const onOnline = () => setInternalOffline(false);
    const onOffline = () => setInternalOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (isTimerRunning && timerSeconds > 0) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => prev - 1);
      }, 1000);
    } else if (timerSeconds === 0 && isTimerRunning) {
      setIsTimerRunning(false);
      setFeedback({
        type: 'error',
        message: '인증 유효시간(3분)이 만료되었습니다. 인증번호를 재요청해주세요.',
      });
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerRunning, timerSeconds]);

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remainderSecs = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(remainderSecs).padStart(2, '0')}`;
  };

  const isAllAgreed =
    managedTerms.length > 0 && managedTerms.every((t) => Boolean(agreedMap[t.id]));
  const handleToggleAllAgreed = () => {
    const nextVal = !isAllAgreed;
    const nextMap: Record<string, boolean> = {};
    for (const t of managedTerms) {
      nextMap[t.id] = nextVal;
    }
    setAgreedMap(nextMap);
  };

  const handleEmailChange = (val: string) => {
    setEmail(val);
    if (isCodeSent || isEmailVerified || verificationToken) {
      setIsCodeSent(false);
      setIsEmailVerified(false);
      setVerificationToken('');
      setEmailCode('');
      setIsTimerRunning(false);
      setTimerSeconds(180);
    }
  };

  const handleSendCode = async () => {
    if (isOffline) {
      setFeedback({
        type: 'error',
        message: '오프라인 상태에서는 이메일 인증번호를 발송할 수 없습니다.',
      });
      return;
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setFeedback({
        type: 'error',
        message: '유효한 이메일 주소를 입력해주세요.',
      });
      return;
    }
    setIsSendingCode(true);
    try {
      const sendRes = await authRepository.sendEmailVerification({ email: trimmedEmail });
      setIsCodeSent(true);
      setTimerSeconds(sendRes.expiresInSeconds || 180);
      setIsTimerRunning(true);
      setEmailCode('');
      setIsEmailVerified(false);
      setVerificationToken('');
      setFeedback({
        type: 'info',
        message:
          sendRes.deliveryMode === 'DEV_CONSOLE'
            ? `개발 모드(${trimmedEmail}): 서버 콘솔 로그에서 6자리 인증번호를 확인해 입력해주세요.`
            : `인증번호가 ${trimmedEmail}로 발송되었습니다. 메일함을 확인해주세요.`,
      });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : '인증번호 발송 중 오류가 발생했습니다.';
      setFeedback({ type: 'error', message });
    } finally {
      setIsSendingCode(false);
    }
  };

  const handleVerifyCode = async () => {
    if (timerSeconds === 0) {
      setFeedback({
        type: 'error',
        message: '인증 유효시간이 만료되었습니다. [재발송] 버튼을 눌러주세요.',
      });
      return;
    }
    const trimmedCode = emailCode.trim();
    if (!/^\d{6}$/.test(trimmedCode)) {
      setFeedback({
        type: 'error',
        message: '6자리 숫자 인증번호를 정확히 입력해주세요.',
      });
      return;
    }
    setIsVerifyingCode(true);
    try {
      const verifyRes = await authRepository.verifyEmailVerification({
        email: email.trim(),
        code: trimmedCode,
      });
      setVerificationToken(verifyRes.verificationToken || '');
      setIsEmailVerified(true);
      setIsTimerRunning(false);
      setFeedback({
        type: 'success',
        message: '이메일 본인 인증이 성공적으로 완료되었습니다.',
      });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : '인증번호가 일치하지 않습니다.';
      setFeedback({ type: 'error', message });
    } finally {
      setIsVerifyingCode(false);
    }
  };

  const handleSocialSignup = async (provider: '카카오' | '네이버' | '구글') => {
    if (isOffline) {
      setFeedback({
        type: 'error',
        message: '오프라인 상태에서는 소셜 간편가입을 이용할 수 없습니다.',
      });
      return;
    }
    const providerCode: OfflineAuthProvider =
      provider === '카카오' ? 'KAKAO' : provider === '네이버' ? 'NAVER' : 'GOOGLE';

    setFeedback({
      type: 'info',
      message: `[${provider}] 소셜 계정 연동 가입이 진행됩니다. 잠시만 기다려주세요...`,
    });
    try {
      const providerStatus = await authRepository
        .getOAuthProviders()
        .then((res) => res.providers.find((p) => p.provider === providerCode))
        .catch(() => undefined);

      if (providerStatus?.configured) {
        window.location.assign(
          `/api/v1/auth/oauth/${providerCode.toLowerCase()}/authorize?mode=SIGNUP`,
        );
        return;
      }

      const res = await authRepository.socialLogin({
        provider: providerCode,
        providerId: `${providerCode.toLowerCase()}_dev_user`,
        nickname: `${provider} 회원`,
        email: `${providerCode.toLowerCase()}_dev@moabogo.local`,
        keepOfflineSession: true,
      });
      if (res.user) {
        offlineRepository.issueSession({
          email: res.user.email,
          nickname: res.user.nickname,
          provider: providerCode,
        });
      }
      setFeedback({
        type: 'success',
        message: `[${provider}] 간편 회원가입 완료! [내 개인 가계부]와 오프라인 세션이 생성되었습니다.`,
      });
      window.setTimeout(() => {
        onSuccessSignup?.();
      }, 450);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : '소셜 회원가입 처리 중 오류가 발생했습니다.';
      setFeedback({ type: 'error', message });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOffline) {
      setFeedback({
        type: 'error',
        message: '네트워크 연결 후 회원가입을 완료해주세요. 기존 회원은 로그인 화면의 오프라인 세션을 이용할 수 있습니다.',
      });
      return;
    }
    if (!nickname.trim()) {
      setFeedback({ type: 'error', message: '사용자 닉네임을 입력해주세요.' });
      return;
    }

    const missingRequired = managedTerms.some((t) => {
      const required = t.isRequired ?? t.type !== 'MARKETING';
      return required && !agreedMap[t.id];
    });
    if (missingRequired) {
      setFeedback({ type: 'error', message: '필수 이용약관 및 개인정보 수집에 동의해주세요.' });
      return;
    }

    const agreementsPayload = managedTerms.map((t) => ({
      termTypeCode: t.type,
      termVersionCode: t.version || 'v1.0',
      agreed: Boolean(agreedMap[t.id]),
    }));

    if (socialSignupState) {
      try {
        const res = await authRepository.signupSocial({
          oauthSignupToken: socialSignupState.token,
          nickname: nickname.trim(),
          email: email.trim() || undefined,
          agreements: agreementsPayload,
          keepOfflineSession: true,
        });
        if (res.user) {
          offlineRepository.issueSession({
            email: res.user.email,
            nickname: res.user.nickname,
            provider: socialSignupState.provider,
          });
        }
        setFeedback({
          type: 'success',
          message: `[${socialSignupState.provider}] 회원가입이 완료되었습니다! 대시보드로 이동합니다.`,
        });
        window.setTimeout(() => {
          onSuccessSignup?.();
        }, 450);
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : '소셜 회원가입 처리 중 오류가 발생했습니다.';
        setFeedback({ type: 'error', message });
      }
      return;
    }

    const trimmedLoginId = loginId.trim();
    if (!trimmedLoginId || !/^[a-zA-Z0-9_-]{4,30}$/.test(trimmedLoginId)) {
      setFeedback({
        type: 'error',
        message: '사용자 ID는 4~30자의 영문, 숫자, _, - 만 사용할 수 있습니다.',
      });
      return;
    }
    if (!isEmailVerified) {
      setFeedback({ type: 'error', message: '이메일 인증을 완료해주세요.' });
      return;
    }
    const pwCheck = validatePasswordAgainstPolicy(password, passwordPolicy);
    if (!pwCheck.valid) {
      setFeedback({ type: 'error', message: pwCheck.message || '비밀번호 규칙을 확인해주세요.' });
      return;
    }
    if (passwordConfirm && password !== passwordConfirm) {
      setFeedback({ type: 'error', message: '비밀번호와 비밀번호 확인이 일치하지 않습니다.' });
      return;
    }

    try {
      const res = await authRepository.signupEmail({
        email: email.trim(),
        password,
        nickname: nickname.trim(),
        loginId: trimmedLoginId,
        emailVerificationToken: verificationToken,
        agreements: agreementsPayload,
        keepOfflineSession: true,
      });

      if (res.user) {
        offlineRepository.issueSession({
          email: res.user.email,
          nickname: res.user.nickname,
          provider: 'EMAIL',
        });
      }

      setFeedback({
        type: 'success',
        message: '회원가입이 완료되었습니다! [내 개인 가계부]와 오프라인 세션 토큰이 생성되었습니다.',
      });
      window.setTimeout(() => {
        onSuccessSignup?.();
      }, 450);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.status === 409
            ? '이미 가입된 이메일 주소입니다. 로그인 화면으로 이동해주세요.'
            : err.message
          : '회원가입 처리 중 오류가 발생했습니다.';
      setFeedback({ type: 'error', message });
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-start py-2 sm:py-4 px-2.5 sm:px-4 transition-colors">
      <div className="w-full max-w-md p-3.5 sm:p-5 rounded-2xl bg-white dark:bg-[#1a1a1e] border border-slate-200 dark:border-[#27272a] shadow-sm space-y-3.5 transition-colors">
        {/* Header */}
        <div className="text-center">
          <div className="flex justify-center mb-2">
            <ElmStt01 type="INDIGO" label="SCR-AUT-01 · 3초 간편 시작" />
          </div>
          <ElmTyp01
            title="모아보고 회원가입"
            className="items-center text-center"
          />
        </div>

        {/* 오프라인 단절 가드레일 안내 */}
        {isOffline && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 space-y-2">
            <div className="flex items-start gap-2">
              <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span className="leading-snug break-keep font-semibold">
                네트워크가 단절되어 신규 회원가입이 일시 제한됩니다. 기존 회원은 IndexedDB 캐시 세션으로 로그인할 수 있습니다.
              </span>
            </div>
            {onGoLogin && (
              <button
                type="button"
                onClick={onGoLogin}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                오프라인 세션 로그인(SCR-AUT-02)으로 이동
              </button>
            )}
          </div>
        )}

        {/* 3대 소셜 간편가입 또는 소셜 인증 완료 배지 */}
        {socialSignupState ? (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>[{socialSignupState.provider}] 소셜 본인인증 완료</span>
            </div>
            <button
              type="button"
              onClick={() => setSocialSignupState(null)}
              className="text-[11px] underline text-slate-500 hover:text-slate-700 dark:text-slate-400 cursor-pointer"
            >
              초기화
            </button>
          </div>
        ) : (
          <>
            <SocialAuthButtons mode="SIGNUP" disabled={isOffline} onSelect={handleSocialSignup} />

            {/* 구분선 */}
            <div className="flex items-center gap-2 my-2">
              <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
              <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium whitespace-nowrap">
                또는 이메일 ID/PW 가입
              </span>
              <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
            </div>
          </>
        )}

        {/* 회원가입 폼 */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <ElmInp01
            label="사용자 닉네임"
            value={nickname}
            onChange={setNickname}
            placeholder={
              socialSignupState
                ? socialSignupState.provider === 'KAKAO'
                  ? '카카오 회원'
                  : socialSignupState.provider === 'NAVER'
                    ? '네이버 회원'
                    : 'Google 회원'
                : '사용할 닉네임을 입력해주세요'
            }
          />

          {socialSignupState ? (
            <ElmInp01
              label="이메일 주소 (선택)"
              value={email}
              onChange={setEmail}
              placeholder="name@example.com"
            />
          ) : (
            <>
              <ElmInp01
                label="사용자 ID"
                value={loginId}
                onChange={setLoginId}
                placeholder="4~30자 영문/숫자/_/- 조합"
              />

          {/* 이메일 주소 및 인증번호 발송 (360px min-w-0 보정) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 leading-none">
              이메일 주소
            </label>
            <div className="flex items-stretch gap-2">
              <div className="flex-1 min-w-0">
                <ElmInp01
                  value={email}
                  onChange={handleEmailChange}
                  placeholder="name@example.com"
                  disabled={isEmailVerified || isOffline}
                />
              </div>
              <button
                type="button"
                onClick={handleSendCode}
                disabled={isEmailVerified || isOffline || isSendingCode}
                className="min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 dark:hover:bg-slate-600 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white text-xs font-semibold shrink-0 transition-colors whitespace-nowrap cursor-pointer flex items-center justify-center"
              >
                {isEmailVerified ? '인증완료' : isSendingCode ? '발송중...' : isCodeSent ? '재발송' : '인증요청'}
              </button>
            </div>
          </div>

          {isCodeSent && !isEmailVerified && (
            <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/50 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-indigo-950 dark:text-indigo-200 flex items-center gap-1 flex-wrap">
                  <span>6자리 인증번호 입력</span>
                </span>
                <span className="text-xs font-mono font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1 whitespace-nowrap">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{formatTimer(timerSeconds)}</span>
                </span>
              </div>
              <div className="flex items-stretch gap-2">
                <div className="flex-1 min-w-0">
                  <ElmInp01
                    value={emailCode}
                    onChange={setEmailCode}
                    placeholder="인증번호 6자리"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleVerifyCode}
                  disabled={isVerifyingCode}
                  className="min-h-[44px] px-4 sm:px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] disabled:opacity-50 text-white text-xs font-bold shrink-0 transition-all shadow-xs cursor-pointer whitespace-nowrap flex items-center justify-center"
                >
                  {isVerifyingCode ? '확인중...' : '확인'}
                </button>
              </div>
            </div>
          )}

          {isEmailVerified && (
            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>이메일 본인 인증이 정상 완료되었습니다.</span>
            </div>
          )}

          <ElmInp01
            label="비밀번호"
            type="password"
            value={password}
            onChange={setPassword}
            placeholder="8자 이상 영문/숫자/특수문자 조합"
          />

          <ElmInp01
            label="비밀번호 확인"
            type="password"
            value={passwordConfirm}
            onChange={setPasswordConfirm}
            placeholder="비밀번호 다시 입력"
          />
          </>
          )}

          <AuthFeedbackAlert feedback={feedback} />

          {/* 약관 동의 (360px flex-wrap & 터치 타깃 보강) */}
          <div className="pt-2.5 space-y-2 border-t border-slate-100 dark:border-[#27272a]">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#202024] border border-slate-200 dark:border-slate-800">
              <ElmChk01
                checked={isAllAgreed}
                onChange={handleToggleAllAgreed}
                label="[전체 동의] 이용약관 및 개인정보 수집 모두 동의"
                className="font-bold text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="pl-1 space-y-1.5">
              {managedTerms.map((term) => {
                const isRequired = term.isRequired ?? term.type !== 'MARKETING';
                const prefix = isRequired ? '[필수]' : '[선택]';
                return (
                  <div
                    key={term.id}
                    className="flex items-center justify-between gap-2 flex-wrap"
                  >
                    <ElmChk01
                      checked={Boolean(agreedMap[term.id])}
                      onChange={(checked) =>
                        setAgreedMap((prev) => ({ ...prev, [term.id]: checked }))
                      }
                      label={`${prefix} ${term.title}`}
                    />
                    <button
                      type="button"
                      onClick={() => setActiveTermModal(term)}
                      className="min-h-[36px] px-2 text-[11px] text-slate-500 dark:text-slate-400 hover:text-indigo-600 underline whitespace-nowrap cursor-pointer shrink-0 inline-flex items-center gap-1"
                    >
                      <FileText className="w-3 h-3" />
                      <span>내용 확인</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 제출 버튼 */}
          <div className="flex items-center gap-2 mt-4">
            {onGoHome && (
              <button
                type="button"
                onClick={onGoHome}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-[#27272a] bg-slate-100 hover:bg-slate-200 dark:bg-[#252529] dark:hover:bg-[#2e2e33] text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0 whitespace-nowrap shadow-2xs"
                title="모아보고 홈으로 이동"
              >
                <Home className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                <span>홈</span>
              </button>
            )}
            <button
              type="submit"
              disabled={isOffline}
              className="flex-1 min-h-[44px] py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 active:scale-[0.99] text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>{isOffline ? '오프라인 중 가입 제한' : '회원가입'}</span>
            </button>
          </div>
        </form>

        {/* 로그인 전환 링크 */}
        <div className="pt-1 text-center text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1 flex-wrap">
          <span>이미 계정이 있으신가요?</span>
          <button
            type="button"
            onClick={onGoLogin}
            className="min-h-[44px] px-2 inline-flex items-center text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer whitespace-nowrap"
          >
            로그인하기
          </button>
        </div>
      </div>

      {/* 시스템 설정 약관 Markdown 상세 팝업 */}
      {activeTermModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${activeTermModal.title} 전문`}
            className="w-full max-w-lg max-h-[80vh] rounded-2xl bg-white dark:bg-[#1a1a1e] border border-slate-200 dark:border-[#27272a] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-[#27272a] shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  {activeTermModal.title}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  버전 {activeTermModal.version} · 시행일 {activeTermModal.effectiveDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTermModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                aria-label="약관 팝업 닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 text-xs">
              <ElmMkd01
                value={activeTermModal.contentMarkdown}
                readOnly
                defaultMode="preview"
              />
            </div>
            <div className="px-4 py-3 border-t border-slate-200 dark:border-[#27272a] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setActiveTermModal(null)}
                className="min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                확인
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
