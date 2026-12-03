import type { FormEvent } from 'react';

import { PendingOrgs, SelectableTable, SelectCell } from './shared.tsx';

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

type AddMentionFormProps = {
  origins: string[];
  mentions: MentionEntry[];
};

function AddMentionForm({ origins, mentions }: AddMentionFormProps) {
  const defaultHost = hostOfOriginPattern(origins[0] ?? '') ?? '';
  const [host, setHost] = useState(defaultHost);
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [sfid, setSfid] = useState('');
  const [error, setError] = useState<string>();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);
    const result = validateMentionDraft({ host, key, name, sfid }, mentions);
    if (!result.ok) {
      setError(mentionErrorMessage(result.error));
      return;
    }
    const next: MentionEntry = { id: crypto.randomUUID(), ...result.value };
    await vault.chatterMentions.setValue([...mentions, next]);
    setHost(result.value.host);
    setKey('');
    setName('');
    setSfid('');
  };

  return (
    <form className="stack mention-add-form" onSubmit={(event) => void handleSubmit(event)}>
      <div className="form-grid">
        <label className="field">
          <span>{i18n.t('common.mentions.fieldHost')}</span>
          <input
            type="text"
            list="granted-org-hosts"
            value={host}
            placeholder={i18n.t('common.mentions.fieldHostPlaceholder')}
            onChange={(event) => {
              setHost(event.target.value);
              setError(undefined);
            }}
          />
          <datalist id="granted-org-hosts">
            {origins.map((origin) => {
              const orgHost = hostOfOriginPattern(origin);
              return orgHost !== undefined ? <option key={origin} value={orgHost} /> : null;
            })}
          </datalist>
        </label>
        <label className="field">
          <span>{i18n.t('common.mentions.fieldKey')}</span>
          <input
            type="text"
            value={key}
            placeholder={i18n.t('common.mentions.fieldKeyPlaceholder')}
            onChange={(event) => {
              setKey(event.target.value);
              setError(undefined);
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
              setError(undefined);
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
              setError(undefined);
            }}
          />
        </label>
      </div>
      <div className="check">
        <button type="submit" className="primary">
          {i18n.t('common.mentions.add')}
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

type MentionsTableProps = {
  mentions: MentionEntry[];
};

function MentionsTable({ mentions }: MentionsTableProps) {
  const [filter, setFilter] = useState('');
  const [editingId, setEditingId] = useState<string>();
  const [draft, setDraft] = useState<MentionDraft>();
  const [editError, setEditError] = useState<string>();

  const query = filter.trim().toLowerCase();
  const visibleMentions =
    query === ''
      ? mentions
      : mentions.filter(
          (item) =>
            item.host.toLowerCase().includes(query) ||
            item.key.toLowerCase().includes(query) ||
            item.name.toLowerCase().includes(query) ||
            item.sfid.toLowerCase().includes(query),
        );

  const selection = useRowSelection(visibleMentions.map((item) => item.id));

  const remove = (ids: string[]) => {
    const removing = new Set(ids);
    void vault.chatterMentions.setValue(mentions.filter((item) => !removing.has(item.id)));
    if (editingId !== undefined && removing.has(editingId)) {
      setEditingId(undefined);
      setDraft(undefined);
      setEditError(undefined);
    }
    selection.clear();
  };

  const startEdit = (item: MentionEntry) => {
    setEditingId(item.id);
    setDraft({ host: item.host, key: item.key, name: item.name, sfid: item.sfid });
    setEditError(undefined);
  };

  const cancelEdit = () => {
    setEditingId(undefined);
    setDraft(undefined);
    setEditError(undefined);
  };

  const saveEdit = () => {
    if (editingId === undefined || draft === undefined) {
      return;
    }
    const result = validateMentionDraft(draft, mentions, editingId);
    if (!result.ok) {
      setEditError(mentionErrorMessage(result.error));
      return;
    }
    void vault.chatterMentions.setValue(mentions.map((item) => (item.id === editingId ? { id: item.id, ...result.value } : item)));
    cancelEdit();
  };

  if (mentions.length === 0) {
    return <p className="hint">{i18n.t('options.mentionsNoItems')}</p>;
  }

  return (
    <div className="stack table-wrapper">
      <input
        type="search"
        className="filter-input"
        value={filter}
        placeholder={i18n.t('options.mentionsFilterPlaceholder')}
        onChange={(event) => setFilter(event.target.value)}
      />
      {editError !== undefined && (
        <p className="error" role="alert">
          {editError}
        </p>
      )}
      {visibleMentions.length === 0 ? (
        <p className="hint">{i18n.t('options.mentionsNoMatches')}</p>
      ) : (
        <SelectableTable
          selection={selection}
          headers={[
            { key: 'org', label: i18n.t('common.mentions.fieldHost') },
            { key: 'key', label: i18n.t('common.mentions.fieldKey') },
            { key: 'name', label: i18n.t('common.mentions.fieldName') },
            { key: 'sfid', label: i18n.t('common.mentions.fieldSfid') },
            { key: 'actions', label: '' },
          ]}
          bulkActionLabel={(count) => i18n.t('options.mentionsDeleteSelected', [String(count)])}
          onBulkAction={remove}
        >
          {visibleMentions.map((item) => {
            const editing = editingId === item.id && draft !== undefined;
            return (
              <tr key={item.id}>
                <SelectCell selection={selection} id={item.id} label={item.key} />
                <td>
                  {editing ? (
                    <input
                      type="text"
                      className="cell-input"
                      value={draft.host}
                      aria-label={i18n.t('common.mentions.fieldHost')}
                      onChange={(event) => setDraft({ ...draft, host: event.target.value })}
                    />
                  ) : (
                    <span className="hint">{item.host}</span>
                  )}
                </td>
                <td>
                  {editing ? (
                    <input
                      type="text"
                      className="cell-input"
                      value={draft.key}
                      aria-label={i18n.t('common.mentions.fieldKey')}
                      onChange={(event) => setDraft({ ...draft, key: event.target.value })}
                    />
                  ) : (
                    <code>{item.key}</code>
                  )}
                </td>
                <td>
                  {editing ? (
                    <input
                      type="text"
                      className="cell-input"
                      value={draft.name}
                      aria-label={i18n.t('common.mentions.fieldName')}
                      onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                    />
                  ) : (
                    item.name
                  )}
                </td>
                <td>
                  {editing ? (
                    <input
                      type="text"
                      className="cell-input"
                      value={draft.sfid}
                      aria-label={i18n.t('common.mentions.fieldSfid')}
                      onChange={(event) => setDraft({ ...draft, sfid: event.target.value })}
                    />
                  ) : (
                    <code>{item.sfid}</code>
                  )}
                </td>
                <td className="actions">
                  <div className="check">
                    {editing ? (
                      <>
                        <button type="button" className="primary" onClick={saveEdit}>
                          {i18n.t('options.mentionsSave')}
                        </button>
                        <button type="button" onClick={cancelEdit}>
                          {i18n.t('options.mentionsCancel')}
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" onClick={() => startEdit(item)}>
                          {i18n.t('options.mentionsEdit')}
                        </button>
                        <button type="button" onClick={() => remove([item.id])}>
                          {i18n.t('options.mentionsDelete')}
                        </button>
                      </>
                    )}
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

type MentionsTabProps = {
  origins: string[];
  modules: ModulesState;
  mentions: MentionEntry[];
};

export function MentionsTab({ origins, modules, mentions }: MentionsTabProps) {
  return (
    <>
      <section className="stack">
        <h2>{i18n.t('common.mentionsHeading')}</h2>
        <p className="hint">{i18n.t('options.mentionsUsageHint')}</p>
        <Switch
          checked={modules.chatterMentions}
          onChange={(enabled) => void vault.modules.setValue({ ...modules, chatterMentions: enabled })}
          label={i18n.t('options.moduleEnabled')}
        />
      </section>

      <section className="stack">
        <h2>{i18n.t('options.mentionsAddHeading')}</h2>
        <AddMentionForm origins={origins} mentions={mentions} />
      </section>

      <section className="stack">
        <h2>{i18n.t('options.mentionsListHeading')}</h2>
        <MentionsTable mentions={mentions} />
        <PendingOrgs origins={origins} hosts={mentions.map((item) => item.host)} />
      </section>
    </>
  );
}
