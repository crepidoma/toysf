import type { ReplacementRule } from './chatter-replacer.ts';
import { DEFAULT_MODULES, type ModulesState } from './modules.ts';
import type { PageScope } from './page-scope.ts';
import type { PostAgeColorRule } from './post-age-color.ts';

export type ChatterTweaks = {
  /** 「投稿を展開」を自動でクリックする。 */
  autoExpand: boolean;
  /** 「コメントをさらに表示」を自動でクリックする。 */
  expandComments: boolean;
  /** 右側の列 (グループの詳細、ファイル、メンバーなど) を隠す。 */
  hideSidebar: boolean;
  /** 投稿・コメントの経過日数に応じた背景色ルール。 */
  postAgeColors: PostAgeColorRule[];
};

export const DEFAULT_CHATTER_TWEAKS: ChatterTweaks = {
  autoExpand: true,
  expandComments: true,
  hideSidebar: true,
  postAgeColors: [],
};

export const vault = {
  modules: storage.defineItem<ModulesState>('local:modules', {
    fallback: DEFAULT_MODULES,
    version: 1,
  }),
  chatterTweaks: storage.defineItem<ChatterTweaks>('local:chatterTweaks', {
    fallback: DEFAULT_CHATTER_TWEAKS,
    version: 2,
    migrations: {
      2: (old: Omit<ChatterTweaks, 'postAgeColors'> & Partial<Pick<ChatterTweaks, 'postAgeColors'>>): ChatterTweaks => ({
        ...DEFAULT_CHATTER_TWEAKS,
        ...old,
        postAgeColors: old.postAgeColors ?? [],
      }),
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
