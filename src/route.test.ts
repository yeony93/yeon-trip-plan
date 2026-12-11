import { describe, it, expect } from 'vitest';
import { norm, setTrip } from './state.ts';
import { schedule, leg, step, pathKm } from './route.ts';
import { zoneAt, offsetAt } from './tz.ts';

// 같은 자리(이동 1분)에 있는 장소 3곳, 각각 60분 머묾
const trip = (at: (string | undefined)[]) => norm({
  title: 't', start: '2026-12-18', st: ['09:00'],
  places: ['a', 'b', 'c'].map(id => ({ id, name: id, cat: 'sight', lat: 25, lng: 121, dur: 60, memo: '' })),
  days: [['a', 'b', 'c'].map((p, i) => ({ k: 'k' + i, p, ...(at[i] ? { at: at[i] } : {}) }))],
})!;
const m = leg({ lat: 25, lng: 121 }, { lat: 25, lng: 121 }).min; // 1분

describe('장소 시간 (넣고 싶은 곳만)', () => {
  it('시간을 넣지 않으면 시간이 없다 (자동 계산 없음)', () => {
    const t = trip([]); setTrip(t);
    expect(schedule(t.days[0]).map(s => s.at)).toEqual([null, null, null]);
  });

  it('넣은 곳만 그 시간이 보인다', () => {
    const t = trip([undefined, '13:00']); setTrip(t);
    expect(schedule(t.days[0]).map(s => s.at)).toEqual([null, 780, null]);
  });

  it('앞 장소 시간 + 머무는 시간 + 이동이 다음 장소 시간보다 늦으면 몇 분 늦는지 알려 준다', () => {
    const t = trip(['09:00', '09:30']); setTrip(t);
    expect(schedule(t.days[0])[1].late).toBe(60 + m - 30);
    const ok = trip(['09:00', '12:00']); setTrip(ok);
    expect(schedule(ok.days[0])[1].late).toBe(0);
  });

  it('앞 장소에 시간이 없으면 늦음 안내도 없다', () => {
    const t = trip([undefined, '09:00']); setTrip(t);
    expect(schedule(t.days[0])[1].late).toBe(0);
  });

  it('넣은 시간은 백업·불러오기 후에도 남고, 이상한 값은 버린다', () => {
    const t = trip(['10:00', 'abc']);
    expect(t.days[0][0].at).toBe('10:00');
    expect(t.days[0][1].at).toBeUndefined();
  });
});

// 인천공항 → 타오위안공항 (약 1,500km), 인천공항에 2시간 머묾
const fly = (a?: string, b?: string, cat = 'air') => norm({
  title: 't', start: '2026-12-18', st: ['09:00'],
  places: [
    { id: 'icn', name: '인천공항', cat: 'air', lat: 37.46, lng: 126.44, dur: 120, memo: '' },
    { id: 'tpe', name: '타오위안공항', cat, lat: 25.08, lng: 121.23, dur: 60, memo: '' },
  ],
  days: [[{ k: 'a', p: 'icn', ...(a ? { at: a } : {}) }, { k: 'b', p: 'tpe', ...(b ? { at: b } : {}) }]],
})!;

describe('공항 → 공항 이동 (비행기·배)', () => {
  it('두 공항의 현지 시간으로 걸리는 시간을 계산 (머무는 시간 빼고, 시차 반영)', () => {
    // 인천 08:00 + 2시간 머묾 = 10:00(한국) → 타이베이 12:30(현지, 한국보다 1시간 늦음) = 한국 13:30 → 3시간 30분
    const t = fly('08:00', '12:30'); setTrip(t);
    const s = step(t.days[0][0], t.days[0][1]);
    expect(s.fly).toBe(true);
    expect(s.min).toBe(210);
    expect(s.txt).toBe('✈ 3시간 30분 🕐 한국 기준 -1시간');
  });

  it('도착 시간이 더 이르면 다음 날 도착으로 본다', () => {
    const t = fly('22:00', '01:30'); setTrip(t); // 22:00 + 2시간 = 자정(한국) → 01:30 타이베이 = 02:30 한국
    expect(step(t.days[0][0], t.days[0][1]).min).toBe(150);
  });

  it('시간이 없으면 비행기 표시와 시차만, 대중교통 추정은 하지 않는다', () => {
    const t = fly(); setTrip(t);
    const s = step(t.days[0][0], t.days[0][1]);
    expect(s.fly).toBe(true);
    expect(s.txt).toBe('✈ 🕐 한국 기준 -1시간');
  });

  it('비행기·배 구간은 늦음 안내와 그날 이동 거리에서 빠진다', () => {
    const t = fly('08:00', '09:00'); setTrip(t);
    expect(schedule(t.days[0])[1].late).toBe(0);
    expect(pathKm(t.days[0])).toBe(0);
  });

  it('한쪽만 공항이면 평소처럼 대중교통 추정', () => {
    const t = fly(undefined, undefined, 'stay'); setTrip(t);
    const s = step(t.days[0][0], t.days[0][1]);
    expect(s.fly).toBe(false);
    expect(s.txt).toContain('대중교통');
  });
});

describe('한국 기준 시차 표시', () => {
  const two = (a: [number, number], b: [number, number]) => norm({
    title: 't', start: '2026-07-10', st: ['09:00'],
    places: [{ id: 'a', name: 'a', cat: 'air', lat: a[0], lng: a[1], dur: 0, memo: '' }, { id: 'b', name: 'b', cat: 'air', lat: b[0], lng: b[1], dur: 0, memo: '' }],
    days: [[{ k: 'a', p: 'a' }, { k: 'b', p: 'b' }]],
  })!;
  const txt = (t: ReturnType<typeof two>) => { setTrip(t); return step(t.days[0][0], t.days[0][1]).txt; };
  it('돌아오는 비행기(도착이 한국)는 출발 공항 기준', () => expect(txt(two([25.08, 121.23], [37.46, 126.44]))).toBe('✈ 🕐 한국 기준 -1시간'));
  it('한국보다 빠른 곳은 +', () => expect(txt(two([37.46, 126.44], [13.48, 144.80]))).toBe('✈ 🕐 한국 기준 +1시간')); // 괌
  it('한국과 같으면 시계 없음', () => expect(txt(two([37.46, 126.44], [34.43, 135.24]))).toBe('✈'));
  it('여름 파리는 서머타임이라 -7시간', () => expect(txt(two([37.46, 126.44], [49.01, 2.55]))).toBe('✈ 🕐 한국 기준 -7시간'));
});

describe('현지 시간대', () => {
  it('좌표로 시간대를 찾는다', () => {
    expect(zoneAt(37.46, 126.44)).toBe('Asia/Seoul'); // 인천공항
    expect(zoneAt(34.43, 135.24)).toBe('Asia/Tokyo'); // 간사이공항
    expect(zoneAt(25.08, 121.23)).toBe('Asia/Taipei'); // 타오위안공항
  });
  it('서머타임을 반영한다 (파리: 겨울 +1, 여름 +2)', () => {
    expect(offsetAt(49.01, 2.55, '2026-01-10')).toBe(60);
    expect(offsetAt(49.01, 2.55, '2026-07-10')).toBe(120);
  });
  it('기준 도시에서 멀면 경도로 대충 계산', () => {
    expect(zoneAt(-20, -150)).toBeNull();
    expect(offsetAt(-20, -150, '2026-01-10')).toBe(-600);
  });
});
