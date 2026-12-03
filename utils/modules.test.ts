import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ALL_MANAGED_SCRIPT_IDS, planRegisteredScripts } from './modules.ts';

describe('planRegisteredScripts', () => {
  it('両モジュールが有効なら、Chatter 表示改善は Lightning のみ、メンション置換は Lightning と My Domain に登録する', () => {
    const origins = [
      'https://example.lightning.force.com/*',
      'https://example--dev.sandbox.lightning.force.com/*',
      'https://example.my.salesforce.com/*',
    ];
    const planned = planRegisteredScripts({ chatterTweaks: true, chatterMentions: true }, origins);

    assert.deepEqual(
      planned.map((script) => script.id),
      [...ALL_MANAGED_SCRIPT_IDS],
    );
    const tweaks = planned.filter((script) => script.id !== 'chatter-mentions');
    for (const script of tweaks) {
      assert.deepEqual(script.matches, ['https://example.lightning.force.com/*', 'https://example--dev.sandbox.lightning.force.com/*']);
    }
    const mentions = planned.find((script) => script.id === 'chatter-mentions');
    assert.deepEqual(mentions?.matches, origins);
  });

  it('無効なモジュールのスクリプトは登録しない', () => {
    const origins = ['https://example.lightning.force.com/*'];
    assert.deepEqual(
      planRegisteredScripts({ chatterTweaks: false, chatterMentions: true }, origins).map((script) => script.id),
      ['chatter-mentions'],
    );
    assert.deepEqual(
      planRegisteredScripts({ chatterTweaks: true, chatterMentions: false }, origins).map((script) => script.id),
      ['chatter-tweaks', 'chatter-focus'],
    );
    assert.deepEqual(planRegisteredScripts({ chatterTweaks: false, chatterMentions: false }, origins), []);
  });

  it('許可済みの対象組織がなければ、モジュールが有効でもスクリプトを登録しない', () => {
    const planned = planRegisteredScripts({ chatterTweaks: true, chatterMentions: false }, ['https://example.my.salesforce.com/*']);
    assert.deepEqual(planned, []);
  });
});
