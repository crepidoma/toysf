// Chatter は「投稿を展開」のクリック処理中に投稿本文 (.cuf-body) へ同期的に、
// 「コメントをさらに表示」の読み込み完了後に追加コメントの投稿者リンク (a.cuf-entityLink) へ非同期的に focus() を呼び、
// その位置までスクロールする。自動展開は利用者の操作ではないため、自動展開中のフォーカス移動だけを抑止する。
// 利用者が自分で展開したときは、これまでどおりフォーカスが移る。
// ページのスクリプトが呼ぶ focus() を置き換えるため、main world で、ページのスクリプトより前に実行する。
export default defineContentScript({
  matches: ['https://*.lightning.force.com/*'],
  world: 'MAIN',
  runAt: 'document_start',
  // 利用者が許可した組織にだけ登録するため、マニフェストには書かずに background で登録する。
  registration: 'runtime',
  main() {
    const originalFocus = HTMLElement.prototype.focus;

    HTMLElement.prototype.focus = function focus(this: HTMLElement, options?: FocusOptions) {
      const root = document.documentElement;
      if (root.hasAttribute(AUTO_EXPANDING_ATTRIBUTE) && this.matches(EXPANDED_BODY_SELECTOR)) {
        return;
      }
      if (root.hasAttribute(AUTO_EXPANDING_COMMENTS_ATTRIBUTE) && this.matches(EXPANDED_COMMENT_FOCUS_SELECTOR)) {
        return;
      }
      originalFocus.call(this, options);
    };
  },
});
