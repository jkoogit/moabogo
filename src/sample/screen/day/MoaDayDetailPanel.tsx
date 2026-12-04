// ==========================================
// src/sample/screen/SCR_DAY_01_모아데이.tsx
// 모아데이 (MoaDay) 전역 일정 허브 및 스마트 다이어리 화면 (동적네비·가변리사이저 완결)
// ==========================================

import React, { useState, useEffect } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Plus,
  Filter,
  Settings2,
  Clock,
  Wallet,
  Bookmark,
  FileText,
  Image as ImageIcon,
  Mic,
  File,
  Download,
  Play,
  Eye,
  FolderArchive,
  ExternalLink,
  Maximize2,
  Minimize2,
  History,
  ChevronUp,
  ChevronDown,
  PanelRightClose,
  PanelLeftClose,
  PanelRightOpen,
  PanelLeftOpen,
} from 'lucide-react';
import {
  ElmMkdViewer,
  ElmSld03,
  ElmToast01,
} from '../../../shared/ui';
import { useMoaDayCalendar } from './useMoaDayCalendar';
import { MoaDayDisplaySettingsModal } from './MoaDayDisplaySettingsModal';
import { MoaDayUnifiedCreateModal } from './MoaDayUnifiedCreateModal';
import { MoaDayDetailModal } from './MoaDayDetailModal';
import { MoaDayFloatingAudioPlayer } from './MoaDayFloatingAudioPlayer';
import { MoaDayDocViewerModal } from './MoaDayDocViewerModal';
import { AttachedMediaItem, PanelPosition, ServiceType } from './types';

export type MoaDayPanelState = ReturnType<typeof useMoaDayCalendar> & {
  selectedDetailTagFilter: string;
  setSelectedDetailTagFilter: React.Dispatch<React.SetStateAction<string>>;
  expandedDayEventId: string | null;
  setExpandedDayEventId: React.Dispatch<React.SetStateAction<string | null>>;
  getDaysOfWeek: (dateStr: string) => { dateStr: string; day: number; dayOfWeek: string; isSunday: boolean; isSaturday: boolean }[];
  isResizing: boolean;
  handleStartResize: (e: React.MouseEvent) => void;
  selectedDayDiary: ReturnType<typeof useMoaDayCalendar>['diaries'][string] | undefined;
  selectedDayEvents: ReturnType<typeof useMoaDayCalendar>['filteredEvents'];
  handleDownloadFile: (item: AttachedMediaItem) => void;
  handleDownloadAllZip: () => void;
  handleDownloadByType: (type: 'IMAGE' | 'AUDIO' | 'DOCUMENT') => void;
  getServiceInfo: (type: ServiceType) => { label: string; color: string };
  onNavigateToDuty?: (dutyId?: string) => void;
  onNavigateToGoal?: (goalId?: string) => void;
};

export interface MoaDayDetailPanelProps {
  direction: 'LEFT' | 'RIGHT' | 'BOTTOM';
  panelState: MoaDayPanelState;
}

export const MoaDayDetailPanel: React.FC<MoaDayDetailPanelProps> = ({ direction, panelState }) => {
  const {
    selectedDate,
    setIsDetailModalOpen,
    handleOpenCreateOnDate,
    handleFoldPanel,
    selectedDayDiary,
    selectedDayEvents,
    handleDownloadFile,
    handleDownloadAllZip,
    handleDownloadByType,
    selectedDetailTagFilter,
    setSelectedDetailTagFilter,
    toggleDetailCollapse,
    isDetailCollapsed,
    setPlayingAudio,
    setViewingDoc,
    getServiceInfo
  } = panelState;


    return (
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 p-5 shadow-xs">
        {/* 패널 헤더: 날짜, 확대보기 버튼, 추가 버튼, 방향성 접기 버튼 (요구사항 4-a,b) */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800">
          <div>
            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">선택된 일자</span>
            <h3 className="text-lg font-black text-slate-900 dark:text-zinc-100">
              {selectedDate}
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            {/* 대형 팝업 확대보기 버튼 (요구사항 4-a) */}
            <button
              onClick={() => setIsDetailModalOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 text-xs font-bold flex items-center gap-1 hover:bg-indigo-100 dark:hover:bg-indigo-900 transition-colors whitespace-nowrap"
              title="대형 팝업으로 상세 확대보기"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>확대보기</span>
            </button>

            <button
              onClick={() => handleOpenCreateOnDate(selectedDate, 'PLAN')}
              className="px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 text-xs font-bold flex items-center gap-1 hover:bg-indigo-100 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>추가</span>
            </button>

            {/* 방향성 접기 버튼: 우측일 때 오른쪽으로 접기, 좌측일 때 왼쪽으로 접기, 하단일 때 상하접기 */}
            <button
              onClick={direction === 'BOTTOM' ? toggleDetailCollapse : handleFoldPanel}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
              title={
                direction === 'RIGHT'
                  ? '오른쪽으로 패널 접기'
                  : direction === 'LEFT'
                  ? '왼쪽으로 패널 접기'
                  : isDetailCollapsed
                  ? '패널 펼치기'
                  : '패널 접기'
              }
            >
              {direction === 'RIGHT' ? (
                <PanelRightClose className="w-4 h-4" />
              ) : direction === 'LEFT' ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : isDetailCollapsed ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronUp className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {(!isDetailCollapsed || direction !== 'BOTTOM') && (
          <>
            {/* 일정 목록 */}
            <div className="mt-3 space-y-2">
              <span className="text-xs font-bold text-slate-500">
                등록된 일정 ({selectedDayEvents.length}건)
              </span>
              {selectedDayEvents.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-zinc-500 py-3 text-center">
                  등록된 일정이 없습니다.
                </p>
              ) : (
                selectedDayEvents.map((evt) => (
                  <div
                    key={evt.id}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-100 dark:border-zinc-700/60 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-zinc-100 truncate">
                        {evt.sticker && <span className="mr-1">{evt.sticker}</span>}
                        {evt.isPrivate && <span className="mr-1">🔒</span>}
                        {evt.title}
                      </span>
                      <span
                        style={{ color: evt.color }}
                        className="text-[10px] font-extrabold shrink-0 whitespace-nowrap ml-1"
                      >
                        {evt.serviceType}
                      </span>
                    </div>
                    {evt.amount && (
                      <p className="text-[11px] font-bold text-sky-600 dark:text-sky-400 mt-0.5">
                        {evt.amount.toLocaleString()}원
                      </p>
                    )}
                    {evt.recurrenceRule && (
                      <p className="text-[10px] text-indigo-600 dark:text-indigo-400 mt-0.5 flex items-center gap-1">
                        <span>🔄</span>
                        <span className="truncate">{evt.recurrenceRule.summary.split('\n')[0]}</span>
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* 당일 스마트 다이어리 뷰어 */}
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-zinc-800">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                  <Bookmark className="w-3.5 h-3.5 text-amber-500" />
                  <span>오늘의 스마트 다이어리</span>
                </h4>
                <button
                  onClick={() => handleOpenCreateOnDate(selectedDate, 'DIARY')}
                  className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap"
                >
                  {selectedDayDiary ? '일기 편집' : '+ 일기 쓰기'}
                </button>
              </div>

              {selectedDayDiary ? (
                <div className="p-3.5 rounded-xl bg-amber-50/40 dark:bg-zinc-800/40 border border-amber-200/60 dark:border-zinc-700/60 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-1">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{selectedDayDiary.moodEmoji}</span>
                      <span className="text-base">{selectedDayDiary.weatherEmoji}</span>
                      {selectedDayDiary.weather && (
                        <span className="text-[10px] text-slate-500 font-medium">
                          {selectedDayDiary.weather}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400">{selectedDayDiary.updatedAt}</span>
                  </div>

                  {selectedDayDiary.location && (
                    <div className="text-[10px] text-slate-500 flex items-center gap-1">
                      <span>📍</span>
                      <span>{selectedDayDiary.location}</span>
                    </div>
                  )}

                  {/* 태그 칩 필터 바 (ElmSld03 슬라이드드래그휠 적용) */}
                  <ElmSld03
                    showNavButtons={false}
                    className="min-w-0"
                    innerClassName="flex items-center gap-1 pb-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedDetailTagFilter('ALL')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all whitespace-nowrap shrink-0 ${
                        selectedDetailTagFilter === 'ALL'
                          ? 'bg-amber-500 text-white shadow-2xs'
                          : 'bg-white dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border border-slate-200 dark:border-zinc-700 hover:bg-slate-100'
                      }`}
                    >
                      전체보기
                    </button>
                    {selectedDayDiary.keywordTags.map((tag, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() =>
                          setSelectedDetailTagFilter((prev) => (prev === tag ? 'ALL' : tag))
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all shadow-2xs whitespace-nowrap shrink-0 ${
                          selectedDetailTagFilter === tag
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'bg-white dark:bg-zinc-700 text-indigo-600 dark:text-indigo-300 hover:bg-slate-100'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </ElmSld03>

                  {/* 일기 렌더링 영역 (전체보기 시 공통 + 태그별 에피소드 전수 표시 - 요구사항 5) */}
                  {selectedDetailTagFilter === 'ALL' ? (
                    <div className="space-y-3">
                      {/* 1) 공통 3줄 일기 */}
                      {selectedDayDiary.threeLines &&
                        (selectedDayDiary.threeLines.event || selectedDayDiary.threeLines.thought) && (
                          <div className="p-2.5 rounded-lg bg-white/80 dark:bg-zinc-900/80 border border-amber-200/60 dark:border-zinc-700 text-xs space-y-1">
                            <span className="text-[10px] font-extrabold text-amber-600 dark:text-amber-400 block mb-0.5">
                              📝 공통 3줄 요약
                            </span>
                            {selectedDayDiary.threeLines.event && (
                              <p>
                                <span className="font-bold text-amber-600">사건: </span>
                                {selectedDayDiary.threeLines.event}
                              </p>
                            )}
                            {selectedDayDiary.threeLines.thought && (
                              <p>
                                <span className="font-bold text-amber-600">느낌: </span>
                                {selectedDayDiary.threeLines.thought}
                              </p>
                            )}
                            {selectedDayDiary.threeLines.tomorrow && (
                              <p>
                                <span className="font-bold text-amber-600">내일: </span>
                                {selectedDayDiary.threeLines.tomorrow}
                              </p>
                            )}
                          </div>
                        )}

                      {/* 2) 공통 마크다운 본문 */}
                      {selectedDayDiary.contentMarkdown && (
                        <div className="text-xs text-slate-700 dark:text-zinc-300 max-h-48 overflow-y-auto pt-2 border-t border-amber-100 dark:border-zinc-700">
                          <span className="text-[10px] font-extrabold text-slate-500 dark:text-zinc-400 block mb-1">
                            📄 공통 본문
                          </span>
                          <ElmMkdViewer content={selectedDayDiary.contentMarkdown} />
                        </div>
                      )}

                      {/* 3) 태그별 에피소드 전수 열거 (요구사항 5) */}
                      {selectedDayDiary.taggedBlocks && selectedDayDiary.taggedBlocks.length > 0 && (
                        <div className="space-y-2.5 pt-2 border-t border-amber-200/50 dark:border-zinc-700">
                          <span className="text-[11px] font-extrabold text-indigo-600 dark:text-indigo-400 block">
                            🏷️ 태그별 에피소드 ({selectedDayDiary.taggedBlocks.length}개)
                          </span>
                          {selectedDayDiary.taggedBlocks.map((block) => (
                            <div
                              key={block.tag}
                              className="p-2.5 rounded-lg bg-indigo-50/40 dark:bg-zinc-800/40 border border-indigo-200/60 dark:border-zinc-700 text-xs space-y-1.5"
                            >
                              <span className="text-[10px] font-extrabold text-indigo-700 dark:text-indigo-300 block">
                                {block.tag} 에피소드
                              </span>
                              {block.threeLines && (block.threeLines.event || block.threeLines.thought) && (
                                <div className="space-y-0.5 text-[11px] pl-1.5 border-l-2 border-indigo-300 dark:border-indigo-600">
                                  {block.threeLines.event && <div><strong>사건:</strong> {block.threeLines.event}</div>}
                                  {block.threeLines.thought && <div><strong>느낌:</strong> {block.threeLines.thought}</div>}
                                  {block.threeLines.tomorrow && <div><strong>다짐:</strong> {block.threeLines.tomorrow}</div>}
                                </div>
                              )}
                              {block.contentMarkdown && (
                                <div className="pt-1 text-xs">
                                  <ElmMkdViewer content={block.contentMarkdown} />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    /* 단일 선택 태그 에피소드 */
                    (() => {
                      const targetBlock = selectedDayDiary.taggedBlocks?.find(
                        (b) => b.tag === selectedDetailTagFilter
                      );
                      if (!targetBlock) {
                        return (
                          <div className="p-3 rounded-lg bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 text-center text-xs text-slate-400">
                            [{selectedDetailTagFilter}] 전용 에피소드가 없습니다.
                          </div>
                        );
                      }

                      return (
                        <div className="space-y-2 p-2.5 rounded-lg bg-indigo-50/40 dark:bg-zinc-800/40 border border-indigo-200/60 dark:border-zinc-700 text-xs">
                          <span className="text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400 block">
                            🏷️ [{targetBlock.tag}] 에피소드
                          </span>
                          {targetBlock.threeLines && (targetBlock.threeLines.event || targetBlock.threeLines.thought) && (
                            <div className="space-y-0.5 text-[11px] pl-1.5 border-l-2 border-indigo-300 dark:border-indigo-600">
                              {targetBlock.threeLines.event && <div><strong>사건:</strong> {targetBlock.threeLines.event}</div>}
                              {targetBlock.threeLines.thought && <div><strong>느낌:</strong> {targetBlock.threeLines.thought}</div>}
                              {targetBlock.threeLines.tomorrow && <div><strong>다짐:</strong> {targetBlock.threeLines.tomorrow}</div>}
                            </div>
                          )}
                          {targetBlock.contentMarkdown && (
                            <div className="pt-1 text-xs max-h-48 overflow-y-auto">
                              <ElmMkdViewer content={targetBlock.contentMarkdown} />
                            </div>
                          )}
                        </div>
                      );
                    })()
                  )}

                  {/* 첨부 리소스 및 보기모드 인터랙션 */}
                  {selectedDayDiary.attachedMedia && selectedDayDiary.attachedMedia.length > 0 && (
                    <div className="pt-2 border-t border-amber-200/50 dark:border-zinc-700 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-600 dark:text-zinc-400 flex items-center gap-1">
                          <FolderArchive className="w-3.5 h-3.5 text-indigo-500" />
                          <span>첨부된 리소스 ({selectedDayDiary.attachedMedia.length}개)</span>
                        </span>
                        <button
                          onClick={handleDownloadAllZip}
                          className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5 whitespace-nowrap"
                        >
                          <Download className="w-3 h-3" /> 일괄 ZIP 다운
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        {selectedDayDiary.attachedMedia.map((media) => (
                          <div
                            key={media.id}
                            className="p-2 rounded-lg bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 flex items-center justify-between text-xs"
                          >
                            <div className="flex items-center gap-2 truncate">
                              {media.type === 'AUDIO' && <Mic className="w-3.5 h-3.5 text-rose-500 shrink-0" />}
                              {media.type === 'IMAGE' && <ImageIcon className="w-3.5 h-3.5 text-sky-500 shrink-0" />}
                              {media.type === 'DOCUMENT' && <File className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                              <span className="font-medium text-slate-800 dark:text-zinc-200 truncate max-w-[150px]">
                                {media.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {media.type === 'AUDIO' && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPlayingAudio({
                                      name: media.name,
                                      duration: media.duration || '15:32',
                                      isPlaying: true,
                                      currentTime: 0,
                                      totalTime: 932,
                                      playbackRate: 1.0,
                                    });
                                  }}
                                  className="px-2 py-0.5 rounded bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400 text-[10px] font-bold flex items-center gap-1 hover:bg-rose-100 whitespace-nowrap"
                                >
                                  <Play className="w-3 h-3 fill-current" /> 재생
                                </button>
                              )}
                              {media.type === 'DOCUMENT' && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setViewingDoc({ name: media.name, size: media.size || '1.2 MB' });
                                  }}
                                  className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 text-[10px] font-bold flex items-center gap-1 hover:bg-amber-100 whitespace-nowrap"
                                >
                                  <Eye className="w-3 h-3" /> 열기
                                </button>
                              )}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadFile(media);
                                }}
                                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
                                title="다운로드"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-end gap-1.5 pt-1 text-[10px]">
                        <button
                          onClick={() => handleDownloadByType('IMAGE')}
                          className="text-slate-500 hover:text-sky-600 underline whitespace-nowrap"
                        >
                          사진만 다운
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          onClick={() => handleDownloadByType('AUDIO')}
                          className="text-slate-500 hover:text-rose-600 underline whitespace-nowrap"
                        >
                          녹음만 다운
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          onClick={() => handleDownloadByType('DOCUMENT')}
                          className="text-slate-500 hover:text-amber-600 underline whitespace-nowrap"
                        >
                          문서만 다운
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-zinc-800 text-center">
                  <p className="text-xs text-slate-400 dark:text-zinc-500">
                    작성된 일기가 없습니다.
                  </p>
                  <button
                    onClick={() => handleOpenCreateOnDate(selectedDate, 'DIARY')}
                    className="mt-2 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1 shadow-xs whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>오늘의 일기 쓰기</span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
};
