import { existsSync, readFileSync } from 'node:fs';
import { Client } from 'pg';
import type { ConnectionOptions } from 'node:tls';
import type { DbConfig } from './db-config.ts';

export interface DbQueryResult<Row = Record<string, unknown>> {
  rows: Row[];
}

export interface DbClient {
  query<Row = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<DbQueryResult<Row>>;
  end(): Promise<void>;
}

/**
 * DbConfig의 sslMode 설정에 따라 PostgreSQL TLS 옵션을 구성합니다.
 * verify-full / verify-ca 모드에서는 서버 인증서 검증(rejectUnauthorized: true)을 강제합니다.
 */
export function resolveSslConfig(config: DbConfig): boolean | ConnectionOptions {
  if (!config.ssl || config.sslMode === 'disable') {
    return false;
  }

  // verify-full 및 verify-ca는 중간자 공격(MITM) 방어를 위해 서버 인증서 검증을 반드시 활성화
  if (config.sslMode === 'verify-full' || config.sslMode === 'verify-ca') {
    const tlsOptions: ConnectionOptions = {
      rejectUnauthorized: true,
    };
    if (config.sslRootCert && existsSync(config.sslRootCert)) {
      tlsOptions.ca = readFileSync(config.sslRootCert, 'utf8');
    }
    return tlsOptions;
  }

  // sslmode=require는 암호화 전송만 요구하므로 자체 서명 호환을 유지
  return { rejectUnauthorized: false };
}

/**
 * 5초 연결 타임아웃을 적용한 단일 PostgreSQL 클라이언트를 생성하고 연결합니다.
 */
export async function createDbClient(config: DbConfig): Promise<DbClient> {
  const client = new Client({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    ssl: resolveSslConfig(config),
    connectionTimeoutMillis: 5000,
    application_name: 'moabogo-db-ops',
  });
  await client.connect();
  return client;
}
