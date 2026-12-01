# 👾 Pyxel Studio (ピクセルスタジオ)

> **生成AI × フルRGB対応ドット絵エディタ × PSGレトロ音響合成を統合した、フルスタック・ピクセルアート制作スタジオ**  
> レトロゲームエンジン [Pyxel](https://github.com/kitao/pyxel) の公式16色仕様との完全互換を保ちつつ、**8×8〜64×64 Hi-Bit・カスタムRGB（無制限カラー）** のドット絵制作、ローカル画像からのインタラクティブ・クロップ＆K-Means最適色抽出、下絵トレース、4フレーム透過GIFアニメ、SNS／Discord用アイコン書き出し＆クリップボードコピーをブラウザ上で完結できます。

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
- **ハードウェアパレット ＆ フルRGBカスタムパレット**:
  - **プリセット**: **Pyxel 16**（公式レトロ）/ **Game Boy**（1989モノクロ4階調風）/ **Famicom / NES** / **Cyber Synth**（ネオン）を即時切替。
  - **RGBカラーピッカー ＆ 無制限色追加**: 選択中スロットのリアルタイムRGB/HEX編集（キャンバス上の同色も即時変化）に加え、16色の枠を超えて任意のRGB色を無制限に追加・描画可能。
- **ズーム＆パン・精密編集ツール**:
  - **カーソル中心ホイールズーム**（100%〜800%）＆ ツールバー拡大縮小／リセット。
  - **パン移動**: `Space`＋ドラッグ、マウス中ボタンドラッグ、または手のひらツール。
  - **描画ツール**: 鉛筆、消しゴム（色0透過）、塗りつぶしバケツ、**一括色置換（Color Replace）**、スポイト、左右対称ミラーモード、グリッド切替、白紙リセット。
  - **ホバー座標HUD**（`X, Y` リアルタイム表示）＆ **最大40ステップ Undo / Redo**（`Ctrl+Z` / `Ctrl+Y`）。
- **4フレーム・アニメーションプレビュー**:
  - 2〜20 FPS 可変再生、マルチ倍率ズーム、全フレームのサムネイルストリップ切替、フレーム複製・消去。

### 2. 🖼️ 画像読み込み ＆ クロップ・自動ドット絵変換・下絵トレース
- **3通りの入力方法**: ドラッグ＆ドロップ、ファイル選択、**クリップボード貼り付け（`Ctrl+V`）** に対応（PNG / JPG / WebP）。
- **インタラクティブ・クロップ ＆ 縮小サンプリング**:
  - プレビュー枠内の**ドラッグ移動＆ホイールズーム（50%〜400%）**・三分割ガイド線で、切り抜き位置と拡大率を直感的に調整可能。
  - **くっきり（Nearest / アニメ・線画向け）** と **なめらか（Smooth / 写真・3D向け）** の2種類の縮小方式を切替可能。
- **4つのカラー抽出モード（完全オフライン処理）**:
  - **✨ 最適16色 (GBA/SFC級)** / **💎 最適32色 (リッチ)**: 最遠点初期化＋K-Means クラスタリングにより、小さなアクセント色（瞳・炎など）を潰さず画像専用の最適パレットを自動抽出。
  - **🌈 フルRGB (原色無制限)**: 減色なしで元画像のピクセルRGBをそのままドット化。
  - **👾 現在の固定パレット**: Pyxel 16 等のハードウェアパレットへ減色（黒輪郭保護付き）。
  - **補助調整**: Floyd-Steinbergディザリング ON/OFF、四隅BFS自動透過抜き（許容幅スライダー）、明るさ・コントラスト調整。
- **3つの取り込みモード**:
  1. **ドット絵として取り込む**（自動変換結果を即編集）
  2. **下絵として敷く（トレース用）**（クロップ座標と完全同期した半透明オーバーレイ上で1ドットずつ手描き。透明度・表示ON/OFF・背面／最前面切替対応）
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
- 作成したスプライト（カスタムRGBパレット含む）・サウンドを JSON 永続化ストレージ（Dockerホストボリュームマウント）へ保存。
- カード上での **インラインリネーム**、ワンクリックでのキャンバス再読み込み、1枚PNG（512px透過）・透過GIFのクイックダウンロード、削除に対応。

### 6. 💾 多彩なアセットエクスポート
- **👤 1枚絵 PNG / SNSアイコン・Discordスタンプ**:
  - **丸枠（SNS/GitHub）⇄ 四角枠（Discord/単体）** プレビュー切替、保存ファイル名のその場編集。
  - サイズ：`原寸` / `128px (Discord)` / `256px` / `512px (推奨)` / `1024px`（ニアレストネイバー補間・カスタムRGB 100%忠実出力）。
  - 背景：透過 / 白 / 黒 / Dark / Navy / 自由RGBカラーピッカー。
  - **📋 クリップボード画像コピー**：ダウンロード不要で X や Discord にそのまま `Ctrl+V` 貼り付け可能。
- **🎞️ 透過ループアニメーション GIF**:
  - `4 / 8 / 12 / 16 FPS` 指定対応、`disposal=2` による残像なしの完全透過GIF出力（カスタムRGB対応）。
- **🧩 PNG スプライトシート**: 全4フレーム横並び（1x〜8x・透過ON/OFF）。
- **📦 `.pyxres` & 🐍 `main.py` (Pyxel開発用)**: 公式バイナリリソース＆即プレイ可能スクリプト（カスタムRGB時は自動で最近傍のPyxel 16色へ安全マッピング）。
- **🔊 16-bit 44.1kHz PCM WAV** / **📋 Pythonコードスニペット**。

---

## 💡 技術的な工夫・設計ポイント

1. **後方互換を保った可変長カスタムRGBパレット設計** (`PaletteBar.tsx`, `pyxres_exporter.py`, `storage_service.py`)
   - ピクセルデータを整数インデックス配列のまま維持しつつ可変長 RGB パレットを紐付けることで、既存の16色データ・一括色置換・スポイト・保管庫永続化との100%互換性を保ちながら、フルRGB（無制限カラー）編集と高忠実PNG/GIF書き出しを実現しています。
2. **ブラウザ完結の高速クロップ＆K-Means減色パイプライン** (`ImageImportModal.tsx`)
   - Canvas 2D の `ImageData` に対し、インタラクティブ・クロップ → くっきり／なめらか縮小 → 四隅BFS透過抜き → 最遠点初期化＋K-Means最適16/32色抽出または誤差拡散（Floyd-Steinberg）をクライアントサイドのみでリアルタイム実行しています。
3. **外部API障害に強い多段フォールバック＆タイムアウト制御** (`gemini_service.py`)
   - 共有 `ThreadPoolExecutor` による厳密な呼び出しタイムアウト制御と、HTTP 503（混雑スパイク）／429（クォータ上限）検知時のモデル自動切替チェーン（`gemini-3.8-flash` → `3.6-flash` → `3.5-flash` → `3.5-flash-lite` → ローカルエンジン）を実装し、UIフリーズや504エラーを防止しています。
4. **ズーム・パン環境下での正確なピクセル座標マッピング** (`PixelCanvas.tsx`)
   - ネイティブ `wheel` イベント（`passive: false`）でカーソル焦点基準のワールド座標変換を行い、CSS `transform` 適用後の `getBoundingClientRect()` から1ピクセル単位で誤差なくセル座標を算出しています。
5. **日本語・絵文字ファイル名の安全なダウンロード対応 ＆ 透過GIF生成** (`main.py`, `pyxres_exporter.py`)
   - Starlette / FastAPI の HTTP ヘッダ（Latin-1 制約）でのクラッシュを防ぐ **RFC 5987 (`filename*=UTF-8''...`)** ヘルパー、および Pillow の予約透過インデックス＋`disposal=2` による残像のない透過アニメーションGIFエンコードを実装しています。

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
