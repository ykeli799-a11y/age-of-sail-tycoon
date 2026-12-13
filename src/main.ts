import './style.css';
import { worldPorts, type WorldPort } from './data/ports';
import { mountWorldMap, type FleetStatusRow, type WorldMapController } from './game/worldMap';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Application root element was not found.');

app.innerHTML = `
  <main class="game-shell">
    <header class="topbar">
      <div><p class="eyebrow">AGE OF SAIL TYCOON</p><h1>航運公司</h1></div>
      <div class="top-stats"><span>第一季 · 1522</span><span>資金 50,000</span></div>
    </header>
    <section class="world-heading">
      <div><p class="section-label">WORLD OPERATIONS</p><h2>世界航路圖</h2></div>
      <span class="live-status"><i></i>航運模擬原型</span>
    </section>
    <section class="map-frame">
      <canvas id="world-map" aria-label="可點選港口的世界航路地圖"></canvas>
    </section>
    <section class="map-controls">
      <div class="voyage-actions">
        <button id="start-voyage" class="primary-button">開始航行</button>
        <button id="pause-voyage" class="secondary-button">暫停</button>
        <button id="replay-voyage" class="secondary-button">重播航程</button>
      </div>
      <p id="voyage-status">示範船：里斯本 → 倫敦</p>
    </section>
    <section class="lower-panels">
      <article class="port-panel">
        <div class="panel-kicker">PORT INFORMATION</div>
        <h3 id="port-name">里斯本</h3>
        <p id="port-country">葡萄牙 · 歐洲</p>
        <div class="port-stats">
          <div><span>商業度</span><strong id="port-economy">780</strong></div>
          <div><span>工業度</span><strong id="port-industry">770</strong></div>
          <div><span>勢力控制</span><strong id="port-allegiance">100%</strong></div>
        </div>
        <p class="hint">點擊地圖上的港口，可查看該城市資料。</p>
      </article>
      <article class="fleet-panel">
        <div class="panel-kicker">ACTIVE FLEET</div>
        <h3>直營船隊</h3>
        <div class="ship-row"><span class="ship-token">船</span><div><strong>海燕號</strong><small>商用帆船 · 測試航線</small></div><b>航行中</b></div>
        <div class="ship-route">里斯本 <span>⟶</span> 倫敦</div>
        <p class="hint">示範航速已受船型、船員、載重、耐久度、風向與洋流影響；完整船隊系統仍待接入。</p>
      </article>
    </section>
    <div class="news-ticker"><span>世界快訊</span><p>航運公司正在建立世界港口網絡。各地商會即將加入競爭。</p></div>
    <footer>世界地圖取自原始地圖圖塊與地圖資料；港口座標、商業度、工業度及勢力資料沿用原始開源資料。</footer>
  </main>
`;

const mapCanvas = document.querySelector<HTMLCanvasElement>('#world-map');
const startButton = document.querySelector<HTMLButtonElement>('#start-voyage');
const pauseButton = document.querySelector<HTMLButtonElement>('#pause-voyage');
const replayButton = document.querySelector<HTMLButtonElement>('#replay-voyage');
const statusText = document.querySelector<HTMLParagraphElement>('#voyage-status');
const fleetList = document.querySelector<HTMLDivElement>('#fleet-list');

if (!mapCanvas || !startButton || !pauseButton || !replayButton || !statusText || !fleetList) {
  throw new Error('World map interface is incomplete.');
}

const setPortDetails = (port: WorldPort): void => {
  document.querySelector('#port-name')!.textContent = port.displayName;
  document.querySelector('#port-country')!.textContent = `${port.regionName} · 原版港口資料`;
  document.querySelector('#port-economy')!.textContent = String(port.economy);
  document.querySelector('#port-allegiance')!.textContent = `${Math.max(...port.allegiance)}%`;
  document.querySelector('#port-industry')!.textContent = String(port.industry);
};

const renderFleet = (rows: FleetStatusRow[]): void => {
  fleetList!.innerHTML = rows.map((ship) => `
    <div class="fleet-vessel">
      <div class="fleet-vessel-top">
        <strong>${ship.name}</strong>
        <span class="fleet-status status-${ship.status === '航行中' ? 'moving' : ship.status === '已抵達' ? 'arrived' : ship.status === '航線失敗' ? 'failed' : 'idle'}">${ship.status}</span>
      </div>
      <div class="fleet-model">${ship.modelName}</div>
      <div class="fleet-route">${ship.routeLabel}</div>
      <div class="fleet-meta">容量 ${ship.capacity} · 船員 ${ship.crew} · 航程 ${ship.progress}%</div>
      <div class="fleet-progress"><i style="width:${ship.progress}%"></i></div>
    </div>
  `).join('');
};

const mapController: WorldMapController = mountWorldMap(mapCanvas, setPortDetails, renderFleet);
const homePort = worldPorts.find((port) => port.id === 'port-1');
if (homePort) setPortDetails(homePort);

startButton.addEventListener('click', () => {
  mapController.startVoyage();
  statusText.textContent = '三艘直營船已出航，依各自航線前進。';
});
pauseButton.addEventListener('click', () => {
  mapController.pauseVoyage();
  statusText.textContent = '航行已暫停。';
});
replayButton.addEventListener('click', () => {
  mapController.replayVoyage();
  statusText.textContent = '三艘直營船已返回各自航線起點。';
});

window.addEventListener('pagehide', () => mapController.destroy(), { once: true });
