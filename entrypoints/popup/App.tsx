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

function mentionErrorMessage(error: MentionValidationError): string {
  switch (error) {
    case 'emptyField':
      return i18n.t('common.mentions.errorEmptyField');
    case 'invalidHost':
      return i18n.t('common.mentions.errorInvalidHost');
    case 'invalidSfid':
      return i18n.t('common.mentions.errorInvalidSfid');
    case 'duplicateKey':
      return i18n.t('common.mentions.errorDuplicateKey');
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

  return (
    <div className="stack">
      <p>{i18n.t(inScope ? 'popup.pageInScope' : 'popup.pageOutOfScope')}</p>
      {recordId === undefined ? (
        <p className="hint">{i18n.t('popup.notRecordPage')}</p>
      ) : (
        <button type="button" onClick={toggle}>
          {buttonLabel}
        </button>
      )}
    </div>
  );
}

type QuickMentionFormProps = {
  initialDraft: MentionDraft;
  mentions: MentionEntry[];
};

function QuickMentionForm({ initialDraft, mentions }: QuickMentionFormProps) {
  const [key, setKey] = useState(initialDraft.key);
  const [name, setName] = useState(initialDraft.name);
  const [sfid, setSfid] = useState(initialDraft.sfid);
  const [status, setStatus] = useState<{ kind: 'done' | 'error'; message: string }>();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setStatus(undefined);
    const result = validateMentionDraft({ host: initialDraft.host, key, name, sfid }, mentions);
    if (!result.ok) {
      setStatus({ kind: 'error', message: mentionErrorMessage(result.error) });
      return;
    }
    const next: MentionEntry = { id: crypto.randomUUID(), ...result.value };
    await vault.chatterMentions.setValue([...mentions, next]);
    setStatus({ kind: 'done', message: i18n.t('common.mentions.added') });
  };

  return (
    <form className="mention-form stack" onSubmit={(event) => void handleSubmit(event)}>
      <label className="field">
        <span>{i18n.t('common.mentions.fieldKey')}</span>
        <input
          type="text"
          value={key}
          placeholder={i18n.t('common.mentions.fieldKeyPlaceholder')}
          onChange={(event) => {
            setKey(event.target.value);
            setStatus(undefined);
          }}
        />
      </label>
      <label className="field">
        <span>{i18n.t('common.mentions.fieldName')}</span>
        <input
          type="text"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setStatus(undefined);
          }}
        />
      </label>
      <label className="field">
        <span>{i18n.t('common.mentions.fieldSfid')}</span>
        <input
          type="text"
          value={sfid}
          placeholder={i18n.t('common.mentions.fieldSfidPlaceholder')}
          onChange={(event) => {
            setSfid(event.target.value);
            setStatus(undefined);
          }}
        />
      </label>
      <button type="submit" className="primary">
        {i18n.t('common.mentions.add')}
      </button>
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
  const mentions = useStoredValue(vault.chatterMentions);

  if (tab === undefined || origins === undefined || modules === undefined || tweaks === undefined || scope === undefined || mentions === undefined) {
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
        <p className="hint">{i18n.t('extName')}</p>
        {originPattern !== undefined && <h1>{pageLabelFromTitle(tab.title ?? '')}</h1>}
        {recordId !== undefined && <p className="hint">{i18n.t(`common.kind.${recordKind(recordId)}`)}</p>}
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

      {modules.chatterMentions && originPattern !== undefined && (
        <section className="module-card stack">
          <h2>{i18n.t('common.mentionsHeading')}</h2>
          {mentionCandidate !== undefined ? (
            <QuickMentionForm initialDraft={mentionCandidate} mentions={mentions} />
          ) : (
            <details>
              <summary>{i18n.t('popup.mentionsAddSummary')}</summary>
              <QuickMentionForm initialDraft={{ host, key: '', name: '', sfid: '' }} mentions={mentions} />
            </details>
          )}
        </section>
      )}

      <button type="button" className="link" onClick={() => void browser.runtime.openOptionsPage()}>
        {i18n.t('popup.openOptions')}
      </button>
    </main>
  );
}

export default App;
