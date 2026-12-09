// 시작 화면의 인기 도시 목록 (구글 검색 API를 쓰지 않으므로 중심 좌표를 직접 넣어 둔다)
// cur: 그 도시의 현지 통화 (가계부에서 자동으로 쓴다)

export interface City { name: string; lat: number; lng: number; cur: string }

export const CITIES: City[] = [
  { name: '타이베이', lat: 25.0418, lng: 121.5360, cur: 'TWD' },
  { name: '가오슝', lat: 22.6273, lng: 120.3014, cur: 'TWD' },
  { name: '오사카', lat: 34.6937, lng: 135.5023, cur: 'JPY' },
  { name: '도쿄', lat: 35.6812, lng: 139.7671, cur: 'JPY' },
  { name: '교토', lat: 35.0116, lng: 135.7681, cur: 'JPY' },
  { name: '후쿠오카', lat: 33.5902, lng: 130.4017, cur: 'JPY' },
  { name: '삿포로', lat: 43.0618, lng: 141.3545, cur: 'JPY' },
  { name: '오키나와', lat: 26.2124, lng: 127.6809, cur: 'JPY' },
  { name: '홍콩', lat: 22.2930, lng: 114.1694, cur: 'HKD' },
  { name: '마카오', lat: 22.1987, lng: 113.5439, cur: 'MOP' },
  { name: '상하이', lat: 31.2304, lng: 121.4737, cur: 'CNY' },
  { name: '방콕', lat: 13.7563, lng: 100.5018, cur: 'THB' },
  { name: '치앙마이', lat: 18.7883, lng: 98.9853, cur: 'THB' },
  { name: '다낭', lat: 16.0544, lng: 108.2022, cur: 'VND' },
  { name: '나트랑', lat: 12.2388, lng: 109.1967, cur: 'VND' },
  { name: '하노이', lat: 21.0285, lng: 105.8542, cur: 'VND' },
  { name: '호치민', lat: 10.7769, lng: 106.7009, cur: 'VND' },
  { name: '세부', lat: 10.3157, lng: 123.8854, cur: 'PHP' },
  { name: '싱가포르', lat: 1.2903, lng: 103.8520, cur: 'SGD' },
  { name: '발리', lat: -8.6500, lng: 115.2000, cur: 'IDR' },
  { name: '괌', lat: 13.5139, lng: 144.8050, cur: 'USD' },
  { name: '파리', lat: 48.8566, lng: 2.3522, cur: 'EUR' },
  { name: '런던', lat: 51.5074, lng: -0.1278, cur: 'GBP' },
  { name: '로마', lat: 41.9028, lng: 12.4964, cur: 'EUR' },
];

/** 여행지 이름 → 현지 통화. 목록에 없는 곳(직접 입력)은 미국 달러로 두고 가계부에서 바꾼다 */
export const curForDest = (name?: string) => CITIES.find(c => c.name === name)?.cur ?? 'USD';
