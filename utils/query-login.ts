export type LoginCredentials = {
  un: string;
  pw: string;
};

/** クエリーログインモジュールに必要な任意権限とホスト権限。 */
export const QUERY_LOGIN_PERMISSIONS = {
  permissions: ['webRequest', 'webNavigation'],
  origins: ['https://*.salesforce.com/*'],
} as const;

export const QUERY_LOGIN_ORIGIN_PATTERN = 'https://*.salesforce.com/*';

const SALESFORCE_HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.salesforce\.com$/i;

/** Salesforce のログイン対象ホスト(`*.salesforce.com`)かを判定する。 */
export function isSalesforceDomainHost(host: string): boolean {
  return SALESFORCE_HOST.test(host);
}

/** Salesforce ログイン URL(`https://*.salesforce.com/...`)かを判定する。 */
export function isSalesforceLoginUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && SALESFORCE_HOST.test(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * URL のクエリー文字列から `un` と `pw` を取り出す。
 * `https://*.salesforce.com/...` 以外、またはどちらかが空なら undefined を返す。
 */
export function extractQueryCredentials(url: string): LoginCredentials | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:' || !SALESFORCE_HOST.test(parsed.hostname)) {
    return undefined;
  }
  const un = parsed.searchParams.get('un');
  const pw = parsed.searchParams.get('pw');
  if (!un || !pw) {
    return undefined;
  }
  return { un, pw };
}

export type QueryLoginTracker = {
  onBeforeNavigate(tabId: number, frameId: number, parentFrameId: number): void;
  onBeforeRequest(requestId: string, tabId: number, frameId: number, parentFrameId: number, url: string): void;
  onRequestCompleted(requestId: string, tabId: number): void;
  onRequestError(requestId: string): void;
  consumeForNavigation(tabId: number, frameId: number, url: string): LoginCredentials | undefined;
  onTabRemoved(tabId: number): void;
  clear(): void;
};

/**
 * リダイレクト前のリクエスト URL から取得した認証情報を、メインフレームの読み込み完了まで一時的に追跡する。
 * 認証情報はメモリ上でのみ保持し、ストレージには保存しない。
 */
export function createQueryLoginTracker(): QueryLoginTracker {
  const reqQueue = new Map<string, LoginCredentials>();
  const navQueue = new Map<number, LoginCredentials>();

  return {
    onBeforeNavigate(tabId, frameId, parentFrameId) {
      if (frameId === 0 && parentFrameId === -1) {
        navQueue.delete(tabId);
      }
    },
    onBeforeRequest(requestId, tabId, frameId, parentFrameId, url) {
      if (!(frameId === 0 && parentFrameId === -1 && tabId >= 0)) {
        return;
      }
      const credentials = extractQueryCredentials(url);
      if (credentials !== undefined) {
        reqQueue.set(requestId, credentials);
      }
    },
    onRequestCompleted(requestId, tabId) {
      const credentials = reqQueue.get(requestId);
      if (credentials === undefined) {
        return;
      }
      reqQueue.delete(requestId);
      navQueue.set(tabId, credentials);
    },
    onRequestError(requestId) {
      reqQueue.delete(requestId);
    },
    consumeForNavigation(tabId, frameId, url) {
      if (frameId !== 0 || !isSalesforceLoginUrl(url)) {
        return undefined;
      }
      const credentials = navQueue.get(tabId);
      if (credentials === undefined) {
        return undefined;
      }
      navQueue.delete(tabId);
      return credentials;
    },
    onTabRemoved(tabId) {
      navQueue.delete(tabId);
    },
    clear() {
      reqQueue.clear();
      navQueue.clear();
    },
  };
}

/**
 * `browser.scripting.executeScript` でログイン画面に注入して実行する関数。
 * シリアライズされて別コンテキストで実行されるため、外部の変数や関数を参照しない。
 */
export function fillSalesforceLoginForm(credentials: LoginCredentials): void {
  const useNewIdentity = document.getElementById('use_new_identity');
  if (useNewIdentity?.checkVisibility()) {
    useNewIdentity.click();
  }

  const usernameInput = document.querySelector<HTMLInputElement>('#username');
  const passwordInput = document.querySelector<HTMLInputElement>('#password');
  if (usernameInput === null || passwordInput === null) {
    return;
  }

  usernameInput.value = credentials.un;
  passwordInput.value = credentials.pw;

  const submit = document.getElementById('Login');
  if (submit !== null) {
    submit.click();
  }
}
