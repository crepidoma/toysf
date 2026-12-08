export type PostAgeColorRule = {
  /** 何日前の投稿・コメントに適用するか (0 = 今日、1 = 昨日)。0 以上の整数。 */
  daysAgo: number;
  /** CSS の 6 桁 HEX カラー (例: "#fff8db")。 */
  color: string;
};

export type TimestampInput = {
  /** <time datetime="..."> または a.cuf-timestamp の data-live-timestamp 属性の値。 */
  iso?: string | null;
  /** 要素の表示テキスト (iso がない場合のフォールバック)。 */
  text?: string | null;
};

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const MS_PER_DAY = 86_400_000;

const RELATIVE_TIME_UNITS: readonly [RegExp, number][] = [
  [/^(\d+)\s*(?:秒前|seconds?\s+ago|secs?\s+ago|s\s+ago)/i, 1000],
  [/^(\d+)\s*(?:分前|minutes?\s+ago|mins?\s+ago|m\s+ago)/i, 60_000],
  [/^(\d+)\s*(?:時間前|hours?\s+ago|hrs?\s+ago|h\s+ago)/i, 3_600_000],
];

const ENGLISH_MONTHS: Readonly<Record<string, number>> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

/** 6 桁の HEX カラー (#rrggbb) かを判定する。 */
export function isHexColor(value: string): boolean {
  return HEX_COLOR.test(value);
}

/** ルール一覧を正規化する (色は小文字にし、daysAgo の重複は先頭を残して昇順に並べる)。 */
export function normalizePostAgeColorRules(rules: readonly PostAgeColorRule[]): PostAgeColorRule[] {
  const seen = new Set<number>();
  const normalized: PostAgeColorRule[] = [];
  for (const rule of rules) {
    if (!Number.isInteger(rule.daysAgo) || rule.daysAgo < 0 || !isHexColor(rule.color)) {
      continue;
    }
    if (seen.has(rule.daysAgo)) {
      continue;
    }
    seen.add(rule.daysAgo);
    normalized.push({ daysAgo: rule.daysAgo, color: rule.color.toLowerCase() });
  }
  return normalized.sort((a, b) => a.daysAgo - b.daysAgo);
}

/** 経過日数に一致する背景色を返す。一致するルールがなければ undefined。 */
export function resolvePostAgeColor(daysAgo: number | undefined, rules: readonly PostAgeColorRule[]): string | undefined {
  if (daysAgo === undefined) {
    return undefined;
  }
  return rules.find((rule) => rule.daysAgo === daysAgo)?.color;
}

/** ローカルタイムゾーンのカレンダー日付の差 (now - target) を日数で返す。未来日や不正な日付は undefined。 */
function localCalendarDayDiff(year: number, month: number, day: number, now: Date): number | undefined {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return undefined;
  }
  // 2 月 30 日などの存在しない日付を弾くため、Date に変換して年月日が一致するか確認する。
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return undefined;
  }
  const nowUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const targetUtc = check.getTime();
  const diff = Math.round((nowUtc - targetUtc) / MS_PER_DAY);
  return diff >= 0 ? diff : undefined;
}

function daysAgoFromDate(date: Date, now: Date): number | undefined {
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }
  return localCalendarDayDiff(date.getFullYear(), date.getMonth() + 1, date.getDate(), now);
}

/** 表示テキストから経過日数を解釈する。ISO タイムスタンプが DOM にない古い投稿のフォールバック用。 */
function daysAgoFromText(rawText: string, now: Date): number | undefined {
  const text = rawText.trim();
  if (text === '') {
    return undefined;
  }

  // 日本語・英語の相対表記
  if (/^(?:just\s+now|today)\b/i.test(text) || /^(?:たった今|今|今日)(?:\s|\(|$|に)/.test(text)) {
    return 0;
  }
  if (/^yesterday\b/i.test(text) || /^昨日(?:\s|\(|$|に)/.test(text)) {
    return 1;
  }

  for (const [pattern, unitMs] of RELATIVE_TIME_UNITS) {
    const match = pattern.exec(text);
    if (match !== null) {
      return daysAgoFromDate(new Date(now.getTime() - Number(match[1]) * unitMs), now);
    }
  }
  const daysMatch = /^(\d+)\s*(?:日前|days?\s+ago|d\s+ago)/i.exec(text);
  if (daysMatch !== null) {
    return Number(daysMatch[1]);
  }

  // YYYY/MM/DD, YYYY-MM-DD, YYYY年M月D日 (例: "2026/12/04(20:01)", "2026/12/02(18:02) に編集されました")
  const ymdMatch = /(\d{4})[/\-年]\s*(\d{1,2})[/\-月]\s*(\d{1,2})日?/.exec(text);
  if (ymdMatch !== null) {
    return localCalendarDayDiff(Number(ymdMatch[1]), Number(ymdMatch[2]), Number(ymdMatch[3]), now);
  }

  // 英語の月名表記: "December 4, 2026 at 7:24 PM", "Dec 4, 2026"
  const monthDayYearMatch = /\b([A-Za-z]+)\.?\s+(\d{1,2}),\s*(\d{4})\b/.exec(text);
  if (monthDayYearMatch !== null && monthDayYearMatch[1] !== undefined) {
    const month = ENGLISH_MONTHS[monthDayYearMatch[1].toLowerCase()];
    if (month !== undefined) {
      return localCalendarDayDiff(Number(monthDayYearMatch[3]), month, Number(monthDayYearMatch[2]), now);
    }
  }

  // 英語の日・月名・年表記: "4 December 2026", "4 Dec 2026"
  const dayMonthYearMatch = /\b(\d{1,2})\s+([A-Za-z]+)\.?\s+(\d{4})\b/.exec(text);
  if (dayMonthYearMatch !== null && dayMonthYearMatch[2] !== undefined) {
    const month = ENGLISH_MONTHS[dayMonthYearMatch[2].toLowerCase()];
    if (month !== undefined) {
      return localCalendarDayDiff(Number(dayMonthYearMatch[3]), month, Number(dayMonthYearMatch[1]), now);
    }
  }

  // 米国ロケールの M/D/YYYY 表記 (例: "12/4/2026, 7:24 PM")
  const mdyMatch = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(text);
  if (mdyMatch !== null) {
    return localCalendarDayDiff(Number(mdyMatch[3]), Number(mdyMatch[1]), Number(mdyMatch[2]), now);
  }

  return undefined;
}

/**
 * タイムスタンプが現在日時から何日前かをローカルタイムゾーンのカレンダー日付の差で返す。
 * 今日なら 0、昨日なら 1。未来の日時や解釈できない値は undefined。
 */
export function calculateDaysAgo(input: TimestampInput, now: Date = new Date()): number | undefined {
  if (input.iso !== undefined && input.iso !== null && input.iso.trim() !== '') {
    const fromIso = daysAgoFromDate(new Date(input.iso.trim()), now);
    if (fromIso !== undefined) {
      return fromIso;
    }
  }
  if (input.text !== undefined && input.text !== null) {
    return daysAgoFromText(input.text, now);
  }
  return undefined;
}
