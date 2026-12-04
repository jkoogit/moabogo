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
} from '../../shared/ui';
import { useMoaDayCalendar } from './day/useMoaDayCalendar';
import { MoaDayDisplaySettingsModal } from './day/MoaDayDisplaySettingsModal';
import { MoaDayUnifiedCreateModal } from './day/MoaDayUnifiedCreateModal';
import { MoaDayCalendarGridSection } from './day/MoaDayCalendarGridSection';
import { MoaDayDetailModal } from './day/MoaDayDetailModal';
import { MoaDayFloatingAudioPlayer } from './day/MoaDayFloatingAudioPlayer';
import { MoaDayDocViewerModal } from './day/MoaDayDocViewerModal';
import { AttachedMediaItem, PanelPosition, ServiceType } from './day/types';

interface SCR_DAY_01_Props {
  onNavigateToLedger?: () => void;
  onNavigateToDuty?: (dutyId?: string) => void;
  onNavigateToGoal?: (goalId?: string) => void;
  onNavigateToRoutine?: () => void;
}

export const SCR_DAY_01_모아데이: React.FC<SCR_DAY_01_Props> = ({
  onNavigateToLedger,
  onNavigateToDuty,
  onNavigateToGoal,
  onNavigateToRoutine,
}) => {
  const calendarState = useMoaDayCalendar();
  const {
    currentYear,
    currentMonth,
    selectedDate,
    setSelectedDate,
    viewMode,
    setViewMode,
    navTitleText,
    handlePrevNav,
    handleNextNav,
    handleGoToday,
    selectedFilters,
    availableFilterTypes,
    handleToggleFilter,
    handleToggleAllFilters,
    isOnlyDiaryFiltered,
    panelPosition,
    savedPanelBeforeCollapse,
    handleSetPanelPosition,
    handleFoldPanel,
    panelWidth,
    setPanelWidth,
    panelHeight,
    setPanelHeight,
    isFullScreen,
    toggleFullScreen,
    isHistoryCollapsed,
    toggleHistoryCollapse,
    isHistoryVisible,
    toggleHistoryVisibility,
    isHistoryContentCollapsed,
    toggleHistoryContentCollapse,
    isDetailCollapsed,
    toggleDetailCollapse,
    isDetailModalOpen,
    setIsDetailModalOpen,
    settings,
    handleUpdateSettings,
    filteredEvents,
    eventsByDate,
    calendarDays,
    handleOpenCreateOnDate,
    isSettingsOpen,
    setIsSettingsOpen,
    isCreateModalOpen,
    setIsCreateModalOpen,
    createModalTab,
    createTargetDate,
    diaries,
    handleSavePlan,
    handleSaveDiary,
    activePastDiaries,
    playingAudio,
    setPlayingAudio,
    viewingDoc,
    setViewingDoc,
    toastMessage,
    setToastMessage,
  } = calendarState;

  // 일자 상세 패널 내 스마트 다이어리 에피소드 태그 필터 (요구사항 10)
  const [selectedDetailTagFilter, setSelectedDetailTagFilter] = useState<string>('ALL');

  useEffect(() => {
    setSelectedDetailTagFilter('ALL');
  }, [selectedDate]);

  // 일간 뷰 상세 아코디언 상태
  const [expandedDayEventId, setExpandedDayEventId] = useState<string | null>(null);

  // 주간 7일간 계산 헬퍼 (월~일 - 요구사항 1-a)
  const getDaysOfWeek = (dateStr: string) => {
    const parts = dateStr.split('-').map(Number);
    const current = new Date(parts[0], parts[1] - 1, parts[2]);
    const day = current.getDay();
    const monday = new Date(current);
    const diff = current.getDate() - (day === 0 ? 6 : day - 1);
    monday.setDate(diff);

    const days: { dateStr: string; day: number; dayOfWeek: string; isSunday: boolean; isSaturday: boolean }[] = [];
    const dayNames = ['월', '화', '수', '목', '금', '토', '일'];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const yStr = d.getFullYear();
      const mStr = String(d.getMonth() + 1).padStart(2, '0');
      const dStr = String(d.getDate()).padStart(2, '0');
      days.push({
        dateStr: `${yStr}-${mStr}-${dStr}`,
        day: d.getDate(),
        dayOfWeek: dayNames[i],
        isSunday: i === 6,
        isSaturday: i === 5,
      });
    }
    return days;
  };

  // 가변 리사이저 드래그 핸들러 (요구사항 4-e)
  const [isResizing, setIsResizing] = useState(false);

  const handleStartResize = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = panelWidth;
    const startH = panelHeight;

    const onMouseMove = (moveEvent: MouseEvent) => {
      if (panelPosition === 'RIGHT') {
        const diff = startX - moveEvent.clientX;
        const nextW = Math.min(560, Math.max(280, startW + diff));
        setPanelWidth(nextW);
      } else if (panelPosition === 'LEFT') {
        const diff = moveEvent.clientX - startX;
        const nextW = Math.min(560, Math.max(280, startW + diff));
        setPanelWidth(nextW);
      } else if (panelPosition === 'BOTTOM') {
        const diff = startY - moveEvent.clientY;
        const nextH = Math.min(520, Math.max(220, startH + diff));
        setPanelHeight(nextH);
      }
    };

    const onMouseUp = () => {
      setIsResizing(false);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  };

  const selectedDayDiary = diaries[selectedDate];
  const selectedDayEvents = eventsByDate[selectedDate] || [];

  // 다운로드 핸들러
  const handleDownloadFile = (item: AttachedMediaItem) => {
    setToastMessage(`💾 [${item.name}] 다운로드를 시작합니다.`);
  };

  const handleDownloadAllZip = () => {
    setToastMessage(`📦 오늘 첨부된 모든 리소스(사진/녹음/문서)를 ZIP 압축 다운로드합니다.`);
  };

  const handleDownloadByType = (type: 'IMAGE' | 'AUDIO' | 'DOCUMENT') => {
    const label = type === 'IMAGE' ? '사진' : type === 'AUDIO' ? '음성녹음' : '문서';
    setToastMessage(`📁 ${label} 파일 전체를 묶어 다운로드합니다.`);
  };

  // 서비스 뱃지 정보
  const getServiceInfo = (type: ServiceType) => {
    switch (type) {
      case 'LEDGER':
        return { label: '가계부 (결제/급여)', color: 'bg-sky-500' };
      case 'DUTY':
        return { label: '모아당번 (과업/대신)', color: 'bg-fuchsia-500' };
      case 'GOAL':
        return { label: '모아목표 (D-Day)', color: 'bg-teal-500' };
      case 'ROUTINE':
        return { label: '모아루틴 (약/세금)', color: 'bg-violet-500' };
      case 'PERSONAL':
        return { label: '개인 할일 📌', color: 'bg-indigo-500' };
      case 'DIARY':
        return { label: '스마트 일기 📝', color: 'bg-amber-500' };
      default:
        return { label: type, color: 'bg-slate-500' };
    }
  };


  const panelState = {
    ...calendarState,
    selectedDetailTagFilter,
    setSelectedDetailTagFilter,
    expandedDayEventId,
    setExpandedDayEventId,
    getDaysOfWeek,
    isResizing,
    handleStartResize,
    selectedDayDiary,
    selectedDayEvents,
    handleDownloadFile,
    handleDownloadAllZip,
    handleDownloadByType,
    getServiceInfo,
    onNavigateToDuty,
    onNavigateToGoal,
  };

  return (
    <div
      className={`min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 pb-28 ${
        isResizing ? 'select-none' : ''
      }`}
    >
      {/* 1. 상단 글로벌 네비게이션 헤더 (요구사항 1, 2-b, 3: 버튼배치 정돈 & 중복버튼 삭제) */}
      <div className="sticky top-0 z-30 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-b border-slate-200 dark:border-zinc-800 px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Group 1 (i): 타이틀 및 배지 영역 */}
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-bold shrink-0">
              <Calendar className="w-5 h-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg md:text-xl font-black tracking-tight text-slate-900 dark:text-zinc-100 whitespace-nowrap">
                  모아데이 (MoaDay)
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                  SCR-DAY-01
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                전역 일정 허브 & PWA 스마트 다이어리
              </p>
            </div>
          </div>

          {/* Group 2 (ii): 동적 연월/주간/일간 네비게이션 & [오늘] & [⚙️ 설정] 묶음 응집 */}
          <div className="flex items-center gap-1.5 self-start lg:self-center flex-wrap">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-zinc-800 p-1 rounded-xl">
              <button
                onClick={handlePrevNav}
                aria-label="이전 대상 이동"
                className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 transition-colors"
                title="이전 (월/주/일)"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-extrabold px-2.5 text-slate-800 dark:text-zinc-200 min-w-[110px] text-center whitespace-nowrap select-none">
                {navTitleText}
              </span>
              <button
                onClick={handleNextNav}
                aria-label="다음 대상 이동"
                className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 transition-colors"
                title="다음 (월/주/일)"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={handleGoToday}
                className="px-2.5 py-1 ml-1 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors whitespace-nowrap"
              >
                오늘
              </button>
            </div>

            {/* [표시 설정] 버튼을 [오늘] 옆으로 이동 응집 (요구사항 2-b) */}
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="p-2 rounded-xl border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 transition-colors flex items-center justify-center shrink-0 shadow-2xs"
              title="모아데이 표시 및 수집 설정"
            >
              <Settings2 className="w-4 h-4 text-slate-600 dark:text-zinc-400" />
            </button>
          </div>

          {/* Group 3 (iii): 뷰모드 탭 단독 배치 (중복 등록버튼 삭제 완료 - 요구사항 3) */}
          <div className="flex items-center justify-between lg:justify-end gap-2 flex-wrap">
            <div className="flex items-center bg-slate-100 dark:bg-zinc-800 p-0.5 rounded-xl text-xs font-bold">
              {(
                [
                  { id: 'MONTH', label: '월간' },
                  { id: 'WEEK', label: '주간' },
                  { id: 'DAY', label: '일간' },
                  { id: 'AGENDA', label: '목록' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  onClick={() => setViewMode(mode.id)}
                  className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap ${
                    viewMode === mode.id
                      ? 'bg-white dark:bg-zinc-700 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 2. 4대 서비스 퀵필터 바 & 뷰모드/패널위치 설정 아이콘 (요구사항 2, 4-a: 접기버튼 제거) */}
        <div className="max-w-7xl mx-auto mt-3 pt-2.5 border-t border-slate-100 dark:border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* 가로 슬라이드 드래그 휠 필터 목록 (타이틀 고정, 전체~개인할일 항목만 ElmSld03 적용) */}
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span className="text-[11px] font-bold text-slate-400 dark:text-zinc-500 shrink-0 flex items-center gap-1 whitespace-nowrap">
              <Filter className="w-3 h-3" /> 필터:
            </span>

            <ElmSld03
              showNavButtons={false}
              className="min-w-0 flex-1"
              innerClassName="flex items-center gap-2 pb-0.5"
            >
              {/* 전체 선택 토글 칩 */}
              <button
                type="button"
                onClick={handleToggleAllFilters}
                className={`px-2.5 py-1 rounded-full text-xs font-bold shrink-0 transition-all flex items-center gap-1.5 whitespace-nowrap border ${
                  selectedFilters.length === availableFilterTypes.length
                    ? 'bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-slate-900 dark:border-zinc-100 shadow-xs'
                    : 'bg-white dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-700 hover:bg-slate-100'
                }`}
              >
                <span>전체 ({selectedFilters.length}/{availableFilterTypes.length})</span>
              </button>

              {/* 켜진 서비스 개별 멀티 토글 칩 */}
              {availableFilterTypes.map((type) => {
                const info = getServiceInfo(type);
                const isSelected = selectedFilters.includes(type);
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleToggleFilter(type)}
                    className={`px-2.5 py-1 rounded-full text-xs font-bold shrink-0 transition-all flex items-center gap-1.5 whitespace-nowrap border ${
                      isSelected
                        ? 'bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-slate-900 dark:border-zinc-100 shadow-xs'
                        : 'bg-white dark:bg-zinc-800/80 text-slate-400 dark:text-zinc-500 border-slate-200/80 dark:border-zinc-700/80 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${isSelected ? info.color : 'bg-slate-300 dark:bg-zinc-600'}`}
                    />
                    <span>{info.label}</span>
                  </button>
                );
              })}
            </ElmSld03>
          </div>

          {/* 뷰 제어 아이콘 툴바 (요구사항 4-a: 접기 제거하고 [좌측|우측|하단] 3개 위치만 제공) */}
          <div className="flex items-center gap-1 shrink-0 self-start sm:self-center border-l sm:border-l sm:pl-3 border-slate-200 dark:border-zinc-800 flex-wrap">
            {/* 1) 달력 전체화면 토글 */}
            <button
              onClick={toggleFullScreen}
              className={`p-1.5 rounded-lg border transition-all flex items-center gap-1 text-xs font-bold ${
                isFullScreen
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
              title={isFullScreen ? '전체화면 해제 (이전 뷰로 복귀)' : '달력 전체화면 (집중 모드)'}
            >
              {isFullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{isFullScreen ? '복귀' : '전체화면'}</span>
            </button>

            {/* 2) 달력이력 (과거의 오늘 회고) 완전 온/오프 (요구사항 1) */}
            <button
              onClick={toggleHistoryVisibility}
              className={`p-1.5 rounded-lg border transition-all flex items-center gap-1 text-xs font-bold ${
                isHistoryVisible
                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-700'
                  : 'border-slate-200 dark:border-zinc-700 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
              title="과거의 오늘 회고 캐러셀 완전 표시/숨김"
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden md:inline">달력이력</span>
            </button>

            {/* 3) 패널 위치 선택기 [좌측 | 우측 | 하단] (접기 버튼 제거 완료 - 요구사항 4-a) */}
            <div className="hidden lg:flex items-center bg-slate-100 dark:bg-zinc-800 p-0.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-xs font-bold">
              {(
                [
                  { pos: 'LEFT', label: '좌측' },
                  { pos: 'RIGHT', label: '우측' },
                  { pos: 'BOTTOM', label: '하단' },
                ] as const
              ).map((p) => (
                <button
                  key={p.pos}
                  onClick={() => handleSetPanelPosition(p.pos)}
                  className={`px-2.5 py-1 rounded text-[11px] transition-all ${
                    panelPosition === p.pos && !isFullScreen
                      ? 'bg-white dark:bg-zinc-700 text-indigo-600 dark:text-indigo-400 shadow-2xs font-extrabold'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* 접힌 패널 다시 열기 플로팅 버튼 (패널이 접혀있을 때만 노출) */}
            {panelPosition === 'COLLAPSED' && !isFullScreen && (
              <button
                onClick={handleFoldPanel}
                className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 text-xs font-bold flex items-center gap-1 hover:bg-indigo-100"
              >
                <PanelRightOpen className="w-3.5 h-3.5" />
                <span>패널 열기</span>
              </button>
            )}
          </div>
        </div>
      </div>


      <MoaDayCalendarGridSection panelState={panelState} />


      {/* 5. 계층적 2단계 표시 설정 모달 */}
      <MoaDayDisplaySettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
      />

      {/* 6. 네이버 스타일 통합 작성 모달 */}
      <MoaDayUnifiedCreateModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        targetDate={createTargetDate}
        defaultTab={createModalTab}
        existingDiary={diaries[createTargetDate]}
        onSavePlan={handleSavePlan}
        onSaveDiary={handleSaveDiary}
        onNotify={setToastMessage}
      />

      {/* 7. 플로팅 오디오 플레이어 바 */}
      <MoaDayFloatingAudioPlayer
        playingAudio={playingAudio}
        onTogglePlay={() =>
          setPlayingAudio((prev) => (prev ? { ...prev, isPlaying: !prev.isPlaying } : null))
        }
        onRateChange={() => {
          if (!playingAudio) return;
          const rates = [0.75, 1.0, 1.25, 1.5, 2.0];
          const nextRate = rates[(rates.indexOf(playingAudio.playbackRate) + 1) % rates.length];
          setPlayingAudio((prev) => (prev ? { ...prev, playbackRate: nextRate } : null));
        }}
        onClose={() => setPlayingAudio(null)}
      />

      {/* 8. 문서 뷰어 모달 */}
      <MoaDayDocViewerModal
        viewingDoc={viewingDoc}
        onClose={() => setViewingDoc(null)}
        onDownload={() => {
          if (viewingDoc) {
            setToastMessage(`💾 [${viewingDoc.name}] 다운로드 완료`);
            setViewingDoc(null);
          }
        }}
      />

      {/* 9. 일기 및 일정 대형 상세 확대보기 팝업 모달 (요구사항 4-a, b) */}
      <MoaDayDetailModal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        selectedDate={selectedDate}
        onDateChange={(newD) => setSelectedDate(newD)}
        diary={selectedDayDiary}
        events={selectedDayEvents}
        onPlayAudio={(media) =>
          setPlayingAudio({
            name: media.name,
            duration: media.duration || '15:32',
            isPlaying: true,
            currentTime: 0,
            totalTime: 932,
            playbackRate: 1.0,
          })
        }
        onViewDoc={(media) => setViewingDoc({ name: media.name, size: media.size || '1.2 MB' })}
        onDownloadItem={handleDownloadFile}
        onDownloadAllZip={handleDownloadAllZip}
        onOpenCreateDiary={() => handleOpenCreateOnDate(selectedDate, 'DIARY')}
        onOpenCreatePlan={() => handleOpenCreateOnDate(selectedDate, 'PLAN')}
      />

      {/* 토스트 알림 */}
      {toastMessage && (
        <ElmToast01
          message={toastMessage}
          onClose={() => setToastMessage(null)}
        />
      )}
    </div>
  );
};
