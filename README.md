# SingScope

練唱用的網頁 app：

- **即時音高**：開麥克風唱歌，畫面顯示音名、偏差幾 cents，以及音高曲線。
- **歌曲練唱**：匯入歌曲（或貼 YouTube 網址）後，AI 分離出人聲，畫出原唱的音高曲線。你可以邊聽邊唱，唱準的地方會變綠色。
- **升降 key**：整首歌升高或降低 ±12 個半音，速度不變。
- **YouTube 插件**：像 Transpose 一樣，直接在 YouTube 上升降 key，側邊欄即時畫出人聲音高曲線。不下載影片、不存聲音。

## 安裝（第一次）

```bash
brew install ffmpeg rubberband
```

```bash
cd server && uv venv --python 3.11 .venv && uv pip install --python .venv/bin/python -r requirements.txt
```

```bash
corepack enable && pnpm install
```

需要 Node 22（見 `.nvmrc`）。pnpm 版本由 `package.json` 的 `packageManager` 固定，`corepack` 會自動使用對的版本。

## 啟動

開兩個終端機分頁：

```bash
cd server && .venv/bin/uvicorn main:app --port 8000
```

```bash
pnpm dev:web
```

打開 http://localhost:5173

### 開啟 YouTube 網址匯入（只限本機自己用）

```bash
cd server && SINGSCOPE_ENABLE_YOUTUBE=1 .venv/bin/uvicorn main:app --port 8000
```

- 網頁會多出一個 YouTube 網址輸入框。匯入的歌跟上傳的歌一樣，可以升降 key、切伴奏、跟唱。
- 伺服器用 yt-dlp 下載音訊，檔案留在 `server/data/`。下載 YouTube 影片違反 YouTube 服務條款，所以這個功能預設關閉，只適合自己在本機用，不要在公開網站開啟。
- 影片最長 10 分鐘。
- YouTube 常常改版。匯入失敗時先更新 yt-dlp：

```bash
cd server && uv pip install --python .venv/bin/python -U "yt-dlp[default,deno]"
```

## YouTube 插件（Chrome / Edge 桌機版）

### 建置與安裝

```bash
pnpm --filter extension build
```

1. 打開 `chrome://extensions`，開啟右上角的「開發人員模式」。
2. 按「載入未封裝項目」，選擇 `extension/.output/chrome-mv3` 資料夾。
3. 如果 YouTube 分頁已經開著，重新整理一次。

開發時可以改用 `pnpm dev:ext`，WXT 會自動開一個載入好插件的 Chrome，改程式會自動重新載入。

### 使用方式

1. 打開一部 YouTube 影片，按工具列的 SingScope 圖示，開啟側邊欄。
2. 按「在這部影片啟用」。如果播放器左上角出現「點一下啟用 SingScope」，按一下。
3. 用「−」「+」升降 key。
4. 側邊欄會邊播邊畫出人聲曲線。同一部影片播第二次時，看得到後面的曲線。
5. 按「開麥克風跟唱」。第一次使用時，按「開啟授權頁」允許麥克風。

### 限制

- 即時分析的是混音（人聲加伴奏），準確度比網站的上傳模式低。
- 第一次播放只能畫到「現在」，看不到下一句。
- 只支援桌機的 Chrome 和 Edge。

### 插件怎麼運作

| 部分 | 檔案 | 說明 |
|---|---|---|
| 接上 YouTube 的聲音 | `extension/entrypoints/youtube.content.ts` | `<video>` → Web Audio → SoundTouch 變調 → 喇叭 |
| 取樣給分析用 | `extension/public/tap-processor.js` | 低通濾波後轉成 16kHz 單聲道，每 0.1 秒送一段 |
| 音高分析 | `extension/lib/analyzer.ts`、`extension/lib/crepe.ts` | 在側邊欄用 ONNX Runtime Web 跑 CREPE tiny |
| 曲線快取 | `extension/lib/curveCache.ts` | `chrome.storage.local`，用影片 ID 存，只存音高數字 |
| YouTube 選擇器 | `extension/lib/youtubeDom.ts` | YouTube 改版時只要改這個檔案 |

CREPE 的 ONNX 模型由 `server/scripts/export_crepe_onnx.py` 從 torchcrepe 匯出，腳本會比對 ONNX 和 PyTorch 的結果。

升降 key 用 SoundTouch（MPL-2.0），不用 Rubber Band（GPL），因為插件會散布給使用者。

## 架構

| 部分 | 技術 |
|---|---|
| 前端 | React + Vite + TypeScript、React Query、pitchy（麥克風音高偵測）、pnpm workspace |
| API | FastAPI（`server/main.py`） |
| 人聲分離 | Demucs `htdemucs`（`server/worker/separate.py`） |
| 人聲音高 | CREPE（`server/worker/pitch.py`），Apple Silicon 會用 GPU（MPS） |
| 升降 key | Rubber Band R3 引擎，保留共振峰（`server/worker/transpose.py`） |

`server/worker/` 不含任何網頁程式碼，之後可以整包搬到雲端 GPU（例如 Modal）。
檔案讀寫都在 `server/storage.py`，之後可以換成 Cloudflare R2 或 S3。

## 處理速度（Apple Silicon 參考值）

- 人聲分離：約為歌曲長度的 1 倍（CPU）。Demucs 在 MPS 上會失敗，所以 Mac 固定用 CPU。
- 音高分析：約為歌曲長度的 1/4（MPS）。
- 升降 key：第一次產生約幾秒，之後會快取。

## 測試

```bash
pnpm test
```

這會跑前端的 Vitest 和後端的 pytest。

## 專案結構

| 資料夾 | 內容 |
|---|---|
| `packages/core` | 網站和插件共用：音高圖、音名換算、麥克風音高偵測 |
| `web` | 網站 |
| `extension` | YouTube 插件（WXT + React） |
| `server` | Python API 與 AI 運算 |

## 環境變數

| 名稱 | 作用 |
|---|---|
| `SINGSCOPE_DATA` | 資料存放位置，預設 `server/data` |
| `SINGSCOPE_DEVICE` | 強制 Demucs 使用的裝置，例如 `cuda` |
| `SINGSCOPE_ENABLE_YOUTUBE` | 設成 `1` 開啟 YouTube 網址匯入，預設關閉 |
| `SINGSCOPE_CREPE_MODEL` | `full` 或 `tiny`。預設：有 GPU 用 `full`，只有 CPU 用 `tiny` |
