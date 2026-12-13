// ============================================================================
// src/sample/screen/SCR_MYP_01_마이페이지.tsx
// 마이페이지 & 개인 프로필 허브 (MyPage & Personal Activity Hub)
// - 사용자 프로필 & 3대 소셜 연동 상태 & 계정 보안 등급
// - 대표 송금/수신 계좌 관리 (토스/카카오 딥링크 및 원터치 복사)
// - 참여 가계부·모임 요약 및 내 RBAC 권한 (OWNER/ADMIN/MEMBER)
// - 4대 라이프 서비스 실시간 통합 현황 (내 당번·목표·일정·루틴)
// - 360px 모바일 반응형 및 Elm 디자인 토큰 표준화
// ============================================================================

import React, { useState, useEffect } from 'react';
import {
  User,
  ShieldCheck,
  CreditCard,
  Wallet,
  Sparkles,
  Calendar,
  Repeat,
  CheckCircle2,
  Copy,
  ExternalLink,
  ChevronRight,
  Settings,
  Mail,
  Trophy,
  Flame,
  Clock,
  Plus,
  Edit3,
  Check,
  Star,
  Layers,
  ArrowUpRight,
  Eye,
  EyeOff,
  Users,
  UserX,
} from 'lucide-react';
import { ElmTyp01, ElmToast01, ElmInp01, ElmSel01 } from '../../shared/ui';
import type { UserBankAccount } from '../../contracts';
import { useRepositories } from '../../app/RepositoryContext';
import { authRepository, offlineRepository } from '../../services/repositories';
import { maskAccountNumber } from '../../shared/lib/securityGuards';

export interface SCR_MYP_01_Props {
  onNavigateToSettings?: () => void;
  onNavigateToLedger?: () => void;
  onNavigateToDay?: () => void;
  onNavigateToRoutine?: () => void;
  onNavigateToDuty?: () => void;
  onNavigateToGoal?: () => void;
  onWithdrawSuccess?: () => void;
}

export const SCR_MYP_01_마이페이지: React.FC<SCR_MYP_01_Props> = ({
  onNavigateToSettings,
  onNavigateToLedger,
  onNavigateToDay,
  onNavigateToRoutine,
  onNavigateToDuty,
  onNavigateToGoal,
  onWithdrawSuccess,
}) => {
  const { dataSourceMode, repositories: { preferences } } = useRepositories();
  // 1. 계좌 상태 (실 DB user_accounts 우선, LOCAL_ONLY 시 로컬 어댑터)
  const [bankAccounts, setBankAccounts] = useState<UserBankAccount[]>(() =>
    dataSourceMode === 'LOCAL_ONLY' ? preferences.getUserBankAccounts('u-1001-koo') : []
  );
  const [revealedAccounts, setRevealedAccounts] = useState<Record<string, string>>({});
  const [showMaskedAccount, setShowMaskedAccount] = useState<Record<string, boolean>>({});
  const [profileVersion, setProfileVersion] = useState<number | undefined>(undefined);

  // 2. 프로필 정보 상태
  const [userProfile, setUserProfile] = useState({
    name: '사용자',
    nickname: '사용자',
    email: '-',
    joinedDate: '-',
    role: 'ROLE_MEMBER',
    securityLevel: '표준',
    socialKakao: false,
    socialNaver: false,
    socialGoogle: false,
  });

  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [pendingMerges, setPendingMerges] = useState<
    Array<{
      id: number;
      requesterUserId: number;
      targetUserId: number;
      targetProviderCode: 'LOCAL' | 'KAKAO' | 'NAVER' | 'GOOGLE';
      statusCode: string;
      failedAttempts: number;
      lockedUntil: string | null;
      expiresAt: string;
      createdAt: string;
    }>
  >([]);
  const [mergePin, setMergePin] = useState('');
  const [mergeBusy, setMergeBusy] = useState(false);
  const [approveModalItem, setApproveModalItem] = useState<{
    id: number;
    requesterUserId: number;
    targetUserId: number;
    targetProviderCode: string;
  } | null>(null);
  const [selectedMainUserId, setSelectedMainUserId] = useState<number | null>(null);
  const [approveDoubleChecked, setApproveDoubleChecked] = useState(false);
  const [createMergeModal, setCreateMergeModal] = useState<{
    provider: 'KAKAO' | 'NAVER' | 'GOOGLE';
    targetUserId: string;
    targetProviderId: string;
    pin: string;
    agreed: boolean;
  } | null>(null);
  const [mergedLogoutNotice, setMergedLogoutNotice] = useState(false);

  useEffect(() => {
    if (dataSourceMode === 'LOCAL_ONLY' || !authRepository.getAccessToken()) return;
    let cancelled = false;
    void authRepository
      .getMe()
      .then((me) => {
        if (cancelled) return;
        setCurrentUserId(Number(me.userId));
        setProfileVersion(me.version);
        setUserProfile({
          name: me.nickname,
          nickname: me.nickname,
          email: me.email || '-',
          joinedDate: me.createdAt ? me.createdAt.slice(0, 10) : '-',
          role: me.roleCode || 'ROLE_MEMBER',
          securityLevel: me.twoFactorEnabled ? '우수 (2FA OTP 활성)' : '표준 (이메일/소셜 인증)',
          socialKakao: me.provider === 'KAKAO',
          socialNaver: me.provider === 'NAVER',
          socialGoogle: me.provider === 'GOOGLE',
        });
      })
      .catch(() => {
        // API_ONLY 에서는 데모 프로필 노출 금지
      });

    void authRepository
      .listUserIdentities()
      .then((res) => {
        if (cancelled || !res.items?.length) return;
        const providers = new Set(res.items.map((i) => i.providerCode));
        setUserProfile((prev) => ({
          ...prev,
          socialKakao: providers.has('KAKAO'),
          socialNaver: providers.has('NAVER'),
          socialGoogle: providers.has('GOOGLE'),
        }));
      })
      .catch(() => undefined);

    void authRepository
      .listPendingMergeRequests({ includeHistory: true })
      .then((res) => {
        if (!cancelled) setPendingMerges(res.items ?? []);
      })
      .catch(() => undefined);

    void preferences
      .fetchUserAccounts({ mode: dataSourceMode })
      .then((items) => {
        if (cancelled) return;
        setBankAccounts(
          items.map((item) => ({
            id: item.accountId,
            userId: 'me',
            bankName: item.bankName,
            accountNo: item.accountNoMasked,
            accountHolder: item.accountHolderName,
            alias: item.aliasName || item.bankName,
            isDefault: item.isDefault,
            assignedPurposes: item.assignedPurposes as UserBankAccount['assignedPurposes'],
            createdAt: new Date().toISOString().slice(0, 10),
          })),
        );
      })
      .catch(() => {
        // API_ONLY 에서는 빈 목록 유지
      });

    return () => {
      cancelled = true;
    };
  }, [dataSourceMode, preferences]);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isConfirmingWithdraw, setIsConfirmingWithdraw] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(`${label} 복사되었습니다: ${text}`);
        return;
      }
    } catch {
      // Fallback for unfocused document or restricted clipboard context
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      showToast(`${label} 복사되었습니다: ${text}`);
    } catch {
      showToast(`복사 권한이 제한되어 있습니다. 직접 선택하여 복사해주세요.`);
    }
  };

  const resolveAccountForAction = async (acc: UserBankAccount): Promise<string> => {
    if (revealedAccounts[acc.id]) return revealedAccounts[acc.id];
    if (dataSourceMode !== 'LOCAL_ONLY' && authRepository.getAccessToken()) {
      try {
        const revealed = await preferences.revealUserAccount(acc.id, { mode: dataSourceMode });
        setRevealedAccounts((prev) => ({ ...prev, [acc.id]: revealed.accountNo }));
        return revealed.accountNo;
      } catch {
        // 마스킹된 값 폴백 방지
      }
    }
    return acc.accountNo;
  };

  const handleSetDefaultAccount = async (accountId: string) => {
    if (dataSourceMode !== 'LOCAL_ONLY' && authRepository.getAccessToken()) {
      try {
        await preferences.setDefaultUserAccount(accountId, { mode: dataSourceMode });
      } catch (err) {
        showToast(err instanceof Error ? `대표계좌 변경 실패: ${err.message}` : '대표계좌 변경 실패');
        return;
      }
    }
    const updated = bankAccounts.map((acc) => ({
      ...acc,
      isDefault: acc.id === accountId,
    }));
    setBankAccounts(updated);
    if (dataSourceMode === 'LOCAL_ONLY') {
      preferences.saveUserBankAccounts(updated, 'u-1001-koo');
    }
    showToast('대표 송금계좌가 변경되었습니다.');
  };

  const defaultAccount = bankAccounts.find((a) => a.isDefault) || bankAccounts[0];

  return (
    <div className="w-full max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-6">
      {/* 1. 상단 타이틀 헤더 */}
      <section className="bg-white dark:bg-[#131926] border border-slate-200/90 dark:border-zinc-800 rounded-xl p-4 sm:p-5 shadow-xs">
        <ElmTyp01
          title="마이페이지 & 개인 프로필"
          badge="SCR-MYP-01"
          subtitle="내 프로필 • 대표 송금계좌 • 참여 가계부 • 4대 라이프(당번·목표·일정·루틴) 개인 통합 활동 허브"
          actions={
            <button
              type="button"
              onClick={onNavigateToSettings}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>환경설정</span>
            </button>
          }
        />
      </section>

      {/* 2. 개인 프로필 & 보안/소셜 계정 카드 */}
      <section className="bg-white dark:bg-[#131926] border border-slate-200/90 dark:border-zinc-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-zinc-800">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white flex items-center justify-center font-bold text-xl shadow-md shrink-0">
              구
            </div>
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100">
                  {userProfile.name}
                </h2>
                <span className="text-xs text-slate-500 dark:text-zinc-400 font-medium">
                  @{userProfile.nickname}
                </span>
                <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  {userProfile.role}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 truncate">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                <span>{userProfile.email}</span>
                <span>·</span>
                <span>{userProfile.joinedDate}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            <div className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>보안: {userProfile.securityLevel}</span>
            </div>
          </div>
        </div>

        {/* 소셜 계정 연동 상태 칩 */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-slate-500 dark:text-zinc-400 font-medium">
            소셜 계정 연동 상태:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { code: 'KAKAO', label: '카카오', linked: userProfile.socialKakao },
                { code: 'NAVER', label: '네이버', linked: userProfile.socialNaver },
                { code: 'GOOGLE', label: '구글', linked: userProfile.socialGoogle },
              ] as const
            ).map((ch) => (
              <button
                key={ch.code}
                type="button"
                disabled={ch.linked}
                onClick={() => {
                  if (ch.linked) return;
                  setCreateMergeModal({
                    provider: ch.code,
                    targetUserId: '',
                    targetProviderId: '',
                    pin: '',
                    agreed: false,
                  });
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold border transition ${
                  ch.linked
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 cursor-default'
                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border-slate-300 dark:border-zinc-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 hover:border-indigo-300 cursor-pointer'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${ch.linked ? 'bg-emerald-500' : 'bg-slate-400'}`}
                />
                {ch.linked ? `${ch.label} 연동됨` : `${ch.label} 추가인증 / 병합`}
              </button>
            ))}
          </div>
        </div>

        {/* 8P-07: 계정 통합 병합 요청 조회 (발신/수신/만료/잠금/삭제) */}
        {pendingMerges.length > 0 && (
          <div className="mt-3 p-3.5 rounded-lg border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/20 space-y-2.5">
            <div className="text-xs font-bold text-amber-800 dark:text-amber-300">
              계정 통합 병합 요청 내역 ({pendingMerges.length}건)
            </div>
            <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-relaxed">
              병합이 완료되면 서브 계정은 즉시 비활성화(MERGED)되며, 이전된 데이터와 인증 채널은 다시 분리하거나 서브 계정으로 되돌릴 수 없습니다.
            </p>
            {pendingMerges.map((reqItem) => {
              const isRequester = currentUserId !== null && reqItem.requesterUserId === currentUserId;
              const isLocked = Boolean(
                reqItem.lockedUntil && new Date(reqItem.lockedUntil).getTime() > Date.now(),
              );
              const isExpired =
                reqItem.statusCode === 'EXPIRED' ||
                (reqItem.statusCode === 'PENDING' && new Date(reqItem.expiresAt).getTime() <= Date.now());
              const statusLabel =
                reqItem.statusCode === 'APPROVED'
                  ? '병합완료'
                  : reqItem.statusCode === 'REJECTED'
                    ? '거절'
                    : reqItem.statusCode === 'CANCELLED'
                      ? '요청취소'
                      : isExpired
                        ? '요청만료'
                        : isLocked
                          ? '요청잠금'
                          : reqItem.statusCode === 'PENDING'
                            ? '요청'
                            : '병합실패';
              const canApprove = !isRequester && reqItem.statusCode === 'PENDING' && !isExpired && !isLocked;

              return (
                <div
                  key={reqItem.id}
                  className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-200/70 dark:border-amber-800/40"
                >
                  <div className="space-y-0.5 text-xs text-slate-700 dark:text-zinc-300">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-zinc-800 text-[10px] font-semibold">
                        {isRequester ? '발신' : '수신'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-200/70 dark:bg-amber-900/50 text-[10px] font-semibold text-amber-900 dark:text-amber-200">
                        {statusLabel}
                      </span>
                      <span>
                        채널: <strong>{reqItem.targetProviderCode}</strong>
                      </span>
                      <span className="text-[11px] text-slate-500">
                        (만료: {reqItem.expiresAt.slice(0, 16).replace('T', ' ')})
                      </span>
                    </div>
                    {isLocked && reqItem.lockedUntil && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400">
                        PIN 5회 오류로 잠금됨 (해제: {reqItem.lockedUntil.slice(0, 16).replace('T', ' ')})
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {canApprove && (
                      <button
                        type="button"
                        disabled={mergeBusy}
                        onClick={() => {
                          setSelectedMainUserId(reqItem.targetUserId);
                          setApproveDoubleChecked(false);
                          setMergePin('');
                          setApproveModalItem(reqItem);
                        }}
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        승인 진행
                      </button>
                    )}
                    {isRequester && reqItem.statusCode === 'PENDING' && !isExpired && (
                      <button
                        type="button"
                        disabled={mergeBusy}
                        onClick={async () => {
                          setMergeBusy(true);
                          try {
                            await authRepository.cancelMergeRequest(reqItem.id);
                            setPendingMerges((prev) =>
                              prev.map((m) => (m.id === reqItem.id ? { ...m, statusCode: 'CANCELLED' } : m)),
                            );
                            showToast('병합 요청을 취소했습니다.');
                          } finally {
                            setMergeBusy(false);
                          }
                        }}
                        className="px-2 py-1 text-xs font-semibold rounded border border-slate-300 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
                      >
                        요청취소
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={mergeBusy}
                      onClick={async () => {
                        setMergeBusy(true);
                        try {
                          const res = await authRepository.deleteMergeRequest(reqItem.id);
                          setPendingMerges((prev) => prev.filter((m) => m.id !== reqItem.id));
                          showToast(
                            res.mode === 'REQUESTER_DELETED'
                              ? '요청 내역을 삭제했습니다.'
                              : '응답 내역을 삭제했습니다. (대기 요청은 거절 처리됨)',
                          );
                        } finally {
                          setMergeBusy(false);
                        }
                      }}
                      className="px-2 py-1 text-xs font-semibold rounded border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      {isRequester ? '요청삭제' : '응답삭제'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 8P-06: 추가 채널인증 병합 요청 생성 모달 */}
        {createMergeModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-md rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-5 space-y-3 shadow-xl">
              <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                {createMergeModal.provider} 추가 채널인증 및 계정 병합 요청
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                타 계정에 이미 귀속된 {createMergeModal.provider} 채널을 현재 계정과 통합하려면 6자리 PIN을 설정해 병합을 요청하세요.
              </p>
              <div className="space-y-2 text-xs">
                <input
                  type="text"
                  placeholder="대상 계정 ID (숫자)"
                  value={createMergeModal.targetUserId}
                  onChange={(e) =>
                    setCreateMergeModal((prev) =>
                      prev ? { ...prev, targetUserId: e.target.value.replace(/\D/g, '') } : null,
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                />
                <input
                  type="text"
                  placeholder="대상 채널 식별자 (providerId)"
                  value={createMergeModal.targetProviderId}
                  onChange={(e) =>
                    setCreateMergeModal((prev) =>
                      prev ? { ...prev, targetProviderId: e.target.value } : null,
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                />
                <input
                  type="password"
                  maxLength={6}
                  placeholder="병합 확인용 6자리 PIN 설정"
                  value={createMergeModal.pin}
                  onChange={(e) =>
                    setCreateMergeModal((prev) =>
                      prev ? { ...prev, pin: e.target.value.replace(/\D/g, '').slice(0, 6) } : null,
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                />
                <label className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createMergeModal.agreed}
                    onChange={(e) =>
                      setCreateMergeModal((prev) => (prev ? { ...prev, agreed: e.target.checked } : null))
                    }
                    className="mt-0.5"
                  />
                  <span>
                    수신자(승인자)가 최종 주계정을 선택할 수 있으며, 본 계정이 서브 계정으로 통합(MERGED)될 수 있음에 동의합니다.
                  </span>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateMergeModal(null)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-zinc-700"
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={
                    mergeBusy ||
                    !createMergeModal.targetUserId ||
                    !createMergeModal.targetProviderId ||
                    createMergeModal.pin.length !== 6 ||
                    !createMergeModal.agreed
                  }
                  onClick={async () => {
                    if (!createMergeModal) return;
                    setMergeBusy(true);
                    try {
                      await authRepository.createMergeRequest({
                        targetUserId: Number(createMergeModal.targetUserId),
                        targetProviderCode: createMergeModal.provider,
                        targetProviderId: createMergeModal.targetProviderId,
                        pin: createMergeModal.pin,
                      });
                      const refreshed = await authRepository.listPendingMergeRequests({ includeHistory: true });
                      setPendingMerges(refreshed.items ?? []);
                      setCreateMergeModal(null);
                      showToast('계정 병합 요청을 발송했습니다.');
                    } catch {
                      showToast('병합 요청 생성에 실패했습니다.');
                    } finally {
                      setMergeBusy(false);
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  병합 요청 발송
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 8P-09: 머지 승인 시 메인 계정 선택 및 2중 확인 모달 */}
        {approveModalItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-md rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-5 space-y-3 shadow-xl">
              <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                계정 병합 승인 및 주계정 선택
              </h3>
              <div className="space-y-2 text-xs">
                <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-zinc-700 cursor-pointer">
                  <input
                    type="radio"
                    name="mainUserId"
                    checked={selectedMainUserId === approveModalItem.targetUserId}
                    onChange={() => setSelectedMainUserId(approveModalItem.targetUserId)}
                  />
                  <span>현재 로그인 계정 유지 (ID: {approveModalItem.targetUserId})</span>
                </label>
                <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-zinc-700 cursor-pointer">
                  <input
                    type="radio"
                    name="mainUserId"
                    checked={selectedMainUserId === approveModalItem.requesterUserId}
                    onChange={() => setSelectedMainUserId(approveModalItem.requesterUserId)}
                  />
                  <span>요청자 계정으로 통합 (ID: {approveModalItem.requesterUserId})</span>
                </label>
                <input
                  type="password"
                  maxLength={6}
                  placeholder="6자리 PIN 입력"
                  value={mergePin}
                  onChange={(e) => setMergePin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                />
                <label className="flex items-start gap-2 text-[11px] text-amber-700 dark:text-amber-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={approveDoubleChecked}
                    onChange={(e) => setApproveDoubleChecked(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    서브 계정의 데이터와 인증 채널이 주계정으로 이관되며, 서브 계정은 즉시 비활성화(MERGED)되어 복구할 수 없음을 확인했습니다.
                  </span>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApproveModalItem(null)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-zinc-700"
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={
                    mergeBusy ||
                    !selectedMainUserId ||
                    mergePin.length !== 6 ||
                    !approveDoubleChecked
                  }
                  onClick={async () => {
                    if (!approveModalItem || !selectedMainUserId) return;
                    setMergeBusy(true);
                    try {
                      const res = await authRepository.approveMergeRequest(approveModalItem.id, {
                        mainUserId: selectedMainUserId,
                        pin: mergePin,
                      });
                      setPendingMerges((prev) =>
                        prev.map((m) =>
                          m.id === approveModalItem.id ? { ...m, statusCode: 'APPROVED' } : m,
                        ),
                      );
                      setApproveModalItem(null);
                      setMergePin('');
                      if (currentUserId !== null && res.mergedSubUserId === currentUserId) {
                        setMergedLogoutNotice(true);
                      } else {
                        showToast('계정 병합이 완료되었습니다.');
                      }
                    } catch {
                      showToast('PIN이 올바르지 않거나 병합에 실패했습니다.');
                    } finally {
                      setMergeBusy(false);
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  병합 승인 완료
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 8P-10: 서브 계정 전환 완료 후 강제 로그아웃 안내 모달 */}
        {mergedLogoutNotice && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-5 space-y-3 shadow-xl">
              <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                계정 통합 완료 및 재로그인 안내
              </h3>
              <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
                현재 계정이 선택하신 주계정으로 통합되었습니다. 보안을 위해 현재 세션을 종료하며, 주계정으로 다시 로그인해 주세요.
              </p>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => {
                    authRepository.clearAccessToken();
                    window.location.href = '/login?reason=account_merged';
                  }}
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  확인
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 3. 대표 송금/수신 계좌 관리 (SSOT: accountStorePool) */}
      <section className="bg-white dark:bg-[#131926] border border-slate-200/90 dark:border-zinc-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
              대표 송금/수신 계좌 카드
            </h3>
            <span className="text-xs text-slate-400 dark:text-zinc-500">
              (용돈 정산·회비·송금 1초 딥링크 지원)
            </span>
          </div>
          <button
            type="button"
            onClick={onNavigateToSettings}
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
          >
            <span>계좌 풀 관리</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 계좌 카드 목록 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {bankAccounts.map((acc) => {
            const isMasked = !showMaskedAccount[acc.id];
            const rawOrMasked = revealedAccounts[acc.id] ?? acc.accountNo;
            const displayAccount = isMasked ? maskAccountNumber(rawOrMasked) : rawOrMasked;

            return (
              <div
                key={acc.id}
                className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 transition-all ${
                  acc.isDefault
                    ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800 ring-2 ring-indigo-500/20'
                    : 'bg-slate-50/60 dark:bg-zinc-900/40 border-slate-200 dark:border-zinc-800'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 dark:text-zinc-200 flex items-center gap-1.5">
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                        {acc.bankName}
                      </span>
                      <span>· {acc.alias}</span>
                    </span>
                    {acc.isDefault ? (
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-indigo-600 text-white">
                        대표계좌
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSetDefaultAccount(acc.id)}
                        className="text-[11px] text-slate-500 hover:text-indigo-600 dark:text-zinc-400 dark:hover:text-indigo-300 font-semibold"
                      >
                        대표 설정
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="font-mono text-slate-900 dark:text-zinc-100 font-bold tabular-nums">
                      {displayAccount}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextVisible = !showMaskedAccount[acc.id];
                        if (nextVisible) {
                          void resolveAccountForAction(acc);
                        }
                        setShowMaskedAccount((prev) => ({
                          ...prev,
                          [acc.id]: nextVisible,
                        }));
                      }}
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
                      title={isMasked ? '계좌번호 전체보기' : '마스킹 감추기'}
                    >
                      {isMasked ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                    예금주: {acc.accountHolder}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-2 border-t border-slate-200/60 dark:border-zinc-800 text-xs">
                  <button
                    type="button"
                    onClick={async () => {
                      const accountNo = await resolveAccountForAction(acc);
                      await handleCopyText(accountNo, '계좌번호가');
                    }}
                    className="flex-1 min-h-[32px] px-2 py-1 rounded bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold hover:bg-slate-50 inline-flex items-center justify-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    계좌 복사
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const accountNo = await resolveAccountForAction(acc);
                      const digits = accountNo.replace(/[^0-9]/g, '');
                      const tossDeepLink = `supertoss://send?bank=${encodeURIComponent(acc.bankName)}&accountNo=${digits}`;
                      const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad/i.test(navigator.userAgent);
                      if (isMobile && typeof window !== 'undefined') {
                        window.location.href = tossDeepLink;
                      }
                      await handleCopyText(accountNo, '송금용 계좌번호가');
                    }}
                    className="flex-1 min-h-[32px] px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <ArrowUpRight className="w-3 h-3" />
                    토스 송금
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. 참여 가계부 & 모임 요약 (책꽂이형 뷰) */}
      <section className="bg-white dark:bg-[#131926] border border-slate-200/90 dark:border-zinc-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
              참여 중인 가계부 & 모임 (3개 가계부 참여 중)
            </h3>
          </div>
          <button
            type="button"
            onClick={onNavigateToLedger}
            className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
          >
            <span>가계부 허브 이동</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* 1. 가족 가계부 */}
          <div
            onClick={onNavigateToLedger}
            className="p-3.5 rounded-xl border border-sky-100 dark:border-sky-900/60 bg-sky-50/60 dark:bg-sky-950/30 space-y-2 hover:border-sky-300 dark:hover:border-sky-700 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-600 text-white">
                OWNER
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                <Users className="w-3 h-3" /> 4인 구성
              </span>
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                우리집 가계부 (가족 공유)
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                이번 달 내 지출 분담: 1,840,000원
              </p>
            </div>
          </div>

          {/* 2. 스터디 가계부 */}
          <div
            onClick={onNavigateToLedger}
            className="p-3.5 rounded-xl border border-purple-100 dark:border-purple-900/60 bg-purple-50/60 dark:bg-purple-950/30 space-y-2 hover:border-purple-300 dark:hover:border-purple-700 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-600 text-white">
                ADMIN
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                <Users className="w-3 h-3" /> 6인 스터디
              </span>
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                개발팀 주간 스터디
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                모임 회비 잔액: 450,000원 (정산 완료)
              </p>
            </div>
          </div>

          {/* 3. 동창 친목 가계부 */}
          <div
            onClick={onNavigateToLedger}
            className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/40 space-y-2 hover:border-slate-300 dark:hover:border-zinc-700 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-700 text-white dark:bg-zinc-700">
                MEMBER
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                <Users className="w-3 h-3" /> 12인 정기모임
              </span>
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                고교 동창 친목회
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                4분기 회비 납부 완료 (2026.10.15)
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. 4대 라이프 서비스 실시간 통합 현황 허브 (My 4-Life Hub) */}
      <section className="bg-white dark:bg-[#131926] border border-slate-200/90 dark:border-zinc-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
              나의 4대 라이프 서비스 실시간 활동 현황
            </h3>
          </div>
          <span className="text-xs text-slate-400 dark:text-zinc-500">
            실시간 동기화
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* 1) 내 당번 */}
          <div
            onClick={onNavigateToDuty}
            className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/50 space-y-2 hover:border-purple-300 dark:hover:border-purple-700 transition-colors cursor-pointer flex flex-col justify-between"
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> 내 당번
                </span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500 text-white">
                  오늘 1건
                </span>
              </div>
              <div className="text-xs font-bold text-slate-800 dark:text-zinc-100">
                주방 설거지 및 분리수거
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                <Clock className="w-3 h-3" /> 오늘 20:00 (D-Day)
              </div>
            </div>
            <span className="text-[11px] text-purple-600 dark:text-purple-400 font-semibold flex items-center gap-0.5 pt-1">
              사진인증 수행하기 <ChevronRight className="w-3 h-3" />
            </span>
          </div>

          {/* 2) 내 목표 */}
          <div
            onClick={onNavigateToGoal}
            className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/50 space-y-2 hover:border-teal-300 dark:hover:border-teal-700 transition-colors cursor-pointer flex flex-col justify-between"
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-teal-700 dark:text-teal-300 flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5" /> 내 목표
                </span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-500 text-white">
                  진행 68%
                </span>
              </div>
              <div className="text-xs font-bold text-slate-800 dark:text-zinc-100">
                비상금 1,000만원 모으기
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                680만원 / 1,000만원 (D-42)
              </div>
            </div>
            <span className="text-[11px] text-teal-600 dark:text-teal-400 font-semibold flex items-center gap-0.5 pt-1">
              목표 기록하기 <ChevronRight className="w-3 h-3" />
            </span>
          </div>

          {/* 3) 내 일정 */}
          <div
            onClick={onNavigateToDay}
            className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/50 space-y-2 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors cursor-pointer flex flex-col justify-between"
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> 오늘 일정
                </span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-500 text-white">
                  2건
                </span>
              </div>
              <div className="text-xs font-bold text-slate-800 dark:text-zinc-100">
                가족 정기 결산 회의
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                <Clock className="w-3 h-3" /> 오늘 19:30 · 거실
              </div>
            </div>
            <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-0.5 pt-1">
              스마트 일기 작성 <ChevronRight className="w-3 h-3" />
            </span>
          </div>

          {/* 4) 내 루틴 */}
          <div
            onClick={onNavigateToRoutine}
            className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/50 space-y-2 hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors cursor-pointer flex flex-col justify-between"
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                  <Repeat className="w-3.5 h-3.5" /> 오늘 루틴
                </span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500 text-white">
                  완수 4/4
                </span>
              </div>
              <div className="text-xs font-bold text-slate-800 dark:text-zinc-100">
                복약 순응 완료 · 알뜰폰 D-10
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                <Flame className="w-3 h-3 text-emerald-500" /> 18일 연속 달성 스트릭
              </div>
            </div>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-0.5 pt-1">
              루틴 잔디 확인 <ChevronRight className="w-3 h-3" />
            </span>
          </div>
        </div>
      </section>

      {/* 6. 나의 종합 활동 성과 KPI */}
      <section className="bg-white dark:bg-[#131926] border border-slate-200/90 dark:border-zinc-800 rounded-xl p-4 sm:p-5 shadow-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-zinc-800 text-center">
          <div className="p-2 space-y-0.5">
            <div className="text-xs text-slate-500 dark:text-zinc-400">누적 당번 완수</div>
            <div className="text-xl font-bold font-mono text-purple-600 dark:text-purple-400 tabular-nums">
              142회
            </div>
          </div>
          <div className="p-2 space-y-0.5">
            <div className="text-xs text-slate-500 dark:text-zinc-400">완료한 목표</div>
            <div className="text-xl font-bold font-mono text-teal-600 dark:text-teal-400 tabular-nums">
              8개
            </div>
          </div>
          <div className="p-2 space-y-0.5">
            <div className="text-xs text-slate-500 dark:text-zinc-400">최대 연속 스트릭</div>
            <div className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
              24일
            </div>
          </div>
          <div className="p-2 space-y-0.5">
            <div className="text-xs text-slate-500 dark:text-zinc-400">가계부 기장 준수율</div>
            <div className="text-xl font-bold font-mono text-sky-600 dark:text-sky-400 tabular-nums">
              98.5%
            </div>
          </div>
        </div>
      </section>

      {/* 7. 회원 탈퇴 (테스트 목적 심플 삭제 — TODO: 추후 개인정보 파기 프로세스 보완) */}
      <section className="bg-white dark:bg-[#131926] border border-rose-200/80 dark:border-rose-900/50 rounded-xl p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
              <UserX className="w-4 h-4 shrink-0" />
              <span>회원 탈퇴</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              테스트 목적으로 현재 로그인 계정을 탈퇴(비활성 삭제) 처리하고 세션을 종료합니다.
            </p>
          </div>
          {!isConfirmingWithdraw ? (
            <button
              type="button"
              onClick={() => setIsConfirmingWithdraw(true)}
              className="min-h-[40px] px-4 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              탈퇴하기
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isWithdrawing}
                onClick={() => setIsConfirmingWithdraw(false)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 text-xs font-semibold cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isWithdrawing}
                onClick={async () => {
                  if (!authRepository.getAccessToken()) {
                    setToastMessage('로그인 인증 토큰이 없습니다. 다시 로그인한 뒤 탈퇴를 진행해주세요.');
                    setIsConfirmingWithdraw(false);
                    return;
                  }
                  setIsWithdrawing(true);
                  try {
                    // TODO(개인정보 파기 고도화): 추후 탈퇴 시 개인정보 정리 프로세스 보완 필요 (현재는 테스트 목적 심플 삭제)
                    await authRepository.withdrawMe();
                    offlineRepository.revokeSession();
                    setToastMessage('회원 탈퇴 처리가 완료되었습니다.');
                    window.setTimeout(() => {
                      onWithdrawSuccess?.();
                    }, 350);
                  } catch (err) {
                    setToastMessage(
                      err instanceof Error ? err.message : '회원 탈퇴 처리 중 오류가 발생했습니다.',
                    );
                  } finally {
                    setIsWithdrawing(false);
                  }
                }}
                className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                {isWithdrawing ? '처리중...' : '탈퇴 확인'}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 토스트 피드백 */}
      {toastMessage && (
        <ElmToast01
          message={toastMessage}
          type="success"
          onClose={() => setToastMessage(null)}
        />
      )}
    </div>
  );
};
