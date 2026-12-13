/**
 * [서비스 검증 테스트] 전역 셸 · 오류 격리 · 가계부 도메인 서비스 검증
 * - 실제 React 렌더링과 포트/리포지토리 실행을 통해
 *   1) AppErrorBoundary 의 런타임 장애 격리 및 복구 UI 제공
 *   2) ThemeProvider · AppHeader · MoaLogo · ThemeToggle · ScrollTopFloatingWidget 의 테마별 서비스 렌더링
 *   3) ledgerRepository · CartoonStackedBookObject 의 개인/모임 가계부 생성 및 시각화 서비스
 *   가 정상 동작함을 검증한다.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AppErrorBoundary, MoaLogo, ThemeToggle } from '../../src/shared/ui';
import { ThemeProvider } from '../../src/context/ThemeContext';
import {
  AppHeader,
  CommandPalette,
  GlobalDrawerNav,
  ScrollTopFloatingWidget,
} from '../../src/widgets/shell';
import {
  CartoonStackedBookObject,
  getThicknessScale,
  adjustBrightness,
} from '../../src/widgets/ledger/CartoonBookObject';
import { LedgerNewLedgerModal } from '../../src/widgets/ledger/modals';
import {
  ledgerRepository,
  registerLedgerLocalAdapter,
} from '../../src/services/repositories/ledgerRepository';
import { localLedgerAdapter } from '../../src/adapters/local/localRepositoryAdapter';
import type { LedgerBook } from '../../src/widgets/ledger/types';

describe('서비스 검증: 전역 셸 · 오류 격리 · 가계부 서비스', () => {
  beforeEach(() => {
    registerLedgerLocalAdapter(null);
  });

  it('AppErrorBoundary 는 정상 자식을 통과시키고, 자식 오류 발생 시 앱 전체 중단 대신 복구 UI를 제공한다', () => {
    const okHtml = renderToStaticMarkup(
      React.createElement(
        AppErrorBoundary,
        { scopeLabel: '빠른 등록', variant: 'screen' },
        React.createElement('div', null, '정상 화면 콘텐츠')
      )
    );
    assert.ok(okHtml.includes('정상 화면 콘텐츠'));

    // React 클래스 에러 경계의 실제 상태 전이 및 fallback UI 렌더링 검증
    const boundary = new AppErrorBoundary({
      scopeLabel: '가계부 상세',
      variant: 'screen',
      children: React.createElement('div', null, '정상'),
    });
    const derived = AppErrorBoundary.getDerivedStateFromError(new Error('렌더 데이터 손상'));
    boundary.state = derived;

    const fallbackHtml = renderToStaticMarkup(boundary.render() as React.ReactElement);
    assert.ok(fallbackHtml.includes('가계부 상세 표시 중 오류가 발생했습니다'));
    assert.ok(fallbackHtml.includes('렌더 데이터 손상'));
    assert.ok(fallbackHtml.includes('다시 시도'));
    assert.ok(fallbackHtml.includes('로컬 캐시 초기화'));
  });

  it('전역 셸(ThemeProvider · AppHeader · MoaLogo · ThemeToggle · ScrollTopFloatingWidget)이 사용자 내비게이션을 렌더링한다', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(AppHeader, {
          isDawn: false,
          isDark: true,
          isLoggedIn: true,
          currentScreen: 'SCR-DSH-01',
          screens: [
            { id: 'SCR-DSH-01', name: '로그인 메인 대시보드', category: '핵심 서비스' },
            { id: 'SCR-LED-01', name: '가계부 관리 상세', category: '핵심 서비스' },
          ],
          deviceView: 'FULL',
          isOffline: true,
          onOpenDrawer: () => {},
          onSelectScreen: () => {},
          onLogoClick: () => {},
          onOpenCommand: () => {},
          onToggleAuth: () => {},
          onChangeDeviceView: () => {},
          onToggleOffline: () => {},
        }),
        React.createElement(MoaLogo, { showTag: true }),
        React.createElement(ThemeToggle),
        React.createElement(ScrollTopFloatingWidget, {
          visible: true,
          resolvedTheme: 'dark',
          isDark: true,
          onScrollToTop: () => {},
          onScrollToBottom: () => {},
        })
      )
    );

    assert.ok(html.includes('모아보고'));
    assert.ok(html.includes('MoaBogo'));
    assert.ok(html.includes('로그인 메인 대시보드'));
    assert.ok(html.includes('가계부 관리 상세'));
    assert.ok(html.includes('TOP'));

    // 여명(dawn) 테마 서비스 렌더링 시 다크 네이비 충돌 없이 라이트 오션블루 팔레트 출력 검증
    const dawnHtml = renderToStaticMarkup(
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(AppHeader, {
          isDawn: true,
          isDark: false,
          isLoggedIn: true,
          currentScreen: 'SCR-DSH-01',
          screens: [{ id: 'SCR-DSH-01', name: '로그인 메인 대시보드', category: '핵심 서비스' }],
          deviceView: 'FULL',
          isOffline: false,
          onOpenDrawer: () => {},
          onSelectScreen: () => {},
          onLogoClick: () => {},
          onOpenCommand: () => {},
          onToggleAuth: () => {},
          onChangeDeviceView: () => {},
          onToggleOffline: () => {},
        }),
        React.createElement(ScrollTopFloatingWidget, {
          visible: true,
          resolvedTheme: 'dawn',
          isDark: false,
          onScrollToTop: () => {},
          onScrollToBottom: () => {},
        })
      )
    );
    assert.ok(dawnHtml.includes('bg-[#f0f7ff]'));
    assert.equal(dawnHtml.includes('bg-[#0a142c]'), false);
    assert.equal(dawnHtml.includes('bg-[#0d1838]'), false);
    assert.equal(dawnHtml.includes('bg-[#132247]'), false);
  });

  it('가계부 생성 서비스는 개인(PERSONAL)과 모임(GROUP) 가계부를 배타적 유형으로 생성한다', async () => {
    registerLedgerLocalAdapter(localLedgerAdapter);

    const personal = await ledgerRepository.createLedger(
      {
        ledgerName: '개인 비상금',
        ledgerType: 'PERSONAL',
        isInstance: false,
      },
      { mode: 'LOCAL_ONLY' }
    );
    const group = await ledgerRepository.createLedger(
      {
        ledgerName: '우리집 생활비',
        ledgerType: 'GROUP',
        isInstance: false,
      },
      { mode: 'LOCAL_ONLY' }
    );

    assert.equal(personal.ledgerType, 'PERSONAL');
    assert.equal(personal.ledgerName, '개인 비상금');
    assert.equal(group.ledgerType, 'GROUP');
    assert.equal(group.ledgerName, '우리집 생활비');
  });

  it('CartoonStackedBookObject 와 밝기/두께 계산 서비스가 장부 잔액 비례 두께와 표지를 렌더링한다', () => {
    assert.equal(getThicknessScale(0, 100000), 1.0);
    assert.equal(getThicknessScale(100000, 100000), 2.0);
    assert.equal(getThicknessScale(50000, 100000), 1.5);
    assert.match(adjustBrightness('#3a7bbd', 20), /^#[0-9a-f]{6}$/i);

    const book: LedgerBook = {
      id: 'led-test-1',
      title: '가족 생활비 장부',
      type: 'GROUP',
      periodType: 'LONG_TERM',
      subType: 'STANDARD',
      balance: 450000,
      budgetCap: 1000000,
      resetCycle: 'MONTHLY',
      allowReopen: true,
      designStyle: 'HARDCOVER',
      memberCount: 3,
      createdAt: '2026-11-29',
    };

    const html = renderToStaticMarkup(
      React.createElement(CartoonStackedBookObject, {
        book,
        idx: 0,
        total: 1,
        thicknessScale: getThicknessScale(book.balance, 1000000),
        isSelected: true,
        onSelect: () => {},
      })
    );

    assert.ok(html.includes('가족 생활비 장부'));
    assert.ok(html.includes('450,000'));
  });

  it('통합 LedgerNewLedgerModal 과 GlobalDrawerNav · CommandPalette 가 ElmBsh01·제로 PII 계약을 충족해 렌더링된다', () => {
    const modalHtml = renderToStaticMarkup(
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(LedgerNewLedgerModal, {
          isOpen: true,
          onClose: () => {},
          onCreated: () => {},
          onCreateLedger: () => {},
        })
      )
    );
    assert.ok(modalHtml.includes('role="dialog"'));
    assert.ok(modalHtml.includes('aria-modal="true"'));
    assert.ok(modalHtml.includes('새 장부 개설'));
    assert.ok(modalHtml.includes('회계 프로세스 설정'));
    assert.ok(modalHtml.includes('min-h-[44px]'));

    const shellMenusHtml = renderToStaticMarkup(
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(GlobalDrawerNav, {
          isOpen: true,
          onClose: () => {},
          currentScreen: 'SCR-DSH-01',
          onSelectScreen: () => {},
          isLoggedIn: true,
          onToggleLogin: () => {},
          activeLedgerName: '우리집 생활비',
        }),
        React.createElement(CommandPalette, {
          isOpen: true,
          onClose: () => {},
          ledgers: [],
          onSelectLedger: () => {},
          onOpenOCR: () => {},
          onOpenSettle: () => {},
          onOpenNewTx: () => {},
          onSelectTab: () => {},
          onToggleOffline: () => {},
          isOffline: false,
          onOpenSettings: () => {},
        })
      )
    );
    assert.ok(shellMenusHtml.includes('31종 모아보고 공통 UI 디자인 토큰 명세'));
    assert.ok(!shellMenusHtml.includes('구본영'));
  });
});
