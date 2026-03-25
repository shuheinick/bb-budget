# BB - Personal Budget PWA (v3)

## PCで確認する
```bash
py -m http.server 5500
```

ブラウザで `http://localhost:5500` を開く。

## iPhoneへ反映する時の重要ポイント
今回のv3は、古いService Workerキャッシュを避けるため、**できれば新しいGitHubリポジトリ名**で公開してください。

おすすめ:
- 古い: `budget-pwa`
- 新しい: `bb-budget-v3`

## アップロードするファイル
- index.html
- styles.css
- app.js
- manifest.webmanifest
- sw.js
- icons/icon-192.png
- icons/icon-512.png

## iPhone側
1. 古いホーム画面アイコンを削除
2. Safariで新しいURLを開く
3. 共有 → ホーム画面に追加
