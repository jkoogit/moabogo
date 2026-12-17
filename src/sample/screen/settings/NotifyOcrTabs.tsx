import React, { useState } from 'react';
import { Bell, ShieldCheck, KeyRound, Eye, EyeOff } from 'lucide-react';
import { ElmInp01, ElmChk01 } from '../../../shared/ui';
import { clientStorage } from '../../../shared/lib/clientStorage';
import { usePWAPush } from '../../../hooks/usePWAPush';
import {
  SERVICE_CONTENT_NOTIFICATION_KEYS,
  isServiceNotificationEnabled,
  type NotificationServiceKey,
} from '../../../services/notificationPolicyService';
import type { CommonServicePreferences, SystemNotificationMatrix } from '../../../contracts';

/* ============================================================================
   1. 알림 설정 탭
   ============================================================================ */
interface NotifySettingsTabProps {
  sysNotifyMatrix: SystemNotificationMatrix;
  commonPrefs: CommonServicePreferences;
  onUpdateCommonPrefs: (next: CommonServicePreferences) => void;
  isAuthenticated?: boolean;
}

export const NotifySettingsTab: React.FC<NotifySettingsTabProps> = ({
  sysNotifyMatrix,
  commonPrefs,
  onUpdateCommonPrefs,
  isAuthenticated = true,
}) => {
  const isSandboxMode =
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_IS_SANDBOX === 'true';
  const isGuestRestricted = !isAuthenticated && !isSandboxMode;
  const [showContentDetails, setShowContentDetails] = useState(false);

  const {
    isSupported: isPushSupported,
    permission: pushPermission,
    isSubscribed: isPushSubscribed,
    requestPermissionAndSubscribe,
    unsubscribe: unsubscribePush,
    sendTestNotification,
  } = usePWAPush();

  return (
    <div className="space-y-4">
      {isGuestRestricted && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-medium">
          비로그인 상태에서는 알림 설정 저장 및 웹 푸시 구독 기능이 제한됩니다. 로그인 후 이용해 주세요.
        </div>
      )}

      <section className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-zinc-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-zinc-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Bell className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>메뉴 단위 알림 활성 설정 및 브리핑 시간</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              각 서비스 메뉴의 전체 알림 활성 여부를 관리합니다. 메뉴 알림이 꺼지면 해당 서비스 내 개별 컨텐츠 알림도 비활성화됩니다.
            </p>
          </div>
          {sysNotifyMatrix.requireVerifiedEmailOnly && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>인증된 이메일 한정 발송 중</span>
            </span>
          )}
        </div>

        <div className="space-y-3">
          <ElmInp01
            label="기본 일일 브리핑 알림 시간"
            type="time"
            value={commonPrefs.notifyTime ?? '09:00'}
            onChange={(val) => onUpdateCommonPrefs({ ...commonPrefs, notifyTime: val })}
            disabled={isGuestRestricted}
          />
          <ElmChk01
            checked={
              sysNotifyMatrix.ledgerMemberRegistered || sysNotifyMatrix.ledgerRecurringExpense
                ? (commonPrefs.notifyLedger ?? true)
                : false
            }
            onChange={(chk) => onUpdateCommonPrefs({ ...commonPrefs, notifyLedger: chk })}
            disabled={
              isGuestRestricted ||
              (!sysNotifyMatrix.ledgerMemberRegistered && !sysNotifyMatrix.ledgerRecurringExpense)
            }
            label="가계부 메뉴 알림"
            description="가계부 구성원 등록 및 정기지출 도래 알림을 활성화합니다."
          />
          <ElmChk01
            checked={
              sysNotifyMatrix.goalScheduleReminder ||
              sysNotifyMatrix.goalWatchEvent ||
              sysNotifyMatrix.goalCheerMessage ||
              sysNotifyMatrix.goalInviteAccepted
                ? (commonPrefs.notifyGoal ?? true)
                : false
            }
            onChange={(chk) => onUpdateCommonPrefs({ ...commonPrefs, notifyGoal: chk })}
            disabled={
              isGuestRestricted ||
              (!sysNotifyMatrix.goalScheduleReminder &&
                !sysNotifyMatrix.goalWatchEvent &&
                !sysNotifyMatrix.goalCheerMessage &&
                !sysNotifyMatrix.goalInviteAccepted)
            }
            label="모아목표 메뉴 알림"
            description={
              !sysNotifyMatrix.goalScheduleReminder
                ? '※ 시스템 관리자 정책에 의해 전체 발송이 일시 중단되었습니다.'
                : '목표 실천 리마인더·응원·초대 알림을 활성화합니다.'
            }
          />
          <ElmChk01
            checked={
              sysNotifyMatrix.dutyActionRequest ||
              sysNotifyMatrix.dutyScheduleReminder ||
              sysNotifyMatrix.dutyWatchEvent ||
              sysNotifyMatrix.dutyInviteAccepted
                ? (commonPrefs.notifyDuty ?? true)
                : false
            }
            onChange={(chk) => onUpdateCommonPrefs({ ...commonPrefs, notifyDuty: chk })}
            disabled={
              isGuestRestricted ||
              (!sysNotifyMatrix.dutyActionRequest &&
                !sysNotifyMatrix.dutyScheduleReminder &&
                !sysNotifyMatrix.dutyWatchEvent &&
                !sysNotifyMatrix.dutyInviteAccepted)
            }
            label="모아당번 메뉴 알림"
            description={
              !sysNotifyMatrix.dutyActionRequest
                ? '※ 시스템 관리자 정책에 의해 전체 발송이 일시 중단되었습니다.'
                : '당번 순번 도래 및 대신수행 요청 알림을 활성화합니다.'
            }
          />
          <ElmChk01
            checked={
              sysNotifyMatrix.moneySettleProcessed ||
              sysNotifyMatrix.moneySupportProcessed ||
              sysNotifyMatrix.moneyRewardProcessed
                ? (commonPrefs.notifyMoney ?? true)
                : false
            }
            onChange={(chk) => onUpdateCommonPrefs({ ...commonPrefs, notifyMoney: chk })}
            disabled={
              isGuestRestricted ||
              (!sysNotifyMatrix.moneySettleProcessed &&
                !sysNotifyMatrix.moneySupportProcessed &&
                !sysNotifyMatrix.moneyRewardProcessed)
            }
            label="모아머니 메뉴 알림"
            description={
              !sysNotifyMatrix.moneySettleProcessed
                ? '※ 시스템 관리자 정책에 의해 전체 발송이 일시 중단되었습니다.'
                : '모아머니 정산·지원·보상 및 상환 알림을 활성화합니다.'
            }
          />
          <ElmChk01
            checked={
              sysNotifyMatrix.carInsuranceExpiry ||
              sysNotifyMatrix.carLegalInspection ||
              sysNotifyMatrix.carConsumableDue
                ? commonPrefs.notifyCar
                : false
            }
            onChange={(chk) => onUpdateCommonPrefs({ ...commonPrefs, notifyCar: chk })}
            disabled={
              isGuestRestricted ||
              (!sysNotifyMatrix.carInsuranceExpiry &&
                !sysNotifyMatrix.carLegalInspection &&
                !sysNotifyMatrix.carConsumableDue)
            }
            label="모아부릉 메뉴 알림"
            description="자동차보험 갱신 D-Day, 정기종합검사 및 소모품 교체 임박 알림을 활성화합니다."
          />
          <ElmChk01
            checked={
              sysNotifyMatrix.dayScheduleReminder || sysNotifyMatrix.dayPastYearBriefing
                ? commonPrefs.notifyDay
                : false
            }
            onChange={(chk) => onUpdateCommonPrefs({ ...commonPrefs, notifyDay: chk })}
            disabled={
              isGuestRestricted ||
              (!sysNotifyMatrix.dayScheduleReminder && !sysNotifyMatrix.dayPastYearBriefing)
            }
            label="모아데이 메뉴 알림"
            description="등록된 캘린더 일정 사전 리마인더 및 N년 전 오늘 회고 브리핑을 활성화합니다."
          />
          <ElmChk01
            checked={
              sysNotifyMatrix.routineMedicineReminder ||
              sysNotifyMatrix.routineMvnoDue ||
              sysNotifyMatrix.routineTaxDeadline ||
              sysNotifyMatrix.routineCardSettlement
                ? commonPrefs.notifyRoutine
                : false
            }
            onChange={(chk) => onUpdateCommonPrefs({ ...commonPrefs, notifyRoutine: chk })}
            disabled={
              isGuestRestricted ||
              (!sysNotifyMatrix.routineMedicineReminder &&
                !sysNotifyMatrix.routineMvnoDue &&
                !sysNotifyMatrix.routineTaxDeadline &&
                !sysNotifyMatrix.routineCardSettlement)
            }
            label="모아루틴 메뉴 알림"
            description="복약 시점 체크, 알뜰폰 만료 D-Day, 세금계산서 및 카드정산 알림을 활성화합니다."
          />
        </div>

        {/* 세부 컨텐츠 알림 설정 (선택적 펼침 패널) */}
        <div className="pt-2 border-t border-slate-100 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setShowContentDetails((prev) => !prev)}
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
          >
            <span>{showContentDetails ? '세부 컨텐츠 알림 설정 접기 ▲' : '세부 컨텐츠 알림 설정 펼치기 ▼'}</span>
          </button>

          {showContentDetails && (
            <div className="mt-3 space-y-3 pl-2 border-l-2 border-indigo-100 dark:border-indigo-900/60">
              {(Object.keys(SERVICE_CONTENT_NOTIFICATION_KEYS) as NotificationServiceKey[])
                .filter((svc) => SERVICE_CONTENT_NOTIFICATION_KEYS[svc].length > 0)
                .map((svc) => (
                  <div key={svc} className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      {svc}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {SERVICE_CONTENT_NOTIFICATION_KEYS[svc].map((item) => {
                        const isSystemDisabled = sysNotifyMatrix[item.key] === false;
                        const checked = isServiceNotificationEnabled(
                          svc,
                          sysNotifyMatrix,
                          commonPrefs,
                          item.key,
                        );
                        return (
                          <ElmChk01
                            key={item.key}
                            checked={checked}
                            disabled={isGuestRestricted || isSystemDisabled}
                            onChange={(chk) =>
                              onUpdateCommonPrefs({
                                ...commonPrefs,
                                contentNotificationOverrides: {
                                  ...(commonPrefs.contentNotificationOverrides ?? {}),
                                  [item.key]: chk,
                                },
                              })
                            }
                            label={item.label}
                            description={isSystemDisabled ? '관리자 전역 비활성화됨' : undefined}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </section>

      {/* PWA 웹 푸시 알림 설정 카드 */}
      <section className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-zinc-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-zinc-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>PWA 웹 푸시 알림 (Web Push Notification) 연동</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              브라우저 및 스마트폰 홈 화면에 설치된 PWA 환경에서 실시간 당번·가계부 푸시 알림을 수신합니다.
            </p>
          </div>
          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
            isPushSubscribed
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
              : 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300'
          }`}>
            {isPushSubscribed ? '푸시 구독 활성화됨' : '미구독 상태'}
          </span>
        </div>

        <div className="space-y-3 text-xs text-slate-600 dark:text-zinc-300">
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#0E131F] border border-slate-200 dark:border-zinc-800">
            <div>
              <div className="font-bold text-slate-900 dark:text-zinc-100">브라우저 푸시 권한 상태</div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                현재 권한: <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">{pushPermission}</span> {isPushSupported ? '(푸시 지원됨)' : '(푸시 미지원)'}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {!isPushSubscribed ? (
                <button
                  type="button"
                  onClick={requestPermissionAndSubscribe}
                  disabled={isGuestRestricted}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold transition shadow-xs cursor-pointer"
                >
                  푸시 알림 구독하기
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={sendTestNotification}
                    disabled={isGuestRestricted}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold transition shadow-xs cursor-pointer"
                  >
                    테스트 푸시 발송
                  </button>
                  <button
                    type="button"
                    onClick={unsubscribePush}
                    disabled={isGuestRestricted}
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-45 disabled:cursor-not-allowed font-semibold cursor-pointer text-slate-700 dark:text-zinc-300"
                  >
                    구독 해제
                  </button>
                </div>
              )}
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
            • 푸시 알림을 허용하면 모아보고 앱이 백그라운드에 있거나 브라우저가 최소화된 상태에서도 중요한 자금 정산 및 당번 알림을 실시간으로 받아볼 수 있습니다.
          </p>
        </div>
      </section>
    </div>
  );
};

/* ============================================================================
   2. OCR 에이전트 엔진 및 개인 API 키 관리 탭
   ============================================================================ */
interface OcrSettingsTabProps {
  onNotify: (msg?: string) => void;
}

export const OcrSettingsTab: React.FC<OcrSettingsTabProps> = ({ onNotify }) => {
  const [ocrEngine, setOcrEngine] = useState<'GEMINI' | 'OPENAI' | 'CLAUDE' | 'CLOVA' | 'EASYOCR'>(
    'GEMINI'
  );
  const [ocrModel, setOcrModel] = useState<string>('gemini-2.0-flash');
  const [ocrKey, setOcrKey] = useState<string>(() => clientStorage.getItem('moabogo_user_ocr_key') || '');
  const [showOcrKey, setShowOcrKey] = useState<boolean>(false);

  const handleSaveOcrKey = (newKey: string) => {
    setOcrKey(newKey);
    clientStorage.setItem('moabogo_user_ocr_key', newKey);
    clientStorage.setItem('moabogo_user_ocr_engine', ocrEngine);
    clientStorage.setItem('moabogo_user_ocr_model', ocrModel);
    onNotify();
  };

  return (
    <section className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-zinc-800 shadow-xs space-y-5">
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-indigo-600" />
          <span>AI 에이전트 & 사용자 OCR API 인증키 관리 (서버비 0원)</span>
        </h3>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
          1차 로컬 Docker EasyOCR 인식 실패 시, 사용자가 직접 등록한 개인 클라우드 AI 비전 모델로 즉시 Fallback됩니다.
        </p>
      </div>

      <div className="max-w-xl space-y-4">
        {/* 1. OCR 엔진 / AI 에이전트 공급자 선택 */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 dark:text-zinc-300">
            OCR 비전 엔진 선택
          </label>
          <select
            value={ocrEngine}
            onChange={(e) => {
              const eng = e.target.value as 'GEMINI' | 'OPENAI' | 'CLAUDE' | 'CLOVA' | 'EASYOCR';
              setOcrEngine(eng);
              if (eng === 'GEMINI') setOcrModel('gemini-2.0-flash');
              else if (eng === 'OPENAI') setOcrModel('gpt-4o');
              else if (eng === 'CLAUDE') setOcrModel('claude-3-5-sonnet-20241022');
              else if (eng === 'CLOVA') setOcrModel('clova-ocr-receipt');
              else if (eng === 'EASYOCR') setOcrModel('easyocr-v1-korean');
            }}
            className="w-full h-11 px-3.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-[#0E131F] text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          >
            <option value="GEMINI">Google Gemini 2.0 (추천 • 초고속 멀티모달 & 무료 티어)</option>
            <option value="OPENAI">OpenAI GPT-4o (고정밀 영수증 OCR & 복합 테이블 분석)</option>
            <option value="CLAUDE">Anthropic Claude 3.5 Sonnet (세부 항목 및 품목 추론)</option>
            <option value="CLOVA">Naver CLOVA OCR (한국어 세금계산서/간이영수증 특화)</option>
            <option value="EASYOCR">Docker EasyOCR (홈서버 온디바이스 기본 내장 무료)</option>
          </select>
        </div>

        {/* 2. 엔진별 세부 모델 선택 */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 dark:text-zinc-300">
            세부 AI 모델 선택
          </label>
          <select
            value={ocrModel}
            onChange={(e) => setOcrModel(e.target.value)}
            className="w-full h-11 px-3.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-[#0E131F] text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          >
            {ocrEngine === 'GEMINI' && (
              <>
                <option value="gemini-2.0-flash">gemini-2.0-flash (초저지연 영수증 파싱 권장)</option>
                <option value="gemini-1.5-pro">gemini-1.5-pro (대형 복합 계산서 심층 추론)</option>
              </>
            )}
            {ocrEngine === 'OPENAI' && (
              <>
                <option value="gpt-4o">gpt-4o (최고 정밀도 Vision)</option>
                <option value="gpt-4o-mini">gpt-4o-mini (경량 고속 파싱)</option>
              </>
            )}
            {ocrEngine === 'CLAUDE' && (
              <>
                <option value="claude-3-5-sonnet-20241022">claude-3-5-sonnet-20241022</option>
                <option value="claude-3-5-haiku-20241022">claude-3-5-haiku-20241022</option>
              </>
            )}
            {ocrEngine === 'CLOVA' && (
              <>
                <option value="clova-ocr-receipt">clova-ocr-receipt (영수증 특화 도메인)</option>
                <option value="clova-ocr-general">clova-ocr-general (일반 인쇄물)</option>
              </>
            )}
            {ocrEngine === 'EASYOCR' && (
              <option value="easyocr-v1-korean">easyocr-v1-korean (로컬 파이프라인)</option>
            )}
          </select>
        </div>

        {/* 3. 개인 API 키 입력 필드 (눈 아이콘 토글 미리보기 지원) */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 dark:text-zinc-300">
            개인 API 인증키 (Personal API Key)
          </label>
          <div className="relative">
            <input
              type={showOcrKey ? 'text' : 'password'}
              value={ocrKey}
              onChange={(e) => handleSaveOcrKey(e.target.value)}
              placeholder="API Key를 입력하세요 (예: AIzaSy... 또는 sk-...)"
              className="w-full h-11 pl-3.5 pr-12 text-xs font-mono rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-[#0E131F] text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            <button
              type="button"
              onClick={() => setShowOcrKey((prev) => !prev)}
              className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer transition-colors"
              title={showOcrKey ? 'API 키 숨기기' : 'API 키 확인 (눈 아이콘)'}
              aria-label="API 키 미리보기 토글"
            >
              {showOcrKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* 4. 무과금 0원 보안 안내 카드 */}
        <div className="p-3.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 space-y-1.5 text-[11px] text-slate-600 dark:text-zinc-300">
          <div className="flex items-center gap-1.5 font-bold text-indigo-700 dark:text-indigo-300">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>개인정보 보호 및 서버 비용 0원 원칙</span>
          </div>
          <p className="leading-relaxed">
            • 등록된 개인 API 키는 서버 중앙 데이터베이스에 전송되지 않으며, 사용자 브라우저의 IndexedDB/LocalStorage에 암호화 보관됩니다.
          </p>
          <p className="leading-relaxed">
            • 영수증 촬영 시 클라이언트에서 직접 AI 모델에 요청하여 서버 운영비 0원을 영구 달성합니다.
          </p>
        </div>
      </div>
    </section>
  );
};
