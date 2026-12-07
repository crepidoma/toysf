import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isPageInScope, type PageScope, pageLabelFromTitle } from './page-scope.ts';

const LISTED_URL = 'https://example.lightning.force.com/lightning/r/CollaborationGroup/0F9000000000001AAA/view';
const UNLISTED_URL = 'https://example.lightning.force.com/lightning/r/CollaborationGroup/0F9000000000002AAA/view';
const NON_RECORD_URL = 'https://example.lightning.force.com/lightning/page/chatter';
const entries = [{ recordId: '0F9000000000001AAA', label: 'グループ', host: 'example.lightning.force.com' }];

describe('isPageInScope', () => {
  describe('ホワイトリスト方式', () => {
    const scope: PageScope = { mode: 'allow', entries };

    it('登録した画面に適用する', () => {
      assert.equal(isPageInScope(LISTED_URL, scope), true);
    });

    it('登録していない画面とレコードページ以外には適用しない', () => {
      assert.equal(isPageInScope(UNLISTED_URL, scope), false);
      assert.equal(isPageInScope(NON_RECORD_URL, scope), false);
    });
  });

  describe('ブラックリスト方式', () => {
    const scope: PageScope = { mode: 'deny', entries };

    it('登録した画面には適用しない', () => {
      assert.equal(isPageInScope(LISTED_URL, scope), false);
    });

    it('登録していない画面とレコードページ以外に適用する', () => {
      assert.equal(isPageInScope(UNLISTED_URL, scope), true);
      assert.equal(isPageInScope(NON_RECORD_URL, scope), true);
    });
  });

  it('15 桁の ID で登録した画面も、18 桁の ID の URL で判定できる', () => {
    const scope: PageScope = { mode: 'allow', entries: [{ recordId: '0F9000000000001', label: 'グループ', host: 'example.lightning.force.com' }] };
    assert.equal(isPageInScope(LISTED_URL, scope), true);
  });

  it('Chatter レコードページ (/lightning/page/chatter/record/<ID>) の URL も同じレコードとして判定する', () => {
    const chatterRecordUrl = 'https://example.lightning.force.com/lightning/page/chatter/record/0F9000000000001AAA';
    assert.equal(isPageInScope(chatterRecordUrl, { mode: 'allow', entries }), true);
    assert.equal(isPageInScope(chatterRecordUrl, { mode: 'deny', entries }), false);
  });

  it('同じレコード ID でも、登録した組織と違う組織の画面は登録した画面とみなさない', () => {
    // Full sandbox などは本番のレコードを ID ごとコピーするので、同じ ID の画面がほかの組織にもある。
    const sandboxUrl = 'https://example--full.sandbox.lightning.force.com/lightning/r/CollaborationGroup/0F9000000000001AAA/view';
    assert.equal(isPageInScope(sandboxUrl, { mode: 'allow', entries }), false);
    assert.equal(isPageInScope(sandboxUrl, { mode: 'deny', entries }), true);
  });
});

describe('pageLabelFromTitle', () => {
  it('グループのタイトルから、末尾の「 | Salesforce」を取り除く', () => {
    assert.equal(pageLabelFromTitle('日報 | Salesforce'), '日報');
  });

  it('トピックなどのタイトルから、オブジェクト名と「 | Salesforce」を取り除く', () => {
    assert.equal(pageLabelFromTitle('開発部 | トピック | Salesforce'), '開発部');
    assert.equal(pageLabelFromTitle('Dev | Topic | Salesforce'), 'Dev');
  });

  it('レコード名に「 | 」を含んでいても、オブジェクト名だけを取り除く', () => {
    assert.equal(pageLabelFromTitle('A | B | トピック | Salesforce'), 'A | B');
  });

  it('末尾が「 | Salesforce」でなければ、そのまま返す', () => {
    assert.equal(pageLabelFromTitle('Lightning Experience'), 'Lightning Experience');
  });
});
