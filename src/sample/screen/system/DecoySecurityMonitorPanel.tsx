import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert, ShieldCheck, Unlock } from 'lucide-react';
import { ApiError, apiClient } from '../../../services/apiClient';

interface DecoyAuditLogItem {
  audit_id: string;
  requested_at: string;
  method: string;
  path: string;
  client_ip: string;
  user_agent: string;
  reason: string;
  trace_id?: string;
}

interface DecoyQuarantineItem {
  id: string;
  clientIp: string;
  traceId: string;
  reason: string;
  quarantinedAt: string;
  expiresAt: number;
  hitCount: number;
}

export const DecoySecurityMonitorPanel: React.FC<{
  onToast?: (msg: string) => void;
  refreshTick?: number;
}> = ({ onToast, refreshTick = 0 }) => {
  const [auditLogs, setAuditLogs] = useState<DecoyAuditLogItem[]>([]);
  const [quarantines, setQuarantines] = useState<DecoyQuarantineItem[]>([]);
  const [sourceLabel, setSourceLabel] = useState<string>('미조회');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadMonitorData = useCallback(async () => {
    setLoading(true);
    setStatusMessage(null);
    try {
      const [auditData, qData] = await Promise.all([
        apiClient.get<{ items?: DecoyAuditLogItem[]; source?: string }>(
          '/api/v1/decoy/audit-logs',
          { transformResponse: false },
        ),
        apiClient.get<{ items?: DecoyQuarantineItem[] }>('/api/v1/decoy/quarantines', {
          transformResponse: false,
        }),
      ]);

      setAuditLogs(Array.isArray(auditData.items) ? auditData.items.slice(0, 20) : []);
      if (auditData.source) setSourceLabel(auditData.source.toUpperCase());
      setQuarantines(Array.isArray(qData.items) ? qData.items : []);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setStatusMessage(
          'ADMIN 또는 OPS 권한 계정으로 로그인해야 실시간 허니뷰·트랩 관제 이력을 열람할 수 있습니다.',
        );
      } else {
        setStatusMessage('보안 관제 API 연결 중 일시적 오류가 발생했습니다.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMonitorData();
  }, [loadMonitorData, refreshTick]);

  const handleReleaseQuarantine = async (id: string) => {
    try {
      await apiClient.delete(`/api/v1/decoy/quarantines/${encodeURIComponent(id)}`);
      setQuarantines((prev) => prev.filter((item) => item.id !== id));
      onToast?.(`격리 항목(${id})이 수동 해제되었습니다.`);
    } catch {
      onToast?.('격리 해제 요청 처리에 실패했습니다.');
    }
  };

  return (
    <section
      className="mt-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#131B2E] p-4 sm:p-5 space-y-4"
      data-testid="decoy-security-monitor-panel"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-zinc-100">
            허니뷰 · 스캐너 트랩 침입 관제 ({sourceLabel})
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void loadMonitorData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>관제 로그 새로고침</span>
        </button>
      </div>

      {statusMessage && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-200">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-zinc-300">
            <span>활성 격리 목록 ({quarantines.length}건)</span>
          </div>
          {quarantines.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>현재 활성 격리 대상이 없습니다.</span>
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {quarantines.map((q) => (
                <div
                  key={q.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-bold truncate">
                      {q.clientIp} · {q.reason}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                      Trace: {q.traceId} · 누적 {q.hitCount}회
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleReleaseQuarantine(q.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-bold shrink-0 cursor-pointer hover:bg-rose-100"
                  >
                    <Unlock className="w-3 h-3" />
                    <span>해제</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-700 dark:text-zinc-300">
            최근 트랩 · 차단 감사 로그 ({auditLogs.length}건)
          </div>
          {auditLogs.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400">
              기록된 트랩·격리 감사 로그가 없습니다.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
              {auditLogs.map((log) => (
                <div
                  key={log.audit_id}
                  className="p-2.5 rounded-xl border border-slate-200/80 dark:border-zinc-800 text-xs flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-semibold truncate">
                      [{log.method}] {log.path}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                      {log.client_ip} · {log.reason}
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    {log.requested_at.slice(11, 19)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
