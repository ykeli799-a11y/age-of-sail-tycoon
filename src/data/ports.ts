import type { Port } from '../domain/models';

export interface WorldPort extends Port {
  longitude: number;
  latitude: number;
  displayName: string;
  country: string;
}

/**
 * Starter port set with independently specified geographic coordinates.
 * Economic indicators are temporary balancing placeholders, not copied game data.
 */
export const worldPorts: WorldPort[] = [
  { id: 'lisbon', name: 'Lisbon', displayName: '里斯本', country: '葡萄牙', regionId: 'europe', longitude: -9.1393, latitude: 38.7223, x: 0, y: 0, population: 180, tourism: 72, industry: 68 },
  { id: 'seville', name: 'Seville', displayName: '塞維亞', country: '西班牙', regionId: 'europe', longitude: -5.9845, latitude: 37.3891, x: 0, y: 0, population: 150, tourism: 64, industry: 74 },
  { id: 'london', name: 'London', displayName: '倫敦', country: '英格蘭', regionId: 'europe', longitude: -0.1276, latitude: 51.5072, x: 0, y: 0, population: 420, tourism: 88, industry: 92 },
  { id: 'amsterdam', name: 'Amsterdam', displayName: '阿姆斯特丹', country: '荷蘭', regionId: 'europe', longitude: 4.9041, latitude: 52.3676, x: 0, y: 0, population: 260, tourism: 82, industry: 90 },
  { id: 'genoa', name: 'Genoa', displayName: '熱那亞', country: '熱那亞共和國', regionId: 'europe', longitude: 8.9463, latitude: 44.4056, x: 0, y: 0, population: 170, tourism: 70, industry: 78 },
  { id: 'istanbul', name: 'Istanbul', displayName: '伊斯坦堡', country: '鄂圖曼帝國', regionId: 'mediterranean', longitude: 28.9784, latitude: 41.0082, x: 0, y: 0, population: 380, tourism: 90, industry: 82 },
  { id: 'alexandria', name: 'Alexandria', displayName: '亞歷山卓', country: '埃及', regionId: 'north-africa', longitude: 29.9187, latitude: 31.2001, x: 0, y: 0, population: 210, tourism: 78, industry: 66 },
  { id: 'cape-town', name: 'Cape Town', displayName: '開普敦', country: '南非', regionId: 'west-africa', longitude: 18.4241, latitude: -33.9249, x: 0, y: 0, population: 65, tourism: 76, industry: 35 },
  { id: 'mombasa', name: 'Mombasa', displayName: '蒙巴薩', country: '東非', regionId: 'east-africa', longitude: 39.6682, latitude: -4.0435, x: 0, y: 0, population: 48, tourism: 68, industry: 30 },
  { id: 'goa', name: 'Goa', displayName: '果阿', country: '印度', regionId: 'india', longitude: 73.8567, latitude: 15.2993, x: 0, y: 0, population: 130, tourism: 74, industry: 58 },
  { id: 'malacca', name: 'Malacca', displayName: '馬六甲', country: '東南亞', regionId: 'southeast-asia', longitude: 102.25, latitude: 2.19, x: 0, y: 0, population: 95, tourism: 80, industry: 62 },
  { id: 'nagasaki', name: 'Nagasaki', displayName: '長崎', country: '日本', regionId: 'far-east', longitude: 129.8737, latitude: 32.7503, x: 0, y: 0, population: 115, tourism: 86, industry: 72 },
  { id: 'havana', name: 'Havana', displayName: '哈瓦那', country: '加勒比海', regionId: 'caribbean', longitude: -82.3666, latitude: 23.1136, x: 0, y: 0, population: 105, tourism: 84, industry: 54 },
  { id: 'veracruz', name: 'Veracruz', displayName: '韋拉克魯斯', country: '新西班牙', regionId: 'new-world', longitude: -96.1342, latitude: 19.1738, x: 0, y: 0, population: 90, tourism: 62, industry: 60 },
  { id: 'rio', name: 'Rio de Janeiro', displayName: '里約熱內盧', country: '葡萄牙殖民地', regionId: 'south-america', longitude: -43.1729, latitude: -22.9068, x: 0, y: 0, population: 125, tourism: 82, industry: 57 },
];
