/**
 * キャラクターの「からだ」の定義。
 * ゲームデータでは主人公・てき・おに を絵文字 1 文字で持っているが、👹 や 🐱 は顔だけの絵文字なので、
 * 描くときに からだ・腕・足をつける。ここでは絵文字 → 体つき・色の対応だけを決める（描画は 2D / 3D それぞれ）。
 */

/** 3D モデルの体つき */
export type BodyKind =
  | 'oni'
  | 'devil'
  | 'police'
  | 'alien'
  | 'robot'
  | 'pig'
  | 'pumpkin'
  | 'eyes'
  | 'cyclops'
  | 'ghost'
  | 'invader'
  | 'wolf'
  | 'croc'
  | 'dino'
  | 'snake'
  | 'shark'
  | 'bat'
  | 'bee'
  /** 専用モデルなし：絵文字の顔をつけた人型 */
  | 'generic';

/** 2D で描くときの足し方。face: 顔だけなので からだ全部／legs: 足だけ／full: 全身の絵文字なのでそのまま */
export type FlatStyle = 'face' | 'legs' | 'full';

export interface CharacterLook {
  kind: BodyKind;
  flat: FlatStyle;
  /** 腕・手の色 */
  skin: string;
  /** 胴の色 */
  shirt: string;
  /** ズボンの色 */
  pants: string;
  /** くつ（はだしなら足）の色 */
  shoes: string;
  /** 2D：顔の後ろに頭をかく（👀 のように頭のない絵文字用） */
  head?: string;
}

const LOOKS: Record<string, CharacterLook> = {
  // てき・おに
  '👹': { kind: 'oni', flat: 'face', skin: '#e53935', shirt: '#e53935', pants: '#fbc02d', shoes: '#c62828' },
  '😈': { kind: 'devil', flat: 'face', skin: '#8e5cd9', shirt: '#4a2a86', pants: '#33205c', shoes: '#1d1233' },
  '👮': { kind: 'police', flat: 'face', skin: '#f2c08d', shirt: '#1e4fa3', pants: '#16305f', shoes: '#1b1b1b' },
  '👽': { kind: 'alien', flat: 'face', skin: '#8bc34a', shirt: '#9fb0b8', pants: '#7f929b', shoes: '#546e7a' },
  '🤖': { kind: 'robot', flat: 'face', skin: '#b0bec5', shirt: '#78909c', pants: '#607d8b', shoes: '#37474f' },
  '🐷': { kind: 'pig', flat: 'face', skin: '#f6a5b8', shirt: '#e53950', pants: '#e53950', shoes: '#8d4a57' },
  '🎃': { kind: 'pumpkin', flat: 'face', skin: '#f57c00', shirt: '#4a3b63', pants: '#2f2740', shoes: '#1c1726' },
  '👀': { kind: 'eyes', flat: 'face', skin: '#4b5872', shirt: '#4b5872', pants: '#3c475e', shoes: '#2a3346', head: '#4b5872' },
  '👁': { kind: 'cyclops', flat: 'face', skin: '#8e44ad', shirt: '#8e44ad', pants: '#6c3483', shoes: '#4a235a', head: '#8e44ad' },
  '👻': { kind: 'ghost', flat: 'legs', skin: '#ffffff', shirt: '#ffffff', pants: '#eceff1', shoes: '#cfd8dc' },
  '👾': { kind: 'invader', flat: 'full', skin: '#9b59d0', shirt: '#9b59d0', pants: '#7d3fb3', shoes: '#5e2d8a' },
  '🐺': { kind: 'wolf', flat: 'face', skin: '#78868f', shirt: '#78868f', pants: '#5f6c74', shoes: '#48535a' },
  '🐊': { kind: 'croc', flat: 'full', skin: '#4c9a3f', shirt: '#4c9a3f', pants: '#3f8234', shoes: '#33692a' },
  '🦖': { kind: 'dino', flat: 'full', skin: '#5fae3f', shirt: '#5fae3f', pants: '#4c9032', shoes: '#3b7327' },
  '🐍': { kind: 'snake', flat: 'full', skin: '#58a63c', shirt: '#58a63c', pants: '#58a63c', shoes: '#58a63c' },
  '🦈': { kind: 'shark', flat: 'full', skin: '#607d8b', shirt: '#607d8b', pants: '#607d8b', shoes: '#607d8b' },
  '🦇': { kind: 'bat', flat: 'full', skin: '#6d5a8c', shirt: '#6d5a8c', pants: '#6d5a8c', shoes: '#4a3b63' },
  '🐝': { kind: 'bee', flat: 'full', skin: '#fdd835', shirt: '#fdd835', pants: '#fdd835', shoes: '#212121' },
  // 主人公・アバターの顔
  '🐶': { kind: 'generic', flat: 'face', skin: '#d9a066', shirt: '#e53935', pants: '#5d4037', shoes: '#3e2723' },
  '🐰': { kind: 'generic', flat: 'face', skin: '#eceff1', shirt: '#ec407a', pants: '#7e57c2', shoes: '#4527a0' },
  '🐸': { kind: 'generic', flat: 'face', skin: '#7cb342', shirt: '#fb8c00', pants: '#33691e', shoes: '#1b3b0f' },
  '🦊': { kind: 'generic', flat: 'face', skin: '#f57c00', shirt: '#00897b', pants: '#4e342e', shoes: '#2b1b17' },
  '🐼': { kind: 'generic', flat: 'face', skin: '#263238', shirt: '#f5f5f5', pants: '#263238', shoes: '#111111' },
  '🦄': { kind: 'generic', flat: 'face', skin: '#f5f0ff', shirt: '#ba68c8', pants: '#64b5f6', shoes: '#ec407a' },
  '😺': { kind: 'generic', flat: 'face', skin: '#fbc02d', shirt: '#1e88e5', pants: '#f9a825', shoes: '#6d4c41' },
  '🐱': { kind: 'generic', flat: 'face', skin: '#fbc02d', shirt: '#1e88e5', pants: '#f9a825', shoes: '#6d4c41' },
};

/** 人の顔（🙂 😀 など）の標準の服 */
const PERSON: CharacterLook = { kind: 'generic', flat: 'face', skin: '#fbc93d', shirt: '#1e88e5', pants: '#2e7d32', shoes: '#222222' };

/** 顔だけの絵文字（スマイリー）か */
function isSmiley(cp: number): boolean {
  return (cp >= 0x1f600 && cp <= 0x1f64f) || (cp >= 0x1f910 && cp <= 0x1f92f) || (cp >= 0x1f970 && cp <= 0x1f97a);
}

/** 絵文字からキャラクターの体つきを決める */
export function characterLook(emoji: string): CharacterLook {
  // 異体字セレクタ（U+FE0F）の有無は区別しない（👁 と 👁️）
  const key = emoji.replace(/\ufe0f/g, '');
  const look = LOOKS[key];
  if (look) return look;
  // 知らない絵文字は、顔文字なら からだをつけ、それ以外（🐢 など）は全身とみなしてそのまま出す
  return isSmiley(key.codePointAt(0) ?? 0) ? PERSON : { ...PERSON, flat: 'full' };
}
