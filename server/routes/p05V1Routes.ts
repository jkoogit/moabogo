import crypto from 'node:crypto';
import type { Express } from 'express';
import type { Pool } from 'pg';
import { requireAuth } from '../auth/authMiddleware';
import { getDbPool } from '../db/pool';
import {
  CalendarValidationError,
  createDaySchedule,
  listUnifiedCalendarEvents,
} from '../repositories/calendarRepository';
import {
  getActiveGameRoom,
  hashHostToken,
  upsertGameRoom,
  type GameLiveType,
} from '../repositories/gameRoomRepository';
import {
  claimSeatAtomically,
  computeAuthoritativeLadder,
  computeAuthoritativeRoulette,
  GameSecurityError,
  verifyHostToken,
} from '../services/gameSecurityEngine';
import {
  buildInviteQrSvgDataUrl,
  createShortUrlStore,
  ShortUrlValidationError,
} from '../services/shortUrlService';
import {
  listBankStatementImports,
  processBankStatementBatch,
  type BankBatchFileInput,
} from '../repositories/bankImportRepository';
import {
  completeOcrTask,
  createOrGetOcrTask,
  failOcrTask,
  searchOcrResults,
} from '../repositories/ocrRepository';
import {
  createRecurringRule,
  deleteRecurringRule,
  listRecurringRules,
  runRecurringIncomeSchedule,
  updateRecurringRuleStatus,
} from '../repositories/recurringRuleRepository';
import {
  parseCardStatementCsv,
  type CardIssuerCode,
} from '../services/cardStatementParser';
import {
  invokeByoVisionOcr,
} from '../services/byoVisionAdapter';
import {
  assessTextLayerQuality,
  BATCH_TASK_PRIORITY,
  INTERACTIVE_TASK_PRIORITY,
  parseStructuredOcrText,
  validateByoVisionEndpoint,
  validateUploadBinary,
  type TextLayerType,
  type ValidateEndpointOptions,
} from '../services/ocrHybridEngine';
import {
  createRequireDbMiddleware,
  handleRouteError,
  resolveRequestUserId,
} from './routeHelpers';

export interface P05RoutesOptions {
  resolvePool?: () => Pool | null;
  byoVisionFetch?: typeof fetch;
  byoVisionLookup?: ValidateEndpointOptions['lookup'];
}

/**
 * 5P-05 고도화 백로그 라우트 일괄 등록:
 * - BKL-OCR-03: 하이브리드 PDF OCR · SSRF 검증 · PG16/초성 통합 검색
 * - BKL-FIX-04: 고정수입 Cron 스케줄러 · 6대 카드사 명세서 파서
 * - BKL-EXP-06: 통장 거래내역 다중 파일 배치 처리 및 중복 대사
 */
export function registerP05V1Routes(
  app: Express,
  options: P05RoutesOptions = {},
): void {
  const resolvePool = options.resolvePool ?? getDbPool;
  const requireDb = createRequireDbMiddleware(resolvePool);
  const shortUrlStore = createShortUrlStore();

  // -------------------------------------------------------------
  // 1. BKL-OCR-03: 하이브리드 PDF/이미지 OCR 및 통합 검색
  // -------------------------------------------------------------
  app.post('/api/v1/ocr/validate-endpoint', requireAuth, async (req, res) => {
    try {
      const endpointUrl = String(req.body?.endpoint_url ?? '');
      const result = await validateByoVisionEndpoint(endpointUrl, {
        lookup: options.byoVisionLookup,
      });
      if (!result.allowed) {
        res.status(403).json({ allowed: false, error: result.reason, code: 'SSRF_BLOCKED' });
        return;
      }
      res.json({ allowed: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/v1/ocr/hybrid-extract', requireAuth, requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const {
      file_base64,
      file_name = 'document.pdf',
      claimed_mime,
      page_index = 0,
      page_count = 1,
      roi_coords,
      text_layer_type = 'visible',
      extracted_text = '',
      priority_mode = 'INTERACTIVE',
      user_ocr_key,
      byo_endpoint_url,
      byo_opt_in = false,
      byo_model,
      purge_source_after_ocr = false,
    } = req.body ?? {};

    if ((user_ocr_key || byo_endpoint_url) && byo_opt_in !== true) {
      res.status(400).json({
        error: '외부 BYO Vision API 전송을 위해서는 명시적 동의(byo_opt_in: true)가 필요합니다.',
        code: 'BYO_OPT_IN_REQUIRED',
      });
      return;
    }

    if (byo_endpoint_url) {
      const ssrf = await validateByoVisionEndpoint(String(byo_endpoint_url), {
        lookup: options.byoVisionLookup,
      });
      if (!ssrf.allowed) {
        res.status(403).json({ error: ssrf.reason, code: 'SSRF_BLOCKED' });
        return;
      }
    }

    if (file_base64) {
      const binCheck = validateUploadBinary(
        String(file_base64),
        claimed_mime ? String(claimed_mime) : undefined,
        typeof page_count === 'number' ? page_count : undefined,
      );
      if (!binCheck.valid) {
        res.status(400).json({ error: binCheck.reason, code: 'INVALID_UPLOAD_BINARY' });
        return;
      }
    }

    const layerType: TextLayerType =
      text_layer_type === 'hidden' || text_layer_type === 'none'
        ? text_layer_type
        : 'visible';
    const usesUserKey = Boolean(user_ocr_key);
    const assessment = assessTextLayerQuality(
      layerType,
      String(extracted_text ?? ''),
      usesUserKey,
    );

    const hashSeed = file_base64
      ? String(file_base64)
      : `${file_name}:${page_index}:${String(extracted_text)}`;
    const hash = crypto.createHash('sha256').update(hashSeed).digest('hex');

    try {
      const userId = resolveRequestUserId(req, res);
      const priorityScore =
        priority_mode === 'BATCH' ? BATCH_TASK_PRIORITY : INTERACTIVE_TASK_PRIORITY;

      const { task, deduplicated } = await createOrGetOcrTask(
        pool,
        {
          imageHash: hash,
          engineType: usesUserKey ? 'USER_KEY_OCR' : 'EASY_OCR_LOCAL',
          userId,
          sourceMimeType: String(claimed_mime || 'application/pdf'),
          pageIndex: typeof page_index === 'number' ? page_index : 0,
          pageCount: typeof page_count === 'number' ? page_count : 1,
          roiCoords: roi_coords ?? null,
          priorityScore,
          extractionSourceCode: assessment.extractionSource,
          garbleScore: assessment.garbleScore,
          purgeSourceAfterOcr: Boolean(purge_source_after_ocr),
        },
        userId ? { by: userId } : undefined,
      );

      if (deduplicated && task.status === 'COMPLETED') {
        res.json({ task, deduplicated: true, assessment });
        return;
      }

      if (!assessment.shouldFallbackToRasterOcr) {
        const structured = parseStructuredOcrText(String(extracted_text), {
          fallbackName: String(file_name),
          engineUsed: usesUserKey ? 'USER_KEY_OCR' : 'EASY_OCR_LOCAL',
          extractionSource: assessment.extractionSource,
          garbleScore: assessment.garbleScore,
        });
        const completed = await completeOcrTask(pool, {
          taskId: task.task_id,
          userId: task.user_id ?? userId,
          result: structured,
          processingMs: 12,
          rawText: String(extracted_text),
          extractionSourceCode: assessment.extractionSource,
          garbleScore: assessment.garbleScore,
        });
        res.json({
          task: completed ?? task,
          deduplicated: false,
          assessment,
        });
        return;
      }

      if (usesUserKey && byo_endpoint_url && byo_opt_in === true) {
        const byoResult = await invokeByoVisionOcr(
          {
            endpointUrl: String(byo_endpoint_url),
            apiKey: String(user_ocr_key),
            imageBase64: file_base64 ? String(file_base64) : undefined,
            mimeType: claimed_mime ? String(claimed_mime) : undefined,
            extractedText: extracted_text ? String(extracted_text) : undefined,
            fileName: String(file_name),
            model: byo_model ? String(byo_model) : undefined,
          },
          {
            fetchImpl: options.byoVisionFetch,
            lookup: options.byoVisionLookup,
          },
        );
        if (byoResult.ok) {
          const completed = await completeOcrTask(pool, {
            taskId: task.task_id,
            userId: task.user_id ?? userId,
            result: byoResult.structured,
            processingMs: byoResult.processingMs,
            rawText: byoResult.rawText,
            extractionSourceCode: 'BYO_VISION_API',
            garbleScore: assessment.garbleScore,
          });
          res.json({
            task: completed ?? task,
            deduplicated: false,
            assessment,
            byo_vision_used: true,
          });
          return;
        }
        if (byoResult.code === 'SSRF_BLOCKED') {
          await failOcrTask(
            pool,
            task.task_id,
            byoResult.reason,
            userId ? { by: userId } : undefined,
            task.user_id ?? userId,
          ).catch(() => undefined);
          res.status(403).json({ error: byoResult.reason, code: 'SSRF_BLOCKED' });
          return;
        }
        res.status(202).json({
          task,
          deduplicated,
          assessment,
          fallback_to_local: true,
          byo_warning: byoResult.reason,
          message: 'BYO Vision 호출에 실패하여 로컬 EasyOCR 대기열로 안전 전환되었습니다.',
        });
        return;
      }

      res.status(202).json({
        task,
        deduplicated,
        assessment,
        message: '저품질/이미지 레이어로 판별되어 래스터 OCR 대기열에 등록되었습니다.',
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/v1/ocr/search', requireAuth, requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const q = String(req.query.q ?? '').trim();
    const limit = Number(req.query.limit ?? 20);
    if (!q) {
      res.json({ items: [] });
      return;
    }
    try {
      const userId = resolveRequestUserId(req, res);
      const items = await searchOcrResults(pool, {
        query: q,
        userId,
        limit: Number.isFinite(limit) ? limit : 20,
      });
      res.json({ items });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // -------------------------------------------------------------
  // 2. BKL-FIX-04: 고정수입 규칙/Cron & 6대 카드사 명세서 파서
  // -------------------------------------------------------------
  app.get('/api/v1/ledgers/:ledgerId/recurring-rules', requireAuth, requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      const rules = await listRecurringRules(pool, String(req.params.ledgerId), userId);
      res.json({ items: rules });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/v1/ledgers/:ledgerId/recurring-rules', requireAuth, requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const {
      rule_name,
      recurring_amount,
      day_of_month = 25,
      category_code = '급여',
      txn_type_code = 'INCOME',
      notify_enabled = true,
    } = req.body ?? {};

    if (!rule_name || typeof recurring_amount !== 'number' || recurring_amount <= 0) {
      res.status(400).json({ error: '유효한 규칙명과 0보다 큰 금액이 필요합니다.' });
      return;
    }

    try {
      const userId = resolveRequestUserId(req, res);
      const created = await createRecurringRule(
        pool,
        {
          ledgerId: String(req.params.ledgerId),
          userId,
          txnTypeCode: txn_type_code === 'EXPENSE' ? 'EXPENSE' : 'INCOME',
          ruleName: String(rule_name),
          recurringAmount: Number(recurring_amount),
          dayOfMonth: Number(day_of_month),
          categoryCode: String(category_code),
          notifyEnabled: Boolean(notify_enabled),
        },
        userId ? { by: userId } : undefined,
      );
      res.status(201).json(created);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.patch('/api/v1/ledgers/recurring-rules/:ruleId', requireAuth, requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      const updated = await updateRecurringRuleStatus(
        pool,
        String(req.params.ruleId),
        {
          notifyEnabled:
            typeof req.body?.notify_enabled === 'boolean'
              ? req.body.notify_enabled
              : undefined,
          activeYn:
            typeof req.body?.active_yn === 'boolean' ? req.body.active_yn : undefined,
        },
        userId ? { by: userId } : undefined,
        userId,
      );
      if (!updated) {
        res.status(404).json({ error: '고정수입 규칙을 찾을 수 없습니다.' });
        return;
      }
      res.json(updated);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.delete('/api/v1/ledgers/recurring-rules/:ruleId', requireAuth, requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      const deleted = await deleteRecurringRule(
        pool,
        String(req.params.ruleId),
        userId ? { by: userId } : undefined,
        userId,
      );
      if (!deleted) {
        res.status(404).json({ error: '고정수입 규칙을 찾을 수 없습니다.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/v1/cron/recurring-incomes/run', requireAuth, requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const runDateStr = req.body?.run_date ? String(req.body.run_date) : undefined;
    const runAt = runDateStr ? new Date(runDateStr) : new Date();
    if (Number.isNaN(runAt.getTime())) {
      res.status(400).json({ error: '유효하지 않은 run_date 형식입니다.' });
      return;
    }

    try {
      const userId = resolveRequestUserId(req, res);
      const summary = await runRecurringIncomeSchedule(
        pool,
        runAt,
        userId ? { by: userId, sys: 'CRON_MANUAL' } : undefined,
        userId,
      );
      res.json(summary);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/v1/ledgers/parsers/card-statement', requireAuth, (req, res) => {
    const csvText = String(req.body?.csv_text ?? '');
    const preferredIssuer = req.body?.issuer as CardIssuerCode | undefined;
    if (!csvText.trim()) {
      res.status(400).json({ error: '파싱할 카드 명세서 CSV/TSV 텍스트가 필요합니다.' });
      return;
    }
    const parsed = parseCardStatementCsv(csvText, preferredIssuer);
    res.json(parsed);
  });

  // -------------------------------------------------------------
  // 3. BKL-EXP-06: 통장 다중 파일 배치 처리 및 중복 대사
  // -------------------------------------------------------------
  app.get('/api/v1/bank-imports', requireAuth, requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      const limit = Number(req.query.limit ?? 20);
      const items = await listBankStatementImports(
        pool,
        userId,
        Number.isFinite(limit) ? limit : 20,
      );
      res.json({ items });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/v1/bank-imports/batch', requireAuth, requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const { ledger_id, files } = req.body ?? {};
    if (!Array.isArray(files) || files.length === 0) {
      res.status(400).json({ error: '배치 처리할 files 배열이 1건 이상 필요합니다.' });
      return;
    }

    try {
      const userId = resolveRequestUserId(req, res);
      const result = await processBankStatementBatch(
        pool,
        {
          ledgerId: ledger_id ? String(ledger_id) : undefined,
          userId,
          files: files as BankBatchFileInput[],
        },
        userId ? { by: userId, sys: 'BANK_BATCH' } : undefined,
      );
      res.status(201).json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // -------------------------------------------------------------
  // 4. BKL-LAD-03: 사다리·룰렛 게임공유 영속 세션 · 좌석 락 · CSPRNG/HMAC 권위 결과
  // -------------------------------------------------------------
  app.post('/api/v1/games/rooms', requireAuth, requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const {
      room_code,
      game_type = 'LADDER',
      host_tab_id = 'host-tab',
      host_name = '방장',
      data = {},
    } = req.body ?? {};
    const gameType: GameLiveType =
      game_type === 'ROULETTE' || game_type === 'SETTLEMENT' ? game_type : 'LADDER';
    const roomCode =
      typeof room_code === 'string' && /^[A-Z0-9_-]{4,24}$/i.test(room_code.trim())
        ? room_code.trim().toUpperCase()
        : `LAD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const hostToken = crypto.randomBytes(16).toString('hex');
    const hostTokenHash = hashHostToken(hostToken);

    try {
      const userId = resolveRequestUserId(req, res);
      const now = Date.now();
      const record = await upsertGameRoom(
        pool,
        {
          roomCode,
          gameType,
          hostTokenHash,
          state: {
            hostTabId: String(host_tab_id),
            hostName: String(host_name).slice(0, 40),
            isClosed: false,
            data: typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {},
            lastActive: now,
            createdAt: now,
          },
        },
        userId ? { by: userId } : undefined,
      );
      res.status(201).json({
        room_id: record.roomId,
        room_code: record.roomCode,
        game_type: record.gameType,
        host_token: hostToken,
        expires_at: record.expiresAt,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.get('/api/v1/games/rooms/:roomCode', requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const room = await getActiveGameRoom(pool, String(req.params.roomCode).toUpperCase());
      if (!room) {
        res.status(404).json({ error: '활성화된 게임방을 찾을 수 없습니다.' });
        return;
      }
      res.json({
        room_id: room.roomId,
        room_code: room.roomCode,
        game_type: room.gameType,
        state: room.state,
        expires_at: room.expiresAt,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  app.post('/api/v1/games/rooms/:roomCode/claim-seat', requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const { seat_index, participant_name, tab_id } = req.body ?? {};
    try {
      const claimed = await claimSeatAtomically(pool, {
        roomCode: String(req.params.roomCode).toUpperCase(),
        seatIndex: Number(seat_index),
        participantName: String(participant_name ?? ''),
        tabId: String(tab_id ?? ''),
      });
      res.json(claimed);
    } catch (err) {
      if (err instanceof GameSecurityError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleRouteError(res, err);
    }
  });

  app.post('/api/v1/games/rooms/:roomCode/resolve', requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const roomCode = String(req.params.roomCode).toUpperCase();
    const { host_token, participant_count = 4, winner_count = 1, items = [] } = req.body ?? {};
    try {
      const room = await getActiveGameRoom(pool, roomCode);
      if (!room) {
        res.status(404).json({ error: '활성화된 게임방을 찾을 수 없습니다.' });
        return;
      }
      if (!verifyHostToken(String(host_token ?? ''), room.hostTokenHash)) {
        res.status(403).json({ error: '방장 인증 토큰이 유효하지 않습니다.', code: 'INVALID_HOST_TOKEN' });
        return;
      }
      if (room.state.isClosed === true) {
        res.status(409).json({
          error: '이미 결과가 확정된 게임방입니다.',
          code: 'GAME_ROOM_CLOSED',
          result: room.state.finalResult ?? null,
        });
        return;
      }
      const authoritativeResult =
        room.gameType === 'ROULETTE'
          ? computeAuthoritativeRoulette({
              roomCode,
              items: Array.isArray(items) ? items : [],
            })
          : computeAuthoritativeLadder({
              roomCode,
              participantCount: Number(participant_count),
              winnerCount: Number(winner_count),
            });

      const updated = await upsertGameRoom(pool, {
        roomCode,
        gameType: room.gameType,
        hostTokenHash: room.hostTokenHash,
        state: {
          ...room.state,
          isClosed: true,
          closedAt: Date.now(),
          finalResult: authoritativeResult,
          lastActive: Date.now(),
        },
      });
      res.json({
        room_code: updated.roomCode,
        result: authoritativeResult,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // -------------------------------------------------------------
  // 5. BKL-DUT-01: 모아당번 단축 URL(/i/:shortCode) 및 QR코드 연계
  // -------------------------------------------------------------
  app.post('/api/v1/short-urls', requireAuth, (req, res) => {
    const { target_path, ttl_seconds, label } = req.body ?? {};
    try {
      const userId = resolveRequestUserId(req, res) ?? 'unknown';
      const record = shortUrlStore.create({
        targetPath: String(target_path ?? ''),
        createdByUserId: userId,
        ttlSeconds: typeof ttl_seconds === 'number' ? ttl_seconds : undefined,
      });
      const shortPath = `/i/${record.shortCode}`;
      res.status(201).json({
        short_code: record.shortCode,
        short_path: shortPath,
        target_path: record.targetPath,
        expires_at: record.expiresAt,
        qr_svg_data_url: buildInviteQrSvgDataUrl(
          shortPath,
          typeof label === 'string' && label.trim() ? label.trim() : 'MoaBogo Invite',
        ),
      });
    } catch (err) {
      if (err instanceof ShortUrlValidationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleRouteError(res, err);
    }
  });

  app.get('/i/:shortCode', (req, res) => {
    const record = shortUrlStore.resolve(String(req.params.shortCode ?? ''));
    if (!record) {
      res.status(404).json({ error: '유효하지 않거나 만료된 단축 URL입니다.' });
      return;
    }
    res.redirect(302, record.targetPath);
  });

  // -------------------------------------------------------------
  // 6. BKL-CAL-01: 모아캘린더 전역 일정 통합 조회 및 일정 등록
  // -------------------------------------------------------------
  app.get('/api/v1/calendar/events', requireAuth, requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      const limit = Number(req.query.limit ?? 100);
      const result = await listUnifiedCalendarEvents(pool, {
        userId,
        from: req.query.from ? String(req.query.from) : undefined,
        to: req.query.to ? String(req.query.to) : undefined,
        sourceType: req.query.source_type ? String(req.query.source_type) : undefined,
        query: req.query.q ? String(req.query.q) : undefined,
        limit: Number.isFinite(limit) ? limit : 100,
      });
      res.json(result);
    } catch (err) {
      if (err instanceof CalendarValidationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleRouteError(res, err);
    }
  });

  app.post('/api/v1/calendar/schedules', requireAuth, requireDb, async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const {
      title,
      start_date,
      source_type,
      start_time,
      related_amount,
      color_code,
      important,
    } = req.body ?? {};
    try {
      const userId = resolveRequestUserId(req, res);
      const created = await createDaySchedule(
        pool,
        {
          userId,
          title: String(title ?? ''),
          startDate: String(start_date ?? ''),
          sourceType: source_type ? String(source_type) : undefined,
          startTime: start_time ? String(start_time) : undefined,
          relatedAmount: typeof related_amount === 'number' ? related_amount : null,
          colorCode: color_code ? String(color_code) : undefined,
          important: Boolean(important),
        },
        userId ? { by: userId } : undefined,
      );
      res.status(201).json(created);
    } catch (err) {
      if (err instanceof CalendarValidationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      handleRouteError(res, err);
    }
  });
}
