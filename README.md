# 大航海時代 II（Uncharted Waters: New Horizons）

這是《大航海時代 II》的網頁重製專案，使用網頁技術製作，目標是在瀏覽器中執行。

> 本專案是個人研究與重製作品，並非完整還原原版遊戲。遊戲功能仍在持續開發中。

## 遊戲內容

- 可在世界地圖上航行。
- 可進入 130 個港口並在港口城鎮中移動。
- 船速計算會考慮原作中的多項航行因素。
- 包含港口建築、船隊、船員、道具、任務與部分港口服務。
- 支援瀏覽器遊玩；此分支另加入手機觸控操作介面。

## 線上遊玩

[開啟繁體中文版遊戲](https://ykeli799-a11y.github.io/uncharted-waters-2/)

## 操作方式

- WASD：移動。
- E／Enter／滑鼠右鍵：確認、選擇、互動。
- Esc／滑鼠左鍵：取消、離開。
- 手機：使用畫面上的方向鍵、確認與取消按鈕。

## 技術架構

專案分成兩個主要部分：

- **遊戲本體**：使用 HTML Canvas 繪製畫面。
- **介面**：使用 React 建立遊戲選單與資訊面板。

遊戲主迴圈讀取狀態與輸入，並更新 Canvas。遊戲操作會透過 actions 更新狀態，再同步更新介面。

主要技術：

- TypeScript
- React
- Vite
- HTML5 Canvas
- Vitest／Playwright 測試

## 專案結構

- `src/game/`：港口與世界地圖的遊戲邏輯。
- `src/interface/`：遊戲介面、建築、任務與訊息框。
- `src/data/`：港口、船隻、道具、人物等遊戲資料。
- `src/state/`：遊戲狀態與操作。
- `src/i18n/zhHant.ts`：繁體中文翻譯字典。
- `public/mobile-pad.js`：手機觸控操作介面。

## 開發指令

```bash
pnpm install
pnpm start
pnpm typecheck
pnpm test
pnpm build
```

## 原始專案

本分支以 Johan Li 的開源專案為基礎修改：

https://github.com/JohanLi/uncharted-waters-2

## 授權

本專案沿用原始專案的 MIT License。