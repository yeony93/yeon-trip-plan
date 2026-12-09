// 일정 짜기 화면: 날짜별 일정 목록, 상세 편집, 저장한 장소 목록

import { S, ui, place, CATS, DURS, dLong, dShort } from '../state.ts';
import type { Place, DayEntry } from '../state.ts';
import { times, fmt, durTxt, leg, pathKm } from '../route.ts';
import { dayUrl, placeUrl } from '../links.ts';
import { $, esc } from '../util.ts';

export function renderPlan(): void {
  const di = ui.day, d = S.days[di], tm = times(d, di);
  let h = `<div class="dayhead"><div><h2>${di + 1}일차</h2><p>${dLong(di)} · ${d.length}곳 · 이동 ${pathKm(d).toFixed(1)}km</p></div>
  <div class="acts"><label class="st">출발<input type="time" data-f="st" value="${esc(S.st[di])}"></label>
  ${d.length > 2 ? `<button class="btn" data-a="opt">동선 최적화</button>` : ''}
  ${d.length > 1 ? `<a class="btn ghost" href="${dayUrl(d)}" target="_blank" rel="noopener">구글맵 경로</a>` : ''}
  ${S.days.length > 1 ? `<button class="btn ghost danger" data-a="delday">이 날 삭제</button>` : ''}</div></div>`;
  if (!d.length) h += `<div class="empty">아직 이 날 일정이 없어요.<br>아래 저장한 장소에서 <b>+ ${di + 1}일차</b>를 눌러 담아보세요.</div>`;
  else {
    h += '<ol class="stops" id="stops">';
    d.forEach((e, i) => {
      const p = place(e.p), c = CATS[p.cat], open = ui.open === e.k;
      h += `<li class="stop${open ? ' open' : ''}" data-k="${e.k}" draggable="${open ? 'false' : 'true'}">
      <span class="time">${fmt(tm[i])}</span><span class="num" style="background:${c.c}">${i + 1}</span>
      <button class="sbody" data-a="open" data-k="${e.k}" aria-expanded="${open}"><b>${esc(p.name)}</b><small>${c.n} · ${durTxt(p.dur)}</small>${p.memo && !open ? `<i>${esc(p.memo)}</i>` : ''}</button>
      <span class="mv"><button class="ic" data-a="up" data-k="${e.k}" aria-label="위로" ${i ? '' : 'disabled'}>↑</button><button class="ic" data-a="down" data-k="${e.k}" aria-label="아래로" ${i < d.length - 1 ? '' : 'disabled'}>↓</button></span>
      ${open ? detail(p, e, i, d.length) : ''}</li>`;
      if (i < d.length - 1) h += `<li class="leg">${leg(p, place(d[i + 1].p)).txt}</li>`;
    });
    h += '</ol>';
  }
  $('#list').innerHTML = h;
}

function detail(p: Place, e: DayEntry, i: number, n: number): string {
  return `<div class="detail">
  <div class="row"><label>이름<input data-f="name" data-p="${esc(p.id)}" value="${esc(p.name)}" maxlength="60"></label>
  <label>분류<select data-f="cat" data-p="${esc(p.id)}">${Object.entries(CATS).map(([k, c]) => `<option value="${k}"${k === p.cat ? ' selected' : ''}>${c.n}</option>`).join('')}</select></label></div>
  <label>메모<textarea data-f="memo" data-p="${esc(p.id)}" rows="2" placeholder="예약번호, 주문할 메뉴, 주의할 점">${esc(p.memo)}</textarea></label>
  <div class="row"><label>머무는 시간<select data-f="dur" data-p="${esc(p.id)}">${DURS.map(m => `<option value="${m}"${m === p.dur ? ' selected' : ''}>${m ? durTxt(m) : '정하지 않음'}</option>`).join('')}</select></label>
  <label>다른 날로 옮기기<select data-f="move" data-k="${e.k}">${S.days.map((_, j) => `<option value="${j}"${j === ui.day ? ' selected' : ''}>${j + 1}일차 · ${dShort(j)}</option>`).join('')}</select></label></div>
  <div class="row"><button class="btn ghost" data-a="up" data-k="${e.k}" ${i ? '' : 'disabled'}>↑ 앞으로</button><button class="btn ghost" data-a="down" data-k="${e.k}" ${i < n - 1 ? '' : 'disabled'}>↓ 뒤로</button>
  <a class="btn ghost" href="${placeUrl(p)}" target="_blank" rel="noopener">구글맵에서 보기</a>
  <button class="btn ghost danger" data-a="rm" data-k="${e.k}">일정에서 빼기</button></div></div>`;
}

export function renderSaved(): void {
  const used = new Set(S.days.flat().map(e => e.p)), q = ui.q.trim().toLowerCase();
  const L = S.places.filter(p => q ? p.name.toLowerCase().includes(q) : !used.has(p.id));
  $('#svT').textContent = q ? `검색 결과 ${L.length}곳` : `일정에 아직 없는 장소 ${L.length}곳`;
  $('#svL').innerHTML = L.length ? L.map(p => `<li class="sv"><span class="dot" style="--c:${CATS[p.cat].c}"></span><div><b>${esc(p.name)}</b><small>${CATS[p.cat].n}${used.has(p.id) ? ' · 일정에 있음' : ''}</small></div>
    <button class="btn ghost" data-a="addto" data-p="${esc(p.id)}">+ ${ui.day + 1}일차</button>
    ${used.has(p.id) ? '<span></span>' : `<button class="ic" data-a="delp" data-p="${esc(p.id)}" aria-label="${esc(p.name)} 삭제">×</button>`}</li>`).join('')
    : `<li class="hint" style="padding:8px 0">${q ? '찾는 장소가 없어요.' : '저장한 장소가 모두 일정에 들어가 있어요. 아래에서 새 장소를 저장해 보세요.'}</li>`;
}
