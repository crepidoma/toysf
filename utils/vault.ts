import type { ReplacementRule } from './chatter-replacer.ts';
import { DEFAULT_MODULES, type ModulesState } from './modules.ts';
import type { PageScope } from './page-scope.ts';

export type ChatterTweaks = {
  /** 「投稿を展開」を自動でクリックする。 */
  autoExpand: boolean;
  /** 「コメントをさらに表示」を自動でクリックする。 */
  expandComments: boolean;
  /** 右側の列 (グループの詳細、ファイル、メンバーなど) を隠す。 */
  hideSidebar: boolean;
};

export const DEFAULT_CHATTER_TWEAKS: ChatterTweaks = {
  autoExpand: true,
  expandComments: true,
  hideSidebar: true,
};

type LegacyModules = Partial<ModulesState> & { chatterMentions?: boolean };

export const vault = {
  modules: storage.defineItem<ModulesState>('local:modules', {
    fallback: DEFAULT_MODULES,
    version: 3,
    migrations: {
      2: (prev: LegacyModules) => ({ ...DEFAULT_MODULES, ...prev }),
      3: (prev: LegacyModules) => ({
        chatterTweaks: prev.chatterTweaks ?? DEFAULT_MODULES.chatterTweaks,
        chatterReplacer: prev.chatterReplacer ?? prev.chatterMentions ?? DEFAULT_MODULES.chatterReplacer,
        queryLogin: prev.queryLogin ?? DEFAULT_MODULES.queryLogin,
      }),
    },
  }),
  chatterTweaks: storage.defineItem<ChatterTweaks>('local:chatterTweaks', {
    fallback: DEFAULT_CHATTER_TWEAKS,
    version: 2,
    migrations: {
      2: (prev: Partial<ChatterTweaks>) => ({ ...DEFAULT_CHATTER_TWEAKS, ...prev }),
    },
  }),
  pageScope: storage.defineItem<PageScope>('local:pageScope', {
    fallback: { mode: 'allow', entries: [] },
    version: 1,
  }),
  chatterReplacer: storage.defineItem<ReplacementRule[]>('local:chatterReplacer', {
    fallback: [],
    version: 1,
  }),
} as const;
