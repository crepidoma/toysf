import { isChatterOriginPattern, isLightningOriginPattern } from './record-url.ts';

export type ModuleId = 'chatterTweaks' | 'chatterMentions' | 'queryLogin';

/** モジュールごとの有効、無効の設定。 */
export type ModulesState = {
  /** Chatter 表示改善(投稿の自動展開、右側の列の非表示)。 */
  chatterTweaks: boolean;
  /** Chatter メンション置換(キーワードのメンション変換)。 */
  chatterMentions: boolean;
  /** クエリー文字列ログイン補助(既定でオフ。任意権限が必要)。 */
  queryLogin: boolean;
};

export const DEFAULT_MODULES: ModulesState = {
  chatterTweaks: true,
  chatterMentions: true,
  queryLogin: false,
};

export type ManagedScriptDefinition = {
  id: string;
  js: string[];
  runAt: 'document_start' | 'document_idle';
  world?: 'MAIN' | 'ISOLATED';
};

export type PlannedScriptRegistration = ManagedScriptDefinition & {
  matches: string[];
};

// 利用者が許可した組織にだけ登録する content script。ファイル名は、WXT が entrypoints の名前から付ける。
const CHATTER_TWEAKS_SCRIPTS: readonly ManagedScriptDefinition[] = [
  { id: 'chatter-tweaks', js: ['content-scripts/chatter-tweaks.js'], runAt: 'document_idle' },
  { id: 'chatter-focus', js: ['content-scripts/chatter-focus.js'], runAt: 'document_start', world: 'MAIN' },
];

const CHATTER_MENTIONS_SCRIPTS: readonly ManagedScriptDefinition[] = [
  { id: 'chatter-mentions', js: ['content-scripts/chatter-mentions.js'], runAt: 'document_idle' },
];

/** background で登録・解除を管理する content script の ID 一覧。 */
export const ALL_MANAGED_SCRIPT_IDS: readonly string[] = [...CHATTER_TWEAKS_SCRIPTS, ...CHATTER_MENTIONS_SCRIPTS].map((script) => script.id);

/** 有効なモジュールと許可済みのホスト権限から、登録する content script の一覧を計算する。 */
export function planRegisteredScripts(modules: ModulesState, grantedOrigins: readonly string[]): PlannedScriptRegistration[] {
  const registrations: PlannedScriptRegistration[] = [];

  if (modules.chatterTweaks) {
    const lightningMatches = grantedOrigins.filter((origin) => isLightningOriginPattern(origin));
    if (lightningMatches.length > 0) {
      for (const script of CHATTER_TWEAKS_SCRIPTS) {
        registrations.push({ ...script, matches: lightningMatches });
      }
    }
  }

  if (modules.chatterMentions) {
    const chatterMatches = grantedOrigins.filter((origin) => isChatterOriginPattern(origin));
    if (chatterMatches.length > 0) {
      for (const script of CHATTER_MENTIONS_SCRIPTS) {
        registrations.push({ ...script, matches: chatterMatches });
      }
    }
  }

  return registrations;
}
