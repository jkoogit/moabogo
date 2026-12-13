import React, { useState } from 'react';
import { Eye, Lock, ShieldAlert, Sparkles, Wallet } from 'lucide-react';
import { useTheme } from '../../../context/ThemeContext';

const HONEYVIEW_SAMPLE_LEDGERS = [
  { id: 'hv-led-01', name: '내 개인 가계부 (샘플)', type: 'PERSONAL', balance: 4_292_700 },
  { id: 'hv-led-02', name: '우리집 생활비 (샘플)', type: 'GROUP', balance: 1_840_000 },
] as const;

const HONEYVIEW_SAMPLE_TRANSACTIONS = [
  {
    id: 'hv-tx-01',
    date: '2026-10-05',
    merchant: '모아카페 강남샘플점',
    category: '식음료/카페',
    type: 'EXPENSE',
    amount: 14_500,
  },
  {
    id: 'hv-tx-02',
    date: '2026-10-04',
    merchant: '모아서점 광화문샘플점',
    category: '도서/자기계발',
    type: 'EXPENSE',
    amount: 68_000,
  },
  {
    id: 'hv-tx-03',
    date: '2026-10-03',
    merchant: '모아마트 양재샘플점',
    category: '식료품/마트',
    type: 'EXPENSE',
    amount: 124_800,
  },
  {
    id: 'hv-tx-04',
    date: '2026-10-01',
    merchant: '주식회사 샘플테크',
    category: '급여/상여',
    type: 'INCOME',
    amount: 4_500_000,
  },
] as const;

const HONEYVIEW_SAMPLE_DUTIES = [
  { id: 'hv-duty-01', title: '주말 분리수거 및 배출', assignee: '가명_호스트01', status: 'COMPLETED' },
  { id: 'hv-duty-02', title: '거실 청소기 및 물걸레', assignee: '가명_자녀03', status: 'IN_PROGRESS' },
] as const;

export function SCR_HNY_01_허니뷰샌드박스() {
  const { resolvedTheme } = useTheme();
  const [selectedLedgerId, setSelectedLedgerId] = useState<string>(HONEYVIEW_SAMPLE_LEDGERS[0].id);

  const isDark = resolvedTheme === 'dark';
  const isDawn = resolvedTheme === 'dawn';

  const cardClass = isDark
    ? 'bg-zinc-900 border-zinc-800 text-zinc-100'
    : isDawn
      ? 'bg-[#f4f9ff] border-[#b8d8fb] text-[#0d2746]'
      : 'bg-white border-slate-200 text-slate-900';

  const mutedText = isDark ? 'text-zinc-400' : isDawn ? 'text-[#3a5d87]' : 'text-slate-500';

  return (
    <div className="w-full px-3 sm:px-6 py-6 space-y-5" data-testid="honeyview-sandbox-shell">
      <div
        className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
          isDark
            ? 'bg-amber-950/30 border-amber-800/60 text-amber-100'
            : 'bg-amber-50 border-amber-200 text-amber-950'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20">
                READ-ONLY SANDBOX
              </span>
              <h1 className="text-base sm:text-lg font-extrabold">
                모아보고 허니뷰 격리 미리보기 (SCR-HNY-01)
              </h1>
            </div>
            <p className="text-xs sm:text-sm opacity-85">
              실제 서비스 데이터 및 인증 세션과 100% 분리된 가명 샘플 샌드박스 공간입니다. 모든 쓰기·동기화 작업은 비활성화되어 있습니다.
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-black/5 dark:bg-white/10 shrink-0">
          <Lock className="w-3.5 h-3.5" />
          <span>실 DB 연결 차단됨</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className={`rounded-2xl border p-4 space-y-3 ${cardClass}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-indigo-500" />
              가명 가계부 목록
            </span>
            <Eye className={`w-4 h-4 ${mutedText}`} />
          </div>
          <div className="space-y-2">
            {HONEYVIEW_SAMPLE_LEDGERS.map((ledger) => {
              const active = ledger.id === selectedLedgerId;
              return (
                <button
                  key={ledger.id}
                  type="button"
                  onClick={() => setSelectedLedgerId(ledger.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors ${
                    active
                      ? 'border-indigo-500 bg-indigo-500/10'
                      : 'border-transparent bg-slate-500/5 hover:bg-slate-500/10'
                  }`}
                >
                  <div className="text-sm font-bold">{ledger.name}</div>
                  <div className={`text-xs mt-0.5 ${mutedText}`}>
                    샘플 잔액: {ledger.balance.toLocaleString('ko-KR')}원
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className={`rounded-2xl border p-4 space-y-3 md:col-span-2 ${cardClass}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">가명 거래 내역 스냅샷 (읽기 전용)</span>
            <span className={`text-[11px] ${mutedText}`}>선택 ID: {selectedLedgerId}</span>
          </div>
          <div className="divide-y divide-slate-200/60 dark:divide-zinc-800">
            {HONEYVIEW_SAMPLE_TRANSACTIONS.map((tx) => (
              <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                <div>
                  <div className="font-semibold">{tx.merchant}</div>
                  <div className={`text-xs ${mutedText}`}>
                    {tx.date} · {tx.category}
                  </div>
                </div>
                <div
                  className={`font-mono font-bold ${
                    tx.type === 'INCOME' ? 'text-emerald-600 dark:text-emerald-400' : ''
                  }`}
                >
                  {tx.type === 'INCOME' ? '+' : '-'}
                  {tx.amount.toLocaleString('ko-KR')}원
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className={`rounded-2xl border p-4 space-y-3 ${cardClass}`}>
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <Sparkles className="w-4 h-4 text-amber-500" />
          가명 모아당번 현황 (샘플)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {HONEYVIEW_SAMPLE_DUTIES.map((duty) => (
            <div
              key={duty.id}
              className="p-3 rounded-xl border border-slate-200/70 dark:border-zinc-800 flex items-center justify-between"
            >
              <div>
                <div className="text-sm font-semibold">{duty.title}</div>
                <div className={`text-xs ${mutedText}`}>담당: {duty.assignee}</div>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-500/10">
                {duty.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
