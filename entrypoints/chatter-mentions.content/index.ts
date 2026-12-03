const EDITOR_CLASSES = ['ql-editor', 'slds-rich-text-area__content'] as const;

function isChatterEditor(target: EventTarget | null): target is HTMLElement {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return EDITOR_CLASSES.every((className) => target.classList.contains(className));
}

function isCommandKey(event: KeyboardEvent): boolean {
  const isMac = window.navigator.userAgent.includes('Mac');
  return (isMac && event.metaKey) || (!isMac && event.ctrlKey);
}

function shouldSkipElement(element: Element): boolean {
  return (
    element instanceof HTMLAnchorElement ||
    element instanceof HTMLBRElement ||
    element instanceof HTMLImageElement ||
    element instanceof HTMLPreElement ||
    element.tagName === 'CODE' ||
    (element instanceof HTMLSpanElement && element.classList.contains('ql-chatter-mention'))
  );
}

function createMentionSpan(mention: MentionEntry): HTMLSpanElement {
  const span = document.createElement('span');
  span.classList.add('ql-chatter-mention', 'quill_widget_element');
  span.contentEditable = 'false';
  span.tabIndex = -1;
  span.setAttribute('data-widget', 'chatterMention');
  span.setAttribute('data-mention', mention.sfid);
  // HTML インジェクションを防ぐため、innerHTML ではなく textContent で設定する。
  span.textContent = `@[${mention.name}]`;
  return span;
}

export default defineContentScript({
  matches: ['https://*.lightning.force.com/*', 'https://*.my.salesforce.com/*'],
  // 利用者が許可した組織にだけ登録するため、マニフェストには書かずに background で登録する。
  registration: 'runtime',
  async main(ctx) {
    const currentHost = window.location.hostname.toLowerCase();

    let [modules, allMentions] = await Promise.all([vault.modules.getValue(), vault.chatterMentions.getValue()]);
    let hostMentions: MentionEntry[] = [];

    const refreshHostMentions = () => {
      hostMentions = allMentions.filter((mention) => mention.host === currentHost);
    };
    refreshHostMentions();

    const replaceInElement = (root: Element) => {
      // 置換で childNodes が増減するため、走査開始時のノード一覧をコピーして順に処理する。
      for (const node of [...root.childNodes]) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          const element = node as Element;
          if (!shouldSkipElement(element)) {
            replaceInElement(element);
          }
        } else if (node.nodeType === Node.TEXT_NODE) {
          const textNode = node as Text;
          const segments = planTextReplacements(textNode.textContent ?? '', hostMentions);
          if (segments === undefined) {
            continue;
          }
          const fragment = document.createDocumentFragment();
          for (const segment of segments) {
            if (segment.kind === 'mention') {
              fragment.append(createMentionSpan(segment.mention));
            } else {
              fragment.append(document.createTextNode(segment.value));
            }
          }
          textNode.replaceWith(fragment);
        }
      }
    };

    const execute = (editor: HTMLElement) => {
      if (!modules.chatterMentions || hostMentions.length === 0) {
        return;
      }
      replaceInElement(editor);
    };

    const onFocusOut = (event: FocusEvent) => {
      if (isChatterEditor(event.target)) {
        execute(event.target);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      // Ctrl(Command)+Enter による投稿は focusout が起きないため、キャプチャ段階で割り込んで置換する。
      if (isChatterEditor(event.target) && event.key === 'Enter' && isCommandKey(event)) {
        execute(event.target);
      }
    };

    document.body.addEventListener('focusout', onFocusOut);
    document.body.addEventListener('keydown', onKeyDown, true);

    const unwatchModules = vault.modules.watch((value) => {
      modules = value;
    });
    const unwatchMentions = vault.chatterMentions.watch((value) => {
      allMentions = value;
      refreshHostMentions();
    });

    ctx.onInvalidated(() => {
      document.body.removeEventListener('focusout', onFocusOut);
      document.body.removeEventListener('keydown', onKeyDown, true);
      unwatchModules();
      unwatchMentions();
    });
  },
});
