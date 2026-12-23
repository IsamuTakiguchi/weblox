import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FEATURED_GAMES } from '../data/featured';
import { characterLook } from '../engine/characters';
import { ENEMY_EMOJIS } from '../engine/level';
import { HEROES } from '../engine/themes';
import { HUNTER_EMOJI } from '../engine/tiles';
import { buildMonster } from './monster3d';

/** ゲームに出てくる てき・おに の絵文字ぜんぶ */
const MONSTERS = [...new Set([HUNTER_EMOJI, ...ENEMY_EMOJIS, ...FEATURED_GAMES.flatMap((g) => (g.enemyEmoji ? [g.enemyEmoji] : []))])];
/** もともと足のない生き物 */
const LEGLESS = ['🐍', '🦈'];
/** 飛んでいるので足は胴にぶらさがっている */
const FLYING = ['🦇', '🐝'];

describe('てき・おに の体つき', () => {
  it('えらべる てき と同梱ゲームの てき には、すべて専用の体がある', () => {
    for (const e of MONSTERS) expect(characterLook(e).kind, e).not.toBe('generic');
  });

  it('異体字セレクタの有無で体つきが変わらない', () => {
    expect(characterLook('\u{1f441}\ufe0f').kind).toBe('cyclops');
    expect(characterLook('\u{1f441}').kind).toBe('cyclops');
  });

  it('2D では、顔だけの絵文字に からだをつける', () => {
    for (const e of ['👹', '😈', '👮', '🐷', '🙂', '😀']) expect(characterLook(e).flat, e).toBe('face');
    // 全身の絵文字はそのまま
    for (const e of ['🦖', '🐧', '🐢']) expect(characterLook(e).flat, e).toBe('full');
    const full = HEROES.filter((h) => characterLook(h).flat === 'full');
    expect(full).toEqual(['🐧', '🦖']);
  });
});

describe('buildMonster', () => {
  it.each(MONSTERS)('%s は顔だけでなく、胴と足があり、床に立っている', (emoji) => {
    const rig = buildMonster(emoji);
    const names = rig.group.children.map((c) => c.name);
    if (!LEGLESS.includes(emoji) && !FLYING.includes(emoji)) {
      expect(names.filter((n) => n.startsWith('leg')).length).toBeGreaterThanOrEqual(2);
    }
    expect(names.some((n) => n === 'torso' || n.startsWith('seg'))).toBe(true);
    const box = new THREE.Box3().setFromObject(rig.group);
    // 足元が床の高さ（飛ぶもの・泳ぐものは少し浮く）
    if (!FLYING.includes(emoji) && emoji !== '🦈') expect(Math.abs(box.min.y)).toBeLessThan(0.08);
    else expect(box.min.y).toBeGreaterThan(0);
    // かべ（高さ 3）より低く、❗ を出す高さが頭のてっぺんに合っている
    expect(box.max.y).toBeLessThan(2.2);
    expect(Math.abs(rig.height - box.max.y)).toBeLessThan(0.15);
  });

  it('歩くと左右の足が逆向きに動き、止まると足がそろう', () => {
    const rig = buildMonster('👹');
    const leg = (n: string) => rig.group.children.find((c) => c.name === n)!.rotation.x;
    rig.pose({ walk: Math.PI / 2, moving: true, chasing: false, time: 0 });
    expect(leg('legL')).toBeLessThan(-0.3);
    expect(leg('legR')).toBeGreaterThan(0.3);
    rig.pose({ walk: Math.PI / 2, moving: false, chasing: false, time: 0 });
    expect(Math.abs(leg('legL'))).toBe(0);
    expect(Math.abs(leg('legR'))).toBe(0);
  });
});
