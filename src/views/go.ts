// 여행 중 화면: 다음 목적지 카드, 길찾기, 도착 체크, 진행률

import { S, ui, place, dLong } from '../state.ts';
import { step, stepHtml } from '../route.ts';
import { dayUrl, legUrl, placeUrl } from '../links.ts';
import { $, esc } from '../util.ts';

export function renderGo(): void {
  const di = ui.day, d = S.days[di], done = d.filter(e => e.done).length, ni = d.findIndex(e => !e.done);
  let h = `<div class="dayhead"><div><h2>${di + 1}일차 여행 중</h2><p>${dLong(di)} · ${done}/${d.length}곳 다녀옴</p></div>
  <div class="acts">${d.length > 1 ? `<a class="btn ghost" href="${esc(dayUrl(d.map(e => place(e.p))))}" target="_blank" rel="noopener">오늘 경로 전체</a>` : ''}${done ? `<button class="btn ghost" data-a="reset">방문 기록 지우기</button>` : ''}</div></div>
  <div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="${d.length}" aria-valuenow="${done}"><i style="width:${d.length ? done / d.length * 100 : 0}%"></i></div>`;
  if (!d.length) h += `<div class="empty">이 날은 일정이 비어 있어요. ‘일정 짜기’에서 장소를 넣어주세요.</div>`;
  else if (ni < 0) h += `<div class="next"><small>${di + 1}일차 완료</small><h3>오늘 일정 끝!</h3><p>모든 장소를 다녀왔어요. 다음 날 일정은 위 탭에서 볼 수 있어요.</p></div>`;
  else {
    const p = place(d[ni].p), pv = ni ? place(d[ni - 1].p) : null, lg = pv ? step(d[ni - 1], d[ni]) : null;
    h += `<div class="next"><small>다음 목적지 · ${ni + 1}번째${d[ni].at ? ` · ${d[ni].at}` : ''}</small><h3>${esc(p.name)}</h3>
    <p>${pv && lg ? `${esc(pv.name)}에서 ${stepHtml(lg.txt)}` : '오늘의 출발지'}</p>${p.memo ? `<p class="memo">${esc(p.memo)}</p>` : ''}
    <div class="row">${pv && !lg?.fly ? `<a class="btn big" href="${legUrl(pv, p)}" target="_blank" rel="noopener">길찾기</a>` : `<a class="btn big" href="${esc(placeUrl(p))}" target="_blank" rel="noopener">지도에서 보기</a>`}
    <button class="btn big alt" data-a="done" data-k="${d[ni].k}">도착했어요</button></div></div>`;
  }
  if (d.length) h += `<ol class="tl">${d.map((e, i) => `<li class="${e.done ? 'dn' : ''}${i === ni ? ' nx' : ''}"><button class="chk" data-a="tog" data-k="${e.k}" aria-label="${esc(place(e.p).name)} 방문 표시" aria-pressed="${!!e.done}">${e.done ? '✓' : i + 1}</button><span class="t">${e.at ?? ''}</span><b>${esc(place(e.p).name)}</b></li>`).join('')}</ol>`;
  $('#list').innerHTML = h;
}
