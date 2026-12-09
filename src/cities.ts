// 시작 화면의 인기 도시 목록 (구글 검색 API를 쓰지 않으므로 중심 좌표를 직접 넣어 둔다)

export interface City { name: string; lat: number; lng: number }

export const CITIES: City[] = [
  { name: '타이베이', lat: 25.0418, lng: 121.5360 },
  { name: '가오슝', lat: 22.6273, lng: 120.3014 },
  { name: '오사카', lat: 34.6937, lng: 135.5023 },
  { name: '도쿄', lat: 35.6812, lng: 139.7671 },
  { name: '교토', lat: 35.0116, lng: 135.7681 },
  { name: '후쿠오카', lat: 33.5902, lng: 130.4017 },
  { name: '삿포로', lat: 43.0618, lng: 141.3545 },
  { name: '오키나와', lat: 26.2124, lng: 127.6809 },
  { name: '홍콩', lat: 22.2930, lng: 114.1694 },
  { name: '마카오', lat: 22.1987, lng: 113.5439 },
  { name: '상하이', lat: 31.2304, lng: 121.4737 },
  { name: '방콕', lat: 13.7563, lng: 100.5018 },
  { name: '치앙마이', lat: 18.7883, lng: 98.9853 },
  { name: '다낭', lat: 16.0544, lng: 108.2022 },
  { name: '나트랑', lat: 12.2388, lng: 109.1967 },
  { name: '하노이', lat: 21.0285, lng: 105.8542 },
  { name: '호치민', lat: 10.7769, lng: 106.7009 },
  { name: '세부', lat: 10.3157, lng: 123.8854 },
  { name: '싱가포르', lat: 1.2903, lng: 103.8520 },
  { name: '발리', lat: -8.6500, lng: 115.2000 },
  { name: '괌', lat: 13.5139, lng: 144.8050 },
  { name: '파리', lat: 48.8566, lng: 2.3522 },
  { name: '런던', lat: 51.5074, lng: -0.1278 },
  { name: '로마', lat: 41.9028, lng: 12.4964 },
];
