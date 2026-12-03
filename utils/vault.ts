import type { MentionEntry } from './chatter-mentions.ts';
import { DEFAULT_MODULES, type ModulesState } from './modules.ts';
import type { PageScope } from './page-scope.ts';

export type ChatterTweaks = {
  /** 「投稿を展開」を自動でクリックする。 */
  autoExpand: boolean;
  /** 右側の列(グループの詳細、ファイル、メンバーなど)を隠す。 */
  hideSidebar: boolean;
};

export const vault = {
  modules: storage.defineItem<ModulesState>('local:modules', {
    fallback: DEFAULT_MODULES,
    version: 2,
    migrations: {
      2: (prev: Partial<ModulesState>) => ({ ...DEFAULT_MODULES, ...prev }),
    },
  }),
  chatterTweaks: storage.defineItem<ChatterTweaks>('local:chatterTweaks', {
    fallback: { autoExpand: true, hideSidebar: true },
    version: 1,
  }),
  pageScope: storage.defineItem<PageScope>('local:pageScope', {
    fallback: { mode: 'allow', entries: [] },
    version: 1,
  }),
  chatterMentions: storage.defineItem<MentionEntry[]>('local:chatterMentions', {
    fallback: [],
    version: 1,
  }),
} as const;
