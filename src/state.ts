// 여행 데이터(Trip), 화면 상태, 저장, 되돌리기, 백업 데이터 검사(norm)

import { normBudget, defaultBudget } from './budget.ts';
import type { Budget, Expense } from './budget.ts';
import { curForDest } from './cities.ts';

export type Category = 'stay' | 'air' | 'sight' | 'food' | 'cafe' | 'shop' | 'etc';

export interface Place {
  id: string;
  name: string;
  cat: Category;
  lat: number;
  lng: number;
  dur: number; // 머무는 시간(분)
  memo: string;
  url?: string; // 붙여넣은 구글맵 링크 원본 (선택)
}

export interface DayEntry { k: string; p: string; done?: boolean; at?: string } // at: 직접 넣은 시간 "HH:MM" (넣지 않으면 시간 없음)

export interface Trip {
  title: string;
  start: string; // YYYY-MM-DD
  places: Place[];
  days: DayEntry[][];
  st: string[]; // 날짜별 출발 시각 HH:MM
  isSample?: boolean;
  dest?: { name: string; lat?: number; lng?: number }; // 여행지. 좌표는 인기 도시 목록에서 골랐을 때만
  autoTitle?: boolean; // true면 날짜가 바뀔 때 제목의 "N박 N일"도 같이 바꾼다
  checklist?: CheckItem[]; // 준비물·할 일 (v0.5). 예전 여행에는 없다
  budget?: Budget; // 가계부 (v0.5). 없으면 가계부를 처음 고칠 때 만든다
}

/** 지금 여행의 가계부. 없으면 여행지 통화로 빈 가계부를 만든다 (고치면 commit 때 저장됨) */
export const budgetOf = (t: Trip): Budget => t.budget ??= defaultBudget(curForDest(t.dest?.name));

// ---- 체크리스트 (PRD F15) ----
// 분류(구분) 없이 한 줄 목록. 예전 데이터의 cat 값은 불러올 때 버린다
export interface CheckItem { id: string; text: string; done: boolean }
const CK_DEFAULT: string[] = [
  '여권 (남은 기간 6개월 이상)', '항공권 e-티켓', '숙소 예약 확인', '여행자 보험', '환전·트래블카드',
  '휴대폰 충전기', '보조배터리', '유심·eSIM', '멀티 어댑터', '이어폰',
  '갈아입을 옷', '편한 신발', '세면도구', '상비약',
  '구글맵 오프라인 지도 받기', '일정 백업해 두기',
];
/** 새 여행에 넣는 기본 체크리스트 16개. done에 든 순서(0부터)는 체크된 상태로 */
export const defaultChecklist = (done: number[] = []): CheckItem[] =>
  CK_DEFAULT.map((text, i) => ({ id: uid(), text, done: done.includes(i) }));

export const MAX_DAYS = 30;

/** 장소 색은 진한 핑크 하나로 통일 (숙소·공항은 반짝이 효과로 구분) */
const PINK = '#d63384';
export const CATS: Record<Category, { n: string; c: string }> = {
  stay: { n: '숙소', c: PINK },
  air: { n: '공항', c: PINK },
  sight: { n: '관광', c: PINK },
  food: { n: '맛집', c: PINK },
  cafe: { n: '카페', c: PINK },
  shop: { n: '쇼핑', c: PINK },
  etc: { n: '기타', c: PINK },
};
/** 숙소·공항: 중요한 장소라 반짝이 효과 */
export const isKey = (c: Category): boolean => c === 'stay' || c === 'air';
export const DURS = [0, 15, 30, 45, 60, 90, 120, 180, 240, 360, 480];
const WD = '일월화수목금토';
const KEY = 'trip-planner-v1';

export const uid = () => Math.random().toString(36).slice(2, 9);
const isCat = (c: unknown): c is Category => typeof c === 'string' && c in CATS;

const ymd = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export function today(): string { return ymd(new Date()); }

/** 'YYYY-MM-DD'에 n일을 더한 날짜 */
export function addDays(s: string, n: number): string { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); }
/** a부터 b까지 며칠 차이인지 (같은 날이면 0) */
export function daysBetween(a: string, b: string): number { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5); }

/** 일수 → "3박 4일", 하루면 "당일치기" */
export const nightsTxt = (n: number) => n <= 1 ? '당일치기' : `${n - 1}박 ${n}일`;
/** 자동 제목: "타이베이 3박 4일" */
export const tripTitle = (dest: string, n: number) => `${dest ? dest + ' ' : ''}${nightsTxt(n)}`.slice(0, 30);

const P = (id: string, name: string, cat: Category, lat: number, lng: number, dur: number, memo = ''): Place =>
  ({ id, name, cat, lat, lng, dur, memo });
let xn = 0;
const X = (day: number, title: string, amount: number, cat: Expense['cat'], payer: number, o: Partial<Expense> = {}): Expense =>
  ({ id: 'x' + xn++, day, title, amount, krw: day < 0, cat, payer, split: [], ...(day < 0 ? {} : { pay: 'cash' as const }), ...o });

export const SAMPLE = () => ({
  title: '타이베이 3박 4일', start: '2026-12-18', isSample: true, st: ['14:00', '09:30', '08:30', '09:00'],
  dest: { name: '타이베이', lat: 25.0418, lng: 121.5360 }, autoTitle: true,
  checklist: defaultChecklist([0, 1, 2, 5, 6, 10]), // 여권·항공권·숙소·충전기·보조배터리·옷은 챙긴 상태
  // 가계부 예시: 둘이서 30,000 TWD를 1,296,000원에 환전 (1 TWD = 43.2원)
  budget: {
    cur: 'TWD', exchanges: [{ local: 30000, krw: 1296000 }], rate: 0, people: ['나', '민지'],
    items: [
      X(-1, '타이베이 왕복 항공권 2명', 600000, 'air', 0),
      X(-1, '시먼딩 숙소 3박', 300000, 'stay', 1),
      X(0, 'MRT 이지카드 충전 2장', 1000, 'move', 0),
      X(0, '아종면선 곱창국수', 150, 'food', 0, { placeId: 'p3' }),
      X(0, '닝샤 야시장 간식', 480, 'food', 1, { placeId: 'p4' }),
      X(1, '딘타이펑', 1250, 'food', 1, { placeId: 'p6' }),
      X(1, '망고빙수', 360, 'food', 0, { placeId: 'p7' }),
      X(1, '타이베이 101 전망대', 1200, 'sight', 0, { placeId: 'p8', pay: 'card' }),
      X(2, '예류·스펀·지우펀 택시 투어', 4000, 'move', 1),
      X(3, '써니힐스 펑리수 선물', 1700, 'shop', 0, { placeId: 'p14', pay: 'card' }),
    ],
  },
  places: [
    P('h', '시먼딩 숙소', 'stay', 25.0421, 121.5070, 0, '체크인 15:00, 짐 먼저 맡기기'),
    P('p1', '룽산사', 'sight', 25.0372, 121.4999, 40, '향은 입구에서 무료로 나눠줌'),
    P('p2', '시먼딩 거리', 'shop', 25.0422, 121.5078, 90),
    P('p3', '아종면선 시먼점', 'food', 25.0435, 121.5075, 20, '서서 먹는 곱창국수, 줄 빨리 줄어듦'),
    P('p4', '닝샤 야시장', 'food', 25.0560, 121.5153, 60, '굴전, 토란볼 꼭 먹기'),
    P('p5', '중정기념당', 'sight', 25.0347, 121.5219, 60, '정시마다 근위병 교대식'),
    P('p6', '딘타이펑 신의 본점', 'food', 25.0335, 121.5300, 60, '번호표 먼저 받고 융캉제 구경'),
    P('p7', '스무시 하우스 망고빙수', 'cafe', 25.0322, 121.5296, 40),
    P('p8', '타이베이 101 전망대', 'sight', 25.0340, 121.5645, 90, '일몰 30분 전 입장'),
    P('p9', '라오허제 야시장', 'food', 25.0510, 121.5775, 60, '입구 후추빵은 줄 서도 먹기'),
    P('p10', '예류 지질공원', 'sight', 25.2066, 121.6900, 120, '여왕머리 바위는 줄이 길어요'),
    P('p11', '스펀 천등 날리기', 'sight', 25.0420, 121.7750, 90, '천등 색깔마다 소원 뜻이 달라요'),
    P('p12', '지우펀 옛거리', 'sight', 25.1092, 121.8452, 120, '홍등 켜지는 해 질 녘이 제일 예뻐요'),
    P('p13', '화산1914 문화창의산업원구', 'sight', 25.0441, 121.5292, 60),
    P('p14', '써니힐스 민성공원점', 'cafe', 25.0578, 121.5550, 30, '펑리수 시식 + 선물 구매'),
    P('p15', '국립고궁박물원', 'sight', 25.1024, 121.5485, 120, '한국어 오디오 가이드 대여'),
    P('p16', '스린 야시장', 'food', 25.0880, 121.5241, 90),
    P('p17', '단수이 옛거리', 'sight', 25.1697, 121.4406, 120),
  ],
  days: [[{ p: 'h', at: '14:00' }, 'p1', 'p2', 'p3', 'p4'], [{ p: 'h', at: '09:30' }, 'p5', 'p6', 'p7', 'p8', 'p9'], [{ p: 'h', at: '08:30' }, 'p10', 'p11', 'p12'], [{ p: 'h', at: '09:00' }, 'p13', 'p14', 'p15']], // 시간은 넣고 싶은 곳만
});

/** 불러온 데이터(백업 JSON, 저장값)를 검사해서 올바른 Trip으로 고친다. 못 쓰는 데이터면 null. */
export function norm(o: any): Trip | null {
  if (!o || !Array.isArray(o.places) || !Array.isArray(o.days)) return null;
  const places: Place[] = o.places
    .filter((p: any) => p && p.id != null && isFinite(p.lat) && isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180)
    .map((p: any) => {
      const r: Place = {
        id: String(p.id), name: String(p.name || '이름 없는 장소').slice(0, 60), cat: isCat(p.cat) ? p.cat : 'etc',
        lat: +p.lat, lng: +p.lng, dur: Math.max(0, +p.dur || 0), memo: String(p.memo || '').slice(0, 500),
      };
      // 링크 원본은 http(s) 주소만 받는다 (백업에 이상한 주소가 섞여 들어와도 누를 때 위험하지 않게)
      if (typeof p.url === 'string' && /^https?:\/\//i.test(p.url)) r.url = p.url.slice(0, 2000);
      return r;
    });
  const ids = new Set(places.map(p => p.id));
  const days: DayEntry[][] = o.days.slice(0, 30).map((d: any) => (Array.isArray(d) ? d : [])
    .map((e: any): DayEntry => typeof e === 'string' ? { k: uid(), p: e } : ({ k: String((e && e.k) || uid()), p: String(e && e.p), done: !!(e && e.done), ...(e && /^\d\d:\d\d$/.test(e.at) ? { at: e.at } : {}) }))
    .filter((e: DayEntry) => ids.has(e.p)));
  if (!days.length) days.push([]);
  const st = days.map((_, i) => /^\d\d:\d\d$/.test(o.st && o.st[i]) ? o.st[i] : '09:00');
  const t: Trip = {
    title: String(o.title || '나의 여행').slice(0, 30),
    start: /^\d{4}-\d\d-\d\d$/.test(o.start) ? o.start : today(),
    places, days, st, isSample: !!o.isSample,
  };
  // 여행지와 자동 제목 (v0.3). 예전 백업에는 없으니 있을 때만 넣는다
  if (o.dest && typeof o.dest.name === 'string') {
    const d: Trip['dest'] = { name: o.dest.name.slice(0, 30) };
    if (isFinite(o.dest.lat) && isFinite(o.dest.lng) && Math.abs(o.dest.lat) <= 90 && Math.abs(o.dest.lng) <= 180) { d.lat = +o.dest.lat; d.lng = +o.dest.lng; }
    t.dest = d;
  }
  if (o.autoTitle) t.autoTitle = true;
  // 체크리스트 (v0.5). 없으면 넣지 않는다 → 화면에서 "기본 항목 넣기"를 보여준다
  if (Array.isArray(o.checklist)) {
    t.checklist = o.checklist
      .filter((c: any) => c && typeof c.text === 'string' && c.text.trim())
      .slice(0, 200)
      .map((c: any): CheckItem => ({ id: String(c.id || uid()), text: c.text.trim().slice(0, 80), done: !!c.done }));
  }
  // 가계부 (v0.5). 없으면 넣지 않는다 → 가계부를 처음 고칠 때 만든다
  if (o.budget && typeof o.budget === 'object') t.budget = normBudget(o.budget, curForDest(t.dest?.name));
  return t;
}

// ---- 여러 여행 저장 (PRD 7장 "여러 여행 저장") ----

const STORE_KEY = 'trip-planner-trips-v1';
export const MAX_TRIPS = 50;
type StoredTrip = Trip & { id: string; updatedAt: number };
interface Store { v: 1; current: string | null; trips: Record<string, StoredTrip> }

/** 저장 공간에 쓰기. 실패하면(공간 부족 등) false */
function writeStore(st: Store): boolean {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); return true; } catch { return false; }
}

function loadStore(): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null');
    if (raw && raw.trips && typeof raw.trips === 'object') {
      const trips: Record<string, StoredTrip> = {};
      for (const [id, t] of Object.entries(raw.trips)) {
        const n = norm(t);
        if (n) trips[id] = { ...n, id, updatedAt: +(t as StoredTrip).updatedAt || 0 };
      }
      return { v: 1, current: typeof raw.current === 'string' && trips[raw.current] ? raw.current : null, trips };
    }
  } catch { /* 아래에서 새로 만든다 */ }
  // 새 목록이 없으면: 예전 저장 칸(여행 1개)에 내가 만든 여행이 있으면 옮겨 담는다
  const st: Store = { v: 1, current: null, trips: {} };
  let old: Trip | null = null;
  try { old = norm(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { /* 없음 */ }
  if (old && !old.isSample) {
    const id = uid();
    st.trips[id] = { ...old, id, updatedAt: Date.now() };
    st.current = id;
    // 옮겨 담기에 성공했을 때만 예전 칸을 지운다
    if (writeStore(st)) { try { localStorage.removeItem(KEY); } catch { /* 무시 */ } }
  }
  return st;
}

const store = loadStore();
let curId: string | null = store.current; // 지금 보고 있는 여행의 id (예시 구경 중이거나 아직 저장 전이면 null)

/** 내가 만든 여행이 열려 있지 않으면(처음 실행, 예시만 구경한 상태, 마지막 여행을 지운 경우) → 시작 화면을 먼저 띄운다 */
export const firstRun = !curId;

/** 지금 여행 데이터. 다른 파일에서는 읽기만 하고, 통째로 바꿀 때는 아래 함수들을 쓴다. */
export let S: Trip = curId
  ? norm(store.trips[curId])!
  // 시작 화면에서 여행을 고르기 전까지 쓰는 빈 자리
  : { title: '', start: today(), places: [], days: [[]], st: ['09:00'] };

/** 되돌리기로 이전 상태를 다시 넣을 때 (같은 여행 안에서만) */
export function setTrip(n: Trip): void { S = n; }

/** 새 여행으로 바꾼다. 처음 commit()할 때 목록에 저장된다. 예시(isSample)는 손대기 전까지 저장하지 않는다 */
export function newTrip(t: Trip): void {
  S = t;
  curId = null;
  hist.length = 0;
  store.current = null;
  writeStore(store);
}

/** 목록의 여행을 연다 */
export function openTrip(id: string): boolean {
  const t = store.trips[id];
  if (!t) return false;
  S = norm(t)!;
  curId = id;
  hist.length = 0;
  store.current = id;
  writeStore(store);
  return true;
}

export const curTripId = () => curId;
export const tripCount = () => Object.keys(store.trips).length;

/** 여행을 지운다. 되돌리기에 쓸 수 있도록 지운 여행을 돌려준다 */
export function deleteTrip(id: string): StoredTrip | null {
  const t = store.trips[id];
  if (!t) return null;
  delete store.trips[id];
  if (store.current === id) store.current = null;
  if (curId === id) { curId = null; hist.length = 0; }
  writeStore(store);
  return t;
}
/** 지운(또는 고치기 전) 여행을 되살린다. 보고 있는 여행이면 화면 데이터도 같이 되돌린다 */
export function restoreTrip(t: StoredTrip): void {
  store.trips[t.id] = t;
  if (t.id === curId) { S = norm(t)!; hist.length = 0; }
  writeStore(store);
}

/** 여행 하나의 데이터 (보고 있는 여행이면 화면의 최신 데이터) */
export function getTrip(id: string): Trip | null {
  if (id === curId) return S;
  return store.trips[id] ? norm(store.trips[id]) : null;
}

/**
 * 목록에서 여행 정보를 고친다 (여행지·날짜·이름).
 * 되돌리기에 쓸 수 있도록 고치기 전 상태를 돌려준다.
 */
export function editTrip(id: string, fn: (t: Trip) => void): StoredTrip | null {
  const prev = store.trips[id];
  if (!prev) return null;
  const before: StoredTrip = JSON.parse(JSON.stringify(prev));
  if (id === curId) {
    fn(S);
    if (S.autoTitle) S.title = tripTitle(S.dest?.name ?? '', S.days.length);
    hist.length = 0; // 날짜 구조가 바뀌었으니 일정 되돌리기 기록은 비운다
    save();
  } else {
    const t = norm(prev)!;
    fn(t);
    if (t.autoTitle) t.title = tripTitle(t.dest?.name ?? '', t.days.length);
    store.trips[id] = { ...t, id, updatedAt: Date.now() };
    if (!writeStore(store)) { store.trips[id] = prev; saveFailCb(); return null; }
  }
  return before;
}

/** 일수를 n일로 맞춘다. 줄이면 뒤쪽 날의 일정이 빠지고(장소는 남음), 늘리면 빈 날이 생긴다 */
export function resizeDays(t: Trip, n: number): void {
  if (n < t.days.length) { t.days.length = n; t.st.length = n; }
  while (t.days.length < n) { t.days.push([]); t.st.push('09:00'); }
}

/** 백업에서 불러온 여행들을 새 여행으로 목록에 추가한다. 추가한 id 목록을 돌려준다 */
export function importTrips(list: Trip[]): string[] {
  const ids: string[] = [];
  for (const t of list) {
    if (tripCount() >= MAX_TRIPS) break;
    const id = uid();
    store.trips[id] = { ...t, isSample: false, id, updatedAt: Date.now() };
    ids.push(id);
  }
  if (ids.length && !writeStore(store)) { ids.forEach(id => delete store.trips[id]); return []; }
  return ids;
}

/** 여행 하나의 백업 형식 (예전 형식과 같다: id, updatedAt 없이) */
const plain = (t: Trip): Trip => { const { id: _i, updatedAt: _u, ...rest } = t as StoredTrip; return rest; };
export const backupOne = () => JSON.stringify(plain(S));
export const backupAll = () => JSON.stringify({ trips: Object.values(store.trips).map(plain) });

export type TripStatus = { kind: 'now' | 'soon' | 'past'; label: string };
/** 여행 상태: (캐리어) N일차 / D-N / 지난 여행 — 출발 당일은 1일차 */
export function tripStatus(start: string, days: number): TripStatus {
  const t = today(), end = addDays(start, days - 1);
  if (t < start) return { kind: 'soon', label: `D-${daysBetween(t, start)}` };
  if (t <= end) return { kind: 'now', label: `${daysBetween(start, t) + 1}일차` };
  return { kind: 'past', label: '지난 여행' };
}

export interface TripSummary { id: string; title: string; start: string; days: number; places: number; status: TripStatus; check: { done: number; total: number } }
/** 목록 순서: 여행 중 → 다가오는 여행(가까운 순) → 지난 여행(최근에 끝난 순) */
export function listTrips(): TripSummary[] {
  const order = { now: 0, soon: 1, past: 2 };
  return Object.values(store.trips)
    .map(t => ({
      id: t.id, title: t.title, start: t.start, days: t.days.length, places: t.places.length, status: tripStatus(t.start, t.days.length),
      check: { done: (t.checklist ?? []).filter(c => c.done).length, total: (t.checklist ?? []).length },
    }))
    .sort((a, b) => order[a.status.kind] - order[b.status.kind]
      || (a.status.kind === 'past' ? addDays(b.start, b.days - 1).localeCompare(addDays(a.start, a.days - 1)) : a.start.localeCompare(b.start)));
}

/** 여행 페이지의 화면: 일정 짜기 / 여행 중 / 체크리스트 / 가계부 */
export type Mode = 'plan' | 'go' | 'check' | 'budget';
export const isMode = (m: unknown): m is Mode => m === 'plan' || m === 'go' || m === 'check' || m === 'budget';

/** 화면 상태 (저장하지 않음) */
export const ui = {
  day: 0,
  mode: 'plan' as Mode,
  all: false,
  pick: false,
  pending: null as { lat: number; lng: number } | null,
  open: null as string | null,
  q: '',
};

export const hist: string[] = [];

let saveFailCb: () => void = () => {};
export function onSaveFail(fn: () => void): void { saveFailCb = fn; }

/** 지금 여행을 목록에 저장한다. 손대지 않은 예시는 저장하지 않는다 */
export function save(): void {
  if (S.isSample) return;
  if (!curId) curId = uid(); // 처음 저장하는 여행이면 목록에 새로 넣는다
  const prev = store.trips[curId];
  store.trips[curId] = { ...S, id: curId, updatedAt: Date.now() };
  store.current = curId;
  if (!writeStore(store)) {
    if (prev) store.trips[curId] = prev; else delete store.trips[curId];
    saveFailCb();
  }
}
export function snap(): void { hist.push(JSON.stringify(S)); if (hist.length > 40) hist.shift(); }

let renderFn: () => void = () => {};
export function onRender(fn: () => void): void { renderFn = fn; }
export function commit(keepSample = false): void {
  if (!keepSample) S.isSample = false;
  if (S.autoTitle) S.title = tripTitle(S.dest?.name ?? '', S.days.length);
  save();
  renderFn();
}

export const place = (id: string): Place => S.places.find(p => p.id === id) as Place;
export function locate(k: string): { di: number; i: number } | null {
  for (let di = 0; di < S.days.length; di++) {
    const i = S.days[di].findIndex(e => e.k === k);
    if (i >= 0) return { di, i };
  }
  return null;
}

export function dayDate(i: number): Date { const d = new Date(S.start + 'T00:00:00'); d.setDate(d.getDate() + i); return d; }
export const dShort = (i: number) => { const d = dayDate(i); return `${d.getMonth() + 1}/${d.getDate()} (${WD[d.getDay()]})`; };
export const dLong = (i: number) => { const d = dayDate(i); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일`; };
