// 여행 만들기 ④ 항공편 · ⑤ 숙소 → 일정에 자동으로 넣기
//  - 가는 편: 1일차 맨 앞에 [출발 공항(출발 시간) → 도착 공항(현지 도착 시간)]
//  - 오는 편: 마지막 날 맨 끝에 [출발 공항 → 도착 공항]
//  - 숙소: 체크인날 맨 끝, 중간 날은 맨 앞과 맨 끝, 체크아웃날 맨 앞

import { uid, addDays } from './state.ts';
import type { Trip, Place, DayEntry } from './state.ts';

export interface Spot { name: string; lat: number; lng: number; url?: string }
export interface Flight { from: Spot; to: Spot; dep?: string; arr?: string; no?: string }
export interface Stay { spot: Spot; inD: number; outD: number } // inD·outD: 체크인·체크아웃 날짜 (0 = 1일차)

const md = (iso: string) => { const [, m, d] = iso.split('-').map(Number); return `${m}/${d}`; };

export function applySetup(t: Trip, out: Flight | null, back: Flight | null, stays: Stay[]): void {
  const last = t.days.length - 1;
  const add = (s: Spot, cat: Place['cat'], dur: number, memo: string): string => {
    const p: Place = { id: uid(), name: s.name.slice(0, 60), cat, lat: s.lat, lng: s.lng, dur, memo };
    if (s.url) p.url = s.url;
    t.places.push(p);
    return p.id;
  };
  const ent = (p: string, at?: string): DayEntry => ({ k: uid(), p, ...(at ? { at } : {}) });
  const fl = (f: Flight, label: string): DayEntry[] => {
    const nm = label + (f.no ? ' ' + f.no : '');
    // 출발 공항은 머무는 시간 0분 (시간 = 비행기 출발 시간), 도착 공항은 입국·짐 찾기 60분
    return [ent(add(f.from, 'air', 0, `${nm} 출발`), f.dep), ent(add(f.to, 'air', 60, `${nm} 도착`), f.arr)];
  };

  const starts: DayEntry[][] = t.days.map(() => []), ends: DayEntry[][] = t.days.map(() => []);
  for (const s of stays) {
    const a = Math.max(0, Math.min(s.inD, last)), b = Math.max(a + 1, Math.min(s.outD, last));
    if (b > last || a >= b) continue;
    const id = add(s.spot, 'stay', 0, `체크인 ${md(addDays(t.start, a))} · 체크아웃 ${md(addDays(t.start, b))}`);
    for (let d = a; d <= b; d++) {
      if (d > a) starts[d].push(ent(id)); // 숙소에서 출발
      if (d < b) ends[d].push(ent(id));   // 숙소로 돌아옴
    }
  }
  t.days.forEach((day, d) => {
    day.unshift(...starts[d], ...(d === 0 && out ? fl(out, '가는 편') : []));
    day.push(...ends[d], ...(d === last && back ? fl(back, '오는 편') : []));
  });
}
