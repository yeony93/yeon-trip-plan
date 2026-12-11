// 가계부 계산: 환율, 원화 환산, 합계, 남은 현금, 정산 (PRD F12)
// 앱 상태(state.ts)를 쓰지 않는 순수한 계산만 모아 둔다 → budget.test.ts로 테스트

export type ExpCat = 'air' | 'stay' | 'food' | 'move' | 'shop' | 'sight' | 'etc';
export const EXP_CATS: Record<ExpCat, { n: string; c: string }> = {
  air: { n: '항공', c: '#4a4fd6' },
  stay: { n: '숙소', c: '#a855d4' },
  food: { n: '식비', c: '#d98e00' },
  move: { n: '교통', c: '#1f93cc' },
  shop: { n: '쇼핑', c: '#d63384' },
  sight: { n: '관광', c: '#f0533a' },
  etc: { n: '기타', c: '#6b7090' },
};
export const isExpCat = (c: unknown): c is ExpCat => typeof c === 'string' && c in EXP_CATS;

export interface Expense {
  id: string;
  day: number; // -1 = 출발 전, 0부터 = N+1일차
  title: string;
  amount: number; // 입력한 통화 기준 금액
  krw: boolean; // true = 원화, false = 현지 화폐
  pay?: Pay; // 현지 화폐일 때만 (기본 현금)
  billed?: number; // 신용카드: 나중에 받은 실제 청구 원화 (있으면 환율 대신 이 값)
  cat: ExpCat;
  payer: number; // people 순서
  split: number[]; // 나눌 사람들. 비어 있으면 모두
  placeId?: string;
}
/** 결제 수단: 현금 / 트래블카드(원화를 충전해 쓰는 카드) / 신용카드 */
export type Pay = 'cash' | 'travel' | 'card';
export const PAYS: Record<Pay, string> = { cash: '현금', card: '신용카드', travel: '트래블카드' }; // 지출 기록에 보이는 순서
export interface Exchange { local: number; krw: number; to?: 'travel' } // to 없음 = 현금 환전, 'travel' = 트래블카드 충전
export interface Budget {
  cur: string; // 현지 통화 코드 (예: 'TWD')
  exchanges: Exchange[];
  rate: number; // 직접 입력한 환율 (1 현지 통화 = rate 원). 신용카드에 쓰고, 환전 기록이 없을 때 기본값. 0이면 아직 모름
  people: string[];
  items: Expense[];
}

export const MAX_PEOPLE = 10;
export const MAX_AMOUNT = 1e12;

export const defaultBudget = (cur: string): Budget => ({ cur, exchanges: [], rate: 0, people: ['나'], items: [] });

/** 환율: 환전 기록이 있으면 (낸 원화 합 ÷ 받은 현지 화폐 합), 없으면 직접 입력한 값 */
export function rateOf(b: Budget): number {
  const l = b.exchanges.reduce((s, x) => s + x.local, 0), k = b.exchanges.reduce((s, x) => s + x.krw, 0);
  return l > 0 ? k / l : b.rate > 0 ? b.rate : 0;
}

const avg = (L: Exchange[]) => { const l = L.reduce((s, x) => s + x.local, 0); return l > 0 ? L.reduce((s, x) => s + x.krw, 0) / l : 0; };

/**
 * 결제 수단별 환율
 *  - 현금: 현금 환전 기록 평균 → 없으면 전체 환전 평균 → 직접 입력
 *  - 트래블카드: 충전 기록 평균 → 없으면 전체 환전 평균 → 직접 입력
 *  - 신용카드: 직접 입력 → 없으면 전체 환전 평균
 */
export type Rates = Record<Pay, number>;
export function ratesOf(b: Budget): Rates {
  const all = avg(b.exchanges), base = all || (b.rate > 0 ? b.rate : 0);
  return {
    cash: avg(b.exchanges.filter(x => x.to !== 'travel')) || base,
    travel: avg(b.exchanges.filter(x => x.to === 'travel')) || base,
    card: b.rate > 0 ? b.rate : all,
  };
}

/** 지출 하나의 원화 금액 (환율을 모르면 현지 화폐 지출은 0). 신용카드는 청구 원화가 있으면 그 값 */
export function toKrw(e: Expense, r: Rates): number {
  if (e.krw) return e.amount;
  const p = e.pay ?? 'cash';
  if (p === 'card' && e.billed) return e.billed;
  return e.amount * r[p];
}

/** 여행 기간이 줄어 범위를 벗어난 날은 마지막 날로 본다 */
export const dayOf = (e: Expense, nDays: number): number => e.day < 0 ? -1 : Math.min(e.day, nDays - 1);

/** 나눌 사람 목록 (비어 있거나 잘못된 값이면 모두) */
export function splitOf(e: Expense, nPeople: number): number[] {
  const s = [...new Set(e.split)].filter(i => Number.isInteger(i) && i >= 0 && i < nPeople);
  return s.length ? s : Array.from({ length: nPeople }, (_, i) => i);
}

export interface Wallet { exchanged: number; spent: number; left: number }
export interface Summary {
  rate: number;
  rates: Rates;
  total: number; // 여행 총비용 (원)
  pre: number; // 출발 전 경비 (원)
  trip: number; // 현지 지출 (원 환산)
  tripLocal: number; // 현지 지출 중 현지 화폐로 적은 금액 합
  perPerson: number;
  cash: Wallet | null; // 현금 환전 기록이 있을 때만
  travel: Wallet | null; // 트래블카드 충전 기록이 있을 때만
  byCat: { cat: ExpCat; krw: number }[]; // 많은 순
  byDay: number[]; // [출발 전, 1일차, 2일차, ...] 원화 합계
  noRate: boolean; // 환율을 몰라서 원화로 못 바꾼 지출이 있음
}

export function summarize(b: Budget, nDays: number): Summary {
  const rate = rateOf(b), rates = ratesOf(b);
  let pre = 0, trip = 0, tripLocal = 0, spentCash = 0, spentTravel = 0, noRate = false;
  const cat = new Map<ExpCat, number>();
  const byDay = Array<number>(nDays + 1).fill(0);
  for (const e of b.items) {
    const v = toKrw(e, rates), d = dayOf(e, nDays);
    if (!e.krw && v <= 0) noRate = true;
    if (d < 0) pre += v; else trip += v;
    if (d >= 0 && !e.krw) tripLocal += e.amount;
    if (!e.krw && (e.pay ?? 'cash') === 'cash') spentCash += e.amount;
    if (!e.krw && e.pay === 'travel') spentTravel += e.amount;
    byDay[d + 1] += v;
    cat.set(e.cat, (cat.get(e.cat) ?? 0) + v);
  }
  const wallet = (L: Exchange[], spent: number): Wallet | null => {
    const exchanged = L.reduce((s, x) => s + x.local, 0);
    return exchanged > 0 ? { exchanged, spent, left: exchanged - spent } : null;
  };
  const total = pre + trip;
  return {
    rate, rates, total, pre, trip, tripLocal, noRate, byDay,
    perPerson: total / Math.max(1, b.people.length),
    cash: wallet(b.exchanges.filter(x => x.to !== 'travel'), spentCash),
    travel: wallet(b.exchanges.filter(x => x.to === 'travel'), spentTravel),
    byCat: [...cat].filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]).map(([c, krw]) => ({ cat: c, krw })),
  };
}

export interface Transfer { from: number; to: number; amt: number }
export interface Settlement { paid: number[]; used: number[]; transfers: Transfer[] }

/**
 * 정산: 각자 낸 돈 − 쓴 돈을 계산하고, 보내는 횟수가 적게 "누가 누구에게 얼마"를 만든다.
 * 금액은 원 단위에서 반올림한다 (그래서 1~2원 차이가 날 수 있다).
 */
export function settle(b: Budget): Settlement {
  const n = b.people.length, rates = ratesOf(b);
  const paid = Array<number>(n).fill(0), used = Array<number>(n).fill(0);
  for (const e of b.items) {
    const v = toKrw(e, rates);
    paid[Number.isInteger(e.payer) && e.payer >= 0 && e.payer < n ? e.payer : 0] += v;
    const sp = splitOf(e, n);
    sp.forEach(i => { used[i] += v / sp.length; });
  }
  const bal = paid.map((p, i) => p - used[i]);
  const cred = bal.map((v, i) => ({ i, v })).filter(x => x.v >= 0.5);
  const debt = bal.map((v, i) => ({ i, v: -v })).filter(x => x.v >= 0.5);
  const transfers: Transfer[] = [];
  const pay = (d: { i: number; v: number }, c: { i: number; v: number }, amt: number) => {
    transfers.push({ from: d.i, to: c.i, amt: Math.round(amt) });
    d.v -= amt; c.v -= amt;
  };
  // 1) 받을 돈과 보낼 돈이 딱 맞는 사람끼리 먼저 (한 번에 끝나게)
  for (const d of debt) {
    const c = cred.find(x => x.v >= 0.5 && Math.abs(x.v - d.v) < 0.5);
    if (c) pay(d, c, d.v);
  }
  // 2) 나머지는 많이 보낼 사람 → 많이 받을 사람 순서로
  for (;;) {
    const d = debt.filter(x => x.v >= 0.5).sort((x, y) => y.v - x.v)[0];
    const c = cred.filter(x => x.v >= 0.5).sort((x, y) => y.v - x.v)[0];
    if (!d || !c) break;
    pay(d, c, Math.min(d.v, c.v));
  }
  return { paid: paid.map(Math.round), used: used.map(Math.round), transfers: transfers.filter(t => t.amt > 0) };
}

/**
 * 사람 지우기. 그 사람이 낸 지출이 있으면 지우지 않고 false.
 * 나눌 사람 목록의 순서 번호를 하나씩 당겨 맞춘다.
 */
export function removePerson(b: Budget, idx: number): boolean {
  if (b.people.length <= 1 || b.items.some(e => e.payer === idx)) return false;
  b.people.splice(idx, 1);
  for (const e of b.items) {
    if (e.payer > idx) e.payer--;
    if (!e.split.length) continue;
    const s = e.split.filter(i => i !== idx).map(i => i > idx ? i - 1 : i);
    e.split = s.length ? s : [e.payer]; // 지운 사람만 나누던 지출은 낸 사람 몫으로
  }
  return true;
}

/** "1,250" 같은 입력 → 숫자. 쓸 수 없으면 NaN */
export function parseAmount(s: string): number {
  const t = s.replace(/[,\s원]/g, '');
  if (!/^\d+(\.\d+)?$/.test(t)) return NaN;
  const n = +t;
  return n > 0 && n < MAX_AMOUNT ? Math.round(n * 100) / 100 : NaN;
}

const num = (v: unknown) => typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
const pos = (v: unknown) => { const n = num(v); return Number.isFinite(n) && n > 0 && n < MAX_AMOUNT ? n : NaN; };

/** 불러온 가계부 데이터 검사 (백업·저장값). 못 쓰는 값은 버리거나 기본값으로 */
export function normBudget(o: any, fallbackCur: string): Budget {
  const people: string[] = (Array.isArray(o?.people) ? o.people : [])
    .filter((p: unknown) => typeof p === 'string' && p.trim()).map((p: string) => p.trim().slice(0, 20)).slice(0, MAX_PEOPLE);
  if (!people.length) people.push('나');
  const n = people.length;
  const exchanges: Exchange[] = (Array.isArray(o?.exchanges) ? o.exchanges : [])
    .map((x: any): Exchange => ({ local: pos(x?.local), krw: pos(x?.krw), ...(x?.to === 'travel' ? { to: 'travel' as const } : {}) }))
    .filter((x: Exchange) => !isNaN(x.local) && !isNaN(x.krw)).slice(0, 50);
  const items: Expense[] = (Array.isArray(o?.items) ? o.items : []).slice(0, 2000).flatMap((e: any): Expense[] => {
    const amount = pos(e?.amount);
    if (!e || isNaN(amount)) return [];
    const day = Number.isInteger(e.day) ? Math.max(-1, Math.min(29, e.day)) : -1;
    const r: Expense = {
      id: String(e.id || Math.random().toString(36).slice(2, 9)),
      day, title: String(e.title ?? '').trim().slice(0, 60), amount, krw: !!e.krw,
      cat: isExpCat(e.cat) ? e.cat : 'etc',
      payer: Number.isInteger(e.payer) && e.payer >= 0 && e.payer < n ? e.payer : 0,
      split: Array.isArray(e.split) ? [...new Set<number>(e.split.filter((i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < n))] : [],
    };
    if (!r.krw) r.pay = e.pay === 'card' || e.pay === 'travel' ? e.pay : 'cash';
    if (r.pay === 'card' && !isNaN(pos(e.billed))) r.billed = Math.round(pos(e.billed));
    if (typeof e.placeId === 'string' && e.placeId) r.placeId = e.placeId.slice(0, 40);
    return [r];
  });
  const rate = num(o?.rate);
  return {
    cur: typeof o?.cur === 'string' && /^[A-Z]{3}$/.test(o.cur) ? o.cur : fallbackCur,
    exchanges, rate: Number.isFinite(rate) && rate > 0 && rate < 1e6 ? rate : 0, people, items,
  };
}

// ---- 화면에 보여줄 숫자 모양 ----
export const won = (n: number) => Math.round(n).toLocaleString('ko-KR') + '원';
export const money = (n: number, cur: string) => n.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + ' ' + cur;
/** 환율 숫자: 43.2 / 9.05 / 0.0551 처럼 크기에 맞춰 소수 자리 */
export const fmtRate = (r: number) => r.toLocaleString('ko-KR', { maximumFractionDigits: r >= 100 ? 1 : r >= 1 ? 2 : 4 });
