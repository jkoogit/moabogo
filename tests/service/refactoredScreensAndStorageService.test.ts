/**
 * [서비스 검증 테스트] 리팩토링 4대 핵심 화면 · clientStorage · 루틴 플러그인 설정 서비스
 * - 코드 구조 검사가 아닌 실제 사용자 서비스 동작과 렌더링 무결성을 검증한다.
 *   1) clientStorage 의 SSR(window 미존재) 안전성, JSON 직렬화/손상 복구, 스토리지 예외 방어
 *   2) 모아루틴 4대 플러그인 설정(pluginSettings) 저장·조회·카테고리 활성 판별 서비스
 *   3) SCR_LED_01 · SCR_DSH_01 · SCR_DAY_01 · SCR_MON_01 실제 서비스 화면의 무오류 렌더링 및 핵심 콘텐츠 제공
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ThemeProvider } from '../../src/context/ThemeContext';
import { RepositoryProvider } from '../../src/app/RepositoryContext';
import { clientStorage } from '../../src/shared/lib/clientStorage';
import {
  DEFAULT_ROUTINE_PLUGIN_SETTINGS,
  isPluginCategoryEnabled,
  loadRoutinePluginSettings,
  saveRoutinePluginSettings,
} from '../../src/sample/screen/routine/plugins/pluginSettings';
import {
  OCTOBER_CARD_STATEMENTS,
  SCR_LED_01_그룹가계부관리상세,
} from '../../src/sample/screen/SCR_LED_01_그룹가계부관리상세';
import { ElmRng01 } from '../../src/shared/ui';
import { SCR_DSH_01_로그인메인대시보드 } from '../../src/sample/screen/SCR_DSH_01_로그인메인대시보드';
import { SCR_DAY_01_모아데이 } from '../../src/sample/screen/SCR_DAY_01_모아데이';
import { SCR_MON_01_모아머니이동관리 } from '../../src/sample/screen/SCR_MON_01_모아머니이동관리';

function createMemoryStorage(shouldThrow = false): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      if (shouldThrow) throw new Error('Storage disabled');
      store.clear();
    },
    getItem(key: string) {
      if (shouldThrow) throw new Error('Storage disabled');
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      if (shouldThrow) throw new Error('Storage disabled');
      store.delete(key);
    },
    setItem(key: string, value: string) {
      if (shouldThrow) throw new Error('QuotaExceededError');
      store.set(key, String(value));
    },
  };
}

function renderWithProviders(element: React.ReactElement): string {
  return renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(RepositoryProvider, { initialMode: 'API_ONLY' }, element)
    )
  );
}

describe('서비스 검증: clientStorage · 루틴 플러그인 · 4대 핵심 화면 렌더링', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it('clientStorage 는 SSR(window 미존재) 및 스토리지 예외 상황에서도 중단 없이 fallback 을 반환한다', () => {
    delete (globalThis as { window?: unknown }).window;
    assert.equal(clientStorage.getItem('any_key'), null);
    assert.deepEqual(clientStorage.getJson('any_json', { ok: true }), { ok: true });
    assert.doesNotThrow(() => {
      clientStorage.setItem('any_key', 'val');
      clientStorage.setJson('any_json', { a: 1 });
      clientStorage.removeItem('any_key');
    });

    // 브라우저 정상 스토리지: JSON 라운드트립 및 손상 데이터 fallback 복구
    const memStorage = createMemoryStorage(false);
    (globalThis as { window?: unknown }).window = { localStorage: memStorage };
    clientStorage.setJson('moabogo_test_cfg', { theme: 'dawn', count: 3 });
    assert.deepEqual(clientStorage.getJson('moabogo_test_cfg', { theme: 'light', count: 0 }), {
      theme: 'dawn',
      count: 3,
    });
    memStorage.setItem('moabogo_broken_json', '{invalid-json');
    assert.deepEqual(clientStorage.getJson('moabogo_broken_json', ['fallback']), ['fallback']);

    // 스토리지 접근 차단/용량 초과 예외 방어
    (globalThis as { window?: unknown }).window = { localStorage: createMemoryStorage(true) };
    assert.equal(clientStorage.getItem('moabogo_test_cfg'), null);
    assert.doesNotThrow(() => clientStorage.setJson('moabogo_test_cfg', { a: 1 }));
  });

  it('모아루틴 플러그인 설정 서비스는 4대 카테고리 ON/OFF 저장·조회 및 활성 판별을 보장한다', () => {
    const memStorage = createMemoryStorage(false);
    const dispatched: string[] = [];
    (globalThis as { window?: unknown }).window = {
      localStorage: memStorage,
      dispatchEvent: (evt: Event) => {
        dispatched.push(evt.type);
        return true;
      },
    };
    (globalThis as { CustomEvent?: unknown }).CustomEvent = class MockCustomEvent {
      type: string;
      detail: unknown;
      constructor(type: string, init?: { detail?: unknown }) {
        this.type = type;
        this.detail = init?.detail;
      }
    };

    assert.deepEqual(loadRoutinePluginSettings(), DEFAULT_ROUTINE_PLUGIN_SETTINGS);

    const updated = {
      ...DEFAULT_ROUTINE_PLUGIN_SETTINGS,
      BIZ_TAX: false,
      FINANCE_CARD_SETTLE: false,
    };
    saveRoutinePluginSettings(updated);

    const loaded = loadRoutinePluginSettings();
    assert.equal(loaded.HEALTH_MEDICINE, true);
    assert.equal(loaded.LIFE_PHONE, true);
    assert.equal(loaded.BIZ_TAX, false);
    assert.equal(loaded.FINANCE_CARD_SETTLE, false);
    assert.equal(isPluginCategoryEnabled('BIZ_TAX', loaded), false);
    assert.equal(isPluginCategoryEnabled('HEALTH_MEDICINE', loaded), true);
    assert.equal(dispatched.length, 1);
  });

  it('SCR_LED_01_그룹가계부관리상세 는 분할 후에도 통합 장부·책장·원장 뷰와 컴팩트 모드 스위치·6대 카드사 SSOT 데이터를 정상 제공한다', () => {
    assert.equal(OCTOBER_CARD_STATEMENTS.length, 6);
    const html = renderWithProviders(React.createElement(SCR_LED_01_그룹가계부관리상세, {}));
    assert.ok(html.includes('통합 장부 · 지출내역 종합관리'));
    assert.ok(html.includes('SCR-LED-01'));
    assert.ok(html.includes('장부작성'));
    assert.ok(html.includes('컴팩트'));
  });

  it('ElmRng01 증감드래그휠은 키보드 접근성 ARIA 속성과 44px 터치 타겟을 제공한다', () => {
    const html = renderToStaticMarkup(
      React.createElement(ElmRng01, {
        value: 4,
        min: 2,
        max: 12,
        step: 1,
        unit: '명',
        label: '참여 인원',
        onChange: () => {},
      })
    );
    assert.ok(html.includes('aria-valuemin="2"'));
    assert.ok(html.includes('aria-valuemax="12"'));
    assert.ok(html.includes('aria-valuenow="4"'));
    assert.ok(html.includes('aria-valuetext="4명"'));
    assert.ok(html.includes('min-h-[44px]'));
  });

  it('SCR_DSH_01_로그인메인대시보드 는 분할 후에도 메인 대시보드 헤더·책꽂이·벤토 모듈을 정상 렌더링한다', () => {
    const html = renderWithProviders(React.createElement(SCR_DSH_01_로그인메인대시보드, {}));
    assert.ok(html.includes('메인 대시보드'));
    assert.ok(html.includes('SCR-DSH-01'));
    assert.ok(html.includes('모아데이'));
  });

  it('SCR_DAY_01_모아데이 는 분할 후에도 전역 일정 허브·월간/주간/일간 캘린더와 상세 패널을 정상 렌더링한다', () => {
    const html = renderWithProviders(React.createElement(SCR_DAY_01_모아데이, {}));
    assert.ok(html.includes('모아데이'));
    assert.ok(html.includes('선택된 일자'));
  });

  it('SCR_MON_01_모아머니이동관리 는 분할 후에도 가족 간 머니 대차대조표와 요구/요청머니 섹션을 정상 렌더링한다', () => {
    const html = renderWithProviders(React.createElement(SCR_MON_01_모아머니이동관리, {}));
    assert.ok(html.includes('SCR-MON-01') || html.includes('모아머니'));
    assert.ok(html.includes('요구머니'));
    assert.ok(html.includes('요청머니'));
  });
});
