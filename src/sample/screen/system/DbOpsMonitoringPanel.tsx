import React, { useEffect, useState } from 'react';
import { HardDrive, ShieldCheck, History, AlertCircle, CheckCircle2, XCircle } from 'lucide-react';

interface BackupCatalogItem {
  id: number;
  env_name: string;
  backup_type: string;
  gfs_tier: string;
  storage_path: string;
  retention_lock_yn: boolean;
  expires_at: string | null;
  created_at: string;
}

interface RestoreDrillItem {
  id: number;
  backup_id: number | null;
  target_env: string;
  verified_table_cnt: number;
  checksum_match_yn: boolean;
  recovery_ms: number;
  result_status: 'PASS' | 'FAIL';
  detail_note: string | null;
  executed_at: string;
}

interface MigrationItem {
  id: number;
  version: string;
  script_type: string;
  script_name: string;
  execution_ms: number;
  success_yn: boolean;
  executed_at: string;
}

interface DbOpsOverviewResponse {
  public_table_count: number;
  db_ops_table_count: number;
  gfs_summary: Array<{ gfs_tier: string; total_count: number; locked_count: number }>;
  recent_backups: BackupCatalogItem[];
  recent_drills: RestoreDrillItem[];
  recent_migrations: MigrationItem[];
}

interface DbOpsMonitoringPanelProps {
  refreshTick?: number;
}

export const DbOpsMonitoringPanel: React.FC<DbOpsMonitoringPanelProps> = ({ refreshTick = 0 }) => {
  const [overview, setOverview] = useState<DbOpsOverviewResponse | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('불러오는 중...');
  const [isUnavailable, setIsUnavailable] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    async function loadOverview() {
      try {
        const res = await fetch('/api/v1/system/db-ops/overview');
        if (!res.ok) {
          if (!cancelled) {
            setIsUnavailable(true);
            setStatusMessage(
              res.status === 503
                ? 'DB_OPS_URL 미설정 또는 대기 상태 (503 DB_OPS_UNAVAILABLE)'
                : `조회 오류 (${res.status})`,
            );
          }
          return;
        }
        const data = (await res.json()) as DbOpsOverviewResponse;
        if (!cancelled) {
          setOverview(data);
          setIsUnavailable(false);
          setStatusMessage('실시간 연동 정상');
        }
      } catch {
        if (!cancelled) {
          setIsUnavailable(true);
          setStatusMessage('백엔드 API 연결 대기 중');
        }
      }
    }
    void loadOverview();
    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  return (
    <div className="p-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-zinc-800 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-indigo-500" />
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-zinc-100">
            pgBackRest 백업 · GFS · PITR 복구 리허설 관제 (`db_ops.*`)
          </h3>
        </div>
        <span
          className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ${
            isUnavailable
              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
              : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
          }`}
        >
          {isUnavailable ? (
            <AlertCircle className="w-3.5 h-3.5" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5" />
          )}
          <span>{statusMessage}</span>
        </span>
      </div>

      {overview ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {/* 1. 스키마 & GFS 요약 */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-zinc-800 space-y-2">
            <div className="text-xs font-bold text-slate-500 dark:text-zinc-400">
              스키마 무결성 &amp; GFS 티어
            </div>
            <div className="text-sm font-extrabold text-slate-900 dark:text-zinc-100 font-mono">
              public {overview.public_table_count} / db_ops {overview.db_ops_table_count} 테이블
            </div>
            <div className="flex flex-wrap gap-1.5">
              {overview.gfs_summary.length > 0 ? (
                overview.gfs_summary.map((tier) => (
                  <span
                    key={tier.gfs_tier}
                    className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300"
                  >
                    {tier.gfs_tier}: {tier.total_count}건 (잠금 {tier.locked_count})
                  </span>
                ))
              ) : (
                <span className="text-[11px] text-slate-400">등록된 백업 카탈로그 없음</span>
              )}
            </div>
          </div>

          {/* 2. 최근 PITR 복구 리허설 */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-zinc-800 space-y-2">
            <div className="text-xs font-bold text-slate-500 dark:text-zinc-400 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>최근 PITR 복구 리허설</span>
            </div>
            {overview.recent_drills.length > 0 ? (
              <div className="space-y-1.5">
                {overview.recent_drills.slice(0, 3).map((drill) => (
                  <div
                    key={drill.id}
                    className="flex items-center justify-between text-xs border-b border-slate-200/60 dark:border-zinc-800 pb-1 last:border-0"
                  >
                    <span className="flex items-center gap-1 font-bold">
                      {drill.result_status === 'PASS' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-500" />
                      )}
                      <span>
                        [{drill.target_env}] {drill.verified_table_cnt}tbl
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                      {drill.recovery_ms}ms
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">복구 리허설 이력이 아직 없습니다.</p>
            )}
          </div>

          {/* 3. 최근 마이그레이션 이력 */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-zinc-800 space-y-2">
            <div className="text-xs font-bold text-slate-500 dark:text-zinc-400 flex items-center gap-1">
              <History className="w-3.5 h-3.5 text-sky-500" />
              <span>최근 마이그레이션 이력</span>
            </div>
            {overview.recent_migrations.length > 0 ? (
              <div className="space-y-1.5">
                {overview.recent_migrations.slice(0, 3).map((mig) => (
                  <div
                    key={mig.id}
                    className="flex items-center justify-between text-xs border-b border-slate-200/60 dark:border-zinc-800 pb-1 last:border-0"
                  >
                    <span className="truncate font-mono text-[11px] max-w-[180px]">
                      {mig.script_type}
                      {mig.version} {mig.script_name}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                      {mig.execution_ms}ms
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">마이그레이션 이력이 없습니다.</p>
            )}
          </div>
        </div>
      ) : (
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          `DB_OPS_URL` 연결 시 pgBackRest 백업 카탈로그, GFS 만료 현황 및 PITR 복구 리허설 로그가 실시간으로 표시됩니다.
        </p>
      )}
    </div>
  );
};
