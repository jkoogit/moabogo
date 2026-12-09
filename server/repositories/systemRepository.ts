import type { QueryExecutor } from '../db/repository';

export interface SysCodeGroupRow {
  group_code: string;
  group_name: string;
  domain_scope_code: string;
  description_text: string | null;
  is_system_readonly_yn: boolean;
  use_yn: boolean;
  version: number;
}

export interface SysCodeDetailRow {
  detail_code_id: string;
  group_code: string;
  detail_code: string;
  detail_name: string;
  en_name: string | null;
  sort_order_count: number;
  priority_count: number;
  is_default_yn: boolean;
  use_yn: boolean;
  meta_json: Record<string, unknown>;
  version: number;
}

export interface GovernanceConfigRow {
  config_id: string;
  config_key_code: string;
  config_category_code: string;
  config_payload_json: Record<string, unknown>;
  description_text: string | null;
  use_yn: boolean;
  version: number;
}

/**
 * @concurrency IDEMPOTENT_APPEND (read-only)
 */
export async function listCodeGroups(
  executor: QueryExecutor,
  domainScope?: string,
): Promise<SysCodeGroupRow[]> {
  const params: unknown[] = [];
  let whereScope = '';
  if (domainScope?.trim()) {
    params.push(domainScope.trim());
    whereScope = ' AND domain_scope_code = $1';
  }
  const res = await executor.query<SysCodeGroupRow>(
    `SELECT group_code, group_name, domain_scope_code, description_text,
            is_system_readonly_yn, use_yn, version
       FROM public.sys_code_groups
      WHERE deleted_yn = FALSE
        AND use_yn = TRUE${whereScope}
      ORDER BY group_code ASC`,
    params,
  );
  return res.rows;
}

export async function listCodeDetails(
  executor: QueryExecutor,
  groupCode: string,
): Promise<SysCodeDetailRow[]> {
  const res = await executor.query<SysCodeDetailRow>(
    `SELECT detail_code_id::text, group_code, detail_code, detail_name, en_name,
            sort_order_count, priority_count, is_default_yn, use_yn, meta_json, version
       FROM public.sys_code_details
      WHERE group_code = $1
        AND deleted_yn = FALSE
        AND use_yn = TRUE
      ORDER BY sort_order_count ASC, detail_code ASC`,
    [groupCode],
  );
  return res.rows;
}

export async function listGovernanceConfigs(
  executor: QueryExecutor,
  categoryCode?: string,
): Promise<GovernanceConfigRow[]> {
  const params: unknown[] = [];
  let whereCat = '';
  if (categoryCode?.trim()) {
    params.push(categoryCode.trim());
    whereCat = ' AND config_category_code = $1';
  }
  const res = await executor.query<GovernanceConfigRow>(
    `SELECT config_id::text, config_key_code, config_category_code,
            config_payload_json, description_text, use_yn, version
       FROM public.system_governance_configs
      WHERE deleted_yn = FALSE
        AND use_yn = TRUE${whereCat}
      ORDER BY config_category_code ASC, config_key_code ASC`,
    params,
  );
  return res.rows;
}

export async function upsertGovernanceConfig(
  executor: QueryExecutor,
  input: {
    keyCode: string;
    categoryCode: string;
    payload: Record<string, unknown>;
    description?: string;
    actorId?: string;
  },
): Promise<GovernanceConfigRow> {
  const actor = input.actorId || 'SYSTEM_ADMIN';
  const res = await executor.query<GovernanceConfigRow>(
    `INSERT INTO public.system_governance_configs (
       config_key_code, config_category_code, config_payload_json, description_text,
       use_yn, created_sys, created_by, updated_sys, updated_by
     ) VALUES ($1, $2, $3::jsonb, $4, TRUE, 'WEB_APP', $5, 'WEB_APP', $5)
     ON CONFLICT (config_key_code) DO UPDATE SET
       config_category_code = EXCLUDED.config_category_code,
       config_payload_json = EXCLUDED.config_payload_json,
       description_text = COALESCE(EXCLUDED.description_text, public.system_governance_configs.description_text),
       use_yn = TRUE,
       deleted_yn = FALSE,
       updated_at = CURRENT_TIMESTAMP,
       updated_by = EXCLUDED.updated_by,
       version = public.system_governance_configs.version + 1
     RETURNING config_id::text, config_key_code, config_category_code,
               config_payload_json, description_text, use_yn, version`,
    [
      input.keyCode,
      input.categoryCode,
      JSON.stringify(input.payload),
      input.description ?? null,
      actor,
    ],
  );
  return res.rows[0];
}
