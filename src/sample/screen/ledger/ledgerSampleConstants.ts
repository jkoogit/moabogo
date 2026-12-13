import { useRef, useEffect } from 'react';
import type { CardStatementSummary } from '../../../widgets/ledger/types';

// ============================================================================
// 2026년 10월 6대 카드사 실제 청구 데이터셋 (SSOT 기준 원장)
// - 우리, 국민, 농협, 현대, 삼성, BC바로카드
// - 총 청구: 6,029,542원 / 11월 소멸 예정 할부: -604,083원 / 리볼빙: 690,942원
// ============================================================================
export const OCTOBER_CARD_STATEMENTS: CardStatementSummary[] = [
  {
    cardCode: 'WOORI',
    cardName: '우리카드',
    cardAlias: '(V280) 다둥이행복카드',
    logoColor: 'from-blue-600 to-indigo-700',
    paymentDate: '2026.10.20',
    account: '우리은행 100*******157',
    totalBilled: 3665304,
    lumpSum: 3307888,
    installment: 357416,
    fees: 0,
    benefitDiscount: 26100,
    notableItems: [
      '탑(Top)명문보습학원 580,000원 + 480,000원 (106만 원 집중)',
      '4대사회보험 302,671원 (15.2만 + 15.0만)',
      '신한라이프/KB손보/AIA 등 보험료 300,825원',
      '도깨비 식자재 마트 8건 (약 12만 원 장보기)',
      '건강보험_엘카드 204,083원 (3/3회차 최종 완납!)',
      '대원체육관 153,333원 (3/2회차, 잔여 1회)',
    ],
    installmentAlert: '🎉 건강보험(20.4만 원) 3/3회차 완납으로 11월 청구 소멸!',
  },
  {
    cardCode: 'KB',
    cardName: 'KB국민카드',
    cardAlias: 'T-Premium KB국민 / 쿠팡 와우',
    logoColor: 'from-amber-500 to-yellow-600',
    paymentDate: '2026.10.23',
    account: '국민은행 435001-***-422',
    totalBilled: 701208,
    lumpSum: 0,
    installment: 10266,
    revolving: 690942,
    fees: 0,
    benefitDiscount: 299,
    notableItems: [
      '일부결제금액이월약정(리볼빙) 약정비율 100% (당월 전액 청구 690,942원)',
      'KB아파트관리비 355,140원 (공과금 정기결제)',
      '예스코 도시가스 34,620원 (자동납부)',
      '쿠팡(쿠페이) 8건 합산 약 301,182원',
      '쿠팡 할부 10,266원 (3/2회차, 잔여 1회)',
    ],
    installmentAlert: '⚠️ 리볼빙 수수료율 연 14.1% 활성 상태 - 100% 완납 유지 필수',
  },
  {
    cardCode: 'NH',
    cardName: 'NH농협카드',
    cardAlias: '조경국(W457)라이트 카드',
    logoColor: 'from-emerald-600 to-green-700',
    paymentDate: '2026.10.23',
    account: '우리은행 100********57',
    totalBilled: 562660,
    lumpSum: 472730,
    installment: 88890,
    fees: 1040,
    benefitDiscount: 1797,
    notableItems: [
      'SKT 통신요금 자동이체 114,340원',
      '메리츠화재해상보험 9건 합산 249,860원',
      '에스케이텔레콤 24개월 중 14회차 19,500원 (수수료 1,040원, 잔여 10회)',
      '네이버페이 6개월 중 5회차 68,350원 (잔여 1회)',
      'LG U+ 통신 1,110원',
    ],
    installmentAlert: '네이버페이(6.8만 원) 다음 달 6/6회차 완납 예정',
  },
  {
    cardCode: 'HYUNDAI',
    cardName: '현대카드',
    cardAlias: '본인 네이버 현대카드',
    logoColor: 'from-slate-800 to-zinc-950',
    paymentDate: '2026.10.20',
    account: '우리은행 계좌',
    totalBilled: 560450,
    lumpSum: 150450,
    installment: 400000,
    fees: 10000,
    benefitDiscount: 0,
    notableItems: [
      '밝은미소이치과의원 400,000원 (총 120만 원 중 3/3회차 최종 완납!)',
      '연회비 청구 10,000원 (네이버 현대카드 본인)',
      '콩팥전문 외식 57,000원',
      '토스페이먼츠(비바리퍼블리카) 2건 56,600원',
      '네이버플러스 멤버십 4,900원, GS25 3,000원',
    ],
    installmentAlert: '🎉 치과 3/3회차 완납! 11월부터 무려 40만 원 청구 소멸!',
  },
  {
    cardCode: 'SAMSUNG',
    cardName: '삼성카드',
    cardAlias: '국민행복 삼성카드 V2',
    logoColor: 'from-blue-700 to-sky-800',
    paymentDate: '2026.10.19',
    account: '우리은행 1002-2**',
    totalBilled: 499100,
    lumpSum: 0,
    installment: 499100,
    fees: 0,
    benefitDiscount: 20448,
    notableItems: [
      '전액 무이자 할부 3건으로 구성 (일시불 0원)',
      'DB손해보험 90,700원 (5개월 중 2회차, 잔여 3회)',
      '(주)딴지그룹 345,500원 (3개월 중 2회차, 잔여 1회)',
      '(주)딴지그룹 62,900원 (3개월 중 1회차, 잔여 2회)',
    ],
    installmentAlert: '딴지그룹(34.5만 원) 11월 3/3회차 완납 예정',
  },
  {
    cardCode: 'BC',
    cardName: 'BC 바로카드',
    cardAlias: 'BC 바로 K-패스 (후불교통)',
    logoColor: 'from-rose-600 to-red-700',
    paymentDate: '2026.10월 정산',
    account: '후불교통 자동결제',
    totalBilled: 40820,
    lumpSum: 63000,
    installment: 0,
    fees: 0,
    benefitDiscount: 22180,
    notableItems: [
      '9월 매일 대중교통 후불 이용액 63,000원 (1,550원 + 환승 200원)',
      'K-패스 정부/지자체 환급금 -22,180원 자동 차감 상계',
      '최종 실교통비 청구 40,820원',
    ],
    installmentAlert: '대중교통 혜택 환급금 22,180원 차감 적용 완료',
  },
];

/**
 * [태스크 0011-01 / 이벤트 전파 차단] 브라우저 기본 스크롤 전파 차단 및 수평 휠 변환 훅
 * 브라우저의 기본 Passive Event Listener 메커니즘을 해결하기 위해 DOM 레벨에서 직접
 * { passive: false } 로 리스너를 바인딩하여 e.preventDefault()와 e.stopPropagation()을
 * 100% 무조건 보장하고, 윈도우/배경이 덜컹거리며 수직 스크롤되는 현상을 원천 방어합니다.
 */
export function useNonPassiveHorizontalScroll<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      // 휠 이벤트가 수직(deltaY) 또는 수평(deltaX)으로 발생했을 때
      const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (delta !== 0) {
        // 배경(Window / Document / Main Container)으로의 스크롤 전파 및 브라우저 기본 수직 스크롤 100% 차단
        e.preventDefault();
        e.stopPropagation();
        el.scrollLeft += delta;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      e.stopPropagation();
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('touchmove', handleTouchMove, { passive: true });

    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('touchmove', handleTouchMove);
    };
  }, []);

  return ref;
}
