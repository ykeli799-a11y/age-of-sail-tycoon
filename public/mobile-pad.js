(function () {
  const style = document.createElement('style');
  style.textContent = `
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #000 !important;
      overflow: hidden !important;
      width: 100vw !important;
      height: 100dvh !important;
      min-width: 0 !important;
      position: relative !important;
    }
    body > div:not(:first-child):not(#mobile-gamepad) { display: none !important; }
    body > div:first-child {
      padding: 0 !important;
      margin: 0 !important;
      width: 100vw !important;
      height: 100dvh !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      background: #000 !important;
    }
    #game {
      width: 1640px !important;
      height: 800px !important;
      flex-shrink: 0 !important;
      transform-origin: center center !important;
    }
    /* Keep cancel/confirm (exit/input) available inside buildings; hide only movement controls. */
    #mobile-gamepad.mobile-controls-hidden .dpad-grid { display: none !important; }
    #mobile-gamepad {
      position: fixed !important;
      bottom: 14px !important;
      left: 165px !important;
      right: 16px !important;
      z-index: 2147483647 !important;
      display: flex !important;
      justify-content: space-between !important;
      align-items: flex-end !important;
      pointer-events: none !important;
      user-select: none !important;
      -webkit-user-select: none !important;
    }
    .dpad-grid { display: grid; grid-template-columns: repeat(3, 44px); grid-template-rows: repeat(3, 44px); gap: 4px; pointer-events: auto; touch-action: none; }
    .pad-btn { background: rgba(30, 41, 59, 0.38); border: 1.5px solid rgba(255, 255, 255, 0.45); color: rgba(255, 255, 255, 0.9); font-size: 17px; border-radius: 10px; display: flex; align-items: center; justify-content: center; }
    .pad-btn:active, .pad-btn.active { background: rgba(59, 130, 246, 0.85); transform: scale(0.94); }
    .action-group { display: flex; gap: 10px; align-items: center; pointer-events: auto; touch-action: none; }
    .action-btn { width: 58px; height: 58px; border-radius: 50%; border: 1.5px solid rgba(255, 255, 255, 0.55); color: white; font-size: 12px; font-weight: bold; line-height: 1.2; }
    .btn-confirm { background: rgba(16, 185, 129, 0.48); }
    .btn-confirm:active { background: rgba(5, 150, 105, 0.9); transform: scale(0.92); }
    .btn-cancel { width: 48px; height: 48px; background: rgba(239, 68, 68, 0.48); }
    .btn-cancel:active { background: rgba(220, 38, 38, 0.9); transform: scale(0.92); }
    #btn-fs {
      position: fixed !important;
      top: 8px !important;
      left: 50% !important;
      transform: translateX(-50%) !important;
      z-index: 2147483647 !important;
      background: rgba(15, 23, 42, 0.55);
      border: 1px solid rgba(255,255,255,0.45);
      color: #fff;
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 11px;
      pointer-events: auto !important;
    }
    #btn-save {
      position: fixed !important;
      top: 8px !important;
      right: 8px !important;
      z-index: 2147483647 !important;
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(255,255,255,0.45);
      color: #fff;
      padding: 6px 12px;
      border-radius: 20px;
      font-size: 12px;
      pointer-events: auto !important;
    }
  `;
  document.head.appendChild(style);

  const fitGameScreen = () => {
    const g = document.getElementById('game');
    if (!g) return;
    const w = document.documentElement.clientWidth || window.innerWidth;
    const h = document.documentElement.clientHeight || window.innerHeight;
    g.style.transform = `scale(${Math.min(w / 1640, h / 800)})`;
  };
  fitGameScreen();
  setInterval(fitGameScreen, 500);

  const fsBtn = document.createElement('button');
  fsBtn.id = 'btn-fs';
  fsBtn.textContent = '⛶ 點此全螢幕';
  document.documentElement.appendChild(fsBtn);

  const saveBtn = document.createElement('button');
  saveBtn.id = 'btn-save';
  saveBtn.textContent = '存檔';
  document.documentElement.appendChild(saveBtn);

  saveBtn.addEventListener('click', () => {
    saveBtn.textContent = '存檔中…';
    window.dispatchEvent(new Event('game:save'));
  });
  window.addEventListener('game:save-result', (event) => {
    const saved = Boolean(event.detail && event.detail.saved);
    saveBtn.textContent = saved ? '已存檔' : '存檔失敗';
    window.setTimeout(() => {
      saveBtn.textContent = '存檔';
    }, 1800);
  });

  fsBtn.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
        fsBtn.style.display = 'none';
        setTimeout(fitGameScreen, 200);
      }).catch(() => {});
    }
  });

  const pad = document.createElement('div');
  pad.id = 'mobile-gamepad';
  pad.innerHTML = `
    <div class="dpad-grid">
      <button class="pad-btn" data-keys="w,a">↖</button><button class="pad-btn" data-keys="w">▲</button><button class="pad-btn" data-keys="w,d">↗</button>
      <button class="pad-btn" data-keys="a">◀</button><div></div><button class="pad-btn" data-keys="d">▶</button>
      <button class="pad-btn" data-keys="s,a">↙</button><button class="pad-btn" data-keys="s">▼</button><button class="pad-btn" data-keys="s,d">↘</button>
    </div>
    <div class="action-group">
      <button class="action-btn btn-cancel" id="btn-cancel">取消<br>(Esc)</button>
      <button class="action-btn btn-confirm" id="btn-interact">確認<br>/進港</button>
    </div>
  `;
  document.documentElement.appendChild(pad);

  // The on-screen movement buttons are only useful on the world/port view.
  // Hide them while a building interface (including the trade market) is open
  // so they cannot cover purchase, sale, or dispatch controls.
  const syncPadVisibility = () => {
    const buildingOpen = Boolean(
      document.querySelector('#game [data-test="building"]'),
    );
    pad.classList.toggle('mobile-controls-hidden', buildingOpen);
  };

  const gameRoot = document.getElementById('game');
  if (gameRoot) {
    const buildingObserver = new MutationObserver(syncPadVisibility);
    buildingObserver.observe(gameRoot, {
      childList: true,
      subtree: true,
    });
  }
  syncPadVisibility();

  const sendKey = (t, k) => {
    document.dispatchEvent(new KeyboardEvent(t, { key: k, bubbles: true }));
    window.dispatchEvent(new KeyboardEvent(t, { key: k, bubbles: true }));
  };
  pad.querySelectorAll('.pad-btn').forEach((b) => {
    const ks = b.getAttribute('data-keys').split(',');
    const on = (e) => { e.preventDefault(); b.classList.add('active'); ks.forEach((k) => sendKey('keydown', k)); };
    const off = (e) => { e.preventDefault(); b.classList.remove('active'); ks.forEach((k) => sendKey('keyup', k)); };
    b.addEventListener('touchstart', on, { passive: false });
    b.addEventListener('touchend', off, { passive: false });
    b.addEventListener('touchcancel', off, { passive: false });
  });
  const bind = (id, k) => {
    document.getElementById(id).addEventListener('touchstart', (e) => {
      e.preventDefault(); sendKey('keydown', k); setTimeout(() => sendKey('keyup', k), 60);
    }, { passive: false });
  };
  bind('btn-interact', 'e');
  bind('btn-cancel', 'Escape');
})();
