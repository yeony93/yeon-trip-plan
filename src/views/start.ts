// 시작 화면: 여행지 → 출발일·도착일 → 여행 이름 → "여행 시작하기"

import { CITIES } from '../cities.ts';
import { MAX_DAYS, daysBetween, nightsTxt, tripTitle } from '../state.ts';
import type { Trip } from '../state.ts';
import { $, esc } from '../util.ts';

const CUSTOM = '__custom';

interface Form { city: string | null; custom: boolean; customName: string; start: string; end: string; title: string; titleEdited: boolean }
let f: Form;

interface Callbacks { onCreate: (t: Trip) => void; onSample: () => void; onCancel: () => void }
let cb: Callbacks;

const el = () => $('#startScr');
const inp = (id: string) => $<HTMLInputElement>('#' + id);
const destName = () => (f.custom ? f.customName : f.city ?? '').trim();
const dayCount = () => f.start && f.end ? daysBetween(f.start, f.end) + 1 : null;

/** 시작 화면 열기. canCancel이면 오른쪽 위에 "취소"를 보여준다 (이미 일정이 있을 때) */
export function openStart(canCancel: boolean): void {
  f = { city: null, custom: false, customName: '', start: '', end: '', title: '', titleEdited: false };
  document.body.classList.add('starting');
  const s = el();
  s.hidden = false;
  s.innerHTML = `<div class="wrap"><div class="startcard">
    <div class="sthead"><div><h1>여행 일정 플래너</h1><p>여행지와 날짜만 고르면 바로 시작해요</p></div>
      ${canCancel ? `<button class="btn ghost" data-s="cancel">취소</button>` : ''}</div>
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
    <button class="btn big" data-s="go" id="sGo" disabled>여행 시작하기</button>
    <button class="linkbtn" data-s="sample">예시 일정 구경하기 (타이베이 3박 4일) ›</button>
  </div></div>`;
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

function create(): void {
  const n = dayCount();
  if (!n || n < 1 || n > MAX_DAYS || !destName()) return;
  const c = f.custom ? null : CITIES.find(x => x.name === f.city);
  cb.onCreate({
    title: f.title.trim().slice(0, 30),
    start: f.start,
    places: [],
    days: Array.from({ length: n }, () => []),
    st: Array.from({ length: n }, () => '09:00'),
    dest: c ? { name: c.name, lat: c.lat, lng: c.lng } : { name: destName().slice(0, 30) },
    autoTitle: !f.titleEdited,
  });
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
    const b = t.closest<HTMLButtonElement>('[data-s]');
    if (!b || b.disabled) return;
    if (b.dataset.s === 'go') create();
    else if (b.dataset.s === 'sample') cb.onSample();
    else if (b.dataset.s === 'cancel') cb.onCancel();
  });
  s.addEventListener('input', ev => {
    const t = ev.target as HTMLInputElement;
    if (t.id === 'sCustom') f.customName = t.value;
    else if (t.id === 'sStart') {
      f.start = t.value;
      // 도착일이 비어 있거나 출발일보다 앞이면 출발일과 같게 맞춰 준다 (달력을 다시 넘기지 않게)
      if (f.start && (!f.end || f.end < f.start)) { f.end = f.start; inp('sEnd').value = f.end; }
    }
    else if (t.id === 'sEnd') f.end = t.value;
    else if (t.id === 'sTitle') { f.title = t.value; f.titleEdited = t.value.trim() !== ''; }
    else return;
    update();
  });
  s.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' && (ev.target as Element).tagName === 'INPUT' && !$<HTMLButtonElement>('#sGo').disabled) create();
  });
}
