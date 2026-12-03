import { useCallback, useEffect, useState } from 'react';

/** クエリーログインに必要な任意権限(`webRequest`, `webNavigation`, `https://*.salesforce.com/*`)が付与されているか。読み込むまでは undefined。 */
export function useQueryLoginPermission(): boolean | undefined {
  const [granted, setGranted] = useState<boolean>();

  const refresh = useCallback(async () => {
    const has = await browser.permissions.contains({
      permissions: [...QUERY_LOGIN_PERMISSIONS.permissions],
      origins: [...QUERY_LOGIN_PERMISSIONS.origins],
    });
    setGranted(has);
  }, []);

  useEffect(() => {
    void refresh();
    browser.permissions.onAdded.addListener(refresh);
    browser.permissions.onRemoved.addListener(refresh);
    return () => {
      browser.permissions.onAdded.removeListener(refresh);
      browser.permissions.onRemoved.removeListener(refresh);
    };
  }, [refresh]);

  return granted;
}
