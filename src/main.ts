import './style.css';
import { worldPorts, type WorldPort } from './data/ports';
import { mountWorldMap, type WorldMapController } from './game/worldMap';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Application root element was not found.');

app.innerHTML = `
  <main class="game-shell">
    <header class="topbar">
      <div><p class="eyebrow">AGE OF SAIL TYCOON</p><h1>航運世界</h1></div>
      <div class="top-stats"><span id="world-date">1522年 第一季 第1日</span><span id="world-state" class="state-running">世界運轉中</span></div>
    </header>
    <section class="world-heading">
      <div><p class="section-label">WORLD OPERATIONS</p><h2>世界航運總覽</h2></div>
      <button id="resume-world" class="primary-button" hidden>恢復世界運轉</button>
    </section>
    <section class="map-frame">
      <canvas id="world-map" aria-label="世界地圖，可點選城市查看資料"></canvas>
      <aside id="port-card" class="map-info-card">
        <div class="panel-kicker">SELECTED PORT</div>
        <h3 id="port-name">里斯本</h3>
        <p id="port-country">葡萄牙 · 歐洲</p>
        <div class="port-stats">
          <div><span>商業度</span><strong id="port-economy">—</strong></div>
          <div><span>工業度</span><strong id="port-industry">—</strong></div>
          <div><span>勢力控制</span><strong id="port-allegiance">—</strong></div>
        </div>
        <p class="hint">選取城市時世界會暫停，查看完畢後按「恢復世界運轉」。</p>
      </aside>
    </section>
    <section class="world-legend">
      <span><i class="port-dot"></i>港口</span>
      <span><i class="ship-dot"></i>自動航運系統建置中</span>
      <span id="world-clock-label">半即時世界</span>
    </section>
    <div class="news-ticker"><span>世界快訊</span><p id="world-news">世界航運模擬正在啟動。</p></div>
    <footer>沿用原始世界地圖、130 個港口座標與城市資料。船隊將改為公司自動營運，不再使用固定三船編組或船隻資訊框。</footer>
  </main>
`;

const mapCanvas = document.querySelector<HTMLCanvasElement>('#world-map');
const resumeButton = document.querySelector<HTMLButtonElement>('#resume-world');
const worldDate = document.querySelector<HTMLSpanElement>('#world-date');
const worldState = document.querySelector<HTMLSpanElement>('#world-state');
if (!mapCanvas || !resumeButton || !worldDate || !worldState) {
  throw new Error('World map interface is incomplete.');
}

const setPortDetails = (port: WorldPort): void => {
  document.querySelector('#port-name')!.textContent = port.displayName;
  document.querySelector('#port-country')!.textContent = `${port.regionName} · 原版港口資料`;
  document.querySelector('#port-economy')!.textContent = String(port.economy);
  document.querySelector('#port-allegiance')!.textContent = `${Math.max(...port.allegiance)}%`;
  document.querySelector('#port-industry')!.textContent = String(port.industry);
};

const updateClock = (dateLabel: string, paused: boolean): void => {
  worldDate.textContent = dateLabel;
  worldState.textContent = paused ? '操作暫停' : '世界運轉中';
  worldState.className = paused ? 'state-paused' : 'state-running';
  resumeButton.hidden = !paused;
};

const mapController: WorldMapController = mountWorldMap(mapCanvas, setPortDetails, updateClock);
const homePort = worldPorts.find((port) => port.id === 'port-1');
if (homePort) setPortDetails(homePort);

resumeButton.addEventListener('click', () => mapController.resume());
window.addEventListener('pagehide', () => mapController.destroy(), { once: true });
