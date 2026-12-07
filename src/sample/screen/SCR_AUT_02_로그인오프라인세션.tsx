import React, { useEffect, useState } from 'react';
import {
  ElmChk01,
  ElmInp01,
  ElmStt01,
  ElmSwt01,
  ElmTyp01,
} from '../../shared/ui';
import {
  ArrowLeft,
  Home,
  LogIn,
  ShieldCheck,
} from 'lucide-react';
import type { OfflineAuthProvider, OfflineAuthSession } from '../../contracts';
import { authRepository, offlineRepository } from '../../services/repositories';
import { ApiError } from '../../services/apiClient';
import {
  AuthFeedbackAlert,
  AuthFeedbackState,
  SocialAuthButtons,
} from './auth/AuthSharedParts';

export interface SCR_AUT_02_Props {
  onSuccessLogin?: () => void;
  onGoSignup?: () => void;
  onGoHome?: () => void;
  isOffline?: boolean;
  onToggleOffline?: () => void;
  onOpenOfflineViewer?: () => void;
}

export const SCR_AUT_02_로그인오프라인세션: React.FC<SCR_AUT_02_Props> = ({
  onSuccessLogin,
  onGoSignup,
  onGoHome,
  isOffline: externalIsOffline,
  onOpenOfflineViewer,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [keepOfflineSession, setKeepOfflineSession] = useState(true);

  const [is2FAEnabled, setIs2FAEnabled] = useState(false);
  const [is2FAStep, setIs2FAStep] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [challengeToken, setChallengeToken] = useState<string | null>(null);

  const [internalOffline, setInternalOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const isOffline =
    externalIsOffline !== undefined ? externalIsOffline : internalOffline;

  const [cachedSession, setCachedSession] = useState<OfflineAuthSession | null>(() =>
    offlineRepository.getSession()
  );
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(() =>
    offlineRepository.getPendingCount()
  );
  const [feedback, setFeedback] = useState<AuthFeedbackState | null>(null);

  useEffect(() => {
    void offlineRepository.hydrateSession().then((session) => {
      setCachedSession(session);
    });

    const syncSession = () => setCachedSession(offlineRepository.getSession());
    const syncQueue = () => setPendingQueueCount(offlineRepository.getPendingCount());

    const handleOnline = () => {
      setInternalOffline(false);
      setFeedback({
        type: 'info',
        message: '네트워크가 재연결되었습니다. 온라인 서버와 동기화할 수 있습니다.',
      });
    };
    const handleOffline = () => {
      setInternalOffline(true);
      setFeedback({
        type: 'info',
        message: '오프라인 모드로 전환되었습니다. IndexedDB 캐시 세션으로 무중단 로그인할 수 있습니다.',
      });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    const unsubSession = offlineRepository.subscribeSessionChange(syncSession);
    const unsubQueue = offlineRepository.subscribeQueueChange(syncQueue);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubSession();
      unsubQueue();
    };
  }, []);

  const persistSessionIfEnabled = (
    provider: OfflineAuthProvider,
    targetEmail: string,
    _userId?: string,
    nickname?: string,
  ) => {
    if (keepOfflineSession) {
      const issued = offlineRepository.issueSession({
        email: targetEmail,
        nickname: nickname || targetEmail.split('@')[0] || '사용자',
        provider,
      });
      setCachedSession(issued);
    } else {
      offlineRepository.revokeSession();
      setCachedSession(null);
    }
  };

  const handleSocialLogin = async (provider: '카카오' | '네이버' | '구글') => {
    if (isOffline) {
      setFeedback({
        type: 'error',
        message: '오프라인 상태에서는 외부 소셜 로그인을 사용할 수 없습니다. 아래 IndexedDB 캐시 세션을 이용해주세요.',
      });
      return;
    }
    const providerCode: OfflineAuthProvider =
      provider === '카카오' ? 'KAKAO' : provider === '네이버' ? 'NAVER' : 'GOOGLE';

    setFeedback({
      type: 'info',
      message: `[${provider}] 간편 로그인 진행 중... 서버 세션을 동기화합니다.`,
    });
    try {
      const res = await authRepository.socialLogin({
        provider: providerCode,
        nickname: `${provider} 사용자`,
        email: `${providerCode.toLowerCase()}@moabogo.app`,
        keepOfflineSession,
      });
      if (res.user) {
        persistSessionIfEnabled(providerCode, res.user.email, res.user.userId, res.user.nickname);
      }
      setFeedback({
        type: 'success',
        message: `[${provider}] 로그인 완료! ${
          keepOfflineSession ? '오프라인 세션이 안전하게 캐시되었습니다.' : ''
        }`,
      });
      window.setTimeout(() => {
        onSuccessLogin?.();
      }, 450);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : '소셜 로그인 처리 중 오류가 발생했습니다.';
      setFeedback({ type: 'error', message });
    }
  };

  const handleOfflineCachedLogin = () => {
    if (!cachedSession) {
      setFeedback({
        type: 'error',
        message: '유효한 IndexedDB 오프라인 세션 토큰이 없습니다. 온라인 상태에서 먼저 로그인해주세요.',
      });
      return;
    }
    setFeedback({
      type: 'success',
      message: `IndexedDB 캐시 세션(${cachedSession.maskedToken}) 검증 완료! 오프라인 대시보드로 진입합니다.`,
    });
    window.setTimeout(() => {
      onSuccessLogin?.();
    }, 500);
  };

  const handlePrimarySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setFeedback({
        type: 'error',
        message: '아이디(이메일)와 비밀번호를 모두 입력해주세요.',
      });
      return;
    }

    if (isOffline) {
      if (cachedSession && cachedSession.email.toLowerCase() === email.trim().toLowerCase()) {
        handleOfflineCachedLogin();
      } else {
        setFeedback({
          type: 'error',
          message: '오프라인 상태에서는 기기에 캐시된 계정의 IndexedDB 세션으로만 로그인할 수 있습니다.',
        });
      }
      return;
    }

    try {
      if (is2FAStep && challengeToken) {
        const res = await authRepository.verify2fa({
          challengeToken,
          code: twoFactorCode.trim(),
          keepOfflineSession,
        });
        if (res.user) {
          persistSessionIfEnabled('EMAIL', res.user.email, res.user.userId, res.user.nickname);
        }
        setFeedback({
          type: 'success',
          message: '2FA 인증 성공! 로그인 세션이 발급되었습니다.',
        });
        window.setTimeout(() => {
          onSuccessLogin?.();
        }, 450);
        return;
      }

      const res = await authRepository.loginEmail({
        email: email.trim(),
        password,
        keepOfflineSession,
      });

      if (res.requires2fa && res.challengeToken) {
        setChallengeToken(res.challengeToken);
        setIs2FAEnabled(true);
        setIs2FAStep(true);
        setFeedback({
          type: 'info',
          message: '2단계 인증(2FA)이 활성화된 계정입니다. OTP 보안 코드 6자리를 입력해주세요.',
        });
        return;
      }

      if (res.user) {
        persistSessionIfEnabled('EMAIL', res.user.email, res.user.userId, res.user.nickname);
      }
      setFeedback({
        type: 'success',
        message: keepOfflineSession
          ? '로그인 성공! 오프라인 세션 토큰이 안전하게 저장되었습니다.'
          : '온라인 로그인 성공!',
      });

      window.setTimeout(() => {
        onSuccessLogin?.();
      }, 450);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : '로그인 처리 중 오류가 발생했습니다.';
      setFeedback({ type: 'error', message });
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-start py-2 sm:py-4 px-2.5 sm:px-4 transition-colors">
      <div className="w-full max-w-md p-3.5 sm:p-5 rounded-2xl bg-white dark:bg-[#1a1a1e] border border-slate-200 dark:border-[#27272a] shadow-xs space-y-3.5 transition-colors">
        {/* Header */}
        <div className="text-center">
          <div className="flex justify-center items-center gap-2 mb-2 flex-wrap">
            <ElmStt01 type="INDIGO" label="SCR-AUT-02 · 세션 관리" />
          </div>
          <ElmTyp01
            title="모아보고 로그인 & 세션"
            className="items-center text-center"
          />
        </div>

        {/* 조건부 오프라인 캐시 진입 & 미동기화 대기열 알림 (평소 온라인 0건 시 숨김) */}
        {((isOffline && cachedSession) || pendingQueueCount > 0) && (
          <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 space-y-2 text-xs">
            {isOffline && cachedSession && (
              <button
                type="button"
                onClick={handleOfflineCachedLogin}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>저장된 계정으로 오프라인 로그인 ({cachedSession.email})</span>
              </button>
            )}
            {pendingQueueCount > 0 && onOpenOfflineViewer && (
              <button
                type="button"
                onClick={onOpenOfflineViewer}
                className="w-full text-left text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer flex items-center justify-between"
              >
                <span>오프라인 동기화 대기열 {pendingQueueCount}건</span>
                <span>확인 →</span>
              </button>
            )}
          </div>
        )}

        {/* 3대 소셜 1초 간편 로그인 */}
        {!is2FAStep && (
          <div className="space-y-2">
            <SocialAuthButtons mode="LOGIN" disabled={isOffline} onSelect={handleSocialLogin} />

            <div className="flex items-center gap-2 my-2">
              <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
              <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium whitespace-nowrap">
                또는 이메일 계정 로그인
              </span>
              <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
            </div>
          </div>
        )}

        <AuthFeedbackAlert feedback={feedback} />

        {/* 메인 로그인 / 2FA 폼 */}
        <form onSubmit={handlePrimarySubmit} className="space-y-3.5">
          {!is2FAStep ? (
            <>
              <ElmInp01
                label="아이디 / 이메일"
                value={email}
                onChange={setEmail}
                placeholder="name@example.com"
              />

              <ElmInp01
                label="비밀번호"
                type="password"
                value={password}
                onChange={setPassword}
                placeholder="비밀번호 입력"
              />

              <div className="pt-1">
                <ElmSwt01
                  checked={is2FAEnabled}
                  onChange={setIs2FAEnabled}
                  label="2단계 인증(2FA OTP) 보안 적용"
                  description="로그인 시 인증기 앱(Google OTP 등) 6자리 코드를 추가 확인합니다."
                  className="[&_span]:dark:text-zinc-200"
                />
              </div>

              <div className="pt-0.5">
                <ElmChk01
                  checked={keepOfflineSession}
                  onChange={setKeepOfflineSession}
                  label="이 기기에 로그인 세션 유지"
                />
              </div>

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
                  className="flex-1 min-h-[44px] py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>
                    {isOffline
                      ? '오프라인 캐시 로그인'
                      : is2FAEnabled
                      ? '다음 (2단계 OTP 인증)'
                      : '로그인'}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-200">
              <div className="p-3.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/60 space-y-2">
                <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-200 font-bold text-xs">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>2단계 보안 인증 (2FA OTP)</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed break-keep">
                  Google Authenticator 또는 OTP 보안 앱의 6자리 인증코드를 입력하세요. (테스트용:{' '}
                  <strong className="font-mono text-indigo-600 dark:text-indigo-400">654321</strong>)
                </p>
              </div>

              <ElmInp01
                label="OTP 인증코드 6자리"
                value={twoFactorCode}
                onChange={setTwoFactorCode}
                placeholder="예: 654321"
              />

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIs2FAStep(false);
                    setTwoFactorCode('');
                    setFeedback(null);
                  }}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-[#252529] hover:bg-slate-200 dark:hover:bg-[#2e2e33] text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>이전 단계</span>
                </button>

                <button
                  type="submit"
                  className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/20 transition-all whitespace-nowrap cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>2FA 인증 완료 및 로그인</span>
                </button>
              </div>
            </div>
          )}
        </form>

        {/* 하단 보조 링크 */}
        <div className="pt-2 border-t border-slate-100 dark:border-[#27272a] space-y-1 text-center text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center justify-center gap-2 text-[11px] flex-wrap">
            <button
              type="button"
              onClick={() =>
                setFeedback({
                  type: 'info',
                  message: '가입하신 이메일로 비밀번호 재설정 링크를 전송할 수 있습니다.',
                })
              }
              className="min-h-[36px] px-2 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer whitespace-nowrap"
            >
              비밀번호 찾기
            </button>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <button
              type="button"
              onClick={() =>
                setFeedback({
                  type: 'info',
                  message: '가입 시 인증한 이메일 또는 휴대폰 번호로 아이디를 조회합니다.',
                })
              }
              className="min-h-[36px] px-2 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer whitespace-nowrap"
            >
              아이디 찾기
            </button>
          </div>

          <div className="flex items-center justify-center gap-1 flex-wrap">
            <span>아직 모아보고 계정이 없으신가요?</span>
            <button
              type="button"
              onClick={onGoSignup}
              className="min-h-[44px] px-2 inline-flex items-center text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer whitespace-nowrap"
            >
              회원가입하기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
