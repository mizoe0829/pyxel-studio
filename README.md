# 👾 Pyxel Studio (ピクセルスタジオ)

> **ローカルPython自己学習（Auto-Polish ML） × フルRGB対応ドット絵エディタ × PSGレトロ音響合成を統合した、完全オフライン完結型ピクセルアート制作スタジオ**  
> 外部AI APIキーは一切不要。レトロゲームエンジン [Pyxel](https://github.com/kitao/pyxel) の公式16色仕様との互換を保ちつつ、**8×8〜64×64 Hi-Bit・カスタムRGB（無制限カラー）** のドット絵制作、ローカル画像からのインタラクティブ・クロップ＆K-Means最適色抽出、**ユーザーの手直し履歴を学習する scikit-learn Auto-Polish モデル**、透過GIF・SNS／Discordアイコン書き出し＆クリップボードコピーをブラウザ上で完結できます。

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.x-646CFF?logo=vite&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python%203.11-009688?logo=fastapi&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-Local%20Self--Learning%20ML-F7931E?logo=scikitlearn&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

---

## 🎯 開発背景とコンセプト

当初は外部生成AI API によるドット絵生成から開発をスタートしましたが、外部APIの空間精度の限界・混雑（503）・レート制限（429）という課題に直面しました。そこで **「外部APIラッパー」から脱却し、Python 本来の強みであるローカル機械学習とクライアントサイド画像処理へ主軸をピボット** したのが現在の Pyxel Studio です。

- **外部APIゼロ・完全ローカル完結**: APIキー設定も課金も待ち時間もなく、Docker 1コマンドで全機能が即時動作。
- **使うほど賢くなる自己学習 ML (Auto-Polish)**: 画像読込直後（Before）とユーザーが手直しして保存した完成品（After）の差分パッチを自動蓄積し、`HistGradientBoostingClassifier` で **自分好みのゴミ取り・中間色スナップ・輪郭補完** をローカル学習。
- **ゼロ遅延のクライアントサイド画像処理**: ドラッグ＆ホイールクロップ・K-Means最適16/32色抽出・フルRGB変換・下絵トレースはすべてブラウザ（Canvas 2D API）上でリアルタイム実行。

---

## 🏗️ システムアーキテクチャ

```mermaid
flowchart LR
    User["ブラウザ (User)"] -->|"HTTP :3000"| Nginx["Nginx (Frontend Container)"]
    Nginx -->|"SPA Static Files"| React["React 19 + TypeScript\n- Zoom/Pan Canvas Editor\n- Crop & K-Means Quantizer\n- Web Audio PSG Synth"]
    Nginx -->|"/api/* Reverse Proxy"| FastAPI["FastAPI (Backend Container :8000)"]

    FastAPI --> ML["Local Self-Learning ML\n(NumPy 18D Patch Features +\nscikit-learn HistGradientBoosting)"]
    FastAPI --> Proc["Offline Procedural Engine\n(Sprites & PSG Sounds)"]
    FastAPI --> Export["Asset Exporter\n(.pyxres / PNG / Transparent GIF / WAV)"]
    FastAPI --> Store["Compact JSON Storage\n(library.json / ml_dataset.json)"]

    Store -->|"User Edit Pairs (3x Weight)\n+ Library Bootstrap"| ML
    ML -->|"polish_model.joblib"| ML
```

---

## ✨ 主な機能

### 1. 🧠 ローカルPython自己学習スタジオ（Auto-Polish ML）
- **ハイブリッド自己学習パイプライン（`ml_polish_service.py`）**:
  - **自動差分収集**: 画像読込や保管庫読み込み時の状態を `Before` として自動記憶し、ユーザーが手直しして保存した瞬間に `(Before → After)` ペアを `ml_dataset.json` へ自動蓄積（高重み `3.0x`）。
  - **Cold-Start 解消ブートストラップ**: 保管庫の完成スプライトから孤立ゴミ・にじみ・輪郭欠けを人工合成した自己教師ありパッチを生成し、初回から高精度で動作。
  - **高速学習＆メトリクス可視化**: NumPy ベクトル化による 3×3 近傍 18次元特徴抽出＋`HistGradientBoostingClassifier` で、数万パッチを CPU 1〜2秒で学習し、検証精度（Validation Accuracy / F1）とモデルバージョンをリアルタイム表示。
- **✨ Auto-Polish 自動仕上げ ＆ 双方向 Active Learning プレビュー**:
  - 信頼度しきい値スライダー（50%〜95%）と、適用アクション個別トグル（`ERASE` 孤立ゴミ消去 / `SNAP` にじみ中間色整え / `OUTLINE` 外縁輪郭補完）で自在にコントロール。
  - **🔍 プレビュー＆3状態サイクル添削**: 適用前に変更候補をキャンバス上へカラー枠表示。任意のドットをクリックするごとに **「補正(黄 / `SNAP`) → 削除(赤× / `ERASE`) → 却下(灰 / `KEEP`)」** へ巡回切替でき、確定と同時に3クラスすべての添削結果を **高重み（`4.0x`）教師データ** として即時再学習。
  - 適用結果は Undo 履歴に自動登録されるため `Ctrl+Z` で即座に元に戻せます。
- **✨ 造形アシスト（1枚絵アニメ ＆ 光源指定・自動シェーディング）**:
  - **🫁 呼吸 / 🫧 浮遊アイドルアニメ生成**: 1枚絵から足元接地を保った上半身呼吸モーション・浮遊モーションの4フレームをワンクリック自動生成。
  - **☀️ 光源指定・自動シェーディング**: 5方向（`↖ ↑ ↗ ← →`）の光源ベクトルとシルエット法線推定から、現在パレット内の最適な明暗色でハイライトと影を自動付与（暗い輪郭線は自動保護）。
- **🛠️ 精密仕上げミニツール**: `↑↓←→` 1ピクセル移動、左右／上下反転、**90°完全ロスレス回転（左/右）**、1クリック自動アウトライン。

### 2. 🎨 Sprite Studio（プロ仕様ドット絵エディタ）
- **マルチキャンバス規格（双方向リサイズ対応）**:
  - `8×8` / `16×16` / `32×32` / **`64×64`（高密度Hi-Bit）** をワンクリックで相互変換。
- **ハードウェアパレット ＆ フルRGBカスタムパレット**:
  - **プリセット**: **Pyxel 16** / **Game Boy** / **Famicom / NES** / **Cyber Synth** を即時切替。
  - **RGBカラーピッカー ＆ 無制限色追加**: 選択中スロットのリアルタイムRGB/HEX編集に加え、16色の枠を超えて任意のRGB色を無制限に追加・描画可能。
- **ズーム＆パン・精密編集ツール**:
  - カーソル中心ホイールズーム（100%〜800%）、`Space`＋ドラッグ／中ボタンドラッグ／手のひらパン移動。
  - 鉛筆、消しゴム、塗りつぶしバケツ、**一括色置換（Color Replace）**、スポイト、左右対称ミラー、グリッド切替、白紙リセット、キャンバス外ステータスバー（`X, Y`座標・ズーム率）、最大40ステップ Undo / Redo（`Ctrl+Z` / `Ctrl+Y`）。
  - **フローティング範囲選択 ＆ 非破壊 RotSprite 回転**: ドラッグで矩形選択 → 内側ドラッグ／矢印キーで浮遊移動（透明ドットは下地透過）、`Ctrl+C` / `Ctrl+V` コピペ、選択内反転・塗りつぶし・削除、**90°ロスレス回転**、および 4× Scale2x（EPX）ベースの **非破壊 RotSprite 自由角度回転スライダー（`-180°〜+180°` / `-15°・0°・+15°` クイックボタン）**。`Enter`/枠外クリックで1回のUndoとして確定、`Esc`でキャンセル。
- **4フレーム・アニメーションプレビュー**:
  - 2〜20 FPS 可変再生、マルチ倍率ズーム、全フレームサムネイルストリップ。

### 3. 🖼️ 画像読み込み ＆ クロップ・自動ドット絵変換・下絵トレース
- **3通りの入力方法**: ドラッグ＆ドロップ、ファイル選択、**クリップボード貼り付け（`Ctrl+V`）**（PNG / JPG / WebP）。
- **インタラクティブ・クロップ ＆ 縮小サンプリング**:
  - プレビュー枠内ドラッグ移動＆ホイールズーム（50%〜400%）・三分割ガイド線。
  - **くっきり（Nearest / アニメ・線画向け）** と **なめらか（Smooth / 写真・3D向け）** を切替可能。
- **4つのカラー抽出モード（完全オフライン処理）**:
  - **✨ 最適16色 (GBA/SFC級)** / **💎 最適32色 (リッチ)**（最遠点初期化＋K-Means自動抽出）、**🌈 フルRGB (原色無制限)**、**👾 現在の固定パレット**。
  - Floyd-Steinberg ディザリング、四隅BFS自動透過抜き、**変換プレビュー上の「クリック透過（魔法の杖）」**（髪の隙間・腕の間などをワンクリック透過、1手戻す／全リセット対応）、**縁フリンジ自動除去**（暗い輪郭線を保護しつつ透過境界のにじみを除去）、明るさ・コントラスト調整、半透明の下絵トレースレイヤー対応。

### 4. 🔊 Sound Studio（PSGレトロサウンド生成）
- Pyxel の 4チャンネル PSG 仕様（`notes`, `tones`, `volumes`, `effects`, `speed`）に完全準拠。
- sfxr 方式のワンクリックプリセット 8種 ＋ **Web Audio API** リアルタイム再生＆オシロスコープ波形表示。

### 5. 🗂️ 保管庫（Library）
- ID一致時の **上書き保存（Upsert）** と新規作成時の自動ID分離に対応し、編集のたびに複製が増殖しない快適設計（上書き時もタグ・ピン止め状態を維持）。
- **タグ分類・検索・サイズ絞り込み＆★お気に入りピン止め**: キーワード検索（名前・タグ）、`ALL / 8×8 / 16×16 / 32×32 / 64×64` サイズフィルタ、タグチップ絞り込み、ワンクリック★先頭固定、インラインタグ編集（既存タグの候補チップ付き）。
- 行単位コンパクトJSON＋アトミック書き込み（`.tmp` → `os.replace`）により、64×64複数体保存時もファイルサイズを80%以上・行数を97%以上削減。
- インラインリネーム、ワンクリック読込、1枚PNG（512px透過）・透過GIFのクイックダウンロード、削除に対応。

### 6. 💾 多彩なアセットエクスポート
- **👤 1枚絵 PNG / SNSアイコン・Discordスタンプ**: 丸枠⇄四角枠プレビュー、保存ファイル名編集、`原寸 / 128px / 256px / 512px / 1024px`、自由RGB背景、**📋 クリップボード画像コピー（Ctrl+V用）**。
- **🎞️ 透過ループアニメーション GIF**: `4 / 8 / 12 / 16 FPS` 指定対応、`disposal=2` による残像なしの完全透過GIF出力。
- **🧩 PNG スプライトシート** / **📦 `.pyxres`** / **🐍 `main.py`** / **🔊 16-bit 44.1kHz PCM WAV** / **📋 Pythonコードスニペット**。

---

## 💡 技術的な工夫・設計ポイント

1. **小規模データでも実用的に効くピクセルパッチ自己学習設計** (`ml_polish_service.py`)
   - 64×64 画像を 4,096 個の 3×3 局所パッチ（パレット非依存の色・輝度・近傍構造 18次元特徴量）としてベクトル抽出し、保管庫の自己教師ありブートストラップ（重み 1.0）とユーザー実手直しペア（重み 3.0）を統合学習。クラス不均衡対策のサンプリングにより、CPU 1〜2秒で高い検知精度を実現しています。
2. **後方互換を保った可変長カスタムRGBパレット設計** (`PaletteBar.tsx`, `pyxres_exporter.py`, `storage_service.py`)
   - 整数インデックス配列のまま可変長 RGB パレットを紐付けることで、既存の16色データ・一括色置換・スポイト・Pyxel互換書き出しとの整合性を維持しながらフルRGB編集を実現しています。
3. **ブラウザ完結の高速クロップ＆K-Means減色パイプライン** (`ImageImportModal.tsx`)
   - Canvas 2D の `ImageData` に対し、クロップ → くっきり／なめらか縮小 → 四隅BFS透過抜き → 最遠点初期化＋K-Means最適色抽出をクライアントサイドのみでリアルタイム実行します。
4. **行単位コンパクトJSONシリアライズ ＆ アトミック永続化** (`storage_service.py`)
   - メタデータの可読性を保ちつつピクセル行とパレット行のみ1行集約する専用シリアライザにより、`library.json` を 189,000 行超 → 約 4,000 行（97.8%削減）へ圧縮し、一時ファイル置換で破損を防止しています。
5. **安全な日本語ファイル名ダウンロード ＆ 透過GIF生成** (`main.py`, `pyxres_exporter.py`)
   - RFC 5987 (`filename*=UTF-8''...`) による非ASCIIファイル名対応と、Pillow の予約透過インデックス＋`disposal=2` による残像のない透過GIFエンコードを実装しています。

---

## 📁 ディレクトリ構成

```text
pyxel-studio/
├── .github/workflows/
│   └── ci.yml               # GitHub Actions CI (pytest + Vitest + tsc/build)
├── backend/
│   ├── app/
│   │   ├── core/            # 設定・Pyxel 16色パレット＆テーマ定義
│   │   ├── models/          # Pydantic スキーマ（Sprite/Sound/Export/ML）
│   │   ├── services/        # ローカル自己学習ML・プロシージャル生成・音響合成・エクスポート・永続化
│   │   └── main.py          # FastAPI エンドポイント定義
│   ├── tests/               # pytest 自動テスト (API・エクスポート・ML・タグ/ピン止め)
│   ├── data/                # library.json, ml_dataset.json, polish_model.joblib（ホストマウント永続化）
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── sprite/      # PixelCanvas, MlStudioPanel, ImageImportModal, PaletteBar, AnimationPreview
│   │   │   ├── sound/       # SoundStudio
│   │   │   ├── library/     # LibraryView (タグ・検索・ピン止め・リネーム・読込・クイックDL)
│   │   │   └── export/      # ExportModal (丸/四角アバター・透過GIF・コピー等), CodeSnippetsView
│   │   ├── hooks/           # useSpriteEditor, useMlStudio, usePaletteState
│   │   ├── services/        # APIクライアント (Sprite/Sound/Export/Library/ML)
│   │   ├── utils/           # gridOps (選択合成・90°/RotSprite回転・テスト), パレット・Web Audio PSGシンセ
│   │   └── App.tsx
│   ├── nginx.conf           # リバースプロキシ設定 (/api/* -> backend:8000)
│   └── Dockerfile           # Node 22 build -> Nginx alpine マルチステージビルド
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 🚀 起動方法

### 1. Docker Compose で起動（推奨・APIキー不要）
```bash
git clone https://github.com/mizoe0829/pyxel-studio.git
cd pyxel-studio

# ビルド＆起動（完全オフライン・環境変数設定不要）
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

## 🛠️ 技術スタック

| カテゴリ | 採用技術 |
| :--- | :--- |
| **Frontend** | TypeScript, React 19, Vite 8, Tailwind CSS 4, Lucide React, HTML5 Canvas 2D API, Web Audio API |
| **Backend & Local ML** | Python 3.11, FastAPI, Uvicorn, Pydantic v2, **scikit-learn**, **NumPy**, **joblib**, Pillow |
| **Testing & CI** | pytest, Vitest 5, TypeScript (`tsc`), GitHub Actions CI |
| **Infrastructure** | Docker, Docker Compose, Multi-stage Build, Nginx Reverse Proxy |
| **Target Engine** | [Kitao's Pyxel](https://github.com/kitao/pyxel) |

---

## 🧪 テストの実行

### Backend (`pytest`)
```bash
cd backend
pytest -v
```

### Frontend (`Vitest` & 型検査)
```bash
cd frontend
npm test
npm run build
```
