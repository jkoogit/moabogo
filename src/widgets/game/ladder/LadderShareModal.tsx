/**
 * [역할] 실시간 멀티룸 링크 공유 및 참여 코드 입장 모달 컴포넌트
 */

import React, { useState, useEffect, useRef } from 'react';
import { X, Check, Sparkles, Store, ChevronRight, Copy, Camera, Download, Trophy } from 'lucide-react';
import { TARGET_ICONS, GoalPresetItem, Participant } from '../types';
import { ArrivalPopupData, LadderGoal, LadderResultMap } from './types';
import type { StoreMenuItem, StorePreset } from '../../../contracts';
import { gamePresetRepository } from '../../../services';
import { getStoreMenuEmoji } from './ladderEngine';

/** [역할] 모달 Props */
export interface LadderShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomId: string;
  gameTitle?: string;
  shareUrl: string;
  connectedClients: number;
  isHost: boolean;
  isClosed?: boolean;
  initialTab?: 'SHARE' | 'JOIN';
  onCopyUrl: () => void;
  onCopyCode: () => void;
  onLeaveRoom: () => void;
  onCloseRoom?: () => void; // 호스트가 게임을 종료하여 신규 유입 차단
  onJoinRoom?: (code: string) => void; // 방 코드로 새 방 입장
  resolvedTheme: string;
  isDark: boolean;
}

/** [역할] 실시간 멀티룸 링크 공유 및 참여 코드 입장 모달 컴포넌트 */
export const LadderShareModal: React.FC<LadderShareModalProps> = ({
  isOpen,
  onClose,
  roomId,
  gameTitle = '사다리 게임',
  shareUrl,
  connectedClients,
  isHost,
  isClosed = false,
  initialTab = 'SHARE',
  onCopyUrl,
  onCopyCode,
  onLeaveRoom,
  onCloseRoom,
  onJoinRoom,
  resolvedTheme,
  isDark,
}) => {
  const [activeTab, setActiveTab] = React.useState<'SHARE' | 'JOIN'>(initialTab);
  const [joinCodeInput, setJoinCodeInput] = React.useState('');
  const [joinError, setJoinError] = React.useState('');

  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setJoinCodeInput('');
      setJoinError('');
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const handleExecuteJoin = () => {
    const trimmed = joinCodeInput.trim().toUpperCase();
    if (!trimmed) {
      setJoinError('초대 방 코드를 입력해주세요.');
      return;
    }
    if (trimmed === roomId) {
      setJoinError('현재 이미 접속 중인 방 코드입니다.');
      return;
    }
    // 🔑 [기존 방 참여 종료 및 인원수 차감] 기존 방이 활성화되어 있다면 즉시 퇴장 처리
    if (roomId) {
      onLeaveRoom();
    }
    setJoinError('');
    onJoinRoom?.(trimmed);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="실시간 멀티룸 링크 공유 및 참여 코드 입장 모달 컴포넌트"
        className={`w-full max-w-sm p-5 rounded-2xl border shadow-2xl space-y-4 ${
          resolvedTheme === 'dawn'
            ? 'bg-[#f0f7ff] border-[#bfdbfe] text-[#0d2746]'
            : isDark
            ? 'bg-[#18181b] border-[#27272a] text-slate-100'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        {/* 헤더 */}
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${isClosed ? 'bg-rose-500' : 'bg-emerald-500 animate-pulse'}`} />
            <h3 className="text-xs font-bold">
              <span>{gameTitle} 실시간 다자간 공유</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 모드 전환 탭 (공유 게시/관리 vs 방 코드로 참여) */}
        <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700">
          <button
            type="button"
            onClick={() => setActiveTab('SHARE')}
            className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'SHARE'
                ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
            }`}
          >
            📢 공유 게시 · 관리
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('JOIN')}
            className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'JOIN'
                ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
            }`}
          >
            🔑 방 코드로 참여
          </button>
        </div>

        <div className="min-h-[420px] max-h-[72vh] overflow-y-auto no-scrollbar pr-0.5 space-y-4 flex flex-col justify-between">
        {activeTab === 'JOIN' ? (
          /* [공유 참여 모드] 방 코드 직접 입력 및 입장 */
          <div className="space-y-3.5 py-1 flex-1 flex flex-col justify-between">
            <div className="space-y-3.5">
              <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 space-y-1 text-left">
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-950 dark:text-indigo-200">
                  <span>🎯</span>
                  <span>실시간 게임 방 참여하기</span>
                </div>
                <p className="text-[11px] leading-relaxed text-indigo-700 dark:text-indigo-300">
                  전달받으신 초대 방 코드(예: <code>LAD_ABC123</code>, <code>ROU_XYZ456</code>)를 입력하시면 즉시 해당 실시간 게임에 접속합니다.
                </p>
              </div>

              {roomId && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 flex items-center gap-2">
                  <span>⚠️</span>
                  <span>현재 참여 중인 방(<code>{roomId}</code>)에서 자동 퇴장(인원수 차감) 후 새 방으로 입장합니다.</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-600 dark:text-zinc-300">
                  초대 방 코드
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => {
                      setJoinCodeInput(e.target.value);
                      if (joinError) setJoinError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleExecuteJoin();
                    }}
                    placeholder="예: LAD_492810 또는 ROU_773912"
                    className="flex-1 py-2 px-3 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-mono font-bold outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 uppercase"
                  />
                  <button
                    type="button"
                    onClick={handleExecuteJoin}
                    className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shrink-0 shadow-xs cursor-pointer transition-all active:scale-95"
                  >
                    입장하기
                  </button>
                </div>
                {joinError && (
                  <p className="text-[10px] text-rose-500 font-bold mt-1">
                    {joinError}
                  </p>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 mt-auto">
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 rounded-xl bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-300 dark:hover:bg-zinc-600 transition-all cursor-pointer"
              >
                닫기
              </button>
            </div>
          </div>
        ) : (
          /* [공유 게시/관리 모드] 기존 QR, 방 코드 복사, 링크 복사 */
          <div className="space-y-4 flex-1 flex flex-col justify-between">
            {/* 접속 현황 배지 */}
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
              <div className="flex items-center gap-2">
                <span className="text-base">📱</span>
                <div>
                  <p className="text-[11px] font-bold text-indigo-950 dark:text-indigo-200">
                    {isClosed ? '게임이 종료되어 신규 참여가 마감되었습니다' : isHost ? '내가 방장(Host)으로 운영 중' : '참가자(Guest)로 접속 중'}
                  </p>
                  <p className="text-[10px] text-indigo-600 dark:text-indigo-400">
                    {isClosed ? '기존 접속자 및 링크는 최종 결과만 열람 가능' : '스마트폰 / 다른 PC 어디서든 실시간 동기화'}
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>{connectedClients}명 연결</span>
              </span>
            </div>

            {/* 6자리 방 코드 카드 */}
            <div className="p-3 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800/80 text-center space-y-1">
              <span className="text-[10px] font-semibold text-slate-400">초대 방 코드 (Type-Prefixed)</span>
              <div className="flex items-center justify-center gap-2">
                <span className="text-lg font-mono font-extrabold text-indigo-600 dark:text-indigo-400 tracking-wider">
                  {roomId}
                </span>
                <button
                  type="button"
                  onClick={onCopyCode}
                  disabled={isClosed}
                  className="p-1 rounded-md border border-slate-300 dark:border-zinc-600 bg-white dark:bg-zinc-700 text-slate-600 dark:text-zinc-200 hover:bg-slate-100 disabled:opacity-50 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  title="방 코드 복사"
                >
                  <Copy className="w-3 h-3 text-indigo-500" />
                  <span>코드 복사</span>
                </button>
              </div>
            </div>

        {/* QR 코드 시각화 안내 영역 */}
        {!isClosed ? (
          <div className="flex flex-col items-center justify-center p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2">
            <div className="p-2 rounded-lg bg-white border border-slate-300 shadow-2xs">
              <svg
                className="w-32 h-32 text-slate-900"
                viewBox="0 0 29 29"
                fill="currentColor"
                shapeRendering="crispEdges"
              >
                <rect x="2" y="2" width="7" height="7" />
                <rect x="3" y="3" width="5" height="5" fill="white" />
                <rect x="4" y="4" width="3" height="3" />
                <rect x="20" y="2" width="7" height="7" />
                <rect x="21" y="3" width="5" height="5" fill="white" />
                <rect x="22" y="4" width="3" height="3" />
                <rect x="2" y="20" width="7" height="7" />
                <rect x="3" y="21" width="5" height="5" fill="white" />
                <rect x="4" y="22" width="3" height="3" />
                <rect x="10" y="4" width="1" height="1" />
                <rect x="12" y="4" width="1" height="1" />
                <rect x="14" y="4" width="1" height="1" />
                <rect x="16" y="4" width="1" height="1" />
                <rect x="18" y="4" width="1" height="1" />
                <rect x="4" y="10" width="1" height="1" />
                <rect x="4" y="12" width="1" height="1" />
                <rect x="4" y="14" width="1" height="1" />
                <rect x="4" y="16" width="1" height="1" />
                <rect x="4" y="18" width="1" height="1" />
                <rect x="10" y="10" width="2" height="2" />
                <rect x="13" y="11" width="1" height="2" />
                <rect x="15" y="10" width="2" height="1" />
                <rect x="11" y="14" width="3" height="1" />
                <rect x="16" y="13" width="2" height="2" />
                <rect x="10" y="17" width="2" height="2" />
                <rect x="13" y="16" width="2" height="1" />
                <rect x="17" y="17" width="1" height="2" />
                <rect x="20" y="10" width="2" height="1" />
                <rect x="23" y="12" width="3" height="1" />
                <rect x="21" y="15" width="2" height="2" />
                <rect x="24" y="18" width="2" height="2" />
                <rect x="10" y="21" width="2" height="2" />
                <rect x="13" y="23" width="3" height="1" />
                <rect x="17" y="22" width="1" height="3" />
                <rect x="20" y="21" width="2" height="2" />
                <rect x="23" y="24" width="3" height="2" />
              </svg>
            </div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-zinc-400 text-center">
              📷 스마트폰 카메라로 QR 코드를 비추면 즉시 입장합니다
            </p>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-center space-y-1">
            <span className="text-xl">🔒</span>
            <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
              게임이 종료되어 신규 참가자 유입이 차단되었습니다
            </p>
            <p className="text-[11px] text-amber-700 dark:text-amber-400">
              초대 링크로 접속하는 사용자는 최종 결과만 확인할 수 있습니다.
            </p>
          </div>
        )}

        {/* 초대 링크 URL 확인 및 복사 인풋 */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-slate-500 dark:text-zinc-400">🔗 초대 링크 URL</span>
            <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">
              실시간 동기화 지원
            </span>
          </div>
          <div className="flex items-center gap-1.5 p-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-850">
            <input
              type="text"
              readOnly
              value={shareUrl}
              className="flex-1 bg-transparent border-none text-[11px] font-mono text-slate-700 dark:text-zinc-300 outline-none px-1 truncate select-all"
              onClick={(e) => (e.target as HTMLInputElement).select()}
            />
            <button
              type="button"
              onClick={onCopyUrl}
              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shrink-0 cursor-pointer shadow-2xs flex items-center gap-1"
            >
              <Copy className="w-3 h-3" />
              <span>복사</span>
            </button>
          </div>
          <div className="p-2 rounded-lg bg-slate-100 dark:bg-zinc-800 text-[10px] text-slate-500 dark:text-zinc-400 space-y-0.5">
            <p>• <strong>샌드박스 테스트</strong>: 현재 로그인된 브라우저의 <strong>새 탭 또는 다른 일반 창</strong>에서 링크를 열면 즉시 실시간 동기화됩니다.</p>
            <p>• <strong>403 오류 안내</strong>: 시크릿 창(Incognito)이나 비로그인 브라우저는 구글 세션이 없어 403이 발생하므로, 일반 브라우저 창에서 열어주세요.</p>
          </div>
        </div>

          {/* 초대 링크 복사 & 나가기 액션 */}
          <div className="space-y-2 pt-2">
            {!isClosed ? (
              <button
                type="button"
                onClick={onCopyUrl}
                className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>원클릭 초대 링크 복사하기</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onCopyUrl}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-indigo-500" />
                <span>결과 확인용 링크 복사하기</span>
              </button>
            )}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  onLeaveRoom();
                  onClose();
                }}
                className="py-1.5 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-zinc-800 transition-all cursor-pointer"
              >
                방 나가기 (로컬 복귀)
              </button>
              <button
                type="button"
                onClick={onClose}
                className="py-1.5 px-3 rounded-lg bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold hover:bg-slate-300 dark:hover:bg-zinc-600 transition-all cursor-pointer"
              >
                닫기
              </button>
            </div>
          </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};


