import { extractRecordId, isSameRecordId } from './record-url.ts';

/**
 * - `allow`: 登録した画面だけに適用する(ホワイトリスト方式)
 * - `deny`: 登録した画面以外のすべての画面に適用する(ブラックリスト方式)
 */
export type PageScopeMode = 'allow' | 'deny';

export type PageScopeEntry = {
  recordId: string;
  /** 画面の名前。登録したときのタブのタイトルから作る。 */
  label: string;
  /**
   * 登録した組織の Lightning のホスト名。
   * Full sandbox などは本番のレコードを ID ごとコピーするので、同じレコード ID でも組織が違えば別の画面として扱う。
   */
  host: string;
};

/** 登録した画面を一意に指すキー。 */
export function pageScopeEntryKey(entry: PageScopeEntry): string {
  return `${entry.host}/${entry.recordId}`;
}

// Lightning のタブのタイトルは「<レコード名> | <オブジェクト名> | Salesforce」の形。
// オブジェクト名(「トピック」など)は表示の言語で変わる。グループの画面だけは「<レコード名> | Salesforce」の形になる。
const TITLE_SEPARATOR = ' | ';
const TITLE_SUFFIX = `${TITLE_SEPARATOR}Salesforce`;

/**
 * タブのタイトルから、画面の名前を作る。
 * 画面の種類はレコード ID から判定できるので、オブジェクト名も取り除く。
 * レコード名に「 | 」を含むグループは、名前の一部をオブジェクト名とみなして取り除いてしまう。
 */
export function pageLabelFromTitle(title: string): string {
  if (!title.endsWith(TITLE_SUFFIX)) {
    return title;
  }
  const parts = title.slice(0, -TITLE_SUFFIX.length).split(TITLE_SEPARATOR);
  return (parts.length >= 2 ? parts.slice(0, -1) : parts).join(TITLE_SEPARATOR);
}

export type PageScope = {
  mode: PageScopeMode;
  entries: PageScopeEntry[];
};

/** 登録した画面のうち、この URL の画面に当たるもの。 */
export function findListedEntry(url: string, entries: readonly PageScopeEntry[]): PageScopeEntry | undefined {
  const recordId = extractRecordId(url);
  if (recordId === undefined) {
    return undefined;
  }
  const { hostname } = new URL(url);
  return entries.find((entry) => entry.host === hostname && isSameRecordId(entry.recordId, recordId));
}

export function isListedPage(url: string, entries: readonly PageScopeEntry[]): boolean {
  return findListedEntry(url, entries) !== undefined;
}

/** Chatter 画面の補正を、この URL の画面に適用するかを判定する。 */
export function isPageInScope(url: string, scope: PageScope): boolean {
  const listed = isListedPage(url, scope.entries);
  return scope.mode === 'allow' ? listed : !listed;
}
