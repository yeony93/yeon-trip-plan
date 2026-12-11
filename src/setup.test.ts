import { describe, it, expect } from 'vitest';
import { applySetup } from './setup.ts';
import type { Trip } from './state.ts';

const blank = (n: number): Trip => ({ title: 't', start: '2026-12-18', places: [], days: Array.from({ length: n }, () => []), st: [] } as unknown as Trip);
const ICN = { name: '인천공항', lat: 37.46, lng: 126.44 }, KIX = { name: '간사이공항', lat: 34.43, lng: 135.23 };
const H1 = { name: '난바 호텔', lat: 34.66, lng: 135.50 }, H2 = { name: '교토 료칸', lat: 35.0, lng: 135.77 };
const names = (t: Trip) => t.days.map(d => d.map(e => t.places.find(p => p.id === e.p)!.name));

describe('여행 만들기: 항공편·숙소 자동 넣기', () => {
  it('3박 4일: 가는 편 → 숙소, 중간 날은 숙소에서 출발·복귀, 마지막 날 숙소 → 오는 편', () => {
    const t = blank(4);
    applySetup(t, { from: ICN, to: KIX, dep: '09:00', arr: '11:00', no: 'KE723' }, { from: KIX, to: ICN, dep: '18:00', arr: '20:00' }, [{ spot: H1, inD: 0, outD: 3 }]);
    expect(names(t)).toEqual([
      ['인천공항', '간사이공항', '난바 호텔'],
      ['난바 호텔', '난바 호텔'],
      ['난바 호텔', '난바 호텔'],
      ['난바 호텔', '간사이공항', '인천공항'],
    ]);
    expect(t.days[0].map(e => e.at)).toEqual(['09:00', '11:00', undefined]);
    const p = (n: number) => t.places.find(x => x.id === t.days[0][n].p)!;
    expect([p(0).cat, p(0).dur, p(0).memo]).toEqual(['air', 0, '가는 편 KE723 출발']);
    expect([p(1).dur, p(2).cat, p(2).memo]).toEqual([60, 'stay', '체크인 12/18 · 체크아웃 12/21']);
    expect(new Set(t.days.flat().filter(e => t.places.find(x => x.id === e.p)!.cat === 'stay').map(e => e.p)).size).toBe(1); // 숙소 정보는 하나
  });

  it('숙소를 옮기는 날은 앞 숙소에서 출발해 새 숙소로 돌아온다', () => {
    const t = blank(4);
    applySetup(t, null, null, [{ spot: H1, inD: 0, outD: 2 }, { spot: H2, inD: 2, outD: 3 }]);
    expect(names(t)).toEqual([['난바 호텔'], ['난바 호텔', '난바 호텔'], ['난바 호텔', '교토 료칸'], ['교토 료칸']]);
  });

  it('건너뛰면 아무것도 넣지 않고, 이상한 날짜의 숙소는 버린다', () => {
    const t = blank(3);
    applySetup(t, null, null, [{ spot: H1, inD: 2, outD: 2 }]);
    expect(t.places).toEqual([]);
    expect(names(t)).toEqual([[], [], []]);
  });

  it('당일치기: 가는 편과 오는 편이 같은 날', () => {
    const t = blank(1);
    applySetup(t, { from: ICN, to: KIX }, { from: KIX, to: ICN }, []);
    expect(names(t)).toEqual([['인천공항', '간사이공항', '간사이공항', '인천공항']]);
  });
});
