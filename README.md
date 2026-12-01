# 👾 Pyxel Studio (ピクセルスタジオ)

> **生成AI × 高機能ドット絵エディタ × PSGレトロ音響合成を統合した、フルスタック・ピクセルアート制作スタジオ**  
> レトロゲームエンジン [Pyxel](https://github.com/kitao/pyxel) の公式16色仕様に完全準拠しつつ、**8×8〜64×64 Hi-Bit** のドット絵制作・ローカル画像からのリアルタイム減色＆下絵トレース・4フレームアニメーション・PSG効果音生成・各種ゲーム／SNSアバター形式への書き出しをブラウザ上で完結できます。

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.x-646CFF?logo=vite&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python%203.11-009688?logo=fastapi&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini%20API-Multi--Model%20Fallback-8E75B2?logo=googlegemini&logoColor=white)

---

## 🎯 開発背景とコンセプト

レトロゲーム開発やアイコン制作において、「アイデア出し（AI生成）」「細部の手描き修正（ドット絵エディタ）」「既存画像のドット化」「効果音（PSG）作成」「エンジン向けリソース書き出し」は通常すべて別々のツールを行き来する必要があります。

**Pyxel Studio** はこれらを一気通貫の Web アプリケーションとして統合し、以下の体験を目指して設計・実装しました。

- **AI × 手仕事のハイブリッド制作**: 自然言語やローカル画像からベースを数秒で起こし、ズーム＆パン付きエディタで1ドット単位の仕上げが可能。
- **外部APIに依存しすぎない堅牢性**: 生成AIの混雑（503）や無料枠上限（429）・遅延に対しても、多段モデルフォールバックおよびローカルプロシージャルエンジンへの自動切替により、アプリが停止せず常に制作を継続可能。
- **ゼロ遅延のクライアントサイド画像処理**: 画像のドット絵変換・Floyd-Steinbergディザリング・下絵トレースはすべてブラウザ（Canvas 2D API）上でリアルタイム処理。

---

## 🏗️ システムアーキテクチャ

```mermaid
flowchart LR
    User["ブラウザ (User)"] -->|"HTTP :3000"| Nginx["Nginx (Frontend Container)"]
    Nginx -->|"SPA Static Files"| React["React 19 + TypeScript\n- Zoom/Pan Canvas Editor\n- Image-to-Pixel & Trace\n- Web Audio PSG Synth"]
    Nginx -->|"/api/* Reverse Proxy"| FastAPI["FastAPI (Backend Container :8000)"]

    FastAPI --> Gen["Sprite / Sound Generator"]
    Gen -->|"Primary / Fallback Chain"| Gemini["Google Gemini API\n(3.8 -> 3.6 -> 3.5 -> Flash-Lite)"]
    Gen -->|"Offline / Fallback"| Proc["Procedural Retro Engine"]

    FastAPI --> Export["Asset Exporter\n(.pyxres / PNG / GIF / WAV / main.py)"]
    FastAPI --> Store["Library Storage\n(backend/data/library.json)"]
    Store -.->|"Dynamic Few-Shot Exemplar"| Gemini
```

---

## ✨ 主な機能

### 1. 🎨 Sprite Studio（プロ仕様ドット絵エディタ）
- **マルチキャンバス規格（双方向リサイズ対応）**:
  - `8×8`（マイクロアイコン）/ `16×16`（Pyxel標準）/ `32×32`（SFC・GBA風）/ **`64×64`（高密度Hi-Bit）** をワンクリックで相互変換（ニアレストネイバー拡大・縮小）。
- **ハードウェアパレット切替**:
  - **Pyxel 16**（公式レトロ）/ **Game Boy**（1989モノクロ4階調風）/ **Famicom / NES** / **Cyber Synth**（ネオン）の4パレットを即時切替。
- **ズーム＆パン・精密編集ツール**:
  - **カーソル中心ホイールズーム**（100%〜800%）＆ ツールバー拡大縮小／リセット。
  - **パン移動**: `Space`＋ドラッグ、マウス中ボタンドラッグ、または手のひらツール。
  - **描画ツール**: 鉛筆、消しゴム（色0透過）、塗りつぶしバケツ、**一括色置換（Color Replace）**、スポイト、左右対称ミラーモード、グリッド切替、白紙リセット。
  - **ホバー座標HUD**（`X, Y` リアルタイム表示）＆ **最大40ステップ Undo / Redo**（`Ctrl+Z` / `Ctrl+Y`）。
- **4フレーム・アニメーションプレビュー**:
  - 2〜20 FPS 可変再生、マルチ倍率ズーム、全フレームのサムネイルストリップ切替、フレーム複製・消去。

### 2. 🖼️ 画像読み込み ＆ ドット絵変換・下絵トレース
- **3通りの入力方法**: ドラッグ＆ドロップ、ファイル選択、**クリップボード貼り付け（`Ctrl+V`）** に対応（PNG / JPG / WebP）。
- **リアルタイム16色クオンタイズ（完全オフライン処理）**:
  - 人間の視覚特性に基づく RGB 重み付き距離計算による16色パレット最適化。
  - **Floyd-Steinberg ディザリング**（網掛け階調）ON/OFF。
  - **黒輪郭保護オプション**（Pyxelの透過色0と黒線画が混同して抜けるのを防止）。
  - **四隅フラッドフィル自動透過抜き**（許容幅スライダー付き）、明るさ・コントラスト調整、正方形クロップ／全体フィット切替。
- **3つの取り込みモード**:
  1. **ドット絵として取り込む**（自動変換結果を即編集）
  2. **下絵として敷く（トレース用）**（半透明オーバーレイ上で1ドットずつ手描き。透明度・表示ON/OFF・背面／最前面切替対応）
  3. **変換＋下絵も敷く**（自動変換＋元画像ガイドを重ねて細部を手直し）

### 3. 🤖 ハイブリッドAI生成 ＆ 多段フォールバック
- **3つの生成モード**:
  - 👑 **神作画モード**: 高精度モデルを優先し、混雑・上限・タイムアウト時は自動的に次候補モデルへフォールバック。
  - ✨ **高速AIモード**: 軽量モデルで1〜2秒の高速生成。
  - ⚡ **即時オフラインモード**: API不要・ミリ秒でプロシージャル生成（騎士・忍者・魔法使い・スライム・ドラゴン・汎用RPGアイコン8種など）。
- **動的インコンテキスト学習**: 保管庫（Library）内の関連スプライトを動的に参照し、Few-Shot お手本としてAIへ渡す仕組みを搭載。

### 4. 🔊 Sound Studio（PSGレトロサウンド生成）
- Pyxel の 4チャンネル PSG 仕様（`notes`, `tones`, `volumes`, `effects`, `speed`）に完全準拠。
- sfxr 方式のワンクリックプリセット（Jump / Laser / Explosion / Coin / Powerup / Hit / Blip / Random）＋自然言語プロンプト誘導。
- **Web Audio API** によるブラウザ即時再生とリアルタイム・オシロスコープ波形可視化。

### 5. 🗂️ 保管庫（Library）
- 作成したスプライト・サウンドを JSON 永続化ストレージ（Dockerホストボリュームマウント）へ保存。
- カード上での **インラインリネーム**、ワンクリックでのキャンバス再読み込み、削除に対応。

### 6. 💾 多彩なアセットエクスポート
- **📦 `.pyxres`**: Pyxel 公式バイナリリソース（`pyxel.load("assets.pyxres")` でそのままゲームに組み込み可能）。
- **🐍 `main.py`**: 生成したスプライトと効果音を使って即プレイできるスタンドアロン Pyxel ゲームスクリプト。
- **👤 GitHub / SNS 用 高解像度アバター書き出し**: 丸枠プレビュー付き、最大 **1024×1024 px** ニアレストネイバー書き出し（背景透過／ダーク背景色選択可）。
- **🖼️ PNG スプライトシート** / **🎞️ ループアニメーション GIF** / **🔊 16-bit 44.1kHz PCM WAV** / **📋 Pythonコードスニペット**。

---

## 💡 技術的な工夫・設計ポイント

1. **外部API障害に強い多段フォールバック＆タイムアウト制御** (`backend/app/services/gemini_service.py`)
   - 共有 `ThreadPoolExecutor` による厳密な呼び出しタイムアウト制御と、HTTP 503（混雑スパイク）／429（クォータ上限）検知時のモデル自動切替チェーン（`gemini-3.8-flash` → `3.6-flash` → `3.5-flash` → `3.5-flash-lite` → ローカルエンジン）を実装。Nginx の 504 タイムアウトや UI フリーズを防止しています。
2. **ズーム・パン環境下での正確なピクセル座標マッピング** (`frontend/src/components/sprite/PixelCanvas.tsx`)
   - ネイティブ `wheel` イベント（`passive: false`）でカーソル焦点基準のワールド座標変換を行い、CSS `transform` 適用後の `getBoundingClientRect()` から1ピクセル単位で誤差なくセル座標を算出しています。
3. **ブラウザ完結の高速画像減色＆ディザリングパイプライン** (`frontend/src/components/sprite/ImageImportModal.tsx`)
   - Canvas 2D の `ImageData` に対し、コントラスト／輝度補正 → 四隅BFSフラッドフィル透過処理 → 誤差拡散（Floyd-Steinberg）付きパレット減色をリアルタイム実行し、スライダー操作に合わせて即座にプレビューを更新します。
4. **日本語・絵文字ファイル名の安全なダウンロード対応** (`backend/app/main.py`)
   - Starlette / FastAPI の HTTP ヘッダ（Latin-1 制約）による `UnicodeEncodeError` を防ぐため、ASCII フォールバックと **RFC 5987 (`filename*=UTF-8''...`)** を併用した `Content-Disposition` 生成ヘルパーを実装しています。

---

## 📁 ディレクトリ構成

```text
pyxel-studio/
├── backend/
│   ├── app/
│   │   ├── core/            # 設定・Pyxel 16色パレット＆テーマ定義
│   │   ├── models/          # Pydantic スキーマ
│   │   ├── services/        # Gemini連携・プロシージャル生成・音響合成・エクスポート・保管庫永続化
│   │   └── main.py          # FastAPI エンドポイント定義
│   ├── data/                # library.json（ホストマウント永続化）
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── sprite/      # PixelCanvas, ImageImportModal, PaletteBar, AnimationPreview, GeneratorControls
│   │   │   ├── sound/       # SoundStudio
│   │   │   ├── library/     # LibraryView (保存・リネーム・読込)
│   │   │   └── export/      # ExportModal (丸枠アバター・pyxres等), CodeSnippetsView
│   │   ├── services/        # APIクライアント
│   │   ├── utils/           # パレットプリセット・Web Audio PSGシンセ
│   │   └── App.tsx
│   ├── nginx.conf           # リバースプロキシ設定 (/api/* -> backend:8000)
│   └── Dockerfile           # Node 22 build -> Nginx alpine マルチステージビルド
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 🚀 起動方法

### 1. Docker Compose で起動（推奨）
```bash
# リポジトリをクローン
git clone https://github.com/mizoe0829/pyxel-studio.git
cd pyxel-studio

# 環境変数ファイルを準備（Gemini APIキーを使う場合）
cp .env.example .env

# ビルド＆起動
docker compose up -d --build
```
- **フロントエンド (Nginx)**: [http://localhost:3000](http://localhost:3000)
- **バックエンド API (FastAPI / Swagger UI)**: [http://localhost:8000/docs](http://localhost:8000/docs)

### 2. ローカル手動起動
```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Frontend (別ターミナル)
cd frontend
npm install
npm run dev
```

---

## 🔑 環境変数設定 (`.env`)

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.8-flash
PORT=8000
HOST=0.0.0.0
```

> **Note**: `GEMINI_API_KEY` を設定しない場合でも、内蔵プロシージャルエンジン・画像読み込みドット変換・手描きエディタ・PSGサウンド合成・全エクスポート機能はすべて完全オフラインで動作します。

---

## 🛠️ 技術スタック

| カテゴリ | 採用技術 |
| :--- | :--- |
| **Frontend** | TypeScript, React 19, Vite 8, Tailwind CSS 4, Lucide React, HTML5 Canvas 2D API, Web Audio API |
| **Backend** | Python 3.11, FastAPI, Uvicorn, Pydantic v2, Pillow, NumPy, google-genai |
| **Infrastructure** | Docker, Docker Compose, Multi-stage Build, Nginx Reverse Proxy |
| **Target Engine** | [Kitao's Pyxel](https://github.com/kitao/pyxel) |
