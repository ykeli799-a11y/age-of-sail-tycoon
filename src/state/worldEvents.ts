import { regularPorts } from '../data/portData';
import { t } from '../i18n/zhHant';
import { getPassengerRouteDistance } from './passengerRoutes';
import state from './state';
import type { WorldEvent, WorldEventType, WorldNewsItem } from './state';

const categories = ['飲食', '糧食', '紡織', '香料', '奢侈品', '礦產'];
const regionNames: Record<string, string> = {
  '1': '歐洲',
  '2': '新大陸',
  '3': '西非',
  '4': '東非',
  '5': '中東',
  '6': '印度',
  '7': '東南亞',
  '8': '遠東',
};

const randomItem = <T,>(items: T[]): T =>
  items[Math.floor(Math.random() * items.length)];

const makeNews = (
  day: number,
  headline: string,
  detail: string,
  severity: WorldNewsItem['severity'],
): WorldNewsItem => ({
  id: `news-${day}-${Math.floor(Math.random() * 1000000)}`,
  day,
  headline,
  detail,
  severity,
});

export const getRegionalEventPortIds = (): string[] =>
  regularPorts.flatMap((_, index) => {
    const portId = String(index + 1);
    return portId === '1' || getPassengerRouteDistance('1', portId) !== undefined
      ? [portId]
      : [];
  });

const createEvent = (day: number): WorldEvent => {
  const eligiblePortIds = getRegionalEventPortIds();
  const portId = randomItem(eligiblePortIds);
  const port = regularPorts[Number(portId) - 1];
  const regionId = port.regionId;
  const roll = Math.random();
  let type: WorldEventType;
  let title: string;
  let description: string;
  let scope: WorldEvent['scope'] = 'city';
  let category: string | undefined;
  let duration = 10;
  let priceMultiplier = 1;
  let stockMultiplier = 1;

  if (roll < 0.2) {
    type = 'festival';
    title = '城市盛大節慶';
    description = `${t(port.name)}舉辦大型節慶，旅客與居民消費增加，當地市場需求上升。`;
    duration = 7;
    priceMultiplier = 1.18;
    stockMultiplier = 0.82;
  } else if (roll < 0.35) {
    type = 'fashion';
    scope = 'region';
    category = randomItem(categories);
    title = '流行風潮席捲各地';
    description = `${regionNames[regionId] || '周邊地區'}掀起${category}熱潮，相關商品需求大增。`;
    duration = 24;
    priceMultiplier = 1.32;
    stockMultiplier = 0.9;
  } else if (roll < 0.5) {
    type = 'disease';
    title = '疫病蔓延';
    description = `${t(port.name)}傳出疫病，居民活動與生產受阻，糧食及飲用品供應緊縮。`;
    duration = 18;
    priceMultiplier = 1.38;
    stockMultiplier = 0.55;
    category = '飲食';
  } else if (roll < 0.63) {
    type = 'war';
    scope = 'region';
    title = '地區爆發戰事';
    description = `${regionNames[regionId] || '周邊地區'}局勢惡化，商路受阻，當地商品供應減少。`;
    duration = 35;
    priceMultiplier = 1.3;
    stockMultiplier = 0.58;
  } else if (roll < 0.76) {
    type = 'storm';
    scope = 'region';
    title = '猛烈風暴警報';
    description = `${regionNames[regionId] || '周邊海域'}出現猛烈風暴，港口補給與沿岸貿易受到影響。`;
    duration = 6;
    priceMultiplier = 1.12;
    stockMultiplier = 0.72;
  } else if (roll < 0.88) {
    type = 'pirates';
    scope = 'region';
    title = '海盜出沒警報';
    description = `${regionNames[regionId] || '周邊海域'}傳出海盜襲擊商船的消息，武裝較弱的船隻可能遭到掠奪。`;
    duration = 12;
    priceMultiplier = 1.2;
    stockMultiplier = 0.78;
  } else {
    type = 'seaMonster';
    scope = 'region';
    title = '海妖目擊傳聞';
    description = `有船員聲稱在${regionNames[regionId] || '附近海域'}目擊海妖，商旅開始避開相關航線，傳聞可能引發更多目擊事件。`;
    duration = 14;
    priceMultiplier = 1.06;
    stockMultiplier = 0.96;
  }

  const event: WorldEvent = {
    id: `event-${day}-${Math.floor(Math.random() * 1000000)}`,
    type,
    title,
    description,
    scope,
    ...(scope === 'city' ? { portId } : { regionId }),
    ...(category ? { category } : {}),
    startedDay: day,
    endsDay: day + duration,
    priceMultiplier,
    stockMultiplier,
  };
  return event;
};

export const getActiveWorldEvents = (portId?: string): WorldEvent[] => {
  const day = Math.floor(state.timePassed / 1440);
  return state.worldEvents.filter((event) => {
    if (event.endsDay <= day) return false;
    if (!portId) return true;
    const port = regularPorts[Number(portId) - 1];
    if (!port) return false;
    return event.scope === 'city'
      ? event.portId === portId
      : event.regionId === port.regionId;
  });
};

export const getWorldEventPriceMultiplier = (portId: string, category: string): number =>
  getActiveWorldEvents(portId).reduce(
    (factor, event) =>
      !event.category || event.category === category
        ? factor * event.priceMultiplier
        : factor,
    1,
  );

export const getWorldEventStockMultiplier = (portId: string): number =>
  getActiveWorldEvents(portId).reduce(
    (factor, event) => factor * event.stockMultiplier,
    1,
  );

export const advanceWorldEvents = (): void => {
  const day = Math.floor(state.timePassed / 1440);
  const expired = state.worldEvents.filter((event) => event.endsDay <= day);
  expired.forEach((event) => {
    state.worldNews.unshift(makeNews(
      day,
      `${event.title}結束`,
      `${event.description}事件影響逐漸消退。`,
      'info',
    ));
  });
  state.worldEvents = state.worldEvents.filter((event) => event.endsDay > day);

  // New world events are considered every ten in-game days.
  if (day > 0 && day % 10 === 0 && Math.random() < 0.72 && state.worldEvents.length < 5) {
    const event = createEvent(day);
    state.worldEvents.unshift(event);
    const severity: WorldNewsItem['severity'] =
      event.type === 'festival' || event.type === 'fashion'
        ? 'good'
        : event.type === 'war' || event.type === 'disease'
          ? 'danger'
          : 'warning';
    state.worldNews.unshift(makeNews(day, event.title, event.description, severity));
  }

  state.worldEvents = state.worldEvents.slice(0, 12);
  state.worldNews = state.worldNews.slice(0, 30);
};
