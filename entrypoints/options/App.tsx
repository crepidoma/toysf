import type { KeyboardEvent, ReactNode } from 'react';

import { PostAgeColorsSection } from './PostAgeColorsSection.tsx';
import { QueryLoginTab } from './QueryLoginTab.tsx';
import { ReplacerTab } from './ReplacerTab.tsx';
import { PendingOrgs, SelectableTable, SelectCell } from './shared.tsx';

import './App.css';

type TabId = 'general' | 'chatterTweaks' | 'chatterReplacer' | 'queryLogin';

const TABS: readonly {
  id: TabId;
  labelKey: 'options.tabGeneral' | 'options.tabChatterTweaks' | 'options.tabChatterReplacer' | 'options.tabQueryLogin';
}[] = [
  { id: 'general', labelKey: 'options.tabGeneral' },
  { id: 'chatterTweaks', labelKey: 'options.tabChatterTweaks' },
  { id: 'chatterReplacer', labelKey: 'options.tabChatterReplacer' },
  { id: 'queryLogin', labelKey: 'options.tabQueryLogin' },
];

type TabPanelProps = {
  id: TabId;
  active: boolean;
  onBeforeMatch: () => void;
  children: ReactNode;
};

/** ページ内検索で非表示タブの文字が一致したときに自動で切り替わるタブパネル。 */
function TabPanel({ id, active, onBeforeMatch, children }: TabPanelProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (element === null) {
      return;
    }
    element.addEventListener('beforematch', onBeforeMatch);
    return () => element.removeEventListener('beforematch', onBeforeMatch);
  }, [onBeforeMatch]);

  return (
    <div ref={ref} role="tabpanel" aria-labelledby={`tab-${id}`} hidden={active ? undefined : ('until-found' as unknown as boolean)}>
      <div className="stack tabpanel-body">{children}</div>
    </div>
  );
}

type ModulesSectionProps = {
  modules: ModulesState;
  hasQueryLoginPermission: boolean;
  onToggleQueryLogin: (enabled: boolean) => Promise<void>;
  queryLoginDenied: boolean;
};

function ModulesSection({ modules, hasQueryLoginPermission, onToggleQueryLogin, queryLoginDenied }: ModulesSectionProps) {
  const toggleModule = (id: 'chatterTweaks' | 'chatterReplacer', enabled: boolean) => void vault.modules.setValue({ ...modules, [id]: enabled });

  return (
    <section className="stack">
      <h2>{i18n.t('options.modulesHeading')}</h2>
      <p className="hint">{i18n.t('options.modulesDescription')}</p>
      <ul className="module-list">
        <li className="module-item">
          <div className="stack module-item-info">
            <span className="module-item-title">{i18n.t('common.modules.chatterTweaks.name')}</span>
            <p className="hint">{i18n.t('common.modules.chatterTweaks.description')}</p>
          </div>
          <Switch
            checked={modules.chatterTweaks}
            onChange={(enabled) => toggleModule('chatterTweaks', enabled)}
            ariaLabel={i18n.t('common.modules.chatterTweaks.name')}
          />
        </li>
        <li className="module-item">
          <div className="stack module-item-info">
            <span className="module-item-title">{i18n.t('common.modules.chatterReplacer.name')}</span>
            <p className="hint">{i18n.t('common.modules.chatterReplacer.description')}</p>
          </div>
          <Switch
            checked={modules.chatterReplacer}
            onChange={(enabled) => toggleModule('chatterReplacer', enabled)}
            ariaLabel={i18n.t('common.modules.chatterReplacer.name')}
          />
        </li>
        <li className="module-item">
          <div className="stack module-item-info">
            <span className="module-item-title">{i18n.t('common.modules.queryLogin.name')}</span>
            <p className="hint">{i18n.t('common.modules.queryLogin.description')}</p>
            {queryLoginDenied && (
              <p className="error" role="alert">
                {i18n.t('options.queryLoginPermissionDenied')}
              </p>
            )}
          </div>
          <Switch
            checked={modules.queryLogin && hasQueryLoginPermission}
            onChange={(enabled) => void onToggleQueryLogin(enabled)}
            ariaLabel={i18n.t('common.modules.queryLogin.name')}
          />
        </li>
      </ul>
    </section>
  );
}

function OrgsTable({ origins }: { origins: string[] }) {
  const selection = useRowSelection(origins);

  const disable = (targets: string[]) => {
    void browser.permissions.remove({ origins: targets });
    selection.clear();
  };

  if (origins.length === 0) {
    return <p className="hint">{i18n.t('options.noOrgs')}</p>;
  }

  return (
    <SelectableTable
      selection={selection}
      headers={[
        { key: 'org', label: i18n.t('options.columnOrg') },
        { key: 'actions', label: '' },
      ]}
      bulkActionLabel={(count) => i18n.t('options.disableSelected', [String(count)])}
      onBulkAction={disable}
    >
      {origins.map((origin) => {
        const host = hostOfOriginPattern(origin) ?? origin;
        return (
          <tr key={origin}>
            <SelectCell selection={selection} id={origin} label={host} />
            <td>
              <a href={`https://${host}/`} target="_blank" rel="noreferrer">
                {host}
              </a>
            </td>
            <td className="actions">
              <button type="button" onClick={() => disable([origin])}>
                {i18n.t('options.disableOrg')}
              </button>
            </td>
          </tr>
        );
      })}
    </SelectableTable>
  );
}

function EntriesTable({ scope }: { scope: PageScope }) {
  const { entries } = scope;
  const selection = useRowSelection(entries.map(pageScopeEntryKey));

  const remove = (keys: string[]) => {
    const removing = new Set(keys);
    void vault.pageScope.setValue({ ...scope, entries: entries.filter((entry) => !removing.has(pageScopeEntryKey(entry))) });
    selection.clear();
  };

  if (entries.length === 0) {
    return <p className="hint">{i18n.t('options.noEntries')}</p>;
  }

  return (
    <SelectableTable
      selection={selection}
      headers={[
        { key: 'name', label: i18n.t('options.columnName') },
        { key: 'kind', label: i18n.t('options.columnKind') },
        { key: 'org', label: i18n.t('options.columnOrg') },
        { key: 'actions', label: '' },
      ]}
      bulkActionLabel={(count) => i18n.t('options.removeSelected', [String(count)])}
      onBulkAction={remove}
    >
      {entries.map((entry) => (
        <tr key={pageScopeEntryKey(entry)}>
          <SelectCell selection={selection} id={pageScopeEntryKey(entry)} label={entry.label} />
          <td>
            <a href={recordPageUrl(entry.host, entry.recordId)} target="_blank" rel="noreferrer">
              {entry.label}
            </a>
          </td>
          <td>{i18n.t(`common.kind.${recordKind(entry.recordId)}`)}</td>
          <td className="hint">{entry.host}</td>
          <td className="actions">
            <button type="button" onClick={() => remove([pageScopeEntryKey(entry)])}>
              {i18n.t('options.remove')}
            </button>
          </td>
        </tr>
      ))}
    </SelectableTable>
  );
}

type TransferStatus = { kind: 'done' | 'error'; message: string };

/** 設定をファイルにエクスポートし、ファイルからインポートする。インポートすると、今の設定は置き換わる。 */
function SettingsTransfer({
  modules,
  tweaks,
  scope,
  rules,
}: {
  modules: ModulesState;
  tweaks: ChatterTweaks;
  scope: PageScope;
  rules: ReplacementRule[];
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ fileName: string; imported: ImportedSettings }>();
  const [status, setStatus] = useState<TransferStatus>();

  const exportSettings = () => {
    const blob = new Blob([serializeSettings({ modules, chatterTweaks: tweaks, pageScope: scope, chatterReplacer: rules })], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = SETTINGS_FILE_NAME;
    link.click();
    // ダウンロードが始まる前に URL を無効にしないように、クリックの処理が終わってから解放する。
    setTimeout(() => URL.revokeObjectURL(url));
  };

  const readFile = async (file: File) => {
    setPending(undefined);
    setStatus(undefined);
    let text: string;
    try {
      text = await file.text();
    } catch (error) {
      console.error('Failed to read the settings file.', error);
      setStatus({ kind: 'error', message: i18n.t('options.importFailed') });
      return;
    }
    const result = parseSettings(text);
    if (!result.ok) {
      const message = result.error === 'unsupportedVersion' ? i18n.t('options.importUnsupportedVersion') : i18n.t('options.importInvalid');
      setStatus({ kind: 'error', message });
      return;
    }
    setPending({ fileName: file.name, imported: result.imported });
  };

  const importSettings = async (imported: ImportedSettings) => {
    setPending(undefined);
    const next = applyImportedSettings({ modules, chatterTweaks: tweaks, pageScope: scope, chatterReplacer: rules }, imported);
    try {
      await Promise.all([
        vault.modules.setValue(next.modules),
        vault.chatterTweaks.setValue(next.chatterTweaks),
        vault.pageScope.setValue(next.pageScope),
        vault.chatterReplacer.setValue(next.chatterReplacer),
      ]);
      setStatus({ kind: 'done', message: i18n.t('options.importDone') });
    } catch (error) {
      console.error('Failed to save the imported settings.', error);
      setStatus({ kind: 'error', message: i18n.t('options.importFailed') });
    }
  };

  const pendingConfirmMessage = (item: { fileName: string; imported: ImportedSettings }): string => {
    if (item.imported.mode === 'replace') {
      return i18n.t('options.importConfirm', [
        item.fileName,
        String(item.imported.settings.pageScope.entries.length),
        String(item.imported.settings.chatterReplacer.length),
      ]);
    }
    if (item.imported.source === 'readable-chatter') {
      return i18n.t('options.importMergeReadableConfirm', [item.fileName, String(item.imported.pageScope.entries.length)]);
    }
    return i18n.t('options.importMergeMentionsConfirm', [item.fileName, String(item.imported.chatterReplacer.length)]);
  };

  return (
    <div className="stack">
      <div className="check">
        <button type="button" onClick={exportSettings}>
          {i18n.t('options.exportSettings')}
        </button>
        <button type="button" onClick={() => fileInput.current?.click()}>
          {i18n.t('options.importSettings')}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            // 同じファイルを選び直しても change が発火するように、選択を空にする。
            event.target.value = '';
            if (file !== undefined) {
              void readFile(file);
            }
          }}
        />
      </div>
      {pending !== undefined && (
        <div className="notice stack">
          <p>{pendingConfirmMessage(pending)}</p>
          <div className="check">
            <button type="button" className="primary" onClick={() => void importSettings(pending.imported)}>
              {i18n.t(pending.imported.mode === 'replace' ? 'options.importApply' : 'options.importMergeApply')}
            </button>
            <button type="button" onClick={() => setPending(undefined)}>
              {i18n.t('options.importCancel')}
            </button>
          </div>
        </div>
      )}
      {status !== undefined && (
        <p className={status.kind === 'error' ? 'error' : undefined} role={status.kind === 'error' ? 'alert' : 'status'}>
          {status.message}
        </p>
      )}
    </div>
  );
}

function App() {
  const [activeTab, setActiveTab] = useState<TabId>('general');
  const [queryLoginDenied, setQueryLoginDenied] = useState(false);
  const tabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});

  const origins = useOrgOrigins();
  const hasQueryLoginPermission = useQueryLoginPermission();
  const modules = useStoredValue(vault.modules);
  const tweaks = useStoredValue(vault.chatterTweaks);
  const scope = useStoredValue(vault.pageScope);
  const rules = useStoredValue(vault.chatterReplacer);

  if (
    origins === undefined ||
    hasQueryLoginPermission === undefined ||
    modules === undefined ||
    tweaks === undefined ||
    scope === undefined ||
    rules === undefined
  ) {
    return null;
  }

  const grantQueryLoginPermission = async (): Promise<boolean> => {
    setQueryLoginDenied(false);
    const granted = await browser.permissions.request({
      permissions: [...QUERY_LOGIN_PERMISSIONS.permissions],
      origins: [...QUERY_LOGIN_PERMISSIONS.origins],
    });
    if (!granted) {
      setQueryLoginDenied(true);
    }
    return granted;
  };

  const toggleQueryLogin = async (enabled: boolean): Promise<void> => {
    if (enabled) {
      const granted = await grantQueryLoginPermission();
      if (!granted) {
        return;
      }
      await vault.modules.setValue({ ...modules, queryLogin: true });
      return;
    }

    setQueryLoginDenied(false);
    await vault.modules.setValue({ ...modules, queryLogin: false });
    await browser.permissions.remove({ permissions: [...QUERY_LOGIN_PERMISSIONS.permissions] });
    // 個別に許可された *.my.salesforce.com 組織がない場合だけ、ワイルドカードのホスト権限も解除する。
    const hasMySalesforceOrg = origins.some((origin) => {
      const host = hostOfOriginPattern(origin);
      return host !== undefined && isMySalesforceHost(host);
    });
    if (!hasMySalesforceOrg) {
      await browser.permissions.remove({ origins: [...QUERY_LOGIN_PERMISSIONS.origins] });
    }
  };

  const setMode = (mode: PageScopeMode) => void vault.pageScope.setValue({ ...scope, mode });

  const selectTab = (id: TabId, focus = false) => {
    setActiveTab(id);
    const button = tabRefs.current[id];
    button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (focus) {
      button?.focus();
    }
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = TABS.findIndex((tab) => tab.id === activeTab);
    if (currentIndex < 0) {
      return;
    }
    let nextIndex: number | undefined;
    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (currentIndex + 1) % TABS.length;
        break;
      case 'ArrowLeft':
        nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = TABS.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const nextTab = TABS[nextIndex];
    if (nextTab !== undefined) {
      selectTab(nextTab.id, true);
    }
  };

  const allConfiguredHosts = [...scope.entries.map((entry) => entry.host), ...rules.flatMap((item) => (item.host !== undefined ? [item.host] : []))];

  return (
    <main className="stack">
      <h1>{i18n.t('options.title')}</h1>

      <div className="tablist" role="tablist" aria-label={i18n.t('options.tabsLabel')} onKeyDown={handleTabKeyDown}>
        {TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current[tab.id] = node;
              }}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => selectTab(tab.id)}
            >
              {i18n.t(tab.labelKey)}
            </button>
          );
        })}
      </div>

      <div className="tabpanels">
        <TabPanel id="general" active={activeTab === 'general'} onBeforeMatch={() => selectTab('general')}>
          <ModulesSection
            modules={modules}
            hasQueryLoginPermission={hasQueryLoginPermission}
            onToggleQueryLogin={toggleQueryLogin}
            queryLoginDenied={queryLoginDenied}
          />

          <section className="stack">
            <h2>{i18n.t('options.orgsHeading')}</h2>
            <p className="hint">{i18n.t('options.orgsDescription')}</p>
            <OrgsTable origins={origins} />
            <PendingOrgs origins={origins} hosts={allConfiguredHosts} />
          </section>

          <section className="stack">
            <h2>{i18n.t('options.transferHeading')}</h2>
            <p className="hint">{i18n.t('options.transferDescription')}</p>
            <SettingsTransfer modules={modules} tweaks={tweaks} scope={scope} rules={rules} />
          </section>
        </TabPanel>

        <TabPanel id="chatterTweaks" active={activeTab === 'chatterTweaks'} onBeforeMatch={() => selectTab('chatterTweaks')}>
          <section className="stack">
            <h2>{i18n.t('common.tweaksHeading')}</h2>
            <p className="hint">{i18n.t('common.modules.chatterTweaks.description')}</p>
            <Switch
              checked={modules.chatterTweaks}
              onChange={(enabled) => void vault.modules.setValue({ ...modules, chatterTweaks: enabled })}
              label={i18n.t('options.moduleEnabled')}
            />
          </section>

          <section className="stack">
            <h2>{i18n.t('options.tweaksActionsHeading')}</h2>
            <TweaksToggles tweaks={tweaks} />
          </section>

          <PostAgeColorsSection tweaks={tweaks} />

          <section className="stack">
            <h2>{i18n.t('options.scopeHeading')}</h2>
            <div className="stack">
              <label className="check">
                <input type="radio" name="scope-mode" checked={scope.mode === 'allow'} onChange={() => setMode('allow')} />
                {i18n.t('options.scopeAllow')}
              </label>
              <label className="check">
                <input type="radio" name="scope-mode" checked={scope.mode === 'deny'} onChange={() => setMode('deny')} />
                {i18n.t('options.scopeDeny')}
              </label>
            </div>
          </section>

          <section className="stack">
            <h2>{i18n.t('options.entriesHeading')}</h2>
            <p className="hint">{i18n.t('options.entriesDescription')}</p>
            <EntriesTable scope={scope} />
            <PendingOrgs origins={origins} hosts={scope.entries.map((entry) => entry.host)} />
          </section>
        </TabPanel>

        <TabPanel id="chatterReplacer" active={activeTab === 'chatterReplacer'} onBeforeMatch={() => selectTab('chatterReplacer')}>
          <ReplacerTab origins={origins} modules={modules} rules={rules} />
        </TabPanel>

        <TabPanel id="queryLogin" active={activeTab === 'queryLogin'} onBeforeMatch={() => selectTab('queryLogin')}>
          <QueryLoginTab
            modules={modules}
            hasPermission={hasQueryLoginPermission}
            onToggle={toggleQueryLogin}
            onGrantPermission={async () => {
              await grantQueryLoginPermission();
            }}
            permissionDenied={queryLoginDenied}
          />
        </TabPanel>
      </div>
    </main>
  );
}

export default App;
