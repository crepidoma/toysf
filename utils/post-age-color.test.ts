import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { calculateDaysAgo, isHexColor, normalizePostAgeColorRules, resolvePostAgeColor } from './post-age-color.ts';

describe('isHexColor', () => {
  it('6 桁の HEX カラーだけを許可する', () => {
    assert.equal(isHexColor('#fff8db'), true);
    assert.equal(isHexColor('#ABCDEF'), true);
    assert.equal(isHexColor('#fff'), false);
    assert.equal(isHexColor('fff8db'), false);
    assert.equal(isHexColor('#12345g'), false);
  });
});

describe('normalizePostAgeColorRules と resolvePostAgeColor', () => {
  it('重複する daysAgo は先頭を残し、昇順・小文字カラーに正規化する', () => {
    const normalized = normalizePostAgeColorRules([
      { daysAgo: 2, color: '#E8F4FD' },
      { daysAgo: 0, color: '#FFF8DB' },
      { daysAgo: 2, color: '#000000' },
      { daysAgo: -1, color: '#ffffff' },
      { daysAgo: 1, color: 'invalid' },
    ]);
    assert.deepEqual(normalized, [
      { daysAgo: 0, color: '#fff8db' },
      { daysAgo: 2, color: '#e8f4fd' },
    ]);
    assert.equal(resolvePostAgeColor(0, normalized), '#fff8db');
    assert.equal(resolvePostAgeColor(2, normalized), '#e8f4fd');
    assert.equal(resolvePostAgeColor(1, normalized), undefined);
    assert.equal(resolvePostAgeColor(undefined, normalized), undefined);
  });
});

describe('calculateDaysAgo', () => {
  // ローカルタイムゾーンで 2026-12-07 19:00:00 を基準にする。
  const now = new Date(2026, 11, 7, 19, 0, 0);

  it('ISO タイムスタンプからローカル日付ベースで経過日数を計算する', () => {
    const todayMorning = new Date(2026, 11, 7, 0, 5, 0).toISOString();
    const yesterdayNight = new Date(2026, 11, 6, 23, 55, 0).toISOString();
    const threeDaysAgo = new Date(2026, 11, 4, 18, 0, 0).toISOString();
    const tomorrow = new Date(2026, 11, 8, 9, 0, 0).toISOString();

    assert.equal(calculateDaysAgo({ iso: todayMorning }, now), 0);
    assert.equal(calculateDaysAgo({ iso: yesterdayNight }, now), 1);
    assert.equal(calculateDaysAgo({ iso: threeDaysAgo }, now), 3);
    assert.equal(calculateDaysAgo({ iso: tomorrow }, now), undefined);
  });

  it('ISO タイムスタンプがあれば表示テキストより優先する', () => {
    const todayIso = new Date(2026, 11, 7, 10, 0, 0).toISOString();
    assert.equal(calculateDaysAgo({ iso: todayIso, text: '2026/12/01(10:00)' }, now), 0);
  });

  it('日本語の表示テキスト (絶対日付・編集表記・相対表記) を解釈する', () => {
    assert.equal(calculateDaysAgo({ text: '2026/12/07(08:00)' }, now), 0);
    assert.equal(calculateDaysAgo({ text: '2026/12/06(23:59)' }, now), 1);
    assert.equal(calculateDaysAgo({ text: '2026/12/04(20:01)' }, now), 3);
    assert.equal(calculateDaysAgo({ text: '2026/12/02(18:02) に編集されました' }, now), 5);
    assert.equal(calculateDaysAgo({ text: '2026年12月5日 12:00' }, now), 2);
    assert.equal(calculateDaysAgo({ text: 'たった今' }, now), 0);
    assert.equal(calculateDaysAgo({ text: '昨日 15:30' }, now), 1);
    assert.equal(calculateDaysAgo({ text: '2 時間前' }, now), 0);
    assert.equal(calculateDaysAgo({ text: '22 時間前' }, now), 1);
    assert.equal(calculateDaysAgo({ text: '3 日前' }, now), 3);
  });

  it('英語の表示テキストを解釈する', () => {
    assert.equal(calculateDaysAgo({ text: 'Just now' }, now), 0);
    assert.equal(calculateDaysAgo({ text: 'Today at 9:00 AM' }, now), 0);
    assert.equal(calculateDaysAgo({ text: 'Yesterday at 3:30 PM' }, now), 1);
    assert.equal(calculateDaysAgo({ text: 'December 4, 2026 at 7:24 PM' }, now), 3);
    assert.equal(calculateDaysAgo({ text: 'Dec 6, 2026, 11:00 PM' }, now), 1);
    assert.equal(calculateDaysAgo({ text: '4 December 2026' }, now), 3);
    assert.equal(calculateDaysAgo({ text: '12/4/2026, 7:24 PM' }, now), 3);
  });

  it('不正な日付や解釈できない文字列は undefined を返す', () => {
    assert.equal(calculateDaysAgo({ text: '2026/02/30(10:00)' }, now), undefined);
    assert.equal(calculateDaysAgo({ text: '不明なテキスト' }, now), undefined);
    assert.equal(calculateDaysAgo({}), undefined);
  });
});
