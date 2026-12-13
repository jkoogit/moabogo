/**
 * [서비스 검증 테스트] 공통 UI 토큰 서비스 렌더링 및 사용자 인터랙션 계약 검증
 * - 코드 구조 검사가 아닌, 실제 React 렌더링(renderToStaticMarkup) 결과를 기준으로
 *   사용자가 마주하는 화면 요소(타이틀·입력·선택·토글·뱃지·내비게이션·오프라인·토스트·마크다운)가
 *   서비스 시나리오대로 올바르게 출력되는지 검증한다.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ElmTyp01,
  ElmInp01,
  ElmTxt01,
  ElmInp04,
  ElmSel01,
  ElmSel02,
  ElmCmb01,
  ElmFlt01,
  ElmChk01,
  ElmRad01,
  ElmSwt01,
  ElmCnt01,
  ElmStt01,
  ElmTre01,
  ElmFab01,
  ElmPrf01,
  ElmStp01,
  ElmTab01,
  ElmSld02,
  ElmSld03,
  ElmRng01,
  ElmBsh01,
  ElmNav01,
  ElmOff01,
  ElmTip01,
  ElmHlp01,
  ElmQck01,
  ElmToast01,
  ElmMkdViewer,
  ElmMkd01,
} from '../../src/shared/ui';

describe('서비스 검증: 공통 UI 부품 렌더링 및 사용자 경험 계약', () => {
  it('타이포 및 입력 부품(ElmTyp01·ElmInp01·ElmInp04·ElmTxt01)이 라벨·값·액션을 올바르게 출력한다', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        'div',
        null,
        React.createElement(ElmTyp01, {
          title: '우리집 가계부',
          badge: '운영중',
          subtitle: '수입과 지출을 기록합니다.',
          actions: React.createElement('button', { type: 'button' }, '내역 추가'),
        }),
        React.createElement(ElmInp01, {
          label: '거래 적요',
          value: '스타벅스 결제',
          onChange: () => {},
        }),
        React.createElement(ElmInp04, {
          value: '커피',
          onChange: () => {},
          placeholder: '거래 검색',
        }),
        React.createElement(ElmTxt01, {
          label: '상세 메모',
          value: '영수증 첨부 완료',
          onChange: () => {},
          maxLength: 200,
        })
      )
    );

    assert.ok(html.includes('우리집 가계부'));
    assert.ok(html.includes('운영중'));
    assert.ok(html.includes('내역 추가'));
    assert.ok(html.includes('거래 적요'));
    assert.ok(html.includes('스타벅스 결제'));
    assert.ok(html.includes('커피'));
    assert.ok(html.includes('상세 메모'));
    assert.ok(html.includes('영수증 첨부 완료'));
  });

  it('선택 및 콤보박스(ElmSel01·ElmSel02·ElmCmb01)가 옵션 목록과 선택값을 사용자에게 제공한다', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        'div',
        null,
        React.createElement(ElmSel01, {
          label: '가계부 선택',
          value: 'led-1',
          onChange: () => {},
          options: [
            { value: 'led-1', label: '생활비 가계부' },
            { value: 'led-2', label: '모임 회비' },
          ],
        }),
        React.createElement(ElmSel02, {
          label: '카테고리 필터',
          value: 'FOOD',
          onChange: () => {},
          options: [
            { value: 'FOOD', label: '식음료' },
            { value: 'MART', label: '장보기' },
          ],
        }),
        React.createElement(ElmCmb01, {
          value: '커피 쏘기',
          onChange: () => {},
          options: [{ value: '1', label: '점심 쏘기' }],
        })
      )
    );

    assert.ok(html.includes('생활비 가계부'));
    assert.ok(html.includes('모임 회비'));
    assert.ok(html.includes('카테고리 필터'));
    assert.ok(html.includes('커피 쏘기'));
  });

  it('제어 부품(ElmFlt01·ElmChk01·ElmRad01·ElmSwt01·ElmRng01)이 상태·단위·범위를 정확히 렌더링한다', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        'div',
        null,
        React.createElement(ElmFlt01, {
          label: '식비',
          count: 7,
          selected: true,
          onClick: () => {},
        }),
        React.createElement(ElmChk01, {
          checked: true,
          onChange: () => {},
          label: '고정비 자동등록',
        }),
        React.createElement(ElmRad01, {
          selected: true,
          onSelect: () => {},
          label: '개인 가계부',
        }),
        React.createElement(ElmSwt01, {
          checked: true,
          onChange: () => {},
          label: '푸시 알림',
          description: '즉시 알림 수신',
        }),
        React.createElement(ElmRng01, {
          label: '참가자 수',
          value: 4,
          min: 2,
          max: 12,
          unit: '명',
          onChange: () => {},
        })
      )
    );

    assert.ok(html.includes('식비'));
    assert.ok(html.includes('7'));
    assert.ok(html.includes('고정비 자동등록'));
    assert.ok(html.includes('개인 가계부'));
    assert.ok(html.includes('푸시 알림'));
    assert.ok(html.includes('참가자 수'));
    assert.ok(html.includes('명'));
  });

  it('상태 뱃지·아바타·네비게이션·스테퍼·탭·슬라이더가 서비스 상태와 메뉴를 렌더링한다', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        'div',
        null,
        React.createElement(ElmCnt01, { count: 12, label: '건' }),
        React.createElement(ElmStt01, { type: 'EMERALD', label: '완료됨' }),
        React.createElement(ElmStt01, { type: 'PURPLE', label: '자산이동' }),
        React.createElement(ElmPrf01, { name: '모아' }),
        React.createElement(ElmStp01, { currentStep: 2 }),
        React.createElement(ElmTab01, {
          activeTab: 'TX',
          onTabChange: () => {},
          tabs: [
            { id: 'TX', label: '거래내역', count: 5 },
            { id: 'DUTY', label: '모아당번' },
          ],
        }),
        React.createElement(
          ElmSld02,
          null,
          React.createElement('span', null, '카드1')
        ),
        React.createElement(
          ElmSld03,
          null,
          React.createElement('span', null, '칩1')
        ),
        React.createElement(ElmNav01, {
          activeItem: 'LEDGER',
          onSelect: () => {},
          items: [
            { id: 'LEDGER', label: '가계부', icon: React.createElement('span', null, 'L') },
            { id: 'GAME', label: '게임', icon: React.createElement('span', null, 'G') },
          ],
        }),
        React.createElement(ElmTre01, {
          isEditMode: false,
          data: [{ id: '1', name: '식비', count: 3, amount: 45000 }],
        })
      )
    );

    assert.ok(html.includes('12'));
    assert.ok(html.includes('완료됨'));
    assert.ok(html.includes('자산이동'));
    assert.ok(html.includes('모아'));
    assert.ok(html.includes('거래내역'));
    assert.ok(html.includes('가계부'));
    assert.ok(html.includes('식비'));
  });

  it('오버레이·오프라인 배너·토스트·플로팅 위젯이 열림/닫힘 상태에 따라 정확히 노출 또는 숨김 처리된다', () => {
    const offlineHiddenHtml = renderToStaticMarkup(
      React.createElement(
        'div',
        null,
        React.createElement(ElmOff01, { isOffline: false, pendingCount: 0 }),
        React.createElement(ElmToast01, { message: null })
      )
    );
    assert.equal(offlineHiddenHtml, '<div></div>');

    const visibleHtml = renderToStaticMarkup(
      React.createElement(
        'div',
        null,
        React.createElement(ElmOff01, { isOffline: true, pendingCount: 3 }),
        React.createElement(ElmToast01, { message: '저장되었습니다', type: 'success' }),
        React.createElement(
          ElmBsh01,
          { isOpen: true, onClose: () => {}, title: '상세 편집' },
          React.createElement('p', null, '시트 본문')
        ),
        React.createElement(ElmTip01, { text: '전체 거래 적요 텍스트' }),
        React.createElement(
          ElmHlp01,
          { title: '도움말', isOpen: true },
          React.createElement('span', null, '안내 문구')
        ),
        React.createElement(ElmFab01, { showScrollTop: true }),
        React.createElement(ElmQck01, { onOpenMoney: () => {}, onOpenDuty: () => {} })
      )
    );

    assert.ok(visibleHtml.includes('동기화 대기 3건'));
    assert.ok(visibleHtml.includes('저장되었습니다'));
    assert.ok(visibleHtml.includes('상세 편집'));
    assert.ok(visibleHtml.includes('시트 본문'));
    assert.ok(visibleHtml.includes('전체 거래 적요 텍스트'));
    assert.ok(visibleHtml.includes('도움말'));
  });

  it('ElmMkdViewer 와 ElmMkd01 이 제목·강조·목록·안전한 외부 링크를 정상 렌더링한다', () => {
    const md = '# 공지사항\n\n**중요** 내용과 [공식 문서](https://example.com/guide)를 확인하세요.\n\n- 항목 1\n- 항목 2';
    const html = renderToStaticMarkup(
      React.createElement(
        'div',
        null,
        React.createElement(ElmMkdViewer, { content: md }),
        React.createElement(ElmMkd01, { value: md, readOnly: true, defaultMode: 'preview' })
      )
    );

    assert.ok(html.includes('공지사항'));
    assert.ok(html.includes('중요'));
    assert.ok(html.includes('https://example.com/guide'));
    assert.ok(html.includes('항목 1'));
  });

  it('보안 및 접근성 서비스 계약: ElmMkdViewer XSS 링크 차단 · 스위치/라디오/모달 ARIA · 표준 z-index 를 보장한다', () => {
    const xssMd =
      '[위험1](javascript:alert(1)) [위험2](data:text/html,<script>alert(1)</script>) [안전1](/dashboard) [안전2](#top)';
    const xssHtml = renderToStaticMarkup(
      React.createElement(ElmMkdViewer, { content: xssMd })
    );
    assert.equal(xssHtml.includes('javascript:'), false);
    assert.equal(xssHtml.includes('data:text/html'), false);
    assert.ok(xssHtml.includes('위험1'));
    assert.ok(xssHtml.includes('href="/dashboard"'));
    assert.ok(xssHtml.includes('href="#top"'));

    const a11yHtml = renderToStaticMarkup(
      React.createElement(
        'div',
        null,
        React.createElement(ElmRad01, { selected: true, onSelect: () => {}, label: '라디오' }),
        React.createElement(ElmSwt01, { checked: true, onChange: () => {}, label: '스위치' }),
        React.createElement(
          ElmBsh01,
          { isOpen: true, onClose: () => {}, title: '접근성 모달' },
          React.createElement('span', null, '내용')
        ),
        React.createElement(ElmFab01, { showScrollTop: true }),
        React.createElement(ElmQck01, { onOpenMoney: () => {}, onOpenDuty: () => {} }),
        React.createElement(ElmToast01, { message: '토스트', type: 'info' })
      )
    );

    assert.ok(a11yHtml.includes('type="radio"'));
    assert.ok(a11yHtml.includes('role="switch"'));
    assert.ok(a11yHtml.includes('aria-checked="true"'));
    assert.ok(a11yHtml.includes('role="dialog"'));
    assert.ok(a11yHtml.includes('aria-modal="true"'));
    assert.equal(a11yHtml.includes('z-[9999]'), false);
    assert.ok(a11yHtml.includes('z-60'));
  });
});
