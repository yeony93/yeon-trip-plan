// 체크리스트 화면: 준비물·할 일을 한 목록으로 체크 (PRD F15, 6-3장)

import { S } from '../state.ts';
import { $, esc } from '../util.ts';

export function renderCheck(): void {
  const L = S.checklist ?? [];
  const done = L.filter(c => c.done).length;
  let h = `<div class="dayhead"><div><h2>체크리스트</h2><p>떠나기 전에 하나씩 체크해요 · ${done} / ${L.length}</p></div>
    <div class="acts">${done ? `<button class="btn ghost" data-a="ckreset">체크 모두 해제</button>` : ''}</div></div>
    <div class="prog" role="progressbar" aria-label="준비 진행률" aria-valuemin="0" aria-valuemax="${L.length}" aria-valuenow="${done}"><i style="width:${L.length ? done / L.length * 100 : 0}%"></i></div>`;

  if (!L.length) {
    h += `<div class="empty">체크리스트가 비어 있어요.<br><button class="btn" data-a="ckdefault" style="margin-top:12px">기본 항목 넣기 (16개)</button></div>`;
  } else {
    h += `<ul class="cklist">${L.map(c => `
      <li class="ck${c.done ? ' dn' : ''}">
        <button class="ckbox" data-a="cktog" data-c="${esc(c.id)}" aria-pressed="${c.done}" aria-label="${esc(c.text)} ${c.done ? '체크 해제' : '체크'}">${c.done ? '✓' : ''}</button>
        <button class="cktext" data-a="cktog" data-c="${esc(c.id)}" tabindex="-1">${esc(c.text)}</button>
        <button class="ic" data-a="ckdel" data-c="${esc(c.id)}" aria-label="${esc(c.text)} 지우기">×</button>
      </li>`).join('')}</ul>`;
  }

  h += `<div class="ckadd">
    <input id="ckText" maxlength="80" placeholder="예: 선글라스, 면세점 쇼핑 목록 정리" aria-label="추가할 항목">
    <button class="btn" data-a="ckadd">추가</button>
  </div>`;
  $('#list').innerHTML = h;
}
