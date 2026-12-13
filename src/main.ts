import './style.css';
import { worldPorts, type WorldPort } from './data/ports';
import { mountWorldMap, type WorldMapController } from './game/worldMap';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Application root element was not found.');

app.innerHTML = `
  <main class="game-shell">
    <header class="topbar">
      <div><p class="eyebrow">AGE OF SAIL TYCOON</p><h1>航運公司</h1></div>
      <div class="top-stats"><span>第一季 · 1492</span><span>資金 50,000</span></div>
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
      <p id="voyage-status">測試船「海燕號」：里斯本 → 倫敦</p>
    </section>
    <section class="lower-panels">
      <article class="port-panel">
        <div class="panel-kicker">PORT INFORMATION</div>
        <h3 id="port-name">里斯本</h3>
        <p id="port-country">葡萄牙 · 歐洲</p>
        <div class="port-stats">
          <div><span>人口指數</span><strong id="port-population">180</strong></div>
          <div><span>觀光吸引力</span><strong id="port-tourism">72</strong></div>
          <div><span>工業指數</span><strong id="port-industry">68</strong></div>
        </div>
        <p class="hint">點擊地圖上的港口，可查看該城市資料。</p>
      </article>
      <article class="fleet-panel">
        <div class="panel-kicker">ACTIVE FLEET</div>
        <h3>直營船隊</h3>
        <div class="ship-row"><span class="ship-token">船</span><div><strong>海燕號</strong><small>商用帆船 · 測試航線</small></div><b>航行中</b></div>
        <div class="ship-route">里斯本 <span>⟶</span> 倫敦</div>
        <p class="hint">下一階段會加入船舶載客、載貨、耐久度與實際航速。</p>
      </article>
    </section>
    <div class="news-ticker"><span>世界快訊</span><p>航運公司正在建立世界港口網絡。各地商會即將加入競爭。</p></div>
    <footer>世界地圖為獨立繪製的示意原型；城市座標為地理位置，經濟數值目前僅供測試。</footer>
  </main>
`;

const mapCanvas = document.querySelector<HTMLCanvasElement>('#world-map');
const startButton = document.querySelector<HTMLButtonElement>('#start-voyage');
const pauseButton = document.querySelector<HTMLButtonElement>('#pause-voyage');
const replayButton = document.querySelector<HTMLButtonElement>('#replay-voyage');
const statusText = document.querySelector<HTMLParagraphElement>('#voyage-status');

if (!mapCanvas || !startButton || !pauseButton || !replayButton || !statusText) {
  throw new Error('World map interface is incomplete.');
}

const setPortDetails = (port: WorldPort): void => {
  document.querySelector('#port-name')!.textContent = port.displayName;
  document.querySelector('#port-country')!.textContent = `${port.country} · ${port.regionId}`;
  document.querySelector('#port-population')!.textContent = String(port.population);
  document.querySelector('#port-tourism')!.textContent = String(port.tourism);
  document.querySelector('#port-industry')!.textContent = String(port.industry);
};

const mapController: WorldMapController = mountWorldMap(mapCanvas, setPortDetails);
const homePort = worldPorts.find((port) => port.id === 'lisbon');
if (homePort) setPortDetails(homePort);

startButton.addEventListener('click', () => {
  mapController.startVoyage();
  statusText.textContent = '海燕號正在依測試航線前往倫敦。';
});
pauseButton.addEventListener('click', () => {
  mapController.pauseVoyage();
  statusText.textContent = '航行已暫停。';
});
replayButton.addEventListener('click', () => {
  mapController.replayVoyage();
  statusText.textContent = '航程已重設：里斯本 → 倫敦。';
});

window.addEventListener('pagehide', () => mapController.destroy(), { once: true });
