import type { Browser } from 'wxt/browser';

/** 許可されている組織と有効なモジュールに応じて、content script を登録し直す。 */
async function syncContentScripts(): Promise<void> {
  const [{ origins = [] }, modules] = await Promise.all([browser.permissions.getAll(), vault.modules.getValue()]);
  const planned = planRegisteredScripts(modules, origins);

  // 拡張機能の更新やモジュールの切り替えで content script の構成が変わることもあるので、登録済みのものは解除してから登録し直す。
  const registered = await browser.scripting.getRegisteredContentScripts({ ids: [...ALL_MANAGED_SCRIPT_IDS] });
  if (registered.length > 0) {
    await browser.scripting.unregisterContentScripts({ ids: registered.map((script) => script.id) });
  }
  if (planned.length > 0) {
    const scripts: Browser.scripting.RegisteredContentScript[] = planned.map((script) => ({
      ...script,
      persistAcrossSessions: true,
    }));
    await browser.scripting.registerContentScripts(scripts);
  }
}

export default defineBackground(() => {
  // インストール直後と権限や設定の変更が重なると登録が並行して走り、同じ ID の二重登録でエラーになるので、順番に実行する。
  let queue = Promise.resolve();
  const scheduleSync = () => {
    queue = queue.then(syncContentScripts).catch((error: unknown) => {
      console.error('Failed to sync content scripts.', error);
    });
  };

  browser.runtime.onInstalled.addListener(scheduleSync);
  browser.runtime.onStartup.addListener(scheduleSync);
  browser.permissions.onAdded.addListener(scheduleSync);
  browser.permissions.onRemoved.addListener(scheduleSync);
  vault.modules.watch(scheduleSync);
});
