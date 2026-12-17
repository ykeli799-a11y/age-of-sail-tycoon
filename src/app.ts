import Assets from './assets';
import { SAVED_STATE_KEY } from './constants';
import Input from './input';
import renderInterface from './interface/Interface';

import { saveState } from './state/state';
import { updateGeneral } from './state/actionsPort';
import { setDockedFleetPositions } from './state/actionsWorld';

const start = async () => {
  // Complete a pending restart before any initialization or autosave can run.
  if (window.sessionStorage.getItem('restartGame') === '1') {
    window.localStorage.removeItem(SAVED_STATE_KEY);
    window.sessionStorage.removeItem('restartGame');
  }

  await Assets.load();
  Input.setup();

  await renderInterface();

  updateGeneral();
  setDockedFleetPositions();

  // This game is quarter-based: sailing and company operations are resolved
  // only when the player ends a quarter. Do not start the legacy real-time
  // world loop here; the new world-map decision screen renders its own map.
  window.setInterval(saveState, 3000);
  window.addEventListener('pagehide', saveState);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveState();
  });
  window.addEventListener('game:save', () => {
    const saved = saveState();
    window.dispatchEvent(new CustomEvent('game:save-result', { detail: { saved } }));
  });
};

void start().catch((error: unknown) => {
  console.error('Game startup failed:', error);

  // Never leave the player with a silent black screen when an asset or
  // interface initialization fails. Show the exact startup error on mobile.
  const panel = document.createElement('main');
  panel.setAttribute('role', 'alert');
  panel.style.minHeight = '100vh';
  panel.style.boxSizing = 'border-box';
  panel.style.padding = '24px';
  panel.style.background = '#101827';
  panel.style.color = '#f4f6fb';
  panel.style.fontFamily = 'system-ui, sans-serif';

  const heading = document.createElement('h1');
  heading.textContent = '遊戲啟動失敗';
  heading.style.fontSize = '24px';

  const message = document.createElement('pre');
  message.textContent = error instanceof Error ? error.message : String(error);
  message.style.whiteSpace = 'pre-wrap';
  message.style.overflowWrap = 'anywhere';
  message.style.fontSize = '14px';
  message.style.lineHeight = '1.6';

  const hint = document.createElement('p');
  hint.textContent = '請截圖這個畫面，錯誤內容可用來定位問題。重新整理頁面可再次嘗試。';
  hint.style.fontSize = '14px';

  panel.append(heading, message, hint);
  document.body.replaceChildren(panel);
});
