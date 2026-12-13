import './style.css';

const app = document.querySelector<HTMLDivElement>('#app');

if (!app) {
  throw new Error('Application root element was not found.');
}

app.innerHTML = `
  <main class="shell">
    <header class="topbar">
      <div><p class="eyebrow">AGE OF SAIL TYCOON</p><h1>航運公司</h1></div>
      <span class="season">新世界 · 開發初期</span>
    </header>
    <section class="intro">
      <p class="section-label">PROJECT FOUNDATION</p>
      <h2>建立你的航運帝國</h2>
      <p>以世界航線、旅客運輸、貨物運輸與商會競爭為核心的全新經營模擬遊戲。</p>
      <div class="status-row"><span class="status-dot"></span>模擬核心架構建立中</div>
    </section>
    <section class="principles">
      <article><span>01</span><h3>世界地圖</h3><p>船隻、城市與航線將在同一張地圖上運作。</p></article>
      <article><span>02</span><h3>航運經濟</h3><p>旅客與貨物共用船舶容量，收入由實際運量計算。</p></article>
      <article><span>03</span><h3>商會競爭</h3><p>電腦商會與玩家遵守相同規則，每季公布營運報告。</p></article>
    </section>
    <footer>此為全新專案起始畫面，尚未載入舊遊戲素材。</footer>
  </main>
`;
