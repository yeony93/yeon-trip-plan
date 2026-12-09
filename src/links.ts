// 구글맵 링크 해석과 구글맵 주소 만들기. API 키 없이 URL만 쓴다.
// 이 파일은 앱 상태(state.ts)를 쓰지 않는다 → 테스트(links.test.ts)로 따로 검사할 수 있다.

export type LL = { lat: number; lng: number };

const ll = (p: LL) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

/** 장소 하나 보기. 붙여넣은 구글맵 링크 원본(url)이 있으면 그걸 먼저 쓴다 */
export const placeUrl = (p: LL & { url?: string }) => p.url || `https://www.google.com/maps/search/?api=1&query=${ll(p)}`;

/** 한 구간 길찾기 (대중교통) */
export const legUrl = (a: LL, b: LL) => `https://www.google.com/maps/dir/?api=1&origin=${ll(a)}&destination=${ll(b)}&travelmode=transit`;

/** 하루 전체 경로 (도보, 경유지 최대 9곳) */
export function dayUrl(ps: LL[]): string {
  if (!ps.length) return '';
  if (ps.length === 1) return placeUrl({ lat: ps[0].lat, lng: ps[0].lng });
  const w = ps.slice(1, -1).slice(0, 9).map(ll).join('%7C');
  return `https://www.google.com/maps/dir/?api=1&origin=${ll(ps[0])}&destination=${ll(ps[ps.length - 1])}${w ? '&waypoints=' + w : ''}&travelmode=walking`;
}

/** 붙여넣은 글자를 해석한 결과 */
export type Parsed =
  | { ok: true; lat: number; lng: number; name?: string; url?: string }
  | { ok: false; reason: 'empty' | 'short' | 'unknown' };

/** 결과가 실패일 때 화면에 보여줄 안내 */
export const PARSE_MSG = {
  empty: '구글맵 링크나 좌표를 넣어 주세요',
  short: '폰 공유 링크에는 좌표가 없어요. 구글맵에서 위치를 길게 눌러 나온 좌표를 복사해 주세요',
  unknown: '위치를 읽지 못했어요. 구글맵 주소창 링크나 "25.0340, 121.5645" 같은 좌표를 넣어 주세요',
} as const;

const SHORT_LINK = /(?:maps\.app\.goo\.gl|goo\.gl\/maps)\//i;
const okLL = (lat: number, lng: number) => isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/** "/maps/place/도톤보리/@..." 에서 장소 이름을 꺼낸다 */
function placeName(s: string): string | undefined {
  const m = s.match(/\/maps\/place\/([^/@?#]+)/);
  if (!m) return undefined;
  let name = m[1].replace(/\+/g, ' ');
  try { name = decodeURIComponent(name); } catch { /* 깨진 글자는 그대로 */ }
  name = name.trim();
  // 이름 자리에 좌표가 들어 있는 링크(지도에서 찍은 곳)는 이름으로 쓰지 않는다
  if (!name || /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(name)) return undefined;
  return name.slice(0, 60);
}

/**
 * 구글맵 링크나 좌표 글자에서 위치를 읽는다 (PRD 5장).
 * 1) 장소 실제 위치 !3d위도!4d경도  2) ?q= / ?query= / ?ll= / ?destination=  3) @위도,경도(화면 중심)  4) "위도, 경도"
 */
export function parseInput(input: string): Parsed {
  const raw = (input || '').trim();
  if (!raw) return { ok: false, reason: 'empty' };
  const s = raw.replace(/%2C/gi, ',').replace(/%20/g, ' ');
  // 링크 원본은 http(s)로 시작할 때만 저장한다 (누르면 열리는 주소라 안전한 것만)
  const isLink = /^https?:\/\//i.test(raw);

  const m = s.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/)
    || s.match(/[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/)
    || s.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/)
    || s.replace(/^[(\s]+|[)\s]+$/g, '').match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (m) {
    const lat = +m[1], lng = +m[2];
    if (!okLL(lat, lng)) return { ok: false, reason: 'unknown' };
    const r: Parsed = { ok: true, lat, lng };
    if (isLink) {
      r.url = raw.slice(0, 2000);
      const name = placeName(s);
      if (name) r.name = name;
    }
    return r;
  }
  // 좌표를 못 찾았는데 폰 공유 단축 링크가 들어 있으면 따로 안내한다 (단축 링크에는 좌표가 없다)
  if (SHORT_LINK.test(raw)) return { ok: false, reason: 'short' };
  return { ok: false, reason: 'unknown' };
}
