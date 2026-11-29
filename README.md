# SingScope

練唱用的網頁 app：

- **即時音高**：開麥克風唱歌，畫面顯示音名、偏差幾 cents，以及音高曲線。
- **歌曲練唱**：匯入歌曲後，AI 分離出人聲，畫出原唱的音高曲線。你可以邊聽邊唱，唱準的地方會變綠色。
- **升降 key**：整首歌升高或降低 ±12 個半音，速度不變。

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
| `server` | Python API 與 AI 運算 |

## 環境變數

| 名稱 | 作用 |
|---|---|
| `SINGSCOPE_DATA` | 資料存放位置，預設 `server/data` |
| `SINGSCOPE_DEVICE` | 強制 Demucs 使用的裝置，例如 `cuda` |
| `SINGSCOPE_CREPE_MODEL` | `full` 或 `tiny`。預設：有 GPU 用 `full`，只有 CPU 用 `tiny` |
