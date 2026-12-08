# Chrome ウェブストアの申請内容

Chrome ウェブストアのデベロッパー ダッシュボードに入力する内容の下書きです。

## ストアの掲載情報

- 名前: SF Toys (`locales/*.yml` の `extName`)
- 概要: `locales/*.yml` の `extDescription` (132 文字以内)
- カテゴリ: Workflow & Planning
- 言語: 英語 (既定)、日本語

### 説明 (日本語)

```text
Salesforce の日々の画面操作を補助するツール集です。必要な機能ごとにオン、オフを切り替えられます。

【Chatter 表示改善】
・長い投稿の「投稿を展開」を自動でクリックし、全文を表示します。
・折りたたまれたコメントの「コメントをさらに表示」を自動でクリックし、すべて表示します。
・右側の列 (グループの詳細、ファイル、メンバーなど) を隠し、フィードを全幅で表示します。
・投稿やコメントの経過日数 (0 日前 = 今日、1 日前 = 昨日など) に応じて背景色を変えます。
・利用者が有効にした組織の、登録した画面 (グループやトピックなど) にだけ適用します。「登録した画面以外のすべてに適用する」方式にも切り替えられます。

【Chatter テキスト置換】
・Chatter の入力欄で、登録したキーワードをメンション、定型文、または日時に自動変換します。
・定型文の中に書いたメンションや日時のキーワードも続けて展開できます。
・ユーザーやグループのページでポップアップを開くと、ID や名前を自動入力してメンションを登録できます。

【クエリーログイン】
・URL クエリー文字列 (un、pw) から Salesforce のログイン情報を自動入力して送信します。
・設定ページでオンにした利用者だけに任意権限を要求します。認証情報は保存しません。

設定はファイルにエクスポートして、バックアップや共有ができます。
設定はブラウザーの中にだけ保存し、外部には送信しません。

Salesforce 社とは関係のない非公式の拡張機能です。Salesforce、Chatter は Salesforce, Inc. の商標です。
```

### 説明 (英語)

```text
Helper tools for everyday Salesforce operations. You can turn each module on or off as needed.

[Chatter readability]
- Automatically clicks "Expand Post" on long posts to show the full text.
- Automatically clicks "View more comments" to expand collapsed comments.
- Hides the right column (group details, files, members, and so on) and shows the feed at full width.
- Highlights posts and comments with configurable background colors based on how many days ago they were posted.
- Applies only to the pages you register (such as groups and topics) in the orgs you enable, or to all pages except registered ones.

[Chatter text replacer]
- Replaces registered keywords with Chatter mentions, multi-line snippets, or formatted dates in Chatter editors.
- Automatically expands mentions and date keywords placed inside snippets.
- Auto-fills user or group details when opening the popup on a User or Group record page.

[Query login]
- Auto-fills Salesforce login credentials from un and pw URL query parameters.
- Requests optional permissions only when explicitly enabled in settings. Credentials are never saved.

You can export settings to a JSON file to back them up or share them with others.
Settings are stored only in your browser and are never sent anywhere.

This is an unofficial extension and is not affiliated with Salesforce, Inc. Salesforce and Chatter are trademarks of Salesforce, Inc.
```

### スクリーンショット

- サイズは 1280×800 か 640×400。1 枚以上、5 枚まで。
- 会社名や人名が写らないように、Trailhead Playground か Developer Edition の組織で撮影する。
- 撮影する画面の候補
  1. Chatter 表示改善を適用したグループ画面 (右側の列がなく、投稿が展開されている)
  2. ポップアップ (組織有効化・画面登録・メンション登録)
  3. 設定ページの「全般」タブ (モジュール一覧・有効にした組織)
  4. 設定ページの「Chatter テキスト置換」タブ

## プライバシーへの取り組み

### 単一用途の説明

```text
Salesforce の日々の業務画面の操作を補助するため、Chatter フィードの自動展開・全幅表示、Chatter 入力欄でのテキスト置換 (メンション・定型文・日時)、およびクエリー文字列からのログイン入力補助を提供します。
```

```text
Assists everyday operations on Salesforce pages by providing Chatter readability tweaks (auto-expanding posts and widening feeds), Chatter text replacement (mentions, snippets, and dates), and optional query-string login form autofill.
```

### 権限が必要な理由

| 権限 | 理由 |
| --- | --- |
| `storage` | Stores the user's module settings, Chatter readability options, registered pages, and text replacement rules. |
| `activeTab` | Reads the URL and title of the tab where the user opens the popup, to identify the org, page, or user/group to register. |
| `scripting` | Registers content scripts for enabled modules on enabled orgs, and fills the Salesforce login form when Query login is triggered. |
| `webRequest`, `webNavigation` (任意) | Requested only when the user enables Query login, to preserve `un`/`pw` query parameters across Salesforce login redirects and detect login page load completion. |
| ホスト権限 (`https://*.lightning.force.com/*`, `https://*.my.salesforce.com/*`, `https://*.salesforce.com/*`、任意) | Runs enabled module scripts on Salesforce pages. Requested at runtime only for orgs or modules the user explicitly enables. |

### リモートコード

使用しない (すべてのスクリプトを拡張機能のパッケージに含める)。

### データの使用

収集するデータ: なし。
設定はブラウザーの `chrome.storage.local` にだけ保存し、外部に送信しない。クエリーログインの認証情報はメモリ上でのみ一時保持し、入力後に破棄する。

### プライバシーポリシー

リポジトリの [PRIVACY.md](../PRIVACY.md) の URL を入力する。

## テスト手順

審査担当者が Salesforce の組織を持っていなくても試せるように、無料の Developer Edition の組織を使う手順を書く。認証情報は渡さない。

```text
This extension works only on Salesforce pages. You can test it with a free Salesforce Developer Edition org.

1. Sign up for a Developer Edition org at https://developer.salesforce.com/signup and log in.
2. In Lightning Experience, open the App Launcher, open Groups, and create a group (any name).
3. Post a message long enough that Chatter shortens it and shows "Expand Post".
4. On the group page, click the extension icon, click "Enable for this org", allow the permission, and click "Reload".
5. Click the extension icon again and click "Apply to this page". The long post is expanded automatically, and the right column is hidden so the feed is shown at full width.
6. On the same group page (or a User record page), open the popup to add a mention rule (pre-filled with keyword, name, and Salesforce ID). Type that keyword in a Chatter post editor and click outside the editor (or press Ctrl/Cmd+Enter) to see it converted into a Chatter mention. You can also add snippet and date/time rules in Settings -> "Chatter text replacer".
7. Open "Open settings" from the popup to manage modules, enabled orgs, registered pages, replacement rules, and JSON export/import.
8. (Optional) In Settings -> "Query login", turn on the switch and approve the optional permissions, then navigate to https://login.salesforce.com/?un=<your-username>&pw=<your-password> to verify the login form is filled and submitted automatically.
```

## 公開設定

限定公開 (Unlisted: URL を知っている人だけがインストールできる)。
