import type { ReactNode } from 'react';

type SelectableTableProps = {
  selection: RowSelection;
  headers: { key: string; label: string }[];
  /** 選択した項目にまとめて行う操作のボタンの文言。選択した件数を受け取る。 */
  bulkActionLabel: (count: number) => string;
  onBulkAction: (ids: string[]) => void;
  children: ReactNode;
};

/** 先頭の列にチェックボックスを配置し、選択した行にまとめて操作できる表。 */
export function SelectableTable({ selection, headers, bulkActionLabel, onBulkAction, children }: SelectableTableProps) {
  return (
    <div className="stack table-wrapper">
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th className="select">
                <input
                  type="checkbox"
                  aria-label={i18n.t('options.selectAll')}
                  checked={selection.allSelected}
                  onChange={(event) => selection.setAllSelected(event.target.checked)}
                />
              </th>
              {headers.map(({ key, label }) => (
                <th key={key}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
      <button type="button" disabled={selection.selectedIds.length === 0} onClick={() => onBulkAction(selection.selectedIds)}>
        {bulkActionLabel(selection.selectedIds.length)}
      </button>
    </div>
  );
}

export function SelectCell({ selection, id, label }: { selection: RowSelection; id: string; label: string }) {
  return (
    <td className="select">
      <input
        type="checkbox"
        aria-label={i18n.t('options.selectEntry', [label])}
        checked={selection.isSelected(id)}
        onChange={(event) => selection.setSelected(id, event.target.checked)}
      />
    </td>
  );
}

/** 登録した設定に含まれるホストのうち、まだ権限を許可していない組織の一覧。 */
export function PendingOrgs({ origins, hosts }: { origins: string[]; hosts: readonly string[] }) {
  const [denied, setDenied] = useState(false);
  const missingHosts = [...new Set(hosts)].filter((host) => !origins.includes(originPatternForHost(host)));

  // 権限の確認は利用者の操作から求める必要があるので、ボタンのクリックで呼ぶ。
  const enable = async (host: string) => {
    setDenied(!(await browser.permissions.request({ origins: [originPatternForHost(host)] })));
  };

  if (missingHosts.length === 0) {
    return null;
  }
  return (
    <div className="notice stack">
      <p>{i18n.t('options.pendingOrgsDescription')}</p>
      <ul className="pending-orgs">
        {missingHosts.map((host) => (
          <li key={host}>
            <span>{host}</span>
            <button type="button" onClick={() => void enable(host)}>
              {i18n.t('options.enableOrg')}
            </button>
          </li>
        ))}
      </ul>
      {denied && <p className="error">{i18n.t('options.enableOrgDenied')}</p>}
    </div>
  );
}
