import { describe, it, expect } from 'vitest';
import { rateOf, ratesOf, summarize, settle, removePerson, parseAmount, normBudget, defaultBudget, fmtRate } from './budget.ts';
import type { Budget, Expense } from './budget.ts';

let n = 0;
const E = (o: Partial<Expense>): Expense => ({ id: 'e' + n++, day: 0, title: '', amount: 0, krw: false, cat: 'etc', payer: 0, split: [], ...o });
const B = (o: Partial<Budget>): Budget => ({ ...defaultBudget('TWD'), ...o });

describe('환율', () => {
  it('환전 기록 한 번: 낸 원화 ÷ 받은 현지 화폐', () => {
    expect(rateOf(B({ exchanges: [{ local: 30000, krw: 1296000 }] }))).toBeCloseTo(43.2);
  });
  it('환전 여러 번: 합계로 평균 환율', () => {
    const b = B({ exchanges: [{ local: 20000, krw: 860000 }, { local: 10000, krw: 440000 }] });
    expect(rateOf(b)).toBeCloseTo(1300000 / 30000);
  });
  it('환전 기록이 있으면 직접 입력한 환율보다 환전 기록이 먼저', () => {
    expect(rateOf(B({ rate: 50, exchanges: [{ local: 100, krw: 4000 }] }))).toBe(40);
  });
  it('환전 기록이 없으면 직접 입력한 환율, 그것도 없으면 0', () => {
    expect(rateOf(B({ rate: 9.05 }))).toBe(9.05);
    expect(rateOf(B({}))).toBe(0);
  });
});

describe('합계와 남은 현금', () => {
  const b = B({
    exchanges: [{ local: 30000, krw: 1296000 }],
    items: [
      E({ day: -1, amount: 600000, krw: true, cat: 'air' }), // 출발 전 항공권 (원화)
      E({ day: 0, amount: 1250, pay: 'cash', cat: 'food' }), // 1일차 현금
      E({ day: 1, amount: 1000, pay: 'card', cat: 'shop' }), // 2일차 카드
      E({ day: 1, amount: 5000, krw: true, cat: 'etc' }), // 현지에서 원화 결제
    ],
  });
  const s = summarize(b, 4);
  it('출발 전 원화 경비는 그대로, 현지 화폐는 환전한 환율로 원화 환산', () => {
    expect(s.pre).toBe(600000);
    expect(s.trip).toBeCloseTo(1250 * 43.2 + 1000 * 43.2 + 5000);
    expect(s.total).toBeCloseTo(600000 + 54000 + 43200 + 5000);
    expect(s.tripLocal).toBe(2250);
  });
  it('남은 현금: 카드 지출과 원화 지출은 빼지 않는다', () => {
    expect(s.cash).toEqual({ exchanged: 30000, spent: 1250, left: 28750 });
  });
  it('분류별(많은 순)과 날짜별 합계 (출발 전 포함)', () => {
    expect(s.byCat.map(c => c.cat)).toEqual(['air', 'food', 'shop', 'etc']);
    expect(s.byDay[0]).toBe(600000);
    expect(s.byDay[1]).toBeCloseTo(54000);
    expect(s.byDay[2]).toBeCloseTo(48200);
  });
  it('환전 기록이 없으면 남은 현금은 없음', () => {
    expect(summarize(B({ rate: 43 }), 3).cash).toBeNull();
  });
  it('환율을 모르면 현지 화폐 지출은 원화 0으로 보고 noRate 표시', () => {
    const t = summarize(B({ items: [E({ amount: 100 }), E({ day: -1, amount: 1000, krw: true })] }), 2);
    expect(t.noRate).toBe(true);
    expect(t.total).toBe(1000);
  });
  it('여행 기간이 줄어 범위를 벗어난 날은 마지막 날로', () => {
    const t = summarize(B({ rate: 10, items: [E({ day: 5, amount: 10 })] }), 2);
    expect(t.byDay).toEqual([0, 0, 100]);
  });
  it('1인당 = 총비용 ÷ 사람 수', () => {
    expect(summarize(B({ people: ['나', '민지'], items: [E({ day: -1, amount: 10000, krw: true })] }), 1).perPerson).toBe(5000);
  });
});

describe('정산', () => {
  it('혼자면 보낼 돈이 없다', () => {
    expect(settle(B({ items: [E({ amount: 1000, krw: true })] })).transfers).toEqual([]);
  });
  it('2명: 원화·현지 화폐 섞어서', () => {
    const b = B({
      people: ['나', '민지'], rate: 40,
      items: [E({ amount: 100000, krw: true, payer: 0 }), E({ amount: 1000, payer: 1 })], // 나 100,000원 / 민지 1,000 TWD = 40,000원
    });
    const s = settle(b);
    expect(s.paid).toEqual([100000, 40000]);
    expect(s.used).toEqual([70000, 70000]);
    expect(s.transfers).toEqual([{ from: 1, to: 0, amt: 30000 }]);
  });
  it('3명: 보내는 횟수가 적게 (2번)', () => {
    const b = B({
      people: ['A', 'B', 'C'],
      items: [E({ amount: 90000, krw: true, payer: 0 }), E({ amount: 30000, krw: true, payer: 1 })],
    });
    const s = settle(b);
    expect(s.used).toEqual([40000, 40000, 40000]);
    expect(s.transfers).toHaveLength(2);
    expect(s.transfers).toContainEqual({ from: 2, to: 0, amt: 40000 });
    expect(s.transfers).toContainEqual({ from: 1, to: 0, amt: 10000 });
  });
  it('4명: 받을 돈과 보낼 돈이 딱 맞는 사람끼리 먼저 이어 준다', () => {
    // A +20,000 / B +30,000 / C -20,000 / D -30,000 → C→A, D→B 두 번이면 끝
    const b = B({
      people: ['A', 'B', 'C', 'D'],
      items: [E({ amount: 40000, krw: true, payer: 0, split: [0, 2] }), E({ amount: 60000, krw: true, payer: 1, split: [1, 3] })],
    });
    const s = settle(b);
    expect(s.transfers).toHaveLength(2);
    expect(s.transfers).toContainEqual({ from: 2, to: 0, amt: 20000 });
    expect(s.transfers).toContainEqual({ from: 3, to: 1, amt: 30000 });
  });
  it('일부만 나누기: 나눌 사람에 든 사람만 부담', () => {
    const b = B({ people: ['나', '민지', '지호'], items: [E({ amount: 20000, krw: true, payer: 0, split: [0, 1] })] });
    const s = settle(b);
    expect(s.used).toEqual([10000, 10000, 0]);
    expect(s.transfers).toEqual([{ from: 1, to: 0, amt: 10000 }]);
  });
  it('반올림: 10,000원을 3명이 나누면 3,333원씩 (원 단위)', () => {
    const b = B({ people: ['A', 'B', 'C'], items: [E({ amount: 10000, krw: true, payer: 0 })] });
    const s = settle(b);
    expect(s.used).toEqual([3333, 3333, 3333]);
    expect(s.transfers.map(t => t.amt)).toEqual([3333, 3333]);
  });
  it('현지 화폐 지출은 환전한 환율로 원화 환산해서 정산 (소수점도 반올림)', () => {
    const b = B({ people: ['나', '민지'], exchanges: [{ local: 30000, krw: 1296000 }], items: [E({ amount: 1250, payer: 1 })] });
    expect(settle(b).transfers).toEqual([{ from: 0, to: 1, amt: 27000 }]);
  });
});

describe('사람 지우기', () => {
  it('낸 지출이 있으면 지울 수 없다', () => {
    const b = B({ people: ['나', '민지'], items: [E({ payer: 1 })] });
    expect(removePerson(b, 1)).toBe(false);
    expect(b.people).toEqual(['나', '민지']);
  });
  it('지우면 뒤 사람들의 순서 번호를 당긴다', () => {
    const b = B({ people: ['A', 'B', 'C'], items: [E({ payer: 2, split: [1, 2] }), E({ payer: 0, split: [1] })] });
    expect(removePerson(b, 1)).toBe(true);
    expect(b.people).toEqual(['A', 'C']);
    expect(b.items[0]).toMatchObject({ payer: 1, split: [1] });
    expect(b.items[1]).toMatchObject({ payer: 0, split: [0] }); // B만 나누던 지출 → 낸 사람 몫
  });
  it('한 명만 남으면 지울 수 없다', () => {
    expect(removePerson(B({}), 0)).toBe(false);
  });
});

describe('금액 입력과 데이터 검사', () => {
  it('쉼표·원 글자 허용, 0이나 글자는 안 됨', () => {
    expect(parseAmount('1,250')).toBe(1250);
    expect(parseAmount('600,000원')).toBe(600000);
    expect(parseAmount('12.5')).toBe(12.5);
    expect(parseAmount('0')).toBeNaN();
    expect(parseAmount('abc')).toBeNaN();
    expect(parseAmount('-5')).toBeNaN();
  });
  it('이상한 값은 버리거나 기본값으로', () => {
    const b = normBudget({
      cur: 'twd', rate: -3, people: ['', '나', 7],
      exchanges: [{ local: 100, krw: 4000 }, { local: 0, krw: 5 }],
      items: [{ amount: 'x' }, { day: 2, amount: 50, payer: 9, split: [0, 0, 5], cat: 'zzz', pay: 'card' }, { day: 1, amount: 10, krw: true, pay: 'card' }],
    }, 'JPY');
    expect(b.cur).toBe('JPY');
    expect(b.rate).toBe(0);
    expect(b.people).toEqual(['나']);
    expect(b.exchanges).toEqual([{ local: 100, krw: 4000 }]);
    expect(b.items).toHaveLength(2);
    expect(b.items[0]).toMatchObject({ day: 2, amount: 50, payer: 0, split: [0], cat: 'etc', pay: 'card', krw: false });
    expect(b.items[1].pay).toBeUndefined();
  });
  it('환율 표시 자릿수', () => {
    expect(fmtRate(43.2)).toBe('43.2');
    expect(fmtRate(1296000 / 30000)).toBe('43.2');
    expect(fmtRate(9.0512)).toBe('9.05');
    expect(fmtRate(0.05512)).toBe('0.0551');
  });
});

describe('결제 수단: 현금 · 신용카드 · 트래블카드', () => {
  // 현금 30,000 TWD = 1,296,000원 (43.2) / 트래블카드 10,000 TWD = 420,000원 (42)
  const ex = [{ local: 30000, krw: 1296000 }, { local: 10000, krw: 420000, to: 'travel' as const }];
  it('환율은 결제 수단별로 따로', () => {
    const r = ratesOf(B({ exchanges: ex, rate: 44 }));
    expect(r.cash).toBeCloseTo(43.2);
    expect(r.travel).toBeCloseTo(42);
    expect(r.card).toBe(44); // 신용카드는 직접 넣은 환율
  });
  it('신용카드 환율을 안 넣으면 전체 환전 평균, 충전 기록이 없으면 트래블카드도 평균', () => {
    expect(ratesOf(B({ exchanges: ex })).card).toBeCloseTo(1716000 / 40000);
    expect(ratesOf(B({ exchanges: [ex[0]] })).travel).toBeCloseTo(43.2);
  });
  it('남은 현금과 트래블카드 잔액을 따로 계산', () => {
    const s = summarize(B({ exchanges: ex, rate: 44, items: [
      E({ amount: 1000, pay: 'cash' }), E({ amount: 500, pay: 'travel' }), E({ amount: 2000, pay: 'card' }),
    ] }), 2);
    expect(s.cash).toEqual({ exchanged: 30000, spent: 1000, left: 29000 });
    expect(s.travel).toEqual({ exchanged: 10000, spent: 500, left: 9500 });
    expect(s.trip).toBeCloseTo(1000 * 43.2 + 500 * 42 + 2000 * 44);
  });
  it('신용카드는 청구된 원화가 있으면 그 값', () => {
    const s = summarize(B({ rate: 44, items: [E({ amount: 2000, pay: 'card', billed: 90500 })] }), 2);
    expect(s.trip).toBe(90500);
  });
  it('불러오기: 트래블카드 충전·결제와 청구 원화를 지킨다', () => {
    const b = normBudget({ exchanges: [{ local: 100, krw: 4000, to: 'travel' }, { local: 50, krw: 2000, to: 'x' }],
      items: [{ day: 0, amount: 10, pay: 'travel' }, { day: 0, amount: 20, pay: 'card', billed: '880' }, { day: 0, amount: 5, pay: 'cash', billed: 1 }] }, 'TWD');
    expect(b.exchanges).toEqual([{ local: 100, krw: 4000, to: 'travel' }, { local: 50, krw: 2000 }]);
    expect(b.items.map(e => [e.pay, e.billed])).toEqual([['travel', undefined], ['card', 880], ['cash', undefined]]);
  });
});
