# 👾 Pyxel Studio (ピクセルスタジオ)

> **Kitao氏作レトロゲームエンジン「Pyxel」専用のプロシージャルアセット生成・エディタスタジオ**  
> 公式16色パレットに完全準拠し、プロシージャルスプライト・4フレーム歩行アニメーション・PSGレトロサウンド（sfxr方式）の生成、Web Audioでのリアルタイム試聴、および各種ゲーム形式へのエクスポート・ダウンロードが可能です。

---

## ✨ 主な機能

### 1. 👾 Sprite Studio (スプライト・スタジオ)
- **公式16色パレット準拠**: Pyxel標準の16色のみを使用（カラーキー 0 は透過黒に対応）。
- **プロシージャル生成**:
  - アーキタイプ: キャラクター（勇者・騎士・魔法使い）、モンスター（スライム・ドラゴン・ゴースト）、アイテム（剣・盾・ポーション）、タイル（壁・床・宝箱）
  - テーマ: Classic, Fire & Magma, Ice & Crystal, Dark Dungeon, Ancient Forest, Neon Cyber
  - サイズ: 8x8 px / 16x16 px
  - 4フレーム歩行/待機アニメーション自動生成
  - 自然言語プロンプト誘導（例: `cyberpunk ninja`, `ice dragon`, `flame sword`）
- **インタラクティブ・ドット絵キャンバス**:
  - 鉛筆、消しゴム（Col 0）、塗りつぶしバケツ、スポイトツール
  - 左右対称（Symmetry）ミラーモード
  - 最大30ステップの Undo / Redo
  - フレーム間複製（Clone to Next） / フレーム消去
- **アニメーションプレビュー**:
  - 2〜20 FPS 速度可変プレビュー
  - 4x / 8x / 12x ズーム表示
  - 4フレーム一覧サムネイルストリップ

### 2. 🔊 Sound Studio (PSGサウンド・スタジオ)
- **4チャンネルPSG音響合成**: Pyxelの音響仕様（Notes, Tones, Volumes, Effects, Speed）に完全適合。
- **sfxr方式ワンクリックプリセット**:
  - Jump（ジャンプ上昇音）
  - Laser（高速下降矩形波ビーム）
  - Explosion（ノイズ減衰爆発音）
  - Coin（2音チャイム）
  - Powerup（分散和音アルペジオ）
  - Hit（打撃インパクト）
  - Blip（決定ビープ）
  - Random（PSG変異）
- **Web Audio API リアルタイム再生**: ブラウザ上で遅延なく即時試聴可能。
- **オシロスコープ波形表示**: 再生中の波形を可視化。

### 3. 💾 多彩なアセットダウンロード・エクスポート
1. **📦 `.pyxres` (Pyxel公式バイナリリソースファイル)**:
   - `image0`（256x256 16進ドットデータ）と `sound0`（MML音響データ）をZIPカプセル化。
   - `pyxel.load("assets.pyxres")` で直接Pyxelゲームに読み込み可能。
2. **🐍 `main.py` (即動くスタンドアロンPythonゲームスクリプト)**:
   - 矢印キーでプレイヤーを操作し、歩行アニメーションを再生、スペースキーで生成した効果音を鳴らす完全なサンプルゲームコード。
   - `python main.py` または `pyxel run main.py` で即プレイ可能。
3. **🖼️ PNGスプライトシート**:
   - 1x, 2x, 4x, 8x 拡大倍率、背景透過ON/OFF設定付き。
4. **🎞️ ループアニメーションGIF**:
   - DiscordやTwitter(X)、GitHub READMEの掲載に最適なGIFアニメ。
5. **🔊 16-bit 44.1kHz PCM WAV**:
   - Godot、Unity、Pygame、ブラウザゲーム等でも利用可能な標準非圧縮WAV。
6. **📋 Pythonコードスニペット**:
   - `pyxel.blt(...)` や `pyxel.sound(0).set(...)` をワンクリックでクリップボードへコピー。

---

## 🚀 起動方法

### 1. ワンクリック起動 (Windows)
ルートフォルダにある `start.bat` をダブルクリックするだけで、サーバーが立ち上がりブラウザで `http://127.0.0.1:8000` が開きます。

### 2. Docker コンテナ起動 (voice-reserve-ai準拠)
Docker環境をお持ちの場合、以下のコマンド一発でバックエンドとフロントエンドがコンテナとして立ち上がります：
```bash
# ビルド＆コンテナ起動
docker compose up --build

# バックグラウンド実行
docker compose up -d
```
- **フロントエンド (Nginx)**: [http://localhost:3000](http://localhost:3000)
- **バックエンド (FastAPI)**: [http://localhost:8000](http://localhost:8000)

単一コンテナ（Cloud Run, Render等）としてデプロイする場合はルートの `Dockerfile` をそのままご利用いただけます。

### 3. 手動起動
```bash
# バックエンド (FastAPI & Vite SPA)
cd backend
.venv\Scripts\python run.py
```
ブラウザで [http://127.0.0.1:8000](http://127.0.0.1:8000) を開いてください。

---

## 🔑 環境変数・Gemini APIキー設定 (`.env`)

ルートディレクトリに `.env` を配置することで、自然言語プロンプトのAI解析（Gemini API連携）が有効化されます（`.env.example` 参照）：

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
PORT=8000
HOST=0.0.0.0
```
- **AI連携機能**: `GEMINI_API_KEY` が設定されている場合、自然言語（例:「炎をまとったサイバー忍者の敵キャラ」「ボス登場時の重低音レーザー」）から自動的に最適なアーキタイプ、パレットテーマ、密度、対称性、PSG音響MML（notes, tones, volumes, speed）をAIが自動設計します。
- **ハイブリッド・フォールバック**: APIキーが未設定の場合でも、内蔵の高速ヒューリスティック・プロシージャル生成エンジンが自動フォールバック動作するため、オフラインでも問題なくご利用いただけます。

---

## 🛠️ 技術スタック
- **Backend**: Python 3.11, FastAPI, Uvicorn, Pillow, NumPy, google-genai, python-dotenv
- **Frontend**: TypeScript, React 19, Vite, Tailwind CSS, Lucide React
- **Container**: Docker, Docker Compose, Multi-stage builds, Nginx reverse proxy
- **Audio**: Web Audio API (ブラウザ即時再生) & 16-bit PCM WAV エンコーダ (Python)
- **Target Engine**: [Kitao's Pyxel](https://github.com/kitao/pyxel) (Retro Game Engine for Python)
