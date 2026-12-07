import { addDay, format as formatTempo } from '@formkit/tempo';

import { pageLabelFromTitle } from './page-scope.ts';
import { isChatterHost, isRecordId, normalizeChatterHost, recordKind } from './record-url.ts';

type RuleBase = {
  id: string;
  /** 置換元の文字列 (例: `@{山田 太郎}`、`@daily`、`{{today}}`)。 */
  source: string;
};

export type MentionRule = RuleBase & {
  type: 'mention';
  /** 対象組織のホスト名 (小文字)。メンションは組織ごとに ID が異なるため必須。 */
  host: string;
  /** メンションの表示名。 */
  name: string;
  /** メンション先の Salesforce ID (15 桁または 18 桁)。 */
  sfid: string;
};

export type StaticRule = RuleBase & {
  type: 'static';
  /** 対象組織のホスト名 (小文字)。未指定なら全組織共通。 */
  host?: string;
  /** 置換後の文字列 (複数行可)。 */
  target: string;
};

export type DateRule = RuleBase & {
  type: 'date';
  /** 対象組織のホスト名 (小文字)。未指定なら全組織共通。 */
  host?: string;
  /** `@formkit/tempo` の日時フォーマット (例: `YYYY/MM/DD`)。 */
  format: string;
  /** 当日からの日数オフセット (例: `-1` で昨日、`1` で明日)。 */
  offset: number;
};

export type ReplacementRule = MentionRule | StaticRule | DateRule;

export type MentionRuleDraft = Omit<MentionRule, 'id'>;
export type StaticRuleDraft = Omit<StaticRule, 'id'>;
export type DateRuleDraft = Omit<DateRule, 'id'>;
export type ReplacementRuleDraft = MentionRuleDraft | StaticRuleDraft | DateRuleDraft;

export type RuleValidationError = 'emptyField' | 'invalidHost' | 'invalidSfid' | 'invalidOffset' | 'invalidFormat' | 'duplicateSource';

export type RuleValidationResult = { ok: true; value: ReplacementRuleDraft } | { ok: false; error: RuleValidationError };

/** 日時ルールの入力候補として提示する代表的なフォーマット。 */
export const DATE_FORMAT_PRESETS: readonly string[] = ['YYYY/MM/DD', 'YYYY-MM-DD', 'MM/DD (ddd)', 'YYYY/MM/DD HH:mm'];

/** `@formkit/tempo` を使ってオフセット付きの日時をフォーマットする。不正な形式なら undefined。 */
export function formatDateRule(baseDate: Date, formatStr: string, offsetDays: number, locale: string): string | undefined {
  const trimmed = formatStr.trim();
  if (trimmed === '' || !Number.isInteger(offsetDays)) {
    return undefined;
  }
  try {
    const targetDate = offsetDays === 0 ? baseDate : addDay(baseDate, offsetDays);
    return formatTempo(targetDate, trimmed, locale);
  } catch {
    return undefined;
  }
}

/** 置換ルール登録・編集フォームの入力値を正規化し、妥当性を検査する。 */
export function validateReplacementDraft(draft: ReplacementRuleDraft, existing: readonly ReplacementRule[], ignoreId?: string): RuleValidationResult {
  const source = draft.source.trim();
  if (source === '') {
    return { ok: false, error: 'emptyField' };
  }

  let host: string | undefined;
  const rawHost = (draft.host ?? '').trim();
  if (draft.type === 'mention') {
    if (rawHost === '') {
      return { ok: false, error: 'emptyField' };
    }
    host = normalizeChatterHost(rawHost);
    if (host === undefined) {
      return { ok: false, error: 'invalidHost' };
    }
  } else if (rawHost !== '') {
    host = normalizeChatterHost(rawHost);
    if (host === undefined) {
      return { ok: false, error: 'invalidHost' };
    }
  }

  if (existing.some((item) => item.id !== ignoreId && (item.host ?? '') === (host ?? '') && item.source === source)) {
    return { ok: false, error: 'duplicateSource' };
  }

  switch (draft.type) {
    case 'mention': {
      const name = draft.name.trim();
      const sfid = draft.sfid.trim();
      if (name === '' || sfid === '') {
        return { ok: false, error: 'emptyField' };
      }
      if (!isRecordId(sfid)) {
        return { ok: false, error: 'invalidSfid' };
      }
      return { ok: true, value: { type: 'mention', host: host as string, source, name, sfid } };
    }
    case 'static': {
      if (draft.target === '') {
        return { ok: false, error: 'emptyField' };
      }
      return {
        ok: true,
        value: host !== undefined ? { type: 'static', host, source, target: draft.target } : { type: 'static', source, target: draft.target },
      };
    }
    case 'date': {
      const format = draft.format.trim();
      if (format === '') {
        return { ok: false, error: 'emptyField' };
      }
      if (!Number.isInteger(draft.offset)) {
        return { ok: false, error: 'invalidOffset' };
      }
      if (formatDateRule(new Date(), format, draft.offset, 'en') === undefined) {
        return { ok: false, error: 'invalidFormat' };
      }
      return {
        ok: true,
        value:
          host !== undefined ? { type: 'date', host, source, format, offset: draft.offset } : { type: 'date', source, format, offset: draft.offset },
      };
    }
  }
}

// ユーザーとグループのレコードページ URL は `/lightning/r/(User|CollaborationGroup)/<ID>/view`、
// オブジェクト名省略の `/lightning/r/<ID>/view`、または `/lightning/page/chatter/record/<ID>` の形。
const MENTION_RECORD_PATH =
  /^\/lightning\/(?:r\/(?:(?:User|CollaborationGroup)\/)?|page\/chatter\/record\/)([A-Za-z0-9]{15}(?:[A-Za-z0-9]{3})?)(?:\/|$)/;

/**
 * ユーザーまたはグループのレコードページを開いている場合、メンション登録フォームの初期値を返す。
 * それ以外のページでは undefined を返す。
 */
export function extractMentionCandidate(url: string, title: string): MentionRuleDraft | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:' || !isChatterHost(parsed.hostname)) {
    return undefined;
  }
  const sfid = MENTION_RECORD_PATH.exec(parsed.pathname)?.[1];
  if (sfid === undefined) {
    return undefined;
  }
  const kind = recordKind(sfid);
  if (kind !== 'user' && kind !== 'group') {
    return undefined;
  }
  const name = pageLabelFromTitle(title).trim();
  const host = parsed.hostname.toLowerCase();
  return {
    type: 'mention',
    host,
    source: name !== '' ? `@{${name}}` : '',
    name,
    sfid,
  };
}

/**
 * 対象ホストで有効なルールを解決し、1 パス目 (定型文) と 2 パス目 (メンション・日時) に分ける。
 * 同じ置換元が特定組織と全組織共通の両方にある場合は、特定組織のルールを優先する。
 */
export function resolveRulesForHost(
  rules: readonly ReplacementRule[],
  host: string,
): { staticRules: StaticRule[]; leafRules: (MentionRule | DateRule)[] } {
  const normalizedHost = host.toLowerCase();
  const specificSources = new Set<string>();
  const applicable: ReplacementRule[] = [];

  for (const rule of rules) {
    if (rule.host === normalizedHost) {
      specificSources.add(rule.source);
      applicable.push(rule);
    }
  }
  for (const rule of rules) {
    if (rule.host === undefined && !specificSources.has(rule.source)) {
      applicable.push(rule);
    }
  }

  const staticRules: StaticRule[] = [];
  const leafRules: (MentionRule | DateRule)[] = [];
  for (const rule of applicable) {
    if (rule.type === 'static') {
      staticRules.push(rule);
    } else {
      leafRules.push(rule);
    }
  }

  // 長いキーワードから先にマッチさせることで、共通接頭辞を持つルール同士の誤爆を防ぐ。
  const byLengthDesc = (a: ReplacementRule, b: ReplacementRule) => b.source.length - a.source.length;
  staticRules.sort(byLengthDesc);
  leafRules.sort(byLengthDesc);
  return { staticRules, leafRules };
}

export type ReplacementSegment = { kind: 'text'; value: string } | { kind: 'br' } | { kind: 'mention'; mention: MentionRule };

export type ReplacementContext = {
  now: Date;
  locale: string;
};

type SplitPart = { kind: 'text'; value: string } | { kind: 'matched'; rule: ReplacementRule };

function splitTextByRule(text: string, rule: ReplacementRule): SplitPart[] {
  const key = rule.source;
  const parts: SplitPart[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const index = text.indexOf(key, cursor);
    if (index < 0) {
      parts.push({ kind: 'text', value: text.slice(cursor) });
      break;
    }
    if (index > cursor) {
      parts.push({ kind: 'text', value: text.slice(cursor, index) });
    }
    parts.push({ kind: 'matched', rule });
    cursor = index + key.length;
  }

  return parts;
}

function pushText(segments: ReplacementSegment[], value: string): void {
  if (value.length === 0) {
    return;
  }
  const last = segments.at(-1);
  if (last?.kind === 'text') {
    last.value += value;
  } else {
    segments.push({ kind: 'text', value });
  }
}

function appendMultilineText(segments: ReplacementSegment[], value: string): void {
  const lines = value.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (i > 0) {
      segments.push({ kind: 'br' });
    }
    const line = lines[i];
    if (line !== undefined) {
      pushText(segments, line);
    }
  }
}

/**
 * 1 つのテキストノードの内容に対して、渡されたルール群を単純一致 (長いキーワード優先) で適用する。
 * 置換が 1 件も発生しなければ undefined を返す。
 */
export function applyRulesToText(text: string, rules: readonly ReplacementRule[], context: ReplacementContext): ReplacementSegment[] | undefined {
  if (text === '' || rules.length === 0) {
    return undefined;
  }

  const ordered = [...rules].sort((a, b) => b.source.length - a.source.length);
  let parts: SplitPart[] = [{ kind: 'text', value: text }];
  let anyMatched = false;

  for (const rule of ordered) {
    const next: SplitPart[] = [];
    for (const part of parts) {
      if (part.kind === 'matched') {
        next.push(part);
        continue;
      }
      for (const piece of splitTextByRule(part.value, rule)) {
        if (piece.kind === 'matched') {
          anyMatched = true;
        }
        next.push(piece);
      }
    }
    parts = next;
  }

  if (!anyMatched) {
    return undefined;
  }

  const segments: ReplacementSegment[] = [];
  let changed = false;

  for (const part of parts) {
    if (part.kind === 'text') {
      pushText(segments, part.value);
      continue;
    }

    const { rule } = part;
    if (rule.type === 'mention') {
      segments.push({ kind: 'mention', mention: rule });
      changed = true;
      continue;
    }

    if (rule.type === 'static') {
      appendMultilineText(segments, rule.target);
      changed = true;
      continue;
    }

    const formatted = formatDateRule(context.now, rule.format, rule.offset, context.locale);
    if (formatted === undefined) {
      pushText(segments, rule.source);
      continue;
    }
    pushText(segments, formatted);
    changed = true;
  }

  return changed ? segments : undefined;
}
