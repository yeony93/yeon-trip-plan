// 거리·이동 시간 추정, 도착 시각 계산, 동선 최적화

import { S, place } from './state.ts';
import { offsetAt } from './tz.ts';
import type { DayEntry } from './state.ts';

type LL = { lat: number; lng: number };

/** 두 지점 사이 직선거리(km) */
export function km(a: LL, b: LL): number {
  const R = 6371, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dg = (b.lng - a.lng) * r;
  const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dg / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export interface Leg { km: number; min: number; txt: string; s: string }

/** 한 구간의 이동 시간 추정 (1.2km 미만은 도보, 이상은 대중교통) */
export function leg(a: LL, b: LL): Leg {
  const d = km(a, b);
  if (d < 0.06) return { km: d, min: 1, txt: '바로 옆', s: '1분' };
  if (d < 1.2) {
    const m = Math.max(1, Math.round(d * 1.25 / 4.8 * 60));
    return { km: d, min: m, txt: `도보 ${m}분 · ${d.toFixed(1)}km`, s: `도보 ${m}분` };
  }
  const m = Math.round(10 + d * 1.25 / 28 * 60);
  return { km: d, min: m, txt: `대중교통 약 ${durTxt(m)} · ${d.toFixed(1)}km`, s: `약 ${durTxt(m)}` };
}

/** 그날 이동 거리 합계 (비행기·배 구간은 빼고) */
export const pathKm = (d: DayEntry[]) => d.reduce((s, e, i) => i && !step(d[i - 1], e).fly ? s + km(place(d[i - 1].p), place(e.p)) : s, 0);

/** 화면에 넣을 때 🕐 이모지를 글자색(분홍)을 따라가는 시계 아이콘으로 바꾼다 */
export const stepHtml = (t: string) => t.replace('🕐', '<i class="clk" role="img" aria-label="시계"></i>');
const KST = 540; // 한국 시간 = UTC+9 (서머타임 없음)
export type Step = Leg & { fly: boolean };
/** 일정의 두 장소 사이 이동. 공항 → 공항은 비행기(✈)로 보고, 두 공항에 넣은 현지 시간으로 걸리는 시간을 계산한다.
 *  (앞 공항 시간 + 그 공항에 머무는 시간 → 다음 공항 시간, 두 공항의 시차 반영. 도착이 더 이르면 다음 날 도착으로 본다) */
export function step(a: DayEntry, b: DayEntry): Step {
  const A = place(a.p), B = place(b.p);
  if (A.cat !== 'air' || B.cat !== 'air') return { ...leg(A, B), fly: false };
  const d = km(A, B), oa = offsetAt(A.lat, A.lng, S.start), ob = offsetAt(B.lat, B.lng, S.start);
  // 시차는 한국(UTC+9) 기준 +/-로: 도착 공항이 한국이면 출발 공항 쪽을 보여 준다
  const kr = ob - KST || oa - KST, tz = kr ? ` 🕐 한국 기준 ${kr > 0 ? '+' : '-'}${durTxt(Math.abs(kr))}` : '';
  if (a.at && b.at) {
    let gap = (toMin(b.at) - ob) - (toMin(a.at) + (A.dur || 0) - oa); // 둘 다 UTC로 바꿔서 뺀다
    if (gap <= 0) gap += 1440;
    if (gap < 1200) return { km: d, min: gap, txt: `✈ ${durTxt(gap)}${tz}`, s: `✈ ${durTxt(gap)}`, fly: true };
  }
  return { km: d, min: 0, txt: `✈${tz}`, s: '✈', fly: true };
}

const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

export interface Slot { at: number | null; late: number }
/** 그날 각 장소의 시간(분). 직접 입력한 장소만 시간이 있고, 입력하지 않으면 null (자동 계산 없음).
 *  late: 바로 앞 장소에도 시간이 있을 때, 앞 장소 시간 + 머무는 시간 + 이동 시간이 이 장소 시간보다 몇 분 늦는지 */
export function schedule(d: DayEntry[]): Slot[] {
  return d.map((e, i) => {
    if (!e.at) return { at: null, late: 0 };
    const at = toMin(e.at), pv = i ? d[i - 1] : null;
    let late = 0;
    if (pv?.at) { const pp = place(pv.p), s = step(pv, e); if (!s.fly) late = Math.max(0, Math.round(toMin(pv.at) + (pp.dur || 0) + s.min - at)); } // 비행기·배는 넣은 시간이 기준이라 늦음 안내 없음
    return { at, late };
  });
}
/** 분 → 시간 입력 칸 값 "HH:MM" (자정 넘으면 24시간으로 돌림) */
export const hhmm = (t: number) => { t = ((Math.round(t) % 1440) + 1440) % 1440; return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };

export const fmt = (t: number) => {
  t = Math.round(t);
  const over = t >= 1440;
  t %= 1440;
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0') + (over ? '+1' : '');
};

export const durTxt = (m: number) => !m ? '머무는 시간 미정' : m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`;

/** 첫 장소는 그대로 두고 나머지를 최단 거리 순서로 (가까운 곳부터 + 2-opt 개선) */
export function optimizeRoute(d: DayEntry[]): { route: DayEntry[]; before: number; after: number } {
  const before = pathKm(d);
  const rest = d.slice(1);
  let route = [d[0]], cur = d[0];
  while (rest.length) {
    let bi = 0, bd = 1e9;
    rest.forEach((e, i) => { const x = km(place(cur.p), place(e.p)); if (x < bd) { bd = x; bi = i; } });
    cur = rest.splice(bi, 1)[0];
    route.push(cur);
  }
  let imp = true, guard = 0;
  while (imp && guard++ < 200) {
    imp = false;
    for (let i = 1; i < route.length - 1; i++) for (let j = i + 1; j < route.length; j++) {
      const nr = route.slice(0, i).concat(route.slice(i, j + 1).reverse(), route.slice(j + 1));
      if (pathKm(nr) + 1e-9 < pathKm(route)) { route = nr; imp = true; }
    }
  }
  return { route, before, after: pathKm(route) };
}
