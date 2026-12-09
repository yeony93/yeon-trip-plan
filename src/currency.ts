// 통화 목록과 "오늘 환율 참고" (open.er-api.com: 키 필요 없는 무료 환율 사이트, 출처 표시 필요)

export const CURRENCIES: [code: string, name: string][] = [
  ['TWD', '대만 달러'], ['JPY', '일본 엔'], ['HKD', '홍콩 달러'], ['MOP', '마카오 파타카'], ['CNY', '중국 위안'],
  ['THB', '태국 바트'], ['VND', '베트남 동'], ['PHP', '필리핀 페소'], ['SGD', '싱가포르 달러'], ['IDR', '인도네시아 루피아'],
  ['MYR', '말레이시아 링깃'], ['USD', '미국 달러'], ['EUR', '유로'], ['GBP', '영국 파운드'], ['CHF', '스위스 프랑'],
  ['AUD', '호주 달러'], ['NZD', '뉴질랜드 달러'], ['CAD', '캐나다 달러'], ['TRY', '튀르키예 리라'], ['MNT', '몽골 투그릭'],
];

export interface TodayRate { cur: string; rate: number; date: string } // date: "12/9"

/** 오늘 환율 (1 cur = rate 원). 실패하면 예외 */
export async function fetchTodayRate(cur: string): Promise<TodayRate> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(cur)}`, { signal: ctl.signal, cache: 'no-store' });
    const j = await r.json();
    const rate = j?.rates?.KRW;
    if (j?.result !== 'success' || typeof rate !== 'number' || !(rate > 0)) throw new Error('no rate');
    const d = new Date((+j.time_last_update_unix || Date.now() / 1000) * 1000);
    return { cur, rate, date: `${d.getMonth() + 1}/${d.getDate()}` };
  } finally {
    clearTimeout(timer);
  }
}
