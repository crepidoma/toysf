# Chrome ウェブストアの申請内容

Chrome ウェブストアのデベロッパー ダッシュボードに入力する内容の下書きです。

## ストアの掲載情報

- 名前: SF Toys(`locales/*.yml` の `extName`)
- 概要: `locales/*.yml` の `extDescription`(132 文字以内)
- カテゴリ: Workflow & Planning
- 言語: 英語(既定)、日本語

### 説明(日本語)

```text
Salesforce の日々の画面操作を補助するツール集です。必要な機能ごとにオン、オフを切り替えられます。

【Chatter 表示改善】
・長い投稿の「投稿を展開」を自動でクリックし、全文を表示します。
・右側の列(グループの詳細、ファイル、メンバーなど)を隠し、フィードを全幅で表示します。
・利用者が有効にした組織の、登録した画面(グループやトピックなど)にだけ適用します。「登録した画面以外のすべてに適用する」方式にも切り替えられます。

【Chatter メンション置換】
・Chatter の入力欄で、登録したキーワードをメンションに自動変換します。
・ユーザーやグループのページでポップアップを開くと、ID や名前を自動入力して登録できます。

【ログイン補助(既定オフ)】
・URL クエリー文字列(un、pw)から Salesforce のログイン情報を自動入力して送信します。
・設定ページでオンにした利用者だけに任意権限を要求します。認証情報は保存しません。

設定はファイルにエクスポートして、バックアップや共有ができます。
設定はブラウザーの中にだけ保存し、外部には送信しません。

Salesforce 社とは関係のない非公式の拡張機能です。Salesforce、Chatter は Salesforce, Inc. の商標です。
```

### 説明(英語)

```text
Helper tools for everyday Salesforce operations. You can turn each module on or off as needed.

[Chatter readability]
- Automatically clicks "Expand Post" on long posts to show the full text.
- Hides the right column (group details, files, members, and so on) and shows the feed at full width.
- Applies only to the pages you register (such as groups and topics) in the orgs you enable, or to all pages except registered ones.

[Chatter mentions]
- Replaces registered keywords with Chatter mentions in Chatter editors.
- Auto-fills user or group details when opening the popup on a User or Group record page.

[Query string login (off by default)]
- Auto-fills Salesforce login credentials from un and pw URL query parameters.
- Requests optional permissions only when explicitly enabled in settings. Credentials are never saved.

You can export settings to a JSON file to back them up or share them with others.
Settings are stored only in your browser and are never sent anywhere.

This is an unofficial extension and is not affiliated with Salesforce, Inc. Salesforce and Chatter are trademarks of Salesforce, Inc.
```

## プライバシーへの取り組み

### 単一用途の説明

```text
Salesforce の日々の業務画面の操作を補助するため、Chatter フィードの自動展開・全幅表示と、Chatter 入力欄でのメンション置換を提供します。
```

```text
Assists everyday operations on Salesforce pages by providing Chatter readability tweaks (auto-expanding posts and widening feeds) and Chatter mention keyword replacement.
```

### 権限が必要な理由

| 権限 | 理由 |
| --- | --- |
| `storage` | Stores the user's module settings, Chatter readability options, registered pages, and mention replacement entries. |
| `activeTab` | Reads the URL and title of the tab where the user opens the popup, to identify the org, page, or user/group to register. |
| `scripting` | Registers content scripts for enabled modules on enabled orgs, and fills the Salesforce login form when Query string login is triggered. |
| `webRequest`, `webNavigation`(任意) | Requested only when the user enables Query string login, to preserve `un`/`pw` query parameters across Salesforce login redirects and detect login page load completion. |
| ホスト権限(`https://*.lightning.force.com/*`, `https://*.my.salesforce.com/*`, `https://*.salesforce.com/*`、任意) | Runs enabled module scripts on Salesforce pages. Requested at runtime only for orgs or modules the user explicitly enables. |

### リモートコード

使用しない(すべてのスクリプトを拡張機能のパッケージに含める)。

### データの使用

収集するデータ: なし。
設定はブラウザーの `chrome.storage.local` にだけ保存し、外部に送信しない。

### プライバシーポリシー

リポジトリの [PRIVACY.md](../PRIVACY.md) の URL を入力する。

## 公開設定

限定公開(Unlisted: URL を知っている人だけがインストールできる)。
