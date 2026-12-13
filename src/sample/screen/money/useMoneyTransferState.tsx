import React, { useEffect, useState, useMemo } from 'react';
import { useRepositories } from '../../../app/RepositoryContext';
import {
  ElmTyp01,
  ElmInp01,
  ElmSel01,
  ElmFlt01,
  ElmStt01,
  ElmChk01,
  ElmBsh01,
} from '../../../shared/ui';
import {
  Coins,
  Send,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Plus,
  ExternalLink,
  RotateCcw,
  AlertCircle,
  X,
  CreditCard,
  ChevronLeft,
  ArrowUpRight,
  ArrowDownLeft,
  PieChart,
  User,
  Sparkles,
  TrendingUp,
  Receipt,
  Wallet,
  Check,
  Smartphone,
  BookOpen,
  HelpCircle,
} from 'lucide-react';

// 가계부 메타데이터 인터페이스

import {
  AVAILABLE_LEDGERS,
  type LedgerRef,
  type RepaymentRecord,
  type DemandedMoneyItem,
  type LoanMoneyItem,
} from '../SCR_MON_01_모아머니이동관리';

export function useMoneyTransferState() {
  const {
    dataSourceMode,
    repositories: { finance },
  } = useRepositories();

  // 1. 탭 및 가계부·구성원·상태 필터
  const [viewMode, setViewMode] = useState<'OVERVIEW' | 'URGENT_REQUEST' | 'LOAN_REQUEST'>('OVERVIEW');
  const [selectedLedgerId, setSelectedLedgerId] = useState<string>('ALL');
  const [memberFilter, setMemberFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED'>('ALL');

  // 2. 모달 및 바텀시트 상태
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [repayModalItem, setRepayModalItem] = useState<LoanMoneyItem | null>(null);
  const [partialRepayAmount, setPartialRepayAmount] = useState<string>('');
  const [feedbackNotice, setFeedbackNotice] = useState<{ message: string; isTransfer: boolean } | null>(null);

  // 3. 딥링크 모의 모달 (지급 시 출금 가계부 지정 state 포함)
  const [deepLinkModal, setDeepLinkModal] = useState<{
    platform: 'TOSS' | 'KAKAO';
    item: DemandedMoneyItem;
    selectedPayoutLedgerId: string; // 지급 시 부모/관리자가 확정할 출금 가계부
  } | null>(null);

  // 4. 새 요청 등록 폼 상태 (요청자는 가계부를 몰라도 됨 - 순수 요청 정보만)
  const [reqMember, setReqMember] = useState('구민우(자녀)');
  const [reqAmount, setReqAmount] = useState('30000');
  const [reqReason, setReqReason] = useState('중간고사 수학 문제집 구입');
  const [reqCategory, setReqCategory] = useState('학용품/교재');
  const [deductFromAllowance, setDeductFromAllowance] = useState(true);

  // 5. 요구머니(Demanded Money) Mock 데이터 (지급 전에는 ledgerId가 미지정일 수 있음)
  const [demandedList, setDemandedList] = useState<DemandedMoneyItem[]>([
    {
      id: 'd1',
      // 아직 미지급 상태: 요청자는 가계부를 지정하지 않음
      requester: '구민우(자녀)',
      amount: 30000,
      reason: '중간고사 대비 수학 교재 및 독서실 이용권',
      deductAllowance: true,
      status: 'APPROVED',
      date: '2026-10-06',
      category: '학용품/교재',
    },
    {
      id: 'd2',
      // 이미 지급된 항목: 지급 시 '우리집 생활비 가계부'로 확정됨
      ledgerId: 'led-family',
      ledgerName: '우리집 생활비 가계부',
      requester: '구민우(자녀)',
      amount: 15000,
      reason: '준비물 아크릴 물감 세트 구매',
      deductAllowance: false,
      status: 'PAID',
      date: '2026-10-04',
      category: '학용품/교재',
    },
    {
      id: 'd3',
      requester: '이서영(배우자)',
      amount: 55000,
      reason: '가족 주말 생필품 장보기 부족분 지원',
      deductAllowance: false,
      status: 'APPROVED',
      date: '2026-10-08',
      category: '생활비',
    },
    {
      id: 'd4',
      ledgerId: 'led-vacation',
      ledgerName: '2026 가족 제주여행',
      requester: '구민우(자녀)',
      amount: 25000,
      reason: '제주도 기념품(돌하르방 열쇠고리) 구입비',
      deductAllowance: false,
      status: 'PAID',
      date: '2026-10-10',
      category: '여행경비',
    },
  ]);

  // 6. 요청머니(Loan Money) Mock 데이터 (이미 지급 완료된 대여금은 가계부 확정 상태)
  const [loanList, setLoanList] = useState<LoanMoneyItem[]>([
    {
      id: 'l1',
      ledgerId: 'led-vacation',
      ledgerName: '2026 가족 제주여행',
      debtor: '박준혁(동창)',
      amount: 300000,
      repaid: 150000,
      remaining: 150000,
      dueDate: '2026-11-15',
      status: 'PARTIAL_PAID',
      type: '여행 분담금 분납 상환',
      history: [
        { id: 'h1', date: '2026-10-01', amount: 100000, method: '계좌이체' },
        { id: 'h2', date: '2026-10-15', amount: 50000, method: '현금상환' },
      ],
    },
    {
      id: 'l2',
      ledgerId: 'led-family',
      ledgerName: '우리집 생활비 가계부',
      debtor: '구민우(자녀)',
      amount: 50000,
      repaid: 0,
      remaining: 50000,
      dueDate: '2026-10-25',
      status: 'PENDING',
      type: '다음달 정기용돈 자동 차감 상환',
      history: [],
    },
    {
      id: 'l3',
      ledgerId: 'led-family',
      ledgerName: '우리집 생활비 가계부',
      debtor: '구민우(자녀)',
      amount: 20000,
      repaid: 20000,
      remaining: 0,
      dueDate: '2026-09-30',
      status: 'COMPLETED',
      type: '용돈 선지급 상환 완료',
      history: [
        { id: 'h3', date: '2026-09-30', amount: 20000, method: '정기용돈차감' },
      ],
    },
  ]);

  // 알림 토스트 헬퍼
  const showNotice = (message: string, isTransfer = false) => {
    setFeedbackNotice({ message, isTransfer });
    setTimeout(() => setFeedbackNotice(null), 4500);
  };

  // 선택된 가계부에 따른 구성원 목록 산출
  const availableMembers = useMemo(() => {
    if (selectedLedgerId === 'ALL') {
      const set = new Set<string>();
      AVAILABLE_LEDGERS.forEach((l) => l.members.forEach((m) => set.add(m)));
      return Array.from(set);
    }
    const target = AVAILABLE_LEDGERS.find((l) => l.id === selectedLedgerId);
    return target ? target.members : [];
  }, [selectedLedgerId]);

  // 가계부 변경 시 구성원 필터 초기화
  // 6.1 실 DB API 동기화 (API_ONLY / API_WITH_LOCAL_FALLBACK)
  useEffect(() => {
    if (dataSourceMode === 'LOCAL_ONLY') return;
    let active = true;
    Promise.all([
      finance.listAllowances<Record<string, unknown>>({ mode: dataSourceMode }),
      finance.listLoans<Record<string, unknown>>({ mode: dataSourceMode }),
    ])
      .then(([allowances, loans]) => {
        if (!active) return;
        if (dataSourceMode === 'API_ONLY' || allowances.length > 0) {
          setDemandedList(
            allowances.map((a, idx) => ({
              id: String(a.allowanceId ?? a.allowance_id ?? a.id ?? `a-${idx}`),
              requester: String(a.requesterName ?? a.requester_name ?? '구성원'),
              amount: Number(a.amount ?? 0),
              reason: String(a.reason ?? ''),
              deductAllowance: true,
              status:
                String(a.statusCode ?? a.status_code ?? 'PENDING') === 'PAID'
                  ? 'PAID'
                  : 'APPROVED',
              date: String(a.createdAt ?? a.created_at ?? '').slice(0, 10) || '2026-12-08',
              category: '용돈/요구머니',
              ledgerId: (a.ledgerId ?? a.ledger_id) as string | undefined,
            }))
          );
        }
        if (dataSourceMode === 'API_ONLY' || loans.length > 0) {
          setLoanList(
            loans.map((l, idx) => {
              const total = Number(l.principalAmount ?? l.principal_amount ?? l.amount ?? 0);
              const remaining = Number(l.remainingAmount ?? l.remaining_amount ?? total);
              const repaid = Math.max(0, total - remaining);
              const rawStatus = String(l.statusCode ?? l.status_code ?? 'ACTIVE');
              return {
                id: String(l.loanId ?? l.loan_id ?? l.id ?? `l-${idx}`),
                ledgerId: String(l.ledgerId ?? l.ledger_id ?? 'led-family'),
                ledgerName: String(l.ledgerName ?? '우리집 생활비 가계부'),
                debtor: String(l.borrowerName ?? l.borrower_name ?? '차용인'),
                amount: total,
                repaid,
                remaining,
                dueDate: String(l.dueDate ?? l.due_date ?? '').slice(0, 10) || '2026-12-31',
                status:
                  rawStatus === 'REPAID' || remaining === 0
                    ? 'COMPLETED'
                    : repaid > 0
                    ? 'PARTIAL_PAID'
                    : 'PENDING',
                type: String(l.note ?? '모아빌림 차용'),
                history: [],
              };
            })
          );
        }
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : '모아머니 데이터를 불러오지 못했습니다.';
        showNotice(`⚠️ ${msg}`);
      });
    return () => {
      active = false;
    };
  }, [dataSourceMode, finance]);

  const handleSelectLedger = (ledgerId: string) => {
    setSelectedLedgerId(ledgerId);
    setMemberFilter('ALL');
  };

  // 7. 대차대조표 집계 계산 (미지정 요구머니는 '전체' 또는 활성 집계에 포함)
  const balanceSheet = useMemo(() => {
    const targetDemands = demandedList.filter((d) => {
      // 가계부 필터: 'ALL'이거나, 항목의 가계부와 일치하거나, 미지정(지급대기)인 경우 가계부 전체에 노출
      const matchLedger =
        selectedLedgerId === 'ALL' || !d.ledgerId || d.ledgerId === selectedLedgerId;
      const matchMember = memberFilter === 'ALL' || d.requester === memberFilter;
      return matchLedger && matchMember;
    });

    const targetLoans = loanList.filter((l) => {
      const matchLedger = selectedLedgerId === 'ALL' || l.ledgerId === selectedLedgerId;
      const matchMember = memberFilter === 'ALL' || l.debtor === memberFilter;
      return matchLedger && matchMember;
    });

    const totalDemanded = targetDemands.reduce((sum, d) => sum + d.amount, 0);
    const pendingDemanded = targetDemands
      .filter((d) => d.status === 'APPROVED')
      .reduce((sum, d) => sum + d.amount, 0);

    const totalLoanPrincipal = targetLoans.reduce((sum, l) => sum + l.amount, 0);
    const totalLoanRepaid = targetLoans.reduce((sum, l) => sum + l.repaid, 0);
    const totalLoanRemaining = targetLoans.reduce((sum, l) => sum + l.remaining, 0);

    const repaymentRate =
      totalLoanPrincipal > 0 ? Math.round((totalLoanRepaid / totalLoanPrincipal) * 100) : 100;

    return {
      totalDemanded,
      pendingDemanded,
      totalLoanPrincipal,
      totalLoanRepaid,
      totalLoanRemaining,
      repaymentRate,
      activeDemandsCount: targetDemands.filter((d) => d.status === 'APPROVED').length,
      activeLoansCount: targetLoans.filter((l) => l.remaining > 0).length,
    };
  }, [demandedList, loanList, selectedLedgerId, memberFilter]);

  // 필터링된 요구머니 목록
  const filteredDemanded = useMemo(() => {
    return demandedList.filter((item) => {
      // 미확정(지급대기) 요구는 전체 가계부 및 주 가계부 모두에서 처리 가능하도록 매칭
      const matchLedger =
        selectedLedgerId === 'ALL' || !item.ledgerId || item.ledgerId === selectedLedgerId;
      const matchMember = memberFilter === 'ALL' || item.requester === memberFilter;
      const matchStatus =
        statusFilter === 'ALL'
          ? true
          : statusFilter === 'PENDING'
          ? item.status === 'APPROVED'
          : item.status === 'PAID';
      return matchLedger && matchMember && matchStatus;
    });
  }, [demandedList, selectedLedgerId, memberFilter, statusFilter]);

  // 필터링된 요청머니 목록
  const filteredLoans = useMemo(() => {
    return loanList.filter((item) => {
      const matchLedger = selectedLedgerId === 'ALL' || item.ledgerId === selectedLedgerId;
      const matchMember = memberFilter === 'ALL' || item.debtor === memberFilter;
      const matchStatus =
        statusFilter === 'ALL'
          ? true
          : statusFilter === 'PENDING'
          ? item.remaining > 0
          : item.remaining === 0;
      return matchLedger && matchMember && matchStatus;
    });
  }, [loanList, selectedLedgerId, memberFilter, statusFilter]);

  // 8. 1초 송금 딥링크 모달 열기 (기본 출금 가계부 바인딩)
  const handleOpenDeepLink = (item: DemandedMoneyItem, platform: 'TOSS' | 'KAKAO') => {
    // 이미 지정된 가계부가 있으면 그것을 기본값으로, 없으면 현재 선택된 가계부 또는 주 생활비 가계부 선택
    const defaultLedgerId = item.ledgerId || (selectedLedgerId !== 'ALL' ? selectedLedgerId : 'led-family');
    setDeepLinkModal({
      platform,
      item,
      selectedPayoutLedgerId: defaultLedgerId,
    });
  };

  // 지급 실행 시 출금 가계부 최종 확정 & TRANSFER 기장!
  const handleConfirmTransfer = async () => {
    if (!deepLinkModal) return;
    const { item, platform, selectedPayoutLedgerId } = deepLinkModal;

    if (dataSourceMode !== 'LOCAL_ONLY') {
      try {
        await finance.payAllowance(item.id, platform, { mode: dataSourceMode });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '지급 처리 중 오류가 발생했습니다.';
        showNotice(`⚠️ ${msg}`);
        return;
      }
    }

    const chosenLedger = AVAILABLE_LEDGERS.find((l) => l.id === selectedPayoutLedgerId);
    const ledgerName = chosenLedger ? chosenLedger.name : '우리집 생활비 가계부';

    // 요구머니 지급 완료 처리 & 지급자가 선택한 가계부로 확정 귀속!
    setDemandedList((prev) =>
      prev.map((d) =>
        d.id === item.id
          ? {
              ...d,
              status: 'PAID',
              ledgerId: selectedPayoutLedgerId,
              ledgerName: ledgerName,
            }
          : d
      )
    );

    // 용돈 차감 옵션인 경우, 지급자가 선택한 가계부의 요청머니(Loan) 리스트에 상환 항목 자동 연계!
    if (item.deductAllowance) {
      const newLoanEntry: LoanMoneyItem = {
        id: `l${Date.now()}`,
        ledgerId: selectedPayoutLedgerId,
        ledgerName: ledgerName,
        debtor: item.requester,
        amount: item.amount,
        repaid: 0,
        remaining: item.amount,
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        status: 'PENDING',
        type: '익월 용돈 자동 차감 상환',
        history: [],
      };
      setLoanList((prev) => [newLoanEntry, ...prev]);
    }

    const platName = platform === 'TOSS' ? '토스 간편이체' : '카카오페이 송금';
    showNotice(
      `✓ [${platName} 완료] [${ledgerName}] 출금 주머니에서 ₩${item.amount.toLocaleString()}원이 지급되었으며, 가계부 내부 이동(TRANSFER)으로 자동 기장되었습니다.`,
      true
    );
    setDeepLinkModal(null);
  };

  // 9. 부분 분할 상환 처리
  const handleOpenRepayModal = (item: LoanMoneyItem) => {
    setRepayModalItem(item);
    setPartialRepayAmount(String(item.remaining));
  };

  const handleExecuteRepay = async () => {
    if (!repayModalItem) return;
    const payNum = Number(partialRepayAmount);
    if (!payNum || payNum <= 0) return;

    const actualPay = Math.min(payNum, repayModalItem.remaining);
    if (dataSourceMode !== 'LOCAL_ONLY') {
      try {
        await finance.repayLoan(
          repayModalItem.id,
          { amount: actualPay, note: '분할 상환 접수' },
          { mode: dataSourceMode }
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : '상환 처리 중 오류가 발생했습니다.';
        showNotice(`⚠️ ${msg}`);
        return;
      }
    }
    const nextRepaid = repayModalItem.repaid + actualPay;
    const nextRemaining = repayModalItem.remaining - actualPay;
    const nextStatus = nextRemaining === 0 ? 'COMPLETED' : 'PARTIAL_PAID';

    const newRecord: RepaymentRecord = {
      id: `h${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      amount: actualPay,
      method: '분할 상환 접수',
    };

    setLoanList((prev) =>
      prev.map((l) =>
        l.id === repayModalItem.id
          ? {
              ...l,
              repaid: nextRepaid,
              remaining: nextRemaining,
              status: nextStatus,
              history: [newRecord, ...l.history],
            }
          : l
      )
    );

    showNotice(
      `✓ [${repayModalItem.ledgerName}] ${repayModalItem.debtor}님의 상환금 ₩${actualPay.toLocaleString()}원이 정상 접수되었습니다. (잔여: ₩${nextRemaining.toLocaleString()}원)`,
      true
    );
    setRepayModalItem(null);
  };

  // 10. 새 머니 요청 등록 (요청자는 주머니를 몰라도 됨! 순수 요청 정보만 등록)
  const handleSubmitNewRequest = async () => {
    const num = Number(reqAmount);
    if (!num || num <= 0) return;

    let createdId = `d${Date.now()}`;
    if (dataSourceMode !== 'LOCAL_ONLY') {
      try {
        const res = await finance.requestAllowance(
          {
            amount: num,
            reason: reqReason || '일반 자금 지원 요청',
            requesterName: reqMember,
          },
          { mode: dataSourceMode }
        );
        if (res?.allowanceId || res?.allowance_id) {
          createdId = String(res.allowanceId ?? res.allowance_id);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '용돈 요청 등록 중 오류가 발생했습니다.';
        showNotice(`⚠️ ${msg}`);
        return;
      }
    }

    const newEntry: DemandedMoneyItem = {
      id: createdId,
      // ledgerId는 미지정 상태: 지급 시 부모/관리자가 출금할 가계부 지정
      requester: reqMember,
      amount: num,
      reason: reqReason || '일반 자금 지원 요청',
      deductAllowance: deductFromAllowance,
      status: 'APPROVED',
      date: new Date().toISOString().slice(0, 10),
      category: reqCategory,
    };

    setDemandedList((prev) => [newEntry, ...prev]);
    setRequestModalOpen(false);
    showNotice(`✓ ₩${num.toLocaleString()}원 머니 요청서가 등록되었습니다. (출금 가계부는 지급 시 부모님이 지정합니다.)`);
  };

  // 가계부 배지 반환 헬퍼 (미지정 시 유연한 배지)
  const getLedgerBadge = (ledgerId?: string) => {
    if (!ledgerId) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
          <span>⏳</span>
          <span>출금 가계부: 지급 시 결정</span>
        </span>
      );
    }
    const l = AVAILABLE_LEDGERS.find((item) => item.id === ledgerId);
    if (!l) return null;
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border ${l.badgeColor}`}>
        <span>{l.icon}</span>
        <span>{l.name}</span>
      </span>
    );
  };


  return {
    availableMembers,
    balanceSheet,
    deductFromAllowance,
    deepLinkModal,
    demandedList,
    feedbackNotice,
    filteredDemanded,
    filteredLoans,
    getLedgerBadge,
    handleConfirmTransfer,
    handleExecuteRepay,
    handleOpenDeepLink,
    handleOpenRepayModal,
    handleSelectLedger,
    handleSubmitNewRequest,
    loanList,
    memberFilter,
    partialRepayAmount,
    repayModalItem,
    reqAmount,
    reqCategory,
    reqMember,
    reqReason,
    requestModalOpen,
    selectedLedgerId,
    setDeductFromAllowance,
    setDeepLinkModal,
    setDemandedList,
    setFeedbackNotice,
    setLoanList,
    setMemberFilter,
    setPartialRepayAmount,
    setRepayModalItem,
    setReqAmount,
    setReqCategory,
    setReqMember,
    setReqReason,
    setRequestModalOpen,
    setSelectedLedgerId,
    setStatusFilter,
    setViewMode,
    showNotice,
    statusFilter,
    viewMode
  };
}

export type MoneyTransferState = ReturnType<typeof useMoneyTransferState>;
