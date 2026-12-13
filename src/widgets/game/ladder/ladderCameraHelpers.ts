/**
 * [역할] 사다리 보드 주자 추적 카메라(부드러운 팬 · 안전 여백 클램핑 · 지수 감쇠 추종) 컨트롤러
 */

import React from 'react';
import { LADDER_COL_WIDTH } from './types';

/** [역할] 사다리 카메라 컨트롤러 생성 파라미터 */
export interface LadderCameraDeps {
  ladderSliderRef: React.RefObject<HTMLDivElement | null>;
  isDraggingLadderRef: React.MutableRefObject<boolean>;
  cameraScrollRef: React.MutableRefObject<number>;
  cameraLookAheadRef: React.MutableRefObject<number>;
  panRafIdRef: React.MutableRefObject<number | null>;
  ladderSpeedRef: React.MutableRefObject<number>;
}

/**
 * [역할] 사다리 가로 스크롤 카메라 추적 헬퍼 묶음을 생성합니다.
 */
export function createLadderCameraController(deps: LadderCameraDeps) {
  const {
    ladderSliderRef,
    isDraggingLadderRef,
    cameraScrollRef,
    cameraLookAheadRef,
    panRafIdRef,
    ladderSpeedRef,
  } = deps;

  const ensureTracerVisible = (
    ptX: number,
    nextPtX?: number,
    immediate = false,
    isPanning = false,
    speedOverride?: number
  ) => {
    const el = ladderSliderRef.current;
    if (!el || isDraggingLadderRef.current) return;

    // 주자 출발 시 모바일 등에서 사다리 영역이 세로 뷰포트를 벗어나 있으면 화면 중앙에 맞춤
    if (immediate && typeof window !== 'undefined') {
      const rect = el.getBoundingClientRect();
      if (rect.top < 56 || rect.bottom > window.innerHeight - 40) {
        el.scrollIntoView({ behavior: 'auto', block: 'center' });
      }
    }

    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) return;

    const viewWidth = el.clientWidth;
    const safeEdgePadding = Math.min(
      Math.max(56, Math.floor(viewWidth * 0.28)),
      LADDER_COL_WIDTH
    );

    const lookAheadDir = nextPtX !== undefined ? Math.sign(nextPtX - ptX) : 0;
    const forwardMargin = lookAheadDir * Math.min(42, Math.floor(viewWidth * 0.14));

    let targetScroll = ptX + forwardMargin - viewWidth / 2;
    if (ptX - targetScroll < safeEdgePadding) {
      targetScroll = ptX - safeEdgePadding;
    }
    if (targetScroll + viewWidth - ptX < safeEdgePadding) {
      targetScroll = ptX + safeEdgePadding - viewWidth;
    }
    targetScroll = Math.max(0, Math.min(maxScroll, targetScroll));

    if (immediate) {
      cameraScrollRef.current = targetScroll;
      el.scrollLeft = targetScroll;
      return;
    }

    const activeSpeed = speedOverride ?? ladderSpeedRef.current;
    const followRate = isPanning
      ? 0.5
      : Math.min(0.95, Math.max(0.28, 0.52 * activeSpeed));
    const currentScroll = cameraScrollRef.current || el.scrollLeft;
    const diff = targetScroll - currentScroll;

    let nextScroll = Math.abs(diff) > 0.2 ? currentScroll + diff * followRate : targetScroll;
    if (ptX - nextScroll < safeEdgePadding) {
      nextScroll = ptX - safeEdgePadding;
    }
    if (nextScroll + viewWidth - ptX < safeEdgePadding) {
      nextScroll = ptX + safeEdgePadding - viewWidth;
    }
    nextScroll = Math.max(0, Math.min(maxScroll, nextScroll));
    cameraScrollRef.current = nextScroll;
    el.scrollLeft = nextScroll;
  };

  // 출발 컬럼으로 220ms 부드러운 ease-out 팬 (순간 텔레포트/끊김 완화)
  const smoothPanToStartX = (startX: number) => {
    const el = ladderSliderRef.current;
    if (!el) return;

    if (typeof window !== 'undefined') {
      const rect = el.getBoundingClientRect();
      if (rect.top < 56 || rect.bottom > window.innerHeight - 40) {
        el.scrollIntoView({ behavior: 'auto', block: 'center' });
      }
    }

    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) return;

    const targetScroll = Math.max(0, Math.min(maxScroll, startX - el.clientWidth / 2));
    const fromScroll = el.scrollLeft;
    cameraLookAheadRef.current = 0;

    if (Math.abs(targetScroll - fromScroll) < 2 || typeof requestAnimationFrame === 'undefined') {
      cameraScrollRef.current = targetScroll;
      el.scrollLeft = targetScroll;
      return;
    }

    const startTime = performance.now();
    const duration = 220;

    const panStep = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const cur = fromScroll + (targetScroll - fromScroll) * eased;
      cameraScrollRef.current = cur;
      if (!isDraggingLadderRef.current && ladderSliderRef.current) {
        ladderSliderRef.current.scrollLeft = cur;
      }
      if (t < 1) {
        panRafIdRef.current = requestAnimationFrame(panStep);
      } else {
        panRafIdRef.current = null;
      }
    };

    panRafIdRef.current = requestAnimationFrame(panStep);
  };

  // 60/120Hz 프레임 독립적 지수 감쇠 카메라 추종 (VSync 일치 + sub-pixel float 누적)
  const updateCameraDuringTrace = (
    ptX: number,
    vx: number,
    dt: number,
    activeSpeed: number
  ) => {
    const el = ladderSliderRef.current;
    if (!el || isDraggingLadderRef.current) return;

    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) return;

    const viewWidth = el.clientWidth;
    const safeEdgePadding = Math.min(
      Math.max(56, Math.floor(viewWidth * 0.28)),
      LADDER_COL_WIDTH
    );

    // 가로줄 방향 전환 시 42px 급점프 대신 지수 보간으로 시선 오프셋을 부드럽게 이동
    const desiredLookAhead = vx * Math.min(42, Math.floor(viewWidth * 0.14));
    const lookAheadAlpha = 1 - Math.exp(-5.0 * dt);
    cameraLookAheadRef.current +=
      (desiredLookAhead - cameraLookAheadRef.current) * lookAheadAlpha;

    let targetScroll = ptX + cameraLookAheadRef.current - viewWidth / 2;
    if (ptX - targetScroll < safeEdgePadding) {
      targetScroll = ptX - safeEdgePadding;
    }
    if (targetScroll + viewWidth - ptX < safeEdgePadding) {
      targetScroll = ptX + safeEdgePadding - viewWidth;
    }
    targetScroll = Math.max(0, Math.min(maxScroll, targetScroll));

    const responsiveness = Math.max(8, 10.5 * activeSpeed);
    const camAlpha = 1 - Math.exp(-responsiveness * dt);
    let nextScroll =
      cameraScrollRef.current + (targetScroll - cameraScrollRef.current) * camAlpha;

    // 2차 하드 바운드 클램핑: 어떤 배속에서도 포인트가 안전 시야 밖으로 이탈하지 않도록 보장
    if (ptX - nextScroll < safeEdgePadding) {
      nextScroll = ptX - safeEdgePadding;
    }
    if (nextScroll + viewWidth - ptX < safeEdgePadding) {
      nextScroll = ptX + safeEdgePadding - viewWidth;
    }

    nextScroll = Math.max(0, Math.min(maxScroll, nextScroll));
    cameraScrollRef.current = nextScroll;
    el.scrollLeft = nextScroll;
  };

  return {
    ensureTracerVisible,
    smoothPanToStartX,
    updateCameraDuringTrace,
  };
}
