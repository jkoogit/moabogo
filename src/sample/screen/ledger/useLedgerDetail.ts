import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  SAMPLE_RECEIPTS,
  type LedgerType,
  type LedgerPeriodType,
  type LedgerSubType,
  type LedgerClosingStatus,
  type LedgerRole,
  type MainAxisTab,
  type WriteSubTab,
  type DeckTab,
  type ExpenseSubTab,
  type IncomeSubTab,
  type AnalysisSubTab,
  type AnalysisReportSnapshot,
  type DynamicBannerItem,
  type ExpenseProofItem,
  type LedgerMember,
  type LedgerBook,
  type LedgerTransaction,
  type CardStatementSummary,
  type CardStatementIntakeReview,
  type FixedIncomeRule,
  type BankStatementImportItem,
  type DailyAggregationItem,
} from '../../../widgets/ledger/types';
import {
  COVER_COLOR_PRESETS,
  adjustBrightness,
  getThicknessScale,
} from '../../../widgets/ledger/CartoonBookObject';
import {
  OCTOBER_CARD_STATEMENTS,
  useNonPassiveHorizontalScroll,
} from './ledgerSampleConstants';
import { clientStorage } from '../../../shared/lib/clientStorage';
import { useRepositories } from '../../../app/RepositoryContext';
import { p05FinanceApi } from '../../../services/repositories/ledgerRepository';

export function useLedgerDetail() {
  const {
    dataSourceMode,
    repositories: { ledger },
  } = useRepositories();
  // [슬라이드드래그휠 전파 차단 3대 Ref]
  const bookshelfFilterBarRef = useNonPassiveHorizontalScroll<HTMLDivElement>(); // CSS Selector 1
  const mainAxisSwitchBarRef = useNonPassiveHorizontalScroll<HTMLDivElement>();  // CSS Selector 2
  const secondaryToolsBarRef = useNonPassiveHorizontalScroll<HTMLDivElement>();  // CSS Selector 3

  // --------------------------------------------------------------------------
  // 1. 가로 형태의 쌓여있는 가계부 책꽂이 데이터셋 (각 책마다 고유 디자인 적용)
  // --------------------------------------------------------------------------
  const [ledgers, setLedgers] = useState<LedgerBook[]>([
    {
      id: 'led-group-01',
      title: '우리 4인 가족 행복 가계부',
      type: 'GROUP',
      periodType: 'LONG_TERM',
      subType: 'STANDARD',
      closingStatus: 'OPEN',
      description: '정식 회원 전용 · 공동 생활비 및 공과금 분담',
      balance: 4850000,
      currency: 'KRW',
      designStyle: 'LEATHER', // 딥 에메랄드 프리미엄 가죽 바인더 룩
      colorTheme: {
        bg: 'from-emerald-900/10 via-emerald-800/5 to-transparent',
        border: 'border-emerald-600/40',
        spineGrad: 'bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-950 text-emerald-100',
        labelBg: 'bg-emerald-950/80 border border-emerald-500/40',
        labelText: 'text-emerald-300',
        bookmarkColor: 'bg-emerald-500 text-white',
        accent: 'text-emerald-600 dark:text-emerald-400',
      },
      membersCount: 4,
      createdAt: '2026-01-10',
      settlementCycle: '매월 말일 결산',
    },
    {
      id: 'led-personal-01',
      title: '구본영 개인 자산·투자 가계부',
      type: 'PERSONAL',
      periodType: 'LONG_TERM',
      subType: 'STANDARD',
      closingStatus: 'OPEN',
      description: '단독 소유 · 개인 취미, 자기계발 및 비상금 운용',
      balance: 1820000,
      currency: 'KRW',
      designStyle: 'HARDCOVER', // 미드나잇 블루 모던 하드커버 룩
      colorTheme: {
        bg: 'from-indigo-900/10 via-indigo-800/5 to-transparent',
        border: 'border-indigo-600/40',
        spineGrad: 'bg-gradient-to-r from-indigo-800 via-blue-900 to-indigo-950 text-indigo-100',
        labelBg: 'bg-indigo-950/80 border border-indigo-500/40',
        labelText: 'text-indigo-300',
        bookmarkColor: 'bg-indigo-500 text-white',
        accent: 'text-indigo-600 dark:text-indigo-400',
      },
      membersCount: 1,
      createdAt: '2025-11-01',
      settlementCycle: '매월 25일 급여일',
    },
    {
      id: 'led-pocket-01',
      title: '자녀 민우의 첫 용돈기입장',
      type: 'PERSONAL',
      periodType: 'LONG_TERM',
      subType: 'POCKET_MONEY',
      closingStatus: 'OPEN',
      budgetCap: 150000,
      spentAmount: 82000,
      resetCycle: 'MONTHLY',
      description: '자녀 용돈 지출 통제 · 월 15만 원 한도 및 일자별 소비 기록',
      balance: 68000,
      currency: 'KRW',
      designStyle: 'KRAFT', // 따뜻한 크라프트지 바인더
      colorTheme: {
        bg: 'from-amber-900/10 via-amber-800/5 to-transparent',
        border: 'border-amber-500/40',
        spineGrad: 'bg-gradient-to-r from-amber-600 via-yellow-700 to-amber-900 text-yellow-100',
        labelBg: 'bg-yellow-950/80 border border-yellow-500/40',
        labelText: 'text-yellow-300',
        bookmarkColor: 'bg-yellow-500 text-stone-900',
        accent: 'text-yellow-600 dark:text-yellow-400',
      },
      membersCount: 2,
      createdAt: '2026-03-01',
      settlementCycle: '매월 1일 용돈 리셋',
    },
    {
      id: 'led-instance-01',
      title: '2026 동창회 강릉 펜션 모임',
      type: 'INSTANCE',
      periodType: 'SHORT_TERM',
      subType: 'STANDARD',
      closingStatus: 'CLOSED',
      allowReopen: true,
      closedAt: '2026-10-05',
      description: '단기 모임 인스턴스 · 미가입 게스트 허용 & 정산 마감 보관',
      balance: 420000,
      currency: 'KRW',
      designStyle: 'KRAFT', // 따뜻한 크라프트지 & 빈티지 바인더 룩
      colorTheme: {
        bg: 'from-amber-900/10 via-amber-800/5 to-transparent',
        border: 'border-amber-600/40',
        spineGrad: 'bg-gradient-to-r from-amber-800 via-orange-900 to-amber-950 text-amber-100',
        labelBg: 'bg-amber-950/80 border border-amber-500/40',
        labelText: 'text-amber-300',
        bookmarkColor: 'bg-amber-500 text-white',
        accent: 'text-amber-600 dark:text-amber-400',
      },
      membersCount: 6,
      createdAt: '2026-10-01',
      settlementCycle: '정산 마감 완료 (영수증 보관)',
    },
    {
      id: 'led-fabric-01',
      title: '주말 러닝 크루 회비 장부',
      type: 'INSTANCE',
      periodType: 'LONG_TERM',
      subType: 'STANDARD',
      closingStatus: 'OPEN',
      description: '정기 러닝 번개 모임 · 음료비 및 마라톤 참가비 정산',
      balance: 185000,
      currency: 'KRW',
      designStyle: 'FABRIC', // 포근한 바이올렛 린넨 패브릭 바인더 룩
      colorTheme: {
        bg: 'from-purple-900/10 via-fuchsia-800/5 to-transparent',
        border: 'border-purple-600/40',
        spineGrad: 'bg-gradient-to-r from-purple-800 via-fuchsia-900 to-purple-950 text-purple-100',
        labelBg: 'bg-purple-950/80 border border-purple-500/40',
        labelText: 'text-purple-300',
        bookmarkColor: 'bg-purple-500 text-white',
        accent: 'text-purple-600 dark:text-purple-400',
      },
      membersCount: 5,
      createdAt: '2026-09-15',
      settlementCycle: '매월 15일 회비 결산',
    },
    {
      id: 'led-slate-01',
      title: '비상금 & 재테크 투자 일지',
      type: 'PERSONAL',
      periodType: 'LONG_TERM',
      subType: 'STANDARD',
      closingStatus: 'OPEN',
      description: '단독 운용 · 비상금 통장 및 배당 재투자 내역 분리 관리',
      balance: 12500000,
      currency: 'KRW',
      designStyle: 'SLATE', // 매트 슬레이트 & 실버 리벳 미니멀 바인더 룩
      colorTheme: {
        bg: 'from-slate-900/15 via-zinc-800/5 to-transparent',
        border: 'border-slate-500/40',
        spineGrad: 'bg-gradient-to-r from-slate-700 via-zinc-800 to-slate-950 text-slate-100',
        labelBg: 'bg-slate-950/80 border border-slate-500/40',
        labelText: 'text-slate-300',
        bookmarkColor: 'bg-slate-500 text-white',
        accent: 'text-slate-600 dark:text-slate-400',
      },
      membersCount: 1,
      createdAt: '2025-08-01',
      settlementCycle: '분기별 투자 결산',
    },
    {
      id: 'led-vintage-01',
      title: '2026 유럽 가족 배낭여행 경비록',
      type: 'INSTANCE',
      periodType: 'SHORT_TERM',
      subType: 'STANDARD',
      closingStatus: 'SETTLED',
      allowReopen: false,
      closedAt: '2026-08-10',
      description: '클래식 빈티지 양장본 · 여행 경비 외화 환전 및 정산 마감 완료',
      balance: 3420000,
      currency: 'KRW',
      designStyle: 'VINTAGE_BURGUNDY', // 클래식 버건디 골드 엠보싱 빈티지 양장본
      colorTheme: {
        bg: 'from-rose-950/20 via-amber-950/10 to-transparent',
        border: 'border-amber-700/50',
        spineGrad: 'bg-gradient-to-r from-red-950 via-rose-900 to-amber-950 text-amber-200',
        labelBg: 'bg-amber-100/95 dark:bg-amber-950/90 border border-amber-600/60 shadow-xs',
        labelText: 'text-amber-950 dark:text-amber-200',
        bookmarkColor: 'bg-amber-500 text-amber-950',
        accent: 'text-amber-600 dark:text-amber-400',
      },
      membersCount: 4,
      createdAt: '2026-07-20',
      settlementCycle: '최종 결산 완료',
    },
  ]);

  const [activeLedgerId, setActiveLedgerId] = useState<string>('led-group-01');
  const currentLedger = useMemo(
    () => ledgers.find((l) => l.id === activeLedgerId) || ledgers[0],
    [ledgers, activeLedgerId]
  );

  // [6P-03 Wave 2] 실 DB 가계부 목록 동기화
  useEffect(() => {
    if (dataSourceMode === 'LOCAL_ONLY') return;
    let active = true;
    ledger
      .listLedgers({ mode: dataSourceMode })
      .then((remoteLedgers) => {
        if (!active) return;
        if (dataSourceMode === 'API_ONLY' || remoteLedgers.length > 0) {
          const mapped: LedgerBook[] = remoteLedgers.map((rl, idx) => ({
            id: rl.ledgerId,
            title: rl.ledgerName,
            type: rl.ledgerType as LedgerType,
            periodType: rl.isInstance ? 'SHORT_TERM' : 'LONG_TERM',
            subType: 'STANDARD',
            closingStatus: 'OPEN',
            description: `${rl.ledgerType} · ${rl.role || 'OWNER'}`,
            balance: 0,
            currency: 'KRW',
            designStyle: idx % 2 === 0 ? 'LEATHER' : 'HARDCOVER',
            colorTheme: {
              bg: 'from-emerald-900/10 via-emerald-800/5 to-transparent',
              border: 'border-emerald-600/40',
              spineGrad: 'bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-950 text-emerald-100',
              labelBg: 'bg-emerald-950/80 border border-emerald-500/40',
              labelText: 'text-emerald-300',
              bookmarkColor: 'bg-emerald-500 text-white',
              accent: 'text-emerald-600 dark:text-emerald-400',
            },
            membersCount: 1,
            createdAt: rl.createdAt || '2026-12-08',
            settlementCycle: '매월 말일 결산',
          }));
          setLedgers(mapped);
          if (mapped.length > 0 && !mapped.some((m) => m.id === activeLedgerId)) {
            setActiveLedgerId(mapped[0].id);
          }
        }
      })
      .catch(() => {
        // API_ONLY 조회 오류는 아래 거래 조회 또는 배너로 처리
      });
    return () => {
      active = false;
    };
  }, [dataSourceMode, ledger]);

  // [6P-03 Wave 2] 선택된 가계부의 거래 내역 및 반복규칙 실 DB 동기화
  useEffect(() => {
    if (dataSourceMode === 'LOCAL_ONLY' || !activeLedgerId) return;
    let active = true;
    ledger
      .listTransactions(activeLedgerId, { mode: dataSourceMode })
      .then((remoteTxs) => {
        if (!active) return;
        if (dataSourceMode === 'API_ONLY' || remoteTxs.length > 0) {
          const mappedTxs: LedgerTransaction[] = remoteTxs.map((tx) => ({
            id: tx.transactionId,
            ledgerId: tx.ledgerId,
            title: tx.merchantName,
            type: tx.transactionType as LedgerTransaction['type'],
            amount: tx.amount,
            category: tx.categoryName,
            date: tx.transactionDate,
            payerName: '나',
            note: tx.note || '',
            isAssetTransfer: Boolean(tx.isAssetTransfer),
            reconciliationStatus: 'CONFIRMED',
            tagNames: [tx.categoryName],
          }));
          setTransactionsMap((prev) => ({
            ...prev,
            [activeLedgerId]: mappedTxs,
          }));
        }
      })
      .catch(() => {
        // API 오류 시 기존 상태 유지(폴백 마스킹 방지)
      });

    p05FinanceApi
      .listRecurringRules(activeLedgerId, { mode: dataSourceMode })
      .then((rules) => {
        if (!active || !Array.isArray(rules)) return;
        if (dataSourceMode === 'API_ONLY' || rules.length > 0) {
          setFixedIncomeRules(
            rules.map((r: unknown, idx) => {
              const row = r as Record<string, unknown>;
              return {
                id: String(row.ruleId ?? row.rule_id ?? `fix-${idx}`),
                name: String(row.ruleName ?? row.rule_name ?? '정기 규칙'),
                amount: Number(row.amount ?? 0),
                dayOfMonth: Number(row.dayOfMonth ?? row.day_of_month ?? 25),
                category: (String(row.categoryName ?? row.category_name ?? '기타') as FixedIncomeRule['category']),
                targetLedgerTitle: currentLedger?.title || '가계부',
                targetLedgerId: activeLedgerId,
                account: '주거래 통장',
                notifyEnabled: Boolean(row.activeYn ?? row.active_yn ?? true),
              };
            })
          );
        }
      })
      .catch(() => {
        // 반복규칙 조회 실패 시 기존 상태 유지
      });

    return () => {
      active = false;
    };
  }, [dataSourceMode, activeLedgerId, ledger]);

  // --------------------------------------------------------------------------
  // 1-1. 전체 장부 기준 최대 금액 및 두께 비율 계산 (전체 장부 기준 상대적 두께)
  // --------------------------------------------------------------------------
  const overallMaxBalance = useMemo(() => {
    if (ledgers.length === 0) return 1;
    return Math.max(...ledgers.map((l) => Math.abs(l.balance)), 1);
  }, [ledgers]);

  // --------------------------------------------------------------------------
  // --------------------------------------------------------------------------
  // 1-2. 상단 뱃지 선택에 따른 장부 유형 필터 상태 (전체/개인/장기/단기 다중 필터)
  // --------------------------------------------------------------------------
  const [selectedTypes, setSelectedTypes] = useState<Record<LedgerType, boolean>>({
    PERSONAL: true,
    GROUP: true,
    INSTANCE: true,
  });

  const isAllSelected = selectedTypes.PERSONAL && selectedTypes.GROUP && selectedTypes.INSTANCE;

  const handleToggleAll = () => {
    if (isAllSelected) {
      setSelectedTypes({
        PERSONAL: false,
        GROUP: false,
        INSTANCE: false,
      });
    } else {
      setSelectedTypes({
        PERSONAL: true,
        GROUP: true,
        INSTANCE: true,
      });
    }
  };

  const handleToggleType = (type: LedgerType) => {
    setSelectedTypes((prev) => ({
      ...prev,
      [type]: !prev[type],
    }));
  };

  const countByType = useMemo(
    () => ({
      ALL: ledgers.length,
      GROUP: ledgers.filter((l) => l.type === 'GROUP').length,
      PERSONAL: ledgers.filter((l) => l.type === 'PERSONAL').length,
      INSTANCE: ledgers.filter((l) => l.type === 'INSTANCE').length,
    }),
    [ledgers]
  );

  // 활성 뱃지에 해당하는 장부만 노출 (비활성은 숨김)
  const visibleLedgers = useMemo(() => {
    return ledgers.filter((l) => selectedTypes[l.type]);
  }, [ledgers, selectedTypes]);

  // --------------------------------------------------------------------------
  // 1-3. 책장 열기/닫기 토글 상태 (닫으면 현재 선택된 장부 1권만 표시)
  // 대시보드(SCR-DSH-01)에서 특정 장부 선택 진입 시 책장닫기 모드로 자동 연동 (요청 5-e)
  // --------------------------------------------------------------------------
  const [isBookshelfOpen, setIsBookshelfOpen] = useState<boolean>(() => {
    const closeMode = clientStorage.getItem('moabogo_bookshelf_close_mode');
    if (closeMode === 'true') {
      clientStorage.removeItem('moabogo_bookshelf_close_mode');
      return false;
    }
    return true;
  });

  const [bookshelfCompact, setBookshelfCompact] = useState<boolean>(() =>
    clientStorage.getJson<boolean>('moabogo_bookshelf_compact_v1', false)
  );

  const toggleBookshelfCompact = () => {
    setBookshelfCompact((prev) => {
      const next = !prev;
      clientStorage.setJson('moabogo_bookshelf_compact_v1', next);
      return next;
    });
  };

  useEffect(() => {
    const selectedId = clientStorage.getItem('moabogo_selected_ledger_id');
    if (selectedId) {
      clientStorage.removeItem('moabogo_selected_ledger_id');
      setActiveLedgerId(selectedId);
    }
  }, []);

  // 실제로 책장에 표시할 장부 목록 (책장이 닫히면 선택된 장부만 표시)
  const displayedLedgers = useMemo(() => {
    if (isBookshelfOpen) {
      return visibleLedgers;
    }
    const currentBook = visibleLedgers.find((b) => b.id === activeLedgerId) || currentLedger;
    return [currentBook];
  }, [isBookshelfOpen, visibleLedgers, activeLedgerId, currentLedger]);

  // --------------------------------------------------------------------------
  // 2. 책꽂이 스택 스크롤 및 왼쪽 독립 핸들 기반 드래그 앤 드롭 순서 변경 (2.2, 2.3)
  // --------------------------------------------------------------------------
  const bookStackRef = useRef<HTMLDivElement>(null);

  // 드래그 앤 드롭 상태 (마우스 & 터치 공통)
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // 모바일 터치 드래그 추적용 Ref
  const touchDragRef = useRef<{
    startIndex: number;
    currentIndex: number;
  } | null>(null);

  // 순서 재배치 코어 함수 (필터링 중에도 안전하게 전체 장부 내 순서 매핑)
  const handleReorderBooks = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= visibleLedgers.length || toIdx >= visibleLedgers.length) return;
    const sourceBook = visibleLedgers[fromIdx];
    const targetBook = visibleLedgers[toIdx];
    if (!sourceBook || !targetBook) return;

    setLedgers((prev) => {
      const updated = [...prev];
      const realFrom = updated.findIndex((b) => b.id === sourceBook.id);
      const realTo = updated.findIndex((b) => b.id === targetBook.id);
      if (realFrom === -1 || realTo === -1) return prev;
      const [moved] = updated.splice(realFrom, 1);
      updated.splice(realTo, 0, moved);
      return updated;
    });
    setNoticeMessage(`✓ 장부 순서가 변경되었습니다. ("${sourceBook.title}")`);
  };

  // 데스크톱 HTML5 Drag & Drop
  const handleDragStart = (idx: number, e: React.DragEvent) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
    setDraggedIndex(idx);
  };

  const handleDragOver = (idx: number, e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== idx) {
      setDragOverIndex(idx);
    }
  };

  const handleDrop = (idx: number, e: React.DragEvent) => {
    e.preventDefault();
    const sourceIdx = draggedIndex !== null ? draggedIndex : Number(e.dataTransfer.getData('text/plain'));
    if (!isNaN(sourceIdx) && sourceIdx !== idx) {
      handleReorderBooks(sourceIdx, idx);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // 모바일/태블릿 터치 드래그 지원
  const handleTouchStart = (idx: number, e: React.TouchEvent) => {
    touchDragRef.current = { startIndex: idx, currentIndex: idx };
    setDraggedIndex(idx);
    setDragOverIndex(idx);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchDragRef.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    const elem = document.elementFromPoint(touch.clientX, touch.clientY);
    const bookEl = elem?.closest('[data-book-index]');
    if (bookEl) {
      const targetIdx = Number(bookEl.getAttribute('data-book-index'));
      if (!isNaN(targetIdx) && targetIdx !== touchDragRef.current.currentIndex) {
        touchDragRef.current.currentIndex = targetIdx;
        setDragOverIndex(targetIdx);
      }
    }
  };

  const handleTouchEnd = () => {
    if (touchDragRef.current) {
      const { startIndex, currentIndex } = touchDragRef.current;
      if (startIndex !== currentIndex && startIndex >= 0 && currentIndex >= 0) {
        handleReorderBooks(startIndex, currentIndex);
      }
      touchDragRef.current = null;
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleScrollBooks = (dir: 'UP' | 'DOWN') => {
    if (!bookStackRef.current) return;
    const offset = dir === 'UP' ? -90 : 90;
    bookStackRef.current.scrollBy({ top: offset, behavior: 'smooth' });
  };

  // --------------------------------------------------------------------------
  // 3. 현재 로그인 사용자 역할 시뮬레이터 (선택된 가계부 종속)
  // --------------------------------------------------------------------------
  const [currentUserRole, setCurrentUserRole] = useState<LedgerRole>('OWNER');

  // --------------------------------------------------------------------------
  // 4. 구성원 데이터 (선택된 가계부 종속)
  // --------------------------------------------------------------------------
  const [membersMap, setMembersMap] = useState<Record<string, LedgerMember[]>>({
    'led-group-01': [
      { id: 'm1', name: '구본영(호스트/나)', role: 'OWNER', isGuest: false, joinedAt: '2026-01-10', avatar: '👨‍💼' },
      { id: 'm2', name: '김은지(배우자)', role: 'ADMIN', isGuest: false, joinedAt: '2026-01-10', avatar: '👩‍💼' },
      { id: 'm3', name: '구민우(자녀)', role: 'MEMBER', isGuest: false, joinedAt: '2026-01-15', avatar: '👦' },
      { id: 'm4', name: '시어머니(어르신)', role: 'VIEWER', isGuest: false, joinedAt: '2026-02-01', avatar: '👵' },
    ],
    'led-personal-01': [
      { id: 'm1', name: '구본영(단독소유)', role: 'OWNER', isGuest: false, joinedAt: '2025-11-01', avatar: '👨‍💼' },
    ],
    'led-instance-01': [
      { id: 'm1', name: '구본영(모임총무)', role: 'OWNER', isGuest: false, joinedAt: '2026-10-01', avatar: '👨‍💼' },
      { id: 'm5', name: '박준혁(회원)', role: 'MEMBER', isGuest: false, joinedAt: '2026-10-01', avatar: '🧑' },
      { id: 'g1', name: '게스트 정현우', role: 'GUEST', isGuest: true, guestId: 'gst_9841', joinedAt: '2026-10-02', avatar: '🐱' },
      { id: 'g2', name: '게스트 이수민', role: 'GUEST', isGuest: true, guestId: 'gst_9842', joinedAt: '2026-10-02', avatar: '🐶' },
      { id: 'g3', name: '게스트 최영진', role: 'GUEST', isGuest: true, guestId: 'gst_9843', joinedAt: '2026-10-03', avatar: '🦊' },
      { id: 'g4', name: '게스트 강민석', role: 'VIEWER', isGuest: true, guestId: 'gst_9844', joinedAt: '2026-10-03', avatar: '🐼' },
    ],
    'led-fabric-01': [
      { id: 'm1', name: '구본영(크루장/나)', role: 'OWNER', isGuest: false, joinedAt: '2026-09-15', avatar: '🏃‍♂️' },
      { id: 'm6', name: '이진호(페이서)', role: 'ADMIN', isGuest: false, joinedAt: '2026-09-15', avatar: '🏃‍♀️' },
      { id: 'm7', name: '김나래(회원)', role: 'MEMBER', isGuest: false, joinedAt: '2026-09-20', avatar: '🧘' },
      { id: 'g5', name: '게스트 최도현', role: 'GUEST', isGuest: true, guestId: 'gst_3811', joinedAt: '2026-10-01', avatar: '🚴' },
      { id: 'g6', name: '게스트 신예원', role: 'VIEWER', isGuest: true, guestId: 'gst_3812', joinedAt: '2026-10-02', avatar: '🏊' },
    ],
    'led-slate-01': [
      { id: 'm1', name: '구본영(단독소유)', role: 'OWNER', isGuest: false, joinedAt: '2025-08-01', avatar: '👨‍💼' },
    ],
    'led-pocket-01': [
      { id: 'm1', name: '구본영(보호자/나)', role: 'OWNER', isGuest: false, joinedAt: '2026-03-01', avatar: '👨‍💼' },
      { id: 'm3', name: '구민우(자녀)', role: 'MEMBER', isGuest: false, joinedAt: '2026-03-01', avatar: '👦' },
    ],
  });

  const currentMembers = useMemo(
    () => membersMap[activeLedgerId] || [],
    [membersMap, activeLedgerId]
  );

  // --------------------------------------------------------------------------
  // 5. 거래 내역 데이터 (금전 3대 원칙)
  // --------------------------------------------------------------------------
  const [transactionsMap, setTransactionsMap] = useState<Record<string, LedgerTransaction[]>>({
    'led-group-01': [
      {
        id: 'tx-g-01',
        ledgerId: 'led-group-01',
        title: '이마트 양재점 (주말 가족 장보기)',
        type: 'EXPENSE',
        amount: 148500,
        category: '식료품/마트',
        date: '2026-10-10',
        payerName: '김은지(배우자)',
        isAssetTransfer: false,
        tagNames: ['가족식비', '정기지출'],
        note: '공동 식자재 구매',
      },
      {
        id: 'tx-g-02',
        ledgerId: 'led-group-01',
        title: '구민우 자녀 계좌 용돈 이체 (자산이동)',
        type: 'TRANSFER',
        amount: 50000,
        category: '가족 내부 이동',
        date: '2026-10-08',
        payerName: '구본영(호스트)',
        isAssetTransfer: true,
        relatedTransferId: 'tx-pk-04',
        tagNames: ['자산이동', '용돈지급', '1:1페어링'],
        note: '민우 용돈기입장(Tx-PK-04)과 1:1 자기참조 맞물림 (생활비 왜곡 방지)',
      },
      {
        id: 'tx-g-03',
        ledgerId: 'led-group-01',
        title: 'KB아파트관리비 및 예스코 도시가스 (정기공과금)',
        type: 'EXPENSE',
        amount: 389760,
        category: '주거/통신',
        date: '2026-09-22',
        payerName: 'KB국민카드',
        isAssetTransfer: false,
        tagNames: ['고정지출', '공과금', '명세서확정'],
        reconciliationStatus: 'CONFIRMED',
        statementCardName: 'KB국민카드',
        proofs: [
          {
            id: 'prf-g3-1',
            type: 'MANUAL',
            title: '구본영 고정비 메모 등록',
            amount: 389760,
            date: '2026-09-20 09:00',
            source: '모아보고 정기알림',
          },
          {
            id: 'prf-g3-2',
            type: 'STATEMENT_LINE',
            title: 'KB국민카드 10월 명세서 (자동납부 확정)',
            amount: 389760,
            date: '2026-09-22',
            source: 'KB국민카드 10월 이용대금명세서',
            details: ['KB아파트관리비-26년08월분 355,140원', '예스코-자동납부 34,620원', '리볼빙 약정비율 100% 당월 전액청구 확정'],
          },
        ],
      },
      {
        id: 'tx-g-06',
        ledgerId: 'led-group-01',
        title: '탑(Top)명문보습학원 (자녀 교육비 2건)',
        type: 'EXPENSE',
        amount: 1060000,
        category: '교육/학원',
        date: '2026-10-05',
        payerName: '우리카드(다둥이)',
        isAssetTransfer: false,
        tagNames: ['고정지출', '교육비', '명세서확정'],
        reconciliationStatus: 'CONFIRMED',
        statementCardName: '우리카드',
        statementDiscount: 20000,
        proofs: [
          {
            id: 'prf-g6-1',
            type: 'RECEIPT_OCR',
            title: '학원 결제 영수증 촬영',
            amount: 1080000,
            date: '2026-10-05 16:30',
            source: 'EasyOCR 스캐너',
            details: ['탑명문보습학원 중등수학 580,000원', '탑명문보습학원 중등영어 500,000원'],
          },
          {
            id: 'prf-g6-2',
            type: 'SMS_NOTIFICATION',
            title: '우리카드 승인 알림톡',
            amount: 1060000,
            date: '2026-10-05 16:31',
            source: '카카오 알림톡',
          },
          {
            id: 'prf-g6-3',
            type: 'STATEMENT_LINE',
            title: '우리카드 10월 명세서 최종 확정',
            amount: 1060000,
            date: '2026-10-12',
            source: '우리카드 10월 이용대금명세서',
            details: ['다둥이카드 학원 청구할인 -20,000원 적용', '순 결제금액 1,060,000원 확정', 'TOP 포인트 2,500P 적립'],
          },
        ],
      },
      {
        id: 'tx-g-04',
        ledgerId: 'led-group-01',
        title: '가족 외식: 강남 삼겹살 (본영 대납 건)',
        type: 'EXPENSE',
        amount: 120000,
        category: '외식/식음료',
        date: '2026-10-04',
        payerName: '구본영(호스트)',
        isAssetTransfer: false,
        tagNames: ['대납', '정산요청'],
        note: '개인 카드로 가족 식대 선결제 (모임 가계부에 대납 등록)',
        reconciliationStatus: 'PENDING',
        proofs: [
          {
            id: 'prf-g4-1',
            type: 'RECEIPT_OCR',
            title: '식당 테이블 종이 영수증',
            amount: 120000,
            date: '2026-10-04 20:15',
            source: '종이 영수증 사진 (대기중)',
            details: ['삼겹살 4인분 68,000원', '목살 2인분 34,000원', '된장찌개/공기밥 18,000원'],
          },
        ],
      },
      {
        id: 'tx-g-05',
        ledgerId: 'led-group-01',
        title: '10월 공동 생활비 이체 입금',
        type: 'INCOME',
        amount: 2500000,
        category: '생활비입금',
        date: '2026-10-01',
        payerName: '김은지 / 구본영',
        isAssetTransfer: false,
        tagNames: ['정기입금'],
      },
    ],
    'led-personal-01': [
      {
        id: 'tx-p-01',
        ledgerId: 'led-personal-01',
        title: '스타벅스 강남 R점 (개인 커피 & 베이커리)',
        type: 'EXPENSE',
        amount: 7200,
        category: '식음료/카페',
        date: '2026-10-11',
        payerName: '구본영',
        isAssetTransfer: false,
        tagNames: ['개인지출', '명세서확정'],
        reconciliationStatus: 'CONFIRMED',
        statementCardName: '우리카드 (다둥이)',
        statementDiscount: 1000,
        expenseRecordId: 'atx-exp-20261011-0091',
        crossServiceLinks: {
          dutyId: 'd-02',
          dutyTitle: '회의실 다과 준비 (당번 대납)',
          goalId: 'g-01',
          goalTitle: '비상금 500만원 모으기 (절약 지출)',
          guestId: 'gst_9128',
          guestEventName: '2026 동창회 모임 (1/N 분할 대납)',
          transferPairId: 'tx-g-02',
        },
        proofs: [
          {
            id: 'prf-p1-1',
            type: 'MANUAL',
            title: '구본영 모아보고 앱 수기 등록',
            amount: 8200,
            date: '2026-10-11 14:30',
            source: '모아보고 빠른등록',
            details: ['작성자: 구본영(나)', '사유: 오후 팀 미팅 전 개인 음료 구매', '메모: 개인컵 텀블러 지참'],
          },
          {
            id: 'prf-p1-2',
            type: 'RECEIPT_OCR',
            title: '전자 영수증 OCR 촬영 (품목 파싱)',
            amount: 8200,
            date: '2026-10-11 14:32',
            source: '스타벅스 e-영수증',
            businessNumber: '201-81-29182',
            ceoName: '이진우',
            supplyAmount: 7455,
            taxAmount: 745,
            cashReceiptNo: '010-****-9182',
            itemsList: [
              { name: '아메리카노 T', qty: 1, unitPrice: 4500, totalPrice: 4500 },
              { name: '바닐라 라떼 G', qty: 1, unitPrice: 5500, totalPrice: 5500 },
              { name: '개인컵 친환경 할인', qty: 1, unitPrice: -1800, totalPrice: -1800 },
            ],
            details: ['스타벅스 강남R점', '아메리카노 T 4,500원', '바닐라 라떼 G 5,500원', '개인컵 할인 -1,800원'],
          },
          {
            id: 'prf-p1-3',
            type: 'SMS_NOTIFICATION',
            title: '우리카드 결제 승인 문자 (SMS)',
            amount: 8200,
            date: '2026-10-11 14:32',
            source: '카드사 승인 전문',
            approvalNo: '83921028',
            cardName: '우리카드(9182)',
            details: ['우리카드 승인 8,200원', '일시불', '스타벅스강남R점'],
          },
          {
            id: 'prf-p1-4',
            type: 'STATEMENT_LINE',
            title: '10월 이용대금명세서 최종 확정 (Golden Record)',
            amount: 7200,
            date: '2026-10-12',
            source: '우리카드 10월 명세서',
            cardName: '우리카드 (다둥이행복)',
            approvalNo: '83921028',
            installmentMonths: '일시불',
            statementDiscount: 1000,
            paymentDueDate: '2026-10-23',
            paymentAccount: '우리은행 (1002-***-918231)',
            details: ['카페 청구할인 -1,000원 자동 보정', '실제 통장 출금액 7,200원 확정', '우리카드 TOP 36P 적립'],
          },
        ],
      },
      {
        id: 'tx-p-04',
        ledgerId: 'led-personal-01',
        title: '밝은미소이치과의원 치과 치료비 (3/3회차 완납)',
        type: 'EXPENSE',
        amount: 400000,
        category: '의료/건강',
        date: '2026-07-15',
        payerName: '네이버 현대카드',
        isAssetTransfer: false,
        tagNames: ['할부지출', '3/3회차완납', '11월소멸'],
        reconciliationStatus: 'CONFIRMED',
        statementCardName: '현대카드',
        proofs: [
          {
            id: 'prf-p4-1',
            type: 'MANUAL',
            title: '치과 무이자 3개월 할부 약정',
            amount: 1200000,
            date: '2026-07-15',
            source: '병원 수납처',
          },
          {
            id: 'prf-p4-2',
            type: 'STATEMENT_LINE',
            title: '현대카드 10월 명세서 (최종 3/3회차)',
            amount: 400000,
            date: '2026-10-09',
            source: '현대카드 10월 이용대금명세서',
            details: ['원금 1,200,000원 중 당월 400,000원 청구', '할부 수수료 0원 (무이자)', '🎉 이번 10월로 전액 완납되어 11월 청구 소멸!'],
          },
        ],
      },
      {
        id: 'tx-p-02',
        ledgerId: 'led-personal-01',
        title: 'CMA 비상금 계좌로 이체 (자산이동)',
        type: 'TRANSFER',
        amount: 200000,
        category: '자산 내부 이동',
        date: '2026-10-06',
        payerName: '구본영',
        isAssetTransfer: true,
        relatedTransferId: 'rel-cma-002',
        tagNames: ['자산이동', '저축'],
      },
      {
        id: 'tx-p-03',
        ledgerId: 'led-personal-01',
        title: '프로그래밍 서적 구매 (교보문고)',
        type: 'EXPENSE',
        amount: 38000,
        category: '교육/도서',
        date: '2026-10-03',
        payerName: '구본영',
        isAssetTransfer: false,
        tagNames: ['자기계발'],
      },
    ],
    'led-pocket-01': [
      {
        id: 'tx-pk-01',
        ledgerId: 'led-pocket-01',
        title: 'GS25 편의점 (포켓몬 빵 & 초코우유)',
        type: 'EXPENSE',
        amount: 4500,
        category: '간식/음료',
        date: '2026-10-12',
        payerName: '구민우',
        isAssetTransfer: false,
        tagNames: ['간식', '개인지출'],
      },
      {
        id: 'tx-pk-02',
        ledgerId: 'led-pocket-01',
        title: '알라딘 중고서점 (학습만화 구매)',
        type: 'EXPENSE',
        amount: 14500,
        category: '도서/문구',
        date: '2026-10-10',
        payerName: '구민우',
        isAssetTransfer: false,
        tagNames: ['도서'],
      },
      {
        id: 'tx-pk-03',
        ledgerId: 'led-pocket-01',
        title: '친구 생일 선물 (학용품 세트)',
        type: 'EXPENSE',
        amount: 18000,
        category: '선물/용돈',
        date: '2026-10-09',
        payerName: '구민우',
        isAssetTransfer: false,
        tagNames: ['선물'],
      },
      {
        id: 'tx-pk-04',
        ledgerId: 'led-pocket-01',
        title: '부모 가계부에서 10월 용돈 수령 (자산이동)',
        type: 'TRANSFER',
        amount: 50000,
        category: '용돈이체/자산이동',
        date: '2026-10-08',
        payerName: '구본영(부모)',
        isAssetTransfer: true,
        relatedTransferId: 'tx-g-02',
        tagNames: ['자산이동', '용돈지급', '1:1페어링'],
        note: '가족 가계부 출금(Tx-G-02)과 1:1 맞물림 연결',
      },
    ],
    'led-instance-01': [
      {
        id: 'tx-i-01',
        ledgerId: 'led-instance-01',
        title: '강릉 오션뷰 펜션 2박 예약금',
        type: 'EXPENSE',
        amount: 540000,
        category: '숙박/여행',
        date: '2026-10-02',
        payerName: '구본영(모임총무)',
        isAssetTransfer: false,
        tagNames: ['모임지출', '1/N정산대상'],
      },
      {
        id: 'tx-i-02',
        ledgerId: 'led-instance-01',
        title: '바베큐 숯불 및 장보기 (게스트 정현우 대납)',
        type: 'EXPENSE',
        amount: 350000,
        category: '식료품/장보기',
        date: '2026-10-03',
        payerName: '게스트 정현우',
        isAssetTransfer: false,
        tagNames: ['게스트대납', '정산요청'],
        note: '정식 회원가입 이전 임시 guest_id 귀속',
      },
    ],
  });

  const currentTransactions = useMemo(
    () => transactionsMap[activeLedgerId] || [],
    [transactionsMap, activeLedgerId]
  );

  // --------------------------------------------------------------------------
  // 6. 검색 및 필터 상태
  // --------------------------------------------------------------------------
  const [searchWord, setSearchWord] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState<'ALL' | 'EXPENSE' | 'INCOME' | 'TRANSFER'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [excludeAssetTransfer, setExcludeAssetTransfer] = useState(false);
  // [요구사항 3] 가로너비 초과로 뭉개짐 방지: 카드형 그리드 보기 / 리스트 보기 뷰 모드
  const [txViewMode, setTxViewMode] = useState<'CARD' | 'LIST'>('CARD');
  // 특화 관리 서브시트 상태 (카드명세서 / 고정수입)
  const [activeSpecialSheet, setActiveSpecialSheet] = useState<'NONE' | 'STATEMENT' | 'FIXED_INCOME'>('NONE');

  const filteredTransactions = useMemo(() => {
    return currentTransactions.filter((tx) => {
      // 1. 거래 유형 필터 (지출 / 수입 / 자산이동)
      if (txTypeFilter === 'EXPENSE' && (tx.type !== 'EXPENSE' || tx.isAssetTransfer)) return false;
      if (txTypeFilter === 'INCOME' && (tx.type !== 'INCOME' || tx.isAssetTransfer)) return false;
      if (txTypeFilter === 'TRANSFER' && !tx.isAssetTransfer) return false;

      // 2. 자산이동 분리 표시 옵션 (체크 시 전체 보기에서 자산이동 제외)
      if (excludeAssetTransfer && tx.isAssetTransfer && txTypeFilter === 'ALL') {
        return false;
      }

      // 3. 검색어 필터 (제목, 결제자, 메모, 태그)
      if (searchWord.trim()) {
        const query = searchWord.toLowerCase();
        const matchTitle = tx.title.toLowerCase().includes(query);
        const matchPayer = tx.payerName.toLowerCase().includes(query);
        const matchNote = tx.note?.toLowerCase().includes(query);
        const matchTag = tx.tagNames.some((t) => t.toLowerCase().includes(query));
        if (!matchTitle && !matchPayer && !matchNote && !matchTag) return false;
      }

      // 4. 카테고리 필터
      if (categoryFilter !== 'ALL' && tx.category !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [currentTransactions, txTypeFilter, excludeAssetTransfer, searchWord, categoryFilter]);

  // [요구사항 4] 장부에 등록된 장부의 거래내역에 실제로 존재하는 카테고리만 동적 추출
  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    currentTransactions.forEach((tx) => {
      if (tx.category && tx.category.trim()) {
        set.add(tx.category.trim());
      }
    });
    return Array.from(set);
  }, [currentTransactions]);

  // 카테고리 필터가 현재 장부에 없는 카테고리일 경우 ALL로 자동 초기화
  useEffect(() => {
    if (categoryFilter !== 'ALL' && !availableCategories.includes(categoryFilter)) {
      setCategoryFilter('ALL');
    }
  }, [activeLedgerId, availableCategories, categoryFilter]);

  // 통계 집계
  const stats = useMemo(() => {
    let income = 0;
    let pureExpense = 0;
    let assetTransfer = 0;
    let reimbursement = 0;

    currentTransactions.forEach((tx) => {
      if (tx.type === 'INCOME') {
        income += tx.amount;
      } else if (tx.type === 'TRANSFER' || tx.isAssetTransfer) {
        assetTransfer += tx.amount;
      } else if (tx.type === 'EXPENSE') {
        pureExpense += tx.amount;
      }

      if (tx.tagNames.includes('대납') || tx.tagNames.includes('정산요청') || tx.tagNames.includes('게스트대납')) {
        reimbursement += tx.amount;
      }
    });

    return { income, pureExpense, assetTransfer, reimbursement };
  }, [currentTransactions]);

  // 2대 대메뉴 대축: 1. 장부작성(수입·지출) / 2. 분석(현황·보고서)
  const [mainAxisTab, setMainAxisTab] = useState<MainAxisTab>('WRITE');
  const [writeSubTab, setWriteSubTab] = useState<WriteSubTab>('EXPENSE');
  const [expenseSubTab, setExpenseSubTab] = useState<ExpenseSubTab>('GENERAL');
  const [incomeSubTab, setIncomeSubTab] = useState<IncomeSubTab>('LIST');
  const [analysisSubTab, setAnalysisSubTab] = useState<AnalysisSubTab>('STATUS');

  // 호환용 레거시 덱 탭 (기존 핸들러 및 모달 동기화)
  const activeDeckTab = mainAxisTab === 'ANALYSIS' ? 'ANALYTICS' : writeSubTab;
  const setActiveDeckTab = (tab: DeckTab) => {
    if (tab === 'ANALYTICS') {
      setMainAxisTab('ANALYSIS');
    } else {
      setMainAxisTab('WRITE');
      setWriteSubTab(tab);
    }
  };

  // 3.2.2 분석 보고서 이력 및 재수집 상태
  const [isRecollecting, setIsRecollecting] = useState(false);
  const [selectedReportDetail, setSelectedReportDetail] = useState<AnalysisReportSnapshot | null>(null);
  const [reportViewMode, setReportViewMode] = useState<'CARD' | 'LIST'>('CARD');
  const [analysisReports, setAnalysisReports] = useState<AnalysisReportSnapshot[]>([
    {
      id: 'rep-202610-02',
      version: 'v2.1 (정기결산)',
      title: '2026년 10월 2차 정기 결산 보고서',
      period: '2026.10.01 ~ 2026.10.13',
      createdAt: '2026-10-13 18:30',
      totalIncome: 2577000,
      totalExpense: 1444690,
      netSavings: 1132310,
      cardBilledTotal: 6029542,
      txCount: 16,
      summaryNotes: [
        '월 중순 지출 안정화: 순수 생활비 144.4만 원 집계 완료 (자산이동 45만 원 분리)',
        '신한/현대/우리 6대 카드사 실제 청구 602.9만 원 SSOT 대사 정합성 100% 확보',
        '11월 건강보험/치과 할부 완납 도래 세이빙 경보(-60.4만 원 절감 예정)',
      ],
      status: 'VERIFIED',
    },
    {
      id: 'rep-202610-01',
      version: 'v1.0 (중간분석)',
      title: '2026년 10월 1차 중간 분석 보고서',
      period: '2026.10.01 ~ 2026.10.07',
      createdAt: '2026-10-07 21:00',
      totalIncome: 2500000,
      totalExpense: 1251000,
      netSavings: 1249000,
      cardBilledTotal: 5890000,
      txCount: 9,
      summaryNotes: [
        '급여 입금 후 강릉 여행 숙소 및 바베큐 초기 지출 집중',
        'TRANSFER 비상금 20만 원 분리로 생활비 왜곡 방지 준수',
      ],
      status: 'VERIFIED',
    },
    {
      id: 'rep-202609-final',
      version: 'v1.0 (월말마감)',
      title: '2026년 9월 최종 결산 보고서',
      period: '2026.09.01 ~ 2026.09.30',
      createdAt: '2026-09-30 23:59',
      totalIncome: 3950000,
      totalExpense: 2840000,
      netSavings: 1110000,
      cardBilledTotal: 5120000,
      txCount: 42,
      summaryNotes: [
        '9월 목표 예산 300만 원 대비 16만 원 세이빙 달성',
        '모임 가계부 1/N 정산 100% 회수 완료 및 무결성 보증',
      ],
      status: 'VERIFIED',
    },
  ]);

  // 분석 데이터 재수집 & 새 보고서 스냅샷 생성
  const handleRecollectAndCreateReport = () => {
    setIsRecollecting(true);
    setTimeout(() => {
      setIsRecollecting(false);
      const newSnapshot: AnalysisReportSnapshot = {
        id: `rep-snapshot-${Date.now()}`,
        version: `v${(analysisReports.length + 1) * 0.5 + 1.0} (최신재수집)`,
        title: `2026년 10월 재수집 결산 분석 보고서 (스냅샷)`,
        period: '2026.10.01 ~ 2026.10.13 (실시간)',
        createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        totalIncome: stats.income,
        totalExpense: stats.pureExpense,
        netSavings: stats.income - stats.pureExpense,
        cardBilledTotal: 6029542,
        txCount: currentTransactions.length,
        summaryNotes: [
          `재수집 시점 총 잔액: ₩${currentLedger.balance.toLocaleString()}원`,
          `당월 순수 지출: ₩${stats.pureExpense.toLocaleString()}원 / 수입: ₩${stats.income.toLocaleString()}원`,
          '6대 카드사 실제 청구 골든 소스 SSOT 대사 정합성 100% 검증',
          '모아보고 3대 원칙(단일 귀속, TRANSFER 1:1 페어링, 태깅 분리) 전산 감사 통과',
        ],
        status: 'VERIFIED',
      };
      setAnalysisReports((prev) => [newSnapshot, ...prev]);
      setNoticeMessage('✓ 최신 수입/지출 원장 및 6대 카드사 명세 데이터를 전수 재수집하여 새 분석 보고서 스냅샷이 생성되었습니다.');
      setIsDirtyAggregation(false);
    }, 700);
  };

  const [receiptOcrModalOpen, setReceiptOcrModalOpen] = useState(false);
  const [receiptOcrSimulating, setReceiptOcrSimulating] = useState(false);
  const [reaggregateSuccessMsg, setReaggregateSuccessMsg] = useState<string | null>(null);

  // [시나리오 2.1.3] 단일 지출 3대 뷰 모드 수직 3단 상세조회 상태
  const [selectedTxForProofs, setSelectedTxForProofs] = useState<LedgerTransaction | null>(null);
  const [detailProofFilter, setDetailProofFilter] = useState<'ALL' | 'STATEMENT' | 'RECEIPT'>('ALL');
  const [selectedProofItemId, setSelectedProofItemId] = useState<string | null>(null);
  const [selectedProofImageModal, setSelectedProofImageModal] = useState<{
    isOpen: boolean;
    title: string;
    imageUrl: string;
    merchant?: string;
    amount?: number;
  } | null>(null);
  const [downloadingOriginal, setDownloadingOriginal] = useState(false);
  const [expandedCardCode, setExpandedCardCode] = useState<string | null>('WOORI');

  // [설계정책 반영] 원본 이미지 온디맨드 해제 및 브라우저 다운로드 핸들러
  const handleDownloadOriginalProof = (title: string, merchant?: string) => {
    setDownloadingOriginal(true);
    setNoticeMessage(`"${title}" 원본 이미지를 압축 아카이브에서 안전하게 해제하여 다운로드합니다...`);
    setTimeout(() => {
      setDownloadingOriginal(false);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 1000;
        canvas.height = 1400;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(0, 0, 1000, 1400);
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 4;
          ctx.strokeRect(20, 20, 960, 1360);

          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 32px sans-serif';
          ctx.fillText('모아보고 전자증빙 공증 원본', 50, 100);
          ctx.font = '18px sans-serif';
          ctx.fillStyle = '#475569';
          ctx.fillText(`증빙 항목: ${title}`, 50, 150);
          ctx.fillText(`가맹점: ${merchant || '스타벅스 강남점'}`, 50, 185);
          ctx.fillText(`추출 일시: ${new Date().toLocaleString()}`, 50, 220);
          ctx.fillText('보안 규약: SSOT 타임스탬프 단일 진실원천 검증 완료', 50, 255);

          // 영수증 데코레이션 선
          ctx.beginPath();
          ctx.setLineDash([8, 6]);
          ctx.moveTo(50, 290);
          ctx.lineTo(950, 290);
          ctx.strokeStyle = '#94a3b8';
          ctx.stroke();

          ctx.font = '22px monospace';
          ctx.fillStyle = '#0284c7';
          ctx.fillText('[ORIGINAL RECEIPT PROOF ARCHIVE]', 50, 340);
        }
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `moabogo_proof_${title.replace(/[\s\/]/g, '_')}.png`;
        a.click();
      } catch (err) {
        console.error('Download error:', err);
      }
      setNoticeMessage(`✓ "${title}" 고해상도 원본 이미지가 성공적으로 다운로드되었습니다.`);
    }, 600);
  };

  // [시나리오 2.1.1 & 2.1.2] 카드명세서 등록/OCR검토/인라인보정/조건조회 상태
  const [statementIntakeReviews, setStatementIntakeReviews] = useState<CardStatementIntakeReview[]>([
    {
      id: 'rev-sh-01',
      cardName: '신한카드 (Mr.Life)',
      statementMonth: '2026-10',
      totalBilled: 1420000,
      txCount: 28,
      installmentCount: 3,
      lumpSumCount: 25,
      needsReview: true,
      rawFileName: '신한카드_202610_명세서.pdf',
      lines: [
        { id: 'sl-1', date: '2026-10-04', merchant: '이마트 역삼점', amount: 84200, installment: '일시불', approvalNo: '9182310', discount: 0, isFixedExpense: false },
        { id: 'sl-2', date: '2026-10-05', merchant: 'SKT 통신요금', amount: 65000, installment: '일시불', approvalNo: '9182311', discount: 5000, isFixedExpense: true, fixedExpenseType: '통신비' },
        { id: 'sl-3', date: '2026-10-08', merchant: 'LG전자 가전 렌탈', amount: 39900, installment: '일시불', approvalNo: '9182312', discount: 0, isFixedExpense: true, fixedExpenseType: '렌탈비' },
        { id: 'sl-4', date: '2026-10-10', merchant: '쿠팡 로켓와우', amount: 4990, installment: '일시불', approvalNo: '9182313', discount: 0, isFixedExpense: true, fixedExpenseType: '구독' },
      ],
    },
    {
      id: 'rev-hd-01',
      cardName: '현대카드 M Edition',
      statementMonth: '2026-10',
      totalBilled: 1680000,
      txCount: 34,
      installmentCount: 4,
      lumpSumCount: 30,
      needsReview: false,
      rawFileName: '현대카드_이용대금명세서_202610.html',
      lines: [
        { id: 'sl-h1', date: '2026-07-15', merchant: '밝은미소이치과의원', amount: 400000, installment: '3/3회차(완납)', approvalNo: '381920', discount: 0 },
        { id: 'sl-h2', date: '2026-10-02', merchant: '주유소 GS칼텍스', amount: 75000, installment: '일시불', approvalNo: '381921', discount: 2000 },
      ],
    },
  ]);
  const [statementEditModalOpen, setStatementEditModalOpen] = useState(false);
  const [activeEditingStatement, setActiveEditingStatement] = useState<CardStatementIntakeReview | null>(null);
  const [statementFilterCard, setStatementFilterCard] = useState('ALL');
  const [statementFilterInstallment, setStatementFilterInstallment] = useState('ALL');
  const [statementFilterFixed, setStatementFilterFixed] = useState('ALL');
  const [statementSearchKeyword, setStatementSearchKeyword] = useState('');
  const [isSimulatingOcrUpload, setIsSimulatingOcrUpload] = useState(false);
  const [bankTypeFilter, setBankTypeFilter] = useState<'ALL' | 'INCOME' | 'EXPENSE' | 'TRANSFER'>('ALL');
  const [bankSearchKeyword, setBankSearchKeyword] = useState('');

  const filteredStatementLines = useMemo(() => {
    const allLines = statementIntakeReviews.flatMap((rev) =>
      rev.lines.map((l) => ({ ...l, cardName: rev.cardName }))
    );
    return allLines.filter((line) => {
      if (statementFilterCard !== 'ALL' && !line.cardName.includes(statementFilterCard)) return false;
      if (statementFilterInstallment === 'LUMP' && line.installment !== '일시불') return false;
      if (statementFilterInstallment === 'INSTALLMENT' && line.installment === '일시불') return false;
      if (statementFilterFixed === 'FIXED' && !line.isFixedExpense) return false;
      if (statementFilterFixed === 'VARIABLE' && line.isFixedExpense) return false;
      if (statementSearchKeyword) {
        const q = statementSearchKeyword.toLowerCase();
        if (!line.merchant.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [statementIntakeReviews, statementFilterCard, statementFilterInstallment, statementFilterFixed, statementSearchKeyword]);

  // [시나리오 2.3] 수입 관리 (고정수입 & 통장 거래내역 일괄수집)
  const [fixedIncomeRules, setFixedIncomeRules] = useState<FixedIncomeRule[]>([
    {
      id: 'fix-1',
      name: '삼성전자 급여',
      amount: 3800000,
      dayOfMonth: 25,
      category: '급여',
      targetLedgerTitle: '내 개인 가계부 (기본)',
      targetLedgerId: 'led-personal-01',
      notifyEnabled: true,
      account: '우리은행 (1002-***-918231)',
    },
    {
      id: 'fix-2',
      name: '분기 배당금 수입',
      amount: 185000,
      dayOfMonth: 20,
      category: '배당금',
      targetLedgerTitle: '내 개인 가계부 (기본)',
      targetLedgerId: 'led-personal-01',
      notifyEnabled: true,
      account: '신한투자증권 CMA (281-**-1029)',
    },
    {
      id: 'fix-3',
      name: 'CMA 비상금 금융이자',
      amount: 42000,
      dayOfMonth: 10,
      category: '이자',
      targetLedgerTitle: '우리집 가계부 (가족 공유)',
      targetLedgerId: 'led-group-01',
      notifyEnabled: false,
      account: '미래에셋 CMA (301-**-9281)',
    },
  ]);
  const [fixedIncomeModalOpen, setFixedIncomeModalOpen] = useState(false);
  const [bankImportModalOpen, setBankImportModalOpen] = useState(false);
  const [manualIncomeModalOpen, setManualIncomeModalOpen] = useState(false);

  // 등록 계좌 풀 및 미등록 계좌 감지 상태
  const [registeredBankAccounts, setRegisteredBankAccounts] = useState<string[]>([
    '토스뱅크 1000-82-918231 (생활비 통장)',
    '우리은행 1002-***-918231 (주거래 계좌)',
  ]);
  const [unregisteredAccounts, setUnregisteredAccounts] = useState<
    Array<{ bankName: string; accountNo: string; count: number }>
  >([]);

  // 통장 거래내역 파싱 샘플 (미등록 계좌 감지 지원)
  const [bankParsedItems, setBankParsedItems] = useState<BankStatementImportItem[]>([
    { id: 'bp-1', date: '2026-10-01', bankName: '토스뱅크', accountNoMasked: '1000-82-918231', description: '토스머니 환급 입금', depositAmount: 150000, withdrawAmount: 0, inferredType: 'INCOME', targetCategory: '기타수입', selected: true },
    { id: 'bp-2', date: '2026-10-04', bankName: '토스뱅크', accountNoMasked: '1000-82-918231', description: '체크카드 출금 (마켓컬리)', depositAmount: 0, withdrawAmount: 42800, inferredType: 'EXPENSE', targetCategory: '식음료/장보기', selected: true },
    { id: 'bp-3', date: '2026-10-06', bankName: '토스뱅크', accountNoMasked: '1000-82-918231', description: 'CMA 계좌로 송금', depositAmount: 0, withdrawAmount: 200000, inferredType: 'TRANSFER', targetCategory: '자산이동', selected: true },
    { id: 'bp-4', date: '2026-10-10', bankName: '토스뱅크', accountNoMasked: '1000-82-918231', description: '중고거래 당근 정산 입금', depositAmount: 35000, withdrawAmount: 0, inferredType: 'INCOME', targetCategory: '부수입', selected: true },
  ]);
  const [bankSelectedPeriod, setBankSelectedPeriod] = useState<'MONTH' | 'CUSTOM'>('MONTH');
  const [bankCustomRange, setBankCustomRange] = useState('2026.10.01 ~ 2026.10.31');
  const [detectedAutoAccount, setDetectedAutoAccount] = useState<string | null>('토스뱅크 1000-82-918231 (생활비 통장)');

  const filteredBankItems = useMemo(() => {
    return bankParsedItems.filter((item) => {
      if (bankTypeFilter !== 'ALL' && item.inferredType !== bankTypeFilter) return false;
      if (bankSearchKeyword) {
        const q = bankSearchKeyword.toLowerCase();
        if (!item.description.toLowerCase().includes(q) && !item.bankName.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [bankParsedItems, bankTypeFilter, bankSearchKeyword]);

  // 신규 고정수입 등록 폼
  const [newFixedName, setNewFixedName] = useState('');
  const [newFixedAmount, setNewFixedAmount] = useState('');
  const [newFixedDay, setNewFixedDay] = useState('25');
  const [newFixedCategory, setNewFixedCategory] = useState<'급여' | '배당금' | '이자' | '임대료' | '기타'>('급여');
  const [newFixedTargetLedger, setNewFixedTargetLedger] = useState('내 개인 가계부 (기본)');
  const [newFixedAccount, setNewFixedAccount] = useState('우리은행 (1002-***-918231)');
  const [newFixedNotify, setNewFixedNotify] = useState(true);

  // 수기 수입 폼
  const [manualIncomeAmount, setManualIncomeAmount] = useState('');
  const [manualIncomeTitle, setManualIncomeTitle] = useState('');
  const [manualIncomeCategory, setManualIncomeCategory] = useState('급여');
  const [manualIncomeDate, setManualIncomeDate] = useState(new Date().toISOString().slice(0, 10));
  const [manualIncomeAccount, setManualIncomeAccount] = useState('우리은행 주거래계좌');

  // [시나리오 2.4] 장부분석 (다차원 기간분석 / 재집계 플래그 / 일간 집계)
  const [analyticsPeriod, setAnalyticsPeriod] = useState<'MONTH' | 'QUARTER' | 'YEAR'>('MONTH');
  const [isDirtyAggregation, setIsDirtyAggregation] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [selectedDailyItem, setSelectedDailyItem] = useState<DailyAggregationItem | null>(null);

  // 일간 집계 (10월 일별 타임라인 그리드)
  const dailyAggregations: DailyAggregationItem[] = useMemo(() => [
    { date: '2026-10-01', dayNum: 1, dayOfWeek: '목', totalIncome: 2500000, totalExpense: 48000, txCount: 3, notableItems: ['공동생활비 입금', '마트 생필품'] },
    { date: '2026-10-02', dayNum: 2, dayOfWeek: '금', totalIncome: 0, totalExpense: 540000, txCount: 1, notableItems: ['강릉 펜션 예약금'] },
    { date: '2026-10-03', dayNum: 3, dayOfWeek: '토', totalIncome: 0, totalExpense: 388000, txCount: 2, notableItems: ['바베큐 장보기', '교보문고 서적'] },
    { date: '2026-10-04', dayNum: 4, dayOfWeek: '일', totalIncome: 0, totalExpense: 120000, txCount: 1, notableItems: ['가족 외식 삼겹살'] },
    { date: '2026-10-05', dayNum: 5, dayOfWeek: '월', totalIncome: 0, totalExpense: 65000, txCount: 1, notableItems: ['SKT 통신요금'] },
    { date: '2026-10-06', dayNum: 6, dayOfWeek: '화', totalIncome: 0, totalExpense: 200000, txCount: 1, notableItems: ['CMA 비상금 이체(자산이동)'] },
    { date: '2026-10-07', dayNum: 7, dayOfWeek: '수', totalIncome: 0, totalExpense: 0, txCount: 0, notableItems: [] },
    { date: '2026-10-08', dayNum: 8, dayOfWeek: '목', totalIncome: 0, totalExpense: 89900, txCount: 2, notableItems: ['자녀 용돈 이체', 'LG 가전 렌탈'] },
    { date: '2026-10-09', dayNum: 9, dayOfWeek: '금', totalIncome: 0, totalExpense: 18000, txCount: 1, notableItems: ['친구 생일 선물'] },
    { date: '2026-10-10', dayNum: 10, dayOfWeek: '토', totalIncome: 77000, totalExpense: 19490, txCount: 3, notableItems: ['CMA 이자 입금', '당근 정산', '중고서점'] },
    { date: '2026-10-11', dayNum: 11, dayOfWeek: '일', totalIncome: 0, totalExpense: 7200, txCount: 1, notableItems: ['스타벅스 커피(청구할인)'] },
    { date: '2026-10-12', dayNum: 12, dayOfWeek: '월', totalIncome: 0, totalExpense: 4500, txCount: 1, notableItems: ['편의점 간식'] },
    { date: '2026-10-13', dayNum: 13, dayOfWeek: '화', totalIncome: 0, totalExpense: 0, txCount: 0, notableItems: [] },
  ], []);

  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [newLedgerModalOpen, setNewLedgerModalOpen] = useState(false);
  const [newTxModalOpen, setNewTxModalOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [isRuleFormOpen, setIsRuleFormOpen] = useState(false);
  const [ruleFormName, setRuleFormName] = useState('');
  const [ruleFormAmount, setRuleFormAmount] = useState('');
  const [ruleFormDay, setRuleFormDay] = useState('25');
  const [ruleFormCategory, setRuleFormCategory] = useState<'급여' | '배당금' | '이자' | '임대료' | '기타'>('급여');
  const [ruleFormLedger, setRuleFormLedger] = useState('');
  const [ruleFormAccount, setRuleFormAccount] = useState('');
  const [ruleFormNotify, setRuleFormNotify] = useState(true);
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [viewClosingStatement, setViewClosingStatement] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  // 새 장부 생성 폼 상태
  const [newLedgerTitle, setNewLedgerTitle] = useState('');
  const [newLedgerType, setNewLedgerType] = useState<LedgerType>('PERSONAL');
  const [newLedgerPeriodType, setNewLedgerPeriodType] = useState<LedgerPeriodType>('LONG_TERM');
  const [newLedgerSubType, setNewLedgerSubType] = useState<LedgerSubType>('STANDARD');
  const [newLedgerBudgetCap, setNewLedgerBudgetCap] = useState('150000');
  const [newLedgerResetCycle, setNewLedgerResetCycle] = useState<'MONTHLY' | 'WEEKLY' | 'NONE'>('MONTHLY');
  const [newLedgerAllowReopen, setNewLedgerAllowReopen] = useState(true);
  const [newLedgerDesignStyle, setNewLedgerDesignStyle] = useState<'LEATHER' | 'HARDCOVER' | 'KRAFT' | 'FABRIC' | 'SLATE' | 'VINTAGE_BURGUNDY'>('KRAFT');
  const [newLedgerCustomColor, setNewLedgerCustomColor] = useState('#e5a622');
  const [newLedgerInitialBalance, setNewLedgerInitialBalance] = useState('0');

  // 북커버 및 색상 변경 모달 상태 (기존 장부 커버 수정 기능)
  const [editCoverModalOpen, setEditCoverModalOpen] = useState(false);
  const [editingLedgerId, setEditingLedgerId] = useState<string | null>(null);
  const [editCoverTitle, setEditCoverTitle] = useState('');
  const [editCoverDesignStyle, setEditCoverDesignStyle] = useState<'LEATHER' | 'HARDCOVER' | 'KRAFT' | 'FABRIC' | 'SLATE' | 'VINTAGE_BURGUNDY'>('KRAFT');
  const [editCoverColor, setEditCoverColor] = useState('#3a7bbd');

  // 참여자 추가 폼
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<LedgerRole>('MEMBER');
  const [isNewMemberGuest, setIsNewMemberGuest] = useState(false);

  // 새 거래 등록 폼 (도메인 격리: 지출, 수입, 자산이동 전용 속성 분리)
  const [newTxTitle, setNewTxTitle] = useState('');
  const [newTxAmount, setNewTxAmount] = useState('');
  const [newTxType, setNewTxType] = useState<'EXPENSE' | 'INCOME' | 'TRANSFER'>('EXPENSE');
  const [newTxCategory, setNewTxCategory] = useState('식음료/외식');
  const [newTxIsAssetTransfer, setNewTxIsAssetTransfer] = useState(false);
  const [newTxTags, setNewTxTags] = useState('');

  // 1) 지출 전용 독립 속성 및 상단 영수증 OCR 상태
  const [expensePayMethod, setExpensePayMethod] = useState<'신용카드' | '체크카드' | '현금' | '계좌이체' | '페이결제'>('신용카드');
  const [expenseCard, setExpenseCard] = useState('우리카드');
  const [expenseInstallment, setExpenseInstallment] = useState('일시불');
  const [expenseCategory, setExpenseCategory] = useState('식음료/외식');
  const [expenseAttachProof, setExpenseAttachProof] = useState(true);
  const [ocrScanning, setOcrScanning] = useState(false);
  const [ocrScanResult, setOcrScanResult] = useState<typeof SAMPLE_RECEIPTS[0] | null>(null);

  // 2) 수입 전용 독립 속성
  const [incomeSource, setIncomeSource] = useState('급여/상여');
  const [incomeAccount, setIncomeAccount] = useState('국민 주거래 급여통장');
  const [incomeIsFixedRule, setIncomeIsFixedRule] = useState(false);

  // 3) 자산이동 전용 독립 속성 (모아보고 금전관리 원칙: 1:1 페어링 및 생활비 집계 제외)
  const [transferFrom, setTransferFrom] = useState('개인 가계부 (국민 주거래)');
  const [transferTo, setTransferTo] = useState('가족 모임 가계부 (신한)');
  const [transferReason, setTransferReason] = useState('가족 생활비 분담');

  // 북커버 수정 모달 열기 핸들러
  const handleOpenEditCover = (ledgerToEdit: LedgerBook) => {
    setEditingLedgerId(ledgerToEdit.id);
    setEditCoverTitle(ledgerToEdit.title);
    setEditCoverDesignStyle(ledgerToEdit.designStyle);
    setEditCoverColor(ledgerToEdit.customCoverColor || '#3a7bbd');
    setEditCoverModalOpen(true);
  };

  // 북커버 수정 저장 핸들러
  const handleSaveEditCover = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLedgerId) return;

    setLedgers((prev) =>
      prev.map((l) => {
        if (l.id !== editingLedgerId) return l;
        return {
          ...l,
          title: editCoverTitle.trim() || l.title,
          designStyle: editCoverDesignStyle,
          customCoverColor: editCoverColor,
        };
      })
    );
    setNoticeMessage(`✓ 장부 "${editCoverTitle.trim()}"의 북커버 디자인 및 색상이 변경되었습니다.`);
    setEditCoverModalOpen(false);
  };

  // 지출 등록 폼 상단 영수증 OCR 원클릭 샘플 적용 핸들러
  const handleApplyOcrSample = (sample: typeof SAMPLE_RECEIPTS[0]) => {
    setOcrScanning(true);
    setTimeout(() => {
      setOcrScanning(false);
      setOcrScanResult(sample);
      setNewTxTitle(sample.merchant);
      setNewTxAmount(String(sample.amount));
      setExpenseCategory(sample.category);
      setExpenseCard(sample.cardName);
      setExpensePayMethod('신용카드');
      setExpenseInstallment('일시불');
      setExpenseAttachProof(true);
      setNewTxTags(`영수증인식, ${sample.category}`);
      setNoticeMessage(`✓ 영수증 OCR 분석 완료: "${sample.merchant}" (${sample.amountStr}) 정보가 자동 매핑되었습니다.`);
    }, 400);
  };

  // 지출 등록 폼 영수증 파일 업로드 시뮬레이션
  const handleSimulateOcrUpload = (fileName: string) => {
    setOcrScanning(true);
    setTimeout(() => {
      setOcrScanning(false);
      const generatedSample = {
        id: `rc-custom-${Date.now()}`,
        icon: '🧾',
        merchant: '현대백화점 판교점',
        amount: 38500,
        amountStr: '38,500원',
        category: '쇼핑/생활',
        cardName: '현대카드',
        itemSummary: '생활잡화 및 베이커리 구매',
        fileName,
      };
      setOcrScanResult(generatedSample);
      setNewTxTitle(generatedSample.merchant);
      setNewTxAmount(String(generatedSample.amount));
      setExpenseCategory(generatedSample.category);
      setExpenseCard(generatedSample.cardName);
      setExpensePayMethod('신용카드');
      setExpenseAttachProof(true);
      setNewTxTags(`영수증인식, ${generatedSample.category}`);
      setNoticeMessage(`✓ 영수증 파일 "${fileName}" OCR 분석 완료: 가맹점 및 결제금액이 자동 입력되었습니다.`);
    }, 450);
  };

  // 권한 체크
  const canManageMembers = currentUserRole === 'OWNER' || currentUserRole === 'ADMIN';
  const isLedgerClosed = currentLedger.closingStatus !== 'OPEN';
  const canAddTransaction = currentUserRole !== 'VIEWER' && !isLedgerClosed;

  // 장부 재오픈(Reopen) 핸들러
  const handleToggleReopen = () => {
    if (!canManageMembers) {
      setNoticeMessage('[권한 제한] 장부 마감 해제 및 재오픈은 소유자(방장)만 가능합니다.');
      return;
    }
    const nextStatus: LedgerClosingStatus = currentLedger.closingStatus === 'OPEN' ? 'CLOSED' : 'OPEN';
    setLedgers((prev) =>
      prev.map((l) =>
        l.id === currentLedger.id
          ? {
              ...l,
              closingStatus: nextStatus,
              closedAt: nextStatus === 'CLOSED' ? new Date().toISOString().slice(0, 10) : undefined,
            }
          : l
      )
    );
    setNoticeMessage(
      nextStatus === 'OPEN'
        ? `✓ "${currentLedger.title}" 장부가 재오픈되었습니다. 이제 신규 거래를 입력할 수 있습니다.`
        : `✓ "${currentLedger.title}" 장부가 마감(Read-Only) 보관되었습니다.`
    );
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;

    if (!canManageMembers) {
      setNoticeMessage('[권한 제한] 참여자 관리는 소유자 또는 관리자만 가능합니다.');
      return;
    }

    if (currentLedger.type === 'GROUP' && isNewMemberGuest) {
      setNoticeMessage(
        '[안내] 정규 가족 가계부는 정식 가입 회원만 참여할 수 있습니다. (모임 가계부는 게스트 허용)'
      );
      return;
    }

    const newM: LedgerMember = {
      id: `m-${Date.now()}`,
      name: newMemberName.trim(),
      role: newMemberRole,
      isGuest: isNewMemberGuest,
      guestId: isNewMemberGuest ? `gst_${Math.floor(1000 + Math.random() * 9000)}` : undefined,
      joinedAt: new Date().toISOString().slice(0, 10),
      avatar: isNewMemberGuest ? '🎭' : '🧑‍💻',
    };

    setMembersMap((prev) => ({
      ...prev,
      [activeLedgerId]: [...(prev[activeLedgerId] || []), newM],
    }));

    setLedgers((prev) =>
      prev.map((l) =>
        l.id === activeLedgerId ? { ...l, membersCount: l.membersCount + 1 } : l
      )
    );

    setNewMemberName('');
    setIsNewMemberGuest(false);
    setNoticeMessage(`✓ 새 참여자 "${newM.name}"이(가) 등록되었습니다.`);
  };

  const handleRoleChange = (memberId: string, targetRole: LedgerRole) => {
    if (!canManageMembers) {
      setNoticeMessage('[권한 제한] 권한 변경은 소유자 또는 관리자만 수행할 수 있습니다.');
      return;
    }
    setMembersMap((prev) => ({
      ...prev,
      [activeLedgerId]: prev[activeLedgerId].map((m) =>
        m.id === memberId ? { ...m, role: targetRole } : m
      ),
    }));
    setNoticeMessage(`✓ 참여자 권한이 변경되었습니다.`);
  };

  const handleRemoveMember = (memberId: string, memberName: string) => {
    if (!canManageMembers) {
      setNoticeMessage('[권한 제한] 참여자 내보내기는 소유자 또는 관리자만 가능합니다.');
      return;
    }
    setMembersMap((prev) => ({
      ...prev,
      [activeLedgerId]: prev[activeLedgerId].filter((m) => m.id !== memberId),
    }));
    setLedgers((prev) =>
      prev.map((l) =>
        l.id === activeLedgerId ? { ...l, membersCount: Math.max(1, l.membersCount - 1) } : l
      )
    );
    setNoticeMessage(`✓ 참여자 "${memberName}"을(를) 가계부에서 제외했습니다.`);
  };

  const handleAddMemberDirect = (memberData: { name: string; role: LedgerRole; isGuest: boolean }) => {
    const newM = {
      id: `m-${Date.now()}`,
      name: memberData.name,
      role: memberData.role,
      isGuest: memberData.isGuest,
      guestId: memberData.isGuest ? `gst_${Math.floor(1000 + Math.random() * 9000)}` : undefined,
      joinedAt: new Date().toISOString().slice(0, 10),
      avatar: memberData.isGuest ? '🎭' : '🧑‍💻',
    };
    setMembersMap((prev) => ({
      ...prev,
      [activeLedgerId]: [...(prev[activeLedgerId] || []), newM],
    }));
    setLedgers((prev) =>
      prev.map((l) =>
        l.id === activeLedgerId ? { ...l, membersCount: l.membersCount + 1 } : l
      )
    );
    setNoticeMessage(`✓ 새 참여자 "${newM.name}"이(가) 등록되었습니다.`);
  };

  const handleSaveRuleDirect = (rule: FixedIncomeRule) => {
    setFixedIncomeRules((prev) => {
      const exists = prev.some((r) => r.id === rule.id);
      if (exists) {
        return prev.map((r) => (r.id === rule.id ? rule : r));
      }
      return [...prev, rule];
    });
    setNoticeMessage(`✓ 고정수입 규칙 "${rule.name}"이(가) 저장되었습니다.`);
  };

  const handleCreateTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTxTitle.trim() || !newTxAmount) return;

    if (!canAddTransaction) {
      setNoticeMessage('[권한 제한] 조회 전용(VIEWER) 권한은 거래 내역을 등록할 수 없습니다.');
      return;
    }

    const amt = parseInt(newTxAmount.replace(/[^0-9]/g, '') || '0', 10);
    const parsedTags = newTxTags
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    const isTransfer = newTxType === 'TRANSFER' || newTxIsAssetTransfer;

    // 도메인 유형별 전용 속성 조립
    let finalCategory = newTxCategory;
    let finalNote = '';
    let finalProofs: ExpenseProofItem[] | undefined = undefined;
    let finalCardName: string | undefined = undefined;

    if (newTxType === 'EXPENSE') {
      finalCategory = expenseCategory;
      finalCardName = expenseCard;
      finalNote = `[${expensePayMethod}] ${expenseCard}${expenseInstallment !== '일시불' ? ` (${expenseInstallment})` : ''}`;
      if (expenseAttachProof) {
        finalProofs = [
          {
            id: `prf-${Date.now()}`,
            type: ocrScanResult ? 'RECEIPT_OCR' : 'MANUAL',
            title: ocrScanResult ? `${ocrScanResult.merchant} 전자 영수증 촬영본` : `${newTxTitle.trim()} 영수증/결제증빙`,
            amount: amt,
            date: new Date().toISOString().slice(0, 10),
            source: ocrScanResult ? `EasyOCR 스캐너 (${ocrScanResult.fileName})` : `${expensePayMethod} (${expenseCard})`,
            details: [
              `상호명: ${ocrScanResult?.merchant || newTxTitle.trim()}`,
              `결제수단: ${expensePayMethod}`,
              `카드사: ${expenseCard}`,
              `할부: ${expenseInstallment}`,
              ocrScanResult ? `영수증 파일: ${ocrScanResult.fileName}` : '모바일 영수증 촬영 증빙',
            ],
            rawFileName: ocrScanResult?.fileName || 'receipt_capture.jpg',
            businessNumber: '201-81-21515',
            ceoName: '강희석',
            supplyAmount: Math.round(amt / 1.1),
            taxAmount: Math.round(amt - amt / 1.1),
          },
        ];
      }
    } else if (newTxType === 'INCOME') {
      finalCategory = incomeSource;
      finalNote = `[입금계좌] ${incomeAccount}`;

      // 고정수입 규칙 동시 등록 옵션
      if (incomeIsFixedRule) {
        const mappedCategory: '급여' | '배당금' | '이자' | '임대료' | '기타' =
          incomeSource.includes('급여') ? '급여' : incomeSource.includes('이자') ? '이자' : '기타';
        setFixedIncomeRules((prev) => [
          ...prev,
          {
            id: `fix-${Date.now()}`,
            name: newTxTitle.trim(),
            amount: amt,
            dayOfMonth: new Date().getDate(),
            category: mappedCategory,
            targetLedgerTitle: currentLedger.title,
            targetLedgerId: currentLedger.id,
            notifyEnabled: true,
            account: incomeAccount,
          },
        ]);
      }
    } else if (newTxType === 'TRANSFER') {
      finalCategory = '자산이동';
      finalNote = `[자산이동] ${transferFrom} ➔ ${transferTo} (${transferReason})`;
    }

    let createdTxId = `tx-${Date.now()}`;
    if (dataSourceMode !== 'LOCAL_ONLY') {
      try {
        const created = await ledger.createTransaction(
          activeLedgerId,
          {
            transactionType: newTxType,
            amount: amt,
            merchantName: newTxTitle.trim(),
            categoryName: finalCategory,
            transactionDate: new Date().toISOString().slice(0, 10),
            isAssetTransfer: isTransfer,
            note: finalNote,
          },
          {
            mode: dataSourceMode,
            idempotencyKey: `led_${activeLedgerId}_${Date.now()}`,
          }
        );
        if (created?.transactionId) {
          createdTxId = created.transactionId;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '거래 내역 저장 중 오류가 발생했습니다.';
        setNoticeMessage(`⚠️ ${msg}`);
        return;
      }
    }

    const newTx: LedgerTransaction = {
      id: createdTxId,
      ledgerId: activeLedgerId,
      title: newTxTitle.trim(),
      type: newTxType,
      amount: amt,
      category: finalCategory,
      date: new Date().toISOString().slice(0, 10),
      payerName: '구본영(나)',
      note: finalNote,
      statementCardName: finalCardName,
      isAssetTransfer: isTransfer,
      relatedTransferId: isTransfer ? `rel-${Date.now()}` : undefined,
      reconciliationStatus: newTxType === 'EXPENSE' ? 'PENDING' : 'CONFIRMED',
      proofs: finalProofs,
      tagNames:
        parsedTags.length > 0
          ? parsedTags
          : isTransfer
          ? ['자산이동', transferReason]
          : newTxType === 'EXPENSE'
          ? ['지출', expensePayMethod]
          : ['수입', incomeSource],
    };

    setTransactionsMap((prev) => ({
      ...prev,
      [activeLedgerId]: [newTx, ...(prev[activeLedgerId] || [])],
    }));

    setNewTxTitle('');
    setNewTxAmount('');
    setNewTxTags('');
    setNewTxModalOpen(false);
    setNoticeMessage(
      `✓ "${currentLedger.title}"에 ${newTxType === 'EXPENSE' ? '지출' : newTxType === 'INCOME' ? '수입' : '자산이동'} 내역(₩${amt.toLocaleString()})이 성공적으로 기록되었습니다.`
    );
  };

  // 고정수입 규칙 추가/수정/삭제 핸들러
  const handleOpenAddRule = () => {
    setEditingRuleId(null);
    setRuleFormName('');
    setRuleFormAmount('');
    setRuleFormDay('25');
    setRuleFormCategory('급여');
    setRuleFormLedger(currentLedger.title);
    setRuleFormAccount('KB국민 주거래 급여통장');
    setRuleFormNotify(true);
    setIsRuleFormOpen(true);
  };

  const handleOpenEditRule = (rule: FixedIncomeRule) => {
    setEditingRuleId(rule.id);
    setRuleFormName(rule.name);
    setRuleFormAmount(rule.amount.toString());
    setRuleFormDay(rule.dayOfMonth.toString());
    setRuleFormCategory(rule.category);
    setRuleFormLedger(rule.targetLedgerTitle);
    setRuleFormAccount(rule.account);
    setRuleFormNotify(rule.notifyEnabled);
    setIsRuleFormOpen(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleFormName.trim() || !ruleFormAmount) return;
    const amt = parseInt(ruleFormAmount.replace(/[^0-9]/g, '') || '0', 10);
    const day = Math.min(31, Math.max(1, parseInt(ruleFormDay.replace(/[^0-9]/g, '') || '25', 10)));

    if (editingRuleId) {
      if (dataSourceMode !== 'LOCAL_ONLY') {
        try {
          await p05FinanceApi.updateRecurringRule(
            editingRuleId,
            { activeYn: ruleFormNotify, amount: amt, dayOfMonth: day },
            { mode: dataSourceMode }
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : '반복 규칙 수정 중 오류가 발생했습니다.';
          setNoticeMessage(`⚠️ ${msg}`);
          return;
        }
      }
      setFixedIncomeRules((prev) =>
        prev.map((r) =>
          r.id === editingRuleId
            ? {
                ...r,
                name: ruleFormName.trim(),
                amount: amt,
                dayOfMonth: day,
                category: ruleFormCategory,
                targetLedgerTitle: ruleFormLedger.trim() || currentLedger.title,
                targetLedgerId: r.targetLedgerId || activeLedgerId,
                account: ruleFormAccount.trim() || '주거래 통장',
                notifyEnabled: ruleFormNotify,
              }
            : r
        )
      );
      setNoticeMessage(`✓ 고정수입 규칙 "${ruleFormName.trim()}"이(가) 수정되었습니다.`);
    } else {
      let createdRuleId = `fix-${Date.now()}`;
      if (dataSourceMode !== 'LOCAL_ONLY') {
        try {
          const res = (await p05FinanceApi.createRecurringRule(
            activeLedgerId,
            {
              ruleName: ruleFormName.trim(),
              amount: amt,
              dayOfMonth: day,
              categoryName: ruleFormCategory,
            },
            { mode: dataSourceMode }
          )) as Record<string, unknown>;
          if (res?.ruleId || res?.rule_id) {
            createdRuleId = String(res.ruleId ?? res.rule_id);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : '반복 규칙 추가 중 오류가 발생했습니다.';
          setNoticeMessage(`⚠️ ${msg}`);
          return;
        }
      }
      const newRule: FixedIncomeRule = {
        id: createdRuleId,
        name: ruleFormName.trim(),
        amount: amt,
        dayOfMonth: day,
        category: ruleFormCategory,
        targetLedgerTitle: ruleFormLedger.trim() || currentLedger.title,
        targetLedgerId: activeLedgerId,
        account: ruleFormAccount.trim() || '주거래 통장',
        notifyEnabled: ruleFormNotify,
      };
      setFixedIncomeRules((prev) => [...prev, newRule]);
      setNoticeMessage(`✓ 새 고정수입 규칙 "${ruleFormName.trim()}"이(가) 추가되었습니다.`);
    }
    setIsRuleFormOpen(false);
    setEditingRuleId(null);
  };

  const handleDeleteRule = async (ruleId: string, ruleName: string) => {
    if (dataSourceMode !== 'LOCAL_ONLY') {
      try {
        await p05FinanceApi.deleteRecurringRule(ruleId, { mode: dataSourceMode });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '반복 규칙 삭제 중 오류가 발생했습니다.';
        setNoticeMessage(`⚠️ ${msg}`);
        return;
      }
    }
    setFixedIncomeRules((prev) => prev.filter((r) => r.id !== ruleId));
    setNoticeMessage(`✓ 고정수입 규칙 "${ruleName}"이(가) 삭제되었습니다.`);
  };

  // 카드명세서 등록정보 및 승인라인 보정 핸들러
  const handleSaveEditedStatement = () => {
    if (!activeEditingStatement) return;
    setStatementIntakeReviews((prev) =>
      prev.map((r) => (r.id === activeEditingStatement.id ? activeEditingStatement : r))
    );
    setStatementEditModalOpen(false);
    setNoticeMessage(
      `✓ [${activeEditingStatement.cardName}] (${activeEditingStatement.statementMonth}) 명세서 등록정보 및 승인라인 보정이 저장되었습니다.`
    );
  };

  const handleAddStatementLine = () => {
    if (!activeEditingStatement) return;
    const newLine = {
      id: `sl-new-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      merchant: '새 가맹점',
      amount: 15000,
      installment: '일시불',
      approvalNo: Math.floor(100000 + Math.random() * 900000).toString(),
      discount: 0,
      isFixedExpense: false,
    };
    setActiveEditingStatement({
      ...activeEditingStatement,
      lines: [newLine, ...activeEditingStatement.lines],
      txCount: activeEditingStatement.txCount + 1,
      totalBilled: activeEditingStatement.totalBilled + 15000,
      lumpSumCount: activeEditingStatement.lumpSumCount + 1,
    });
  };

  const handleDeleteStatementLine = (lineId: string) => {
    if (!activeEditingStatement) return;
    const targetLine = activeEditingStatement.lines.find((l) => l.id === lineId);
    const updatedLines = activeEditingStatement.lines.filter((l) => l.id !== lineId);
    setActiveEditingStatement({
      ...activeEditingStatement,
      lines: updatedLines,
      txCount: Math.max(0, activeEditingStatement.txCount - 1),
      totalBilled: Math.max(0, activeEditingStatement.totalBilled - (targetLine?.amount || 0)),
    });
  };

  // 통장 거래내역 일괄등록 대사 핸들러
  const handleToggleSelectAllBankItems = (checked: boolean) => {
    setBankParsedItems((prev) => prev.map((item) => ({ ...item, selected: checked })));
  };

  const handleToggleBankItemSelect = (id: string) => {
    setBankParsedItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, selected: !item.selected } : item))
    );
  };

  const handleChangeBankItemType = (
    id: string,
    newType: 'INCOME' | 'EXPENSE' | 'TRANSFER',
    defaultCategory?: string
  ) => {
    setBankParsedItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              inferredType: newType,
              targetCategory:
                defaultCategory ||
                (newType === 'INCOME' ? '기타수입' : newType === 'TRANSFER' ? '자산이동' : '기타지출'),
            }
          : item
      )
    );
  };

  // [태스크 0011-01] 엑셀 통장 거래내역 파싱 시뮬레이션 (중복 제거 & 미등록 계좌 감지)
  const handleSimulateBankUpload = () => {
    // 엑셀에서 추출된 샘플 내역 (신한은행, 국민은행, 카카오뱅크 및 중복 후보 포함)
    const rawBatch: BankStatementImportItem[] = [
      {
        id: `bp-sim-1`,
        date: '2026-10-15',
        bankName: '국민은행',
        accountNoMasked: '928102-01-***921',
        description: '외주 프로젝트 1차 정산금 입금',
        depositAmount: 1800000,
        withdrawAmount: 0,
        inferredType: 'INCOME',
        targetCategory: '부수입',
        selected: true,
      },
      {
        id: `bp-sim-2`,
        date: '2026-10-16',
        bankName: '국민은행',
        accountNoMasked: '928102-01-***921',
        description: '서버 호스팅 클라우드 비용 출금',
        depositAmount: 0,
        withdrawAmount: 55000,
        inferredType: 'EXPENSE',
        targetCategory: '통신/IT',
        selected: true,
      },
      {
        id: `bp-sim-3`,
        date: '2026-10-16',
        bankName: '카카오뱅크',
        accountNoMasked: '3333-01-***821',
        description: 'CMA 비상금 적립 (계좌이체)',
        depositAmount: 0,
        withdrawAmount: 300000,
        inferredType: 'TRANSFER',
        targetCategory: '자산이동',
        selected: true,
      },
      {
        id: `bp-sim-4`,
        date: '2026-10-10',
        bankName: '토스뱅크',
        accountNoMasked: '1000-82-918231',
        description: '중고거래 당근 정산 입금', // 기존 bp-4와 동일한 중복 데이터 테스트용
        depositAmount: 35000,
        withdrawAmount: 0,
        inferredType: 'INCOME',
        targetCategory: '부수입',
        selected: true,
      },
    ];

    setBankParsedItems((prev) => {
      // 1. 중복 데이터 단일화 (Deduplication): 일자 + 적요 + 금액 + 계좌번호 기준 1건으로 통합
      const existingKeySet = new Set(
        prev.map(
          (item) =>
            `${item.date}_${item.description.trim()}_${item.depositAmount}_${item.withdrawAmount}_${item.accountNoMasked}`
        )
      );

      const uniqueNewItems: BankStatementImportItem[] = [];
      let duplicateCount = 0;

      rawBatch.forEach((candidate, idx) => {
        const key = `${candidate.date}_${candidate.description.trim()}_${candidate.depositAmount}_${candidate.withdrawAmount}_${candidate.accountNoMasked}`;
        if (!existingKeySet.has(key)) {
          existingKeySet.add(key);
          uniqueNewItems.push({
            ...candidate,
            id: `bp-sim-${Date.now()}-${idx}`,
          });
        } else {
          duplicateCount += 1;
        }
      });

      // 2. 미등록 계좌 자동 감지 (Auto-Discovery)
      const allActiveAccounts = [
        ...prev.map((i) => ({ bankName: i.bankName, accountNo: i.accountNoMasked })),
        ...uniqueNewItems.map((i) => ({ bankName: i.bankName, accountNo: i.accountNoMasked })),
      ];

      const unregisteredMap = new Map<string, { bankName: string; accountNo: string; count: number }>();
      allActiveAccounts.forEach((acc) => {
        const isRegistered = registeredBankAccounts.some(
          (reg) => reg.includes(acc.accountNo) || (reg.includes(acc.bankName) && reg.includes(acc.accountNo.slice(0, 4)))
        );
        if (!isRegistered) {
          const key = `${acc.bankName}_${acc.accountNo}`;
          const current = unregisteredMap.get(key) || { bankName: acc.bankName, accountNo: acc.accountNo, count: 0 };
          current.count += 1;
          unregisteredMap.set(key, current);
        }
      });

      setUnregisteredAccounts(Array.from(unregisteredMap.values()));

      if (duplicateCount > 0) {
        setNoticeMessage(
          `✓ 엑셀 파싱 완료: 중복 내역 ${duplicateCount}건은 단일 통합되었으며, 신규 ${uniqueNewItems.length}건이 반영되었습니다.`
        );
      } else {
        setNoticeMessage(
          `✓ 엑셀 통장 거래내역 ${uniqueNewItems.length}건이 성공적으로 파싱되어 목록에 추가되었습니다.`
        );
      }

      return [...uniqueNewItems, ...prev];
    });
  };

  // [태스크 0011-01] 미등록 계좌를 가계부 신규 보조 계좌로 즉시 등록
  const handleRegisterNewAccount = (bankName: string, accountNo: string) => {
    const newAccountLabel = `${bankName} ${accountNo} (등록 보조계좌)`;
    setRegisteredBankAccounts((prev) => [...prev, newAccountLabel]);
    setUnregisteredAccounts((prev) => prev.filter((a) => a.accountNo !== accountNo));
    setNoticeMessage(`✓ [${newAccountLabel}]가 현재 가계부의 신규 보조 계좌로 정식 등록되었습니다.`);
  };

  // [태스크 0011-01] 미등록 계좌 내역을 대표 계좌로 귀속 매핑
  const handleMapToPrimaryAccount = (oldAccountNo: string) => {
    const primaryAccount = registeredBankAccounts[0] || '토스뱅크 1000-82-918231 (생활비 통장)';
    setBankParsedItems((prev) =>
      prev.map((item) =>
        item.accountNoMasked === oldAccountNo
          ? {
              ...item,
              accountNoMasked: '1000-82-918231',
              bankName: '토스뱅크',
              description: `[대리귀속] ${item.description}`,
            }
          : item
      )
    );
    setUnregisteredAccounts((prev) => prev.filter((a) => a.accountNo !== oldAccountNo));
    setNoticeMessage(`✓ 해당 계좌의 거래내역이 가계부 대표 계좌 [${primaryAccount}]로 귀속 매핑되었습니다.`);
  };

  // [태스크 0011-01] 파싱 항목 인라인/OCR 보정 핸들러
  const handleUpdateBankItem = (
    id: string,
    field: 'description' | 'targetCategory' | 'inferredType',
    value: string
  ) => {
    setBankParsedItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (field === 'description') return { ...item, description: value };
        if (field === 'targetCategory') return { ...item, targetCategory: value };
        if (field === 'inferredType') {
          const newType = value as 'INCOME' | 'EXPENSE' | 'TRANSFER';
          return {
            ...item,
            inferredType: newType,
            targetCategory:
              newType === 'INCOME' ? '기타수입' : newType === 'TRANSFER' ? '자산이동' : '기타지출',
          };
        }
        return item;
      })
    );
  };

  const handleBatchImportBankTransactions = () => {
    const selectedItems = bankParsedItems.filter((i) => i.selected);
    if (selectedItems.length === 0) {
      setNoticeMessage('⚠️ 일괄 등록할 통장 거래내역을 1건 이상 선택해주세요.');
      return;
    }

    const newEntries: LedgerTransaction[] = selectedItems.map((item, idx) => {
      const isIncome = item.inferredType === 'INCOME';
      const isTransfer = item.inferredType === 'TRANSFER';
      const amt = isIncome ? item.depositAmount : item.withdrawAmount;
      return {
        id: `tx-bank-${Date.now()}-${idx}`,
        ledgerId: activeLedgerId,
        expenseRecordId: `atx-bank-${Date.now().toString().slice(-4)}-${idx}`,
        title: item.description,
        type: item.inferredType,
        amount: amt,
        category: item.targetCategory || (isIncome ? '기타수입' : isTransfer ? '자산이동' : '기타지출'),
        date: item.date,
        payerName: '구본영(나)',
        note: `통장 일괄등록 (${item.bankName} ${item.accountNoMasked})`,
        isAssetTransfer: isTransfer,
        relatedTransferId: isTransfer ? `rel-${Date.now()}-${idx}` : undefined,
        reconciliationStatus: 'CONFIRMED',
        proofs: [
          {
            id: `prf-b-${Date.now()}-${idx}`,
            type: 'STATEMENT_LINE',
            title: `${item.bankName} 통장 거래내역 확정`,
            amount: amt,
            date: item.date,
            source: `${item.bankName} 계좌 거래내역`,
            paymentAccount: `${item.bankName} (${item.accountNoMasked})`,
            details: [`거래적요: ${item.description}`, `일괄등록 자동 대사 완료`],
          },
        ],
        tagNames: ['통장일괄등록', item.bankName, isTransfer ? '자산이동' : isIncome ? '수입' : '지출'],
      };
    });

    setTransactionsMap((prev) => ({
      ...prev,
      [activeLedgerId]: [...newEntries, ...(prev[activeLedgerId] || [])],
    }));

    setBankImportModalOpen(false);
    setNoticeMessage(
      `✓ 통장 거래내역 ${selectedItems.length}건이 "${currentLedger.title}" 원장(SSOT)에 성공적으로 일괄 등록되었습니다.`
    );
  };

  return {
    activeDeckTab,
    activeEditingStatement,
    activeLedgerId,
    activeSpecialSheet,
    analysisReports,
    analysisSubTab,
    analyticsPeriod,
    availableCategories,
    bankCustomRange,
    bankImportModalOpen,
    bankParsedItems,
    bankSearchKeyword,
    bankSelectedPeriod,
    bankTypeFilter,
    bookStackRef,
    bookshelfFilterBarRef,
    canAddTransaction,
    canManageMembers,
    categoryFilter,
    countByType,
    currentLedger,
    currentMembers,
    currentTransactions,
    currentUserRole,
    dailyAggregations,
    detailProofFilter,
    detectedAutoAccount,
    displayedLedgers,
    downloadingOriginal,
    dragOverIndex,
    draggedIndex,
    editCoverColor,
    editCoverDesignStyle,
    editCoverModalOpen,
    editCoverTitle,
    editingLedgerId,
    editingRuleId,
    excludeAssetTransfer,
    expandedCardCode,
    expenseAttachProof,
    expenseCard,
    expenseCategory,
    expenseInstallment,
    expensePayMethod,
    expenseSubTab,
    filteredBankItems,
    filteredStatementLines,
    filteredTransactions,
    fixedIncomeModalOpen,
    fixedIncomeRules,
    handleAddMember,
    handleAddMemberDirect,
    handleAddStatementLine,
    handleApplyOcrSample,
    handleBatchImportBankTransactions,
    handleChangeBankItemType,
    handleCreateTransaction,
    handleDeleteRule,
    handleDeleteStatementLine,
    handleDownloadOriginalProof,
    handleDragEnd,
    handleDragOver,
    handleDragStart,
    handleDrop,
    handleMapToPrimaryAccount,
    handleOpenAddRule,
    handleOpenEditCover,
    handleOpenEditRule,
    handleRecollectAndCreateReport,
    handleRegisterNewAccount,
    handleRemoveMember,
    handleReorderBooks,
    handleRoleChange,
    handleSaveEditCover,
    handleSaveEditedStatement,
    handleSaveRule,
    handleSaveRuleDirect,
    handleScrollBooks,
    handleSimulateBankUpload,
    handleSimulateOcrUpload,
    handleToggleAll,
    handleToggleBankItemSelect,
    handleToggleReopen,
    handleToggleSelectAllBankItems,
    handleToggleType,
    handleTouchEnd,
    handleTouchMove,
    handleTouchStart,
    handleUpdateBankItem,
    incomeAccount,
    incomeIsFixedRule,
    incomeSource,
    incomeSubTab,
    infoModalOpen,
    isAllSelected,
    isBookshelfOpen,
    isDirtyAggregation,
    isLedgerClosed,
    isNewMemberGuest,
    isRecollecting,
    isRuleFormOpen,
    isSimulatingOcrUpload,
    ledgers,
    mainAxisSwitchBarRef,
    mainAxisTab,
    manualIncomeAccount,
    manualIncomeAmount,
    manualIncomeCategory,
    manualIncomeDate,
    manualIncomeModalOpen,
    manualIncomeTitle,
    memberModalOpen,
    membersMap,
    newFixedAccount,
    newFixedAmount,
    newFixedCategory,
    newFixedDay,
    newFixedName,
    newFixedNotify,
    newFixedTargetLedger,
    newLedgerAllowReopen,
    newLedgerBudgetCap,
    newLedgerCustomColor,
    newLedgerDesignStyle,
    newLedgerInitialBalance,
    newLedgerModalOpen,
    newLedgerPeriodType,
    newLedgerResetCycle,
    newLedgerSubType,
    newLedgerTitle,
    newLedgerType,
    newMemberName,
    newMemberRole,
    newTxAmount,
    newTxCategory,
    newTxIsAssetTransfer,
    newTxModalOpen,
    newTxTags,
    newTxTitle,
    newTxType,
    noticeMessage,
    ocrScanResult,
    ocrScanning,
    overallMaxBalance,
    reaggregateSuccessMsg,
    recalculating,
    receiptOcrModalOpen,
    receiptOcrSimulating,
    registeredBankAccounts,
    reportViewMode,
    ruleFormAccount,
    ruleFormAmount,
    ruleFormCategory,
    ruleFormDay,
    ruleFormLedger,
    ruleFormName,
    ruleFormNotify,
    searchWord,
    secondaryToolsBarRef,
    selectedDailyItem,
    selectedProofImageModal,
    selectedProofItemId,
    selectedReportDetail,
    selectedTxForProofs,
    selectedTypes,
    setActiveDeckTab,
    setActiveEditingStatement,
    setActiveLedgerId,
    setActiveSpecialSheet,
    setAnalysisReports,
    setAnalysisSubTab,
    setAnalyticsPeriod,
    setBankCustomRange,
    setBankImportModalOpen,
    setBankParsedItems,
    setBankSearchKeyword,
    setBankSelectedPeriod,
    setBankTypeFilter,
    setCategoryFilter,
    setCurrentUserRole,
    setDetailProofFilter,
    setDetectedAutoAccount,
    setDownloadingOriginal,
    setDragOverIndex,
    setDraggedIndex,
    setEditCoverColor,
    setEditCoverDesignStyle,
    setEditCoverModalOpen,
    setEditCoverTitle,
    setEditingLedgerId,
    setEditingRuleId,
    setExcludeAssetTransfer,
    setExpandedCardCode,
    setExpenseAttachProof,
    setExpenseCard,
    setExpenseCategory,
    setExpenseInstallment,
    setExpensePayMethod,
    setExpenseSubTab,
    setFixedIncomeModalOpen,
    setFixedIncomeRules,
    setIncomeAccount,
    setIncomeIsFixedRule,
    setIncomeSource,
    setIncomeSubTab,
    setInfoModalOpen,
    setIsBookshelfOpen,
    setIsDirtyAggregation,
    setIsNewMemberGuest,
    setIsRecollecting,
    setIsRuleFormOpen,
    setIsSimulatingOcrUpload,
    setLedgers,
    setMainAxisTab,
    setManualIncomeAccount,
    setManualIncomeAmount,
    setManualIncomeCategory,
    setManualIncomeDate,
    setManualIncomeModalOpen,
    setManualIncomeTitle,
    setMemberModalOpen,
    setMembersMap,
    setNewFixedAccount,
    setNewFixedAmount,
    setNewFixedCategory,
    setNewFixedDay,
    setNewFixedName,
    setNewFixedNotify,
    setNewFixedTargetLedger,
    setNewLedgerAllowReopen,
    setNewLedgerBudgetCap,
    setNewLedgerCustomColor,
    setNewLedgerDesignStyle,
    setNewLedgerInitialBalance,
    setNewLedgerModalOpen,
    setNewLedgerPeriodType,
    setNewLedgerResetCycle,
    setNewLedgerSubType,
    setNewLedgerTitle,
    setNewLedgerType,
    setNewMemberName,
    setNewMemberRole,
    setNewTxAmount,
    setNewTxCategory,
    setNewTxIsAssetTransfer,
    setNewTxModalOpen,
    setNewTxTags,
    setNewTxTitle,
    setNewTxType,
    setNoticeMessage,
    setOcrScanResult,
    setOcrScanning,
    setReaggregateSuccessMsg,
    setRecalculating,
    setReceiptOcrModalOpen,
    setReceiptOcrSimulating,
    setRegisteredBankAccounts,
    setReportViewMode,
    setRuleFormAccount,
    setRuleFormAmount,
    setRuleFormCategory,
    setRuleFormDay,
    setRuleFormLedger,
    setRuleFormName,
    setRuleFormNotify,
    setSearchWord,
    setSelectedDailyItem,
    setSelectedProofImageModal,
    setSelectedProofItemId,
    setSelectedReportDetail,
    setSelectedTxForProofs,
    setSelectedTypes,
    setStatementEditModalOpen,
    setStatementFilterCard,
    setStatementFilterFixed,
    setStatementFilterInstallment,
    setStatementIntakeReviews,
    setStatementSearchKeyword,
    setTransactionsMap,
    setTransferFrom,
    setTransferReason,
    setTransferTo,
    setTxTypeFilter,
    setTxViewMode,
    setUnregisteredAccounts,
    setViewClosingStatement,
    setWriteSubTab,
    statementEditModalOpen,
    statementFilterCard,
    statementFilterFixed,
    statementFilterInstallment,
    statementIntakeReviews,
    statementSearchKeyword,
    stats,
    touchDragRef,
    transactionsMap,
    transferFrom,
    transferReason,
    transferTo,
    txTypeFilter,
    txViewMode,
    unregisteredAccounts,
    viewClosingStatement,
    visibleLedgers,
    writeSubTab,
    bookshelfCompact,
    toggleBookshelfCompact
  };
}

export type LedgerDetailState = ReturnType<typeof useLedgerDetail>;
