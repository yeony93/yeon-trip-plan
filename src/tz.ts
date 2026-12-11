// 현지 시간대 추정: 공항 좌표에서 가장 가까운 기준 도시의 시간대를 쓴다 (인터넷 없이 동작)
// 기준 도시에서 너무 멀면(900km 넘게) 경도로 대충 계산한다.

import { km } from './route.ts';

const Z: [number, number, string][] = [
  // 한국
  [37.57, 126.98, 'Asia/Seoul'], [35.18, 129.08, 'Asia/Seoul'], [33.50, 126.53, 'Asia/Seoul'],
  // 일본
  [35.68, 139.77, 'Asia/Tokyo'], [34.69, 135.50, 'Asia/Tokyo'], [33.59, 130.40, 'Asia/Tokyo'], [43.06, 141.35, 'Asia/Tokyo'], [26.21, 127.68, 'Asia/Tokyo'],
  // 중화권
  [25.04, 121.54, 'Asia/Taipei'], [22.63, 120.30, 'Asia/Taipei'], [22.29, 114.17, 'Asia/Hong_Kong'], [22.20, 113.54, 'Asia/Macau'],
  [31.23, 121.47, 'Asia/Shanghai'], [39.90, 116.40, 'Asia/Shanghai'], [36.07, 120.38, 'Asia/Shanghai'], [30.57, 104.07, 'Asia/Shanghai'],
  // 동남아
  [13.76, 100.50, 'Asia/Bangkok'], [18.79, 98.99, 'Asia/Bangkok'], [7.88, 98.39, 'Asia/Bangkok'],
  [21.03, 105.85, 'Asia/Ho_Chi_Minh'], [16.05, 108.20, 'Asia/Ho_Chi_Minh'], [12.24, 109.20, 'Asia/Ho_Chi_Minh'], [10.78, 106.70, 'Asia/Ho_Chi_Minh'],
  [14.60, 120.98, 'Asia/Manila'], [10.32, 123.89, 'Asia/Manila'], [11.97, 121.92, 'Asia/Manila'],
  [1.29, 103.85, 'Asia/Singapore'], [3.14, 101.69, 'Asia/Kuala_Lumpur'], [5.98, 116.07, 'Asia/Kuching'],
  [-6.21, 106.85, 'Asia/Jakarta'], [-8.65, 115.20, 'Asia/Makassar'], [11.56, 104.92, 'Asia/Phnom_Penh'], [17.97, 102.63, 'Asia/Vientiane'],
  // 태평양·대양주
  [13.51, 144.81, 'Pacific/Guam'], [15.18, 145.75, 'Pacific/Saipan'], [21.31, -157.86, 'Pacific/Honolulu'],
  [-33.87, 151.21, 'Australia/Sydney'], [-37.81, 144.96, 'Australia/Melbourne'], [-16.92, 145.77, 'Australia/Brisbane'], [-36.85, 174.76, 'Pacific/Auckland'],
  // 중동·유럽
  [25.20, 55.27, 'Asia/Dubai'], [41.01, 28.98, 'Europe/Istanbul'],
  [48.86, 2.35, 'Europe/Paris'], [51.51, -0.13, 'Europe/London'], [41.90, 12.50, 'Europe/Rome'], [52.52, 13.40, 'Europe/Berlin'],
  [50.11, 8.68, 'Europe/Berlin'], [40.42, -3.70, 'Europe/Madrid'], [41.39, 2.17, 'Europe/Madrid'], [52.37, 4.90, 'Europe/Amsterdam'],
  [47.38, 8.54, 'Europe/Zurich'], [48.21, 16.37, 'Europe/Vienna'], [50.08, 14.44, 'Europe/Prague'], [37.98, 23.73, 'Europe/Athens'],
  [38.72, -9.14, 'Europe/Lisbon'], [55.68, 12.57, 'Europe/Copenhagen'], [64.15, -21.94, 'Atlantic/Reykjavik'],
  // 미주
  [34.05, -118.24, 'America/Los_Angeles'], [37.77, -122.42, 'America/Los_Angeles'], [47.61, -122.33, 'America/Los_Angeles'],
  [40.71, -74.01, 'America/New_York'], [41.88, -87.63, 'America/Chicago'], [36.17, -115.14, 'America/Los_Angeles'],
  [49.28, -123.12, 'America/Vancouver'], [43.65, -79.38, 'America/Toronto'],
];

/** 좌표 → 시간대 이름 (모르면 null) */
export function zoneAt(lat: number, lng: number): string | null {
  let best: string | null = null, bd = 900;
  for (const [a, b, z] of Z) { const d = km({ lat, lng }, { lat: a, lng: b }); if (d < bd) { bd = d; best = z; } }
  return best;
}

/** 그 날짜에 그 위치의 UTC와의 차이(분). 서머타임도 반영 */
export function offsetAt(lat: number, lng: number, date: string): number {
  const z = zoneAt(lat, lng);
  if (z) {
    try {
      const s = new Intl.DateTimeFormat('en-US', { timeZone: z, timeZoneName: 'longOffset' })
        .formatToParts(new Date(date + 'T12:00:00Z')).find(p => p.type === 'timeZoneName')?.value ?? '';
      const m = /GMT([+-])(\d\d):(\d\d)/.exec(s);
      if (m) return (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]);
      if (s === 'GMT') return 0;
    } catch { /* 시간대를 모르는 브라우저면 아래 경도 계산 */ }
  }
  return Math.round(lng / 15) * 60;
}
