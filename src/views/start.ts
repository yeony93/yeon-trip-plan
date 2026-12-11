// 시작 화면: 여행지 → 출발일·도착일 → 여행 이름 → "다음" → 항공편·숙소(건너뛰기 가능) → "여행 시작하기"

import { CITIES } from '../cities.ts';
import { MAX_DAYS, daysBetween, nightsTxt, tripTitle, addDays, listTrips, curTripId, getTrip, defaultChecklist } from '../state.ts';
import type { Trip } from '../state.ts';
import { $, esc } from '../util.ts';
import { KR_AIRPORTS, CITY_AIRPORTS } from '../airports.ts';
import type { Airport } from '../airports.ts';
import { applySetup } from '../setup.ts';
import type { Flight, Spot, Stay } from '../setup.ts';
import { parseInput, PARSE_MSG } from '../links.ts';

/** YEON 글자 로고 (로고 최종안: 글자 위 비행 궤적, O는 위치 핀, 아래는 일정 타임라인). 색은 CSS(.logo)에서 다크 모드에 맞춘다 */
const LOGO = `<svg class="logo" viewBox="0 0 420 230" role="img" aria-label="YEON">
  <path d="M20 62 Q200 -18 372 28" class="lg-ink" stroke-width="5" stroke-linecap="round" stroke-dasharray="0.1 11" fill="none"/>
  <g transform="translate(388 32) rotate(105) scale(1.35) translate(-12 -12)"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" class="lg-acc"/></g>
  <g class="lg-ink" stroke-width="22" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="M31 80 L66 123 L101 80 M66 123 L66 178"/><path d="M186 80 L128 80 L128 178 L186 178 M128 129 L176 129"/><path d="M322 178 L322 80 L377 178 L377 80"/>
  </g>
  <path d="M247 77C227.7 77 212 92.7 212 112c0 30 35 69 35 69s35-39 35-69C282 92.7 266.3 77 247 77z" class="lg-acc"/>
  <circle cx="247" cy="112" r="13" class="lg-bg"/>
  <path d="M66 212 L349.5 212" class="lg-line" stroke-width="5" stroke-linecap="round"/>
  <g class="lg-dot"><circle cx="66" cy="212" r="8"/><circle cx="157" cy="212" r="8"/><circle cx="247" cy="212" r="8"/></g>
  <circle cx="349.5" cy="212" r="10" class="lg-acc lg-end" stroke-width="4"/>
</svg>`;

/** "12/18 ~ 12/21". 올해가 아니면 연도도 붙인다 */
function fmtRange(start: string, days: number): string {
  const [sy, sm, sd] = start.split('-').map(Number), [ey, em, ed] = addDays(start, days - 1).split('-').map(Number);
  const yNow = new Date().getFullYear();
  return `${sy !== yNow ? `${sy}/` : ''}${sm}/${sd} ~ ${ey !== sy ? `${ey}/` : ''}${em}/${ed}`;
}

/** 시작 화면 맨 위 "내 여행" 목록을 그린다 (지운 뒤 다시 그릴 때도 쓴다) */
export function renderTrips(): void {
  const box = document.querySelector<HTMLElement>('#sTrips');
  if (!box) return;
  const L = listTrips(), cur = curTripId();
  box.hidden = !L.length;
  box.innerHTML = `<h3>내 여행 <small>${L.length}개</small></h3><ul class="tlist">${L.map(t => `<li class="tcard ${t.status.kind}${t.id === cur ? ' cur' : ''}">
    <button class="tmain" data-open="${esc(t.id)}"><span class="tbadge ${t.status.kind}">${esc(t.status.label)}</span><b>${esc(t.title)}</b>
    <small><span class="nw">${fmtRange(t.start, t.days)}</span> · <span class="nw">${nightsTxt(t.days)}</span> · <span class="nw">장소 ${t.places}곳</span>${t.check.total ? ` · <span class="nw${t.check.done === t.check.total ? ' ckall' : ''}">준비물 ${t.check.done}/${t.check.total}</span>` : ''}${t.id === cur ? ' · <span class="nw">보고 있는 여행</span>' : ''}</small></button>
    <div class="tact"><button class="tedit" data-edit="${esc(t.id)}" aria-label="${esc(t.title)} 수정">수정</button>
    <button class="ic" data-del="${esc(t.id)}" aria-label="${esc(t.title)} 지우기">×</button></div></li>`).join('')}</ul>`;
}

const CUSTOM = '__custom';

interface Form { city: string | null; custom: boolean; customName: string; start: string; end: string; title: string; titleEdited: boolean; editId: string | null }
let f: Form;

/** 수정할 때 넘겨주는 값 */
export interface TripInfo { title: string; start: string; days: number; dest: NonNullable<Trip['dest']>; autoTitle: boolean }

interface Callbacks {
  onCreate: (t: Trip) => void; onSample: () => void; onCancel: () => void;
  onOpen: (id: string) => void; onDelete: (id: string) => void; onImport: () => void;
  onEdit: (id: string, info: TripInfo) => void;
}
let cb: Callbacks;

const el = () => $('#startScr');
const inp = (id: string) => $<HTMLInputElement>('#' + id);
const destName = () => (f.custom ? f.customName : f.city ?? '').trim();
const dayCount = () => f.start && f.end ? daysBetween(f.start, f.end) + 1 : null;

/** 시작 화면 열기. canClose면 오른쪽 위에 "닫기"를 보여준다 (보던 여행이 있을 때) */
export function openStart(canClose: boolean): void {
  f = { city: null, custom: false, customName: '', start: '', end: '', title: '', titleEdited: false, editId: null };
  document.body.classList.add('starting');
  const s = el();
  s.hidden = false;
  const fold = listTrips().length >= 3; // 여행이 많으면 목록을 먼저 보이게 새 여행 칸은 접어 둔다
  s.innerHTML = `<div class="wrap"><div class="startcard">
    <div class="sthead"><div>${LOGO}<h1>The Travel Edit</h1><p>여행지와 날짜만 고르면 바로 시작해요</p></div>
      ${canClose ? `<button class="btn ghost" data-s="cancel">닫기</button>` : ''}</div>
    <section class="stsec" id="sTrips" hidden></section>
    ${fold ? `<button class="btn ghost" data-s="expand" id="sExpand">+ 새 여행 만들기</button>` : ''}
    <div class="stnew" id="sNew"${fold ? ' hidden' : ''}>
    <h2 class="stnewh" id="sNewH">새 여행 만들기</h2>
    <div id="sStep1">
    <section class="stsec"><h3>① 어디로 가요?</h3>
      <div class="cities" role="group" aria-label="여행지">${CITIES.map(c => `<button class="chip" data-city="${esc(c.name)}" aria-pressed="false">${esc(c.name)}</button>`).join('')}
        <button class="chip" data-city="${CUSTOM}" aria-pressed="false">+ 직접 입력</button></div>
      <label id="sCustomWrap" class="stfield" hidden>여행지 이름<input id="sCustom" maxlength="20" placeholder="예: 타이난"></label>
      <p class="hint" id="sCustomHint" hidden>목록에 없는 곳은 지도가 세계 지도에서 시작해요. 첫 장소를 저장하면 그쪽으로 옮겨가요.</p>
    </section>
    <section class="stsec"><h3>② 언제 가요?</h3>
      <div class="row"><label class="stfield">출발일<input type="date" id="sStart"></label><label class="stfield">도착일<input type="date" id="sEnd"></label></div>
      <p class="nights mute" id="sNights" aria-live="polite"></p>
    </section>
    <section class="stsec"><h3>③ 여행 이름</h3>
      <input id="sTitle" maxlength="30" placeholder="여행지와 날짜를 고르면 자동으로 채워져요" aria-label="여행 이름">
    </section>
    <div class="row"><button class="btn big" data-s="go" id="sGo" disabled>다음</button>
    <button class="btn big ghost" data-s="editcancel" id="sEditCancel" hidden>수정 취소</button></div>
    </div>
    <div id="sStep2" hidden></div>
    </div>
    <div class="stlinks"><button class="linkbtn" data-s="sample">예시 일정 구경하기 (타이베이 3박 4일) ›</button>
    <button class="linkbtn" data-s="import">백업에서 불러오기 ›</button></div>
  </div></div>`;
  renderTrips();
  update();
  window.scrollTo(0, 0);
}

export function closeStart(): void {
  document.body.classList.remove('starting');
  const s = el();
  s.hidden = true;
  s.innerHTML = '';
}

/** 입력이 바뀔 때마다 화면 일부만 고친다 (입력 중인 칸의 커서가 튀지 않게) */
function update(): void {
  el().querySelectorAll<HTMLButtonElement>('[data-city]').forEach(b => {
    const on = b.dataset.city === CUSTOM ? f.custom : !f.custom && b.dataset.city === f.city;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $('#sCustomWrap').hidden = !f.custom;
  $('#sCustomHint').hidden = !f.custom;
  inp('sEnd').min = f.start;

  const n = dayCount(), msg = $('#sNights');
  let ok = false;
  if (n === null) { msg.textContent = '출발일과 도착일을 골라주세요'; msg.className = 'nights mute'; }
  else if (n < 1) { msg.textContent = '도착일은 출발일보다 빠를 수 없어요'; msg.className = 'nights err'; }
  else if (n > MAX_DAYS) { msg.textContent = `최대 ${MAX_DAYS}일까지 만들 수 있어요`; msg.className = 'nights err'; }
  else { msg.textContent = nightsTxt(n); msg.className = 'nights'; ok = true; }

  // 이름을 직접 고치기 전까지는 "여행지 N박 N일"로 자동으로 채운다
  if (!f.titleEdited) {
    f.title = ok ? tripTitle(destName(), n!) : destName();
    inp('sTitle').value = f.title;
  }
  $<HTMLButtonElement>('#sGo').disabled = !(ok && destName() && f.title.trim());
}

/** 목록의 "수정"을 누르면: 아래 칸에 그 여행의 여행지·날짜·이름을 채우고 수정 모드로 바꾼다 */
function startEdit(id: string): void {
  const t = getTrip(id);
  if (!t) return;
  const name = t.dest?.name ?? '';
  const c = CITIES.find(x => x.name === name);
  f = {
    city: c ? c.name : null, custom: !c, customName: c ? '' : name,
    start: t.start, end: addDays(t.start, t.days.length - 1),
    title: t.title, titleEdited: !t.autoTitle, editId: id,
  };
  inp('sCustom').value = f.customName;
  inp('sStart').value = f.start;
  inp('sEnd').value = f.end;
  inp('sTitle').value = f.title;
  $('#sNewH').textContent = `‘${t.title}’ 수정`;
  $('#sGo').textContent = '수정 완료';
  $('#sEditCancel').hidden = false;
  $('#sNew').hidden = false;
  document.querySelector('#sExpand')?.remove();
  el().querySelectorAll('.tcard').forEach(x => x.classList.toggle('editing', !!x.querySelector(`[data-edit="${CSS.escape(id)}"]`)));
  update();
  $('#sNew').scrollIntoView({ block: 'start', behavior: 'smooth' });
}

/** 수정 모드를 끝내고 빈 "새 여행 만들기" 칸으로 되돌린다 */
export function endEdit(): void {
  if (!f?.editId) return;
  f = { city: null, custom: false, customName: '', start: '', end: '', title: '', titleEdited: false, editId: null };
  ['sCustom', 'sStart', 'sEnd', 'sTitle'].forEach(id => { inp(id).value = ''; });
  $('#sNewH').textContent = '새 여행 만들기';
  $('#sGo').textContent = '다음';
  $('#sEditCancel').hidden = true;
  el().querySelectorAll('.tcard.editing').forEach(x => x.classList.remove('editing'));
  update();
}

// ---- ④ 항공편 · ⑤ 숙소 ----
const md = (d: number) => { const [, m, dd] = addDays(f.start, d).split('-').map(Number); return `${m}/${dd}`; };
const dayOpts = (from: number, to: number, sel: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
  .map(d => `<option value="${d}"${d === sel ? ' selected' : ''}>${d + 1}일차 · ${md(d)}</option>`).join('');
const cityAps = (): Airport[] => (f.custom ? [] : CITY_AIRPORTS[f.city ?? '']) ?? [];
const apOpts = (L: Airport[]) => L.map((a, i) => `<option value="${i}">${esc(a.name)}</option>`).join('') + '<option value="c">직접 입력</option>';

function apField(key: 'from' | 'to', label: string, tlabel: string, L: Airport[]): string {
  return `<div class="row"><label class="stfield">${label}<select data-fx="${key}">${apOpts(L)}</select></label>
    <label class="stfield">${tlabel}<input type="time" data-fx="${key === 'from' ? 'dep' : 'arr'}"></label></div>
    <div class="row apc" data-c="${key}"${L.length ? ' hidden' : ''}><label class="stfield">공항 이름<input data-fx="${key}Name" maxlength="40" placeholder="예: 타이난공항"></label>
    <label class="stfield">공항 위치<input data-fx="${key}Loc" placeholder="구글맵 링크 또는 좌표"></label></div>`;
}
function flightBox(leg: 'out' | 'back', label: string, day: number, from: Airport[], to: Airport[]): string {
  return `<div class="flt" data-leg="${leg}"><label class="fchk"><input type="checkbox" data-fx="on" checked>${label} <small>${day + 1}일차 · ${md(day)}</small></label>
    <div class="fbody">${apField('from', '출발 공항', '출발 시간', from)}${apField('to', '도착 공항', '도착 시간 (현지)', to)}
    <label class="stfield">편명 (선택)<input data-fx="no" maxlength="12" placeholder="예: KE723"></label></div></div>`;
}
function stayBox(n: number, inD: number): string {
  return `<div class="staybox"><div class="row"><label class="stfield">숙소 이름<input data-sx="name" maxlength="60" placeholder="예: 난바 호텔"></label>
    <button class="ic" data-s="rmstay" aria-label="이 숙소 지우기">×</button></div>
    <label class="stfield">숙소 위치<input data-sx="loc" placeholder="구글맵 링크 또는 좌표 (예: 34.6687, 135.5013)"></label>
    <div class="row"><label class="stfield">체크인<select data-sx="in">${dayOpts(0, n - 2, inD)}</select></label>
    <label class="stfield">체크아웃<select data-sx="out">${dayOpts(1, n - 1, n - 1)}</select></label></div></div>`;
}

/** "다음": ①②③을 접고 항공편·숙소 칸을 보여 준다 */
function gotoStep2(): void {
  const n = dayCount()!, ca = cityAps();
  $('#sStep1').hidden = true;
  const box = $('#sStep2');
  box.hidden = false;
  box.innerHTML = `<p class="s2sum"><b>${esc(f.title.trim())}</b> · ${fmtRange(f.start, n)}</p>
    <section class="stsec"><h3>④ 항공편 <small>넣으면 일정에 자동으로 들어가요</small></h3>
      ${flightBox('out', '가는 편', 0, KR_AIRPORTS, ca)}${flightBox('back', '오는 편', n - 1, ca, KR_AIRPORTS)}
      <p class="hint">시간은 그 공항의 현지 시간으로 골라 주세요. 시차는 앱이 알아서 계산해요.</p></section>
    <section class="stsec"><h3>⑤ 숙소</h3>${n > 1 ? `<div id="sStays">${stayBox(n, 0)}</div>
      <button class="btn ghost" data-s="addstay">+ 숙소 추가</button>
      <p class="hint">체크인날은 일정 맨 끝, 중간 날은 맨 앞과 맨 끝, 체크아웃날은 맨 앞에 들어가요.</p>` : '<p class="hint">당일치기라 숙소는 넣지 않아요.</p>'}</section>
    <p class="nights err" id="s2Err" aria-live="polite" hidden></p>
    <div class="row"><button class="btn big" data-s="go2">여행 시작하기</button><button class="btn big ghost" data-s="skip">건너뛰기</button></div>
    <button class="linkbtn" data-s="back">‹ 이전으로</button>`;
  // 오는 편 출발 공항은 가는 편 도착 공항과 같게 시작
  box.scrollIntoView({ block: 'start' });
}

function backStep1(): void { $('#sStep2').hidden = true; $('#sStep2').innerHTML = ''; $('#sStep1').hidden = false; }

/** 숙소 칸 하나 더: 체크인은 바로 앞 숙소의 체크아웃 날 */
function addStay(): void {
  const n = dayCount()!, L = $('#sStays');
  const prev = L.querySelector<HTMLSelectElement>('.staybox:last-child [data-sx=out]');
  L.insertAdjacentHTML('beforeend', stayBox(n, Math.min(prev ? +prev.value : 0, n - 2)));
  L.querySelector<HTMLInputElement>('.staybox:last-child [data-sx=name]')?.focus();
}

type Err = { el: HTMLElement; msg: string };
/** 입력한 항공편·숙소를 읽는다. 잘못된 칸이 있으면 그 칸과 안내를 돌려준다 */
function readSetup(): { out: Flight | null; back: Flight | null; stays: Stay[] } | Err {
  const box = $('#sStep2'), ca = cityAps();
  const spot = (fs: HTMLElement, key: 'from' | 'to', L: Airport[]): Spot | Err => {
    const sel = fs.querySelector<HTMLSelectElement>(`[data-fx=${key}]`)!;
    if (sel.value !== 'c') return { ...L[+sel.value] };
    const nm = fs.querySelector<HTMLInputElement>(`[data-fx=${key}Name]`)!, lc = fs.querySelector<HTMLInputElement>(`[data-fx=${key}Loc]`)!;
    const r = parseInput(lc.value);
    if (!r.ok) return { el: lc, msg: '공항 위치: ' + PARSE_MSG[r.reason] };
    const name = nm.value.trim() || r.name || '공항';
    return { name, lat: r.lat, lng: r.lng, ...(r.url ? { url: r.url } : {}) };
  };
  const flight = (leg: 'out' | 'back'): Flight | null | Err => {
    const fs = box.querySelector<HTMLElement>(`[data-leg=${leg}]`)!;
    if (!fs.querySelector<HTMLInputElement>('[data-fx=on]')!.checked) return null;
    const [fl, tl] = leg === 'out' ? [KR_AIRPORTS, ca] : [ca, KR_AIRPORTS];
    const from = spot(fs, 'from', fl); if ('el' in from) return from;
    const to = spot(fs, 'to', tl); if ('el' in to) return to;
    const v = (k: string) => fs.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-fx=${k}]`)!.value.trim();
    const hm = (k: string) => (/^\d\d:\d\d/.exec(v(k)) ?? [''])[0]; // 직접 입력한 시간 HH:MM (비우면 시간 없음)
    return { from, to, ...(hm('dep') ? { dep: hm('dep') } : {}), ...(hm('arr') ? { arr: hm('arr') } : {}), ...(v('no') ? { no: v('no').slice(0, 12) } : {}) };
  };
  const out = flight('out'); if (out && 'el' in out) return out;
  const back = flight('back'); if (back && 'el' in back) return back;
  const stays: Stay[] = [];
  for (const b of box.querySelectorAll<HTMLElement>('.staybox')) {
    const nm = b.querySelector<HTMLInputElement>('[data-sx=name]')!, lc = b.querySelector<HTMLInputElement>('[data-sx=loc]')!;
    if (!nm.value.trim() && !lc.value.trim()) continue; // 빈 칸은 넘어간다
    const r = parseInput(lc.value);
    if (!r.ok) return { el: lc, msg: '숙소 위치: ' + PARSE_MSG[r.reason] };
    const inD = +b.querySelector<HTMLSelectElement>('[data-sx=in]')!.value, outD = +b.querySelector<HTMLSelectElement>('[data-sx=out]')!.value;
    if (outD <= inD) return { el: b.querySelector<HTMLSelectElement>('[data-sx=out]')!, msg: '체크아웃은 체크인보다 뒤 날짜로 골라 주세요' };
    stays.push({ spot: { name: nm.value.trim() || r.name || '숙소', lat: r.lat, lng: r.lng, ...(r.url ? { url: r.url } : {}) }, inD, outD });
  }
  return { out: out as Flight | null, back: back as Flight | null, stays };
}

function startWithSetup(): void {
  const r = readSetup(), err = $('#s2Err');
  if ('el' in r) { err.textContent = r.msg; err.hidden = false; r.el.focus(); return; }
  create(r);
}

function create(setup?: { out: Flight | null; back: Flight | null; stays: Stay[] }): void {
  const n = dayCount();
  if (!n || n < 1 || n > MAX_DAYS || !destName()) return;
  const c = f.custom ? null : CITIES.find(x => x.name === f.city);
  if (f.editId) {
    cb.onEdit(f.editId, {
      title: f.title.trim().slice(0, 30), start: f.start, days: n,
      dest: c ? { name: c.name, lat: c.lat, lng: c.lng } : { name: destName().slice(0, 30) },
      autoTitle: !f.titleEdited,
    });
    return;
  }
  const t: Trip = {
    title: f.title.trim().slice(0, 30),
    start: f.start,
    places: [],
    days: Array.from({ length: n }, () => []),
    st: Array.from({ length: n }, () => '09:00'),
    dest: c ? { name: c.name, lat: c.lat, lng: c.lng } : { name: destName().slice(0, 30) },
    autoTitle: !f.titleEdited,
    checklist: defaultChecklist(), // 새 여행에는 기본 준비물·할 일을 넣어 준다
  };
  if (setup) applySetup(t, setup.out, setup.back, setup.stays);
  cb.onCreate(t);
}

/** 이벤트는 처음에 한 번만 연결한다 */
export function initStart(callbacks: Callbacks): void {
  cb = callbacks;
  const s = el();
  s.addEventListener('click', ev => {
    const t = ev.target as Element;
    const city = t.closest<HTMLElement>('[data-city]');
    if (city) {
      if (city.dataset.city === CUSTOM) { f.custom = true; update(); inp('sCustom').focus(); }
      else { f.custom = false; f.city = city.dataset.city ?? null; update(); }
      return;
    }
    const open = t.closest<HTMLElement>('[data-open]');
    if (open) { cb.onOpen(open.dataset.open ?? ''); return; }
    const del = t.closest<HTMLElement>('[data-del]');
    if (del) { cb.onDelete(del.dataset.del ?? ''); return; }
    const edit = t.closest<HTMLElement>('[data-edit]');
    if (edit) { startEdit(edit.dataset.edit ?? ''); return; }
    const b = t.closest<HTMLButtonElement>('[data-s]');
    if (!b || b.disabled) return;
    if (b.dataset.s === 'go') { if (f.editId) create(); else gotoStep2(); }
    else if (b.dataset.s === 'go2') startWithSetup();
    else if (b.dataset.s === 'skip') create();
    else if (b.dataset.s === 'back') backStep1();
    else if (b.dataset.s === 'addstay') addStay();
    else if (b.dataset.s === 'rmstay') b.closest('.staybox')?.remove();
    else if (b.dataset.s === 'sample') cb.onSample();
    else if (b.dataset.s === 'cancel') cb.onCancel();
    else if (b.dataset.s === 'expand') { $('#sNew').hidden = false; b.remove(); }
    else if (b.dataset.s === 'import') cb.onImport();
    else if (b.dataset.s === 'editcancel') endEdit();
  });
  s.addEventListener('input', ev => {
    const t = ev.target as HTMLInputElement;
    if (t.id === 'sCustom') f.customName = t.value;
    else if (t.id === 'sStart') {
      const prev = f.start;
      f.start = t.value;
      if (f.editId && prev && f.end && f.start) {
        // 수정 중에는 출발일을 옮기면 여행 길이는 그대로 두고 도착일도 같이 옮긴다
        f.end = addDays(f.end, daysBetween(prev, f.start)); inp('sEnd').value = f.end;
      } else if (f.start && (!f.end || f.end < f.start)) {
        // 도착일이 비어 있거나 출발일보다 앞이면 출발일과 같게 맞춰 준다 (달력을 다시 넘기지 않게)
        f.end = f.start; inp('sEnd').value = f.end;
      }
    }
    else if (t.id === 'sEnd') f.end = t.value;
    else if (t.id === 'sTitle') { f.title = t.value; f.titleEdited = t.value.trim() !== ''; }
    else return;
    update();
  });
  s.addEventListener('change', ev => {
    const t = ev.target as HTMLInputElement | HTMLSelectElement;
    const fs = t.closest<HTMLElement>('.flt');
    if (!fs) return;
    if (t.dataset.fx === 'on') fs.querySelector<HTMLElement>('.fbody')!.hidden = !(t as HTMLInputElement).checked;
    else if (t.dataset.fx === 'from' || t.dataset.fx === 'to') {
      fs.querySelector<HTMLElement>(`[data-c=${t.dataset.fx}]`)!.hidden = t.value !== 'c';
      // 가는 편 도착 공항을 바꾸면 오는 편 출발 공항도 같이 맞춘다
      if (fs.dataset.leg === 'out' && t.dataset.fx === 'to') { const b = $<HTMLSelectElement>('[data-leg=back] [data-fx=from]'); b.value = t.value; b.dispatchEvent(new Event('change', { bubbles: true })); }
    }
  });
  s.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter' || (ev.target as Element).tagName !== 'INPUT') return;
    if (!$('#sStep2').hidden) { ev.preventDefault(); return; } // ④⑤에서는 Enter로 바로 만들지 않는다
    if (!$<HTMLButtonElement>('#sGo').disabled) { if (f.editId) create(); else gotoStep2(); }
  });
}
