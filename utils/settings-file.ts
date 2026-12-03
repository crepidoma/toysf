import { formatDateRule, type ReplacementRule } from './chatter-replacer.ts';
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
  chatterReplacer: ReplacementRule[];
};

/**
 * - `invalid`: 設定のファイルではないか、内容が正しくない
 * - `unsupportedVersion`: この拡張機能より新しいバージョンでエクスポートしたファイル
 */
export type SettingsParseError = 'invalid' | 'unsupportedVersion';

export type SettingsParseResult = { ok: true; settings: Settings } | { ok: false; error: SettingsParseError };

function serializeRule(rule: ReplacementRule): ReplacementRule {
  switch (rule.type) {
    case 'mention':
      return { id: rule.id, type: 'mention', host: rule.host, source: rule.source, name: rule.name, sfid: rule.sfid };
    case 'static':
      return rule.host !== undefined
        ? { id: rule.id, type: 'static', host: rule.host, source: rule.source, target: rule.target }
        : { id: rule.id, type: 'static', source: rule.source, target: rule.target };
    case 'date':
      return rule.host !== undefined
        ? { id: rule.id, type: 'date', host: rule.host, source: rule.source, format: rule.format, offset: rule.offset }
        : { id: rule.id, type: 'date', source: rule.source, format: rule.format, offset: rule.offset };
  }
}

/** 設定を、エクスポートするファイルの内容 (JSON) にする。 */
export function serializeSettings({ modules, chatterTweaks, pageScope, chatterReplacer }: Settings): string {
  const file = {
    format: FORMAT,
    version: VERSION,
    modules: {
      chatterTweaks: modules.chatterTweaks,
      chatterReplacer: modules.chatterReplacer,
      queryLogin: modules.queryLogin,
    },
    chatterTweaks: {
      autoExpand: chatterTweaks.autoExpand,
      expandComments: chatterTweaks.expandComments,
      hideSidebar: chatterTweaks.hideSidebar,
    },
    pageScope: {
      mode: pageScope.mode,
      entries: pageScope.entries.map(({ recordId, label, host }) => ({ recordId, label, host })),
    },
    chatterReplacer: chatterReplacer.map(serializeRule),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function parseModules(value: unknown): ModulesState | undefined {
  if (!isObject(value) || typeof value.chatterTweaks !== 'boolean') {
    return undefined;
  }
  const replacerFlag = value.chatterReplacer ?? value.chatterMentions;
  if (replacerFlag !== undefined && typeof replacerFlag !== 'boolean') {
    return undefined;
  }
  if (value.queryLogin !== undefined && typeof value.queryLogin !== 'boolean') {
    return undefined;
  }
  return {
    chatterTweaks: value.chatterTweaks,
    chatterReplacer: replacerFlag ?? DEFAULT_MODULES.chatterReplacer,
    queryLogin: value.queryLogin ?? DEFAULT_MODULES.queryLogin,
  };
}

function parseTweaks(value: unknown): ChatterTweaks | undefined {
  if (!isObject(value) || typeof value.autoExpand !== 'boolean' || typeof value.hideSidebar !== 'boolean') {
    return undefined;
  }
  // 旧設定ファイル (Readable Chatter v1 等) には expandComments がないため、未指定なら既定値 (true) にする。
  if (value.expandComments !== undefined && typeof value.expandComments !== 'boolean') {
    return undefined;
  }
  return {
    autoExpand: value.autoExpand,
    expandComments: value.expandComments ?? true,
    hideSidebar: value.hideSidebar,
  };
}

function parseEntry(value: unknown): PageScopeEntry | undefined {
  if (!isObject(value)) {
    return undefined;
  }
  const { recordId, label, host } = value;
  if (typeof recordId !== 'string' || !isRecordId(recordId) || typeof label !== 'string' || typeof host !== 'string' || !isLightningHost(host)) {
    return undefined;
  }
  // 画面の判定では URL のホスト名 (小文字) と比べるので、小文字にそろえる。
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

function parseOptionalHost(value: unknown): { ok: true; host: string | undefined } | { ok: false } {
  if (value === undefined) {
    return { ok: true, host: undefined };
  }
  if (typeof value !== 'string') {
    return { ok: false };
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return { ok: true, host: undefined };
  }
  if (!isChatterHost(trimmed)) {
    return { ok: false };
  }
  return { ok: true, host: trimmed.toLowerCase() };
}

function parseRule(value: unknown): ReplacementRule | undefined {
  if (!isObject(value)) {
    return undefined;
  }
  const { id, host, source, type } = value;
  if (typeof source !== 'string' || (id !== undefined && typeof id !== 'string')) {
    return undefined;
  }
  const trimmedSource = source.trim();
  if (trimmedSource === '') {
    return undefined;
  }
  const parsedHost = parseOptionalHost(host);
  if (!parsedHost.ok) {
    return undefined;
  }
  const resolvedId = id !== undefined && id.trim() !== '' ? id.trim() : crypto.randomUUID();

  if (type === 'mention') {
    const { name, sfid } = value;
    if (parsedHost.host === undefined || typeof name !== 'string' || typeof sfid !== 'string') {
      return undefined;
    }
    const trimmedName = name.trim();
    const trimmedSfid = sfid.trim();
    if (trimmedName === '' || !isRecordId(trimmedSfid)) {
      return undefined;
    }
    return { id: resolvedId, type: 'mention', host: parsedHost.host, source: trimmedSource, name: trimmedName, sfid: trimmedSfid };
  }

  if (type === 'static') {
    const { target } = value;
    if (typeof target !== 'string' || target === '') {
      return undefined;
    }
    return parsedHost.host !== undefined
      ? { id: resolvedId, type: 'static', host: parsedHost.host, source: trimmedSource, target }
      : { id: resolvedId, type: 'static', source: trimmedSource, target };
  }

  if (type === 'date') {
    const { format, offset } = value;
    if (typeof format !== 'string' || format.trim() === '' || typeof offset !== 'number' || !Number.isInteger(offset)) {
      return undefined;
    }
    if (formatDateRule(new Date(), format.trim(), offset, 'en') === undefined) {
      return undefined;
    }
    return parsedHost.host !== undefined
      ? { id: resolvedId, type: 'date', host: parsedHost.host, source: trimmedSource, format: format.trim(), offset }
      : { id: resolvedId, type: 'date', source: trimmedSource, format: format.trim(), offset };
  }

  return undefined;
}

function parseLegacyMention(value: unknown): ReplacementRule | undefined {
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
  return parseRule({ id, type: 'mention', host, source: key, name, sfid });
}

function parseRules(rawReplacer: unknown, rawLegacyMentions: unknown): ReplacementRule[] | undefined {
  const sourceArray = rawReplacer !== undefined ? rawReplacer : rawLegacyMentions;
  if (sourceArray === undefined) {
    return [];
  }
  if (!Array.isArray(sourceArray)) {
    return undefined;
  }
  const parseItem = rawReplacer !== undefined ? parseRule : parseLegacyMention;
  const rules: ReplacementRule[] = [];
  for (const item of sourceArray) {
    const rule = parseItem(item);
    if (rule === undefined) {
      return undefined;
    }
    if (!rules.some((other) => (other.host ?? '') === (rule.host ?? '') && other.source === rule.source)) {
      rules.push(rule);
    }
  }
  return rules;
}

/** インポートするファイルの内容 (JSON) を読み、設定として正しいかを検査する。 */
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
  const chatterReplacer = isLegacy ? [] : parseRules(data.chatterReplacer, data.chatterMentions);
  if (modules === undefined || chatterTweaks === undefined || pageScope === undefined || chatterReplacer === undefined) {
    return invalid;
  }
  return { ok: true, settings: { modules, chatterTweaks, pageScope, chatterReplacer } };
}
