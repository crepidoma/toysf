import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { applyImportedSettings, parseSettings, type Settings, serializeSettings } from './settings-file.ts';

const settings: Settings = {
  modules: { chatterTweaks: true, chatterReplacer: true, queryLogin: false },
  chatterTweaks: {
    autoExpand: true,
    expandComments: true,
    hideSidebar: false,
    postAgeColors: [
      { daysAgo: 0, color: '#fff8db' },
      { daysAgo: 1, color: '#e8f4fd' },
    ],
  },
  pageScope: {
    mode: 'deny',
    entries: [
      { recordId: '0F9000000000001AAA', label: 'グループ', host: 'example.lightning.force.com' },
      { recordId: '0TO000000000001AAA', label: 'トピック', host: 'example--dev.sandbox.lightning.force.com' },
    ],
  },
  chatterReplacer: [
    {
      id: 'rule-1',
      type: 'mention',
      host: 'example.lightning.force.com',
      source: '@{Alice}',
      name: 'Alice',
      sfid: '005000000000001AAA',
    },
    {
      id: 'rule-2',
      type: 'static',
      source: '@daily',
      target: '@{Alice}さん\n{{today}}の報告',
    },
    {
      id: 'rule-3',
      type: 'date',
      source: '{{today}}',
      format: 'YYYY/MM/DD',
      offset: 0,
    },
  ],
};

// エクスポートしたファイルの内容を、一部だけ書き換えたものを作る。
const fileWith = (patch: Record<string, unknown>): string => JSON.stringify({ ...JSON.parse(serializeSettings(settings)), ...patch });

describe('serializeSettings と parseSettings', () => {
  it('エクスポートしたファイルをインポートすると、同じ設定に戻る', () => {
    assert.deepEqual(parseSettings(serializeSettings(settings)), { ok: true, imported: { mode: 'replace', settings } });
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
    assert.deepEqual(parseSettings(fileWith({ modules: { chatterTweaks: 'yes', chatterReplacer: true, queryLogin: false } })), {
      ok: false,
      error: 'invalid',
    });
    assert.deepEqual(parseSettings(fileWith({ modules: { chatterTweaks: true } })), { ok: false, error: 'invalid' });
    assert.deepEqual(parseSettings(fileWith({ modules: undefined })), { ok: false, error: 'invalid' });
  });

  it('補正のオン、オフが真偽値でなければ読み込まない', () => {
    assert.deepEqual(parseSettings(fileWith({ chatterTweaks: { autoExpand: 'yes', expandComments: true, hideSidebar: true } })), {
      ok: false,
      error: 'invalid',
    });
    assert.deepEqual(parseSettings(fileWith({ chatterTweaks: { autoExpand: true, expandComments: 'yes', hideSidebar: true } })), {
      ok: false,
      error: 'invalid',
    });
    assert.deepEqual(parseSettings(fileWith({ chatterTweaks: { autoExpand: true, hideSidebar: true } })), {
      ok: false,
      error: 'invalid',
    });
  });

  it('背景色ルールは省略時に空配列となり、不正な値は読み込まない', () => {
    const withoutColors = parseSettings(fileWith({ chatterTweaks: { autoExpand: true, expandComments: true, hideSidebar: false } }));
    assert.equal(withoutColors.ok, true);
    assert.deepEqual(
      withoutColors.ok && withoutColors.imported.mode === 'replace' && withoutColors.imported.settings.chatterTweaks.postAgeColors,
      [],
    );

    assert.deepEqual(
      parseSettings(
        fileWith({
          chatterTweaks: { autoExpand: true, expandComments: true, hideSidebar: false, postAgeColors: [{ daysAgo: -1, color: '#fff8db' }] },
        }),
      ),
      { ok: false, error: 'invalid' },
    );
    assert.deepEqual(
      parseSettings(
        fileWith({
          chatterTweaks: { autoExpand: true, expandComments: true, hideSidebar: false, postAgeColors: [{ daysAgo: 0, color: 'red' }] },
        }),
      ),
      { ok: false, error: 'invalid' },
    );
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
      imported: {
        mode: 'replace',
        settings: {
          modules: settings.modules,
          chatterTweaks: settings.chatterTweaks,
          pageScope: {
            mode: 'allow',
            entries: [{ recordId: '0F9000000000001AAA', label: '0F9000000000001AAA', host: 'example.lightning.force.com' }],
          },
          chatterReplacer: settings.chatterReplacer,
        },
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
    assert.deepEqual(result.ok && result.imported.mode === 'replace' && result.imported.settings.pageScope.entries.map((entry) => entry.label), [
      '1 つ目',
      '別の組織',
    ]);
  });

  it('置換ルールに不正な項目があれば読み込まず、同一スコープ内の重複キーワードは最初のものだけを残す', () => {
    assert.deepEqual(
      parseSettings(
        fileWith({
          chatterReplacer: [{ id: '1', type: 'mention', host: 'example.com', source: '@{A}', name: 'A', sfid: '005000000000001AAA' }],
        }),
      ),
      { ok: false, error: 'invalid' },
    );
    const result = parseSettings(
      fileWith({
        chatterReplacer: [
          { id: '1', type: 'mention', host: 'Example.Lightning.Force.com', source: '@{A}', name: 'First', sfid: '005000000000001AAA' },
          { id: '2', type: 'static', host: 'example.lightning.force.com', source: '@{A}', target: 'Second' },
          { id: '3', type: 'static', source: '@{A}', target: 'Global' },
        ],
      }),
    );
    assert.equal(result.ok, true);
    // 特定組織と全組織共通は別スコープとして残る。
    assert.deepEqual(result.ok && result.imported.mode === 'replace' && result.imported.settings.chatterReplacer.map((item) => item.id), ['1', '3']);
  });

  it('Readable Chatter v1 と Salesforce chatter mentions replacer の設定ファイルを連続でマージできる', () => {
    const legacyReadable = JSON.stringify({
      format: 'readable-chatter-settings',
      version: 1,
      chatterTweaks: { autoExpand: false, hideSidebar: true },
      pageScope: {
        mode: 'allow',
        entries: [{ recordId: '0F9000000000009AAA', label: '移行グループ', host: 'example.lightning.force.com' }],
      },
    });
    const legacyMentions = JSON.stringify({
      format: 'salesforce-chatter-mentions-replacer-settings',
      version: 1,
      mentions: [
        {
          id: 'm1',
          env: 'https://Example.Lightning.Force.com',
          key: '@{Bob}',
          name: 'Bob',
          sfid: '005000000000002AAA',
        },
        {
          id: 'm2',
          env: 'https://example.lightning.force.com',
          key: '@{Alice}',
          name: 'Duplicate Alice',
          sfid: '005000000000001AAA',
        },
      ],
    });

    const parsedReadable = parseSettings(legacyReadable);
    assert.equal(parsedReadable.ok, true);
    assert.equal(parsedReadable.ok && parsedReadable.imported.mode, 'merge');

    const parsedMentions = parseSettings(legacyMentions);
    assert.equal(parsedMentions.ok, true);
    assert.equal(parsedMentions.ok && parsedMentions.imported.mode, 'merge');

    // 既存設定へ Readable Chatter → Mentions Replacer の順にマージしても、両方の設定と既存の他設定が維持される。
    const afterReadable = applyImportedSettings(settings, parsedReadable.ok ? parsedReadable.imported : ({} as never));
    const afterBoth = applyImportedSettings(afterReadable, parsedMentions.ok ? parsedMentions.imported : ({} as never));

    assert.deepEqual(afterBoth.modules, settings.modules);
    assert.deepEqual(afterBoth.chatterTweaks, {
      autoExpand: false,
      expandComments: true,
      hideSidebar: true,
      postAgeColors: settings.chatterTweaks.postAgeColors,
    });
    assert.equal(afterBoth.pageScope.mode, 'allow');
    assert.deepEqual(
      afterBoth.pageScope.entries.map((e) => e.recordId),
      ['0F9000000000001AAA', '0TO000000000001AAA', '0F9000000000009AAA'],
    );
    // 既存の @{Alice} は維持され、新規の @{Bob} だけが追加される。
    assert.deepEqual(
      afterBoth.chatterReplacer.map((r) => r.source),
      ['@{Alice}', '@daily', '{{today}}', '@{Bob}'],
    );
  });
});
