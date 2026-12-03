// 自動展開で「投稿を展開」をクリックしている間だけ、<html> にこの属性を付けて、isolated world から main world に伝える。
export const AUTO_EXPANDING_ATTRIBUTE = 'data-sf-toys-auto-expanding';

// 自動展開で「コメントをさらに表示」をクリックしたあと、非同期でコメントが読み込まれる間だけ <html> に付ける属性。
export const AUTO_EXPANDING_COMMENTS_ATTRIBUTE = 'data-sf-toys-auto-expanding-comments';

// 展開した投稿やコメントの本文要素。Chatter は「投稿を展開」やコメントの「さらに表示」のクリック処理中に、ここへ同期的にフォーカスを移す。
export const EXPANDED_BODY_SELECTOR = '.cuf-body, .cuf-feedBodyText';

// 「コメントをさらに表示」の読み込み完了後に Chatter が非同期でフォーカスを移す要素 (追加されたコメントの投稿者リンク)。
export const EXPANDED_COMMENT_FOCUS_SELECTOR = 'a.cuf-entityLink';
