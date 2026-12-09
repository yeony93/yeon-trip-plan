// 구글맵 링크 해석(parseLoc)과 구글맵 주소 만들기. API 키 없이 URL만 쓴다.

import { place } from './state.ts';
import type { DayEntry } from './state.ts';

type LL = { lat: number; lng: number };

const ll = (p: LL) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

/** 장소 하나 보기 */
export const placeUrl = (p: LL) => `https://www.google.com/maps/search/?api=1&query=${ll(p)}`;

/** 한 구간 길찾기 (대중교통) */
export const legUrl = (a: LL, b: LL) => `https://www.google.com/maps/dir/?api=1&origin=${ll(a)}&destination=${ll(b)}&travelmode=transit`;

/** 하루 전체 경로 (도보, 경유지 최대 9곳) */
export function dayUrl(d: DayEntry[]): string {
  if (!d.length) return '';
  const ps = d.map(e => place(e.p));
  if (ps.length === 1) return placeUrl(ps[0]);
  const w = ps.slice(1, -1).slice(0, 9).map(ll).join('%7C');
  return `https://www.google.com/maps/dir/?api=1&origin=${ll(ps[0])}&destination=${ll(ps[ps.length - 1])}${w ? '&waypoints=' + w : ''}&travelmode=walking`;
}

/** 구글맵 링크나 "위도, 경도" 글자에서 좌표를 읽는다. 못 읽으면 null. */
export function parseLoc(s: string): LL | null {
  s = (s || '').trim();
  if (!s) return null;
  const m = s.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/)
    || s.match(/[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/)
    || s.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/)
    || s.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = +m[1], lng = +m[2];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
