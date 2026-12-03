// Chatter は「投稿を展開」のクリックを処理する中で、その投稿の本文へフォーカスを移し、その位置までスクロールする。
// 自動展開でもフォーカスが移るので、最後に展開した投稿の位置までスクロールし、利用者が入力中の欄からもフォーカスが外れる。
// そこで、自動展開のクリックを処理している間は、本文へフォーカスを移さないようにする。自動展開は利用者の操作ではないため。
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
      if (document.documentElement.hasAttribute(AUTO_EXPANDING_ATTRIBUTE) && this.matches(EXPANDED_BODY_SELECTOR)) {
        return;
      }
      originalFocus.call(this, options);
    };
  },
});
