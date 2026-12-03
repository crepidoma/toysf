import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createQueryLoginTracker, extractQueryCredentials, isSalesforceDomainHost, isSalesforceLoginUrl } from './query-login.ts';

describe('isSalesforceDomainHost と isSalesforceLoginUrl', () => {
  it('login / test / My Domain の salesforce.com ホストを受け付ける', () => {
    assert.equal(isSalesforceDomainHost('login.salesforce.com'), true);
    assert.equal(isSalesforceDomainHost('test.salesforce.com'), true);
    assert.equal(isSalesforceDomainHost('example.my.salesforce.com'), true);
    assert.equal(isSalesforceDomainHost('example--dev.sandbox.my.salesforce.com'), true);
    assert.equal(isSalesforceLoginUrl('https://login.salesforce.com/'), true);
  });

  it('HTTP や他ドメインは受け付けない', () => {
    assert.equal(isSalesforceDomainHost('salesforce.com.example.com'), false);
    assert.equal(isSalesforceDomainHost('example.lightning.force.com'), false);
    assert.equal(isSalesforceLoginUrl('http://login.salesforce.com/'), false);
    assert.equal(isSalesforceLoginUrl('https://example.com/?un=a&pw=b'), false);
  });
});

describe('extractQueryCredentials', () => {
  it('un と pw の両方が含まれる URL から認証情報を取り出す', () => {
    assert.deepEqual(extractQueryCredentials('https://login.salesforce.com/?un=user%40example.com&pw=secret123'), {
      un: 'user@example.com',
      pw: 'secret123',
    });
  });

  it('un または pw が欠けているか空なら undefined を返す', () => {
    assert.equal(extractQueryCredentials('https://login.salesforce.com/?un=user'), undefined);
    assert.equal(extractQueryCredentials('https://login.salesforce.com/?pw=secret'), undefined);
    assert.equal(extractQueryCredentials('https://login.salesforce.com/?un=&pw=secret'), undefined);
    assert.equal(extractQueryCredentials('https://example.com/?un=user&pw=secret'), undefined);
  });
});

describe('createQueryLoginTracker', () => {
  it('リダイレクトを挟んだリクエスト完了からナビゲーション完了まで認証情報を引き渡し、消費後に削除する', () => {
    const tracker = createQueryLoginTracker();
    tracker.onBeforeNavigate(10, 0, -1);
    tracker.onBeforeRequest('req-1', 10, 0, -1, 'https://login.salesforce.com/?un=alice%40example.com&pw=pass');
    tracker.onRequestCompleted('req-1', 10);

    assert.deepEqual(tracker.consumeForNavigation(10, 0, 'https://example.my.salesforce.com/'), {
      un: 'alice@example.com',
      pw: 'pass',
    });
    // 1 回消費されたら残らない。
    assert.equal(tracker.consumeForNavigation(10, 0, 'https://example.my.salesforce.com/'), undefined);
  });

  it('サブフレームのリクエストやナビゲーションは無視する', () => {
    const tracker = createQueryLoginTracker();
    tracker.onBeforeRequest('req-sub', 10, 1, 0, 'https://login.salesforce.com/?un=alice&pw=pass');
    tracker.onRequestCompleted('req-sub', 10);
    assert.equal(tracker.consumeForNavigation(10, 0, 'https://login.salesforce.com/'), undefined);

    tracker.onBeforeRequest('req-main', 10, 0, -1, 'https://login.salesforce.com/?un=alice&pw=pass');
    tracker.onRequestCompleted('req-main', 10);
    assert.equal(tracker.consumeForNavigation(10, 1, 'https://login.salesforce.com/'), undefined);
  });

  it('新しいナビゲーション開始、エラー、タブ削除、clear で残っていた認証情報を破棄する', () => {
    const tracker = createQueryLoginTracker();
    tracker.onBeforeRequest('req-1', 10, 0, -1, 'https://login.salesforce.com/?un=alice&pw=pass');
    tracker.onRequestError('req-1');
    tracker.onRequestCompleted('req-1', 10);
    assert.equal(tracker.consumeForNavigation(10, 0, 'https://login.salesforce.com/'), undefined);

    tracker.onBeforeRequest('req-2', 10, 0, -1, 'https://login.salesforce.com/?un=alice&pw=pass');
    tracker.onRequestCompleted('req-2', 10);
    tracker.onBeforeNavigate(10, 0, -1);
    assert.equal(tracker.consumeForNavigation(10, 0, 'https://login.salesforce.com/'), undefined);

    tracker.onBeforeRequest('req-3', 11, 0, -1, 'https://login.salesforce.com/?un=alice&pw=pass');
    tracker.onRequestCompleted('req-3', 11);
    tracker.onTabRemoved(11);
    assert.equal(tracker.consumeForNavigation(11, 0, 'https://login.salesforce.com/'), undefined);

    tracker.onBeforeRequest('req-4', 12, 0, -1, 'https://login.salesforce.com/?un=alice&pw=pass');
    tracker.onRequestCompleted('req-4', 12);
    tracker.clear();
    assert.equal(tracker.consumeForNavigation(12, 0, 'https://login.salesforce.com/'), undefined);
  });
});
