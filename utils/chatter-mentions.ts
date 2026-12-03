import { pageLabelFromTitle } from './page-scope.ts';
import { isChatterHost, isRecordId, normalizeChatterHost, recordKind } from './record-url.ts';

export type MentionEntry = {
  id: string;
  /** 対象組織のホスト名(小文字)。 */
  host: string;
  /** 置換元の文字列(例: `@{山田太郎}`)。 */
  key: string;
  /** メンションの表示名。 */
  name: string;
  /** メンション先の Salesforce ID(15 桁または 18 桁)。 */
  sfid: string;
};

export type MentionDraft = Omit<MentionEntry, 'id'>;

export type MentionValidationError = 'emptyField' | 'invalidHost' | 'invalidSfid' | 'duplicateKey';

export type MentionValidationResult = { ok: true; value: MentionDraft } | { ok: false; error: MentionValidationError };

/** メンション登録フォームの入力値を正規化し、妥当性を検査する。 */
export function validateMentionDraft(draft: MentionDraft, existing: readonly MentionEntry[], ignoreId?: string): MentionValidationResult {
  const key = draft.key.trim();
  const name = draft.name.trim();
  const sfid = draft.sfid.trim();
  const rawHost = draft.host.trim();

  if (rawHost === '' || key === '' || name === '' || sfid === '') {
    return { ok: false, error: 'emptyField' };
  }
  const host = normalizeChatterHost(rawHost);
  if (host === undefined) {
    return { ok: false, error: 'invalidHost' };
  }
  if (!isRecordId(sfid)) {
    return { ok: false, error: 'invalidSfid' };
  }
  if (existing.some((item) => item.id !== ignoreId && item.host === host && item.key === key)) {
    return { ok: false, error: 'duplicateKey' };
  }
  return { ok: true, value: { host, key, name, sfid } };
}

// ユーザーとグループのレコードページ URL は `/lightning/r/(User|CollaborationGroup)/<ID>/view`、
// またはオブジェクト名省略の `/lightning/r/<ID>/view` の形。
const MENTION_RECORD_PATH = /^\/lightning\/r\/(?:(?:User|CollaborationGroup)\/)?([A-Za-z0-9]{15}(?:[A-Za-z0-9]{3})?)(?:\/|$)/;

/**
 * ユーザーまたはグループのレコードページを開いている場合、メンション登録フォームの初期値を返す。
 * それ以外のページでは undefined を返す。
 */
export function extractMentionCandidate(url: string, title: string): MentionDraft | undefined {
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
    host,
    key: name !== '' ? `@{${name}}` : '',
    name,
    sfid,
  };
}

export type ReplacementSegment = { kind: 'text'; value: string } | { kind: 'mention'; mention: MentionEntry };

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function splitByKey(text: string, key: string): { kind: 'matched' | 'other'; value: string }[] {
  const escaped = escapeRegex(key);
  const regex = new RegExp(`(^${escaped}(?=\\s)|(?<=\\s)${escaped}$|(?<=\\s)${escaped}(?=\\s)|^${escaped}$)`);
  const parts: { kind: 'matched' | 'other'; value: string }[] = [];
  let rest = text;
  while (rest.length > 0) {
    const index = rest.search(regex);
    if (index < 0) {
      parts.push({ kind: 'other', value: rest });
      break;
    }
    if (index > 0) {
      parts.push({ kind: 'other', value: rest.slice(0, index) });
    }
    parts.push({ kind: 'matched', value: rest.slice(index, index + key.length) });
    rest = rest.slice(index + key.length);
  }
  return parts;
}

/**
 * 1 つのテキストノードの内容に対して、登録済みメンションの置換結果を計算する。
 * 置換対象がなければ undefined を返す。
 */
export function planTextReplacements(text: string, mentions: readonly MentionEntry[]): ReplacementSegment[] | undefined {
  if (text === '' || mentions.length === 0) {
    return undefined;
  }

  const byKey = new Map<string, MentionEntry>();
  const keys: string[] = [];
  for (const mention of mentions) {
    if (!byKey.has(mention.key)) {
      byKey.set(mention.key, mention);
      keys.push(mention.key);
    }
  }

  let segments: ReplacementSegment[] = [{ kind: 'text', value: text }];
  let changed = false;

  for (const key of keys) {
    const mention = byKey.get(key);
    if (mention === undefined) {
      continue;
    }
    const next: ReplacementSegment[] = [];
    for (const segment of segments) {
      if (segment.kind === 'mention') {
        next.push(segment);
        continue;
      }
      for (const part of splitByKey(segment.value, key)) {
        if (part.kind === 'matched') {
          next.push({ kind: 'mention', mention });
          changed = true;
        } else {
          next.push({ kind: 'text', value: part.value });
        }
      }
    }
    segments = next;
  }

  return changed ? segments : undefined;
}
