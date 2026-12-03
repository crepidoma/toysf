# プライバシーポリシー / Privacy Policy

最終更新日 / Last updated: 2026-12-03

## 日本語

SF Toys (以下「本拡張機能」) が扱う情報と、その扱い方を説明します。

### 扱う情報

本拡張機能は、次の情報を保存します。

- モジュール設定: 各補助モジュール (Chatter 表示改善、Chatter テキスト置換、クエリーログイン) のオン、オフ
- Chatter 表示改善の設定: 「投稿を展開」「コメントをさらに表示」の自動クリックと右側の列の非表示のオン、オフ、適用する画面の方式 (ホワイトリストまたはブラックリスト)
- 登録した画面: 利用者がポップアップで登録した画面ごとに、Salesforce のレコード ID、画面の名前 (登録したときのタブのタイトルから作成したもの)、組織の Lightning Experience のホスト名
- 登録した置換ルール: 利用者が登録したルールの種類 (メンション、定型文、日時)、対象組織のホスト名 (任意)、置換する文字、表示名、Salesforce ID、置換後のテキスト、日時フォーマットおよび日数オフセット

クエリーログインを有効にしている場合、URL クエリー文字列 (`un`、`pw`) に含まれる認証情報はリダイレクト完了までメモリ上でのみ一時保持し、ログインフォームへの入力直後に破棄します。認証情報をストレージに保存したり、外部へ送信したりすることはありません。

利用者が有効にした組織は、Chrome の権限 (ホスト権限) として Chrome が管理します。本拡張機能は、この一覧を別に保存しません。

### 保存先

情報は、利用者のブラウザーの中 (`chrome.storage.local`) にだけ保存します。Chrome の同期機能は使いません。

利用者が設定ページで設定をエクスポートすると、上の情報を JSON ファイルとして利用者のコンピューターに保存します。ファイルをほかの人に渡すかどうかは、利用者が決めます。インポートでは、利用者が選んだファイルを読み込み、今の設定を置き換えます。

### 送信と共有

本拡張機能は、外部のサーバーと通信しません。情報を開発者や第三者に送信、販売、共有しません。アクセス解析や広告の機能も使いません。

Salesforce の画面では、有効なモジュールの画面操作補助だけを行います。投稿の内容などの画面の内容を保存、送信しません。

### 情報の削除

登録した画面や置換ルールは、設定ページで削除できます。本拡張機能をアンインストールすると、保存したすべての情報が削除されます。

### このポリシーの変更

このポリシーを変更するときは、このファイルを更新します。

### お問い合わせ

リポジトリの Issues からお問い合わせください。

## English

This policy describes what information SF Toys ("the extension") handles and how.

### Information the extension handles

The extension stores the following information:

- Module settings: whether each helper module (Chatter readability, Chatter text replacer, Query login) is enabled
- Chatter readability settings: whether automatically clicking "Expand Post" and "View more comments" and hiding the right column are on, and the scope mode (allowlist or blocklist)
- Registered pages: for each page the user registers from the popup, the Salesforce record ID, the page name (derived from the tab title at registration time), and the Lightning Experience host name of the org
- Registered replacement rules: for each rule registered by the user, the rule type (mention, snippet, or date/time), optional org host name, keyword, display name, Salesforce ID, replacement text, date/time format, and day offset

When Query login is enabled, credentials in the URL query string (`un`, `pw`) are held transiently in memory only until the redirect completes and are discarded immediately after filling the login form. They are never saved to storage or transmitted externally.

The orgs the user enables are managed by Chrome as permissions (host permissions). The extension does not store a separate list of them.

### Where the information is stored

The information is stored only in the user's browser (`chrome.storage.local`). Chrome sync is not used.

When the user exports the settings on the settings page, the information above is saved as a JSON file on the user's computer. The user decides whether to share the file with others. Importing reads the file the user chooses and replaces the current settings.

### Transmission and sharing

The extension does not communicate with any external server. It does not send, sell, or share any information with the developer or third parties. It uses no analytics or advertising.

On Salesforce pages, the extension only performs the UI assistance of enabled modules. It does not store or send page content such as posts.

### Deleting the information

Registered pages and replacement rules can be deleted on the settings page. Uninstalling the extension deletes all stored information.

### Changes to this policy

Any changes to this policy will be made by updating this file.

### Contact

Please contact us through the repository's Issues.
