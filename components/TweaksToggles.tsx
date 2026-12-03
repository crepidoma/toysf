type TweaksTogglesProps = {
  tweaks: ChatterTweaks;
};

/** 投稿・コメントの自動展開と右側の列の非表示のオン、オフ。即時反映される設定なのでスイッチを使う。 */
export function TweaksToggles({ tweaks }: TweaksTogglesProps) {
  const update = (patch: Partial<ChatterTweaks>) => void vault.chatterTweaks.setValue({ ...tweaks, ...patch });

  return (
    <div className="stack">
      <Switch checked={tweaks.autoExpand} onChange={(autoExpand) => update({ autoExpand })} label={i18n.t('common.autoExpand')} />
      <Switch checked={tweaks.expandComments} onChange={(expandComments) => update({ expandComments })} label={i18n.t('common.expandComments')} />
      <Switch checked={tweaks.hideSidebar} onChange={(hideSidebar) => update({ hideSidebar })} label={i18n.t('common.hideSidebar')} />
    </div>
  );
}
