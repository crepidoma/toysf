import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseSettings, type Settings, serializeSettings } from './settings-file.ts';

const settings: Settings = {
  modules: { chatterTweaks: true, chatterMentions: true, queryLogin: false },
  chatterTweaks: { autoExpand: true, hideSidebar: false },
  pageScope: {
    mode: 'deny',
    entries: [
      { recordId: '0F9000000000001AAA', label: 'グループ', host: 'example.lightning.force.com' },
      { recordId: '0TO000000000001AAA', label: 'トピック', host: 'example--dev.sandbox.lightning.force.com' },
    ],
  },
  chatterMentions: [
    {
      id: 'mention-1',
      host: 'example.lightning.force.com',
      key: '@{Alice}',
      name: 'Alice',
      sfid: '005000000000001AAA',
    },
  ],
};

// エクスポートしたファイルの内容を、一部だけ書き換えたものを作る。
const fileWith = (patch: Record<string, unknown>): string => JSON.stringify({ ...JSON.parse(serializeSettings(settings)), ...patch });

describe('serializeSettings と parseSettings', () => {
  it('エクスポートしたファイルをインポートすると、同じ設定に戻る', () => {
    assert.deepEqual(parseSettings(serializeSettings(settings)), { ok: true, settings });
  });

  it('設定の値にない項目は、ファイルに書き出さない', () => {
    const entry = { recordId: '0F9000000000001AAA', label: 'グループ', host: 'example.lightning.force.com', extra: 'x' };
    const withExtra: Settings = { ...settings, pageScope: { ...settings.pageScope, entries: [entry] } };
    assert.doesNotMatch(serializeSettings(withExtra), /extra/);
  });
});

describe('parseSettings', () => {
  it('JSON でないファイルは読み込まない', () => {
    assert.deepEqual(parseSettings('not json'), { ok: false, error: 'invalid' });
  });

  it('設定のファイルでない JSON は読み込まない', () => {
    assert.deepEqual(parseSettings('{"version":1}'), { ok: false, error: 'invalid' });
    assert.deepEqual(parseSettings('[]'), { ok: false, error: 'invalid' });
    assert.deepEqual(parseSettings(fileWith({ format: 'other' })), { ok: false, error: 'invalid' });
  });

  it('この拡張機能より新しいバージョンのファイルは、新しいバージョンのものとして区別する', () => {
    assert.deepEqual(parseSettings(fileWith({ version: 2 })), { ok: false, error: 'unsupportedVersion' });
  });

  it('バージョンが正しくないファイルは読み込まない', () => {
    for (const version of [0, 1.5, '1', null]) {
      assert.deepEqual(parseSettings(fileWith({ version })), { ok: false, error: 'invalid' }, `version: ${version}`);
    }
  });

  it('モジュールのオン、オフが真偽値でなければ読み込まない', () => {
    assert.deepEqual(parseSettings(fileWith({ modules: { chatterTweaks: 'yes' } })), { ok: false, error: 'invalid' });
    assert.deepEqual(parseSettings(fileWith({ modules: undefined })), { ok: false, error: 'invalid' });
  });

  it('補正のオン、オフが真偽値でなければ読み込まない', () => {
    assert.deepEqual(parseSettings(fileWith({ chatterTweaks: { autoExpand: 'yes', hideSidebar: true } })), { ok: false, error: 'invalid' });
  });

  it('適用方式が allow か deny でなければ読み込まない', () => {
    assert.deepEqual(parseSettings(fileWith({ pageScope: { mode: 'all', entries: [] } })), { ok: false, error: 'invalid' });
  });

  it('登録した画面に、正しくないレコード ID やホスト名があれば読み込まない', () => {
    const entry = { recordId: '0F9000000000001AAA', label: 'グループ', host: 'example.lightning.force.com' };
    for (const patch of [{ recordId: '0F9' }, { host: 'example.com' }, { host: 'example.my.salesforce.com' }, { label: 1 }]) {
      const file = fileWith({ pageScope: { mode: 'allow', entries: [{ ...entry, ...patch }] } });
      assert.deepEqual(parseSettings(file), { ok: false, error: 'invalid' }, JSON.stringify(patch));
    }
  });

  it('ホスト名は小文字にそろえ、名前が空ならレコード ID を名前にする', () => {
    const file = fileWith({
      pageScope: { mode: 'allow', entries: [{ recordId: '0F9000000000001AAA', label: '', host: 'Example.Lightning.Force.com' }] },
    });
    assert.deepEqual(parseSettings(file), {
      ok: true,
      settings: {
        modules: settings.modules,
        chatterTweaks: settings.chatterTweaks,
        pageScope: { mode: 'allow', entries: [{ recordId: '0F9000000000001AAA', label: '0F9000000000001AAA', host: 'example.lightning.force.com' }] },
        chatterMentions: settings.chatterMentions,
      },
    });
  });

  it('同じ組織の同じ画面が重複していれば、最初のものだけを残す', () => {
    const entries = [
      { recordId: '0F9000000000001AAA', label: '1 つ目', host: 'example.lightning.force.com' },
      { recordId: '0F9000000000001', label: '2 つ目', host: 'example.lightning.force.com' },
      { recordId: '0F9000000000001AAA', label: '別の組織', host: 'example--dev.sandbox.lightning.force.com' },
    ];
    const result = parseSettings(fileWith({ pageScope: { mode: 'allow', entries } }));
    assert.equal(result.ok, true);
    assert.deepEqual(result.ok && result.settings.pageScope.entries.map((entry) => entry.label), ['1 つ目', '別の組織']);
  });

  it('メンションに不正な項目があれば読み込まず、重複するキーは最初のものだけを残す', () => {
    assert.deepEqual(
      parseSettings(fileWith({ chatterMentions: [{ id: '1', host: 'example.com', key: '@{A}', name: 'A', sfid: '005000000000001AAA' }] })),
      { ok: false, error: 'invalid' },
    );
    const result = parseSettings(
      fileWith({
        chatterMentions: [
          { id: '1', host: 'Example.Lightning.Force.com', key: '@{A}', name: 'First', sfid: '005000000000001AAA' },
          { id: '2', host: 'example.lightning.force.com', key: '@{A}', name: 'Second', sfid: '005000000000002AAA' },
        ],
      }),
    );
    assert.equal(result.ok, true);
    assert.deepEqual(result.ok && result.settings.chatterMentions.map((item) => item.name), ['First']);
  });

  it('Readable Chatter v1 の設定ファイルも読み込める', () => {
    const legacy = JSON.stringify({
      format: 'readable-chatter-settings',
      version: 1,
      chatterTweaks: { autoExpand: false, hideSidebar: true },
      pageScope: settings.pageScope,
    });
    assert.deepEqual(parseSettings(legacy), {
      ok: true,
      settings: {
        modules: { chatterTweaks: true, chatterMentions: true, queryLogin: false },
        chatterTweaks: { autoExpand: false, hideSidebar: true },
        pageScope: settings.pageScope,
        chatterMentions: [],
      },
    });
  });
});
