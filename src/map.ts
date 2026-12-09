// 동선 지도 (지금은 프로토타입의 SVG 격자 지도. 3단계에서 Leaflet으로 바꿀 예정)

import { S, ui, place, CATS } from './state.ts';
import type { Place, DayEntry } from './state.ts';
import { leg } from './route.ts';
import { $, esc } from './util.ts';

interface Proj { W: number; H: number; k: number; cx: number; cLat: number; cLng: number }
interface Box { x: number; y: number; w: number; h: number }

let svg: SVGSVGElement;
let proj: Proj | null = null;

/** 글자 폭 대충 재기 (이름표가 겹치지 않게 하려고) */
function tw(s: string, big: boolean): number {
  let w = 0;
  for (const ch of s) w += /[ᄀ-ￜ]/.test(ch) ? (big ? 13 : 12) : (big ? 7.4 : 6.8);
  return w;
}

export function drawMap(): void {
  const W = svg.clientWidth, H = svg.clientHeight;
  if (!W || !H) return;
  const d = S.days[ui.day] || [], go = ui.mode === 'go';
  const dayPl = [...new Set(d.map(e => e.p))].map(place);
  const fit: { lat: number; lng: number }[] = (ui.all || !dayPl.length) ? S.places.slice() : dayPl.slice();
  if (ui.pending) fit.push(ui.pending);
  if (!fit.length) {
    proj = { W, H, k: 9000, cx: Math.cos(25.04 * Math.PI / 180), cLat: 25.04, cLng: 121.53 };
    svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="lb gt">장소를 저장하면 여기에 동선이 그려져요</text>`;
    return;
  }
  const lats = fit.map(p => p.lat), lngs = fit.map(p => p.lng);
  const a = Math.min(...lats), b = Math.max(...lats), c = Math.min(...lngs), e = Math.max(...lngs);
  const cLat = (a + b) / 2, cLng = (c + e) / 2, cx = Math.cos(cLat * Math.PI / 180);
  const hx = Math.max((e - c) * cx / 2, 0.004), hy = Math.max((b - a) / 2, 0.003), pad = W < 520 ? 38 : 56;
  const k = Math.min((W - 2 * pad) / (2 * hx), (H - 2 * pad - 30) / (2 * hy));
  const X = (g: number) => W / 2 + (g - cLng) * cx * k, Y = (t: number) => H / 2 - (t - cLat) * k;
  proj = { W, H, k, cx, cLat, cLng };
  const pxKm = k / 111.32, step = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find(s => s * pxKm >= 70) || 1000, gs = step * pxKm;
  let o = '';
  for (let x = (W / 2) % gs; x < W; x += gs) o += `<line class="gl" x1="${x.toFixed(1)}" y1="0" x2="${x.toFixed(1)}" y2="${H}"/>`;
  for (let y = (H / 2) % gs; y < H; y += gs) o += `<line class="gl" x1="0" y1="${y.toFixed(1)}" x2="${W}" y2="${y.toFixed(1)}"/>`;
  const boxes: Box[] = [{ x: 0, y: H - 40, w: Math.min(gs, W / 2) + 70, h: 40 }, { x: W - 200, y: 0, w: 200, h: 56 }];
  const hit = (r: Box) => r.x < 4 || r.y < 4 || r.x + r.w > W - 4 || r.y + r.h > H - 4 || boxes.some(q => r.x < q.x + q.w && r.x + r.w > q.x && r.y < q.y + q.h && r.y + r.h > q.y);
  const lab = (x: number, y: number, txt: string, off: number, cls = '') => {
    txt = txt.length > 13 ? txt.slice(0, 12) + '…' : txt;
    const big = cls !== 'gt', w = tw(txt, big) + 4, h = 18;
    for (const p of [{ x: x + off + 4, y: y - h / 2 }, { x: x - off - 4 - w, y: y - h / 2 }, { x: x - w / 2, y: y - off - 2 - h }, { x: x - w / 2, y: y + off + 2 }]) {
      const r: Box = { ...p, w, h };
      if (!hit(r)) { boxes.push(r); return `<text class="lb ${cls}" x="${(r.x + 2).toFixed(1)}" y="${(r.y + 13.5).toFixed(1)}">${esc(txt)}</text>`; }
    }
    return '';
  };
  const onDay = new Set(dayPl.map(p => p.id));
  const ghosts = S.places.filter(p => !onDay.has(p.id)).map(p => ({ p, x: X(p.lng), y: Y(p.lat) }))
    .filter(g => g.x > -10 && g.x < W + 10 && g.y > -10 && g.y < H + 10);
  ghosts.forEach(g => { o += `<g class="ghost"><circle cx="${g.x.toFixed(1)}" cy="${g.y.toFixed(1)}" r="5"/><title>${esc(g.p.name)}</title></g>`; });
  const pts = d.map(en => { const p = place(en.p); return { x: X(p.lng), y: Y(p.lat), e: en, p }; });
  const ni = go ? d.findIndex(en => !en.done) : -1;
  let segs = '';
  const pills: { x: number; y: number; t: string }[] = [];
  for (let i = 1; i < pts.length; i++) {
    const A = pts[i - 1], B = pts[i];
    const cls = go ? (i === ni ? ' nx' : B.e.done ? ' dn' : '') : '';
    segs += `<line class="seg-l${cls}" x1="${A.x.toFixed(1)}" y1="${A.y.toFixed(1)}" x2="${B.x.toFixed(1)}" y2="${B.y.toFixed(1)}"/>`;
    if (Math.hypot(B.x - A.x, B.y - A.y) > 110) pills.push({ x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, t: leg(A.p, B.p).s });
  }
  o += segs;
  // 같은 장소가 여러 번 나오면 번호를 "1·5"처럼 합친다
  interface Grp { x: number; y: number; e: DayEntry; p: Place; n: number[]; dn: boolean; nx: boolean; w: number }
  const groups = new Map<string, Grp>();
  pts.forEach((q, i) => {
    if (!groups.has(q.p.id)) groups.set(q.p.id, { ...q, n: [], dn: true, nx: false, w: 28 });
    const g = groups.get(q.p.id)!;
    g.n.push(i + 1);
    if (!q.e.done) g.dn = false;
    if (i === ni) g.nx = true;
  });
  const G = [...groups.values()];
  G.forEach(g => { const t = g.n.join('·'), w = Math.max(28, t.length * 8 + 14); g.w = w; boxes.push({ x: g.x - w / 2 - 2, y: g.y - 16, w: w + 4, h: 32 }); });
  let pins = '', labels = '';
  G.forEach(g => {
    const col = CATS[g.p.cat].c, t = g.n.join('·');
    pins += `<g class="pin${go && g.dn ? ' dn' : ''}${g.nx ? ' nx' : ''}" data-k="${g.e.k}" transform="translate(${g.x.toFixed(1)},${g.y.toFixed(1)})">${g.w > 28 ? `<rect x="${-g.w / 2}" y="-14" width="${g.w}" height="28" rx="14" fill="${col}"/>` : `<circle r="14" fill="${col}"/>`}<text dy="4.5">${t}</text><title>${esc(g.p.name)}</title></g>`;
    labels += lab(g.x, g.y, g.p.name, g.w / 2);
  });
  pills.forEach(q => {
    const w = tw(q.t, false) + 14, r = { x: q.x - w / 2, y: q.y - 10, w, h: 20 };
    if (!hit(r)) { boxes.push(r); labels += `<g class="pill"><rect x="${r.x.toFixed(1)}" y="${r.y.toFixed(1)}" width="${w.toFixed(1)}" height="20" rx="10"/><text x="${q.x.toFixed(1)}" y="${(q.y + 4).toFixed(1)}">${esc(q.t)}</text></g>`; }
  });
  if (ui.all || !pts.length) ghosts.forEach(g => { labels += lab(g.x, g.y, g.p.name, 6, 'gt'); });
  o += labels + pins;
  if (ui.pending) o += `<g class="pend" transform="translate(${X(ui.pending.lng).toFixed(1)},${Y(ui.pending.lat).toFixed(1)})"><circle r="9"/></g>`;
  const sw = Math.min(gs, W / 2);
  o += `<g class="scl" transform="translate(18,${H - 16})"><line x1="0" y1="0" x2="${sw.toFixed(1)}" y2="0"/><line x1="0" y1="-5" x2="0" y2="0"/><line x1="${sw.toFixed(1)}" y1="-5" x2="${sw.toFixed(1)}" y2="0"/><text x="${(sw + 8).toFixed(1)}" y="4">${step < 1 ? step * 1000 + 'm' : step + 'km'}</text></g>`;
  svg.innerHTML = o;
}

/**
 * 지도를 준비한다.
 * onPick: "지도에서 찍기" 중에 누른 위치의 좌표를 넘겨준다.
 * onPin: 번호 핀을 누르면 그 일정의 k 값을 넘겨준다.
 */
export function initMap(onPick: (lat: number, lng: number) => void, onPin: (k: string) => void): void {
  svg = $('#map') as unknown as SVGSVGElement;
  new ResizeObserver(() => drawMap()).observe(svg);
  svg.addEventListener('click', ev => {
    if (ui.pick && proj) {
      const r = svg.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      const lng = proj.cLng + (x - proj.W / 2) / (proj.cx * proj.k), lat = proj.cLat - (y - proj.H / 2) / proj.k;
      onPick(lat, lng);
      return;
    }
    const g = (ev.target as Element).closest<SVGGElement>('.pin');
    if (g && g.dataset.k) onPin(g.dataset.k);
  });
}
