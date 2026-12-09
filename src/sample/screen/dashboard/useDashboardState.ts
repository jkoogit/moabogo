import React, { useState, useEffect, useMemo } from 'react';
import { useTheme } from '../../../context/ThemeContext';
import { Ledger } from '../../../types';
import {
  ElmTyp01,
  ElmFlt01,
  ElmStt01,
  ElmCnt01,
  ElmSld03,
  ElmFab01,
  ElmToast01,
} from '../../../shared/ui';
import {
  CartoonStackedBookObject,
  getThicknessScale,
} from '../../../widgets/ledger/CartoonBookObject';
import type { LedgerBook } from '../../../widgets/ledger/types';
import {
  Wallet,
  Sparkles,
  Coins,
  Gamepad2,
  Plus,
  Camera,
  ArrowRight,
  Settings,
  Search,
  Check,
  Target,
  Send,
  Pin,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  BookOpen,
  Book,
  ArrowUpDown,
  Eye,
  EyeOff,
  Bell,
  Clock,
  UserCheck,
  AlertCircle,
  HelpCircle,
  ExternalLink,
  Shuffle,
  Users,
  CheckCircle2,
  X,
  Play,
  LayoutGrid,
  List,
  Copy,
  Share2,
  Calendar,
  CreditCard,
  Flame,
} from 'lucide-react';
import { LedgerNewLedgerModal } from '../../../widgets/ledger/modals';
import type {
  DashboardModuleId,
  DashboardPreset,
  ModuleConfig,
  UserLadderPreset,
  UserRoulettePreset,
} from '../../../contracts';
import { useRepositories } from '../../../app/RepositoryContext';
import { authRepository } from '../../../services/repositories';
import { ApiError } from '../../../services/apiClient';
import {
  applyDashboardPreset,
  DASHBOARD_DEFAULT_MODULES,
} from '../../../shared/lib/preferencesDefaults';
import { DayBentoCard, RoutineBentoCard, CarBentoCard } from './BentoLifeServiceCards';
import { MoneyBalanceBentoCard, MyPageBentoCard } from './BentoFinanceProfileCards';
import { DashboardCustomizeSheet } from './DashboardCustomizeSheet';

// ============================================================================
// Types & Module Identifiers (SSOT: dashboardConfigPool.ts 재노출)
// ============================================================================





import type {
  InboundRequestItem,
  ExtendedLedgerInfo,
  GamePreset,
  ActivityItem,
} from '../SCR_DSH_01_로그인메인대시보드';

export interface UseDashboardStateProps {
  onNavigate?: (screenId: string) => void;
  onOpenCommand?: () => void;
  onOpenQuickAction?: (mode: 'MONEY' | 'DUTY') => void;
  activeLedger?: Ledger;
  onSelectLedger?: (ledger: Ledger) => void;
  ledgers?: Ledger[];
}

export function useDashboardState({
  onNavigate,
  onOpenCommand,
  onOpenQuickAction,
  activeLedger,
  onSelectLedger,
  ledgers = [],
}: UseDashboardStateProps) {
  const { resolvedTheme } = useTheme();
  const { dataSourceMode, repositories: { preferences, gamePreset, governance } } = useRepositories();
  const isDark = resolvedTheme === 'dark' || resolvedTheme === 'dawn';

  // 1. 대시보드 개인화 모듈 및 프리셋 상태 (SSOT: preferencesRepository 실시간 동기화)
  const [currentPreset, setCurrentPreset] = useState<DashboardPreset>(() =>
    preferences.getDashboardPreset()
  );
  const [modules, setModules] = useState<ModuleConfig[]>(() =>
    preferences.getDashboardModules()
  );
  const [settingsVersion, setSettingsVersion] = useState<number | undefined>(undefined);

  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
  const [floatingToast, setFloatingToast] = useState<string | null>(null);

  useEffect(() => {
    if (dataSourceMode === 'LOCAL_ONLY' || !authRepository.getAccessToken()) return;
    let cancelled = false;
    void preferences
      .fetchUserSettings({ mode: dataSourceMode })
      .then((remote) => {
        if (cancelled || !remote) return;
        setSettingsVersion(remote.version);
        if (remote.dashboardPresetCode) {
          setCurrentPreset(remote.dashboardPresetCode as DashboardPreset);
          preferences.saveDashboardPreset(remote.dashboardPresetCode as DashboardPreset);
        }
        if (Array.isArray(remote.dashboardLayoutJson) && remote.dashboardLayoutJson.length > 0) {
          setModules(remote.dashboardLayoutJson);
          preferences.saveDashboardModules(remote.dashboardLayoutJson);
        }
      })
      .catch(() => {
        // API_ONLY 에서는 필요 시 토스트 안내
      });
    return () => {
      cancelled = true;
    };
  }, [dataSourceMode, preferences]);

  useEffect(() => {
    const syncDashboardModules = () => {
      setModules(preferences.getDashboardModules());
      setCurrentPreset(preferences.getDashboardPreset());
    };
    const openCustomizeFromCommand = () => setIsCustomizeOpen(true);

    const unsubDash = preferences.subscribePreferencesUpdated(
      'DASHBOARD',
      syncDashboardModules
    );
    window.addEventListener('moabogo_open_dashboard_customize', openCustomizeFromCommand);
    return () => {
      unsubDash();
      window.removeEventListener('moabogo_open_dashboard_customize', openCustomizeFromCommand);
    };
  }, []);

  // ExtendedLedgerInfo -> LedgerBook 어댑터 (장부책장 카툰 북 스택 1:1 동일 렌더링용, 요청 2번)
  const asLedgerBook = (item: ExtendedLedgerInfo): LedgerBook => ({
    id: item.ledger.ledger_id,
    title: item.ledger.ledger_name,
    type: item.ledger.ledger_type || 'PERSONAL',
    periodType: 'LONG_TERM',
    subType: 'STANDARD',
    closingStatus: 'OPEN',
    balance: item.total_asset || item.budget_total || 1000000,
    currency: 'KRW',
    description: `${item.last_item} (${item.tx_count}건)`,
    designStyle:
      item.accent_color === 'emerald'
        ? 'LEATHER'
        : item.accent_color === 'amber'
        ? 'KRAFT'
        : item.accent_color === 'purple'
        ? 'VINTAGE_BURGUNDY'
        : 'HARDCOVER',
    colorTheme: {
      bg:
        item.accent_color === 'emerald'
          ? 'from-emerald-900/10 via-emerald-800/5 to-transparent'
          : item.accent_color === 'amber'
          ? 'from-amber-900/10 via-amber-800/5 to-transparent'
          : 'from-indigo-900/10 via-indigo-800/5 to-transparent',
      border: 'border-indigo-600/40',
      spineGrad:
        item.accent_color === 'emerald'
          ? 'bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-950 text-emerald-100'
          : item.accent_color === 'amber'
          ? 'bg-gradient-to-r from-amber-600 via-yellow-700 to-amber-900 text-yellow-100'
          : 'bg-gradient-to-r from-indigo-800 via-blue-900 to-indigo-950 text-indigo-100',
      labelBg: 'bg-indigo-950/80 border border-indigo-500/40',
      labelText: 'text-indigo-300',
      bookmarkColor: 'bg-indigo-500 text-white',
      accent: 'text-indigo-600 dark:text-indigo-400',
    },
    membersCount: item.ledger.ledger_type === 'GROUP' ? 4 : 1,
    createdAt: '2026-01-01',
    settlementCycle: '매월 말일 결산',
  });

  const [bookshelfViewMode, setBookshelfViewMode] = useState<'GRID' | 'LIST' | 'SHELF'>('GRID');
  const [isBookshelfExpanded, setIsBookshelfExpanded] = useState<boolean>(true);
  const [isInboundExpanded, setIsInboundExpanded] = useState<boolean>(true);
  const [isFinancialExpanded, setIsFinancialExpanded] = useState<boolean>(true);
  const [isDutyExpanded, setIsDutyExpanded] = useState<boolean>(true);
  const [isGoalExpanded, setIsGoalExpanded] = useState<boolean>(true);
  const [isGameExpanded, setIsGameExpanded] = useState<boolean>(true);
  const [isActivityExpanded, setIsActivityExpanded] = useState<boolean>(true);

  // 2. 장부 책꽂이 확장 상태
  const [extendedLedgers, setExtendedLedgers] = useState<ExtendedLedgerInfo[]>([
    {
      ledger: ledgers[0] || {
        ledger_id: 'led-group-01',
        owner_id: 'u-1001-koo',
        ledger_name: '우리집 가계부 (가족 공유)',
        ledger_type: 'GROUP',
        is_instance: false,
        role: 'OWNER',
        created_at: '2026-01-03',
      },
      budget_total: 2800000,
      spent_amount: 1940000,
      total_asset: 14500000,
      income_amount: 5200000,
      asset_transfer_amount: 1200000,
      tx_count: 42,
      last_item: '이마트 장보기 (₩148,000)',
      is_pinned: true,
      accent_color: 'indigo',
    },
    {
      ledger: ledgers[1] || {
        ledger_id: 'led-personal-01',
        owner_id: 'u-1001-koo',
        ledger_name: '내 개인 가계부 (기본)',
        ledger_type: 'PERSONAL',
        is_instance: false,
        role: 'OWNER',
        created_at: '2026-01-01',
      },
      budget_total: 900000,
      spent_amount: 430000,
      total_asset: 8200000,
      income_amount: 1500000,
      asset_transfer_amount: 350000,
      tx_count: 18,
      last_item: '스타벅스 커피 (₩5,000)',
      is_pinned: false,
      accent_color: 'emerald',
    },
    {
      ledger: ledgers[2] || {
        ledger_id: 'led-instance-01',
        owner_id: 'u-1001-koo',
        ledger_name: '2026 상반기 동창 모임 (인스턴스)',
        ledger_type: 'GROUP',
        is_instance: true,
        role: 'OWNER',
        created_at: '2026-03-01',
      },
      budget_total: 600000,
      spent_amount: 390000,
      total_asset: 210000,
      income_amount: 600000,
      asset_transfer_amount: 0,
      tx_count: 6,
      last_item: '펜션 예약금 1/N 정산',
      is_pinned: false,
      accent_color: 'purple',
    },
  ]);

  // 현재 활성 가계부 ID
  const [currentLedgerId, setCurrentLedgerId] = useState<string>(
    activeLedger?.ledger_id || ledgers[0]?.ledger_id || 'led-group-01'
  );

  const activeLedgerData =
    extendedLedgers.find((l) => l.ledger.ledger_id === currentLedgerId) || extendedLedgers[0];

  // 3. 요청된 머니 (인바운드) 상태 - 따뜻한 웜 앰버 골드 테마 적용
  const [inboundRequests, setInboundRequests] = useState<InboundRequestItem[]>([
    {
      id: 'req-01',
      requester_name: '구민우 (자녀)',
      requester_role: 'MEMBER',
      requester_avatar: '👦',
      amount: 30000,
      title: '새 학기 참고서 및 문구류 구입',
      category: '용돈청구',
      requested_at: '오늘 14:20',
      priority: 'URGENT',
      status: 'PENDING',
      memo: '수학 문제집 2권 구입했어요 영수증 첨부합니다!',
      auto_deduct_allowance: true,
      bank_name: '토스뱅크',
      account_number: '1000-2415-8891',
    },
    {
      id: 'req-02',
      requester_name: '김은지 (배우자)',
      requester_role: 'MEMBER',
      requester_avatar: '👩',
      amount: 45000,
      title: '주말 가족 캠핑 장보기 대납 정산',
      category: '가계부정산',
      requested_at: '어제 19:10',
      priority: 'NORMAL',
      status: 'PENDING',
      memo: '하나로마트에서 고기랑 채소 구매했어요.',
      auto_deduct_allowance: false,
      bank_name: '카카오뱅크',
      account_number: '3333-01-9284712',
    },
  ]);

  // 신규 정산/머니 요청 모달 상태
  const [isNewRequestModalOpen, setIsNewRequestModalOpen] = useState<boolean>(false);
  const [newRequestForm, setNewRequestForm] = useState({
    requester_name: '박준혁 (동창)',
    amount: '25000',
    title: '회식 1/N 식대 분할 정산',
    category: '모임정산',
    memo: '삼겹살 회식 1/N 요청입니다.',
    auto_deduct_allowance: false,
    bank_name: '토스뱅크',
    account_number: '1002-394-118274',
  });

  // 승인 후 송금 딥링크 & 계좌 안내 모달 상태
  const [remittanceModalData, setRemittanceModalData] = useState<{
    open: boolean;
    item?: InboundRequestItem;
    isBatch?: boolean;
    batchItems?: InboundRequestItem[];
  }>({ open: false });

  // 4. 모아당번 위젯 상태 (직교 3상태머신)
  const [dutyList, setDutyList] = useState([
    {
      id: 'duty-01',
      title: '화장실 청소 & 수건 교체',
      assigneeName: '구본영 (나)',
      assigneeAvatar: '👨',
      progressStatus: 'ASSIGNED',
      settlementStatus: 'UNSETTLED',
      evaluationStatus: 'UNVERIFIED',
      dueDate: '오늘 21:00',
      substituteRequested: false,
      isApproved: false,
    },
    {
      id: 'duty-02',
      title: '저녁 설거지 & 싱크대 정리',
      assigneeName: '구민우 (자녀)',
      assigneeAvatar: '👦',
      progressStatus: 'IN_PROGRESS',
      settlementStatus: 'UNSETTLED',
      evaluationStatus: 'UNVERIFIED',
      dueDate: '오늘 20:30',
      substituteRequested: true,
      substituteReason: '내일 시험공부로 인해 대신수행 요청',
      isApproved: false,
    },
    {
      id: 'duty-03',
      title: '재활용 분리수거 배출',
      assigneeName: '김은지 (배우자)',
      assigneeAvatar: '👩',
      progressStatus: 'ENDED',
      settlementStatus: 'SETTLED',
      evaluationStatus: 'AUTO_APPROVED',
      dueDate: '어제 완료',
      substituteRequested: false,
      isApproved: true,
    },
  ]);

  // 5. 모아목표 일상 위젯 상태
  const [familyGoalSteps, setFamilyGoalSteps] = useState<number>(8420);
  const [savingsAmount, setSavingsAmount] = useState<number>(3100000);

  // 6. 게임·정산 로그인 맞춤 프리셋 상태 & 관리 모달 (개인화 스토리지 실시간 연동)
  const [personalLadderList, setPersonalLadderList] = useState<UserLadderPreset[]>(() =>
    gamePreset.getUserPersonalLadderPresets()
  );
  const [personalRouletteList, setPersonalRouletteList] = useState<UserRoulettePreset[]>(() =>
    gamePreset.getUserPersonalRoulettePresets()
  );
  const [sysLadderRef, setSysLadderRef] = useState(() =>
    governance.listSystemLadderPresets()
  );
  const [sysRouletteRef, setSysRouletteRef] = useState(() =>
    governance.listSystemRoulettePresets()
  );

  useEffect(() => {
    const handleStorageUpdate = () => {
      setPersonalLadderList(gamePreset.getUserPersonalLadderPresets());
      setPersonalRouletteList(gamePreset.getUserPersonalRoulettePresets());
      setSysLadderRef(governance.listSystemLadderPresets());
      setSysRouletteRef(governance.listSystemRoulettePresets());
    };
    window.addEventListener('storage', handleStorageUpdate);
    return () => window.removeEventListener('storage', handleStorageUpdate);
  }, []);

  const hasPersonalGamePresets = personalLadderList.length > 0 || personalRouletteList.length > 0;

  // 동적 게임 프리셋 목록 빌드 (개인 프리셋 우선 바인딩)
  const gamePresets = useMemo<GamePreset[]>(() => {
    const list: GamePreset[] = [];

    // 1. 개인 사다리 프리셋이 있으면 우선 반영
    if (personalLadderList.length > 0) {
      const topLad = personalLadderList[0];
      list.push({
        id: topLad.id,
        type: 'LADDER',
        title: topLad.title,
        participants: Array.from({ length: topLad.playerCount }, (_, i) => `참가자 ${i + 1}`),
        options: topLad.roles.map((r) => r.label),
        description: topLad.description,
      });
    }

    // 2. 개인 룰렛 프리셋이 있으면 우선 반영
    if (personalRouletteList.length > 0) {
      const topRou = personalRouletteList[0];
      list.push({
        id: topRou.id,
        type: 'ROULETTE',
        title: topRou.title,
        participants: ['팀 전체'],
        options: topRou.items.map((it) => it.name),
        description: topRou.description,
      });
    }

    // 3. 1/N 정산 템플릿
    list.push({
      id: 'pre-03',
      type: 'SPLIT',
      title: '동창회 1/N 간편 정산',
      participants: ['본영', '준혁', '영식', '민호', '수진'],
      options: ['균등 분할', '절사 단위: 100원'],
      description: '5인 모임 정산 템플릿',
    });

    return list;
  }, [personalLadderList, personalRouletteList]);

  const [isGamePresetModalOpen, setIsGamePresetModalOpen] = useState<boolean>(false);
  const [selectedQuickPreset, setSelectedQuickPreset] = useState<GamePreset>(() => gamePresets[0]);

  // 퀵 실행 결과 모달
  const [quickLadderResult, setQuickLadderResult] = useState<{
    open: boolean;
    winner?: string;
    action?: string;
    isRolling?: boolean;
  }>({ open: false });

  const [quickRouletteResult, setQuickRouletteResult] = useState<{
    open: boolean;
    menu?: string;
    isSpinning?: boolean;
  }>({ open: false });

  // 7. 활동이력 피드 (Activity Feed) - 20건 풀 데이터 및 뷰 모드·건수 설정·페이징 상태
  const [activityFeed, setActivityFeed] = useState<ActivityItem[]>([
    {
      id: 'act-01',
      service: '가계부',
      title: '이마트 장보기 지출 기장',
      detail: '우리집 가계부 • 식비 카테고리 ₩148,000 결제 반영',
      timestamp: '10분 전',
      badgeType: 'INDIGO',
      amount: 148000,
    },
    {
      id: 'act-02',
      service: '요청머니',
      title: '구민우(자녀) 참고서 청구 접수',
      detail: '₩30,000 용돈 청구 도착 (대기 중)',
      timestamp: '35분 전',
      badgeType: 'AMBER',
      amount: 30000,
    },
    {
      id: 'act-03',
      service: '모아당번',
      title: '김은지 재활용 분리수거 완료',
      detail: '과업 자동 승인 완료 (is_fulfilled = TRUE)',
      timestamp: '2시간 전',
      badgeType: 'EMERALD',
    },
    {
      id: 'act-04',
      service: '모아목표',
      title: '가족 1만보 걷기 챌린지',
      detail: '김은지 3,200보 추가 인증 (전체 84% 달성)',
      timestamp: '3시간 전',
      badgeType: 'PURPLE',
    },
    {
      id: 'act-05',
      service: '게임정산',
      title: '동창회 펜션 사다리타기 종료',
      detail: '당첨자: 박준혁 (커피 쏘기 ☕)',
      timestamp: '어제 19:40',
      badgeType: 'ROSE',
    },
    {
      id: 'act-06',
      service: '가계부',
      title: '주유소 유류비 카드 결제',
      detail: '개인 가계부 • 교통/차량 ₩75,000 결제 반영',
      timestamp: '어제 18:20',
      badgeType: 'INDIGO',
      amount: 75000,
    },
    {
      id: 'act-07',
      service: '요청머니',
      title: '김은지 캠핑장 대납 정산 승인',
      detail: '₩45,000 송금 완료 처리',
      timestamp: '어제 15:10',
      badgeType: 'AMBER',
      amount: 45000,
    },
    {
      id: 'act-08',
      service: '모아당번',
      title: '구민우 저녁 설거지 과업 완료',
      detail: '부모 확인 후 완료 인증 완료',
      timestamp: '어제 20:50',
      badgeType: 'EMERALD',
    },
    {
      id: 'act-09',
      service: '모아목표',
      title: '가족 여름휴가 적금 목표',
      detail: '월 ₩200,000 자동 저축 달성',
      timestamp: '2일 전',
      badgeType: 'PURPLE',
      amount: 200000,
    },
    {
      id: 'act-10',
      service: '게임정산',
      title: '점심 메뉴 룰렛 돌리기 완료',
      detail: '선택 결과: 신선 샐러드 & 샌드위치 🥗',
      timestamp: '2일 전 12:30',
      badgeType: 'ROSE',
    },
    {
      id: 'act-11',
      service: '가계부',
      title: '넷플릭스 정기 구독료 결제',
      detail: '고정지출 ₩17,000 자동 기장',
      timestamp: '3일 전',
      badgeType: 'INDIGO',
      amount: 17000,
    },
    {
      id: 'act-12',
      service: '요청머니',
      title: '박준혁 회식 1/N 정산 요청 승인',
      detail: '₩25,000 계좌 송금 완료',
      timestamp: '3일 전',
      badgeType: 'AMBER',
      amount: 25000,
    },
    {
      id: 'act-13',
      service: '모아당번',
      title: '구본영 화장실 청소 & 수건 교체 완료',
      detail: '주간 정기 당번 수행 인증 완료',
      timestamp: '3일 전',
      badgeType: 'EMERALD',
    },
    {
      id: 'act-14',
      service: '모아목표',
      title: '한 달 15권 독서 챌린지',
      detail: "도서 '돈의 속성' 완독 기록 완료 📚",
      timestamp: '4일 전',
      badgeType: 'PURPLE',
    },
    {
      id: 'act-15',
      service: '게임정산',
      title: '우리 4인 가족 사다리타기 종료',
      detail: '설거지 당첨자: 구본영 🧽',
      timestamp: '4일 전',
      badgeType: 'ROSE',
    },
    {
      id: 'act-16',
      service: '가계부',
      title: '스타벅스 커피 쿠폰 차감',
      detail: '카페/간식 ₩9,200 결제 반영',
      timestamp: '5일 전',
      badgeType: 'INDIGO',
      amount: 9200,
    },
    {
      id: 'act-17',
      service: '요청머니',
      title: '구민우 학원 교재비 청구 접수',
      detail: '₩52,000 청구 접수 (승인 완료)',
      timestamp: '5일 전',
      badgeType: 'AMBER',
      amount: 52000,
    },
    {
      id: 'act-18',
      service: '모아당번',
      title: '베란다 화분 물주기 당번 완료',
      detail: '김은지 수행 완료 인증 완료 🌱',
      timestamp: '6일 전',
      badgeType: 'EMERALD',
    },
    {
      id: 'act-19',
      service: '모아목표',
      title: '비상금 500만원 모으기',
      detail: '80% 달성 축하 뱃지 획득 🏆',
      timestamp: '6일 전',
      badgeType: 'PURPLE',
    },
    {
      id: 'act-20',
      service: '게임정산',
      title: '주말 디저트 룰렛 돌리기 완료',
      detail: '선택 결과: 와플 & 아메리카노 🧇',
      timestamp: '7일 전',
      badgeType: 'ROSE',
    },
  ]);

  // 활동이력 보기 모드 ('CARD' | 'LIST')
  const [activityViewMode, setActivityViewMode] = useState<'CARD' | 'LIST'>('LIST');
  // 최근 건수 설정 (5, 10, 20)
  const [activityLimit, setActivityLimit] = useState<5 | 10 | 20>(5);
  // 페이징 현재 페이지
  const [activityPage, setActivityPage] = useState<number>(1);

  // 건수 변경 시 페이지를 1로 리셋
  const handleChangeActivityLimit = (limit: 5 | 10 | 20) => {
    setActivityLimit(limit);
    setActivityPage(1);
  };

  // 8. 빠른 모달 상태
  const setActiveQuickModal = (mode: 'MONEY' | 'DUTY' | null) => {
    if (!mode) return;
    if (onOpenQuickAction) {
      onOpenQuickAction(mode);
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('moabogo:open-quick-action', { detail: mode }));
    }
  };
  const [isNewLedgerOpen, setIsNewLedgerOpen] = useState<boolean>(false);
  const [quickNotice, setQuickNotice] = useState<string | null>(null);

  // 알림 토스트
  const showToast = (msg: string) => {
    setQuickNotice(msg);
    setTimeout(() => setQuickNotice(null), 3500);
  };

  // 가계부 핀 토글
  const togglePin = (ledgerId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExtendedLedgers((prev) =>
      prev.map((item) =>
        item.ledger.ledger_id === ledgerId
          ? { ...item, is_pinned: !item.is_pinned }
          : item
      )
    );
  };

  // 요청된 머니 단건 승인 -> 송금 딥링크 모달 오픈
  const handleInitiateApproveInbound = (item: InboundRequestItem) => {
    setRemittanceModalData({
      open: true,
      item,
      isBatch: false,
    });
  };

  // 요청된 머니 전체 일괄 승인 -> 송금 딥링크 모달 오픈
  const handleInitiateApproveAll = () => {
    const pendingList = inboundRequests.filter((r) => r.status === 'PENDING');
    if (pendingList.length === 0) return;
    setRemittanceModalData({
      open: true,
      isBatch: true,
      batchItems: pendingList,
    });
  };

  // 송금 링크 확인 후 최종 승인 완료 마감
  const handleFinalizeRemittance = () => {
    if (remittanceModalData.isBatch) {
      setInboundRequests((prev) =>
        prev.map((req) => (req.status === 'PENDING' ? { ...req, status: 'APPROVED' } : req))
      );
      setActivityFeed((prev) => [
        {
          id: `act-${Date.now()}`,
          service: '요청머니',
          title: '대기 중인 요청 머니 일괄 승인 및 송금 마감',
          detail: `${remittanceModalData.batchItems?.length || 0}건 송금 딥링크 연동 완료`,
          timestamp: '방금 전',
          badgeType: 'EMERALD',
        },
        ...prev,
      ]);
      showToast('✓ 모든 요청 머니의 승인 및 송금 마감이 완료되었습니다.');
    } else if (remittanceModalData.item) {
      const itm = remittanceModalData.item;
      setInboundRequests((prev) =>
        prev.map((req) => (req.id === itm.id ? { ...req, status: 'APPROVED' } : req))
      );
      setActivityFeed((prev) => [
        {
          id: `act-${Date.now()}`,
          service: '요청머니',
          title: `[${itm.requester_name}] ${itm.title} 송금 마감`,
          detail: `₩${itm.amount.toLocaleString()} 송금 처리 완료`,
          timestamp: '방금 전',
          badgeType: 'EMERALD',
          amount: itm.amount,
        },
        ...prev,
      ]);
      showToast(`✓ [${itm.requester_name}] ₩${itm.amount.toLocaleString()} 송금 및 승인 마감 완료!`);
    }
    setRemittanceModalData({ open: false });
  };

  // 요청된 머니 보류
  const handleRejectInbound = (id: string) => {
    setInboundRequests((prev) =>
      prev.map((req) => (req.id === id ? { ...req, status: 'REJECTED' } : req))
    );
    showToast('요청을 보류 처리했습니다.');
  };

  // 신규 요청 제출
  const handleCreateNewRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseInt(newRequestForm.amount.replace(/[^0-9]/g, '') || '0', 10);
    if (amt <= 0 || !newRequestForm.title.trim()) return;

    const newItem: InboundRequestItem = {
      id: `req-${Date.now()}`,
      requester_name: newRequestForm.requester_name,
      requester_role: 'MEMBER',
      requester_avatar: '🙋',
      amount: amt,
      title: newRequestForm.title.trim(),
      category: newRequestForm.category,
      requested_at: '방금 전',
      priority: 'NORMAL',
      status: 'PENDING',
      memo: newRequestForm.memo,
      auto_deduct_allowance: newRequestForm.auto_deduct_allowance,
      bank_name: newRequestForm.bank_name,
      account_number: newRequestForm.account_number,
    };

    setInboundRequests((prev) => [newItem, ...prev]);
    setActivityFeed((prev) => [
      {
        id: `act-${Date.now()}`,
        service: '요청머니',
        title: `새 정산·머니 요청 등록: ${newItem.title}`,
        detail: `[${newItem.requester_name}] ₩${newItem.amount.toLocaleString()} 등록됨`,
        timestamp: '방금 전',
        badgeType: 'AMBER',
        amount: newItem.amount,
      },
      ...prev,
    ]);
    setIsNewRequestModalOpen(false);
    showToast(`✓ 새로운 정산·머니 요청이 목록에 등록되었습니다.`);
  };

  // 당번 대신수행 승인
  const handleApproveDutySubstitute = (dutyId: string) => {
    setDutyList((prev) =>
      prev.map((d) =>
        d.id === dutyId
          ? {
              ...d,
              isApproved: true,
              substituteRequested: false,
              evaluationStatus: 'MANUAL_CONFIRMED',
            }
          : d
      )
    );
    showToast('✓ 자녀의 대신수행 요청을 승인했습니다.');
  };

  // 내 당번 즉시 인증/완료
  const handleCompleteMyDuty = (dutyId: string) => {
    setDutyList((prev) =>
      prev.map((d) =>
        d.id === dutyId
          ? {
              ...d,
              progressStatus: 'ENDED',
              settlementStatus: 'SETTLED',
              evaluationStatus: 'AUTO_APPROVED',
            }
          : d
      )
    );
    setActivityFeed((prev) => [
      {
        id: `act-${Date.now()}`,
        service: '모아당번',
        title: '화장실 청소 & 수건 교체 완료',
        detail: '구본영 수행 완료 (is_fulfilled = TRUE)',
        timestamp: '방금 전',
        badgeType: 'EMERALD',
      },
      ...prev,
    ]);
    showToast('✓ 오늘 화장실 청소 과업을 완료 처리했습니다!');
  };

  // 목표 1만보 오늘 체크인
  const handleCheckinSteps = () => {
    setFamilyGoalSteps(10000);
    setActivityFeed((prev) => [
      {
        id: `act-${Date.now()}`,
        service: '모아목표',
        title: '가족 1만보 걷기 100% 달성!',
        detail: '구본영 오늘 걸음수 체크인 완료 (10,000보 완주)',
        timestamp: '방금 전',
        badgeType: 'PURPLE',
      },
      ...prev,
    ]);
    showToast('🎉 오늘 10,000보 걸음수 달성 체크인 완료! 동행원 3명 모두 완료했습니다.');
  };

  // 저축 기록 +10만
  const handleAddSavings = () => {
    setSavingsAmount((prev) => prev + 100000);
    showToast('✓ 비상금 목표에 ₩100,000 저축 기록을 반영했습니다.');
  };

  // 퀵 사다리 실행
  const runQuickLadder = () => {
    setQuickLadderResult({ open: true, isRolling: true });
    setTimeout(() => {
      const candidates = selectedQuickPreset.participants.length > 0 ? selectedQuickPreset.participants : ['구본영 (나)', '김은지 (배우자)', '구민우 (자녀)', '박준혁 (동창)'];
      const actions = selectedQuickPreset.options.length > 0 ? selectedQuickPreset.options : ['커피 쏘기 ☕', '밥 사기 🍚', '정리 당번 🧹', '통과! 🎉'];
      const pickedIdx = Math.floor(Math.random() * candidates.length);
      const winner = candidates[pickedIdx];
      const action = actions[pickedIdx % actions.length];
      setQuickLadderResult({
        open: true,
        winner,
        action,
        isRolling: false,
      });
      setActivityFeed((prev) => [
        {
          id: `act-${Date.now()}`,
          service: '게임정산',
          title: `사다리타기 플레이 완료`,
          detail: `당첨자: ${winner} (${action})`,
          timestamp: '방금 전',
          badgeType: 'ROSE',
        },
        ...prev,
      ]);
    }, 1200);
  };

  // 퀵 룰렛 실행
  const runQuickRoulette = () => {
    setQuickRouletteResult({ open: true, isSpinning: true });
    setTimeout(() => {
      const menus = ['김치찌개', '수제돈까스', '신선샐러드', '따뜻한국밥', '수제버거', '알리오올리오'];
      const picked = menus[Math.floor(Math.random() * menus.length)];
      setQuickRouletteResult({
        open: true,
        menu: picked,
        isSpinning: false,
      });
      setActivityFeed((prev) => [
        {
          id: `act-${Date.now()}`,
          service: '게임정산',
          title: `점심 메뉴 룰렛 완료`,
          detail: `선택 메뉴: ${picked}`,
          timestamp: '방금 전',
          badgeType: 'ROSE',
        },
        ...prev,
      ]);
    }, 1400);
  };

  const syncDashboardToServer = (nextPreset: DashboardPreset, nextModules: ModuleConfig[]) => {
    if (dataSourceMode === 'LOCAL_ONLY' || !authRepository.getAccessToken()) return;
    void preferences
      .updateUserSettings(
        {
          dashboardPresetCode: nextPreset,
          dashboardLayoutJson: nextModules,
          version: settingsVersion,
        },
        { mode: dataSourceMode },
      )
      .then((updated) => {
        setSettingsVersion(updated.version);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 409) {
          void preferences
            .fetchUserSettings({ mode: dataSourceMode })
            .then((latest) => {
              if (latest) {
                setSettingsVersion(latest.version);
                if (latest.dashboardPresetCode) {
                  setCurrentPreset(latest.dashboardPresetCode as DashboardPreset);
                  preferences.saveDashboardPreset(latest.dashboardPresetCode as DashboardPreset);
                }
                if (Array.isArray(latest.dashboardLayoutJson) && latest.dashboardLayoutJson.length > 0) {
                  setModules(latest.dashboardLayoutJson);
                  preferences.saveDashboardModules(latest.dashboardLayoutJson);
                }
              }
              showToast('⚠ 다른 탭에서 설정이 변경되어 최신 상태로 동기화했습니다. 다시 적용해주세요.');
            })
            .catch(() => {
              showToast('대시보드 설정 버전 충돌(409)이 발생했습니다. 새로고침 후 다시 시도해주세요.');
            });
          return;
        }
        showToast(
          err instanceof Error ? `대시보드 설정 저장 오류: ${err.message}` : '설정 저장 실패',
        );
      });
  };

  // 프리셋 적용 (SSOT 동기화)
  const applyPreset = (preset: DashboardPreset) => {
    const updated = applyDashboardPreset(preset, modules);
    setCurrentPreset(preset);
    setModules(updated);
    preferences.saveDashboardPreset(preset);
    preferences.saveDashboardModules(updated);
    syncDashboardToServer(preset, updated);
    showToast(`✓ [${preset}] 대시보드 배치 프리셋이 적용되었습니다.`);
  };

  // 모듈 On/Off 토글 (SSOT 동기화)
  const toggleModule = (id: DashboardModuleId) => {
    const updated = modules.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m));
    setModules(updated);
    preferences.saveDashboardModules(updated);
    syncDashboardToServer(currentPreset, updated);
  };

  // 모듈 순서 이동 (SSOT 동기화)
  const moveModule = (idx: number, direction: 'UP' | 'DOWN') => {
    const targetIdx = direction === 'UP' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= modules.length) return;
    const copy = [...modules];
    const temp = copy[idx];
    copy[idx] = copy[targetIdx];
    copy[targetIdx] = temp;
    setModules(copy);
    preferences.saveDashboardModules(copy);
    syncDashboardToServer(currentPreset, copy);
  };

  // 모듈 사용 가능 여부 및 배치 순서 조회
  const isEnabled = (id: DashboardModuleId) => {
    return modules.find((m) => m.id === id)?.enabled ?? true;
  };

  const getModuleOrder = (id: DashboardModuleId) => {
    const idx = modules.findIndex((m) => m.id === id);
    return idx >= 0 ? idx + 1 : 99;
  };

  // 대기 중인 요청 머니 집계
  const pendingInbounds = inboundRequests.filter((r) => r.status === 'PENDING');
  const totalPendingInboundAmount = pendingInbounds.reduce((sum, r) => sum + r.amount, 0);

  // 핀 고정된 가계부 우선 정렬
  const sortedLedgers = [...extendedLedgers].sort((a, b) => {
    if (a.is_pinned === b.is_pinned) return 0;
    return a.is_pinned ? -1 : 1;
  });


  return {
    activeLedger,
    activeLedgerData,
    activityFeed,
    activityLimit,
    activityPage,
    activityViewMode,
    applyPreset,
    asLedgerBook,
    bookshelfViewMode,
    currentLedgerId,
    currentPreset,
    dutyList,
    extendedLedgers,
    familyGoalSteps,
    floatingToast,
    gamePreset,
    gamePresets,
    getModuleOrder,
    governance,
    handleAddSavings,
    handleApproveDutySubstitute,
    handleChangeActivityLimit,
    handleCheckinSteps,
    handleCompleteMyDuty,
    handleCreateNewRequest,
    handleFinalizeRemittance,
    handleInitiateApproveAll,
    handleInitiateApproveInbound,
    handleRejectInbound,
    hasPersonalGamePresets,
    inboundRequests,
    isActivityExpanded,
    isBookshelfExpanded,
    isCustomizeOpen,
    isDark,
    isDutyExpanded,
    isEnabled,
    isFinancialExpanded,
    isGameExpanded,
    isGamePresetModalOpen,
    isGoalExpanded,
    isInboundExpanded,
    isNewLedgerOpen,
    isNewRequestModalOpen,
    ledgers,
    modules,
    moveModule,
    newRequestForm,
    onNavigate,
    onOpenCommand,
    onOpenQuickAction,
    onSelectLedger,
    pendingInbounds,
    personalLadderList,
    personalRouletteList,
    preferences,
    quickLadderResult,
    quickNotice,
    quickRouletteResult,
    remittanceModalData,
    resolvedTheme,
    runQuickLadder,
    runQuickRoulette,
    savingsAmount,
    selectedQuickPreset,
    setActiveQuickModal,
    setActivityFeed,
    setActivityLimit,
    setActivityPage,
    setActivityViewMode,
    setBookshelfViewMode,
    setCurrentLedgerId,
    setCurrentPreset,
    setDutyList,
    setExtendedLedgers,
    setFamilyGoalSteps,
    setFloatingToast,
    setInboundRequests,
    setIsActivityExpanded,
    setIsBookshelfExpanded,
    setIsCustomizeOpen,
    setIsDutyExpanded,
    setIsFinancialExpanded,
    setIsGameExpanded,
    setIsGamePresetModalOpen,
    setIsGoalExpanded,
    setIsInboundExpanded,
    setIsNewLedgerOpen,
    setIsNewRequestModalOpen,
    setModules,
    setNewRequestForm,
    setPersonalLadderList,
    setPersonalRouletteList,
    setQuickLadderResult,
    setQuickNotice,
    setQuickRouletteResult,
    setRemittanceModalData,
    setSavingsAmount,
    setSelectedQuickPreset,
    setSysLadderRef,
    setSysRouletteRef,
    showToast,
    sortedLedgers,
    sysLadderRef,
    sysRouletteRef,
    toggleModule,
    togglePin,
    totalPendingInboundAmount
  };
}

export type DashboardState = ReturnType<typeof useDashboardState>;
