// Lightning は前に開いた画面も DOM に残し、画面ごとに .oneContent の要素を持つ。表示中の画面には .active が付く。
// URL が変わった時点では、まだ移動前の画面が .active のままなので、.active だけでは補正する画面を決められない。
// レコードページでは、URL のレコードのフィードを含む画面を補正の対象にする。
const PAGE_SELECTOR = '.oneContent';
const ACTIVE_PAGE_SELECTOR = '.oneContent.active';

// style.css で、この属性を付けた画面の右側の列を隠す。
const HIDE_SIDEBAR_ATTRIBUTE = 'data-sf-toys-hide-sidebar';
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

export type PageTweaks = {
  /** URL のレコード ID。レコードページ以外では undefined。 */
  recordId: string | undefined;
  autoExpand: boolean;
  hideSidebar: boolean;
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
  let tweaks: PageTweaks = { recordId: undefined, autoExpand: false, hideSidebar: false };
  // クリックしても描き直されずにリンクが残った場合に、同じリンクを何度もクリックしないようにする。
  const clicked = new WeakSet<Element>();
  let frameRequested = false;
  // レコードページ以外の画面は .active で特定するが、URL が変わった時点では、まだ移動前の画面が .active のまま。
  // 補正しない画面から移動するときは、移動前の画面を補正してしまわないように、.active でなくなるまで対象から外す。
  let leavingPages = new Set<Element>();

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

  const sync = () => {
    frameRequested = false;
    const pages = tweaks.autoExpand || tweaks.hideSidebar ? targetPages() : [];
    const sidebarPages = tweaks.hideSidebar ? pages.filter((page) => page.querySelector(FEED_IN_SIDEBAR_SELECTOR) === null) : [];

    for (const page of document.querySelectorAll(`[${HIDE_SIDEBAR_ATTRIBUTE}]`)) {
      if (!sidebarPages.includes(page)) {
        page.removeAttribute(HIDE_SIDEBAR_ATTRIBUTE);
      }
    }
    for (const page of sidebarPages) {
      page.setAttribute(HIDE_SIDEBAR_ATTRIBUTE, '');
    }

    if (tweaks.autoExpand) {
      for (const page of pages) {
        for (const link of page.querySelectorAll<HTMLAnchorElement>(MORE_LINK_SELECTOR)) {
          if (!clicked.has(link)) {
            clicked.add(link);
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
  };

  // 画面の描画や、スクロールによるフィードの追加読み込みのたびに補正し直す。
  // DOM の変化は短時間に大量に起きるため、1 フレームに 1 回にまとめる。
  const observer = new MutationObserver(() => {
    if (!frameRequested) {
      frameRequested = true;
      requestAnimationFrame(sync);
    }
  });

  return {
    beforeNavigate(leavingUntweakedPage) {
      leavingPages = new Set(leavingUntweakedPage ? document.querySelectorAll(ACTIVE_PAGE_SELECTOR) : []);
    },
    update(next) {
      tweaks = next;
      observer.disconnect();
      if (tweaks.autoExpand || tweaks.hideSidebar) {
        observer.observe(document.body, { childList: true, subtree: true });
      }
      sync();
    },
    dispose() {
      observer.disconnect();
      tweaks = { recordId: undefined, autoExpand: false, hideSidebar: false };
      sync();
    },
  };
}
