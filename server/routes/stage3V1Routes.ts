import crypto from 'crypto';
import type { Express } from 'express';
import type { Pool } from 'pg';
import type { OcrResult, RoutineCategory } from '../../src/contracts/index';
import { requireAuth } from '../auth/authMiddleware';
import { getDbPool } from '../db/pool';
import {
  createVehicle,
  createVehicleLog,
  listVehicleLogs,
} from '../repositories/carRepository';
import {
  createStandaloneEventSettlement,
  linkEventToLedger,
  listStandaloneEvents,
  toggleParticipantSettlement,
} from '../repositories/eventRepository';
import {
  createGoal,
  listGoals,
  logGoalExecution,
} from '../repositories/goalRepository';
import {
  completeOcrTask,
  createOrGetOcrTask,
  failOcrTask,
  getOcrTaskById,
} from '../repositories/ocrRepository';
import {
  createRoutine,
  listRoutines,
  logRoutineExecution,
} from '../repositories/routineRepository';
import {
  createRequireDbMiddleware,
  asyncHandler, handleRouteError,
  parsePositiveAmount,
  resolveRequestUserId,
} from './routeHelpers';
import { validateUploadBinary } from '../services/ocrHybridEngine';

export interface Stage3RouteOptions {
  autoCompleteOcr?: boolean;
  ocrCompletionDelayMs?: number;
}

function buildSimulatedOcrResult(
  imageName: string,
  usesUserKey: boolean,
): OcrResult {
  const lower = imageName.toLowerCase();
  const isProblematic = lower.includes('blur') || lower.includes('fail');
  return {
    merchant_name: isProblematic ? '??마트 (인식불명)' : 'GS25 역삼디오빌점',
    amount: isProblematic ? 0 : 18500,
    transaction_date: isProblematic ? '' : '2026-10-05T12:30:00Z',
    items: [
      { name: '생수 2L 6입', price: 3600, qty: 1 },
      { name: '도시락 든든한 한끼', price: 5400, qty: 1 },
      { name: '아메리카노 헤이즐넛', price: 2500, qty: 2 },
      { name: '크림 롤케이크', price: 4500, qty: 1 },
    ],
    is_validated: !isProblematic,
    flagged_fields: isProblematic
      ? ['merchant_name', 'amount', 'transaction_date']
      : [],
    engine_used: usesUserKey ? 'USER_KEY_OCR' : 'EASY_OCR_LOCAL',
  };
}

/**
 * Register Stage-3 PostgreSQL-backed REST API routes:
 * - OCR (/api/v1/ocr/*)
 * - Standalone Events (/api/v1/events/*)
 * - MoaCar (/api/v1/cars/*)
 * - MoaRoutine (/api/v1/routines/*)
 * - MoaGoal (/api/v1/goals/*)
 */
export function registerStage3V1Routes(
  app: Express,
  resolvePool: () => Pool | null = getDbPool,
  options: Stage3RouteOptions = {},
): void {
  const requireDb = createRequireDbMiddleware(resolvePool);
  const autoCompleteOcr = options.autoCompleteOcr ?? true;
  const ocrCompletionDelayMs = options.ocrCompletionDelayMs ?? 600;

  // -------------------------------------------------------------
  // 1. OCR 2-Stage Engine & Tasks
  // -------------------------------------------------------------
  app.post('/api/v1/ocr/upload', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const { image_base64, image_name = 'receipt.jpg', claimed_mime, user_ocr_key } =
      req.body ?? {};
    if (image_base64 !== undefined && image_base64 !== null && String(image_base64).trim() !== '') {
      const binCheck = validateUploadBinary(
        String(image_base64),
        claimed_mime ? String(claimed_mime) : undefined,
      );
      if (!binCheck.valid) {
        res.status(400).json({ error: binCheck.reason, code: 'INVALID_UPLOAD_BINARY' });
        return;
      }
    }
    const hash = crypto
      .createHash('sha256')
      .update(String(image_base64 || `${image_name}-${Date.now()}`))
      .digest('hex');

    try {
      const userId = resolveRequestUserId(req, res);
      const usesUserKey = Boolean(user_ocr_key);
      const { task, deduplicated } = await createOrGetOcrTask(
        pool,
        {
          imageHash: hash,
          engineType: usesUserKey ? 'USER_KEY_OCR' : 'EASY_OCR_LOCAL',
          userId,
        },
        userId ? { by: userId } : undefined,
      );

      if (deduplicated) {
        res.json({
          task_id: task.task_id,
          status: task.status,
          message:
            '이미 등록된 영수증 해시입니다. 기존 작업 결과를 반환합니다.',
        });
        return;
      }

      if (autoCompleteOcr) {
        const timer = setTimeout(async () => {
          try {
            const activePool = resolvePool();
            if (!activePool) return;
            await completeOcrTask(activePool, {
              taskId: task.task_id,
              userId,
              result: buildSimulatedOcrResult(String(image_name), usesUserKey),
              processingMs: ocrCompletionDelayMs,
            });
          } catch (bgErr) {
            console.error('[MoaBogo OCR Worker Error]', bgErr);
            const activePool = resolvePool();
            if (activePool) {
              await failOcrTask(
                activePool,
                task.task_id,
                bgErr instanceof Error ? bgErr.message : 'OCR processing failed',
                userId ? { by: userId } : undefined,
                userId,
              ).catch(() => undefined);
            }
          }
        }, ocrCompletionDelayMs);
        timer.unref?.();
      }

      res.status(202).json({
        task_id: task.task_id,
        status: task.status,
        message:
          '영수증이 접수되었습니다. (Ubuntu EasyOCR 세마포어 대기열 등록)',
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/ocr/tasks/:taskId', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const userId = resolveRequestUserId(req, res);
      const task = await getOcrTaskById(pool, String(req.params.taskId), userId);
      if (!task) {
        res.status(404).json({ error: 'OCR 작업을 찾을 수 없습니다.' });
        return;
      }
      res.json(task);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  // -------------------------------------------------------------
  // 2. Standalone Events (1/N Settlement & Ledger Link)
  // -------------------------------------------------------------
  app.get('/api/v1/events', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const events = await listStandaloneEvents(pool, resolveRequestUserId(req, res));
      res.json(events);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/events/settle', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const {
      event_type = 'SETTLEMENT_1_N',
      event_title,
      total_amount,
      participants,
      binding_option = 'ASK_AFTER',
      ledger_id,
    } = req.body ?? {};

    const parsedTotal = parsePositiveAmount(total_amount);
    if (
      !event_title ||
      parsedTotal === null ||
      !Array.isArray(participants) ||
      participants.length === 0
    ) {
      res.status(400).json({
        error: '정산 제목, 0보다 큰 유효한 총액 및 참가자 명단을 입력해주세요.',
        code: 'INVALID_AMOUNT',
      });
      return;
    }

    try {
      const userId = resolveRequestUserId(req, res);
      const created = await createStandaloneEventSettlement(
        pool,
        {
          event_type,
          event_title: String(event_title),
          total_amount: Number(total_amount),
          binding_option,
          participants,
          userId,
          ledgerId: ledger_id,
        },
        userId ? { by: userId } : undefined,
      );
      res.status(201).json(created);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post(
    '/api/v1/events/:eventId/participants/:participantId/settle',
    requireAuth,
    requireDb,
    asyncHandler(async (req, res) => {
      const pool = res.locals.dbPool as Pool;
      try {
        const userId = resolveRequestUserId(req, res);
        const participant = await toggleParticipantSettlement(
          pool,
          String(req.params.eventId),
          String(req.params.participantId),
          userId ? { by: userId } : undefined,
        );
        if (!participant) {
          res
            .status(404)
            .json({ error: '이벤트 또는 참가자를 찾을 수 없습니다.' });
          return;
        }
        res.json({ success: true, participant });
      } catch (err) {
        handleRouteError(res, err);
      }
    }),
  );

  app.post('/api/v1/events/:eventId/link-to-ledger', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const { ledger_id, participant_ids } = req.body ?? {};
    try {
      const userId = resolveRequestUserId(req, res);
      const result = await linkEventToLedger(
        pool,
        {
          eventId: String(req.params.eventId),
          ledgerId: ledger_id,
          participantIds: Array.isArray(participant_ids)
            ? participant_ids
            : undefined,
          userId,
        },
        userId ? { by: userId } : undefined,
      );
      if (!result) {
        res.status(404).json({ error: '이벤트를 찾을 수 없습니다.' });
        return;
      }
      res.json({
        success: true,
        transaction: result.transaction,
        linked_count: result.linked_count,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  // -------------------------------------------------------------
  // 3. Life Domains: MoaCar / MoaRoutine / MoaGoal
  // -------------------------------------------------------------
  app.get('/api/v1/cars/logs', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const vehicleId =
        typeof req.query.vehicle_id === 'string'
          ? req.query.vehicle_id
          : undefined;
      const logs = await listVehicleLogs(pool, {
        userId: resolveRequestUserId(req, res),
        vehicleId,
      });
      res.json(logs);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/cars/vehicles', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const { nickname, plate_no, manufacturer, model_name, model_year, fuel_type, current_odometer_km, is_primary } =
      req.body ?? {};
    if (!nickname || !plate_no || !model_name) {
      res
        .status(400)
        .json({ error: '차량 별칭, 번호판, 모델명을 입력해주세요.' });
      return;
    }
    try {
      const userId = resolveRequestUserId(req, res);
      const created = await createVehicle(
        pool,
        {
          userId,
          nickname: String(nickname),
          plate_no: String(plate_no),
          manufacturer,
          model_name: String(model_name),
          model_year:
            typeof model_year === 'number' ? model_year : undefined,
          fuel_type,
          current_odometer_km:
            typeof current_odometer_km === 'number'
              ? current_odometer_km
              : undefined,
          is_primary,
        },
        userId ? { by: userId } : undefined,
      );
      res.status(201).json(created);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/cars/logs', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const {
      vehicle_id,
      log_type,
      occurred_at,
      odometer_km,
      amount = 0,
      payment_method,
      vendor_name,
      summary,
      detail_memo,
      meta,
      idempotency_hash,
    } = req.body ?? {};
    if (!log_type || !summary) {
      res.status(400).json({ error: '이력 유형(log_type)과 요약(summary)을 입력해주세요.' });
      return;
    }
    try {
      const userId = resolveRequestUserId(req, res);
      const result = await createVehicleLog(
        pool,
        {
          vehicle_id,
          userId,
          log_type,
          occurred_at,
          odometer_km: typeof odometer_km === 'number' ? odometer_km : undefined,
          amount: Number(amount),
          payment_method,
          vendor_name,
          summary: String(summary),
          detail_memo,
          meta,
          idempotency_hash,
        },
        userId ? { by: userId } : undefined,
      );
      res.status(result.deduplicated ? 200 : 201).json(result.log);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/routines', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const routines = await listRoutines(pool, resolveRequestUserId(req, res));
      res.json(routines);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/routines', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const { category, title, subtitle, cycle_type, cycle_config, plugin_meta } =
      req.body ?? {};
    if (!category || !title) {
      res.status(400).json({ error: '루틴 카테고리(category)와 제목(title)을 입력해주세요.' });
      return;
    }
    try {
      const userId = resolveRequestUserId(req, res);
      const created = await createRoutine(
        pool,
        {
          userId,
          category: category as RoutineCategory,
          title: String(title),
          subtitle,
          cycle_type,
          cycle_config,
          plugin_meta,
        },
        userId ? { by: userId } : undefined,
      );
      res.status(201).json(created);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/routines/:routineId/logs', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const { log_date, slot_label, status, idempotency_hash, payload } =
      req.body ?? {};
    try {
      const userId = resolveRequestUserId(req, res);
      const result = await logRoutineExecution(
        pool,
        {
          routineId: String(req.params.routineId),
          userId,
          log_date,
          slot_label,
          status,
          idempotency_hash,
          payload,
        },
        userId ? { by: userId } : undefined,
      );
      if (!result) {
        res.status(404).json({ error: '루틴을 찾을 수 없습니다.' });
        return;
      }
      res.status(result.deduplicated ? 200 : 201).json(result.log);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.get('/api/v1/goals', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    try {
      const goals = await listGoals(pool, resolveRequestUserId(req, res));
      res.json(goals);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/goals', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const {
      title,
      category,
      start_date,
      end_date,
      target_value,
      unit,
      fixed_rule,
      member_name,
    } = req.body ?? {};
    if (!title || target_value === undefined) {
      res
        .status(400)
        .json({ error: '목표 제목(title)과 목표 기준값(target_value)을 입력해주세요.' });
      return;
    }
    try {
      const userId = resolveRequestUserId(req, res);
      const created = await createGoal(
        pool,
        {
          userId,
          title: String(title),
          category,
          start_date,
          end_date,
          target_value: Number(target_value),
          unit,
          fixed_rule,
          member_name,
        },
        userId ? { by: userId } : undefined,
      );
      res.status(201).json(created);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));

  app.post('/api/v1/goals/:goalId/logs', requireAuth, requireDb, asyncHandler(async (req, res) => {
    const pool = res.locals.dbPool as Pool;
    const { goal_member_id, recorded_value, executed_date, memo } =
      req.body ?? {};
    if (recorded_value === undefined || Number(recorded_value) <= 0) {
      res
        .status(400)
        .json({ error: '유효한 실천 수치(recorded_value > 0)를 입력해주세요.' });
      return;
    }
    try {
      const userId = resolveRequestUserId(req, res);
      const result = await logGoalExecution(
        pool,
        {
          goalId: String(req.params.goalId),
          goalMemberId: goal_member_id,
          recordedValue: Number(recorded_value),
          executedDate: executed_date,
          memo,
        },
        userId ? { by: userId } : undefined,
      );
      if (!result) {
        res
          .status(404)
          .json({ error: '목표 또는 동행원을 찾을 수 없습니다.' });
        return;
      }
      res.status(201).json(result);
    } catch (err) {
      handleRouteError(res, err);
    }
  }));
}
