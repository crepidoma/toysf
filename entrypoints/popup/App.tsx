import type { FormEvent } from 'react';
import type { Browser } from 'wxt/browser';

import './App.css';

type ActiveTab = Pick<Browser.tabs.Tab, 'id' | 'url' | 'title'>;

function useActiveTab(): ActiveTab | undefined {
  const [tab, setTab] = useState<ActiveTab>();
  useEffect(() => {
    // activeTab 権限で、ポップアップを開いたタブの URL を読める。
    void browser.tabs.query({ active: true, currentWindow: true }).then(([active]) => setTab(active ?? {}));
  }, []);
  return tab;
}

function replacerErrorMessage(error: RuleValidationError): string {
  switch (error) {
    case 'emptyField':
      return i18n.t('common.replacer.errorEmptyField');
    case 'invalidHost':
      return i18n.t('common.replacer.errorInvalidHost');
    case 'invalidSfid':
      return i18n.t('common.replacer.errorInvalidSfid');
    case 'invalidOffset':
      return i18n.t('common.replacer.errorInvalidOffset');
    case 'invalidFormat':
      return i18n.t('common.replacer.errorInvalidFormat');
    case 'duplicateSource':
      return i18n.t('common.replacer.errorDuplicateSource');
  }
}

type OrgSectionProps = {
  tab: ActiveTab;
  originPattern: string;
  enabled: boolean;
};

function OrgSection({ tab, originPattern, enabled }: OrgSectionProps) {
  const [result, setResult] = useState<'granted' | 'denied'>();

  const enable = async () => {
    setResult((await browser.permissions.request({ origins: [originPattern] })) ? 'granted' : 'denied');
  };

  if (result === 'granted') {
    return (
      <section className="notice stack">
        <p>{i18n.t('popup.orgEnabled')}</p>
        <button type="button" onClick={() => tab.id !== undefined && void browser.tabs.reload(tab.id)}>
          {i18n.t('popup.reload')}
        </button>
      </section>
    );
  }
  if (enabled) {
    return null;
  }
  return (
    <section className="notice stack">
      <p>{i18n.t('popup.orgDisabled', [hostOfOriginPattern(originPattern) ?? ''])}</p>
      {result === 'denied' && <p className="error">{i18n.t('popup.enableOrgDenied')}</p>}
      <button type="button" className="primary" onClick={() => void enable()}>
        {i18n.t('popup.enableOrg')}
      </button>
    </section>
  );
}

type PageSectionProps = {
  tab: ActiveTab;
  url: string;
  scope: PageScope;
};

function PageSection({ tab, url, scope }: PageSectionProps) {
  const recordId = extractRecordId(url);
  const host = new URL(url).hostname;
  const listedEntry = findListedEntry(url, scope.entries);
  const listed = listedEntry !== undefined;
  const inScope = isPageInScope(url, scope);

  const toggle = () => {
    if (recordId === undefined) {
      return;
    }
    const entries = listed
      ? scope.entries.filter((entry) => entry !== listedEntry)
      : [...scope.entries, { recordId, label: pageLabelFromTitle(tab.title ?? '') || recordId, host }];
    void vault.pageScope.setValue({ ...scope, entries });
  };

  const buttonLabel =
    scope.mode === 'allow' ? i18n.t(listed ? 'popup.allowRemove' : 'popup.allowAdd') : i18n.t(listed ? 'popup.denyRemove' : 'popup.denyAdd');

  if (recordId === undefined) {
    return (
      <div className="stack">
        <p>{i18n.t(inScope ? 'popup.pageInScope' : 'popup.pageOutOfScope')}</p>
        <p className="hint">{i18n.t('popup.notRecordPage')}</p>
      </div>
    );
  }

  return (
    <div className="page-scope-row">
      <p>{i18n.t(inScope ? 'popup.pageInScope' : 'popup.pageOutOfScope')}</p>
      <button type="button" onClick={toggle}>
        {buttonLabel}
      </button>
    </div>
  );
}

type QuickMentionFormProps = {
  initialDraft: MentionRuleDraft;
  rules: ReplacementRule[];
};

function QuickMentionForm({ initialDraft, rules }: QuickMentionFormProps) {
  const [source, setSource] = useState(initialDraft.source);
  const [name, setName] = useState(initialDraft.name);
  const [sfid, setSfid] = useState(initialDraft.sfid);
  const [status, setStatus] = useState<{ kind: 'done' | 'error'; message: string }>();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setStatus(undefined);
    const result = validateReplacementDraft({ type: 'mention', host: initialDraft.host, source, name, sfid }, rules);
    if (!result.ok) {
      setStatus({ kind: 'error', message: replacerErrorMessage(result.error) });
      return;
    }
    const next: ReplacementRule = { id: crypto.randomUUID(), ...result.value };
    await vault.chatterReplacer.setValue([...rules, next]);
    setStatus({ kind: 'done', message: i18n.t('common.replacer.addedMention') });
  };

  return (
    <form className="mention-form stack" onSubmit={(event) => void handleSubmit(event)}>
      <div className="mention-grid">
        <label className="field">
          <span>{i18n.t('common.replacer.fieldSource')}</span>
          <input
            type="text"
            value={source}
            placeholder={i18n.t('common.replacer.fieldSourcePlaceholder')}
            onChange={(event) => {
              setSource(event.target.value);
              setStatus(undefined);
            }}
          />
        </label>
        <label className="field">
          <span>{i18n.t('common.replacer.fieldName')}</span>
          <input
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setStatus(undefined);
            }}
          />
        </label>
      </div>
      <div className="mention-submit-row">
        <label className="field">
          <span>{i18n.t('common.replacer.fieldSfid')}</span>
          <input
            type="text"
            value={sfid}
            placeholder={i18n.t('common.replacer.fieldSfidPlaceholder')}
            onChange={(event) => {
              setSfid(event.target.value);
              setStatus(undefined);
            }}
          />
        </label>
        <button type="submit" className="primary">
          {i18n.t('common.replacer.addMention')}
        </button>
      </div>
      {status !== undefined && (
        <p className={status.kind === 'error' ? 'error' : undefined} role={status.kind === 'error' ? 'alert' : 'status'}>
          {status.message}
        </p>
      )}
    </form>
  );
}

function App() {
  const tab = useActiveTab();
  const origins = useOrgOrigins();
  const modules = useStoredValue(vault.modules);
  const tweaks = useStoredValue(vault.chatterTweaks);
  const scope = useStoredValue(vault.pageScope);
  const rules = useStoredValue(vault.chatterReplacer);

  if (tab === undefined || origins === undefined || modules === undefined || tweaks === undefined || scope === undefined || rules === undefined) {
    return null;
  }

  const url = tab.url ?? '';
  const originPattern = chatterOriginPattern(url);
  const orgEnabled = originPattern !== undefined && origins.includes(originPattern);
  const isLightning = lightningOriginPattern(url) !== undefined;
  const recordId = extractRecordId(url);
  const host = originPattern !== undefined ? (hostOfOriginPattern(originPattern) ?? '') : '';
  const mentionCandidate = extractMentionCandidate(url, tab.title ?? '');

  return (
    <main className="stack">
      {/* ポップアップは今開いている画面に関する操作なので、どの画面についての操作かを見出しにする。 */}
      <header className="page-header">
        <div className="popup-topbar">
          <p className="hint">{i18n.t('extName')}</p>
          <button type="button" className="link" onClick={() => void browser.runtime.openOptionsPage()}>
            {i18n.t('popup.openOptions')}
          </button>
        </div>
        {originPattern !== undefined && (
          <div className="page-title-row">
            <h1>{pageLabelFromTitle(tab.title ?? '')}</h1>
            {recordId !== undefined && <span className="hint page-kind">{i18n.t(`common.kind.${recordKind(recordId)}`)}</span>}
          </div>
        )}
      </header>

      {originPattern === undefined ? (
        <p className="hint">{i18n.t('popup.openSalesforce')}</p>
      ) : (
        <OrgSection tab={tab} originPattern={originPattern} enabled={orgEnabled} />
      )}

      {modules.chatterTweaks && (
        <section className="module-card stack">
          <h2>{i18n.t('common.tweaksHeading')}</h2>
          {orgEnabled && isLightning && <PageSection tab={tab} url={url} scope={scope} />}
          <TweaksToggles tweaks={tweaks} />
        </section>
      )}

      {modules.chatterReplacer && originPattern !== undefined && (
        <section className="module-card stack">
          <h2>{i18n.t('popup.mentionRegisterHeading')}</h2>
          {mentionCandidate !== undefined ? (
            <>
              <p className="hint">{i18n.t('popup.mentionRegisterHint')}</p>
              <QuickMentionForm initialDraft={mentionCandidate} rules={rules} />
            </>
          ) : (
            <details>
              <summary>{i18n.t('popup.mentionAddManualSummary')}</summary>
              <QuickMentionForm initialDraft={{ type: 'mention', host, source: '', name: '', sfid: '' }} rules={rules} />
            </details>
          )}
        </section>
      )}
    </main>
  );
}

export default App;
