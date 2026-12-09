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

function extractEnvelopeAddress(fromValue: string): string {
  const match = fromValue.match(/<([^>]+)>/);
  return (match ? match[1] : fromValue).trim();
}

function readSmtpResponse(socket: net.Socket | tls.TLSSocket, timeoutMs = 8000): Promise<string> {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('SMTP response timeout'));
    }, timeoutMs);

    const onData = (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      // 마지막 완전한 줄이 `NNN ...` (공백 구분) 형태일 때 SMTP 멀티라인 응답 완료
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        const line = lines[i];
        if (!line) continue;
        if (/^\d{3} /.test(line)) {
          cleanup();
          resolve(buffer);
          return;
        }
        break;
      }
    };
    const onErr = (err: Error) => {
      cleanup();
      reject(err);
    };
    const cleanup = () => {
      clearTimeout(timer);
      socket.off('data', onData);
      socket.off('error', onErr);
    };
    socket.on('data', onData);
    socket.on('error', onErr);
  });
}

async function sendSmtpCommand(
  socket: net.Socket | tls.TLSSocket,
  command: string,
  expectedPrefix?: string,
): Promise<string> {
  const waitResp = readSmtpResponse(socket);
  socket.write(`${command}\r\n`);
  const resp = await waitResp;
  if (expectedPrefix && !resp.startsWith(expectedPrefix)) {
    throw new Error(`SMTP command failed (${command.split(' ')[0]}): ${resp.trim()}`);
  }
  return resp;
}

function upgradeToTls(socket: net.Socket, host: string): Promise<tls.TLSSocket> {
  return new Promise((resolve, reject) => {
    const tlsSocket = tls.connect(
      { socket, servername: host, rejectUnauthorized: true },
      () => resolve(tlsSocket),
    );
    tlsSocket.once('error', reject);
  });
}

async function sendViaSmtp(
  toEmail: string,
  code: string,
  purpose: 'SIGNUP' | 'PASSWORD_RESET' = 'SIGNUP',
): Promise<void> {
  const cfg = getSmtpConfig();
  if (!cfg.host) {
    throw new Error('SMTP_NOT_CONFIGURED');
  }

  let socket: net.Socket | tls.TLSSocket = await new Promise((resolve, reject) => {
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
    const greeting = await readSmtpResponse(socket, 5000);
    if (!greeting.startsWith('220')) {
      throw new Error(`SMTP greeting failed: ${greeting.trim()}`);
    }

    const ehloRes = await sendSmtpCommand(socket, 'EHLO moabogo.local', '250');
    if (!cfg.secure && ehloRes.toUpperCase().includes('STARTTLS')) {
      await sendSmtpCommand(socket, 'STARTTLS', '220');
      socket = await upgradeToTls(socket as net.Socket, cfg.host);
      await sendSmtpCommand(socket, 'EHLO moabogo.local', '250');
    }
    if (cfg.user && cfg.pass) {
      await sendSmtpCommand(socket, 'AUTH LOGIN', '334');
      await sendSmtpCommand(socket, Buffer.from(cfg.user, 'utf8').toString('base64'), '334');
      await sendSmtpCommand(socket, Buffer.from(cfg.pass, 'utf8').toString('base64'), '235');
    }
    const envelopeFrom = extractEnvelopeAddress(cfg.from);
    await sendSmtpCommand(socket, `MAIL FROM:<${envelopeFrom}>`, '250');
    await sendSmtpCommand(socket, `RCPT TO:<${toEmail}>`, '250');
    await sendSmtpCommand(socket, 'DATA', '354');
    const subjectText =
      purpose === 'PASSWORD_RESET'
        ? '[모아보고] 비밀번호 재설정 인증번호 안내'
        : '[모아보고] 이메일 인증번호 안내';
    const subject = '=?UTF-8?B?' + Buffer.from(subjectText, 'utf8').toString('base64') + '?=';
    const bodyLead =
      purpose === 'PASSWORD_RESET'
        ? `모아보고 비밀번호 재설정 인증번호는 [${code}] 입니다.`
        : `모아보고 회원가입 인증번호는 [${code}] 입니다.`;
    const body = [
      `From: ${cfg.from}`,
      `To: ${toEmail}`,
      `Subject: ${subject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      '',
      bodyLead,
      '인증번호는 발송 후 3분 동안 유효합니다.',
      '.',
    ].join('\r\n');
    await sendSmtpCommand(socket, body, '250');
    await sendSmtpCommand(socket, 'QUIT');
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
export async function sendEmailVerificationCode(
  rawEmail: string,
  purpose: 'SIGNUP' | 'PASSWORD_RESET' = 'SIGNUP',
): Promise<EmailVerificationSendResult> {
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
    await sendViaSmtp(email, code, purpose);
    deliveryMode = 'SMTP';
  } else if (process.env.NODE_ENV === 'production') {
    throw new EmailVerificationError(
      503,
      'EMAIL_SMTP_NOT_CONFIGURED',
      '이메일 발송 서버(SMTP)가 아직 설정되지 않았습니다.',
    );
  } else {
    console.info(`[DEV][EmailVerification:${purpose}] email=${email} code=${code}`);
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

/**
 * [이메일 인증 완료 토큰 1회성 소비 검증]
 * - 회원가입/비밀번호 재설정 시 발급된 verificationToken과 이메일 일치 및 만료 여부 확인
 */
export function consumeEmailVerificationToken(rawEmail: string, rawToken: string): void {
  const email = rawEmail.trim().toLowerCase();
  const token = rawToken.trim();
  if (!token) {
    throw new EmailVerificationError(
      400,
      'EMAIL_VERIFICATION_REQUIRED',
      '이메일 인증을 먼저 완료해주세요.',
    );
  }
  const entry = verifiedTokens.get(token);
  if (!entry) {
    throw new EmailVerificationError(
      401,
      'INVALID_VERIFICATION_TOKEN',
      '유효하지 않거나 이미 사용된 이메일 인증 토큰입니다.',
    );
  }
  if (Date.now() > entry.expiresAtMs) {
    verifiedTokens.delete(token);
    throw new EmailVerificationError(
      401,
      'VERIFICATION_TOKEN_EXPIRED',
      '이메일 인증 유효시간이 만료되었습니다. 다시 인증해주세요.',
    );
  }
  if (entry.email !== email) {
    throw new EmailVerificationError(
      401,
      'VERIFICATION_EMAIL_MISMATCH',
      '인증된 이메일 주소와 요청 이메일이 일치하지 않습니다.',
    );
  }
  verifiedTokens.delete(token);
}

/** 테스트/개발용 내부 상태 초기화 */
export function __resetEmailVerificationStoreForTests(): void {
  pendingCodes.clear();
  verifiedTokens.clear();
}
