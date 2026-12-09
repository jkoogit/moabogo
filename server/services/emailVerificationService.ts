import crypto from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';

export interface EmailVerificationSendResult {
  success: true;
  expiresInSeconds: number;
  deliveryMode: 'SMTP' | 'DEV_CONSOLE';
}

export interface EmailVerificationVerifyResult {
  success: true;
  verified: true;
  verificationToken: string;
}

interface PendingVerificationEntry {
  email: string;
  codeHash: string;
  expiresAtMs: number;
  attempts: number;
  lastSentAtMs: number;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_TTL_MS = 180_000; // 3분
const RESEND_COOLDOWN_MS = 10_000; // 10초 재발송 쿨다운
const MAX_ATTEMPTS = 5;

const pendingCodes = new Map<string, PendingVerificationEntry>();
const verifiedTokens = new Map<string, { email: string; expiresAtMs: number }>();

function hashCode(email: string, code: string): string {
  return crypto.createHash('sha256').update(`${email.toLowerCase()}:${code}`).digest('hex');
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim() || '';
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = process.env.SMTP_USER?.trim() || '';
  const pass = process.env.SMTP_PASS?.trim() || '';
  const from = process.env.SMTP_FROM?.trim() || user || 'no-reply@moabogo.local';
  return { host, port, secure, user, pass, from };
}

function encodeSmtpLine(socket: net.Socket | tls.TLSSocket, line: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const onData = (chunk: Buffer) => {
      cleanup();
      resolve(chunk.toString('utf8'));
    };
    const onErr = (err: Error) => {
      cleanup();
      reject(err);
    };
    const cleanup = () => {
      socket.off('data', onData);
      socket.off('error', onErr);
    };
    socket.on('data', onData);
    socket.on('error', onErr);
    socket.write(`${line}\r\n`);
  });
}

async function sendViaSmtp(toEmail: string, code: string): Promise<void> {
  const cfg = getSmtpConfig();
  if (!cfg.host) {
    throw new Error('SMTP_NOT_CONFIGURED');
  }

  const socket: net.Socket | tls.TLSSocket = await new Promise((resolve, reject) => {
    const onErr = (err: Error) => reject(err);
    if (cfg.secure) {
      const s = tls.connect({ host: cfg.host, port: cfg.port, rejectUnauthorized: true }, () => {
        s.off('error', onErr);
        resolve(s);
      });
      s.once('error', onErr);
    } else {
      const s = net.connect({ host: cfg.host, port: cfg.port }, () => {
        s.off('error', onErr);
        resolve(s);
      });
      s.once('error', onErr);
    }
  });

  try {
    // Wait for server greeting
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('SMTP greeting timeout')), 5000);
      socket.once('data', () => {
        clearTimeout(timer);
        resolve();
      });
      socket.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    await encodeSmtpLine(socket, `EHLO moabogo.local`);
    if (cfg.user && cfg.pass) {
      await encodeSmtpLine(socket, 'AUTH LOGIN');
      await encodeSmtpLine(socket, Buffer.from(cfg.user, 'utf8').toString('base64'));
      const authRes = await encodeSmtpLine(socket, Buffer.from(cfg.pass, 'utf8').toString('base64'));
      if (!authRes.startsWith('235')) {
        throw new Error(`SMTP AUTH failed: ${authRes.trim()}`);
      }
    }
    await encodeSmtpLine(socket, `MAIL FROM:<${cfg.from}>`);
    await encodeSmtpLine(socket, `RCPT TO:<${toEmail}>`);
    await encodeSmtpLine(socket, 'DATA');
    const subject = '=?UTF-8?B?' + Buffer.from('[모아보고] 이메일 인증번호 안내', 'utf8').toString('base64') + '?=';
    const body = [
      `From: ${cfg.from}`,
      `To: ${toEmail}`,
      `Subject: ${subject}`,
      'Content-Type: text/plain; charset=UTF-8',
      '',
      `모아보고 회원가입 인증번호는 [${code}] 입니다.`,
      '인증번호는 발송 후 3분 동안 유효합니다.',
      '.',
    ].join('\r\n');
    const dataRes = await encodeSmtpLine(socket, body);
    if (!dataRes.startsWith('250')) {
      throw new Error(`SMTP DATA failed: ${dataRes.trim()}`);
    }
    await encodeSmtpLine(socket, 'QUIT');
  } finally {
    socket.end();
  }
}

export class EmailVerificationError extends Error {
  statusCode: number;
  code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * [이메일 인증번호 발송]
 * - SMTP_HOST 환경변수 설정 시 실제 SMTP 발송
 * - 미설정 시 운영환경(production)에서는 503 가드, 개발/테스트 환경에서는 서버 콘솔 로그로만 출력
 */
export async function sendEmailVerificationCode(rawEmail: string): Promise<EmailVerificationSendResult> {
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    throw new EmailVerificationError(400, 'INVALID_EMAIL', '유효한 이메일 주소를 입력해주세요.');
  }

  const now = Date.now();
  const existing = pendingCodes.get(email);
  if (existing && now - existing.lastSentAtMs < RESEND_COOLDOWN_MS && existing.expiresAtMs > now) {
    throw new EmailVerificationError(429, 'RATE_LIMITED', '잠시 후 다시 인증번호를 요청해주세요.');
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const cfg = getSmtpConfig();

  let deliveryMode: 'SMTP' | 'DEV_CONSOLE' = 'DEV_CONSOLE';
  if (cfg.host) {
    await sendViaSmtp(email, code);
    deliveryMode = 'SMTP';
  } else if (process.env.NODE_ENV === 'production') {
    throw new EmailVerificationError(
      503,
      'EMAIL_SMTP_NOT_CONFIGURED',
      '이메일 발송 서버(SMTP)가 아직 설정되지 않았습니다.',
    );
  } else {
    console.info(`[DEV][EmailVerification] email=${email} code=${code}`);
  }

  pendingCodes.set(email, {
    email,
    codeHash: hashCode(email, code),
    expiresAtMs: now + CODE_TTL_MS,
    attempts: 0,
    lastSentAtMs: now,
  });

  return {
    success: true,
    expiresInSeconds: CODE_TTL_MS / 1000,
    deliveryMode,
  };
}

/**
 * [이메일 인증번호 검증]
 * - 상수 시간 비교(timingSafeEqual) 및 최대 5회 시도 제한
 */
export function verifyEmailVerificationCode(
  rawEmail: string,
  rawCode: string,
): EmailVerificationVerifyResult {
  const email = rawEmail.trim().toLowerCase();
  const code = rawCode.trim();
  if (!EMAIL_REGEX.test(email) || !/^\d{6}$/.test(code)) {
    throw new EmailVerificationError(400, 'INVALID_VERIFICATION_INPUT', '이메일과 6자리 인증번호를 정확히 입력해주세요.');
  }

  const entry = pendingCodes.get(email);
  if (!entry) {
    throw new EmailVerificationError(400, 'VERIFICATION_NOT_FOUND', '인증번호를 먼저 발송해주세요.');
  }
  if (Date.now() > entry.expiresAtMs) {
    pendingCodes.delete(email);
    throw new EmailVerificationError(400, 'VERIFICATION_EXPIRED', '인증 유효시간이 만료되었습니다. 다시 발송해주세요.');
  }
  if (entry.attempts >= MAX_ATTEMPTS) {
    pendingCodes.delete(email);
    throw new EmailVerificationError(429, 'TOO_MANY_ATTEMPTS', '인증 시도 횟수를 초과했습니다. 인증번호를 재발송해주세요.');
  }

  entry.attempts += 1;
  const expectedBuf = Buffer.from(entry.codeHash, 'utf8');
  const actualBuf = Buffer.from(hashCode(email, code), 'utf8');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    throw new EmailVerificationError(401, 'INVALID_VERIFICATION_CODE', '인증번호가 일치하지 않습니다.');
  }

  pendingCodes.delete(email);
  const verificationToken = crypto.randomBytes(24).toString('hex');
  verifiedTokens.set(verificationToken, {
    email,
    expiresAtMs: Date.now() + 600_000, // 10분 유효
  });

  return {
    success: true,
    verified: true,
    verificationToken,
  };
}

/** 테스트/개발용 내부 상태 초기화 */
export function __resetEmailVerificationStoreForTests(): void {
  pendingCodes.clear();
  verifiedTokens.clear();
}
