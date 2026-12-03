// 自動展開で「投稿を展開」をクリックしている間だけ、<html> にこの属性を付けて、isolated world から main world に伝える。
export const AUTO_EXPANDING_ATTRIBUTE = 'data-sf-toys-auto-expanding';

// 展開した投稿の本文の要素。Chatter は「投稿を展開」のクリックを処理する中で、ここへ同期的にフォーカスを移す。
export const EXPANDED_BODY_SELECTOR = '.cuf-body';
