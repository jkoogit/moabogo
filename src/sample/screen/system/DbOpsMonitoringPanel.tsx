import React, { useEffect, useState } from 'react';
import {
  HardDrive,
  ShieldCheck,
  History,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Lock,
  FileCode2,
  BookmarkCheck,
} from 'lucide-react';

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
  executed_by?: string;
  executed_at: string;
}

interface MigrationItem {
  id: number;
  version: string;
  script_type: string;
  script_name: string;
  description?: string;
  executed_by?: string;
  execution_ms: number;
  success_yn: boolean;
  executed_at: string;
}

interface DdlAuditItem {
  id: number;
  command_tag: string;
  object_type: string | null;
  schema_name: string | null;
  object_identity: string | null;
  application_name: string | null;
  executed_by: string;
  executed_at: string;
}

interface CheckpointItem {
  id: number;
  milestone_tag: string;
  base_version: string;
  dump_path: string;
  retention_lock_yn: boolean;
  created_by: string;
  created_at: string;
}

interface DbOpsOverviewResponse {
  public_table_count: number;
  db_ops_table_count: number;
  gfs_summary: Array<{ gfs_tier: string; total_count: number; locked_count: number }>;
  recent_backups: BackupCatalogItem[];
  recent_drills: RestoreDrillItem[];
  recent_migrations: MigrationItem[];
}

type DetailTabId = 'SUMMARY' | 'BACKUPS' | 'DRILLS' | 'MIGRATIONS' | 'DDL_AUDITS' | 'CHECKPOINTS';
type EnvFilter = 'ALL' | 'dev' | 'stg' | 'prd';

interface DbOpsMonitoringPanelProps {
  refreshTick?: number;
}

export const DbOpsMonitoringPanel: React.FC<DbOpsMonitoringPanelProps> = ({ refreshTick = 0 }) => {
  const [overview, setOverview] = useState<DbOpsOverviewResponse | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('불러오는 중...');
  const [isUnavailable, setIsUnavailable] = useState<boolean>(false);

  const [detailTab, setDetailTab] = useState<DetailTabId>('SUMMARY');
  const [envFilter, setEnvFilter] = useState<EnvFilter>('ALL');
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [backups, setBackups] = useState<BackupCatalogItem[]>([]);
  const [drills, setDrills] = useState<RestoreDrillItem[]>([]);
  const [migrations, setMigrations] = useState<MigrationItem[]>([]);
  const [ddlAudits, setDdlAudits] = useState<DdlAuditItem[]>([]);
  const [checkpoints, setCheckpoints] = useState<CheckpointItem[]>([]);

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

  useEffect(() => {
    if (isUnavailable || detailTab === 'SUMMARY') {
      return;
    }
    const targetTab: Exclude<DetailTabId, 'SUMMARY'> = detailTab;
    let cancelled = false;
    async function loadDetail() {
      setDetailLoading(true);
      const envQuery = envFilter !== 'ALL' ? `&env=${envFilter}` : '';
      const endpointMap: Record<Exclude<DetailTabId, 'SUMMARY'>, string> = {
        BACKUPS: `/api/v1/system/db-ops/backups?limit=20${envQuery}`,
        DRILLS: `/api/v1/system/db-ops/restore-drills?limit=20${envQuery}`,
        MIGRATIONS: '/api/v1/system/db-ops/migrations?limit=20',
        DDL_AUDITS: '/api/v1/system/db-ops/ddl-audits?limit=20',
        CHECKPOINTS: '/api/v1/system/db-ops/checkpoints?limit=20',
      };
      try {
        const res = await fetch(endpointMap[targetTab]);
        if (!res.ok || cancelled) return;
        const payload = (await res.json()) as { items?: unknown[] };
        const items = Array.isArray(payload.items) ? payload.items : [];
        if (cancelled) return;
        if (targetTab === 'BACKUPS') setBackups(items as BackupCatalogItem[]);
        else if (targetTab === 'DRILLS') setDrills(items as RestoreDrillItem[]);
        else if (targetTab === 'MIGRATIONS') setMigrations(items as MigrationItem[]);
        else if (targetTab === 'DDL_AUDITS') setDdlAudits(items as DdlAuditItem[]);
        else if (targetTab === 'CHECKPOINTS') setCheckpoints(items as CheckpointItem[]);
      } catch {
        // Keep previous state on transient network errors
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    }
    void loadDetail();
    return () => {
      cancelled = true;
    };
  }, [detailTab, envFilter, isUnavailable, refreshTick]);

  const tabOptions: Array<{ id: DetailTabId; label: string }> = [
    { id: 'SUMMARY', label: '통합 요약' },
    { id: 'BACKUPS', label: '백업 카탈로그' },
    { id: 'DRILLS', label: '복구 리허설' },
    { id: 'MIGRATIONS', label: '마이그레이션' },
    { id: 'DDL_AUDITS', label: 'DDL 감사로그' },
    { id: 'CHECKPOINTS', label: '체크포인트' },
  ];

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
          className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ${isUnavailable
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
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-zinc-800 pb-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {tabOptions.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDetailTab(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${detailTab === tab.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {(detailTab === 'BACKUPS' || detailTab === 'DRILLS') && (
              <div className="flex items-center gap-1">
                {(['ALL', 'dev', 'stg', 'prd'] as const).map((env) => (
                  <button
                    key={env}
                    type="button"
                    onClick={() => setEnvFilter(env)}
                    className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${envFilter === env
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
                      }`}
                  >
                    {env}
                  </button>
                ))}
              </div>
            )}
          </div>

          {detailTab === 'SUMMARY' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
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
          )}

          {detailTab !== 'SUMMARY' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-zinc-800">
              {detailLoading ? (
                <p className="p-4 text-xs text-slate-500">세부 이력을 조회하는 중...</p>
              ) : detailTab === 'BACKUPS' ? (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0B0F17] text-slate-500 dark:text-zinc-400">
                    <tr>
                      <th className="px-3 py-2">환경</th>
                      <th className="px-3 py-2">유형</th>
                      <th className="px-3 py-2">GFS</th>
                      <th className="px-3 py-2">저장 경로</th>
                      <th className="px-3 py-2">잠금</th>
                      <th className="px-3 py-2">만료일</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                    {backups.length > 0 ? (
                      backups.map((row) => (
                        <tr key={row.id}>
                          <td className="px-3 py-2 font-mono font-bold">{row.env_name}</td>
                          <td className="px-3 py-2 font-mono">{row.backup_type}</td>
                          <td className="px-3 py-2">{row.gfs_tier}</td>
                          <td className="px-3 py-2 font-mono truncate max-w-[240px]">
                            {row.storage_path}
                          </td>
                          <td className="px-3 py-2">
                            {row.retention_lock_yn ? (
                              <span className="inline-flex items-center gap-1 text-amber-600 font-bold">
                                <Lock className="w-3 h-3" /> 잠금
                              </span>
                            ) : (
                              '일반'
                            )}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px]">
                            {row.expires_at ? row.expires_at.slice(0, 10) : '-'}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="px-3 py-4 text-center text-slate-400">
                          조회된 백업 카탈로그가 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              ) : detailTab === 'DRILLS' ? (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0B0F17] text-slate-500 dark:text-zinc-400">
                    <tr>
                      <th className="px-3 py-2">환경</th>
                      <th className="px-3 py-2">결과</th>
                      <th className="px-3 py-2">테이블</th>
                      <th className="px-3 py-2">소요(ms)</th>
                      <th className="px-3 py-2">상세 비고</th>
                      <th className="px-3 py-2">실행일시</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                    {drills.length > 0 ? (
                      drills.map((row) => (
                        <tr key={row.id}>
                          <td className="px-3 py-2 font-mono font-bold">{row.target_env}</td>
                          <td className="px-3 py-2 font-bold">
                            <span
                              className={
                                row.result_status === 'PASS' ? 'text-emerald-600' : 'text-rose-600'
                              }
                            >
                              {row.result_status}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono">{row.verified_table_cnt}</td>
                          <td className="px-3 py-2 font-mono">{row.recovery_ms}</td>
                          <td className="px-3 py-2 truncate max-w-[240px]">
                            {row.detail_note ?? '-'}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px]">
                            {row.executed_at.slice(0, 19)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="px-3 py-4 text-center text-slate-400">
                          복구 리허설 이력이 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              ) : detailTab === 'MIGRATIONS' ? (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0B0F17] text-slate-500 dark:text-zinc-400">
                    <tr>
                      <th className="px-3 py-2">버전</th>
                      <th className="px-3 py-2">스크립트</th>
                      <th className="px-3 py-2">실행자</th>
                      <th className="px-3 py-2">소요(ms)</th>
                      <th className="px-3 py-2">상태</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                    {migrations.length > 0 ? (
                      migrations.map((row) => (
                        <tr key={row.id}>
                          <td className="px-3 py-2 font-mono font-bold">
                            {row.script_type}
                            {row.version}
                          </td>
                          <td className="px-3 py-2 font-mono">{row.script_name}</td>
                          <td className="px-3 py-2 font-mono">{row.executed_by ?? '-'}</td>
                          <td className="px-3 py-2 font-mono">{row.execution_ms}</td>
                          <td className="px-3 py-2">
                            {row.success_yn ? (
                              <span className="text-emerald-600 font-bold">SUCCESS</span>
                            ) : (
                              <span className="text-rose-600 font-bold">FAIL</span>
                            )}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="px-3 py-4 text-center text-slate-400">
                          마이그레이션 이력이 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              ) : detailTab === 'DDL_AUDITS' ? (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0B0F17] text-slate-500 dark:text-zinc-400">
                    <tr>
                      <th className="px-3 py-2">명령</th>
                      <th className="px-3 py-2">대상 객체</th>
                      <th className="px-3 py-2">앱 채널</th>
                      <th className="px-3 py-2">실행자</th>
                      <th className="px-3 py-2">시각</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                    {ddlAudits.length > 0 ? (
                      ddlAudits.map((row) => (
                        <tr key={row.id}>
                          <td className="px-3 py-2 font-mono font-bold flex items-center gap-1">
                            <FileCode2 className="w-3 h-3 text-sky-500" />
                            <span>{row.command_tag}</span>
                          </td>
                          <td className="px-3 py-2 font-mono truncate max-w-[220px]">
                            {row.object_identity ?? '-'}
                          </td>
                          <td className="px-3 py-2 font-mono">{row.application_name ?? '-'}</td>
                          <td className="px-3 py-2 font-mono">{row.executed_by}</td>
                          <td className="px-3 py-2 font-mono text-[11px]">
                            {row.executed_at.slice(0, 19)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="px-3 py-4 text-center text-slate-400">
                          DDL 감사 로그가 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0B0F17] text-slate-500 dark:text-zinc-400">
                    <tr>
                      <th className="px-3 py-2">태그</th>
                      <th className="px-3 py-2">기준 버전</th>
                      <th className="px-3 py-2">덤프 경로</th>
                      <th className="px-3 py-2">잠금</th>
                      <th className="px-3 py-2">생성자</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                    {checkpoints.length > 0 ? (
                      checkpoints.map((row) => (
                        <tr key={row.id}>
                          <td className="px-3 py-2 font-mono font-bold flex items-center gap-1">
                            <BookmarkCheck className="w-3 h-3 text-indigo-500" />
                            <span>{row.milestone_tag}</span>
                          </td>
                          <td className="px-3 py-2 font-mono">{row.base_version}</td>
                          <td className="px-3 py-2 font-mono truncate max-w-[240px]">
                            {row.dump_path}
                          </td>
                          <td className="px-3 py-2">
                            {row.retention_lock_yn ? '잠금' : '일반'}
                          </td>
                          <td className="px-3 py-2 font-mono">{row.created_by}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="px-3 py-4 text-center text-slate-400">
                          등록된 체크포인트 스냅샷이 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </>
      ) : (
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          `DB_OPS_URL` 연결 시 pgBackRest 백업 카탈로그, GFS 만료 현황 및 PITR 복구 리허설 로그가 실시간으로 표시됩니다.
        </p>
      )}
    </div>
  );
};
