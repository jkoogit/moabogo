export type CardIssuerCode =
  | 'SHINHAN'
  | 'SAMSUNG'
  | 'HYUNDAI'
  | 'KB'
  | 'LOTTE'
  | 'WOORI'
  | 'GENERIC';

export interface ParsedCardTransaction {
  issuer: CardIssuerCode;
  issuerLabel: string;
  transactionDate: string;
  merchantName: string;
  amount: number;
  installmentMonths: number;
  categoryHint: string;
  rawLineIndex: number;
}

export interface CardStatementParseResult {
  issuer: CardIssuerCode;
  issuerLabel: string;
  totalRows: number;
  parsedCount: number;
  skippedCount: number;
  totalAmount: number;
  items: ParsedCardTransaction[];
}

interface IssuerProfile {
  code: CardIssuerCode;
  label: string;
  headerKeywords: string[];
  dateCols: string[];
  merchantCols: string[];
  amountCols: string[];
  installmentCols: string[];
}

const ISSUER_PROFILES: IssuerProfile[] = [
  {
    code: 'SHINHAN',
    label: '신한카드',
    headerKeywords: ['신한', '이용가맹점', '이용금액', '이용일'],
    dateCols: ['이용일', '이용일자', '거래일', '승인일'],
    merchantCols: ['이용가맹점', '가맹점명', '가맹점'],
    amountCols: ['이용금액', '결제금액', '청구금액', '금액'],
    installmentCols: ['할부개월', '할부', '할부구분'],
  },
  {
    code: 'SAMSUNG',
    label: '삼성카드',
    headerKeywords: ['삼성', '승인일자', '승인금액'],
    dateCols: ['승인일자', '이용일', '거래일자'],
    merchantCols: ['가맹점명', '이용가맹점', '가맹점'],
    amountCols: ['승인금액', '이용금액', '청구금액', '금액'],
    installmentCols: ['할부', '할부개월'],
  },
  {
    code: 'HYUNDAI',
    label: '현대카드',
    headerKeywords: ['현대', '결제원금', '할부구분'],
    dateCols: ['이용일자', '승인일', '이용일'],
    merchantCols: ['가맹점', '가맹점명', '이용가맹점'],
    amountCols: ['결제원금', '이용금액', '청구금액', '금액'],
    installmentCols: ['할부구분', '할부개월', '할부'],
  },
  {
    code: 'KB',
    label: 'KB국민카드',
    headerKeywords: ['국민', 'kb', '이용가맹점명', '할부회차'],
    dateCols: ['거래일시', '이용일', '거래일', '승인일'],
    merchantCols: ['이용가맹점명', '가맹점명', '가맹점'],
    amountCols: ['이용금액', '승인금액', '결제금액', '금액'],
    installmentCols: ['할부회차', '할부개월', '할부'],
  },
  {
    code: 'LOTTE',
    label: '롯데카드',
    headerKeywords: ['롯데', '승인일', '할부'],
    dateCols: ['승인일', '이용일', '이용일자'],
    merchantCols: ['가맹점명', '이용가맹점', '가맹점'],
    amountCols: ['이용금액', '승인금액', '청구금액', '금액'],
    installmentCols: ['할부', '할부개월'],
  },
  {
    code: 'WOORI',
    label: '우리카드',
    headerKeywords: ['우리', '사용일', '청구금액'],
    dateCols: ['사용일', '이용일', '승인일', '거래일'],
    merchantCols: ['가맹점명', '이용가맹점', '가맹점'],
    amountCols: ['청구금액', '이용금액', '승인금액', '금액'],
    installmentCols: ['할부', '할부개월'],
  },
];

const CSV_FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * CSV 수식 인젝션(=, +, -, @, \t, \r 선행)을 무해화합니다.
 */
export function sanitizeCsvFormulaCell(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return CSV_FORMULA_PREFIX_REGEX.test(trimmed) ? `'${trimmed}` : trimmed;
}

/**
 * CSV 내보내기 시 수식 인젝션 이스케이프 및 RFC 4180 큰따옴표 처리를 수행합니다.
 */
export function escapeCsvCell(value: unknown): string {
  const safe = sanitizeCsvFormulaCell(String(value ?? ''));
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function splitCsvRow(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizeDateString(raw: string): string | null {
  const match = raw.match(/(20\d{2})[-./년\s]*(\d{1,2})[-./월\s]*(\d{1,2})/);
  if (!match) return null;
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
}

function parseAmountNumber(raw: string): number {
  const cleaned = raw.replace(/[,원\s]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num) : NaN;
}

function parseInstallment(raw?: string): number {
  if (!raw || /일시불/.test(raw)) return 0;
  const digits = raw.match(/\d+/);
  return digits ? Number(digits[0]) : 0;
}

function inferCategoryHint(merchantName: string): string {
  const name = merchantName.toLowerCase();
  if (/스타벅스|커피|카페|투썸|이디야|배달|식당|마트|편의점|gs25|cu/.test(name)) return '식비';
  if (/주유|sk에너지|gs칼텍스|택시|카카오t|코레일|지하철|버스|하이패스/.test(name)) return '교통';
  if (/병원|약국|의원|치과|한의원/.test(name)) return '의료/건강';
  if (/통신|skt|kt|lgu\+|알뜰폰|넷플릭스|유튜브/.test(name)) return '통신/구독';
  if (/쿠팡|네이버|11번가|무신사|올리브영/.test(name)) return '쇼핑';
  return '기타';
}

function detectIssuerProfile(headerLine: string, preferredIssuer?: CardIssuerCode): IssuerProfile {
  if (preferredIssuer && preferredIssuer !== 'GENERIC') {
    const found = ISSUER_PROFILES.find((p) => p.code === preferredIssuer);
    if (found) return found;
  }
  const delimiter = headerLine.includes('\t') ? '\t' : ',';
  const headers = splitCsvRow(headerLine, delimiter).map((h) => h.replace(/\s+/g, '').toLowerCase());
  const lower = headerLine.toLowerCase();
  let best: { profile: IssuerProfile; score: number } | null = null;
  for (const profile of ISSUER_PROFILES) {
    let score = 0;
    for (const kw of profile.headerKeywords) {
      const k = kw.toLowerCase();
      if (headers.some((h) => h === k)) {
        score += 3;
      } else if (lower.includes(k)) {
        score += 1;
      }
    }
    if (!best || score > best.score) {
      best = { profile, score };
    }
  }
  if (best && best.score > 0) {
    return best.profile;
  }
  return {
    code: 'GENERIC',
    label: '범용 카드명세서',
    headerKeywords: [],
    dateCols: ['일자', '날짜', '이용일', '승인일', '거래일', '사용일'],
    merchantCols: ['가맹점', '상호', '적요', '내용'],
    amountCols: ['금액', '결제금액', '이용금액', '승인금액', '청구금액'],
    installmentCols: ['할부'],
  };
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  for (const candidate of candidates) {
    const idx = headers.findIndex((h) => h.replace(/\s+/g, '').includes(candidate));
    if (idx !== -1) return idx;
  }
  return -1;
}

/**
 * 6대 카드사(신한, 삼성, 현대, KB국민, 롯데, 우리) 명세서 CSV/TSV를 정규화 파싱합니다.
 */
export function parseCardStatementCsv(
  csvText: string,
  preferredIssuer?: CardIssuerCode,
): CardStatementParseResult {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    const profile = detectIssuerProfile(lines[0] ?? '', preferredIssuer);
    return {
      issuer: profile.code,
      issuerLabel: profile.label,
      totalRows: 0,
      parsedCount: 0,
      skippedCount: 0,
      totalAmount: 0,
      items: [],
    };
  }

  const headerLine = lines[0];
  const delimiter = headerLine.includes('\t') ? '\t' : ',';
  const headers = splitCsvRow(headerLine, delimiter);
  const profile = detectIssuerProfile(headerLine, preferredIssuer);

  const dateIdx = findColumnIndex(headers, profile.dateCols);
  const merchantIdx = findColumnIndex(headers, profile.merchantCols);
  const amountIdx = findColumnIndex(headers, profile.amountCols);
  const installmentIdx = findColumnIndex(headers, profile.installmentCols);

  const resolvedDateIdx = dateIdx >= 0 ? dateIdx : 0;
  const resolvedMerchantIdx = merchantIdx >= 0 ? merchantIdx : 1;
  const resolvedAmountIdx = amountIdx >= 0 ? amountIdx : 2;

  const items: ParsedCardTransaction[] = [];
  let skippedCount = 0;
  let totalAmount = 0;

  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvRow(lines[i], delimiter);
    const txDate = normalizeDateString(cells[resolvedDateIdx] ?? '');
    const rawMerchant = (cells[resolvedMerchantIdx] ?? '').trim();
    const merchant = sanitizeCsvFormulaCell(rawMerchant);
    const amount = parseAmountNumber(cells[resolvedAmountIdx] ?? '');

    if (!txDate || !merchant || Number.isNaN(amount) || amount === 0) {
      skippedCount += 1;
      continue;
    }

    const installmentMonths =
      installmentIdx >= 0 ? parseInstallment(cells[installmentIdx]) : 0;

    items.push({
      issuer: profile.code,
      issuerLabel: profile.label,
      transactionDate: `${txDate}T12:00:00.000Z`,
      merchantName: merchant,
      amount,
      installmentMonths,
      categoryHint: inferCategoryHint(merchant),
      rawLineIndex: i + 1,
    });
    totalAmount += amount;
  }

  return {
    issuer: profile.code,
    issuerLabel: profile.label,
    totalRows: lines.length - 1,
    parsedCount: items.length,
    skippedCount,
    totalAmount,
    items,
  };
}
