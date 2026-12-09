// 여행 데이터(Trip), 화면 상태, 저장, 되돌리기, 백업 데이터 검사(norm)

export type Category = 'stay' | 'sight' | 'food' | 'cafe' | 'shop' | 'etc';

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

export interface DayEntry { k: string; p: string; done?: boolean }

export interface Trip {
  title: string;
  start: string; // YYYY-MM-DD
  places: Place[];
  days: DayEntry[][];
  st: string[]; // 날짜별 출발 시각 HH:MM
  isSample?: boolean;
  dest?: { name: string; lat?: number; lng?: number }; // 여행지. 좌표는 인기 도시 목록에서 골랐을 때만
  autoTitle?: boolean; // true면 날짜가 바뀔 때 제목의 "N박 N일"도 같이 바꾼다
}

export const MAX_DAYS = 30;

export const CATS: Record<Category, { n: string; c: string }> = {
  stay: { n: '숙소', c: '#4a4fd6' },
  sight: { n: '관광', c: '#f0533a' },
  food: { n: '맛집', c: '#d98e00' },
  cafe: { n: '카페', c: '#a855d4' },
  shop: { n: '쇼핑', c: '#1f93cc' },
  etc: { n: '기타', c: '#6b7090' },
};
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

export const SAMPLE = () => ({
  title: '타이베이 3박 4일', start: '2026-12-18', isSample: true, st: ['14:00', '09:30', '08:30', '09:00'],
  dest: { name: '타이베이', lat: 25.0418, lng: 121.5360 }, autoTitle: true,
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
  days: [['h', 'p1', 'p2', 'p3', 'p4'], ['h', 'p5', 'p6', 'p7', 'p8', 'p9'], ['h', 'p10', 'p11', 'p12'], ['h', 'p13', 'p14', 'p15']],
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
      if (typeof p.url === 'string' && p.url) r.url = p.url.slice(0, 2000);
      return r;
    });
  const ids = new Set(places.map(p => p.id));
  const days: DayEntry[][] = o.days.slice(0, 30).map((d: any) => (Array.isArray(d) ? d : [])
    .map((e: any): DayEntry => typeof e === 'string' ? { k: uid(), p: e } : { k: String((e && e.k) || uid()), p: String(e && e.p), done: !!(e && e.done) })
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
  return t;
}

function loadSaved(): Trip | null {
  try { return norm(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return null; }
}

const saved = loadSaved();
/** 내가 만든 여행이 없으면(처음 실행, 또는 손대지 않은 예시만 구경한 상태) → 시작 화면을 먼저 띄운다 */
export const firstRun = !saved || !!saved.isSample;

/** 지금 여행 데이터. 다른 파일에서는 읽기만 하고, 통째로 바꿀 때는 setTrip을 쓴다. */
export let S: Trip = !firstRun && saved
  ? saved
  // 시작 화면에서 여행을 만들기 전까지 쓰는 빈 자리
  : { title: '', start: today(), places: [], days: [[]], st: ['09:00'] };
export function setTrip(n: Trip): void { S = n; }

/** 화면 상태 (저장하지 않음) */
export const ui = {
  day: 0,
  mode: 'plan' as 'plan' | 'go',
  all: false,
  pick: false,
  pending: null as { lat: number; lng: number } | null,
  open: null as string | null,
  q: '',
};

export const hist: string[] = [];
export function save(): void { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* 저장 공간 문제는 무시 */ } }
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
