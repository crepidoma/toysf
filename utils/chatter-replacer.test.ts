import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  applyRulesToText,
  extractMentionCandidate,
  formatDateRule,
  type ReplacementContext,
  type ReplacementRule,
  resolveRulesForHost,
  validateReplacementDraft,
} from './chatter-replacer.ts';

const alice: ReplacementRule = {
  id: '1',
  type: 'mention',
  host: 'example.lightning.force.com',
  source: '@{Alice}',
  name: 'Alice',
  sfid: '005000000000001AAA',
};

const aliceFull: ReplacementRule = {
  id: '2',
  type: 'mention',
  host: 'example.lightning.force.com',
  source: '@{Alice Smith}',
  name: 'Alice Smith',
  sfid: '005000000000002AAA',
};

const dailyGlobal: ReplacementRule = {
  id: '3',
  type: 'static',
  source: '@daily',
  target: '@{Alice}さん\n{{today}}の報告',
};

const dailyOrgOverride: ReplacementRule = {
  id: '4',
  type: 'static',
  host: 'example.lightning.force.com',
  source: '@daily',
  target: '組織専用テンプレート',
};

const todayRule: ReplacementRule = {
  id: '5',
  type: 'date',
  source: '{{today}}',
  format: 'YYYY/MM/DD',
  offset: 0,
};

const yesterdayRule: ReplacementRule = {
  id: '6',
  type: 'date',
  source: '{{yesterday}}',
  format: 'YYYY/MM/DD',
  offset: -1,
};

const ctx = (overrides?: Partial<ReplacementContext>): ReplacementContext => ({
  now: new Date(2026, 11, 3, 9, 5, 0), // 2026-12-03
  locale: 'ja',
  ...overrides,
});

describe('validateReplacementDraft', () => {
  it('メンション、定型文 (全組織共通 / 特定組織)、日時ルールを正規化して受け付ける', () => {
    assert.deepEqual(
      validateReplacementDraft(
        {
          type: 'mention',
          host: ' https://Example.Lightning.Force.com/ ',
          source: ' @{Bob} ',
          name: ' Bob ',
          sfid: ' 005000000000003AAA ',
        },
        [alice],
      ),
      {
        ok: true,
        value: {
          type: 'mention',
          host: 'example.lightning.force.com',
          source: '@{Bob}',
          name: 'Bob',
          sfid: '005000000000003AAA',
        },
      },
    );

    assert.deepEqual(validateReplacementDraft({ type: 'static', host: '', source: ' @sig ', target: 'よろしくお願いします' }, [alice]), {
      ok: true,
      value: { type: 'static', source: '@sig', target: 'よろしくお願いします' },
    });

    assert.deepEqual(validateReplacementDraft({ type: 'date', source: '{{d}}', format: 'YYYY-MM-DD', offset: -1 }, [alice]), {
      ok: true,
      value: { type: 'date', source: '{{d}}', format: 'YYYY-MM-DD', offset: -1 },
    });
  });

  it('全組織共通と同じキーワードでも、特定組織向けなら上書き登録できる', () => {
    const result = validateReplacementDraft({ type: 'static', host: 'example.lightning.force.com', source: '@daily', target: '上書き' }, [
      dailyGlobal,
    ]);
    assert.equal(result.ok, true);
  });

  it('空欄、不正なホスト、不正な SFID、非整数オフセット、同一スコープ内の重複キーワードを拒否する', () => {
    assert.deepEqual(validateReplacementDraft({ type: 'mention', host: '', source: '@{Bob}', name: 'Bob', sfid: '005000000000003AAA' }, [alice]), {
      ok: false,
      error: 'emptyField',
    });
    assert.deepEqual(
      validateReplacementDraft({ type: 'mention', host: 'example.com', source: '@{Bob}', name: 'Bob', sfid: '005000000000003AAA' }, [alice]),
      { ok: false, error: 'invalidHost' },
    );
    assert.deepEqual(
      validateReplacementDraft({ type: 'mention', host: 'example.lightning.force.com', source: '@{Bob}', name: 'Bob', sfid: 'bad' }, [alice]),
      { ok: false, error: 'invalidSfid' },
    );
    assert.deepEqual(validateReplacementDraft({ type: 'static', source: '@empty', target: '' }, [alice]), {
      ok: false,
      error: 'emptyField',
    });
    assert.deepEqual(validateReplacementDraft({ type: 'date', source: '{{d}}', format: 'YYYY', offset: 1.5 }, [alice]), {
      ok: false,
      error: 'invalidOffset',
    });
    assert.deepEqual(validateReplacementDraft({ type: 'static', source: '@daily', target: '重複' }, [dailyGlobal]), {
      ok: false,
      error: 'duplicateSource',
    });
  });

  it('編集中の自分自身 (ignoreId) と同じキーワードなら重複扱いにしない', () => {
    const result = validateReplacementDraft(
      { type: 'mention', host: 'example.lightning.force.com', source: '@{Alice}', name: 'Alice Updated', sfid: '005000000000001AAA' },
      [alice],
      alice.id,
    );
    assert.equal(result.ok, true);
  });
});

describe('extractMentionCandidate', () => {
  it('ユーザーとグループのレコードページからメンション初期値を抽出する', () => {
    assert.deepEqual(
      extractMentionCandidate('https://example.lightning.force.com/lightning/r/User/005000000000001AAA/view', 'Alice | ユーザー | Salesforce'),
      {
        type: 'mention',
        host: 'example.lightning.force.com',
        source: '@{Alice}',
        name: 'Alice',
        sfid: '005000000000001AAA',
      },
    );
    assert.deepEqual(
      extractMentionCandidate('https://example.my.salesforce.com/lightning/r/CollaborationGroup/0F9000000000001AAA/view', '日報 | Salesforce'),
      {
        type: 'mention',
        host: 'example.my.salesforce.com',
        source: '@{日報}',
        name: '日報',
        sfid: '0F9000000000001AAA',
      },
    );
    assert.deepEqual(
      extractMentionCandidate('https://example.lightning.force.com/lightning/page/chatter/record/0F9000000000001AAA', '日報 | Salesforce'),
      {
        type: 'mention',
        host: 'example.lightning.force.com',
        source: '@{日報}',
        name: '日報',
        sfid: '0F9000000000001AAA',
      },
    );
    assert.equal(
      extractMentionCandidate(
        'https://example.lightning.force.com/lightning/page/chatter/record/0TO000000000001AAA',
        '開発部 | トピック | Salesforce',
      ),
      undefined,
    );
  });
});

describe('resolveRulesForHost', () => {
  it('特定組織のルールを全組織共通より優先し、定型文とメンション・日時に分ける', () => {
    const { staticRules, leafRules } = resolveRulesForHost(
      [alice, aliceFull, dailyGlobal, dailyOrgOverride, todayRule],
      'example.lightning.force.com',
    );
    assert.deepEqual(
      staticRules.map((rule) => rule.id),
      ['4'],
    );
    // 長いキーワード (@{Alice Smith}) が @{Alice} より先頭になる。
    assert.deepEqual(
      leafRules.map((rule) => rule.id),
      ['2', '5', '1'],
    );

    // 別の組織では全組織共通の定型文と日時が適用され、他組織のメンションは含まれない。
    const otherOrg = resolveRulesForHost([alice, dailyGlobal, dailyOrgOverride, todayRule], 'other.lightning.force.com');
    assert.deepEqual(
      otherOrg.staticRules.map((rule) => rule.id),
      ['3'],
    );
    assert.deepEqual(
      otherOrg.leafRules.map((rule) => rule.id),
      ['5'],
    );
  });
});

describe('formatDateRule', () => {
  it('日数オフセットを加味した日時をフォーマットする', () => {
    const date = new Date(2026, 11, 3, 9, 5, 0);
    assert.equal(formatDateRule(date, 'YYYY/MM/DD', 0, 'ja'), '2026/12/03');
    assert.equal(formatDateRule(date, 'YYYY/MM/DD', -1, 'ja'), '2026/12/02');
    assert.equal(formatDateRule(date, 'YYYY/MM/DD', 1, 'ja'), '2026/12/04');
  });
});

describe('applyRulesToText', () => {
  it('前後に空白がなくても単純一致で置換する', () => {
    assert.deepEqual(applyRulesToText('@{Alice}さん、{{today}}の報告と{{yesterday}}の件です', [alice, todayRule, yesterdayRule], ctx()), [
      { kind: 'mention', mention: alice },
      { kind: 'text', value: 'さん、2026/12/03の報告と2026/12/02の件です' },
    ]);
  });

  it('共通接頭辞を持つルールがあるときは長いキーワードを優先して置換する', () => {
    const shortRule: ReplacementRule = { ...alice, source: '@{Alice' };
    assert.deepEqual(applyRulesToText('@{Alice Smith}と@{Alice}', [shortRule, alice, aliceFull], ctx()), [
      { kind: 'mention', mention: aliceFull },
      { kind: 'text', value: 'と' },
      { kind: 'mention', mention: alice },
    ]);
  });

  it('複数行の定型文は改行を br セグメントとして展開する', () => {
    assert.deepEqual(applyRulesToText('@daily', [dailyGlobal], ctx()), [
      { kind: 'text', value: '@{Alice}さん' },
      { kind: 'br' },
      { kind: 'text', value: '{{today}}の報告' },
    ]);
  });

  it('一致するルールがなければ undefined を返す', () => {
    assert.equal(applyRulesToText('通常の文章です', [alice, todayRule], ctx()), undefined);
  });
});
