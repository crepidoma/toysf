# AGENTS.md

SF Toys(`toysf`)は、Salesforce の画面操作を補助する Chrome 拡張機能(Manifest V3)です。
機能と権限の説明は [README.md](README.md)、ストアの申請内容は [docs/store-listing.md](docs/store-listing.md) にあります。

## 守ること

- 個人の拡張機能として Chrome ウェブストアで限定公開する。特定の企業の情報(組織のドメイン、グループやトピックの ID、部署名、人名)を、コード、テスト、文書、コミットメッセージに含めない。
  - 組織や画面は、利用者が拡張機能の画面で登録する設定にする。
  - テストの URL や ID は `example.lightning.force.com`、`0F9000000000001AAA` のような架空の値にする。
  - 動作確認で撮ったスクリーンショットや、playwright-cli の出力(`.playwright-cli/`)をコミットしない。
- Salesforce 社の公式製品と誤解される表現を使わない。「Salesforce」「Chatter」は Salesforce, Inc. の商標。拡張機能名に「Salesforce」を含めない。
- インストール時にホスト権限を要求しない。組織のドメインは、利用者がポップアップで有効にしたときに `optional_host_permissions` から許可してもらう。

## コマンド

Node.js 24 以降と pnpm を使う。

| コマンド | 内容 |
| --- | --- |
| `pnpm dev` | 開発用のブラウザーを起動する |
| `pnpm build` | `.output/chrome-mv3` にビルドする |
| `pnpm zip` | ストアに提出する zip を `.output/` に作成する |
| `pnpm test` | `node --test` でテストを実行する |
| `pnpm lint` | Biome で lint とフォーマットを検査する(`pnpm lint:fix` で修正する) |
| `pnpm compile` | `tsc --noEmit` で型検査する |

作業の完了条件は、`pnpm lint`、`pnpm compile`、`pnpm test`、`pnpm build` がすべて通ること。

## 構成

[WXT](https://wxt.dev) と React で構成している。`components/`、`hooks/`、`utils/` の export と WXT の API(`browser`、`storage`、`i18n` など)は、WXT が自動で import する。

| パス | 内容 |
| --- | --- |
| `entrypoints/background.ts` | 許可された組織と有効なモジュールに応じて content script を動的登録し、クエリーログイン有効時は任意権限の `webRequest`/`webNavigation` リスナーを管理する |
| `entrypoints/chatter-tweaks.content/` | Chatter 表示改善(投稿の自動展開と右側の列の非表示)を行う content script(isolated world) |
| `entrypoints/chatter-focus.content.ts` | 自動展開した後に Chatter が投稿へフォーカスを移さないようにする content script(main world) |
| `entrypoints/chatter-replacer.content/` | Chatter テキスト置換 (メンション・定型文・日時の 2 パス置換) を行う content script (isolated world) |
| `entrypoints/popup/` | ポップアップ。今開いている画面に関する操作 (組織許可、表示改善の対象登録、メンションのクイック登録) を配置する |
| `entrypoints/options/` | 設定ページ。タブで「全般」「Chatter 表示改善」「Chatter テキスト置換」「クエリーログイン」を管理し、設定をエクスポート、インポートする |
| `utils/` | モジュール管理 (`modules.ts`)、URL 判定 (`record-url.ts`)、テキスト置換 (`chatter-replacer.ts`)、クエリーログイン (`query-login.ts`)、設定保存 (`vault.ts`)、設定ファイル入出力 (`settings-file.ts`) |
| `hooks/`、`components/` | ポップアップと設定ページで共有する React のフックとコンポーネント (`Switch.tsx` など) |
| `locales/` | 表示する文言 (`en.yml` が既定、`ja.yml`)。拡張機能の名前と説明もここにある |
| `assets/icon.svg` | アイコンの元の画像。ビルド時に各サイズの PNG を生成する |
| `assets/icon-128.svg` | 128×128 のアイコンの元の画像。ストアのガイドに従い、`icon.svg` と同じ絵に 16 px の余白を付けている |

content script はすべて `registration: 'runtime'` で、マニフェストには書かない。WXT はこの場合 `matches` を必須の `host_permissions` に追加するので、`wxt.config.ts` のフックで取り除いている。

## 統合ロードマップ

- フェーズ 1 (実装済み): 共通基盤 (モジュール管理・組織権限管理・タブ付き設定画面) + Chatter 表示改善 (`readable-chatter` 移植)
- フェーズ 2 (実装済み): Chatter テキスト置換 (`salesforce-chatter-mentions-replacer` + `salesforce-chatter-text-replacer` 統合: メンション・定型文・日時、2 パス展開、全組織共通/特定組織スコープ)
- フェーズ 3 (実装済み): クエリーログイン (`salesforce-login-via-query-strings` 移植、既定オフ・`optional_permissions` + `scripting.executeScript`)

## Salesforce の画面について分かっていること

- Lightning は前に開いた画面も DOM に残し、画面ごとに `.oneContent` の要素を持つ。表示中の画面には `.active` が付く。
- 画面遷移ではページを読み込み直さない(Navigation API の `navigate` イベントの `destination.sameDocument` が true)。`navigate` イベントは URL が切り替わる前に発火するので、`location.href` ではなく `event.destination.url` を使う。
- URL が変わった時点では、移動前の画面がまだ `.active` のまま。補正する画面は、フィードの要素のクラス `qe-subject-id-<18 桁の ID>` で特定する(`utils/record-url.ts` の `feedSelectorForRecord`)。
- グループとトピックのレコードページは、どちらも `.row-main` の中に `.region-main` と `.region-sidebar-right` を並べる構成。
- カスタムオブジェクトなどのレコードページでは、フィードが右側の列の「Chatter」タブにあることがある。フィードはタブを開くまで DOM にない。
- 「投稿を展開」は `a.cuf-more`。省略していない投稿とコメントのリンクには `.hidden` が付く。全文はクリックするまで DOM にないので、CSS だけでは展開できない。
- 「コメントをさらに表示」は `.cuf-showMoreComments` 内の LWC ボタン (`button`)。クリックするとサーバーから追加コメントが読み込まれ、完了後に非同期でコメント内の `a.cuf-entityLink` へ `focus()` を呼んでスクロールする。そのため自動クリック後は一定時間 `<html>` に属性を付けて main world で `a.cuf-entityLink` への `focus()` を抑止している。
- Chatter は「投稿を展開」やコメントの「さらに表示」のクリックを処理する中で、本文 (`.cuf-body` または `.cuf-feedBodyText`) に同期的に `focus()` を 1 回呼び、その位置までスクロールする。そのため main world で `focus()` を置き換え、自動展開中 (`<html>` に属性が付いている間) は本文への `focus()` を呼ばないようにしている。
- Lightning は LWC の synthetic shadow で DOM の API を書き換えている。ページの JavaScript(main world)から `querySelector` で探すと、shadow の中の要素が見つからないことがある。content script(isolated world)からは通常どおり探せる。
- Lightning のタブのタイトルは「<レコード名> | <オブジェクト名> | Salesforce」の形。グループの画面だけは「<レコード名> | Salesforce」になる。
- Chatter のリッチテキスト入力欄 (`.ql-editor.slds-rich-text-area__content`) は Quill で構成されており、`<p>` 内の `<br>` は正規化で除去される。複数行の定型文を展開するときは親ブロック (`<p>` や `<li>`) を分割し、空行は `<p><br></p>` にする。

## テスト

- `utils/` の純粋な処理に、`node --test` のテスト(`*.test.ts`)を書く。テスト対象のファイルは WXT の自動 import を使わず、`./record-url.ts` のように拡張子付きで明示的に import する(Node が型を取り除くだけで実行するため)。
- DOM の操作(content script)は自動テストにしていない。変更したら実際の画面で確認する。

## 文章とコードの書き方

- コードのコメント、文書、コミットメッセージは日本語で書く。コメントには「なぜ」か、実装している規則を書く。
- 拡張機能が表示する文言は、`locales/en.yml` と `locales/ja.yml` の両方に追加する。日本語はです・ます調で書く。
- 日本語の文章で半角括弧を使うときは、括弧の前に半角スペースを入れる。
- コミットメッセージは 1 行、過去形の日本語で書く。
