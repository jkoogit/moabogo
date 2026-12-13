import type { Pool, PoolClient } from 'pg';
import type { DecoyAuditLog } from '../decoy/decoyFixtures';
import type { DecoyQuarantineEntry } from '../auth/securityMiddleware';

async function withAdminRlsContext<T>(
  pool: Pool,
  role: 'ADMIN' | 'OPS',
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.current_user_role', $1, true)`, [role]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function persistDecoyAuditLog(pool: Pool, entry: DecoyAuditLog): Promise<void> {
  await pool.query(
    `SELECT public.fn_record_decoy_audit_log($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      entry.audit_id,
      entry.requested_at,
      entry.method,
      entry.path,
      entry.client_ip,
      entry.user_agent,
      entry.reason,
      entry.fingerprint ?? null,
      entry.trace_id ?? null,
      entry.quarantined ?? true,
    ],
  );
}

export async function upsertDecoyQuarantineInDb(
  pool: Pool,
  entry: DecoyQuarantineEntry,
): Promise<void> {
  await pool.query(
    `SELECT public.fn_upsert_decoy_quarantine($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      entry.id,
      entry.clientIp,
      entry.fingerprint,
      entry.traceId,
      entry.reason,
      entry.quarantinedAt,
      new Date(entry.expiresAt).toISOString(),
      entry.hitCount,
    ],
  );
}

export async function listDecoyAuditLogsFromDb(
  pool: Pool,
  role: 'ADMIN' | 'OPS' = 'ADMIN',
  limit = 100,
): Promise<DecoyAuditLog[]> {
  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 500);
  return withAdminRlsContext(pool, role, async (client) => {
    const res = await client.query<{
      audit_id: string;
      requested_at: Date | string;
      method: string;
      path: string;
      client_ip: string;
      user_agent: string;
      reason: string;
      fingerprint: string | null;
      trace_id: string | null;
      quarantined: boolean;
    }>(
      `SELECT audit_id, requested_at, method, path, client_ip, user_agent,
              reason, fingerprint, trace_id, quarantined
         FROM public.decoy_audit_logs
        ORDER BY requested_at DESC
        LIMIT $1`,
      [safeLimit],
    );
    return res.rows.map((row) => ({
      audit_id: row.audit_id,
      requested_at:
        row.requested_at instanceof Date ? row.requested_at.toISOString() : String(row.requested_at),
      method: row.method,
      path: row.path,
      client_ip: row.client_ip,
      user_agent: row.user_agent,
      reason: row.reason,
      fingerprint: row.fingerprint ?? undefined,
      trace_id: row.trace_id ?? undefined,
      quarantined: row.quarantined,
    }));
  });
}

export async function listActiveDecoyQuarantinesFromDb(
  pool: Pool,
  role: 'ADMIN' | 'OPS' = 'ADMIN',
): Promise<DecoyQuarantineEntry[]> {
  return withAdminRlsContext(pool, role, async (client) => {
    const res = await client.query<{
      id: string;
      client_ip: string;
      fingerprint: string;
      trace_id: string;
      reason: string;
      quarantined_at: Date | string;
      expires_at: Date | string;
      hit_count: number;
    }>(
      `SELECT id, client_ip, fingerprint, trace_id, reason,
              quarantined_at, expires_at, hit_count
         FROM public.decoy_quarantines
        WHERE released_at IS NULL
          AND expires_at > NOW()
        ORDER BY updated_at DESC
        LIMIT 200`,
    );
    return res.rows.map((row) => ({
      id: row.id,
      clientIp: row.client_ip,
      fingerprint: row.fingerprint,
      traceId: row.trace_id,
      reason: row.reason,
      quarantinedAt:
        row.quarantined_at instanceof Date
          ? row.quarantined_at.toISOString()
          : String(row.quarantined_at),
      expiresAt:
        row.expires_at instanceof Date
          ? row.expires_at.getTime()
          : new Date(row.expires_at).getTime(),
      hitCount: Number(row.hit_count),
    }));
  });
}

export async function releaseDecoyQuarantineInDb(
  pool: Pool,
  id: string,
  role: 'ADMIN' | 'OPS' = 'ADMIN',
): Promise<boolean> {
  return withAdminRlsContext(pool, role, async (client) => {
    const res = await client.query(
      `UPDATE public.decoy_quarantines
          SET released_at = NOW(), updated_at = NOW()
        WHERE id = $1
          AND released_at IS NULL`,
      [id],
    );
    return (res.rowCount ?? 0) > 0;
  });
}
