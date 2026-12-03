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

function createMentionSpan(mention: MentionRule): HTMLSpanElement {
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
    const locale = browser.i18n.getUILanguage();

    let [modules, allRules] = await Promise.all([vault.modules.getValue(), vault.chatterReplacer.getValue()]);
    let resolved = resolveRulesForHost(allRules, currentHost);

    const replaceInElement = (root: Element, rules: readonly ReplacementRule[], context: ReplacementContext) => {
      if (rules.length === 0) {
        return;
      }
      // 置換で childNodes が増減するため、走査開始時のノード一覧をコピーして順に処理する。
      for (const node of [...root.childNodes]) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          const element = node as Element;
          if (!shouldSkipElement(element)) {
            replaceInElement(element, rules, context);
          }
        } else if (node.nodeType === Node.TEXT_NODE) {
          const textNode = node as Text;
          const segments = applyRulesToText(textNode.textContent ?? '', rules, context);
          if (segments === undefined) {
            continue;
          }
          const fragment = document.createDocumentFragment();
          for (const segment of segments) {
            if (segment.kind === 'mention') {
              fragment.append(createMentionSpan(segment.mention));
            } else if (segment.kind === 'br') {
              fragment.append(document.createElement('br'));
            } else {
              fragment.append(document.createTextNode(segment.value));
            }
          }
          textNode.replaceWith(fragment);
        }
      }
    };

    const execute = (editor: HTMLElement) => {
      if (!modules.chatterReplacer || (resolved.staticRules.length === 0 && resolved.leafRules.length === 0)) {
        return;
      }
      const context: ReplacementContext = { now: new Date(), locale };
      // 1 パス目で定型文を展開し、2 パス目でその中に含まれるメンションや日時を展開する。
      replaceInElement(editor, resolved.staticRules, context);
      replaceInElement(editor, resolved.leafRules, context);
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
    const unwatchRules = vault.chatterReplacer.watch((value) => {
      allRules = value;
      resolved = resolveRulesForHost(allRules, currentHost);
    });

    ctx.onInvalidated(() => {
      document.body.removeEventListener('focusout', onFocusOut);
      document.body.removeEventListener('keydown', onKeyDown, true);
      unwatchModules();
      unwatchRules();
    });
  },
});
