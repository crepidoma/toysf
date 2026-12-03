import type { MentionEntry } from './chatter-mentions.ts';
import { DEFAULT_MODULES, type ModulesState } from './modules.ts';
import type { PageScope, PageScopeEntry } from './page-scope.ts';
import { isChatterHost, isLightningHost, isRecordId, isSameRecordId } from './record-url.ts';
import type { ChatterTweaks } from './vault.ts';

// 設定のファイルであることを示す値と、ファイルの形式のバージョン。形式を変えたら VERSION を上げ、古い形式も読めるようにする。
const FORMAT = 'sf-toys-settings';
const LEGACY_READABLE_CHATTER_FORMAT = 'readable-chatter-settings';
const VERSION = 1;

/** エクスポートするときのファイル名。 */
export const SETTINGS_FILE_NAME = 'sf-toys-settings.json';

/** エクスポートとインポートの対象の設定。 */
export type Settings = {
  modules: ModulesState;
  chatterTweaks: ChatterTweaks;
  pageScope: PageScope;
  chatterMentions: MentionEntry[];
};

/**
 * - `invalid`: 設定のファイルではないか、内容が正しくない
 * - `unsupportedVersion`: この拡張機能より新しいバージョンでエクスポートしたファイル
 */
export type SettingsParseError = 'invalid' | 'unsupportedVersion';

export type SettingsParseResult = { ok: true; settings: Settings } | { ok: false; error: SettingsParseError };

/** 設定を、エクスポートするファイルの内容(JSON)にする。 */
export function serializeSettings({ modules, chatterTweaks, pageScope, chatterMentions }: Settings): string {
  const file = {
    format: FORMAT,
    version: VERSION,
    modules: {
      chatterTweaks: modules.chatterTweaks,
      chatterMentions: modules.chatterMentions,
      queryLogin: modules.queryLogin,
    },
    chatterTweaks: { autoExpand: chatterTweaks.autoExpand, hideSidebar: chatterTweaks.hideSidebar },
    pageScope: {
      mode: pageScope.mode,
      entries: pageScope.entries.map(({ recordId, label, host }) => ({ recordId, label, host })),
    },
    chatterMentions: chatterMentions.map(({ id, host, key, name, sfid }) => ({ id, host, key, name, sfid })),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function parseModules(value: unknown): ModulesState | undefined {
  if (!isObject(value) || typeof value.chatterTweaks !== 'boolean') {
    return undefined;
  }
  // 古い設定ファイルには追加モジュールがないため、未指定なら既定値にする。
  if (value.chatterMentions !== undefined && typeof value.chatterMentions !== 'boolean') {
    return undefined;
  }
  if (value.queryLogin !== undefined && typeof value.queryLogin !== 'boolean') {
    return undefined;
  }
  return {
    chatterTweaks: value.chatterTweaks,
    chatterMentions: value.chatterMentions ?? DEFAULT_MODULES.chatterMentions,
    queryLogin: value.queryLogin ?? DEFAULT_MODULES.queryLogin,
  };
}

function parseTweaks(value: unknown): ChatterTweaks | undefined {
  if (!isObject(value) || typeof value.autoExpand !== 'boolean' || typeof value.hideSidebar !== 'boolean') {
    return undefined;
  }
  return { autoExpand: value.autoExpand, hideSidebar: value.hideSidebar };
}

function parseEntry(value: unknown): PageScopeEntry | undefined {
  if (!isObject(value)) {
    return undefined;
  }
  const { recordId, label, host } = value;
  if (typeof recordId !== 'string' || !isRecordId(recordId) || typeof label !== 'string' || typeof host !== 'string' || !isLightningHost(host)) {
    return undefined;
  }
  // 画面の判定では URL のホスト名(小文字)と比べるので、小文字にそろえる。
  return { recordId, label: label || recordId, host: host.toLowerCase() };
}

function parsePageScope(value: unknown): PageScope | undefined {
  if (!isObject(value) || !Array.isArray(value.entries)) {
    return undefined;
  }
  const mode: unknown = value.mode;
  if (mode !== 'allow' && mode !== 'deny') {
    return undefined;
  }
  const entries: PageScopeEntry[] = [];
  for (const item of value.entries) {
    const entry = parseEntry(item);
    if (entry === undefined) {
      return undefined;
    }
    // 手で編集したファイルに同じ画面が重複していても、1 つにまとめる。
    if (!entries.some((other) => other.host === entry.host && isSameRecordId(other.recordId, entry.recordId))) {
      entries.push(entry);
    }
  }
  return { mode, entries };
}

function parseMentionEntry(value: unknown): MentionEntry | undefined {
  if (!isObject(value)) {
    return undefined;
  }
  const { id, host, key, name, sfid } = value;
  if (
    typeof host !== 'string' ||
    typeof key !== 'string' ||
    typeof name !== 'string' ||
    typeof sfid !== 'string' ||
    (id !== undefined && typeof id !== 'string')
  ) {
    return undefined;
  }
  const trimmedHost = host.trim();
  const trimmedKey = key.trim();
  const trimmedName = name.trim();
  const trimmedSfid = sfid.trim();
  if (!isChatterHost(trimmedHost) || trimmedKey === '' || trimmedName === '' || !isRecordId(trimmedSfid)) {
    return undefined;
  }
  return {
    id: id !== undefined && id.trim() !== '' ? id.trim() : crypto.randomUUID(),
    host: trimmedHost.toLowerCase(),
    key: trimmedKey,
    name: trimmedName,
    sfid: trimmedSfid,
  };
}

function parseMentions(value: unknown): MentionEntry[] | undefined {
  // フェーズ 1 の設定ファイルには chatterMentions がないため、未指定なら空配列にする。
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    return undefined;
  }
  const mentions: MentionEntry[] = [];
  for (const item of value) {
    const entry = parseMentionEntry(item);
    if (entry === undefined) {
      return undefined;
    }
    if (!mentions.some((other) => other.host === entry.host && other.key === entry.key)) {
      mentions.push(entry);
    }
  }
  return mentions;
}

/** インポートするファイルの内容(JSON)を読み、設定として正しいかを検査する。 */
export function parseSettings(text: string): SettingsParseResult {
  const invalid = { ok: false, error: 'invalid' } as const;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return invalid;
  }
  if (!isObject(data) || typeof data.version !== 'number' || !Number.isInteger(data.version) || data.version < 1) {
    return invalid;
  }

  const isLegacy = data.format === LEGACY_READABLE_CHATTER_FORMAT;
  if (data.format !== FORMAT && !isLegacy) {
    return invalid;
  }
  if (data.version > VERSION) {
    return { ok: false, error: 'unsupportedVersion' };
  }

  const modules = isLegacy ? { ...DEFAULT_MODULES } : parseModules(data.modules);
  const chatterTweaks = parseTweaks(data.chatterTweaks);
  const pageScope = parsePageScope(data.pageScope);
  const chatterMentions = isLegacy ? [] : parseMentions(data.chatterMentions);
  if (modules === undefined || chatterTweaks === undefined || pageScope === undefined || chatterMentions === undefined) {
    return invalid;
  }
  return { ok: true, settings: { modules, chatterTweaks, pageScope, chatterMentions } };
}
