[README.md](https://github.com/user-attachments/files/27318760/README.md)
# 画像を正方形にするWebアプリ

サーバーなしで動く静的Webアプリです。画像処理はブラウザ内のCanvasで行うため、画像は外部に送信されません。

## 使い方

`open_web_app.bat` をダブルクリックするか、`index.html` をブラウザで開いてください。

1. 「画像を選択」で画像を選びます。複数選択できます。
2. サムネイルを確認します。
3. 枠の色とJPG画質を選びます。
4. 「JPGで保存」を押します。

1枚だけ選んだ場合はJPGを直接保存します。複数枚の場合は `square_images.zip` にまとめて保存します。

## スマホで使う場合

`web_app` フォルダ一式をスマホへ移して `index.html` を開くか、PCからローカルネットワークで配信してアクセスしてください。PWA化する場合は、このWebアプリに `manifest.json` と service worker を追加します。
