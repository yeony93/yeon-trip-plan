// 가계부 화면 (PRD F12, 6-4장): 합계 · 환전·환율 · 함께 가는 사람 · 지출 기록 · 날짜별 목록 · 정산

import { S, hist, snap, commit, budgetOf, dShort, uid, today, daysBetween } from '../state.ts';
import {
  EXP_CATS, isExpCat, summarize, settle, ratesOf, PAYS, toKrw, dayOf, removePerson, parseAmount, won, money, fmtRate, MAX_PEOPLE,
} from '../budget.ts';
import type { Expense, ExpCat, Pay, Wallet } from '../budget.ts';
import { CURRENCIES, fetchTodayRate } from '../currency.ts';
import type { TodayRate } from '../currency.ts';
import { $, esc, toast } from '../util.ts';

// ---- 화면에만 쓰는 상태 (저장하지 않음) ----
let formOpen = false; // 지출 입력 칸이 펼쳐져 있는지
let editId: string | null = null; // 고치는 중인 지출
let clearForm = false; // 다음 그리기 때 입력 칸을 비울지 (방금 추가했을 때)
let lastDay: number | null = null; // 마지막으로 고른 날짜 (연달아 적기 편하게)
let lastPayer = 0;
let ref: { st: 'idle' | 'loading' | 'err' } | { st: 'ok'; r: TodayRate } = { st: 'idle' };

/** 다른 여행을 열 때 입력 칸 상태를 비운다 */
export function resetBudgetUi(): void { formOpen = false; editId = null; shownFor = undefined; lastDay = null; lastPayer = 0; ref = { st: 'idle' }; }

const opt = (v: string | number, label: string, sel: boolean) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(label)}</option>`;
const dayLabel = (d: number) => d < 0 ? '출발 전' : `${d + 1}일차 ${dShort(d)}`;

/** 오늘이 여행 전이면 "출발 전", 여행 중이면 오늘, 지난 여행이면 1일차 */
function defaultDay(): number {
  const t = today();
  if (t < S.start) return -1;
  const i = daysBetween(S.start, t);
  return i < S.days.length ? i : 0;
}

interface Draft { day: string; title: string; amt: string; cur: string; pay: string; billed: string; cat: string; payer: string; split: string[] | null; place: string }
let shownFor: string | null | undefined; // 입력 칸을 마지막으로 그릴 때 고치던 지출 (다른 지출로 바뀌면 적던 내용을 버린다)
function readDraft(): Draft | null {
  if (!document.querySelector('#eDay')) return null;
  const v = (s: string) => (document.querySelector(s) as HTMLInputElement | null)?.value ?? '';
  return {
    day: v('#eDay'), title: v('#eTitle'), amt: v('#eAmt'), billed: v('#eBilled'), cat: v('#eCat'), payer: v('#ePayer'), place: v('#ePlace'),
    cur: v('input[name=eCur]:checked'), pay: v('input[name=ePay]:checked'),
    // 나눌 사람 칸이 없었으면(혼자) 기억하지 않는다 → 사람이 늘면 기본값(모두)
    split: document.querySelector('input[name=eSplit]') ? [...document.querySelectorAll<HTMLInputElement>('input[name=eSplit]:checked')].map(x => x.value) : null,
  };
}

export function renderBudget(): void {
  // 다른 곳을 고쳐서 화면을 다시 그려도, 적던 지출 내용은 그대로 둔다
  const keep = formOpen && !clearForm && shownFor === editId ? readDraft() : null;
  clearForm = false;
  const nPeopleBefore = document.querySelectorAll('input[name=eSplit]').length;

  const b = budgetOf(S), n = S.days.length, sm = summarize(b, n), cur = b.cur;
  const multi = b.people.length > 1;
  let h = `<div class="dayhead"><div><h2>가계부</h2><p>여행 총비용 ${won(sm.total)} · 지출 ${b.items.length}건</p></div></div><div class="bud">`;

  // ---- 왼쪽: 지출 기록 + 날짜별 목록 ----
  h += `<div class="bcol bl"><section class="bcard badd" id="bAdd">${formHtml()}</section><section class="blist">`;
  if (!b.items.length) h += `<div class="empty">아직 적은 지출이 없어요.<br>‘+ 지출 기록’으로 항공권·숙소부터 적어 보세요</div>`;
  for (let d = -1; d < n; d++) {
    const items = b.items.filter(e => dayOf(e, n) === d);
    if (!items.length) continue;
    h += `<div class="bday"><h3>${d < 0 ? '출발 전' : `${d + 1}일차 <small>${dShort(d)}</small>`}</h3><span>합계 ${won(sm.byDay[d + 1])}</span></div><ul class="bitems">`;
    h += items.map(e => {
      const c = EXP_CATS[e.cat], pl = e.placeId ? S.places.find(p => p.id === e.placeId) : undefined;
      const sub = [e.krw ? '' : PAYS[e.pay ?? 'cash'], multi ? `${b.people[e.payer]} 냄` : '', pl && pl.name !== e.title ? pl.name : ''].filter(Boolean);
      return `<li class="bit${editId === e.id ? ' editing' : ''}">
        <span class="bcat" style="--c:${c.c}">${c.n}</span>
        <div class="bmain"><b>${esc(e.title)}</b>${sub.length ? `<small>${esc(sub.join(' · '))}</small>` : ''}</div>
        <div class="bamt"><b>${e.krw ? won(e.amount) : esc(money(e.amount, cur))}</b>${e.krw ? '' : `<small>${krwSub(e, toKrw(e, sm.rates))}</small>`}</div>
        <div class="bact"><button class="tedit" data-a="bedit" data-x="${esc(e.id)}">수정</button><button class="ic" data-a="bdel" data-x="${esc(e.id)}" aria-label="${esc(e.title)} 지우기">×</button></div>
      </li>`;
    }).join('') + '</ul>';
  }
  h += `</section></div>`;

  // ---- 오른쪽: 합계 / 환전·환율·사람 / 정산 ----
  h += `<div class="bcol br"><section class="bcard bsum"><h3>합계</h3>
    <div class="btotal"><small>여행 총비용</small><b>${won(sm.total)}</b></div>
    <dl class="bkv">
      <div><dt>출발 전 경비</dt><dd>${won(sm.pre)}</dd></div>
      <div><dt>현지 지출</dt><dd>${won(sm.trip)}${sm.tripLocal ? ` <small>(${esc(money(sm.tripLocal, cur))})</small>` : ''}</dd></div>
      ${multi ? `<div><dt>1인당</dt><dd>${won(sm.perPerson)} <small>(${b.people.length}명)</small></dd></div>` : ''}
    </dl>`;
  const wal = (w: Wallet | null, p: Pay, verb: string, label: string) => {
    if (!w) return;
    const left = w.left, r = sm.rates[p];
    h += `<div class="bcash${left < 0 ? ' neg' : ''}"><small>${verb} ${esc(money(w.exchanged, cur))} − ${PAYS[p]}로 쓴 ${esc(money(w.spent, cur))}</small>
      <b>${label} ${esc(money(left, cur))}</b>${r > 0 ? ` <small>(≈ ${won(left * r)})</small>` : ''}
      ${left < 0 ? `<small>${verb}한 것보다 더 썼어요. ${verb} 기록을 확인해 주세요</small>` : ''}</div>`;
  };
  wal(sm.cash, 'cash', '환전', '남은 현금');
  wal(sm.travel, 'travel', '충전', '트래블카드 잔액');
  if (sm.noRate) h += `<p class="bwarn">환율을 넣으면 현지 화폐 지출도 원화로 계산돼요 (아래 ‘환전·환율’)</p>`;
  if (sm.byCat.length) {
    const max = sm.byCat[0].krw;
    h += `<ul class="bbars">${sm.byCat.map(x => `<li><span>${EXP_CATS[x.cat].n}</span><i><s style="width:${(x.krw / max * 100).toFixed(1)}%;background:${EXP_CATS[x.cat].c}"></s></i><span>${Math.round(x.krw).toLocaleString('ko-KR')}</span></li>`).join('')}</ul>`;
  }
  h += `</section>`;

  // 환전·환율
  const list = CURRENCIES.some(([c]) => c === cur) ? CURRENCIES : [[cur, cur] as [string, string], ...CURRENCIES];
  h += `<section class="bcard bset"><h3>환전·환율</h3>
    <label class="bfield">현지 화폐<select data-b="cur">${list.map(([c, nm]) => opt(c, `${nm} (${c})`, c === cur)).join('')}</select></label>
    ${b.exchanges.length ? `<ul class="bex">${b.exchanges.map((x, i) => `<li><span><em class="bexk">${x.to === 'travel' ? '트래블카드' : '현금'}</em>${esc(money(x.local, cur))} ← ${won(x.krw)}</span><button class="ic" data-a="bexdel" data-i="${i}" aria-label="환전 기록 지우기">×</button></li>`).join('')}</ul>` : ''}
    <div class="tog bexto" role="group" aria-label="환전 종류"><label><input type="radio" name="exTo" value="cash" checked><span>현금</span></label><label><input type="radio" name="exTo" value="travel"><span>트래블카드</span></label></div>
    <div class="bexadd"><input id="exLocal" inputmode="decimal" placeholder="받은 ${esc(cur)}" aria-label="받은 현지 화폐"><span>←</span><input id="exKrw" inputmode="numeric" placeholder="낸 원화" aria-label="낸 원화"><button class="btn ghost" data-a="bexadd">+ 환전 기록</button></div>
    <p class="hint">현금 환전·트래블카드 충전할 때마다 적으면 환율과 남은 돈이 따로 계산돼요</p>
    <div class="brate">${sm.cash ? `<p>현금 <b>1 ${esc(cur)} = ${fmtRate(sm.rates.cash)}원</b> <small>(환전 기록)</small></p>` : ''}
      ${sm.travel ? `<p>트래블카드 <b>1 ${esc(cur)} = ${fmtRate(sm.rates.travel)}원</b> <small>(충전 기록)</small></p>` : ''}
      <label class="bratein">${b.exchanges.length ? '신용카드' : '환율'} 1 ${esc(cur)} =<input data-b="rate" inputmode="decimal" value="${b.rate > 0 ? b.rate : ''}" placeholder="${b.exchanges.length ? `${fmtRate(sm.rate)} (평균)` : '직접 입력'}" aria-label="신용카드 환율 (원)">원</label>
      <p class="hint">신용카드는 이 환율로 어림해요. 카드 청구 문자가 오면 지출을 ‘수정’해 실제 원화를 넣으면 정확해져요</p>
      <div class="bref"><button class="btn ghost" data-a="bref"${ref.st === 'loading' ? ' disabled' : ''}>${ref.st === 'loading' ? '불러오는 중…' : '오늘 환율 참고'}</button>${refHtml(cur)}</div>
      <small class="bsrc">환율: <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">ExchangeRate-API</a></small>
    </div>
    <h3 class="bh">함께 가는 사람</h3>
    <div class="bpeople">${b.people.map((p, i) => `<span class="bp">${esc(p)}${multi ? `<button data-a="bpdel" data-i="${i}" aria-label="${esc(p)} 지우기">×</button>` : ''}</span>`).join('')}</div>
    ${b.people.length < MAX_PEOPLE ? `<div class="bexadd"><input id="bpName" maxlength="20" placeholder="이름 (예: 민지)" aria-label="함께 가는 사람 이름"><button class="btn ghost" data-a="bpadd">+ 추가</button></div>` : ''}
    ${multi ? '' : '<p class="hint">두 명 이상이면 ‘누가 누구에게 얼마’ 정산을 보여줘요</p>'}
  </section>`;

  // 정산 (혼자면 숨김)
  if (multi) {
    const st = settle(b);
    h += `<section class="bcard bsettle"><h3>정산</h3>
      <ul class="bppl">${b.people.map((p, i) => `<li><b>${esc(p)}</b><span>낸 돈 ${won(st.paid[i])} · 쓴 돈 ${won(st.used[i])}</span></li>`).join('')}</ul>
      ${st.transfers.length
        ? `<ul class="btr">${st.transfers.map(t => `<li><b>${esc(b.people[t.from])}</b> → <b>${esc(b.people[t.to])}</b><strong>${won(t.amt)}</strong></li>`).join('')}</ul><p class="hint">이렇게 보내면 끝! 원 단위에서 반올림했어요</p>`
        : '<p class="hint">주고받을 돈이 없어요</p>'}
      ${sm.noRate ? '<p class="bwarn">환율을 넣어야 현지 화폐 지출도 정산에 들어가요</p>' : ''}
    </section>`;
  }
  h += `</div></div>`;
  $('#list').innerHTML = h;

  if (keep) {
    // 사람 수가 바뀌었으면 나눌 사람은 새 기본값(모두)으로 둔다
    if (keep.split && nPeopleBefore !== b.people.length) keep.split = null;
    restoreDraft(keep);
  }
  shownFor = formOpen ? editId : undefined;
  syncForm();
}

/** 현지 화폐 지출 아래 작은 글씨: 원화 금액 (신용카드는 청구 원화 / 어림) */
function krwSub(e: Expense, v: number): string {
  if (e.pay === 'card' && e.billed) return `${won(e.billed)} 청구`;
  if (v <= 0) return '환율 없음';
  return e.pay === 'card' ? `약 ${won(v)} · 청구 전` : won(v);
}

function refHtml(cur: string): string {
  if (ref.st === 'err') return `<p class="bwarn">환율을 불러오지 못했어요. 직접 입력해 주세요</p>`;
  if (ref.st !== 'ok' || ref.r.cur !== cur) return '';
  return `<p>오늘 1 ${esc(cur)} = ${fmtRate(ref.r.rate)}원 (${esc(ref.r.date)}) · <button class="linkbtn inl" data-a="brefuse">이 값 쓰기</button></p>`;
}

function formHtml(): string {
  if (!formOpen) return `<button class="btn big" data-a="bopen">+ 지출 기록</button>`;
  const b = budgetOf(S), n = S.days.length;
  const e = editId ? b.items.find(x => x.id === editId) : undefined;
  const day = e ? dayOf(e, n) : Math.max(-1, Math.min(n - 1, lastDay ?? defaultDay()));
  const krw = e ? e.krw : day < 0;
  const payer = e ? e.payer : Math.min(lastPayer, b.people.length - 1);
  const split = e && e.split.length ? e.split : b.people.map((_, i) => i);
  const multi = b.people.length > 1;
  return `<h3>${e ? '지출 고치기' : '지출 기록'}</h3>
  <div class="bform">
    <label>날짜<select id="eDay">${[-1, ...S.days.keys()].map(d => opt(d, dayLabel(d), d === day)).join('')}</select></label>
    <label>분류<select id="eCat">${(Object.keys(EXP_CATS) as ExpCat[]).map(k => opt(k, EXP_CATS[k].n, k === (e?.cat ?? (day < 0 ? 'air' : 'food')))).join('')}</select></label>
    <label class="wide">내용<input id="eTitle" maxlength="60" placeholder="예: 딘타이펑, 왕복 항공권" value="${esc(e?.title ?? '')}"></label>
    <label>금액<input id="eAmt" inputmode="decimal" placeholder="예: 1,250" value="${e ? e.amount : ''}"></label>
    <div class="bfield"><span>통화</span><div class="tog">
      <label><input type="radio" name="eCur" value="local"${krw ? '' : ' checked'}><span>${esc(b.cur)}</span></label>
      <label><input type="radio" name="eCur" value="krw"${krw ? ' checked' : ''}><span>원</span></label></div></div>
    <div class="bfield wide" id="ePayRow"><span>결제</span><div class="tog">
      ${(Object.keys(PAYS) as Pay[]).map(p => `<label><input type="radio" name="ePay" value="${p}"${(e?.pay ?? 'cash') === p ? ' checked' : ''}><span>${PAYS[p]}</span></label>`).join('')}</div></div>
    <label class="wide" id="eBilledRow">청구된 원화 (선택)<input id="eBilled" inputmode="numeric" placeholder="예: 52,300 (나중에 넣어도 돼요)" value="${e?.billed ?? ''}"></label>
    ${multi ? `<label>낸 사람<select id="ePayer">${b.people.map((p, i) => opt(i, p, i === payer)).join('')}</select></label>
    <div class="bfield wide"><span>나눌 사람</span><div class="bsplit">${b.people.map((p, i) => `<label><input type="checkbox" name="eSplit" value="${i}"${split.includes(i) ? ' checked' : ''}><span>${esc(p)}</span></label>`).join('')}</div></div>` : ''}
    ${S.places.length ? `<label class="wide">연결할 장소 (선택)<select id="ePlace">${opt('', '없음', !e?.placeId)}${S.places.map(p => opt(p.id, p.name, p.id === e?.placeId)).join('')}</select></label>` : ''}
  </div>
  <div class="row"><button class="btn" data-a="bsave">${e ? '고치기' : '추가'}</button><button class="btn ghost" data-a="bclose">${e ? '취소' : '닫기'}</button></div>`;
}

function restoreDraft(d: Draft): void {
  const set = (s: string, v: string) => {
    const el = document.querySelector<HTMLInputElement | HTMLSelectElement>(s);
    if (!el) return;
    if (el instanceof HTMLSelectElement && ![...el.options].some(o => o.value === v)) return; // 없어진 선택지(지운 사람 등)는 그대로
    el.value = v;
  };
  set('#eDay', d.day); set('#eTitle', d.title); set('#eBilled', d.billed); set('#eAmt', d.amt); set('#eCat', d.cat); set('#ePayer', d.payer); set('#ePlace', d.place);
  const radio = (name: string, v: string) => { const r = document.querySelector<HTMLInputElement>(`input[name=${name}][value="${v}"]`); if (r) r.checked = true; };
  radio('eCur', d.cur); radio('ePay', d.pay);
  const sp = d.split;
  if (sp) document.querySelectorAll<HTMLInputElement>('input[name=eSplit]').forEach(x => { x.checked = sp.includes(x.value); });
}

/** 원화면 결제 수단 칸을, 신용카드가 아니면 청구 원화 칸을 숨긴다 */
function syncForm(): void {
  const row = document.querySelector<HTMLElement>('#ePayRow'), br = document.querySelector<HTMLElement>('#eBilledRow');
  const krw = document.querySelector<HTMLInputElement>('input[name=eCur]:checked')?.value === 'krw';
  if (row) row.hidden = krw;
  if (br) br.hidden = krw || document.querySelector<HTMLInputElement>('input[name=ePay]:checked')?.value !== 'card';
}

function saveExpense(): void {
  const b = budgetOf(S), n = S.days.length;
  const amtEl = $<HTMLInputElement>('#eAmt');
  const amount = parseAmount(amtEl.value);
  if (isNaN(amount)) { amtEl.focus(); return toast('금액을 숫자로 적어 주세요 (예: 1,250)'); }
  const day = Math.max(-1, Math.min(n - 1, parseInt($<HTMLSelectElement>('#eDay').value, 10) || 0));
  const krw = document.querySelector<HTMLInputElement>('input[name=eCur]:checked')?.value === 'krw';
  const catV = $<HTMLSelectElement>('#eCat').value, cat: ExpCat = isExpCat(catV) ? catV : 'etc';
  const multi = b.people.length > 1;
  const payer = multi ? Math.max(0, Math.min(b.people.length - 1, +$<HTMLSelectElement>('#ePayer').value || 0)) : 0;
  let split: number[] = [];
  if (multi) {
    split = [...document.querySelectorAll<HTMLInputElement>('input[name=eSplit]:checked')].map(x => +x.value);
    if (!split.length) return toast('나눌 사람을 한 명 이상 골라 주세요');
    if (split.length === b.people.length) split = []; // 모두 = 빈 목록 (사람이 늘면 같이 나눔)
  }
  const placeId = (document.querySelector<HTMLSelectElement>('#ePlace')?.value) || undefined;
  const pl = placeId ? S.places.find(p => p.id === placeId) : undefined;
  const title = $<HTMLInputElement>('#eTitle').value.trim().slice(0, 60) || pl?.name || EXP_CATS[cat].n;
  const x: Expense = { id: editId ?? uid(), day, title, amount, krw, cat, payer, split };
  if (!krw) {
    const pv = document.querySelector<HTMLInputElement>('input[name=ePay]:checked')?.value;
    x.pay = pv === 'card' || pv === 'travel' ? pv : 'cash';
    const bv = document.querySelector<HTMLInputElement>('#eBilled')?.value.trim() ?? '';
    if (x.pay === 'card' && bv) {
      const v = parseAmount(bv);
      if (isNaN(v)) { $('#eBilled').focus(); return toast('청구된 원화를 숫자로 적어 주세요 (예: 52,300)'); }
      x.billed = Math.round(v);
    }
  }
  if (pl) x.placeId = pl.id;

  snap();
  lastDay = day; lastPayer = payer;
  if (editId) {
    const i = b.items.findIndex(e => e.id === editId);
    if (i < 0) { hist.pop(); editId = null; return; }
    b.items[i] = x;
    editId = null; formOpen = false;
    commit();
    toast(`‘${title}’ 고쳤어요`, true);
  } else {
    b.items.push(x);
    clearForm = true; // 다음 지출을 바로 적을 수 있게 칸을 비우고 열어 둔다
    commit();
    toast(`‘${title}’ ${krw ? won(amount) : money(amount, b.cur)} 적었어요`, true);
    document.querySelector<HTMLInputElement>('#eTitle')?.focus();
  }
}

function addExchange(): void {
  const b = budgetOf(S);
  const l = parseAmount($<HTMLInputElement>('#exLocal').value), k = parseAmount($<HTMLInputElement>('#exKrw').value);
  if (isNaN(l)) { $('#exLocal').focus(); return toast(`받은 ${b.cur} 금액을 적어 주세요`); }
  if (isNaN(k)) { $('#exKrw').focus(); return toast('낸 원화 금액을 적어 주세요'); }
  if (b.exchanges.length >= 50) return toast('환전 기록은 50줄까지 적을 수 있어요');
  snap();
  const tr = document.querySelector<HTMLInputElement>('input[name=exTo]:checked')?.value === 'travel';
  b.exchanges.push({ local: l, krw: Math.round(k), ...(tr ? { to: 'travel' as const } : {}) });
  commit();
  toast(`${tr ? '트래블카드 충전' : '현금 환전'} 기록을 적었어요 · 1 ${b.cur} = ${fmtRate(ratesOf(b)[tr ? 'travel' : 'cash'])}원`, true);
}

function addPerson(): void {
  const b = budgetOf(S), el = $<HTMLInputElement>('#bpName'), name = el.value.trim().slice(0, 20);
  if (!name) { el.focus(); return toast('이름을 적어 주세요'); }
  if (b.people.includes(name)) { el.focus(); return toast('같은 이름이 이미 있어요'); }
  if (b.people.length >= MAX_PEOPLE) return toast(`${MAX_PEOPLE}명까지 넣을 수 있어요`);
  snap();
  b.people.push(name);
  commit();
  $<HTMLInputElement>('#bpName')?.focus();
  toast(`‘${name}’을(를) 추가했어요`, true);
}

async function loadRef(): Promise<void> {
  const cur = budgetOf(S).cur;
  ref = { st: 'loading' };
  renderBudget();
  try { ref = { st: 'ok', r: await fetchTodayRate(cur) }; }
  catch { ref = { st: 'err' }; }
  if (document.querySelector('.bud')) renderBudget(); // 아직 가계부 화면이면 다시 그린다
}

/** 가계부 버튼. 처리했으면 true */
export function budgetClick(a: string, el: HTMLElement): boolean {
  const b = budgetOf(S), x = el.dataset.x ?? '', i = +(el.dataset.i ?? -1);
  if (a === 'bopen') { formOpen = true; editId = null; clearForm = true; renderBudget(); $('#eTitle').focus(); }
  else if (a === 'bclose') { formOpen = false; editId = null; renderBudget(); }
  else if (a === 'bsave') saveExpense();
  else if (a === 'bedit') {
    formOpen = true; editId = x; renderBudget();
    $('#bAdd').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  else if (a === 'bdel') {
    const e = b.items.find(y => y.id === x); if (!e) return true;
    snap(); b.items = b.items.filter(y => y !== e);
    if (editId === x) { editId = null; formOpen = false; }
    commit(); toast(`‘${e.title}’을(를) 지웠어요`, true);
  }
  else if (a === 'bexadd') addExchange();
  else if (a === 'bexdel') { if (!b.exchanges[i]) return true; snap(); b.exchanges.splice(i, 1); commit(); toast('환전 기록을 지웠어요', true); }
  else if (a === 'bpadd') addPerson();
  else if (a === 'bpdel') {
    const name = b.people[i]; if (name == null) return true;
    snap();
    if (!removePerson(b, i)) {
      hist.pop();
      toast(`‘${name}’이(가) 낸 지출이 있어서 지울 수 없어요. 그 지출의 ‘낸 사람’을 먼저 바꿔 주세요`);
      return true;
    }
    lastPayer = 0;
    commit(); toast(`‘${name}’을(를) 뺐어요`, true);
  }
  else if (a === 'bref') loadRef();
  else if (a === 'brefuse') {
    if (ref.st !== 'ok') return true;
    snap(); b.rate = +ref.r.rate.toPrecision(4); commit(); toast(`환율을 1 ${b.cur} = ${fmtRate(b.rate)}원으로 정했어요`, true);
  }
  else return false;
  return true;
}

/** 가계부 입력 칸 값이 바뀜. 처리했으면 true */
export function budgetChange(t: HTMLInputElement): boolean {
  const b = budgetOf(S);
  if (t.dataset.b === 'cur') {
    const hasLocal = b.items.some(e => !e.krw) || b.exchanges.length > 0;
    if (hasLocal && !confirm(`현지 화폐를 ${t.value}(으)로 바꿀까요?\n이미 적은 현지 화폐 금액과 환전 기록은 숫자는 그대로, 단위만 바뀌어요.`)) { renderBudget(); return true; }
    snap(); b.cur = t.value; ref = { st: 'idle' }; commit();
  } else if (t.dataset.b === 'rate') {
    const v = t.value.trim(), r = v ? parseAmount(v) : 0;
    if (isNaN(r)) { toast('환율을 숫자로 적어 주세요 (예: 43.2)'); renderBudget(); return true; }
    snap(); b.rate = r; commit();
  } else if (t.id === 'eDay') {
    // 출발 전 → 원화, 1일차부터 → 현지 화폐 (기본 규칙). 고치는 중에는 그대로 둔다
    const krw = +t.value < 0;
    const r = document.querySelector<HTMLInputElement>(`input[name=eCur][value=${krw ? 'krw' : 'local'}]`);
    if (r && !editId) r.checked = true;
    syncForm();
  } else if (t.name === 'eCur' || t.name === 'ePay') syncForm();
  else return false;
  return true;
}

/** Enter로 추가 (한글 조합 중 Enter는 무시). 처리했으면 true */
export function budgetKey(ev: KeyboardEvent): boolean {
  if (ev.key !== 'Enter' || ev.isComposing) return false;
  const id = (ev.target as Element).id;
  if (id === 'eTitle' || id === 'eAmt') saveExpense();
  else if (id === 'exLocal' || id === 'exKrw') addExchange();
  else if (id === 'bpName') addPerson();
  else return false;
  ev.preventDefault();
  return true;
}
