// 동선 지도: Leaflet + OpenStreetMap 타일 (무료, API 키 필요 없음)

import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { S, ui, place, CATS, isKey } from './state.ts';
import type { Place, DayEntry } from './state.ts';
import { step } from './route.ts';
import { $, esc } from './util.ts';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
const DEFAULT_CENTER: L.LatLngTuple = [25.04, 121.53]; // 여행지 정보가 없는 예전 일정에서 장소가 없을 때 (타이베이)
const WORLD_CENTER: L.LatLngTuple = [20, 100]; // 직접 입력한 여행지: 아시아 쪽 세계 지도

let map: L.Map | null = null;
const layer = L.layerGroup(); // 마커·선은 모두 여기에 넣고, 다시 그릴 때 한꺼번에 지운다
let fitKey = '';
let onPinCb: (k: string) => void = () => {};

const short = (s: string) => s.length > 13 ? s.slice(0, 12) + '…' : s;

/** 지도 위 마커와 선을 지금 상태에 맞게 다시 그린다. (지도 객체는 그대로 둔다) */
export function drawMap(): void {
  if (!map) return;
  if (!map.getContainer().clientWidth) return; // 시작 화면 등으로 지도가 숨어 있으면 보일 때 그린다
  layer.clearLayers();
  const d = S.days[ui.day] || [], go = ui.mode === 'go';
  const dayPl = [...new Set(d.map(e => e.p))].map(place);
  const fit: Place[] = (ui.all || !dayPl.length) ? S.places : dayPl;
  $('#mapmsg').hidden = S.places.length > 0 || !!ui.pending;

  // 그날 일정에 없는 저장 장소: 작은 회색 점
  const onDay = new Set(dayPl.map(p => p.id));
  const ghostLabels = ui.all || !d.length;
  S.places.filter(p => !onDay.has(p.id)).forEach(p => {
    L.circleMarker([p.lat, p.lng], { radius: 5, className: 'ghost-mk' })
      .bindTooltip(esc(short(p.name)), { className: 'mk-lb gt', direction: 'right', offset: [6, 0], permanent: ghostLabels })
      .addTo(layer);
  });

  // 경로선 (여행 중 모드: 다녀온 구간은 흐리게, 다음 구간은 노란 굵은 선)
  const ni = go ? d.findIndex(e => !e.done) : -1;
  let nextLine: L.Polyline | null = null;
  for (let i = 1; i < d.length; i++) {
    const A = place(d[i - 1].p), B = place(d[i].p);
    const cls = go ? (i === ni ? ' nx' : d[i].done ? ' dn' : '') : '', st = step(d[i - 1], d[i]);
    const line = L.polyline([[A.lat, A.lng], [B.lat, B.lng]], { className: 'seg-l' + cls + (st.fly ? ' fly' : '') })
      .bindTooltip(esc(st.s), { sticky: true, className: 'mk-lb' });
    if (cls === ' nx') nextLine = line; else line.addTo(layer);
  }
  if (nextLine) nextLine.addTo(layer); // 다음 구간은 맨 위에

  // 번호 마커. 같은 장소가 여러 번 나오면 번호를 "1·5"처럼 합친다
  interface Grp { p: Place; e: DayEntry; n: number[]; dn: boolean; nx: boolean }
  const groups = new Map<string, Grp>();
  d.forEach((e, i) => {
    const p = place(e.p);
    if (!groups.has(p.id)) groups.set(p.id, { p, e, n: [], dn: true, nx: false });
    const g = groups.get(p.id)!;
    g.n.push(i + 1);
    if (!e.done) g.dn = false;
    if (i === ni) g.nx = true;
  });
  groups.forEach(g => {
    const t = g.n.join('·'), w = Math.max(28, t.length * 8 + 14), col = CATS[g.p.cat].c;
    const icon = L.divIcon({
      className: 'mk-wrap',
      html: `<div class="mk${go && g.dn ? ' dn' : ''}${g.nx ? ' nx' : ''}${isKey(g.p.cat) ? ' key' : ''}" style="background:${col}">${t}</div>`,
      iconSize: [w, 28],
      iconAnchor: [w / 2, 14],
    });
    L.marker([g.p.lat, g.p.lng], { icon, title: g.p.name, zIndexOffset: g.nx ? 1000 : 0 })
      .bindTooltip(esc(short(g.p.name)), { permanent: true, direction: 'right', offset: [w / 2, 0], className: 'mk-lb' })
      .on('click', () => onPinCb(g.e.k))
      .addTo(layer);
  });

  // "지도에서 찍기"로 고른 위치: 노란 점
  if (ui.pending) L.circleMarker([ui.pending.lat, ui.pending.lng], { radius: 9, className: 'pend-mk' }).addTo(layer);

  // 날짜를 바꾸거나 그날 장소가 바뀌었을 때만 화면을 맞춘다 (사용자가 옮겨 둔 지도를 함부로 되돌리지 않게)
  const dest = S.dest;
  const key = [ui.day, ui.all, fit.map(p => p.id).sort().join(','), dest?.name, dest?.lat, dest?.lng].join('|');
  if (key !== fitKey) {
    fitKey = key;
    if (fit.length) map.fitBounds(L.latLngBounds(fit.map(p => [p.lat, p.lng] as L.LatLngTuple)), { padding: [48, 48], maxZoom: 16 });
    // 장소가 아직 없으면 여행지 도시 중심, 좌표 없는 여행지(직접 입력)는 세계 지도
    else if (dest?.lat != null && dest.lng != null) map.setView([dest.lat, dest.lng], 12);
    else if (dest) map.setView(WORLD_CENTER, 2);
    else map.setView(DEFAULT_CENTER, 12);
  }
  // 붙여넣은 위치(노란 점)가 지금 화면 밖이면 그쪽으로 옮겨 보여준다
  if (ui.pending && !map.getBounds().contains([ui.pending.lat, ui.pending.lng])) map.panTo([ui.pending.lat, ui.pending.lng]);
  declutter();
}

/** 이름표끼리 또는 마커와 겹치면 뒤에 오는 이름표를 숨긴다. (확대하면 다시 보인다) */
function declutter(): void {
  const kept: DOMRect[] = [];
  document.querySelectorAll('#map .leaflet-marker-icon').forEach(el => kept.push(el.getBoundingClientRect()));
  const hit = (r: DOMRect) => kept.some(q => r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top);
  // 그날 일정 이름표(순서대로)를 먼저, 회색 장소 이름표는 나중에
  const tips = [...document.querySelectorAll<HTMLElement>('#map .mk-lb:not(.gt)'), ...document.querySelectorAll<HTMLElement>('#map .mk-lb.gt')];
  tips.forEach(el => {
    el.style.visibility = '';
    const r = el.getBoundingClientRect();
    if (hit(r)) el.style.visibility = 'hidden';
    else kept.push(r);
  });
}

/**
 * 지도를 한 번만 만든다.
 * onPick: "지도에서 찍기" 중에 누른 위치의 좌표를 넘겨준다.
 * onPin: 번호 마커를 누르면 그 일정의 k 값을 넘겨준다.
 */
export function initMap(onPick: (lat: number, lng: number) => void, onPin: (k: string) => void): void {
  onPinCb = onPin;
  const el = $('#map');
  map = L.map(el, { center: DEFAULT_CENTER, zoom: 12 });
  map.attributionControl.setPrefix(false); // 'Leaflet' 글자는 빼고 OSM 저작권 표시만 남긴다 (폰 화면 공간 절약)
  L.tileLayer(TILE_URL, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(map);
  L.control.scale({ imperial: false }).addTo(map);
  layer.addTo(map);
  map.on('click', e => { if (ui.pick) onPick(e.latlng.lat, e.latlng.lng); });
  map.on('zoomend', declutter);
  // 크기가 바뀌면(시작 화면에서 넘어올 때 포함) 지도 크기를 다시 재고 다시 그린다.
  // 숨어 있다가(체크리스트·가계부 화면) 다시 보이면 그날 장소에 맞춰 화면을 다시 맞춘다
  let lastW = el.clientWidth;
  new ResizeObserver(() => {
    if (!lastW && el.clientWidth) fitKey = '';
    lastW = el.clientWidth;
    map?.invalidateSize();
    drawMap();
  }).observe(el);
}
