import { type FormEvent, type KeyboardEvent, useId } from 'react';

// 白背景とコメント欄背景 (#f3f3f3) の両方で判別しやすく、文字の可読性を保つ淡いパステル系のプリセット (暖色 → 寒色)。
const PRESET_COLORS = [
  '#ffe8e8',
  '#ffeedd',
  '#fff4cc',
  '#fff8db',
  '#f2f8d8',
  '#e6f6e3',
  '#dcf5f0',
  '#dff0fd',
  '#e5ebff',
  '#ebe5fd',
  '#f7e6fa',
  '#f4ebe1',
] as const;

const DEFAULT_COLOR = '#fff8db';

function nextSuggestedDaysAgo(rules: readonly PostAgeColorRule[]): number {
  if (rules.length === 0) {
    return 0;
  }
  return Math.max(...rules.map((rule) => rule.daysAgo)) + 1;
}

function parseNonNegativeInt(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return undefined;
  }
  const value = Number(trimmed);
  return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function formatDaysAgoUnit(daysAgo: number): string {
  if (daysAgo === 0) {
    return i18n.t('options.postAgeColorUnitToday');
  }
  if (daysAgo === 1) {
    return i18n.t('options.postAgeColorUnitOne');
  }
  return i18n.t('options.postAgeColorUnitMany');
}

function formatDaysAgoLabel(daysAgo: number): string {
  return `${daysAgo} ${formatDaysAgoUnit(daysAgo)}`;
}

type PostAgeColorRowProps = {
  rule: PostAgeColorRule;
  allRules: readonly PostAgeColorRule[];
  presetListId: string;
  onChangeDays: (oldDaysAgo: number, nextDaysAgo: number) => void;
  onChangeColor: (daysAgo: number, nextColor: string) => void;
  onDelete: (daysAgo: number) => void;
};

function PostAgeColorRow({ rule, allRules, presetListId, onChangeDays, onChangeColor, onDelete }: PostAgeColorRowProps) {
  const [daysText, setDaysText] = useState(() => String(rule.daysAgo));
  const [rowError, setRowError] = useState<string>();
  const errorId = useId();

  // 外部からの変更 (インポート等) に追従する。
  useEffect(() => {
    setDaysText(String(rule.daysAgo));
    setRowError(undefined);
  }, [rule.daysAgo]);

  const commitDays = () => {
    const parsed = parseNonNegativeInt(daysText);
    if (parsed === undefined) {
      setRowError(i18n.t('options.postAgeColorInvalidDays'));
      return;
    }
    if (parsed === rule.daysAgo) {
      setDaysText(String(rule.daysAgo));
      setRowError(undefined);
      return;
    }
    if (allRules.some((other) => other.daysAgo === parsed)) {
      setRowError(i18n.t('options.postAgeColorDuplicateDays'));
      return;
    }
    setRowError(undefined);
    onChangeDays(rule.daysAgo, parsed);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      commitDays();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setDaysText(String(rule.daysAgo));
      setRowError(undefined);
    }
  };

  return (
    <tr>
      <td>
        <div className="age-color-row-days">
          <input
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            className="age-color-row-days-input"
            value={daysText}
            aria-label={i18n.t('options.postAgeColorEditDaysAria', [formatDaysAgoLabel(rule.daysAgo)])}
            aria-invalid={rowError !== undefined || undefined}
            aria-describedby={rowError !== undefined ? errorId : undefined}
            onChange={(event) => {
              setDaysText(event.target.value);
              setRowError(undefined);
            }}
            onBlur={commitDays}
            onKeyDown={handleKeyDown}
          />
          <span className="hint">{formatDaysAgoUnit(rule.daysAgo)}</span>
        </div>
        {rowError !== undefined && (
          <p id={errorId} className="error age-color-row-error" role="alert">
            {rowError}
          </p>
        )}
      </td>
      <td>
        <label className="age-color-picker">
          <input
            type="color"
            list={presetListId}
            value={rule.color}
            aria-label={formatDaysAgoLabel(rule.daysAgo)}
            onChange={(event) => onChangeColor(rule.daysAgo, event.target.value)}
          />
          <code>{rule.color}</code>
        </label>
      </td>
      <td className="actions">
        <button type="button" onClick={() => onDelete(rule.daysAgo)}>
          {i18n.t('options.replacerDelete')}
        </button>
      </td>
    </tr>
  );
}

type PostAgeColorsSectionProps = {
  tweaks: ChatterTweaks;
};

/** 投稿・コメントの経過日数ごとの背景色ルールを管理するセクション。 */
export function PostAgeColorsSection({ tweaks }: PostAgeColorsSectionProps) {
  const rules = tweaks.postAgeColors;
  const [daysAgoText, setDaysAgoText] = useState(() => String(nextSuggestedDaysAgo(rules)));
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [error, setError] = useState<string>();
  const presetListId = useId();
  const daysInputId = useId();
  const formErrorId = useId();

  const saveRules = (next: PostAgeColorRule[]) => {
    void vault.chatterTweaks.setValue({
      ...tweaks,
      postAgeColors: normalizePostAgeColorRules(next),
    });
  };

  const handleDaysTextChange = (nextText: string) => {
    setDaysAgoText(nextText);
    setError(undefined);
  };

  const handleSelectColor = (nextColor: string) => {
    setColor(nextColor.toLowerCase());
    setError(undefined);
  };

  const handleAdd = (event: FormEvent) => {
    event.preventDefault();
    const daysAgo = parseNonNegativeInt(daysAgoText);
    if (daysAgo === undefined) {
      setError(i18n.t('options.postAgeColorInvalidDays'));
      return;
    }
    if (rules.some((rule) => rule.daysAgo === daysAgo)) {
      setError(i18n.t('options.postAgeColorDuplicateDays'));
      return;
    }
    if (!isHexColor(color)) {
      return;
    }

    const next = normalizePostAgeColorRules([...rules, { daysAgo, color }]);
    saveRules(next);
    setDaysAgoText(String(nextSuggestedDaysAgo(next)));
    setError(undefined);
  };

  const handleDaysChange = (oldDaysAgo: number, nextDaysAgo: number) => {
    saveRules(rules.map((rule) => (rule.daysAgo === oldDaysAgo ? { ...rule, daysAgo: nextDaysAgo } : rule)));
  };

  const handleColorChange = (daysAgo: number, nextColor: string) => {
    if (!isHexColor(nextColor)) {
      return;
    }
    saveRules(rules.map((rule) => (rule.daysAgo === daysAgo ? { ...rule, color: nextColor.toLowerCase() } : rule)));
  };

  const handleDelete = (daysAgo: number) => {
    saveRules(rules.filter((rule) => rule.daysAgo !== daysAgo));
  };

  return (
    <section className="stack">
      <h2>{i18n.t('options.postAgeColorsHeading')}</h2>
      <p className="hint">{i18n.t('options.postAgeColorsDescription')}</p>

      <datalist id={presetListId}>
        {PRESET_COLORS.map((preset) => (
          <option key={preset} value={preset} />
        ))}
      </datalist>

      <form className="stack age-color-form" onSubmit={handleAdd} noValidate>
        <div className="age-color-inputs">
          <div className="field age-color-days-field">
            <label htmlFor={daysInputId}>{i18n.t('options.postAgeColorColumnDays')}</label>
            <input
              id={daysInputId}
              name="daysAgo"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={daysAgoText}
              aria-invalid={error !== undefined || undefined}
              aria-describedby={error !== undefined ? formErrorId : undefined}
              onChange={(event) => handleDaysTextChange(event.target.value)}
            />
          </div>

          <label className="field age-color-picker-field">
            <span>{i18n.t('options.postAgeColorColumnColor')}</span>
            <span className="age-color-picker">
              <input type="color" list={presetListId} value={color} onChange={(event) => handleSelectColor(event.target.value)} />
              <code>{color}</code>
            </span>
          </label>

          <button type="submit" className="primary">
            {i18n.t('common.replacer.add')}
          </button>
        </div>

        {error !== undefined && (
          <p id={formErrorId} className="error" role="alert">
            {error}
          </p>
        )}
      </form>

      {rules.length === 0 ? (
        <p className="hint">{i18n.t('options.postAgeColorsEmpty')}</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{i18n.t('options.postAgeColorColumnDays')}</th>
                <th>{i18n.t('options.postAgeColorColumnColor')}</th>
                <th className="actions" />
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => (
                <PostAgeColorRow
                  key={rule.daysAgo}
                  rule={rule}
                  allRules={rules}
                  presetListId={presetListId}
                  onChangeDays={handleDaysChange}
                  onChangeColor={handleColorChange}
                  onDelete={handleDelete}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
