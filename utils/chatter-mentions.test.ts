import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { extractMentionCandidate, type MentionEntry, planTextReplacements, validateMentionDraft } from './chatter-mentions.ts';

const alice: MentionEntry = {
  id: '1',
  host: 'example.lightning.force.com',
  key: '@{Alice}',
  name: 'Alice',
  sfid: '005000000000001AAA',
};

const team: MentionEntry = {
  id: '2',
  host: 'example.lightning.force.com',
  key: '@{Team}',
  name: 'Dev Team',
  sfid: '0F9000000000001AAA',
};

describe('validateMentionDraft', () => {
  it('URL 形式のホストも小文字ホスト名へ正規化して受け付ける', () => {
    const result = validateMentionDraft(
      {
        host: ' https://Example.Lightning.Force.com/ ',
        key: ' @{Bob} ',
        name: ' Bob ',
        sfid: ' 005000000000002AAA ',
      },
      [alice],
    );
    assert.deepEqual(result, {
      ok: true,
      value: {
        host: 'example.lightning.force.com',
        key: '@{Bob}',
        name: 'Bob',
        sfid: '005000000000002AAA',
      },
    });
  });

  it('空欄、不正なホスト、不正な SFID、同一ホスト内の重複キーを拒否する', () => {
    assert.deepEqual(validateMentionDraft({ host: '', key: '@{Bob}', name: 'Bob', sfid: '005000000000002AAA' }, [alice]), {
      ok: false,
      error: 'emptyField',
    });
    assert.deepEqual(validateMentionDraft({ host: 'example.com', key: '@{Bob}', name: 'Bob', sfid: '005000000000002AAA' }, [alice]), {
      ok: false,
      error: 'invalidHost',
    });
    assert.deepEqual(validateMentionDraft({ host: 'example.lightning.force.com', key: '@{Bob}', name: 'Bob', sfid: 'invalid' }, [alice]), {
      ok: false,
      error: 'invalidSfid',
    });
    assert.deepEqual(
      validateMentionDraft({ host: 'example.lightning.force.com', key: '@{Alice}', name: 'Alice 2', sfid: '005000000000002AAA' }, [alice]),
      { ok: false, error: 'duplicateKey' },
    );
  });

  it('編集中の自分自身(ignoreId)と同じキーなら重複扱いにしない', () => {
    const result = validateMentionDraft(
      { host: 'example.lightning.force.com', key: '@{Alice}', name: 'Alice Updated', sfid: '005000000000001AAA' },
      [alice],
      alice.id,
    );
    assert.equal(result.ok, true);
  });
});

describe('extractMentionCandidate', () => {
  it('ユーザーとグループのレコードページから初期値を抽出する', () => {
    assert.deepEqual(
      extractMentionCandidate('https://example.lightning.force.com/lightning/r/User/005000000000001AAA/view', 'Alice | ユーザー | Salesforce'),
      {
        host: 'example.lightning.force.com',
        key: '@{Alice}',
        name: 'Alice',
        sfid: '005000000000001AAA',
      },
    );
    assert.deepEqual(
      extractMentionCandidate('https://example.my.salesforce.com/lightning/r/CollaborationGroup/0F9000000000001AAA/view', '日報 | Salesforce'),
      {
        host: 'example.my.salesforce.com',
        key: '@{日報}',
        name: '日報',
        sfid: '0F9000000000001AAA',
      },
    );
  });

  it('ユーザー・グループ以外のレコードや非 Salesforce URL では undefined を返す', () => {
    assert.equal(
      extractMentionCandidate('https://example.lightning.force.com/lightning/r/Topic/0TO000000000001AAA/view', '開発 | トピック | Salesforce'),
      undefined,
    );
    assert.equal(extractMentionCandidate('https://example.com/lightning/r/User/005000000000001AAA/view', 'Alice'), undefined);
  });
});

describe('planTextReplacements', () => {
  it('空白または文字列端で区切られたキーだけをメンションへ置換する', () => {
    const result = planTextReplacements('@{Alice} 確認お願いします @{Team}', [alice, team]);
    assert.deepEqual(result, [
      { kind: 'mention', mention: alice },
      { kind: 'text', value: ' 確認お願いします ' },
      { kind: 'mention', mention: team },
    ]);
  });

  it('単語の途中に埋め込まれたキーは置換しない', () => {
    const result = planTextReplacements('foo@{Alice}bar', [alice]);
    assert.equal(result, undefined);
  });

  it('置換対象がなければ undefined を返す', () => {
    assert.equal(planTextReplacements('通常のテキスト', [alice]), undefined);
  });
});
