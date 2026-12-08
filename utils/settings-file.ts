import { formatDateRule, type ReplacementRule } from './chatter-replacer.ts';
import type { ModulesState } from './modules.ts';
import type { PageScope, PageScopeEntry } from './page-scope.ts';
import { isHexColor, normalizePostAgeColorRules, type PostAgeColorRule } from './post-age-color.ts';
import { isChatterHost, isLightningHost, isRecordId, isSameRecordId, normalizeChatterHost } from './record-url.ts';
import type { ChatterTweaks } from './vault.ts';

// 設定のファイルであることを示す値と、ファイルの形式のバージョン。形式を変えたら VERSION を上げ、古い形式も読めるようにする。
const FORMAT = 'sf-toys-settings';
const LEGACY_READABLE_CHATTER_FORMAT = 'readable-chatter-settings';
const LEGACY_MENTIONS_REPLACER_FORMAT = 'salesforce-chatter-mentions-replacer-settings';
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
 * インポート用に読み込んだ設定。
 * - `replace`: SF Toys の設定ファイル。現在の設定をすべて置き換える
 * - `merge`: 旧製品 (Readable Chatter / Salesforce chatter mentions replacer) の設定ファイル。既存の設定を維持しつつ対象項目を統合する
 */
export type ImportedSettings =
  | { mode: 'replace'; settings: Settings }
  | {
      mode: 'merge';
      source: 'readable-chatter';
      chatterTweaks: Pick<ChatterTweaks, 'autoExpand' | 'hideSidebar'>;
      pageScope: PageScope;
    }
  | {
      mode: 'merge';
      source: 'mentions-replacer';
      chatterReplacer: ReplacementRule[];
    };

/**
 * - `invalid`: 設定のファイルではないか、内容が正しくない
 * - `unsupportedVersion`: この拡張機能より新しいバージョンでエクスポートしたファイル
 */
export type SettingsParseError = 'invalid' | 'unsupportedVersion';

export type SettingsParseResult = { ok: true; imported: ImportedSettings } | { ok: false; error: SettingsParseError };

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
      postAgeColors: chatterTweaks.postAgeColors.map(({ daysAgo, color }) => ({ daysAgo, color })),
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
  if (
    !isObject(value) ||
    typeof value.chatterTweaks !== 'boolean' ||
    typeof value.chatterReplacer !== 'boolean' ||
    typeof value.queryLogin !== 'boolean'
  ) {
    return undefined;
  }
  return {
    chatterTweaks: value.chatterTweaks,
    chatterReplacer: value.chatterReplacer,
    queryLogin: value.queryLogin,
  };
}

function parsePostAgeColors(value: unknown): PostAgeColorRule[] | undefined {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    return undefined;
  }
  const rules: PostAgeColorRule[] = [];
  for (const item of value) {
    if (!isObject(item)) {
      return undefined;
    }
    const { daysAgo, color } = item;
    if (typeof daysAgo !== 'number' || !Number.isInteger(daysAgo) || daysAgo < 0 || typeof color !== 'string' || !isHexColor(color)) {
      return undefined;
    }
    rules.push({ daysAgo, color });
  }
  return normalizePostAgeColorRules(rules);
}

function parseTweaks(value: unknown, allowMissingExpandComments: boolean): ChatterTweaks | undefined {
  if (!isObject(value) || typeof value.autoExpand !== 'boolean' || typeof value.hideSidebar !== 'boolean') {
    return undefined;
  }
  const postAgeColors = parsePostAgeColors(value.postAgeColors);
  if (postAgeColors === undefined) {
    return undefined;
  }
  if (value.expandComments === undefined) {
    if (!allowMissingExpandComments) {
      return undefined;
    }
    return { autoExpand: value.autoExpand, expandComments: true, hideSidebar: value.hideSidebar, postAgeColors };
  }
  if (typeof value.expandComments !== 'boolean') {
    return undefined;
  }
  return {
    autoExpand: value.autoExpand,
    expandComments: value.expandComments,
    hideSidebar: value.hideSidebar,
    postAgeColors,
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

function parseRules(value: unknown): ReplacementRule[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const rules: ReplacementRule[] = [];
  for (const item of value) {
    const rule = parseRule(item);
    if (rule === undefined) {
      return undefined;
    }
    if (!rules.some((other) => (other.host ?? '') === (rule.host ?? '') && other.source === rule.source)) {
      rules.push(rule);
    }
  }
  return rules;
}

function parseLegacyMentionsReplacer(value: unknown): ReplacementRule[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const rules: ReplacementRule[] = [];
  for (const item of value) {
    if (!isObject(item)) {
      return undefined;
    }
    const { id, env, key, name, sfid } = item;
    if (
      typeof env !== 'string' ||
      typeof key !== 'string' ||
      typeof name !== 'string' ||
      typeof sfid !== 'string' ||
      (id !== undefined && typeof id !== 'string')
    ) {
      return undefined;
    }
    const host = normalizeChatterHost(env);
    if (host === undefined) {
      return undefined;
    }
    const rule = parseRule({ id, type: 'mention', host, source: key, name, sfid });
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

  const isReadableChatter = data.format === LEGACY_READABLE_CHATTER_FORMAT;
  const isMentionsReplacer = data.format === LEGACY_MENTIONS_REPLACER_FORMAT;
  if (data.format !== FORMAT && !isReadableChatter && !isMentionsReplacer) {
    return invalid;
  }
  if (data.version > VERSION) {
    return { ok: false, error: 'unsupportedVersion' };
  }

  if (isReadableChatter) {
    const chatterTweaks = parseTweaks(data.chatterTweaks, true);
    const pageScope = parsePageScope(data.pageScope);
    if (chatterTweaks === undefined || pageScope === undefined) {
      return invalid;
    }
    return {
      ok: true,
      imported: {
        mode: 'merge',
        source: 'readable-chatter',
        chatterTweaks: { autoExpand: chatterTweaks.autoExpand, hideSidebar: chatterTweaks.hideSidebar },
        pageScope,
      },
    };
  }

  if (isMentionsReplacer) {
    const chatterReplacer = parseLegacyMentionsReplacer(data.mentions);
    if (chatterReplacer === undefined) {
      return invalid;
    }
    return {
      ok: true,
      imported: {
        mode: 'merge',
        source: 'mentions-replacer',
        chatterReplacer,
      },
    };
  }

  const modules = parseModules(data.modules);
  const chatterTweaks = parseTweaks(data.chatterTweaks, false);
  const pageScope = parsePageScope(data.pageScope);
  const chatterReplacer = parseRules(data.chatterReplacer);
  if (modules === undefined || chatterTweaks === undefined || pageScope === undefined || chatterReplacer === undefined) {
    return invalid;
  }
  return { ok: true, imported: { mode: 'replace', settings: { modules, chatterTweaks, pageScope, chatterReplacer } } };
}

/** 現在の設定へインポート結果を反映した新しい設定を作る。 */
export function applyImportedSettings(current: Settings, imported: ImportedSettings): Settings {
  if (imported.mode === 'replace') {
    return imported.settings;
  }
  if (imported.source === 'readable-chatter') {
    const entries = [...current.pageScope.entries];
    for (const entry of imported.pageScope.entries) {
      if (!entries.some((other) => other.host === entry.host && isSameRecordId(other.recordId, entry.recordId))) {
        entries.push(entry);
      }
    }
    return {
      ...current,
      chatterTweaks: {
        ...current.chatterTweaks,
        autoExpand: imported.chatterTweaks.autoExpand,
        hideSidebar: imported.chatterTweaks.hideSidebar,
      },
      pageScope: {
        mode: imported.pageScope.mode,
        entries,
      },
    };
  }

  const rules = [...current.chatterReplacer];
  for (const rule of imported.chatterReplacer) {
    if (!rules.some((other) => (other.host ?? '') === (rule.host ?? '') && other.source === rule.source)) {
      rules.push(rule);
    }
  }
  return {
    ...current,
    chatterReplacer: rules,
  };
}
