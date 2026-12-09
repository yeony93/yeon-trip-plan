// 앱 시작: 화면 그리기, 버튼·입력·드래그 이벤트 연결

import './style.css';
import { S, setTrip, ui, hist, CATS, norm, SAMPLE, uid, save, snap, commit, onRender, place, locate, dShort, firstRun, MAX_DAYS, addDays, daysBetween, nightsTxt } from './state.ts';
import type { Category, Trip } from './state.ts';
import { initStart, openStart, closeStart } from './views/start.ts';
import { optimizeRoute } from './route.ts';
import { parseLoc } from './links.ts';
import { initMap, drawMap } from './map.ts';
import { renderPlan, renderSaved } from './views/plan.ts';
import { renderGo } from './views/go.ts';
import { $, toast } from './util.ts';

const inp = (s: string) => $<HTMLInputElement>(s);

function render(): void {
  if (ui.day >= S.days.length) ui.day = S.days.length - 1;
  const t = inp('#title');
  if (document.activeElement !== t) t.value = S.title;
  inp('#start').value = S.start;
  const end = inp('#end');
  end.value = addDays(S.start, S.days.length - 1); // 도착일 = 출발일 + (일수 - 1)
  end.min = S.start;
  end.max = addDays(S.start, MAX_DAYS - 1);
  $('#stat').textContent = `${nightsTxt(S.days.length)} · 저장한 장소 ${S.places.length}곳`;
  $('#sampleNote').hidden = !S.isSample;
  document.querySelectorAll<HTMLButtonElement>('.seg button').forEach(b => {
    const on = b.dataset.m === ui.mode;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $<HTMLButtonElement>('#undoB').disabled = !hist.length;
  renderTabs();
  renderList();
  $('#planOnly').hidden = ui.mode !== 'plan';
  if (ui.mode === 'plan') renderSaved();
  drawMap();
}
function renderTabs(): void {
  $('#tabs').innerHTML = S.days.map((_, i) => `<button class="tab${i === ui.day ? ' on' : ''}" data-a="day" data-i="${i}" aria-current="${i === ui.day}"><b>${i + 1}일차</b><small>${dShort(i)}</small></button>`).join('')
    + (ui.mode === 'plan' ? `<button class="tab add" data-a="addday">+ 하루</button>` : '');
}
function renderList(): void { if (ui.mode === 'plan') renderPlan(); else renderGo(); }

function undo(): void {
  const prev = hist.pop();
  if (!prev) return;
  setTrip(norm(JSON.parse(prev))!);
  save();
  render();
  toast('되돌렸어요');
}

function optimize(): void {
  const d = S.days[ui.day];
  if (d.length < 3) return;
  const { route, before, after } = optimizeRoute(d);
  if (after >= before - 0.05) return toast('지금 순서가 이미 가장 짧은 동선이에요');
  snap();
  S.days[ui.day] = route;
  commit();
  toast(`첫 장소는 그대로 두고 순서를 바꿨어요 · ${before.toFixed(1)}km → ${after.toFixed(1)}km`, true);
}

function addPlace(): void {
  const name = inp('#fName').value.trim();
  if (!name) { inp('#fName').focus(); return toast('장소 이름을 입력해 주세요'); }
  const loc = parseLoc(inp('#fLoc').value);
  if (!loc) { inp('#fLoc').focus(); return toast('위치를 읽지 못했어요. 구글맵 링크나 좌표를 넣거나 지도에서 찍어주세요'); }
  snap();
  const cat = $<HTMLSelectElement>('#fCat').value as Category;
  const p = { id: uid(), name: name.slice(0, 60), cat, lat: loc.lat, lng: loc.lng, dur: 60, memo: '' };
  S.places.push(p);
  if (inp('#fToDay').checked) S.days[ui.day].push({ k: uid(), p: p.id });
  inp('#fName').value = '';
  inp('#fLoc').value = '';
  ui.pending = null;
  ui.pick = false;
  updPick();
  commit();
  toast(`‘${p.name}’ 저장했어요`, true);
}

function updPick(): void {
  $('#pickbar').hidden = !ui.pick;
  $('#fig').classList.toggle('picking', ui.pick);
  $('#pickB').textContent = ui.pick ? '찍는 중…' : '지도에서 찍기';
}
function openBk(): void { $<HTMLTextAreaElement>('#bk').value = JSON.stringify(S); $('#newWarn').hidden = true; $('#ov').hidden = false; $('#bk').focus(); }
function closeBk(): void { $('#ov').hidden = true; }

/** 백업 내용을 클립보드에 복사. 성공하면 true */
async function copyBackup(): Promise<boolean> {
  const ta = $<HTMLTextAreaElement>('#bk');
  try { await navigator.clipboard.writeText(ta.value); toast('복사했어요. 메모장 등에 붙여넣어 두세요'); return true; }
  catch { ta.select(); toast('내용을 선택해 뒀어요. 직접 복사해 주세요'); return false; }
}

// ---- 시작 화면 ----
let hasTrip = !firstRun; // 처음 실행해서 아직 여행을 안 만들었으면 false
function startTrip(t: Trip, keepSample: boolean, msg: string): void {
  if (hasTrip) snap(); // 이전 일정은 되돌리기로 복구할 수 있게
  setTrip(t);
  hasTrip = true;
  ui.day = 0; ui.open = null; ui.all = false; ui.mode = 'plan'; ui.pick = false; ui.pending = null;
  $('#allB').setAttribute('aria-pressed', 'false');
  updPick();
  closeStart();
  commit(keepSample);
  toast(msg, hist.length > 0);
}
function openNewTrip(): void { closeBk(); openStart(hasTrip); }

/** 도착일을 바꿨을 때: 일수를 늘리거나 줄인다 (PRD "여행 기간 규칙") */
function changeEnd(value: string): void {
  const n = value ? daysBetween(S.start, value) + 1 : 0;
  if (n < 1) { render(); return toast('도착일은 출발일보다 빠를 수 없어요'); }
  if (n > MAX_DAYS) { render(); return toast(`최대 ${MAX_DAYS}일까지 만들 수 있어요`); }
  if (n === S.days.length) return;
  if (n < S.days.length) {
    const lost = S.days.slice(n).reduce((c, d) => c + d.length, 0);
    if (lost && !confirm(`${n + 1}일차부터 일정 ${lost}곳이 빠져요.\n장소는 지우지 않고 '일정에 아직 없는 장소'로 돌려놓을게요. 계속할까요?`)) { render(); return; }
    snap();
    S.days.length = n;
    S.st.length = n;
    commit();
    toast(lost ? `${nightsTxt(n)}로 줄였어요. 빠진 장소는 아래 목록에 있어요` : `${nightsTxt(n)}로 줄였어요`, true);
  } else {
    snap();
    while (S.days.length < n) { S.days.push([]); S.st.push('09:00'); }
    commit();
    toast(`${nightsTxt(n)}로 늘렸어요`, true);
  }
}
function swap(k: string, dir: number): void {
  const L = locate(k);
  if (!L) return;
  const d = S.days[L.di], j = L.i + dir;
  if (j < 0 || j >= d.length) return;
  snap();
  [d[L.i], d[j]] = [d[j], d[L.i]];
  commit();
}

// ---- 시작 준비 ----
onRender(render);
initStart({
  onCreate: t => startTrip(t, false, `‘${t.title}’ 여행을 시작했어요`),
  onSample: () => startTrip(norm(SAMPLE())!, true, '예시 일정을 넣었어요'),
  onCancel: closeStart,
});
$('#fCat').innerHTML = Object.entries(CATS).map(([k, c]) => `<option value="${k}"${k === 'sight' ? ' selected' : ''}>${c.n}</option>`).join('');

initMap(
  (lat, lng) => {
    ui.pending = { lat, lng };
    inp('#fLoc').value = lat.toFixed(5) + ', ' + lng.toFixed(5);
    ui.pick = false;
    updPick();
    drawMap();
    if (!inp('#fName').value) inp('#fName').focus();
  },
  k => {
    if (ui.mode !== 'plan') return;
    ui.open = k;
    renderList();
    const el = document.querySelector(`.stop[data-k="${CSS.escape(k)}"]`);
    if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  },
);

// ---- 버튼 누르기 ----
document.addEventListener('click', ev => {
  const b = (ev.target as Element).closest<HTMLElement>('[data-a]');
  if (!b || (b as HTMLButtonElement).disabled) return;
  const a = b.dataset.a, k = b.dataset.k ?? '', pid = b.dataset.p ?? '';
  if (a === 'day') { ui.day = +(b.dataset.i ?? 0); ui.open = null; render(); }
  else if (a === 'addday') { if (S.days.length >= MAX_DAYS) return toast(`최대 ${MAX_DAYS}일까지 만들 수 있어요`); snap(); S.days.push([]); S.st.push('09:00'); ui.day = S.days.length - 1; commit(); }
  else if (a === 'delday') { if (S.days.length < 2) return; snap(); S.days.splice(ui.day, 1); S.st.splice(ui.day, 1); ui.day = Math.max(0, ui.day - 1); commit(); toast('하루를 삭제했어요', true); }
  else if (a === 'mode') { ui.mode = b.dataset.m === 'go' ? 'go' : 'plan'; ui.open = null; ui.pick = false; updPick(); render(); }
  else if (a === 'open') { ui.open = ui.open === k ? null : k; renderList(); }
  else if (a === 'up' || a === 'down') swap(k, a === 'up' ? -1 : 1);
  else if (a === 'rm') { const L = locate(k); if (!L) return; snap(); const nm = place(S.days[L.di][L.i].p).name; S.days[L.di].splice(L.i, 1); ui.open = null; commit(); toast(`‘${nm}’을(를) 일정에서 뺐어요`, true); }
  else if (a === 'addto') { snap(); S.days[ui.day].push({ k: uid(), p: pid }); commit(); toast(`${ui.day + 1}일차에 추가했어요`, true); }
  else if (a === 'delp') { snap(); S.places = S.places.filter(p => p.id !== pid); S.days = S.days.map(d => d.filter(e => e.p !== pid)); commit(); toast('장소를 삭제했어요', true); }
  else if (a === 'opt') optimize();
  else if (a === 'all') { ui.all = !ui.all; b.setAttribute('aria-pressed', String(ui.all)); drawMap(); }
  else if (a === 'pick') { ui.pick = !ui.pick; if (!ui.pick) ui.pending = null; updPick(); drawMap(); if (ui.pick) $('#fig').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  else if (a === 'addp') addPlace();
  else if (a === 'done' || a === 'tog') { const L = locate(k); if (!L) return; const e = S.days[L.di][L.i]; e.done = a === 'done' ? true : !e.done; commit(true); }
  else if (a === 'reset') { snap(); S.days[ui.day].forEach(e => { e.done = false; }); commit(true); toast('방문 기록을 지웠어요', true); }
  else if (a === 'undo') undo();
  else if (a === 'backup') openBk();
  else if (a === 'close') closeBk();
  else if (a === 'copy') copyBackup();
  else if (a === 'newtrip') {
    // 직접 만든 일정이 있으면 먼저 백업을 권한다
    if (hasTrip && S.places.length && !S.isSample) $('#newWarn').hidden = false;
    else openNewTrip();
  }
  else if (a === 'newcopy') copyBackup().then(ok => { if (ok) openNewTrip(); });
  else if (a === 'newgo') openNewTrip();
  else if (a === 'newno') $('#newWarn').hidden = true;
  else if (a === 'load') {
    let n = null;
    try { n = norm(JSON.parse($<HTMLTextAreaElement>('#bk').value)); } catch { /* 아래에서 안내 */ }
    if (!n) return toast('불러올 수 없는 내용이에요. 백업한 내용 전체를 붙여넣어 주세요');
    // 불러온 일정은 내 일정으로 취급 (새로고침해도 예시로 바뀌지 않게)
    snap(); setTrip(n); ui.day = 0; ui.open = null; commit(); closeBk(); toast('일정을 불러왔어요', true);
  }
  else if (a === 'sample') { closeBk(); startTrip(norm(SAMPLE())!, true, '예시 일정을 넣었어요'); }
});

// ---- 값 바꾸기 (선택 상자, 날짜, 시간 등) ----
document.addEventListener('change', ev => {
  const t = ev.target as HTMLInputElement, f = t.dataset.f;
  // 출발일을 바꾸면 일정은 그대로, 날짜만 같이 밀린다 (도착일도 같은 만큼 이동)
  if (t.id === 'start') { if (/^\d{4}-\d\d-\d\d$/.test(t.value)) { snap(); S.start = t.value; commit(); } else render(); return; }
  if (t.id === 'end') { changeEnd(t.value); return; }
  if (!f) return;
  if (f === 'st') { S.st[ui.day] = t.value || '09:00'; commit(); }
  else if (f === 'dur' || f === 'cat' || f === 'name') {
    const p = place(t.dataset.p ?? '');
    if (!p) return;
    snap();
    if (f === 'dur') p.dur = +t.value;
    else if (f === 'cat') p.cat = t.value in CATS ? t.value as Category : 'etc';
    else p.name = (t.value.trim() || p.name).slice(0, 60);
    commit();
  }
  else if (f === 'move') {
    const L = locate(t.dataset.k ?? ''), to = +t.value;
    if (!L || to === L.di) return;
    snap();
    const [e] = S.days[L.di].splice(L.i, 1);
    S.days[to].push(e);
    ui.open = null;
    commit();
    toast(`${to + 1}일차 마지막으로 옮겼어요`, true);
  }
});

// ---- 글자 입력 (메모, 검색, 제목) ----
document.addEventListener('input', ev => {
  const t = ev.target as HTMLInputElement;
  if (t.dataset.f === 'memo') { const p = place(t.dataset.p ?? ''); if (p) { p.memo = t.value.slice(0, 500); S.isSample = false; save(); } }
  else if (t.id === 'q') { ui.q = t.value; renderSaved(); }
  else if (t.id === 'title') { S.title = t.value.slice(0, 30); S.isSample = false; S.autoTitle = false; save(); } // 직접 고친 이름은 자동으로 바꾸지 않는다
  else if (t.id === 'fLoc') { if (ui.pending) { ui.pending = null; drawMap(); } }
});

document.addEventListener('keydown', ev => {
  if (ev.key !== 'Escape') return;
  if (!$('#ov').hidden) closeBk();
  else if (ui.pick) { ui.pick = false; ui.pending = null; updPick(); drawMap(); }
});
$('#ov').addEventListener('click', ev => { if ((ev.target as Element).id === 'ov') closeBk(); });

// ---- 드래그 앤 드롭 (PC) ----
let dragK: string | null = null;
const clr = () => document.querySelectorAll('.over,.drag').forEach(x => x.classList.remove('over', 'drag'));
const near = (ev: Event, sel: string) => (ev.target as Element).closest?.<HTMLElement>(sel) ?? null;
document.addEventListener('dragstart', e => {
  const li = near(e, '.stop');
  if (!li) return;
  dragK = li.dataset.k ?? null;
  li.classList.add('drag');
  try { e.dataTransfer!.effectAllowed = 'move'; e.dataTransfer!.setData('text/plain', dragK ?? ''); } catch { /* 무시 */ }
});
document.addEventListener('dragover', e => {
  if (!dragK) return;
  const tg = near(e, '.stop') || near(e, '.tab[data-i]');
  if (!tg) return;
  e.preventDefault();
  document.querySelectorAll('.over').forEach(x => x.classList.remove('over'));
  tg.classList.add('over');
});
document.addEventListener('drop', e => {
  if (!dragK) return;
  const st = near(e, '.stop'), tb = near(e, '.tab[data-i]');
  const k = dragK;
  dragK = null;
  clr();
  if (st) {
    e.preventDefault();
    const L = locate(k), T = locate(st.dataset.k ?? '');
    if (!L || !T || L.di !== T.di || L.i === T.i) return;
    snap();
    const d = S.days[L.di];
    const [x] = d.splice(L.i, 1);
    d.splice(T.i, 0, x);
    commit();
  } else if (tb) {
    e.preventDefault();
    const to = +(tb.dataset.i ?? 0), L = locate(k);
    if (!L || to === L.di) return;
    snap();
    const [x] = S.days[L.di].splice(L.i, 1);
    S.days[to].push(x);
    commit();
    toast(`${to + 1}일차로 옮겼어요`, true);
  }
});
document.addEventListener('dragend', () => { dragK = null; clr(); });

render();
if (firstRun) openStart(false);
