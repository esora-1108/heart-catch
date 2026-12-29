# ハート♥キャッチ！ (heart-catch)

落ちてくるハートやアイテムをキャッチしてハイスコアを目指すブラウザゲームです。  
ビルドツール不要の素の HTML / CSS / JavaScript で構成されており、GitHub Pages やローカル環境でそのまま動作します。

## ディレクトリ構成

```text
heart-catch/
├─ index.html              # 画面のHTML構造とスタイル／スクリプトの読み込み
├─ css/
│  └─ style.css            # 画面・演出・キャラ別のスタイル定義
├─ js/
│  ├─ data/
│  │  ├─ characters.js     # キャラクター定義（画像パス・スキル・セリフ）
│  │  ├─ diffs.js          # 難易度設定（制限時間・速度・スコア倍率など）
│  │  ├─ items.js          # アイテムのインラインSVGと種別定義
│  │  └─ voices.js         # ボイスファイルのパス一覧と再生優先度
│  └─ main.js              # ゲーム本編・サウンド・ランキング・UI遷移・メインループ
├─ assets/
│  ├─ images/              # キャラクター画像（.webp）
│  └─ audio/               # キャラクターボイス（.mp3）
└─ README.md
```

### 変更したい内容ごとの編集ファイル目安

- **新キャラ追加・セリフ調整**: `assets/images/`, `assets/audio/`, `js/data/characters.js`, `js/data/voices.js`, `css/style.css`
- **難易度・バランス調整**: `js/data/diffs.js`
- **アイテム追加・見た目調整**: `js/data/items.js`, `js/main.js`
- **UI・画面・ゲーム機能の追加**: `index.html`, `css/style.css`, `js/main.js`

## ローカルでの動作確認

以下のどちらでも確認できます。

1. **ブラウザで直接開く**: `index.html` をダブルクリック（またはブラウザにドラッグ＆ドロップ）
2. **ローカルサーバーで開く（推奨）**:
   ```bash
   python -m http.server 8000
   ```
   起動後、ブラウザで `http://localhost:8000` を開きます。

## 共同開発（ブランチ＆PR）の進め方

複数人で同時並行に開発しても変更が上書きされないよう、以下の手順で進めます。

1. 作業前に最新の `main` を取り込む
   ```bash
   git checkout main
   git pull origin main
   ```
2. 作業用ブランチを作成する（例：機能追加なら `feat/...`、修正なら `fix/...`）
   ```bash
   git checkout -b feat/your-feature
   ```
3. 変更を実装・動作確認してコミット＆プッシュする
   ```bash
   git add .
   git commit -m "変更内容の要約"
   git push -u origin feat/your-feature
   ```
4. GitHub 上で **Pull Request (PR)** を作成し、内容を確認してから `main` にマージする
