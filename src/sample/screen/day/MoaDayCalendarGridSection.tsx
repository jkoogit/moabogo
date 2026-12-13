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

import { MoaDayDetailPanel, type MoaDayPanelState } from './MoaDayDetailPanel';

export interface MoaDayCalendarGridSectionProps {
  panelState: MoaDayPanelState;
}

export const MoaDayCalendarGridSection: React.FC<MoaDayCalendarGridSectionProps> = ({ panelState }) => {
  const {
    panelPosition,
    isFullScreen,
    panelWidth,
    handleStartResize,
    viewMode,
    selectedDate,
    setSelectedDate,
    eventsByDate,
    diaries,
    settings,
    handleOpenCreateOnDate,
    getDaysOfWeek,
    handleFoldPanel,
    expandedDayEventId,
    setExpandedDayEventId,
    savedPanelBeforeCollapse,
    calendarDays,
    isOnlyDiaryFiltered,
    navTitleText,
    onNavigateToDuty,
    onNavigateToGoal,
    filteredEvents,
    isHistoryVisible,
    activePastDiaries,
    toggleHistoryContentCollapse,
    isHistoryContentCollapsed,
    panelHeight
  } = panelState;

  return (
    <>
      {/* 3. 메인 그리드 및 가변 리사이저 레이아웃 (요구사항 4-e 드래그 리사이징) */}
      <div className="max-w-7xl mx-auto px-4 mt-4">
        <div
          className={`flex flex-col lg:flex-row gap-0 items-start ${
            panelPosition === 'BOTTOM' ? 'flex-col' : ''
          }`}
        >
          {/* 패널이 'LEFT'일 때 상세 패널 좌측 배치 */}
          {!isFullScreen && panelPosition === 'LEFT' && (
            <div
              style={{ width: `${panelWidth}px` }}
              className="hidden lg:block shrink-0 space-y-4"
            >
              <MoaDayDetailPanel direction="LEFT" panelState={panelState} />
            </div>
          )}

          {/* 좌측 리사이저 바 (패널이 LEFT일 때) */}
          {!isFullScreen && panelPosition === 'LEFT' && (
            <div
              onMouseDown={handleStartResize}
              className="hidden lg:flex w-3 hover:w-3.5 items-center justify-center cursor-col-resize group shrink-0 self-stretch px-0.5"
              title="드래그하여 패널 너비 조절"
            >
              <div className="w-1 h-12 rounded-full bg-slate-300 dark:bg-zinc-700 group-hover:bg-indigo-500 group-hover:w-1.5 transition-all" />
            </div>
          )}

          {/* 좌측 접힘 상태일 때: 좌측 경계면 슬림 펴기 핸들 (요구사항 3-b) */}
          {!isFullScreen && panelPosition === 'COLLAPSED' && savedPanelBeforeCollapse === 'LEFT' && (
            <button
              onClick={handleFoldPanel}
              className="hidden lg:flex w-6 hover:w-7 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:hover:bg-indigo-900 border border-indigo-200 dark:border-indigo-800 rounded-r-xl items-center justify-center py-6 text-indigo-600 dark:text-indigo-400 font-extrabold text-[11px] [writing-mode:vertical-lr] tracking-wider shadow-md transition-all self-stretch my-2 shrink-0 cursor-pointer"
              title="접힌 좌측 상세 패널 다시 열기"
            >
              <span>▶ 패널 열기</span>
            </button>
          )}

          {/* 중앙 메인 캘린더 영역 (가변 너비) */}
          <div className="flex-1 w-full space-y-4 min-w-0">
            {/* 1. 월간 뷰 */}
            {viewMode === 'MONTH' && (
              <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-xs overflow-hidden">
                {/* 요일 헤더 */}
                <div className="grid grid-cols-7 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-800/40 text-center text-xs font-bold py-2.5">
                  <span className="text-rose-500">일</span>
                  <span>월</span>
                  <span>화</span>
                  <span>수</span>
                  <span>목</span>
                  <span>금</span>
                  <span className="text-sky-500">토</span>
                </div>

                {/* 날짜 셀 그리드 (6주 42칸) */}
                <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-zinc-800/60 border-b border-slate-100 dark:border-zinc-800/60">
                  {calendarDays.map((cell, idx) => {
                    const dayEvents = eventsByDate[cell.dateStr] || [];
                    const dayDiary = diaries[cell.dateStr];
                    const isSelected = selectedDate === cell.dateStr;
                    const isToday = cell.dateStr === '2026-11-22';
                    const isSunday = idx % 7 === 0;
                    const isSaturday = idx % 7 === 6;

                    return (
                      <div
                        key={cell.dateStr}
                        onClick={() => setSelectedDate(cell.dateStr)}
                        className={`group relative min-h-[92px] sm:min-h-[110px] p-1.5 transition-colors cursor-pointer select-none ${
                          !cell.isCurrentMonth
                            ? 'bg-slate-50/40 dark:bg-zinc-900/30 opacity-40'
                            : isSelected
                            ? 'bg-indigo-50/50 dark:bg-indigo-950/20 ring-2 ring-indigo-500 inset-ring'
                            : 'hover:bg-slate-50 dark:hover:bg-zinc-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-xs font-extrabold w-6 h-6 flex items-center justify-center rounded-full ${
                              isToday
                                ? 'bg-indigo-600 text-white'
                                : isSunday
                                ? 'text-rose-500'
                                : isSaturday
                                ? 'text-sky-500'
                                : 'text-slate-800 dark:text-zinc-200'
                            }`}
                          >
                            {cell.day}
                          </span>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenCreateOnDate(cell.dateStr, 'PLAN');
                            }}
                            className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md bg-indigo-50 dark:bg-indigo-950/80 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-600 dark:text-indigo-400"
                            title="이 날짜에 계획/일기 추가"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* 일기 배지 (기본 📝, 단독 필터 시 기분 이모지) */}
                        {dayDiary && (
                          <div className="mt-1 flex items-center gap-1">
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1 whitespace-nowrap"
                              title={dayDiary.keywordTags.join(' ')}
                            >
                              <span>{isOnlyDiaryFiltered ? dayDiary.moodEmoji : '📝'}</span>
                              <span className="hidden sm:inline truncate max-w-[60px]">
                                {dayDiary.keywordTags[0] || '일기'}
                              </span>
                            </span>
                          </div>
                        )}

                        {/* 일정 목록 */}
                        <div className="mt-1 space-y-1">
                          {dayEvents.slice(0, 2).map((evt) => (
                            <div
                              key={evt.id}
                              style={{ borderLeftColor: evt.color }}
                              className="text-[10px] leading-tight font-medium px-1.5 py-0.5 rounded bg-slate-100/90 dark:bg-zinc-800/90 text-slate-800 dark:text-zinc-200 truncate border-l-2"
                              title={evt.title}
                            >
                              {evt.sticker && <span className="mr-0.5">{evt.sticker}</span>}
                              {evt.isPrivate && <span className="mr-0.5">🔒</span>}
                              <span>{evt.title}</span>
                            </div>
                          ))}
                          {dayEvents.length > 2 && (
                            <span className="text-[9px] font-bold text-slate-400 dark:text-zinc-500 pl-1 block">
                              +{dayEvents.length - 2}건 더보기
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 2. 주간 뷰: 월~일 7일간 일자별 테두리 카드로 묶어 그룹핑 표시 (요구사항 1-a) */}
            {viewMode === 'WEEK' && (
              <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-indigo-500" />
                    <h3 className="text-sm font-extrabold text-slate-800 dark:text-zinc-200">
                      주간 일정 그룹핑 목록 ({navTitleText})
                    </h3>
                  </div>
                  <span className="text-xs text-slate-400">월~일 7일간 테두리 카드 그룹핑</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {getDaysOfWeek(selectedDate).map((dayInfo) => {
                    const dEvents = eventsByDate[dayInfo.dateStr] || [];
                    const dDiary = diaries[dayInfo.dateStr];
                    const isSelected = selectedDate === dayInfo.dateStr;
                    const isToday = dayInfo.dateStr === '2026-11-22';

                    return (
                      <div
                        key={dayInfo.dateStr}
                        onClick={() => setSelectedDate(dayInfo.dateStr)}
                        className={`p-3.5 rounded-2xl border-2 transition-all cursor-pointer select-none flex flex-col justify-between min-h-[140px] ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/20 shadow-xs'
                            : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-800/50 hover:border-slate-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        <div>
                          {/* 일자 헤더 */}
                          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-zinc-800/80">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-xs font-black px-2 py-0.5 rounded-full ${
                                  isToday
                                    ? 'bg-indigo-600 text-white'
                                    : dayInfo.isSunday
                                    ? 'text-rose-500 bg-rose-50 dark:bg-rose-950/50'
                                    : dayInfo.isSaturday
                                    ? 'text-sky-500 bg-sky-50 dark:bg-sky-950/50'
                                    : 'text-slate-800 dark:text-zinc-200 bg-slate-100 dark:bg-zinc-800'
                                }`}
                              >
                                {dayInfo.day}일 ({dayInfo.dayOfWeek})
                              </span>
                              {isToday && (
                                <span className="text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400">
                                  오늘
                                </span>
                              )}
                            </div>

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenCreateOnDate(dayInfo.dateStr, 'PLAN');
                              }}
                              className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-zinc-800"
                              title="일정/일기 추가"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* 일기 뱃지 */}
                          {dDiary && (
                            <div className="mt-2">
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1 w-fit">
                                <span>{isOnlyDiaryFiltered ? dDiary.moodEmoji : '📝'}</span>
                                <span className="truncate max-w-[120px]">{dDiary.keywordTags[0] || '일기'}</span>
                              </span>
                            </div>
                          )}

                          {/* 등록된 일정 목록 */}
                          <div className="mt-2 space-y-1.5">
                            {dEvents.length === 0 ? (
                              <p className="text-[11px] text-slate-400 dark:text-zinc-500 py-1">
                                일정 없음
                              </p>
                            ) : (
                              dEvents.map((evt) => (
                                <div
                                  key={evt.id}
                                  style={{ borderLeftColor: evt.color }}
                                  className="text-[11px] leading-tight font-medium p-1.5 rounded bg-slate-50 dark:bg-zinc-800/80 text-slate-800 dark:text-zinc-200 border-l-2"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="truncate font-bold">
                                      {evt.sticker && <span className="mr-0.5">{evt.sticker}</span>}
                                      {evt.title}
                                    </span>
                                    {evt.startTime && (
                                      <span className="text-[10px] text-slate-400 shrink-0 ml-1">
                                        {evt.startTime}
                                      </span>
                                    )}
                                  </div>
                                  {evt.amount && (
                                    <p className="text-[10px] font-bold text-sky-600 dark:text-sky-400 mt-0.5">
                                      {evt.amount.toLocaleString()}원
                                    </p>
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        <div className="mt-3 pt-1.5 border-t border-slate-100 dark:border-zinc-800/60 flex items-center justify-between text-[10px] text-slate-400">
                          <span>{dEvents.length}건 등록</span>
                          {isSelected && <span className="text-indigo-600 font-bold">선택됨 ✓</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. 일간 뷰: 등록 항목 시간대별 열거 & 클릭 시 세부 아코디언 펼침 (요구사항 1-b) */}
            {viewMode === 'DAY' && (
              <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-800 dark:text-zinc-200 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-indigo-500" />
                      <span>{selectedDate} 일간 상세 타임라인</span>
                      <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-full">
                        총 {(eventsByDate[selectedDate] || []).length}건
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      항목을 클릭하면 상세 메모 및 위치 정보 아코디언이 펼쳐집니다.
                    </p>
                  </div>
                  <button
                    onClick={() => handleOpenCreateOnDate(selectedDate, 'PLAN')}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>일정 추가</span>
                  </button>
                </div>

                {(eventsByDate[selectedDate] || []).length === 0 ? (
                  <div className="py-12 text-center border-2 border-dashed border-slate-200 dark:border-zinc-800 rounded-2xl">
                    <p className="text-sm font-medium text-slate-400 dark:text-zinc-500">
                      이 날짜에 등록된 일정이 없습니다.
                    </p>
                    <button
                      onClick={() => handleOpenCreateOnDate(selectedDate, 'PLAN')}
                      className="mt-3 px-4 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>새 일정 또는 스마트 일기 작성</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {(eventsByDate[selectedDate] || []).map((evt) => {
                      const isExpanded = expandedDayEventId === evt.id;
                      return (
                        <div
                          key={evt.id}
                          onClick={() => setExpandedDayEventId(isExpanded ? null : evt.id)}
                          className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 hover:border-indigo-400 transition-all cursor-pointer bg-white dark:bg-zinc-800/40"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                              <div
                                style={{ backgroundColor: evt.color }}
                                className="w-2.5 h-10 rounded-full shrink-0 mt-0.5"
                              />
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                                    {evt.startTime ? `${evt.startTime} ~ ${evt.endTime || '종료시'}` : '종일'}
                                  </span>
                                  {evt.isImportant && (
                                    <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                                      중요 ⭐
                                    </span>
                                  )}
                                  {evt.isPrivate && (
                                    <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                                      🔒 비공개
                                    </span>
                                  )}
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400">
                                    {evt.serviceType}
                                  </span>
                                </div>

                                <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100 mt-1">
                                  {evt.sticker && <span className="mr-1">{evt.sticker}</span>}
                                  {evt.title}
                                </h4>

                                {evt.amount && (
                                  <p className="text-xs font-extrabold text-sky-600 dark:text-sky-400 mt-0.5">
                                    금액: {evt.amount.toLocaleString()}원
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {evt.sourceId && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (evt.serviceType === 'DUTY') onNavigateToDuty?.(evt.sourceId);
                                    if (evt.serviceType === 'GOAL') onNavigateToGoal?.(evt.sourceId);
                                  }}
                                  className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1"
                                >
                                  상세보기 <ExternalLink className="w-3 h-3" />
                                </button>
                              )}
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4 text-slate-400" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-zinc-800 text-xs space-y-1.5 text-slate-600 dark:text-zinc-400">
                              {evt.description && (
                                <p>
                                  <strong>메모/설명:</strong> {evt.description}
                                </p>
                              )}
                              {evt.location && (
                                <p>
                                  <strong>위치:</strong> 📍 {evt.location}
                                </p>
                              )}
                              {evt.recurrenceRule && (
                                <p className="text-indigo-600 dark:text-indigo-400">
                                  <strong>반복 규칙:</strong> 🔄 {evt.recurrenceRule.summary}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 4. 아젠다 목록 뷰 */}
            {viewMode === 'AGENDA' && (
              <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 p-5 shadow-xs">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800 mb-4">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-indigo-500" />
                    <span>전체 일정 타임라인 ({filteredEvents.length}건)</span>
                  </h3>
                  <span className="text-xs text-slate-400">시간순 정렬</span>
                </div>
                <div className="space-y-3">
                  {filteredEvents.map((evt) => (
                    <div
                      key={evt.id}
                      onClick={() => setSelectedDate(evt.date)}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 hover:border-indigo-400 transition-all flex items-start justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-start gap-3">
                        <div
                          style={{ backgroundColor: evt.color }}
                          className="w-2.5 h-10 rounded-full shrink-0 mt-0.5"
                        />
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                              {evt.date} {evt.startTime ? `(${evt.startTime})` : '(종일)'}
                            </span>
                            {evt.isImportant && (
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400 whitespace-nowrap">
                                중요 ⭐
                              </span>
                            )}
                            {evt.isPrivate && (
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                                🔒 비공개
                              </span>
                            )}
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 whitespace-nowrap">
                              {evt.serviceType}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100 mt-0.5">
                            {evt.sticker && <span className="mr-1">{evt.sticker}</span>}
                            {evt.title}
                          </h4>
                          {evt.amount && (
                            <p className="text-xs font-extrabold text-sky-600 dark:text-sky-400 mt-0.5">
                              금액: {evt.amount.toLocaleString()}원
                            </p>
                          )}
                          {evt.description && (
                            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                              {evt.description}
                            </p>
                          )}
                        </div>
                      </div>
                      {evt.sourceId && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (evt.serviceType === 'DUTY') onNavigateToDuty?.(evt.sourceId);
                            if (evt.serviceType === 'GOAL') onNavigateToGoal?.(evt.sourceId);
                          }}
                          className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1 shrink-0 whitespace-nowrap"
                        >
                          상세보기 <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 과거의 오늘 동적 회고 캐러셀 (완전 표시/숨김 & 헤더 유지 아코디언 & 가로 드래그 스크롤 - 요구사항 1, 2, 3) */}
            {isHistoryVisible && activePastDiaries.length > 0 && !isFullScreen && (
              <div className="bg-gradient-to-r from-amber-50/70 via-orange-50/40 to-indigo-50/50 dark:from-zinc-900 dark:via-zinc-900/90 dark:to-zinc-900 rounded-2xl border border-amber-200/70 dark:border-zinc-800 p-5 shadow-xs">
                <div className="flex items-center justify-between pb-3 border-b border-amber-200/40 dark:border-zinc-800 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🕰️</span>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                        <span>과거의 오늘 (On This Day)</span>
                        <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 rounded-full whitespace-nowrap">
                          최근 {settings.pastYearsCount}개년 복기
                        </span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        N년 전 오늘, 나는 어떤 일상과 소비를 기록했을까요? (가로 드래그/휠 지원)
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={toggleHistoryContentCollapse}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-amber-100/60 dark:hover:bg-zinc-800 transition-colors"
                    title={isHistoryContentCollapsed ? '내용 펼치기' : '내용 접기 (헤더 유지)'}
                  >
                    {isHistoryContentCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                  </button>
                </div>

                {!isHistoryContentCollapsed && (
                  <ElmSld03
                    showNavButtons={false}
                    stepWidth={280}
                    className="min-w-0"
                    innerClassName="flex items-stretch gap-3 pb-1"
                  >
                    {activePastDiaries.map((past) => (
                      <div
                        key={past.yearsAgo}
                        className="min-w-[260px] max-w-[320px] p-3.5 rounded-xl bg-white dark:bg-zinc-800/80 border border-amber-100 dark:border-zinc-700/80 shadow-xs shrink-0 self-stretch flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-500 text-white whitespace-nowrap">
                              {past.yearsAgo}년 전 ({past.year}년)
                            </span>
                            <span className="text-sm">{past.moodEmoji}</span>
                          </div>
                          <h4 className="text-xs font-bold text-slate-900 dark:text-zinc-100 line-clamp-1">
                            {past.title}
                          </h4>
                          <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-1 line-clamp-3 leading-relaxed">
                            {past.content}
                          </p>
                        </div>
                        {past.spendingSummary && (
                          <div className="mt-3 pt-2 border-t border-slate-100 dark:border-zinc-700/60 flex items-center gap-1.5 text-[10px] font-bold text-sky-600 dark:text-sky-400">
                            <Wallet className="w-3 h-3" />
                            <span className="truncate">{past.spendingSummary}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </ElmSld03>
                )}
              </div>
            )}
          </div>

          {/* 우측 접힘 상태일 때: 우측 경계면 슬림 펴기 핸들 (요구사항 3-b) */}
          {!isFullScreen && panelPosition === 'COLLAPSED' && savedPanelBeforeCollapse === 'RIGHT' && (
            <button
              onClick={handleFoldPanel}
              className="hidden lg:flex w-6 hover:w-7 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:hover:bg-indigo-900 border border-indigo-200 dark:border-indigo-800 rounded-l-xl items-center justify-center py-6 text-indigo-600 dark:text-indigo-400 font-extrabold text-[11px] [writing-mode:vertical-lr] tracking-wider shadow-md transition-all self-stretch my-2 shrink-0 cursor-pointer"
              title="접힌 우측 상세 패널 다시 열기"
            >
              <span>◀ 패널 열기</span>
            </button>
          )}

          {/* 우측 리사이저 바 (패널이 RIGHT일 때) */}
          {!isFullScreen && panelPosition === 'RIGHT' && (
            <div
              onMouseDown={handleStartResize}
              className="hidden lg:flex w-3 hover:w-3.5 items-center justify-center cursor-col-resize group shrink-0 self-stretch px-0.5"
              title="드래그하여 패널 너비 조절"
            >
              <div className="w-1 h-12 rounded-full bg-slate-300 dark:bg-zinc-700 group-hover:bg-indigo-500 group-hover:w-1.5 transition-all" />
            </div>
          )}

          {/* 패널이 'RIGHT'일 때 상세 패널 우측 배치 */}
          {!isFullScreen && panelPosition === 'RIGHT' && (
            <div
              style={{ width: `${panelWidth}px` }}
              className="hidden lg:block shrink-0 space-y-4"
            >
              <MoaDayDetailPanel direction="RIGHT" panelState={panelState} />
            </div>
          )}

          {/* 모바일 화면에서는 항상 캘린더 아래에 배치 */}
          {!isFullScreen && panelPosition !== 'COLLAPSED' && panelPosition !== 'BOTTOM' && (
            <div className="block lg:hidden w-full mt-4 space-y-4">
              <MoaDayDetailPanel direction="BOTTOM" panelState={panelState} />
            </div>
          )}
        </div>

        {/* 하단 패널 리사이저 바 (패널이 BOTTOM일 때) */}
        {!isFullScreen && panelPosition === 'BOTTOM' && (
          <>
            <div
              onMouseDown={handleStartResize}
              className="w-full h-3 hover:h-4 flex items-center justify-center cursor-row-resize group my-1"
              title="드래그하여 패널 높이 조절"
            >
              <div className="h-1 w-20 rounded-full bg-slate-300 dark:bg-zinc-700 group-hover:bg-indigo-500 group-hover:h-1.5 transition-all" />
            </div>
            <div
              style={{ minHeight: `${panelHeight}px` }}
              className="w-full space-y-4"
            >
              <MoaDayDetailPanel direction="BOTTOM" panelState={panelState} />
            </div>
          </>
        )}

        {/* 하단 패널이 접혀있을 때: 하단 슬림 펴기 핸들 바 (요구사항 3-b) */}
        {!isFullScreen && panelPosition === 'COLLAPSED' && savedPanelBeforeCollapse === 'BOTTOM' && (
          <div className="w-full flex justify-center py-2">
            <button
              onClick={handleFoldPanel}
              className="px-5 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:hover:bg-indigo-900 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 font-bold text-xs flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
              title="접힌 하단 상세 패널 다시 펼치기"
            >
              <ChevronUp className="w-4 h-4" />
              <span>▲ 상세 패널 펼치기</span>
            </button>
          </div>
        )}
      </div>
    </>
  );
};
