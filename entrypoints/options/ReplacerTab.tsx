import type { FormEvent } from 'react';

import { PendingOrgs, SelectableTable, SelectCell } from './shared.tsx';

type RuleKind = ReplacementRule['type'];

type RuleFormState = {
  kind: RuleKind;
  host: string;
  source: string;
  name: string;
  sfid: string;
  target: string;
  format: string;
  offset: string;
};

function createEmptyForm(kind: RuleKind, defaultOrgHost: string): RuleFormState {
  return {
    kind,
    // メンションは組織必須、定型文と日時は既定で全組織共通 (空欄)。
    host: kind === 'mention' ? defaultOrgHost : '',
    source: '',
    name: '',
    sfid: '',
    target: '',
    format: 'YYYY/MM/DD',
    offset: '0',
  };
}

function formStateFromRule(rule: ReplacementRule): RuleFormState {
  const base = createEmptyForm(rule.type, rule.host ?? '');
  base.host = rule.host ?? '';
  base.source = rule.source;
  if (rule.type === 'mention') {
    base.name = rule.name;
    base.sfid = rule.sfid;
  } else if (rule.type === 'static') {
    base.target = rule.target;
  } else {
    base.format = rule.format;
    base.offset = String(rule.offset);
  }
  return base;
}

function draftFromFormState(state: RuleFormState): ReplacementRuleDraft | { error: RuleValidationError } {
  switch (state.kind) {
    case 'mention':
      return { type: 'mention', host: state.host, source: state.source, name: state.name, sfid: state.sfid };
    case 'static':
      return { type: 'static', host: state.host, source: state.source, target: state.target };
    case 'date': {
      const trimmedOffset = state.offset.trim();
      const offset = trimmedOffset === '' ? 0 : Number(trimmedOffset);
      if (!Number.isInteger(offset)) {
        return { error: 'invalidOffset' };
      }
      return { type: 'date', host: state.host, source: state.source, format: state.format, offset };
    }
  }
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

function kindLabel(kind: RuleKind): string {
  switch (kind) {
    case 'mention':
      return i18n.t('common.replacer.kindMention');
    case 'static':
      return i18n.t('common.replacer.kindStatic');
    case 'date':
      return i18n.t('common.replacer.kindDate');
  }
}

function sourcePlaceholder(kind: RuleKind): string {
  switch (kind) {
    case 'mention':
      return i18n.t('common.replacer.fieldSourcePlaceholder');
    case 'static':
      return '@daily';
    case 'date':
      return '{{today}}';
  }
}

type RuleFormFieldsProps = {
  state: RuleFormState;
  defaultOrgHost: string;
  onChange: (next: RuleFormState) => void;
  orgDatalistId: string;
  formatDatalistId: string;
};

function RuleFormFields({ state, defaultOrgHost, onChange, orgDatalistId, formatDatalistId }: RuleFormFieldsProps) {
  const update = (patch: Partial<RuleFormState>) => onChange({ ...state, ...patch });

  const handleKindChange = (nextKind: RuleKind) => {
    const nextHost = nextKind === 'mention' ? state.host || defaultOrgHost : state.kind === 'mention' ? '' : state.host;
    update({ kind: nextKind, host: nextHost });
  };

  const datePreview =
    state.kind === 'date'
      ? formatDateRule(new Date(), state.format, state.offset.trim() === '' ? 0 : Number(state.offset.trim()), i18n.t('common.lang'))
      : undefined;

  return (
    <div className="stack rule-form-fields">
      <div className="form-grid form-grid-primary">
        <label className="field">
          <span>{i18n.t('common.replacer.fieldKind')}</span>
          <select value={state.kind} onChange={(event) => handleKindChange(event.target.value as RuleKind)}>
            <option value="mention">{i18n.t('common.replacer.kindMention')}</option>
            <option value="static">{i18n.t('common.replacer.kindStatic')}</option>
            <option value="date">{i18n.t('common.replacer.kindDate')}</option>
          </select>
        </label>
        <label className="field">
          <span>{i18n.t('common.replacer.fieldHost')}</span>
          <input
            type="text"
            list={orgDatalistId}
            value={state.host}
            placeholder={
              state.kind === 'mention' ? i18n.t('common.replacer.fieldHostPlaceholder') : i18n.t('common.replacer.fieldHostOptionalPlaceholder')
            }
            onChange={(event) => update({ host: event.target.value })}
          />
        </label>
        <label className="field">
          <span>{i18n.t('common.replacer.fieldSource')}</span>
          <input
            type="text"
            value={state.source}
            placeholder={sourcePlaceholder(state.kind)}
            onChange={(event) => update({ source: event.target.value })}
          />
        </label>
      </div>

      {state.kind === 'mention' && (
        <div className="form-grid">
          <label className="field">
            <span>{i18n.t('common.replacer.fieldName')}</span>
            <input type="text" value={state.name} onChange={(event) => update({ name: event.target.value })} />
          </label>
          <label className="field">
            <span>{i18n.t('common.replacer.fieldSfid')}</span>
            <input
              type="text"
              value={state.sfid}
              placeholder={i18n.t('common.replacer.fieldSfidPlaceholder')}
              onChange={(event) => update({ sfid: event.target.value })}
            />
          </label>
        </div>
      )}

      {state.kind === 'static' && (
        <div className="stack rule-subfields">
          <label className="field">
            <span>{i18n.t('common.replacer.fieldTarget')}</span>
            <textarea
              rows={4}
              value={state.target}
              placeholder={i18n.t('common.replacer.fieldTargetPlaceholder')}
              onChange={(event) => update({ target: event.target.value })}
            />
          </label>
          <p className="hint">{i18n.t('options.replacerStaticHint')}</p>
        </div>
      )}

      {state.kind === 'date' && (
        <div className="stack rule-subfields">
          <div className="form-grid form-grid-date">
            <label className="field">
              <span>{i18n.t('common.replacer.fieldFormat')}</span>
              <input
                type="text"
                list={formatDatalistId}
                value={state.format}
                placeholder="YYYY/MM/DD"
                onChange={(event) => update({ format: event.target.value })}
              />
            </label>
            <label className="field">
              <span>{i18n.t('common.replacer.fieldOffset')}</span>
              <input type="number" step={1} value={state.offset} onChange={(event) => update({ offset: event.target.value })} />
            </label>
          </div>
          {datePreview !== undefined && <p className="hint">{i18n.t('options.replacerDatePreview', [datePreview])}</p>}
        </div>
      )}
    </div>
  );
}

function RuleSummary({ rule }: { rule: ReplacementRule }) {
  if (rule.type === 'mention') {
    return (
      <div className="rule-summary">
        <span>@{`[${rule.name}]`}</span>
        <code className="hint">{rule.sfid}</code>
      </div>
    );
  }
  if (rule.type === 'static') {
    return <span className="rule-target-preview">{rule.target}</span>;
  }
  return (
    <div>
      <code>{rule.format}</code>
      {rule.offset !== 0 && <span className="hint"> ({rule.offset > 0 ? `+${rule.offset}` : rule.offset}d)</span>}
    </div>
  );
}

type AddRuleFormProps = {
  origins: string[];
  rules: ReplacementRule[];
};

function AddRuleForm({ origins, rules }: AddRuleFormProps) {
  const defaultOrgHost = hostOfOriginPattern(origins[0] ?? '') ?? '';
  const [form, setForm] = useState<RuleFormState>(() => createEmptyForm('mention', defaultOrgHost));
  const [error, setError] = useState<string>();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);
    const maybeDraft = draftFromFormState(form);
    if ('error' in maybeDraft) {
      setError(replacerErrorMessage(maybeDraft.error));
      return;
    }
    const result = validateReplacementDraft(maybeDraft, rules);
    if (!result.ok) {
      setError(replacerErrorMessage(result.error));
      return;
    }
    const next: ReplacementRule = { id: crypto.randomUUID(), ...result.value };
    await vault.chatterReplacer.setValue([...rules, next]);
    setForm(createEmptyForm(form.kind, result.value.host ?? defaultOrgHost));
  };

  return (
    <form className="stack mention-add-form" onSubmit={(event) => void handleSubmit(event)}>
      <datalist id="granted-org-hosts">
        {origins.map((origin) => {
          const orgHost = hostOfOriginPattern(origin);
          return orgHost !== undefined ? <option key={origin} value={orgHost} /> : null;
        })}
      </datalist>
      <datalist id="date-format-presets">
        {DATE_FORMAT_PRESETS.map((preset) => (
          <option key={preset} value={preset} />
        ))}
      </datalist>
      <RuleFormFields
        state={form}
        defaultOrgHost={defaultOrgHost}
        onChange={(next) => {
          setForm(next);
          setError(undefined);
        }}
        orgDatalistId="granted-org-hosts"
        formatDatalistId="date-format-presets"
      />
      <div className="check">
        <button type="submit" className="primary">
          {i18n.t('common.replacer.add')}
        </button>
        {error !== undefined && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}

function RulesTable({ origins, rules }: { origins: string[]; rules: ReplacementRule[] }) {
  const defaultOrgHost = hostOfOriginPattern(origins[0] ?? '') ?? '';
  const [filter, setFilter] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | RuleKind>('all');
  const [editingId, setEditingId] = useState<string>();
  const [editForm, setEditForm] = useState<RuleFormState>();
  const [editError, setEditError] = useState<string>();

  const query = filter.trim().toLowerCase();
  const visibleRules = rules.filter((rule) => {
    if (kindFilter !== 'all' && rule.type !== kindFilter) {
      return false;
    }
    if (query === '') {
      return true;
    }
    if ((rule.host ?? '').toLowerCase().includes(query) || rule.source.toLowerCase().includes(query)) {
      return true;
    }
    if (rule.type === 'mention') {
      return rule.name.toLowerCase().includes(query) || rule.sfid.toLowerCase().includes(query);
    }
    if (rule.type === 'static') {
      return rule.target.toLowerCase().includes(query);
    }
    return rule.format.toLowerCase().includes(query);
  });

  const selection = useRowSelection(visibleRules.map((item) => item.id));

  const remove = (ids: string[]) => {
    const removing = new Set(ids);
    void vault.chatterReplacer.setValue(rules.filter((item) => !removing.has(item.id)));
    if (editingId !== undefined && removing.has(editingId)) {
      setEditingId(undefined);
      setEditForm(undefined);
      setEditError(undefined);
    }
    selection.clear();
  };

  const startEdit = (rule: ReplacementRule) => {
    setEditingId(rule.id);
    setEditForm(formStateFromRule(rule));
    setEditError(undefined);
  };

  const cancelEdit = () => {
    setEditingId(undefined);
    setEditForm(undefined);
    setEditError(undefined);
  };

  const saveEdit = () => {
    if (editingId === undefined || editForm === undefined) {
      return;
    }
    const maybeDraft = draftFromFormState(editForm);
    if ('error' in maybeDraft) {
      setEditError(replacerErrorMessage(maybeDraft.error));
      return;
    }
    const result = validateReplacementDraft(maybeDraft, rules, editingId);
    if (!result.ok) {
      setEditError(replacerErrorMessage(result.error));
      return;
    }
    void vault.chatterReplacer.setValue(rules.map((item) => (item.id === editingId ? { id: item.id, ...result.value } : item)));
    cancelEdit();
  };

  if (rules.length === 0) {
    return <p className="hint">{i18n.t('options.replacerNoItems')}</p>;
  }

  return (
    <div className="stack table-wrapper">
      <div className="check filter-bar">
        <input
          type="search"
          className="filter-input"
          value={filter}
          placeholder={i18n.t('options.replacerFilterPlaceholder')}
          onChange={(event) => setFilter(event.target.value)}
        />
        <select
          className="filter-select"
          aria-label={i18n.t('common.replacer.fieldKind')}
          value={kindFilter}
          onChange={(event) => setKindFilter(event.target.value as 'all' | RuleKind)}
        >
          <option value="all">{i18n.t('options.replacerFilterAll')}</option>
          <option value="mention">{i18n.t('common.replacer.kindMention')}</option>
          <option value="static">{i18n.t('common.replacer.kindStatic')}</option>
          <option value="date">{i18n.t('common.replacer.kindDate')}</option>
        </select>
      </div>

      {visibleRules.length === 0 ? (
        <p className="hint">{i18n.t('options.replacerNoMatches')}</p>
      ) : (
        <SelectableTable
          selection={selection}
          headers={[
            { key: 'org', label: i18n.t('common.replacer.fieldHost') },
            { key: 'kind', label: i18n.t('common.replacer.fieldKind') },
            { key: 'source', label: i18n.t('common.replacer.fieldSource') },
            { key: 'detail', label: i18n.t('options.replacerColumnDetail') },
            { key: 'actions', label: '' },
          ]}
          bulkActionLabel={(count) => i18n.t('options.replacerDeleteSelected', [String(count)])}
          onBulkAction={remove}
        >
          {visibleRules.map((rule) => {
            const editing = editingId === rule.id && editForm !== undefined;
            if (editing) {
              return (
                <tr key={rule.id}>
                  <td colSpan={6} className="inline-editor-cell">
                    <div className="stack">
                      <RuleFormFields
                        state={editForm}
                        defaultOrgHost={defaultOrgHost}
                        onChange={(next) => {
                          setEditForm(next);
                          setEditError(undefined);
                        }}
                        orgDatalistId="granted-org-hosts"
                        formatDatalistId="date-format-presets"
                      />
                      <div className="check">
                        <button type="button" className="primary" onClick={saveEdit}>
                          {i18n.t('options.replacerSave')}
                        </button>
                        <button type="button" onClick={cancelEdit}>
                          {i18n.t('options.replacerCancel')}
                        </button>
                        {editError !== undefined && (
                          <p className="error" role="alert">
                            {editError}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              );
            }
            return (
              <tr key={rule.id}>
                <SelectCell selection={selection} id={rule.id} label={rule.source} />
                <td className="hint">{rule.host ?? i18n.t('options.replacerAllOrgs')}</td>
                <td>
                  <span className="badge">{kindLabel(rule.type)}</span>
                </td>
                <td>
                  <code>{rule.source}</code>
                </td>
                <td>
                  <RuleSummary rule={rule} />
                </td>
                <td className="actions">
                  <div className="check">
                    <button type="button" onClick={() => startEdit(rule)}>
                      {i18n.t('options.replacerEdit')}
                    </button>
                    <button type="button" onClick={() => remove([rule.id])}>
                      {i18n.t('options.replacerDelete')}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </SelectableTable>
      )}
    </div>
  );
}

type ReplacerTabProps = {
  origins: string[];
  modules: ModulesState;
  rules: ReplacementRule[];
};

export function ReplacerTab({ origins, modules, rules }: ReplacerTabProps) {
  const configuredHosts = rules.flatMap((item) => (item.host !== undefined ? [item.host] : []));

  return (
    <>
      <section className="stack">
        <h2>{i18n.t('common.replacerHeading')}</h2>
        <p className="hint">{i18n.t('options.replacerUsageHint')}</p>
        <Switch
          checked={modules.chatterReplacer}
          onChange={(enabled) => void vault.modules.setValue({ ...modules, chatterReplacer: enabled })}
          label={i18n.t('options.moduleEnabled')}
        />
      </section>

      <section className="stack">
        <h2>{i18n.t('options.replacerAddHeading')}</h2>
        <AddRuleForm origins={origins} rules={rules} />
      </section>

      <section className="stack">
        <h2>{i18n.t('options.replacerListHeading')}</h2>
        <RulesTable origins={origins} rules={rules} />
        <PendingOrgs origins={origins} hosts={configuredHosts} />
      </section>
    </>
  );
}
