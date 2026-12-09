// 여러 화면에서 같이 쓰는 작은 도구들

export const $ = <T extends HTMLElement = HTMLElement>(s: string): T => document.querySelector(s) as T;

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

let tt: number | undefined;
export function toast(msg: string, canUndo = false): void {
  $('#toastT').textContent = msg;
  $('#toastU').hidden = !canUndo;
  const t = $('#toast');
  t.classList.add('show');
  clearTimeout(tt);
  tt = window.setTimeout(() => t.classList.remove('show'), canUndo ? 6000 : 3000);
}
