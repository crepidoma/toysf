import type { Browser } from 'wxt/browser';

const queryLoginTracker = createQueryLoginTracker();

const handleBeforeNavigate = (details: { tabId: number; frameId: number; parentFrameId: number }) => {
  queryLoginTracker.onBeforeNavigate(details.tabId, details.frameId, details.parentFrameId);
};

const handleBeforeRequest = (details: Browser.webRequest.OnBeforeRequestDetails) => {
  queryLoginTracker.onBeforeRequest(details.requestId, details.tabId, details.frameId, details.parentFrameId, details.url);
  return undefined;
};

const handleRequestCompleted = (details: Browser.webRequest.OnCompletedDetails) => {
  queryLoginTracker.onRequestCompleted(details.requestId, details.tabId);
};

const handleRequestError = (details: Browser.webRequest.OnErrorOccurredDetails) => {
  queryLoginTracker.onRequestError(details.requestId);
};

const handleNavigationCompleted = (details: Browser.webNavigation.WebNavigationFramedCallbackDetails) => {
  const credentials = queryLoginTracker.consumeForNavigation(details.tabId, details.frameId, details.url);
  if (credentials === undefined) {
    return;
  }
  void (async () => {
    const modules = await vault.modules.getValue();
    if (!modules.queryLogin) {
      return;
    }
    try {
      await browser.scripting.executeScript({
        target: { tabId: details.tabId },
        func: fillSalesforceLoginForm,
        args: [credentials],
      });
    } catch (error: unknown) {
      // パスワードを含めないため、エラー内容だけを出力する。
      console.error('Failed to auto-fill Salesforce login form.', error);
    }
  })();
};

function attachQueryLoginListeners(): void {
  if (browser.webRequest === undefined || browser.webNavigation === undefined) {
    return;
  }
  if (!browser.webNavigation.onBeforeNavigate.hasListener(handleBeforeNavigate)) {
    browser.webNavigation.onBeforeNavigate.addListener(handleBeforeNavigate);
  }
  if (!browser.webRequest.onBeforeRequest.hasListener(handleBeforeRequest)) {
    browser.webRequest.onBeforeRequest.addListener(handleBeforeRequest, { urls: [QUERY_LOGIN_ORIGIN_PATTERN] });
  }
  if (!browser.webRequest.onCompleted.hasListener(handleRequestCompleted)) {
    browser.webRequest.onCompleted.addListener(handleRequestCompleted, { urls: [QUERY_LOGIN_ORIGIN_PATTERN] });
  }
  if (!browser.webRequest.onErrorOccurred.hasListener(handleRequestError)) {
    browser.webRequest.onErrorOccurred.addListener(handleRequestError, { urls: [QUERY_LOGIN_ORIGIN_PATTERN] });
  }
  if (!browser.webNavigation.onCompleted.hasListener(handleNavigationCompleted)) {
    browser.webNavigation.onCompleted.addListener(handleNavigationCompleted, {
      url: [{ urlMatches: '^https://.+\\.salesforce\\.com/.*$' }],
    });
  }
}

function detachQueryLoginListeners(): void {
  queryLoginTracker.clear();
  if (browser.webNavigation !== undefined) {
    if (browser.webNavigation.onBeforeNavigate.hasListener(handleBeforeNavigate)) {
      browser.webNavigation.onBeforeNavigate.removeListener(handleBeforeNavigate);
    }
    if (browser.webNavigation.onCompleted.hasListener(handleNavigationCompleted)) {
      browser.webNavigation.onCompleted.removeListener(handleNavigationCompleted);
    }
  }
  if (browser.webRequest !== undefined) {
    if (browser.webRequest.onBeforeRequest.hasListener(handleBeforeRequest)) {
      browser.webRequest.onBeforeRequest.removeListener(handleBeforeRequest);
    }
    if (browser.webRequest.onCompleted.hasListener(handleRequestCompleted)) {
      browser.webRequest.onCompleted.removeListener(handleRequestCompleted);
    }
    if (browser.webRequest.onErrorOccurred.hasListener(handleRequestError)) {
      browser.webRequest.onErrorOccurred.removeListener(handleRequestError);
    }
  }
}

/** 許可されている組織と有効なモジュールに応じて、content script とクエリーログインのリスナーを同期する。 */
async function syncAll(): Promise<void> {
  const [{ origins = [] }, modules, hasQueryLoginPermission] = await Promise.all([
    browser.permissions.getAll(),
    vault.modules.getValue(),
    browser.permissions.contains({
      permissions: [...QUERY_LOGIN_PERMISSIONS.permissions],
      origins: [...QUERY_LOGIN_PERMISSIONS.origins],
    }),
  ]);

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

  if (modules.queryLogin && hasQueryLoginPermission) {
    attachQueryLoginListeners();
  } else {
    detachQueryLoginListeners();
  }
}

export default defineBackground(() => {
  // MV3 の Service Worker は起動時に同期的に登録されたイベントでしか起床しないため、
  // 任意権限がすでに付与されていれば起動直後にリスナーを登録しておく。
  attachQueryLoginListeners();

  // インストール直後と権限や設定の変更が重なると登録が並行して走り、同じ ID の二重登録でエラーになるので、順番に実行する。
  let queue = Promise.resolve();
  const scheduleSync = () => {
    queue = queue.then(syncAll).catch((error: unknown) => {
      console.error('Failed to sync extension modules.', error);
    });
  };

  browser.runtime.onInstalled.addListener(scheduleSync);
  browser.runtime.onStartup.addListener(scheduleSync);
  browser.permissions.onAdded.addListener(scheduleSync);
  browser.permissions.onRemoved.addListener(scheduleSync);
  browser.tabs.onRemoved.addListener((tabId) => queryLoginTracker.onTabRemoved(tabId));
  vault.modules.watch(scheduleSync);
});
