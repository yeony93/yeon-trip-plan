// 거리·이동 시간 추정, 도착 시각 계산, 동선 최적화

import { S, place } from './state.ts';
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
  return { km: d, min: m, txt: `대중교통 약 ${m}분 · ${d.toFixed(1)}km`, s: `약 ${m}분` };
}

export const pathKm = (d: DayEntry[]) => d.reduce((s, e, i) => i ? s + km(place(d[i - 1].p), place(e.p)) : 0, 0);

/** 그날 각 장소의 도착 시각(분 단위) */
export function times(d: DayEntry[], di: number): number[] {
  const [h, m] = (S.st[di] || '09:00').split(':').map(Number);
  let t = h * 60 + m;
  return d.map((e, i) => {
    const p = place(e.p);
    if (i) t += leg(place(d[i - 1].p), p).min;
    const a = t;
    t += p.dur || 0;
    return a;
  });
}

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
