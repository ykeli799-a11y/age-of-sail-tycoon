# 舊專案來源與授權盤點

盤點對象：`ykeli799-a11y/uncharted-waters-2`（只讀研究；本新專案不會修改該儲存庫）。

## 已確認的技術與資料模組

| 類別 | 舊專案位置 | 可研究用途 | 移植狀態 |
|---|---|---|---|
| 港口資料 | `src/data/portData.ts`、`portExtraData.ts` | 城市名稱、座標、區域及經濟欄位 | 尚未移植 |
| 船舶資料 | `src/data/shipData.ts` | 船型、容量、耐久度、船員、武裝等欄位 | 尚未移植 |
| 航行物理 | `src/game/world/voyagePhysics.ts` | 船型、船員、載重、損傷、風與洋流對速度的影響 | 僅研究規則 |
| 海上路徑 | `src/game/world/seaRoute.ts` | 海上路徑搜尋與航向計算 | 尚未移植 |
| 世界地圖 | `src/game/world/world.ts`、地圖與 tilemap 模組 | 世界地圖繪製、船舶位置與移動呈現 | 尚未移植 |
| 船隊 | `src/game/world/fleets.ts`、`convoys.ts` | 船隊及編隊資料結構 | 尚未移植 |

## 授權注意

舊分支根目錄的 MIT LICENSE 註明 Copyright (c) 2017 Johan Li。這是舊分支的程式碼授權線索，但不能據此推定原作遊戲圖像、音樂、地圖素材或其他第三方內容也能依 MIT 授權使用。

上游目前公開的 README 說明，該儲存庫曾包含部分重製程式碼，但完整 browser remake 因著作權風險而保持私有。因此本專案採取保守流程：

1. 不複製原作 ROM、遊戲圖像、音樂或擷取素材。
2. 程式碼只在確認具體檔案的授權與來源後，才考慮沿用；否則以獨立實作重建功能。
3. 城市名稱、地理座標、船舶規格等資料逐項確認來源與權利狀態。
4. 每項外部素材都記錄來源、授權、署名要求及是否允許修改/再散布。
5. 本專案在盤點完成前不添加整體 LICENSE。

## 已檢視的參考

- 舊分支 `LICENSE`：MIT，Copyright (c) 2017 Johan Li。
- 舊分支 `README.md`：描述其為大航海時代 II 網頁重製分支，並說明沿用原始專案 MIT License。
- 上游目前 README：說明完整 browser remake 因 copyright risk 保持私有。

本文件是工程盤點紀錄，不構成法律意見。
