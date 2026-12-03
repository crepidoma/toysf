import { defineConfig } from 'wxt';

const LIGHTNING_HOSTS = 'https://*.lightning.force.com/*';
const MY_SALESFORCE_HOSTS = 'https://*.my.salesforce.com/*';
const SALESFORCE_LOGIN_HOSTS = 'https://*.salesforce.com/*';

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react', '@wxt-dev/i18n/module', '@crepidoma/wxt-sized-icons'],
  manifest: {
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    // activeTab: ポップアップを開いたタブの URL を読み、組織や画面、メンション先を登録するため。
    // scripting: 利用者が許可した組織にだけ、有効なモジュールのスクリプトを登録・実行するため。
    permissions: ['storage', 'activeTab', 'scripting'],
    // クエリーログインを有効にした利用者だけに要求する任意権限。
    optional_permissions: ['webRequest', 'webNavigation'],
    // インストール時にはホスト権限を要求せず、利用者が組織やモジュールを有効にしたときに許可する。
    optional_host_permissions: [LIGHTNING_HOSTS, MY_SALESFORCE_HOSTS, SALESFORCE_LOGIN_HOSTS],
  },
  hooks: {
    // registration: 'runtime' の content script の matches を、WXT は必須の host_permissions に追加する。
    // 組織ごとに許可を求める方針なので、optional_host_permissions にあるものは host_permissions から外す。
    'build:manifestGenerated': (_wxt, manifest) => {
      const optional = new Set(manifest.optional_host_permissions ?? []);
      const required = (manifest.host_permissions ?? []).filter((pattern: string) => !optional.has(pattern));
      if (required.length > 0) {
        manifest.host_permissions = required;
      } else {
        delete manifest.host_permissions;
      }
    },
  },
  sizedIcons: {
    baseIconPath: './assets/icon.svg',
    // ストアに表示する 128×128 のアイコンだけ、ガイドに従って余白を付けた画像を使う。
    overrides: { 128: './assets/icon-128.svg' },
  },
});
