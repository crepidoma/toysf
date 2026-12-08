// Lightning は前に開いた画面も DOM に残し、画面ごとに .oneContent の要素を持つ。表示中の画面には .active が付く。
// URL が変わった時点では、まだ移動前の画面が .active のままなので、.active だけでは補正する画面を決められない。
// レコードページでは、URL のレコードのフィードを含む画面を補正の対象にする。
const PAGE_SELECTOR = '.oneContent';
const ACTIVE_PAGE_SELECTOR = '.oneContent.active';

// style.css で、この属性を付けた画面の右側の列を隠す。
const HIDE_SIDEBAR_ATTRIBUTE = 'data-sf-toys-hide-sidebar';
// style.css で、この属性と CSS 変数を付けた投稿・コメントの背景色を変える。
const AGE_BG_ATTRIBUTE = 'data-sf-toys-age-bg';
const AGE_BG_CSS_VAR = '--sf-toys-age-bg';
// 投稿本体 (コメント欄 .cuf-feedback を含まない部分) とそのタイムスタンプ。
const POST_ELEMENT_SELECTOR = '.cuf-element';
const POST_BODY_SELECTOR = 'article.cuf-feedElement';
const POST_TIMESTAMP_SELECTOR = '.cuf-feedItemHeader a.cuf-timestamp';
// コメント行とそのタイムスタンプ。
const COMMENT_ROW_SELECTOR = 'li.cuf-commentLi';
const COMMENT_TIMESTAMP_SELECTOR = 'time[datetime], .cuf-timestamp';
// 日付が変わったときに背景色を更新するための定期チェック間隔 (ms)。
const DATE_ROLLOVER_INTERVAL_MS = 60_000;
// style.css で隠す右側の列。
const SIDEBAR_SELECTOR = '.row-main > .region-sidebar-right';
// カスタムオブジェクトなどのレコードページでは、フィードが右側の列(「Chatter」タブ)にあることがある。
// その画面で右側の列を隠すとフィードも見えなくなるので、右側の列は隠さない。
// :scope を付けて、画面(.oneContent)より外側にある要素とは照合しないようにする。
const FEED_IN_SIDEBAR_SELECTOR = `:scope ${SIDEBAR_SELECTOR} .cuf-feed`;

// Chatter は長い投稿を省略して描画し、「投稿を展開」のクリックで全文を描き直す。
// 全文は DOM にないので CSS では表示できず、リンクをクリックする必要がある。
// 省略していない投稿とコメントにもリンクはあり、そちらには .hidden が付く。
const MORE_LINK_SELECTOR = 'a.cuf-more:not(.hidden)';

// 「コメントをさらに表示」は .cuf-showMoreComments 内の LWC ボタンとして描画される。
const MORE_COMMENTS_BUTTON_SELECTOR = '.cuf-showMoreComments button:not([disabled]):not([aria-disabled="true"])';
const FEED_ITEM_SELECTOR = '.cuf-feedItem, article, .cuf-element';
const COMMENT_ITEM_SELECTOR = '.cuf-commentItem, .cuf-commentLi, [class*="commentItem"]';
// 通信エラー等でボタンが消えない場合に無限クリックしないよう、1 投稿あたりの最大自動展開回数を制限する。
const MAX_COMMENT_EXPAND_CLICKS_PER_ITEM = 20;
// 「コメントをさらに表示」の読み込み完了後に Chatter が非同期で focus() を呼ぶまでの抑止時間 (ms)。
const COMMENT_FOCUS_SUPPRESS_MS = 3000;

export type PageTweaks = {
  /** URL のレコード ID。レコードページ以外では undefined。 */
  recordId: string | undefined;
  autoExpand: boolean;
  expandComments: boolean;
  hideSidebar: boolean;
  postAgeColors: PostAgeColorRule[];
};

export type PageTweaker = {
  /**
   * URL が変わるときに、update より前に呼ぶ。
   * @param leavingUntweakedPage 移動前の画面が、補正しない画面かどうか。
   */
  beforeNavigate(leavingUntweakedPage: boolean): void;
  update(tweaks: PageTweaks): void;
  dispose(): void;
};

export function createPageTweaker(): PageTweaker {
  let tweaks: PageTweaks = { recordId: undefined, autoExpand: false, expandComments: false, hideSidebar: false, postAgeColors: [] };
  // クリックしても描き直されずにリンクが残った場合に、同じリンクを何度もクリックしないようにする。
  const clickedMoreLinks = new WeakSet<Element>();
  // 「コメントをさらに表示」ボタンが複数ページ読み込みで再利用される場合、コメント数が増えたときだけ再クリックする。
  const clickedCommentButtons = new WeakMap<Element, number>();
  const commentClicksPerItem = new WeakMap<Element, number>();
  let commentFocusTimer: number | undefined;
  let rolloverTimer: number | undefined;
  let frameRequested = false;
  // レコードページ以外の画面は .active で特定するが、URL が変わった時点では、まだ移動前の画面が .active のまま。
  // 補正しない画面から移動するときは、移動前の画面を補正してしまわないように、.active でなくなるまで対象から外す。
  let leavingPages = new Set<Element>();

  const clearCommentFocusSuppression = () => {
    if (commentFocusTimer !== undefined) {
      window.clearTimeout(commentFocusTimer);
      commentFocusTimer = undefined;
    }
    document.documentElement.removeAttribute(AUTO_EXPANDING_COMMENTS_ATTRIBUTE);
  };

  const suppressCommentFocusTemporarily = () => {
    document.documentElement.setAttribute(AUTO_EXPANDING_COMMENTS_ATTRIBUTE, '');
    if (commentFocusTimer !== undefined) {
      window.clearTimeout(commentFocusTimer);
    }
    commentFocusTimer = window.setTimeout(clearCommentFocusSuppression, COMMENT_FOCUS_SUPPRESS_MS);
  };

  const targetPages = (): Element[] => {
    if (tweaks.recordId === undefined) {
      for (const page of leavingPages) {
        if (!page.matches(ACTIVE_PAGE_SELECTOR)) {
          leavingPages.delete(page);
        }
      }
      return [...document.querySelectorAll(ACTIVE_PAGE_SELECTOR)].filter((page) => !leavingPages.has(page));
    }
    const feedSelector = feedSelectorForRecord(tweaks.recordId);
    return [...document.querySelectorAll(PAGE_SELECTOR)].filter((page) => page.querySelector(feedSelector) !== null);
  };

  const syncPostAgeColors = (pages: readonly Element[]) => {
    const coloredElements = new Map<HTMLElement, string>();
    if (tweaks.postAgeColors.length > 0) {
      const now = new Date();
      for (const page of pages) {
        for (const post of page.querySelectorAll(POST_ELEMENT_SELECTOR)) {
          const postBody = post.querySelector<HTMLElement>(POST_BODY_SELECTOR);
          const timestamp = post.querySelector(POST_TIMESTAMP_SELECTOR);
          if (postBody === null || timestamp === null) {
            continue;
          }
          const daysAgo = calculateDaysAgo({ iso: timestamp.getAttribute('data-live-timestamp'), text: timestamp.textContent }, now);
          const color = resolvePostAgeColor(daysAgo, tweaks.postAgeColors);
          if (color !== undefined) {
            coloredElements.set(postBody, color);
          }
        }
        for (const comment of page.querySelectorAll<HTMLElement>(COMMENT_ROW_SELECTOR)) {
          const timestamp = comment.querySelector(COMMENT_TIMESTAMP_SELECTOR);
          if (timestamp === null) {
            continue;
          }
          const daysAgo = calculateDaysAgo(
            { iso: timestamp.getAttribute('datetime') ?? timestamp.getAttribute('data-live-timestamp'), text: timestamp.textContent },
            now,
          );
          const color = resolvePostAgeColor(daysAgo, tweaks.postAgeColors);
          if (color !== undefined) {
            coloredElements.set(comment, color);
          }
        }
      }
    }

    for (const element of document.querySelectorAll<HTMLElement>(`[${AGE_BG_ATTRIBUTE}]`)) {
      if (!coloredElements.has(element)) {
        element.removeAttribute(AGE_BG_ATTRIBUTE);
        element.style.removeProperty(AGE_BG_CSS_VAR);
      }
    }
    for (const [element, color] of coloredElements) {
      if (element.getAttribute(AGE_BG_ATTRIBUTE) !== color) {
        element.setAttribute(AGE_BG_ATTRIBUTE, color);
        element.style.setProperty(AGE_BG_CSS_VAR, color);
      }
    }
  };

  const sync = () => {
    frameRequested = false;
    const anyActive = tweaks.autoExpand || tweaks.expandComments || tweaks.hideSidebar || tweaks.postAgeColors.length > 0;
    const pages = anyActive ? targetPages() : [];
    const sidebarPages = tweaks.hideSidebar ? pages.filter((page) => page.querySelector(FEED_IN_SIDEBAR_SELECTOR) === null) : [];

    for (const page of document.querySelectorAll(`[${HIDE_SIDEBAR_ATTRIBUTE}]`)) {
      if (!sidebarPages.includes(page)) {
        page.removeAttribute(HIDE_SIDEBAR_ATTRIBUTE);
      }
    }
    for (const page of sidebarPages) {
      page.setAttribute(HIDE_SIDEBAR_ATTRIBUTE, '');
    }

    syncPostAgeColors(pages);

    if (tweaks.autoExpand) {
      for (const page of pages) {
        for (const link of page.querySelectorAll<HTMLAnchorElement>(MORE_LINK_SELECTOR)) {
          if (!clickedMoreLinks.has(link)) {
            clickedMoreLinks.add(link);
            // Chatter がクリックの処理の中で投稿へフォーカスを移さないように、chatter-focus.content.ts に伝える。
            // click() はページのクリックの処理を同期的に実行するので、戻ったら属性を外す。
            document.documentElement.setAttribute(AUTO_EXPANDING_ATTRIBUTE, '');
            try {
              link.click();
            } finally {
              document.documentElement.removeAttribute(AUTO_EXPANDING_ATTRIBUTE);
            }
          }
        }
      }
    }

    if (tweaks.expandComments) {
      for (const page of pages) {
        for (const button of page.querySelectorAll<HTMLButtonElement>(MORE_COMMENTS_BUTTON_SELECTOR)) {
          const feedItem = button.closest(FEED_ITEM_SELECTOR) ?? page;
          const clicks = commentClicksPerItem.get(feedItem) ?? 0;
          if (clicks >= MAX_COMMENT_EXPAND_CLICKS_PER_ITEM) {
            continue;
          }
          const commentCount = feedItem.querySelectorAll(COMMENT_ITEM_SELECTOR).length;
          if (clickedCommentButtons.get(button) === commentCount) {
            continue;
          }
          clickedCommentButtons.set(button, commentCount);
          commentClicksPerItem.set(feedItem, clicks + 1);
          // 追加コメントの読み込み完了後に非同期で呼ばれる focus() を抑止する。
          suppressCommentFocusTemporarily();
          button.click();
        }
      }
    }
  };

  // 画面の描画や、スクロールによるフィードの追加読み込みのたびに補正し直す。
  // DOM の変化は短時間に大量に起きるため、1 フレームに 1 回にまとめる。
  const observer = new MutationObserver(() => {
    if (!frameRequested) {
      frameRequested = true;
      requestAnimationFrame(sync);
    }
  });

  const stopRolloverTimer = () => {
    if (rolloverTimer !== undefined) {
      window.clearInterval(rolloverTimer);
      rolloverTimer = undefined;
    }
  };

  return {
    beforeNavigate(leavingUntweakedPage) {
      leavingPages = new Set(leavingUntweakedPage ? document.querySelectorAll(ACTIVE_PAGE_SELECTOR) : []);
    },
    update(next) {
      tweaks = next;
      observer.disconnect();
      stopRolloverTimer();
      const hasAgeColors = tweaks.postAgeColors.length > 0;
      if (tweaks.autoExpand || tweaks.expandComments || tweaks.hideSidebar || hasAgeColors) {
        observer.observe(document.body, { childList: true, subtree: true });
      }
      if (hasAgeColors) {
        rolloverTimer = window.setInterval(sync, DATE_ROLLOVER_INTERVAL_MS);
      }
      sync();
    },
    dispose() {
      observer.disconnect();
      stopRolloverTimer();
      clearCommentFocusSuppression();
      tweaks = { recordId: undefined, autoExpand: false, expandComments: false, hideSidebar: false, postAgeColors: [] };
      sync();
    },
  };
}
