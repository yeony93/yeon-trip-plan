// 여러 화면에서 같이 쓰는 작은 도구들

export const $ = <T extends HTMLElement = HTMLElement>(s: string): T => document.querySelector(s) as T;

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

let tt: number | undefined;
let undoFn: (() => void) | null = null;
let defaultUndo: () => void = () => {};

/** 알림 메시지의 "되돌리기"를 눌렀을 때 기본으로 할 일 (일정 되돌리기) */
export function setDefaultUndo(fn: () => void): void { defaultUndo = fn; }

/**
 * 화면 아래 알림 메시지.
 * undo: true면 "되돌리기" 버튼으로 일정 되돌리기, 함수면 그 함수를 실행 (예: 지운 여행 살리기)
 */
export function toast(msg: string, undo: boolean | (() => void) = false): void {
  $('#toastT').textContent = msg;
  undoFn = typeof undo === 'function' ? undo : undo ? defaultUndo : null;
  $('#toastU').hidden = !undoFn;
  const t = $('#toast');
  t.classList.add('show');
  clearTimeout(tt);
  tt = window.setTimeout(() => t.classList.remove('show'), undoFn ? 6000 : 3000);
}

/** 알림의 "되돌리기" 버튼 연결 (처음 한 번) */
export function initToast(): void {
  $('#toastU').addEventListener('click', () => {
    const fn = undoFn;
    undoFn = null;
    $('#toast').classList.remove('show');
    fn?.();
  });
}
