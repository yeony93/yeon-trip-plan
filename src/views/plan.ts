// 일정 짜기 화면: 날짜별 일정 목록, 상세 편집, 저장한 장소 목록

import { S, ui, place, CATS, isKey, DURS, dLong, dShort } from '../state.ts';
import type { Place, DayEntry } from '../state.ts';
import { schedule, durTxt, step, stepHtml, pathKm } from '../route.ts';
import { dayUrl, placeUrl } from '../links.ts';
import { $, esc } from '../util.ts';

export function renderPlan(): void {
  const di = ui.day, d = S.days[di], sc = schedule(d);
  let h = `<div class="dayhead"><div><h2>${di + 1}일차</h2><p>${dLong(di)} · ${d.length}곳 · 이동 ${pathKm(d).toFixed(1)}km</p></div>
  <div class="acts">${d.length > 2 ? `<button class="btn" data-a="opt">동선 최적화</button>` : ''}
  ${d.length > 1 ? `<a class="btn ghost" href="${esc(dayUrl(d.map(e => place(e.p))))}" target="_blank" rel="noopener">구글맵 경로</a>` : ''}</div></div>`;
  if (!d.length) h += `<div class="empty">아직 이 날 일정이 없어요.<br>아래 저장한 장소에서 <b>+ ${di + 1}일차</b>를 눌러 담아보세요.</div>`;
  else {
    h += '<ol class="stops" id="stops">';
    d.forEach((e, i) => {
      const p = place(e.p), c = CATS[p.cat], open = ui.open === e.k, s = sc[i];
      h += `<li class="stop${open ? ' open' : ''}" data-k="${e.k}" draggable="${open ? 'false' : 'true'}">
      <label class="time${e.at ? '' : ' none'}"><span class="tv">${e.at ?? '시간'}</span><select data-f="at" data-k="${e.k}" aria-label="${esc(p.name)} 시간${e.at ? '' : ' (입력 안 함)'}">${timeOpts(e.at)}</select></label><span class="num${isKey(p.cat) ? ' key' : ''}" style="background:${c.c}">${i + 1}</span>
      <button class="sbody" data-a="open" data-k="${e.k}" aria-expanded="${open}"><b>${esc(p.name)}</b><small>${c.n}</small>${p.memo && !open ? `<i>${esc(p.memo)}</i>` : ''}</button>
      <span class="mv"><button class="ic" data-a="up" data-k="${e.k}" aria-label="위로" ${i ? '' : 'disabled'}>↑</button><button class="ic" data-a="down" data-k="${e.k}" aria-label="아래로" ${i < d.length - 1 ? '' : 'disabled'}>↓</button></span>
      <div class="tline">머무는 시간 <select data-f="dur" data-p="${esc(p.id)}" aria-label="${esc(p.name)} 머무는 시간">${DURS.map(m => `<option value="${m}"${m === p.dur ? ' selected' : ''}>${m ? durTxt(m) : '미정'}</option>`).join('')}</select>${s.late ? `<em class="late">앞 장소 시간에 머무는 시간·이동을 더하면 약 ${durTxt(s.late)} 늦어요</em>` : ''}</div>
      ${open ? detail(p, e, i, d.length) : ''}</li>`;
      if (i < d.length - 1) { const s = step(e, d[i + 1]); h += `<li class="leg${s.fly ? ' fly' : ''}">${stepHtml(s.txt)}</li>`; }
    });
    h += '</ol>';
  }
  $('#list').innerHTML = h;
}

/** 시간 고르기 목록: 선택 없음 + 06:00부터 15분 간격으로 하루(새벽 시간은 맨 뒤) */
const SLOTS = Array.from({ length: 96 }, (_, i) => { const t = (i * 15 + 360) % 1440; return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); });
export function timeOpts(at?: string): string {
  const L = at && !SLOTS.includes(at) ? [at, ...SLOTS] : SLOTS; // 예전에 넣은 12:17 같은 시간도 그대로 보이게
  return `<option value=""${at ? '' : ' selected'}>선택 없음</option>` + L.map(s => `<option value="${s}"${s === at ? ' selected' : ''}>${s}</option>`).join('');
}

function detail(p: Place, e: DayEntry, i: number, n: number): string {
  return `<div class="detail">
  <div class="row"><label>이름<input data-f="name" data-p="${esc(p.id)}" value="${esc(p.name)}" maxlength="60"></label>
  <label>분류<select data-f="cat" data-p="${esc(p.id)}">${Object.entries(CATS).map(([k, c]) => `<option value="${k}"${k === p.cat ? ' selected' : ''}>${c.n}</option>`).join('')}</select></label></div>
  <label>메모<textarea data-f="memo" data-p="${esc(p.id)}" rows="2" placeholder="예약번호, 주문할 메뉴, 주의할 점">${esc(p.memo)}</textarea></label>
  <div class="row"><label>일정 복사<select data-f="copy" data-k="${e.k}"><option value="" selected>날짜 고르기</option>${S.days.map((_, j) => `<option value="${j}">${j + 1}일차 · ${dShort(j)}${j === ui.day ? ' (같은 날)' : ''}</option>`).join('')}</select></label>
  <label>다른 날로 옮기기<select data-f="move" data-k="${e.k}">${S.days.map((_, j) => `<option value="${j}"${j === ui.day ? ' selected' : ''}>${j + 1}일차 · ${dShort(j)}</option>`).join('')}</select></label></div>
  <div class="row"><button class="btn ghost" data-a="up" data-k="${e.k}" ${i ? '' : 'disabled'}>↑ 앞으로</button><button class="btn ghost" data-a="down" data-k="${e.k}" ${i < n - 1 ? '' : 'disabled'}>↓ 뒤로</button>
  <a class="btn ghost" href="${esc(placeUrl(p))}" target="_blank" rel="noopener">구글맵에서 보기</a>
  <button class="btn ghost danger" data-a="rm" data-k="${e.k}">일정 제외</button></div></div>`;
}

export function renderSaved(): void {
  const used = new Set(S.days.flat().map(e => e.p)), q = ui.q.trim().toLowerCase();
  const L = S.places.filter(p => q ? p.name.toLowerCase().includes(q) : !used.has(p.id));
  $('#svT').textContent = q ? `검색 결과 ${L.length}곳` : `일정에 아직 없는 장소 ${L.length}곳`;
  $('#svL').innerHTML = L.length ? L.map(p => `<li class="sv"><span class="dot${isKey(p.cat) ? ' key' : ''}" style="--c:${CATS[p.cat].c}"></span><div><b>${esc(p.name)}</b><small>${CATS[p.cat].n}${used.has(p.id) ? ' · 일정에 있음' : ''}</small></div>
    <button class="btn ghost" data-a="addto" data-p="${esc(p.id)}">+ ${ui.day + 1}일차</button>
    ${used.has(p.id) ? '<span></span>' : `<button class="ic" data-a="delp" data-p="${esc(p.id)}" aria-label="${esc(p.name)} 삭제">×</button>`}</li>`).join('')
    : `<li class="hint" style="padding:8px 0">${q ? '찾는 장소가 없어요.' : '저장한 장소가 모두 일정에 들어가 있어요. 아래에서 새 장소를 저장해 보세요.'}</li>`;
}
