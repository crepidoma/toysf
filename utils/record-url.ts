// Lightning Experience のホスト。本番組織(`<domain>.lightning.force.com`)のほか、
// sandbox(`<domain>--<name>.sandbox.lightning.force.com`)などのサブドメインも含む。
const LIGHTNING_HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.lightning\.force\.com$/i;

// My Domain のホスト(`<domain>.my.salesforce.com`、sandbox の `<domain>--<name>.sandbox.my.salesforce.com` など)。
const MY_SALESFORCE_HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.my\.salesforce\.com$/i;

// レコードページの URL は `/lightning/r/<オブジェクト名>/<ID>/<アクション>`、
// `/lightning/r/<ID>/<アクション>`、または `/lightning/page/chatter/record/<ID>`。
// ID は大文字と小文字を区別する 15 桁か、それに 3 桁のチェックサムを付けた 18 桁。
const RECORD_PATH = /^\/lightning\/(?:r\/(?:[A-Za-z0-9_]+\/)?|page\/chatter\/record\/)([A-Za-z0-9]{15}(?:[A-Za-z0-9]{3})?)(?:\/|$)/;

const RECORD_ID = /^[A-Za-z0-9]{15}(?:[A-Za-z0-9]{3})?$/;

// ホスト権限のパターンのうち、1 つの組織のすべてのパスを指すもの(`https://<host>/*`)。
const ORIGIN_PATTERN = /^https:\/\/([^/*]+)\/\*$/;

const parseUrl = (url: string): URL | undefined => {
  try {
    return new URL(url);
  } catch {
    return undefined;
  }
};

/** Lightning Experience のホスト名かを判定する。 */
export function isLightningHost(host: string): boolean {
  return LIGHTNING_HOST.test(host);
}

/** My Domain(`*.my.salesforce.com`)のホスト名かを判定する。 */
export function isMySalesforceHost(host: string): boolean {
  return MY_SALESFORCE_HOST.test(host);
}

/** Chatter 機能が対象とするホスト名(`*.lightning.force.com` または `*.my.salesforce.com`)かを判定する。 */
export function isChatterHost(host: string): boolean {
  return LIGHTNING_HOST.test(host) || MY_SALESFORCE_HOST.test(host);
}

/** ホスト名または HTTPS URL から、Chatter 対象のホスト名(小文字)を取り出す。 */
export function normalizeChatterHost(input: string): string | undefined {
  const trimmed = input.trim();
  if (trimmed === '') {
    return undefined;
  }
  if (isChatterHost(trimmed)) {
    return trimmed.toLowerCase();
  }
  const parsed = parseUrl(trimmed);
  if (parsed?.protocol === 'https:' && isChatterHost(parsed.hostname)) {
    return parsed.hostname.toLowerCase();
  }
  return undefined;
}

/** 15 桁か 18 桁のレコード ID の形かを判定する。 */
export function isRecordId(id: string): boolean {
  return RECORD_ID.test(id);
}

/** 組織のホスト名から、その組織のホスト権限のパターン(`https://<host>/*`)を作る。 */
export function originPatternForHost(host: string): string {
  return `https://${host}/*`;
}

/** Lightning Experience の画面の URL なら、その組織のホスト権限のパターン(`https://<host>/*`)を返す。 */
export function lightningOriginPattern(url: string): string | undefined {
  const parsed = parseUrl(url);
  if (parsed?.protocol !== 'https:' || !LIGHTNING_HOST.test(parsed.hostname)) {
    return undefined;
  }
  return originPatternForHost(parsed.hostname);
}

/** Chatter 対象の画面の URL なら、その組織のホスト権限のパターン(`https://<host>/*`)を返す。 */
export function chatterOriginPattern(url: string): string | undefined {
  const parsed = parseUrl(url);
  if (parsed?.protocol !== 'https:' || !isChatterHost(parsed.hostname)) {
    return undefined;
  }
  return originPatternForHost(parsed.hostname);
}

/** 組織のホスト権限のパターン(`https://<host>/*`)のうち、Lightning Experience のものかを判定する。 */
export function isLightningOriginPattern(pattern: string): boolean {
  const host = ORIGIN_PATTERN.exec(pattern)?.[1];
  return host !== undefined && LIGHTNING_HOST.test(host);
}

/** 組織のホスト権限のパターン(`https://<host>/*`)のうち、Chatter 対象のものかを判定する。 */
export function isChatterOriginPattern(pattern: string): boolean {
  const host = ORIGIN_PATTERN.exec(pattern)?.[1];
  return host !== undefined && isChatterHost(host);
}

/** ホスト権限のパターン(`https://<host>/*`)からホスト名を取り出す。 */
export function hostOfOriginPattern(pattern: string): string | undefined {
  return ORIGIN_PATTERN.exec(pattern)?.[1];
}

/** Lightning Experience のレコードページの URL から、レコード ID を取り出す。 */
export function extractRecordId(url: string): string | undefined {
  const parsed = parseUrl(url);
  if (parsed === undefined || !LIGHTNING_HOST.test(parsed.hostname)) {
    return undefined;
  }
  return RECORD_PATH.exec(parsed.pathname)?.[1];
}

/** 15 桁と 18 桁の表記の違いを無視して、同じレコードを指すかを判定する。 */
export function isSameRecordId(a: string, b: string): boolean {
  return a.slice(0, 15) === b.slice(0, 15);
}

export type RecordKind = 'user' | 'group' | 'topic' | 'other';

// ID の先頭 3 文字(キープレフィックス)は、オブジェクトごとに全組織で共通の値になる。
const KIND_BY_KEY_PREFIX: Readonly<Record<string, RecordKind>> = {
  '005': 'user', // User
  '0F9': 'group', // CollaborationGroup
  '0TO': 'topic', // Topic
};

/** レコード ID から、ユーザー、Chatter グループ、トピックを判定する。 */
export function recordKind(recordId: string): RecordKind {
  return KIND_BY_KEY_PREFIX[recordId.slice(0, 3)] ?? 'other';
}

/** Lightning Experience のレコードページの URL を作る。 */
export function recordPageUrl(host: string, recordId: string): string {
  return `https://${host}/lightning/r/${recordId}/view`;
}

/**
 * Chatter のフィードの要素には、対象のレコードの 18 桁の ID を含むクラス(`qe-subject-id-<ID>`)が付く。
 * そのレコードのフィードを選ぶセレクターを返す。ID は 15 桁でも 18 桁でもよい。
 */
export function feedSelectorForRecord(recordId: string): string {
  return `.cuf-feed[class*="qe-subject-id-${recordId.slice(0, 15)}"]`;
}
