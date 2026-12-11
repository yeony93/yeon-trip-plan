// 앱 시작: 화면 그리기, 버튼·입력·드래그 이벤트 연결

import './style.css';
import {
  S, setTrip, ui, hist, CATS, norm, SAMPLE, uid, save, snap, commit, onRender, place, locate, dShort, firstRun, nightsTxt,
  newTrip, openTrip, deleteTrip, restoreTrip, importTrips, backupOne, backupAll, tripCount, MAX_TRIPS, onSaveFail, curTripId,
  getTrip, editTrip, resizeDays, isMode, defaultChecklist, tripStatus, daysBetween, today,
} from './state.ts';
import type { Category, Trip, Place } from './state.ts';
import { initStart, openStart, closeStart, renderTrips, endEdit } from './views/start.ts';
import type { TripInfo } from './views/start.ts';
import { optimizeRoute } from './route.ts';
import { parseInput, PARSE_MSG } from './links.ts';
import type { Parsed } from './links.ts';
import { initMap, drawMap } from './map.ts';
import { renderPlan, renderSaved } from './views/plan.ts';
import { renderGo } from './views/go.ts';
import { renderCheck } from './views/check.ts';
import { renderBudget, budgetClick, budgetChange, budgetKey, resetBudgetUi } from './views/budget.ts';
import { $, toast, initToast, setDefaultUndo } from './util.ts';

const inp = (s: string) => $<HTMLInputElement>(s);

function render(): void {
  if (ui.day >= S.days.length) ui.day = S.days.length - 1;
  const t = inp('#title');
  if (document.activeElement !== t) t.value = S.title;
  fitTitle();
  // 이름 옆 작은 표시: D-9 / (캐리어) 2일차 / 지난 여행 (내 여행 카드와 같은 모양)
  const st = tripStatus(S.start, S.days.length), bd = $('#dBadge');
  bd.textContent = st.label;
  bd.className = 'tbadge ' + st.kind;
  // 날짜는 글자로만 보여준다 (고치는 곳은 '내 여행' 목록의 "수정")
  $('#dates').textContent = `${dShort(0)} ~ ${dShort(S.days.length - 1)}`;
  $('#stat').textContent = `${nightsTxt(S.days.length)} · 저장한 장소 ${S.places.length}곳`;
  $('#sampleNote').hidden = !S.isSample;
  // '여행일정' 칸은 일정 짜기·여행 중 화면 둘 다 맡는다
  const segM = ui.mode === 'go' ? 'plan' : ui.mode;
  document.querySelectorAll<HTMLButtonElement>('.seg button').forEach(b => {
    const on = b.dataset.m === segM;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $<HTMLButtonElement>('#undoB').disabled = !hist.length;
  // 체크리스트·가계부 화면에서는 지도와 날짜 탭을 숨기고 넓게 쓴다
  const noMap = ui.mode === 'check' || ui.mode === 'budget';
  $('.mapcol').hidden = noMap;
  $('main.app').classList.toggle('nomap', noMap);
  $('main.app').classList.toggle('wide', ui.mode === 'budget'); // 가계부는 PC에서 두 칸이라 조금 넓게
  $('#tabs').hidden = noMap;
  renderTabs();
  renderList();
  $('#planOnly').hidden = ui.mode !== 'plan';
  if (ui.mode === 'plan') renderSaved();
  drawMap();
}
/** 여행 이름 칸 폭을 글자 길이에 맞춘다 (바로 옆에 D- 표시가 붙도록) */
let measureCtx: CanvasRenderingContext2D | null = null;
function fitTitle(): void {
  const t = inp('#title');
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return;
  const cs = getComputedStyle(t);
  measureCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const w = measureCtx.measureText(t.value || t.placeholder || '여행 이름').width;
  t.style.width = `${Math.ceil(w) + 12}px`;
}
document.fonts?.ready.then(fitTitle); // 글꼴을 다 받은 뒤 한 번 더 잰다
window.addEventListener('resize', fitTitle); // 화면 폭에 따라 글자 크기가 바뀌므로 (폰 가로·세로 돌리기 등)

/**
 * '여행일정' 칸을 열 때: 여행 기간(출발일~도착일)이면 여행 중 화면을 오늘 날짜로,
 * 그 밖에는 일정 짜기 화면 (PRD v0.6, F9)
 */
function openTripView(): void {
  const st = tripStatus(S.start, S.days.length);
  if (st.kind === 'now') {
    ui.mode = 'go';
    ui.day = Math.max(0, Math.min(S.days.length - 1, daysBetween(S.start, today())));
  } else ui.mode = 'plan';
}

function renderTabs(): void {
  $('#tabs').innerHTML = S.days.map((_, i) => `<button class="tab${i === ui.day ? ' on' : ''}" data-a="day" data-i="${i}" aria-current="${i === ui.day}"><b>${i + 1}일차</b><small>${dShort(i)}</small></button>`).join('');
}
function renderList(): void {
  if (ui.mode === 'plan') renderPlan();
  else if (ui.mode === 'go') renderGo();
  else if (ui.mode === 'check') renderCheck();
  else renderBudget();
}

// ---- 체크리스트 ----
function ckFind(id: string) { return (S.checklist ?? []).find(c => c.id === id); }
function ckAdd(): void {
  const text = inp('#ckText').value.trim();
  if (!text) { inp('#ckText').focus(); return toast('추가할 항목 이름을 적어 주세요'); }
  snap();
  (S.checklist ??= []).push({ id: uid(), text: text.slice(0, 80), done: false });
  commit();
  inp('#ckText').focus(); // 연달아 여러 개 넣기 편하게
}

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
  const loc = parseInput(inp('#fLoc').value);
  if (!loc.ok) { inp('#fLoc').focus(); showLocMsg(loc); return toast(loc.reason === 'empty' ? '위치를 넣거나 지도에서 찍어주세요' : PARSE_MSG[loc.reason]); }
  snap();
  const cat = $<HTMLSelectElement>('#fCat').value as Category;
  const p: Place = { id: uid(), name: name.slice(0, 60), cat, lat: loc.lat, lng: loc.lng, dur: 60, memo: '' };
  if (loc.url) p.url = loc.url; // 붙여넣은 구글맵 링크 원본 → "구글맵에서 보기"에 먼저 쓴다
  S.places.push(p);
  if (inp('#fToDay').checked) S.days[ui.day].push({ k: uid(), p: p.id });
  inp('#fName').value = '';
  inp('#fLoc').value = '';
  nameAuto = false;
  showLocMsg(null);
  ui.pending = null;
  ui.pick = false;
  updPick();
  commit();
  toast(`‘${p.name}’ 저장했어요`, true);
}

// ---- 위치 붙여넣기 (PRD 5장, F5·F6) ----
let nameAuto = false; // 이름 칸을 링크에서 자동으로 채웠는지 (직접 쓴 이름은 덮어쓰지 않는다)

/** 위치 칸 아래 안내: 읽었으면 초록 ✓, 못 읽었으면 이유 */
function showLocMsg(r: Parsed | null, note = ''): void {
  const m = $('#fLocMsg');
  if (!r || (!r.ok && r.reason === 'empty')) { m.textContent = ''; m.className = 'locmsg'; return; }
  if (r.ok) { m.textContent = `✓ 위치를 읽었어요 (${r.lat.toFixed(5)}, ${r.lng.toFixed(5)})${note}`; m.className = 'locmsg ok'; }
  else { m.textContent = PARSE_MSG[r.reason]; m.className = 'locmsg err'; }
}

/** 위치 칸 내용이 바뀌면: 바로 해석해서 지도에 노란 점을 찍고, 링크에 장소 이름이 있으면 이름 칸도 채운다 */
function onLocChange(): void {
  const r = parseInput(inp('#fLoc').value);
  let note = '';
  if (r.ok) {
    ui.pending = { lat: r.lat, lng: r.lng };
    const nm = inp('#fName');
    if (r.name && (!nm.value.trim() || nameAuto)) { nm.value = r.name; nameAuto = true; note = ' · 이름도 채웠어요'; }
  } else ui.pending = null;
  showLocMsg(r, note);
  drawMap();
}

async function pasteLoc(): Promise<void> {
  try {
    const text = await navigator.clipboard.readText();
    if (!text) return;
    inp('#fLoc').value = text.trim();
    onLocChange();
  } catch {
    // 클립보드 권한이 없으면 조용히 넘어간다 (PRD). 대신 칸에 커서를 둬서 Ctrl+V로 붙여넣을 수 있게
    inp('#fLoc').focus();
  }
}

function updPick(): void {
  $('#pickbar').hidden = !ui.pick;
  $('#fig').classList.toggle('picking', ui.pick);
  $('#pickB').textContent = ui.pick ? '찍는 중…' : '지도에서 찍기';
}
/** 백업 창 열기. 보고 있는 여행이 없으면(시작 화면에서 열 때) 글상자를 비워 둔다 */
function openBk(): void { $<HTMLTextAreaElement>('#bk').value = hasOpen ? backupOne() : ''; $('#ov').hidden = false; $('#bk').focus(); }
function closeBk(): void { $('#ov').hidden = true; }

/** 백업 글상자의 내용을 클립보드에 복사 */
async function copyBackup(): Promise<void> {
  const ta = $<HTMLTextAreaElement>('#bk');
  try { await navigator.clipboard.writeText(ta.value); toast('복사했어요. 메모장 등에 붙여넣어 두세요'); }
  catch { ta.select(); toast('내용을 선택해 뒀어요. 직접 복사해 주세요'); }
}

/** 붙여넣은 백업 불러오기: 여행 하나(예전 형식) 또는 { trips: [...] }(모든 여행). 지금 여행을 덮어쓰지 않고 새로 추가한다 */
function loadBackup(): void {
  let raw: unknown = null;
  try { raw = JSON.parse($<HTMLTextAreaElement>('#bk').value); } catch { /* 아래에서 안내 */ }
  const arr = raw && typeof raw === 'object' && Array.isArray((raw as { trips?: unknown }).trips) ? (raw as { trips: unknown[] }).trips : [raw];
  const list = arr.map(norm).filter((t): t is Trip => !!t);
  if (!list.length) return toast('불러올 수 없는 내용이에요. 백업한 내용 전체를 붙여넣어 주세요');
  if (tripCount() >= MAX_TRIPS) return toast(`여행은 ${MAX_TRIPS}개까지 저장할 수 있어요. 지난 여행을 지워 주세요`);
  const ids = importTrips(list);
  if (!ids.length) return toast('저장 공간이 부족해요. 지난 여행을 지우거나 백업해 주세요');
  closeBk();
  const skipped = list.length - ids.length;
  if (ids.length === 1) { goTrip(ids[0]); toast(`‘${S.title}’을(를) 내 여행에 추가했어요`); }
  else { openStart(hasOpen); toast(`여행 ${ids.length}개를 내 여행에 추가했어요${skipped ? ` (${skipped}개는 개수 제한으로 빠졌어요)` : ''}`); }
}

// ---- 시작 화면과 내 여행 목록 ----
let hasOpen = !firstRun; // 보고 있는 여행이 있는지 (시작 화면의 "닫기"를 보여줄지)
function resetUi(): void {
  ui.day = 0; ui.open = null; ui.all = false; ui.pick = false; ui.pending = null; ui.q = '';
  openTripView();
  $('#allB').setAttribute('aria-pressed', 'false');
  inp('#q').value = '';
  resetBudgetUi();
  updPick();
}
/** 새 여행 시작 (시작 화면에서 만들기, 또는 예시 구경) */
function startTrip(t: Trip, keepSample: boolean, msg: string): void {
  if (!t.isSample && tripCount() >= MAX_TRIPS) return toast(`여행은 ${MAX_TRIPS}개까지 저장할 수 있어요. 지난 여행을 지워 주세요`);
  newTrip(t);
  hasOpen = true;
  resetUi();
  closeStart();
  commit(keepSample); // 예시가 아니면 여기서 목록에 저장된다
  toast(msg);
}
/** 목록의 여행 열기 */
function goTrip(id: string): void {
  if (!openTrip(id)) return;
  hasOpen = true;
  resetUi();
  closeStart();
  render();
}
/** 목록에서 여행 지우기 (확인 → 지우기 → 알림의 되돌리기로 살리기) */
function removeTrip(id: string): void {
  const title = document.querySelector(`[data-open="${CSS.escape(id)}"] b`)?.textContent ?? '이 여행';
  if (!confirm(`‘${title}’을(를) 지울까요?\n장소와 메모도 모두 지워져요.`)) return;
  endEdit();
  const wasOpen = id === curTripId();
  const t = deleteTrip(id);
  if (!t) return;
  if (wasOpen) { hasOpen = false; openStart(false); } else renderTrips();
  toast(`‘${title}’을(를) 지웠어요`, () => {
    restoreTrip(t);
    if (wasOpen) goTrip(t.id); else renderTrips();
    toast(`‘${title}’을(를) 살렸어요`);
  });
}
/**
 * '내 여행' 목록에서 여행지·날짜·이름 수정 (PRD "여행 기간 규칙")
 * 날이 줄어 일정이 빠지면 확인을 받고, 빠진 장소는 지우지 않고 '일정에 아직 없는 장소'로 돌아간다
 */
function applyEdit(id: string, info: TripInfo): void {
  const t = getTrip(id);
  if (!t) return;
  const lost = t.days.slice(info.days).reduce((c, d) => c + d.length, 0);
  if (lost && !confirm(`${info.days + 1}일차부터 일정 ${lost}곳이 빠져요.\n장소는 지우지 않고 '일정에 아직 없는 장소'로 돌려놓을게요. 계속할까요?`)) return;
  const before = editTrip(id, x => {
    x.dest = info.dest;
    x.start = info.start;
    resizeDays(x, info.days);
    x.autoTitle = info.autoTitle;
    if (!info.autoTitle) x.title = info.title;
  });
  if (!before) return;
  endEdit();
  renderTrips();
  if (id === curTripId()) { // 보고 있는 여행이면 뒤의 일정 화면도 맞춘다 (날짜가 바뀌어 여행 기간이 됐을 수도)
    if (ui.mode === 'plan' || ui.mode === 'go') openTripView();
    render();
  }
  const title = getTrip(id)?.title ?? '';
  toast(lost ? `‘${title}’ 수정했어요. 빠진 장소는 그 여행의 아래 목록에 있어요` : `‘${title}’ 수정했어요`, () => {
    restoreTrip(before);
    renderTrips();
    if (id === curTripId()) render();
    toast('수정 전으로 되돌렸어요');
  });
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

// ---- 오프라인 (PRD F11): 지도 자리에 안내. 지도 타일은 저장하지 않으므로 오프라인이면 지도가 비어 있다 ----
function updOnline(): void {
  const off = !navigator.onLine;
  $('#offmsg').hidden = !off;
  $('#fig').classList.toggle('offline', off);
}
window.addEventListener('online', updOnline);
window.addEventListener('offline', updOnline);
updOnline();

// ---- 시작 준비 ----
onRender(render);
initToast();
setDefaultUndo(undo);
onSaveFail(() => toast('저장 공간이 부족해요. 지난 여행을 지우거나 백업해 주세요'));
initStart({
  onCreate: t => startTrip(t, false, `‘${t.title}’ 여행을 시작했어요`),
  onSample: () => startTrip(norm(SAMPLE())!, true, '예시 일정이에요. 손을 대면 내 여행에 저장돼요'),
  onCancel: closeStart,
  onOpen: goTrip,
  onDelete: removeTrip,
  onImport: openBk,
  onEdit: applyEdit,
});
$('#fCat').innerHTML = Object.entries(CATS).map(([k, c]) => `<option value="${k}"${k === 'sight' ? ' selected' : ''}>${c.n}</option>`).join('');

initMap(
  (lat, lng) => {
    ui.pending = { lat, lng };
    inp('#fLoc').value = lat.toFixed(5) + ', ' + lng.toFixed(5);
    showLocMsg({ ok: true, lat, lng }, ' · 지도에서 찍은 곳');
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
  const a = b.dataset.a ?? '', k = b.dataset.k ?? '', pid = b.dataset.p ?? '';
  if (a.startsWith('b') && budgetClick(a, b)) return; // 가계부 버튼 (views/budget.ts)
  if (a === 'day') { ui.day = +(b.dataset.i ?? 0); ui.open = null; render(); }
  else if (a === 'mode') {
    const m = isMode(b.dataset.m) ? b.dataset.m : 'plan';
    if (m === 'plan' || m === 'go') openTripView(); else ui.mode = m;
    ui.open = null; ui.pick = false; updPick(); render();
  }
  else if (a === 'cktog') { const c = ckFind(b.dataset.c ?? ''); if (!c) return; c.done = !c.done; commit(); }
  else if (a === 'ckdel') {
    const c = ckFind(b.dataset.c ?? ''); if (!c) return;
    snap(); S.checklist = (S.checklist ?? []).filter(x => x !== c); commit(); toast(`‘${c.text}’을(를) 지웠어요`, true);
  }
  else if (a === 'ckadd') ckAdd();
  else if (a === 'ckreset') { snap(); (S.checklist ?? []).forEach(c => { c.done = false; }); commit(); toast('체크를 모두 해제했어요', true); }
  else if (a === 'ckdefault') { snap(); S.checklist = defaultChecklist(); commit(); toast('기본 항목 16개를 넣었어요', true); }
  else if (a === 'open') { ui.open = ui.open === k ? null : k; renderList(); }
  else if (a === 'up' || a === 'down') swap(k, a === 'up' ? -1 : 1);
  else if (a === 'rm') { const L = locate(k); if (!L) return; snap(); const nm = place(S.days[L.di][L.i].p).name; S.days[L.di].splice(L.i, 1); ui.open = null; commit(); toast(`‘${nm}’을(를) 일정에서 제외했어요`, true); }
  else if (a === 'addto') { snap(); S.days[ui.day].push({ k: uid(), p: pid }); commit(); toast(`${ui.day + 1}일차에 추가했어요`, true); }
  else if (a === 'delp') { snap(); S.places = S.places.filter(p => p.id !== pid); S.days = S.days.map(d => d.filter(e => e.p !== pid)); commit(); toast('장소를 삭제했어요', true); }
  else if (a === 'opt') optimize();
  else if (a === 'all') { ui.all = !ui.all; b.setAttribute('aria-pressed', String(ui.all)); drawMap(); }
  else if (a === 'pick') { ui.pick = !ui.pick; if (!ui.pick) ui.pending = null; updPick(); drawMap(); if (ui.pick) $('#fig').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  else if (a === 'addp') addPlace();
  else if (a === 'paste') pasteLoc();
  else if (a === 'done' || a === 'tog') { const L = locate(k); if (!L) return; const e = S.days[L.di][L.i]; e.done = a === 'done' ? true : !e.done; commit(true); }
  else if (a === 'reset') { snap(); S.days[ui.day].forEach(e => { e.done = false; }); commit(true); toast('방문 기록을 지웠어요', true); }
  else if (a === 'undo') undo();
  else if (a === 'backup') openBk();
  else if (a === 'close') closeBk();
  else if (a === 'copy') { if (!hasOpen) return toast('보고 있는 여행이 없어요. ‘모든 여행 복사’를 써 주세요'); $<HTMLTextAreaElement>('#bk').value = backupOne(); copyBackup(); }
  else if (a === 'copyall') { $<HTMLTextAreaElement>('#bk').value = backupAll(); copyBackup(); }
  else if (a === 'trips') { ui.pick = false; updPick(); openStart(hasOpen); }
  else if (a === 'load') loadBackup();
});

// ---- 값 바꾸기 (선택 상자, 날짜, 시간 등) ----
document.addEventListener('change', ev => {
  const t = ev.target as HTMLInputElement, f = t.dataset.f;
  if (ui.mode === 'budget' && budgetChange(t)) return;
  if (!f) return;
  if (f === 'at') { // 장소 시간: 고르면 저장, '선택 없음'이면 비움
    const L = locate(t.dataset.k ?? '');
    if (!L) return;
    const e = S.days[L.di][L.i], v = /^\d\d:\d\d$/.test(t.value) ? t.value : '';
    if (v === (e.at ?? '')) return;
    snap();
    if (v) e.at = v; else delete e.at;
    commit();
  }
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
  else if (f === 'copy') {
    // 같은 장소를 다른 날에도 넣기 (장소 정보는 하나라 이름·메모를 고치면 모든 날에 같이 바뀜, 시간은 날마다 따로)
    const L = locate(t.dataset.k ?? ''), to = +t.value;
    if (!L || t.value === '' || !S.days[to]) return;
    snap();
    S.days[to].push({ k: uid(), p: S.days[L.di][L.i].p });
    commit();
    toast(`${to + 1}일차 마지막에 복사했어요`, true);
  }
});

// ---- 글자 입력 (메모, 검색, 제목) ----
document.addEventListener('input', ev => {
  const t = ev.target as HTMLInputElement;
  if (t.dataset.f === 'memo') { const p = place(t.dataset.p ?? ''); if (p) { p.memo = t.value.slice(0, 500); S.isSample = false; save(); } }
  else if (t.id === 'q') { ui.q = t.value; renderSaved(); }
  else if (t.id === 'title') { fitTitle(); S.title = t.value.slice(0, 30); S.isSample = false; S.autoTitle = false; save(); } // 직접 고친 이름은 자동으로 바꾸지 않는다
  else if (t.id === 'fLoc') onLocChange();
  else if (t.id === 'fName') nameAuto = false; // 직접 쓴 이름은 이후 붙여넣기로 덮어쓰지 않는다
});

document.addEventListener('keydown', ev => {
  // 체크리스트 추가 칸에서 Enter = 추가 (한글 입력 중 조합 Enter는 무시)
  if (ev.key === 'Enter' && (ev.target as Element).id === 'ckText' && !ev.isComposing) { ev.preventDefault(); ckAdd(); return; }
  if (ui.mode === 'budget' && budgetKey(ev)) return;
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

openTripView(); // 앱을 열 때도: 여행 기간이면 여행 중 화면부터
render();
if (firstRun) openStart(false);
