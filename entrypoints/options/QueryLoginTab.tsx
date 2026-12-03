type QueryLoginTabProps = {
  modules: ModulesState;
  hasPermission: boolean;
  onToggle: (enabled: boolean) => Promise<void>;
  onGrantPermission: () => Promise<void>;
  permissionDenied: boolean;
};

export function QueryLoginTab({ modules, hasPermission, onToggle, onGrantPermission, permissionDenied }: QueryLoginTabProps) {
  return (
    <>
      <section className="stack">
        <h2>{i18n.t('common.queryLoginHeading')}</h2>
        <p className="hint">{i18n.t('common.modules.queryLogin.description')}</p>
        <Switch
          checked={modules.queryLogin && hasPermission}
          onChange={(enabled) => void onToggle(enabled)}
          label={i18n.t('options.moduleEnabled')}
        />
        {modules.queryLogin && !hasPermission && (
          <div className="notice stack">
            <p>{i18n.t('options.queryLoginPermissionMissing')}</p>
            <button type="button" className="primary" onClick={() => void onGrantPermission()}>
              {i18n.t('options.queryLoginGrantPermission')}
            </button>
          </div>
        )}
        {permissionDenied && (
          <p className="error" role="alert">
            {i18n.t('options.queryLoginPermissionDenied')}
          </p>
        )}
      </section>

      <section className="stack">
        <h2>{i18n.t('options.queryLoginUsageHeading')}</h2>
        <p>{i18n.t('options.queryLoginUsageDescription')}</p>
        <p className="hint">
          <code>https://login.salesforce.com/?un=user@example.com&amp;pw=...</code>
        </p>
        <p className="hint">{i18n.t('options.queryLoginPermissionsNote')}</p>
        <p className="hint">{i18n.t('options.queryLoginPrivacyNote')}</p>
      </section>
    </>
  );
}
