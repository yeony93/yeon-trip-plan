// links.ts 테스트 — `npm test`로 실행. PRD 5장 표의 형식을 모두 확인한다.
import { describe, it, expect } from 'vitest';
import { parseInput, placeUrl, legUrl, dayUrl, PARSE_MSG } from './links.ts';

describe('PC 브라우저 주소창 링크', () => {
  const link = 'https://www.google.com/maps/place/%EB%8F%84%ED%86%A4%EB%B3%B4%EB%A6%AC/@34.6690,135.5000,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d34.6687!4d135.5013!16s%2Fm%2F0abc';

  it('!3d…!4d…(장소 실제 위치)를 @(화면 중심)보다 먼저 쓴다', () => {
    const r = parseInput(link);
    expect(r).toMatchObject({ ok: true, lat: 34.6687, lng: 135.5013 });
  });
  it('/place/이름/을 URL 디코딩해서 이름으로 준다', () => {
    expect(parseInput(link)).toMatchObject({ name: '도톤보리' });
  });
  it('이름의 +는 띄어쓰기로 바꾼다', () => {
    const r = parseInput('https://www.google.com/maps/place/Taipei+101/@25.0340,121.5645,17z');
    expect(r).toMatchObject({ ok: true, lat: 25.034, lng: 121.5645, name: 'Taipei 101' });
  });
  it('!3d…!4d…가 없으면 @위도,경도를 쓴다', () => {
    const r = parseInput('https://www.google.com/maps/place/%ED%83%80%EC%9D%B4%EB%B2%A0%EC%9D%B4+101/@25.0339639,121.5644722,17z');
    expect(r).toMatchObject({ ok: true, lat: 25.0339639, lng: 121.5644722, name: '타이베이 101' });
  });
  it('링크 원본을 url로 돌려준다', () => {
    expect(parseInput(link)).toMatchObject({ url: link });
  });
  it('이름 자리에 좌표가 있으면 이름으로 쓰지 않는다', () => {
    const r = parseInput('https://www.google.com/maps/place/25%C2%B002\'02.4%22N/@25.034,121.5645,17z');
    expect(r.ok).toBe(true);
    const r2 = parseInput('https://www.google.com/maps/place/25.0340,121.5645/@25.034,121.5645,17z');
    expect(r2.ok && r2.name).toBeFalsy();
  });
  it('음수 좌표(남반구·서반구)도 읽는다', () => {
    const r = parseInput('https://www.google.com/maps/place/Sydney/@-33.8688,151.2093,12z/data=!3d-33.8688!4d151.2093');
    expect(r).toMatchObject({ ok: true, lat: -33.8688, lng: 151.2093 });
  });
});

describe('좌표', () => {
  it.each([
    ['25.0340, 121.5645', 25.034, 121.5645],
    ['25.0340,121.5645', 25.034, 121.5645],
    ['  25.0340 ,  121.5645  ', 25.034, 121.5645],
    ['(25.0340, 121.5645)', 25.034, 121.5645],
    ['-33.8688, 151.2093', -33.8688, 151.2093],
    ['51.5074, -0.1278', 51.5074, -0.1278],
    ['25, 121', 25, 121],
  ])('"%s" → %d, %d', (s, lat, lng) => {
    expect(parseInput(s)).toMatchObject({ ok: true, lat, lng });
  });
  it('좌표만 넣으면 url과 이름은 없다', () => {
    const r = parseInput('25.0340, 121.5645');
    expect(r.ok && (r.url ?? r.name)).toBeFalsy();
  });
  it('범위를 벗어난 좌표는 못 읽는다', () => {
    expect(parseInput('95.1, 121.5')).toEqual({ ok: false, reason: 'unknown' });
    expect(parseInput('25.0, 190.5')).toEqual({ ok: false, reason: 'unknown' });
  });
});

describe('?q= / ?query= 링크', () => {
  it.each([
    ['https://maps.google.com/?q=25.0340,121.5645'],
    ['https://www.google.com/maps?q=25.0340,121.5645&z=17'],
    ['https://www.google.com/maps/search/?api=1&query=25.034000,121.564500'],
    ['https://www.google.com/maps/search/?api=1&query=25.0340%2C121.5645'],
    ['https://www.google.com/maps/dir/?api=1&destination=25.0340,121.5645'],
    ['https://maps.google.com/?ll=25.0340,121.5645'],
  ])('%s', s => {
    expect(parseInput(s)).toMatchObject({ ok: true, lat: 25.034, lng: 121.5645, url: s });
  });
});

describe('폰 공유 단축 링크', () => {
  it.each([
    ['https://maps.app.goo.gl/AbCdEfGh123'],
    ['maps.app.goo.gl/AbCdEfGh123'],
    ['https://goo.gl/maps/AbCdEfGh123'],
    ['타이베이 101\nhttps://maps.app.goo.gl/AbCdEfGh123'], // 폰 공유는 이름 + 링크로 오기도 한다
  ])('%s → 안내', s => {
    expect(parseInput(s)).toEqual({ ok: false, reason: 'short' });
  });
  it('안내 문구는 PRD와 같다', () => {
    expect(PARSE_MSG.short).toBe('폰 공유 링크에는 좌표가 없어요. 구글맵에서 위치를 길게 눌러 나온 좌표를 복사해 주세요');
  });
});

describe('못 읽는 것', () => {
  it('빈 값', () => {
    expect(parseInput('')).toEqual({ ok: false, reason: 'empty' });
    expect(parseInput('   ')).toEqual({ ok: false, reason: 'empty' });
  });
  it.each([
    ['도톤보리'],
    ['https://www.google.com/maps/place/Dotonbori'],
    ['https://example.com/'],
  ])('%s', s => {
    expect(parseInput(s)).toEqual({ ok: false, reason: 'unknown' });
  });
  it('http(s)가 아닌 주소는 url로 저장하지 않는다', () => {
    const r = parseInput('javascript:alert(1)//@25.0340,121.5645');
    expect(r.ok && r.url).toBeFalsy();
  });
});

describe('구글맵 주소 만들기', () => {
  const a = { lat: 25.034, lng: 121.5645 }, b = { lat: 25.0421, lng: 121.507 };
  it('장소 보기: url이 있으면 그걸 먼저', () => {
    expect(placeUrl(a)).toBe('https://www.google.com/maps/search/?api=1&query=25.034000,121.564500');
    expect(placeUrl({ ...a, url: 'https://www.google.com/maps/place/X/@1,2' })).toBe('https://www.google.com/maps/place/X/@1,2');
  });
  it('구간 길찾기 (대중교통)', () => {
    expect(legUrl(a, b)).toBe('https://www.google.com/maps/dir/?api=1&origin=25.034000,121.564500&destination=25.042100,121.507000&travelmode=transit');
  });
  it('하루 전체 경로: 경유지는 최대 9곳', () => {
    const ps = Array.from({ length: 13 }, (_, i) => ({ lat: 25 + i / 100, lng: 121.5 }));
    const u = dayUrl(ps);
    expect(u).toContain('travelmode=walking');
    expect(u.match(/waypoints=([^&]+)/)![1].split('%7C')).toHaveLength(9);
    expect(dayUrl([])).toBe('');
    expect(dayUrl([a])).toBe(placeUrl(a));
  });
});
