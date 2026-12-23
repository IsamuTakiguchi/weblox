/**
 * 3D モードの「おに」「てき」の立体モデル。
 * アバターと同じブロック調で、頭・胴・腕・足（動物はその体つき）を組み立てて歩かせる。
 *
 * 描画回数を増やさないよう、部位（頭・胴・右腕…）ごとに 1 つのメッシュへまとめ、
 * 色は頂点カラーで持つ。形は種類ごとに 1 回だけ作って使い回す。
 *
 * モデルの座標：単位はスタッド（アバターと同じ 0.32）、足元が y = 0、前が +z、x が + の側が右腕・右足。
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { characterLook, type BodyKind, type CharacterLook } from '../engine/characters';
import { faceTexture, STUD } from './avatar3d';

type Vec3 = readonly [number, number, number];

/** 動きのつけ方 */
type Motion = 'walk' | 'beast' | 'dino' | 'fly' | 'slither' | 'swim';

interface Part {
  name: string;
  /** 回転の支点 */
  pivot: THREE.Vector3;
  geometry: THREE.BufferGeometry;
}

interface Model {
  parts: Part[];
  motion: Motion;
  /** 頭のてっぺんの高さ（❗ を出す位置に使う） */
  height: number;
  /** 追いかけるときの腕：club = こん棒をふり上げる、grab = 両手を前に出す */
  chase: 'club' | 'grab' | 'run';
}

export interface MonsterState {
  /** 進んだ距離に合わせて増える歩行の位相 */
  walk: number;
  moving: boolean;
  chasing: boolean;
  /** 止まっていても進む時間（息づかい・はばたき用） */
  time: number;
}

export interface MonsterRig {
  group: THREE.Group;
  height: number;
  pose(s: MonsterState): void;
}

const BLACK = '#161616';
const WHITE = '#ffffff';

/** 部位ごとに図形をためて 1 つのジオメトリにまとめる */
class ModelBuilder {
  private parts: { name: string; pivot: Vec3; geos: THREE.BufferGeometry[] }[] = [];

  /** これ以降の図形を入れる部位を始める */
  part(name: string, pivot: Vec3): this {
    this.parts.push({ name, pivot, geos: [] });
    return this;
  }

  private add(geo: THREE.BufferGeometry, color: string, pos: Vec3, rot: Vec3 = [0, 0, 0], scale: Vec3 = [1, 1, 1]): this {
    geo.deleteAttribute('uv');
    const c = new THREE.Color(color);
    const n = geo.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
    this.parts[this.parts.length - 1].geos.push(geo);
    return this;
  }

  box(color: string, size: Vec3, pos: Vec3, rot?: Vec3): this {
    return this.add(new THREE.BoxGeometry(...size), color, pos, rot);
  }

  /** だ円の球 */
  ball(color: string, radius: Vec3, pos: Vec3, rot?: Vec3): this {
    return this.add(new THREE.SphereGeometry(1, 16, 12), color, pos, rot, radius);
  }

  cone(color: string, r: number, h: number, pos: Vec3, rot?: Vec3, sides = 10): this {
    return this.add(new THREE.ConeGeometry(r, h, sides), color, pos, rot);
  }

  tube(color: string, top: number, bottom: number, h: number, pos: Vec3, rot?: Vec3, sides = 12): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, sides), color, pos, rot);
  }

  /** 正面を向いた平たい三角（かぼちゃの目など） */
  triangle(color: string, r: number, pos: Vec3, flip = false): this {
    return this.add(new THREE.CylinderGeometry(r, r, 0.08, 3), color, pos, [Math.PI / 2, flip ? 0 : Math.PI, 0]);
  }

  build(motion: Motion, height: number, opts: { scale?: number; chase?: Model['chase'] } = {}): Model {
    const k = STUD * (opts.scale ?? 1);
    const parts = this.parts.map(({ name, pivot, geos }) => {
      const geometry = mergeGeometries(geos);
      for (const g of geos) g.dispose();
      geometry.translate(-pivot[0], -pivot[1], -pivot[2]);
      geometry.scale(k, k, k);
      return { name, pivot: new THREE.Vector3(...pivot).multiplyScalar(k), geometry };
    });
    return { parts, motion, height: height * k, chase: opts.chase ?? 'grab' };
  }
}

const SIDES = [
  ['L', -1],
  ['R', 1],
] as const;

/** 人型の足 2 本（くつ、または はだし＋つめ） */
function legs(m: ModelBuilder, look: CharacterLook, claws?: string): void {
  for (const [side, sx] of SIDES) {
    const x = sx * 0.5;
    m.part(`leg${side}`, [x, 2, 0]);
    m.box(look.pants, [0.94, 1.7, 0.94], [x, 1.15, 0]);
    m.box(look.shoes, [0.98, 0.4, 1.25], [x, 0.2, 0.14]);
    if (claws) for (const dx of [-0.3, 0, 0.3]) m.box(claws, [0.2, 0.18, 0.2], [x + dx, 0.1, 0.8]);
  }
}

/** 人型の腕 2 本（そで＋手、band を指定すると うでわ） */
function arms(m: ModelBuilder, sleeve: string, hand: string, width = 0.9, band?: string): void {
  for (const [side, sx] of SIDES) {
    const x = sx * (1.02 + width / 2);
    m.part(`arm${side}`, [x, 3.8, 0]);
    m.box(sleeve, [width, 1.3, width], [x, 3.35, 0]);
    m.box(hand, [width * 0.96, 0.75, width * 0.96], [x, 2.33, 0]);
    if (band) m.box(band, [width * 1.06, 0.2, width * 1.06], [x, 2.75, 0]);
  }
}

/** 白目＋黒目 */
function eyePair(m: ModelBuilder, y: number, z: number, gap = 0.3, size = 0.32, white = WHITE, pupil = BLACK): void {
  for (const [, sx] of SIDES) {
    m.box(white, [size, size, 0.06], [sx * gap, y, z]);
    m.box(pupil, [size * 0.45, size * 0.55, 0.06], [sx * gap * 0.9, y - size * 0.05, z + 0.03]);
  }
}

/** つり上がったまゆ */
function angryBrows(m: ModelBuilder, color: string, y: number, z: number, gap = 0.3, w = 0.46): void {
  for (const [, sx] of SIDES) m.box(color, [w, 0.13, 0.12], [sx * gap, y, z], [0, 0, sx * 0.38]);
}

/** 👹 赤おに：つの・もじゃもじゃの髪・きば・とらがらのパンツ・金棒 */
function oni(look: CharacterLook): Model {
  const m = new ModelBuilder();
  const horn = '#fff3c4';
  const hair = '#2b1a14';
  const stripe = '#2b1a14';
  const dark = '#b92522';
  // 足：とらがらのパンツのすそ＋赤い足
  for (const [side, sx] of SIDES) {
    const x = sx * 0.55;
    m.part(`leg${side}`, [x, 2, 0]);
    m.box(look.skin, [0.96, 1.5, 0.96], [x, 1.05, 0]);
    m.box(look.pants, [1.06, 0.62, 1.1], [x, 1.7, 0]);
    m.box(stripe, [0.16, 0.4, 1.14], [x + sx * 0.18, 1.62, 0], [0, 0, 0.25]);
    m.box(look.shoes, [1.04, 0.4, 1.35], [x, 0.2, 0.18]);
    for (const dx of [-0.32, 0, 0.32]) m.box(horn, [0.2, 0.2, 0.22], [x + dx, 0.12, 0.9]);
  }
  // 胴：たくましい胸とおなか、とらがらのこし
  m.part('torso', [0, 2, 0]);
  m.box(look.skin, [2.1, 1.7, 1.05], [0, 3.15, 0]);
  m.box(dark, [0.07, 0.62, 0.04], [0, 3.55, 0.54]);
  for (const [, sx] of SIDES) m.box(dark, [0.78, 0.08, 0.04], [sx * 0.48, 3.26, 0.54]);
  m.box(dark, [0.9, 0.06, 0.04], [0, 2.95, 0.54]);
  m.box(look.pants, [2.18, 0.62, 1.14], [0, 2.18, 0]);
  for (const x of [-0.75, -0.1, 0.6]) m.box(stripe, [0.16, 0.44, 1.18], [x, 2.2, 0], [0, 0, x > 0 ? 0.3 : -0.3]);
  // 腕（最後に作る右腕の部位に、つづけて金棒を持たせる）
  arms(m, look.skin, look.skin, 0.98, '#fbc02d');
  const cx = 1.51;
  m.tube('#5d4037', 0.14, 0.14, 1.0, [cx, 2.1, 0.5], [Math.PI / 2, 0, 0], 8);
  m.tube('#455a64', 0.4, 0.22, 2.0, [cx, 2.1, 1.95], [Math.PI / 2, 0, 0], 8);
  for (const z of [1.45, 1.95, 2.45]) {
    const r = 0.22 + ((z - 0.95) / 2) * 0.18;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + z;
      m.ball('#cfd8dc', [0.11, 0.11, 0.11], [cx + Math.cos(a) * r, 2.1 + Math.sin(a) * r, z]);
    }
  }
  // 頭
  m.part('head', [0, 4, 0]);
  m.box(look.skin, [1.5, 1.3, 1.25], [0, 4.65, 0]);
  for (const [, sx] of SIDES) m.box(look.skin, [0.2, 0.36, 0.3], [sx * 0.82, 4.65, 0]);
  // もじゃもじゃの髪
  m.box(hair, [1.6, 0.34, 1.34], [0, 5.36, -0.04]);
  m.box(hair, [1.6, 1.15, 0.36], [0, 4.85, -0.6]);
  for (const x of [-0.62, -0.22, 0.22, 0.62]) {
    m.ball(hair, [0.3, 0.26, 0.3], [x, 5.5, 0.32]);
    m.ball(hair, [0.3, 0.3, 0.3], [x, 5.52, -0.3]);
  }
  // 2 本のつの
  for (const [, sx] of SIDES) {
    m.cone(horn, 0.24, 0.9, [sx * 0.46, 5.95, 0.22], [0.1, 0, -sx * 0.25]);
    m.tube('#e0b45c', 0.25, 0.27, 0.16, [sx * 0.42, 5.6, 0.2], [0.1, 0, -sx * 0.25]);
  }
  // 顔
  eyePair(m, 4.82, 0.64, 0.34, 0.36, '#fff59d');
  angryBrows(m, hair, 5.08, 0.68, 0.36, 0.56);
  m.box(dark, [0.36, 0.26, 0.24], [0, 4.58, 0.68]);
  m.box('#5b0f0f', [0.92, 0.28, 0.06], [0, 4.24, 0.63]);
  m.box(WHITE, [0.7, 0.09, 0.08], [0, 4.34, 0.64]);
  for (const [, sx] of SIDES) m.cone(WHITE, 0.1, 0.36, [sx * 0.36, 4.3, 0.7], undefined, 6);
  return m.build('walk', 6.4, { scale: 0.96, chase: 'club' });
}

/** 😈 こあくま：小さなつの・はね・しっぽ */
function devil(look: CharacterLook): Model {
  const m = new ModelBuilder();
  const horn = '#ff5252';
  legs(m, look);
  m.part('torso', [0, 2, 0]);
  m.box(look.shirt, [2, 2, 1], [0, 3, 0]);
  m.triangle('#ff5252', 0.36, [0, 3.2, 0.52], true);
  // はね
  for (const [, sx] of SIDES) {
    m.box('#2a1650', [1.5, 0.9, 0.08], [sx * 1.15, 3.75, -0.7], [0, sx * 0.45, sx * 0.35]);
    m.box('#2a1650', [0.8, 0.7, 0.08], [sx * 0.95, 3.15, -0.68], [0, sx * 0.45, sx * 0.1]);
  }
  // しっぽ
  m.box('#8e5cd9', [0.16, 0.16, 1.3], [0, 2.2, -1.05], [0.5, 0, 0]);
  m.cone(horn, 0.26, 0.5, [0, 2.65, -1.75], [-0.9, 0, 0], 4);
  arms(m, look.shirt, look.skin);
  m.part('head', [0, 4, 0]);
  m.box(look.skin, [1.35, 1.15, 1.1], [0, 4.6, 0]);
  for (const [, sx] of SIDES) m.cone(horn, 0.2, 0.62, [sx * 0.45, 5.4, 0.1], [0, 0, -sx * 0.3]);
  eyePair(m, 4.75, 0.56, 0.3, 0.3, '#fff59d');
  angryBrows(m, '#2a1650', 4.98, 0.6);
  m.box('#2a1650', [0.8, 0.24, 0.05], [0, 4.3, 0.56]);
  for (const x of [-0.26, 0.26]) m.cone(WHITE, 0.08, 0.2, [x, 4.33, 0.6], [Math.PI, 0, 0], 5);
  return m.build('walk', 5.8);
}

/** 👮 おまわりさん */
function police(look: CharacterLook): Model {
  const m = new ModelBuilder();
  const gold = '#ffd54f';
  legs(m, look);
  m.part('torso', [0, 2, 0]);
  m.box(look.shirt, [2, 2, 1], [0, 3, 0]);
  m.box('#101010', [2.04, 0.28, 1.05], [0, 2.18, 0]);
  m.box(gold, [0.32, 0.24, 0.06], [0, 2.18, 0.54]);
  m.box('#0f2347', [0.26, 1.1, 0.05], [0, 3.35, 0.52]);
  m.box(gold, [0.34, 0.38, 0.06], [0.58, 3.45, 0.52]);
  for (const [, sx] of SIDES) m.box(gold, [0.4, 0.08, 0.7], [sx * 0.72, 4.02, 0]);
  arms(m, look.shirt, look.skin);
  m.part('head', [0, 4, 0]);
  m.box(look.skin, [1.2, 1.05, 1], [0, 4.52, 0]);
  m.box('#5d4037', [1.24, 0.5, 0.3], [0, 4.72, -0.4]);
  // ぼうし
  m.box(look.shirt, [1.36, 0.3, 1.2], [0, 5.12, 0]);
  m.box(look.shirt, [1.6, 0.26, 1.42], [0, 5.38, 0.04]);
  m.box('#101010', [1.2, 0.09, 0.5], [0, 5.0, 0.72], [0.2, 0, 0]);
  m.box(gold, [0.3, 0.32, 0.08], [0, 5.22, 0.62]);
  for (const [, sx] of SIDES) m.box(BLACK, [0.15, 0.24, 0.05], [sx * 0.26, 4.62, 0.51]);
  angryBrows(m, '#5d4037', 4.84, 0.52, 0.28, 0.34);
  m.box('#7a3b2e', [0.44, 0.08, 0.05], [0, 4.24, 0.51]);
  return m.build('walk', 5.6, { chase: 'run' });
}

/** 👽 うちゅうじん：大きな頭と黒い目 */
function alien(look: CharacterLook): Model {
  const m = new ModelBuilder();
  legs(m, look);
  m.part('torso', [0, 2, 0]);
  m.box(look.shirt, [1.7, 2, 0.9], [0, 3, 0]);
  m.ball('#40e0ff', [0.32, 0.32, 0.1], [0, 3.3, 0.44]);
  m.box(look.shoes, [1.74, 0.24, 0.94], [0, 2.2, 0]);
  arms(m, look.shirt, look.skin, 0.66);
  m.part('head', [0, 4, 0]);
  m.ball(look.skin, [1.12, 1.05, 0.95], [0, 5.05, 0]);
  m.ball(look.skin, [0.62, 0.6, 0.6], [0, 4.4, 0.12]);
  for (const [, sx] of SIDES) {
    m.ball(BLACK, [0.4, 0.26, 0.16], [sx * 0.45, 4.9, 0.78], [0, sx * 0.35, sx * 0.5]);
    m.ball(WHITE, [0.09, 0.09, 0.06], [sx * 0.42, 5.02, 0.93]);
    m.tube('#6a9c34', 0.05, 0.05, 0.7, [sx * 0.45, 6.2, 0], [0, 0, -sx * 0.3], 6);
    m.ball('#ffeb3b', [0.16, 0.16, 0.16], [sx * 0.56, 6.55, 0]);
  }
  m.box('#33691e', [0.42, 0.08, 0.06], [0, 4.28, 0.7]);
  return m.build('walk', 6.7, { scale: 0.92 });
}

/** 🤖 ロボット */
function robot(look: CharacterLook): Model {
  const m = new ModelBuilder();
  const glow = '#40e0ff';
  for (const [side, sx] of SIDES) {
    const x = sx * 0.52;
    m.part(`leg${side}`, [x, 2, 0]);
    m.box(look.pants, [0.6, 1.7, 0.6], [x, 1.15, 0]);
    m.box(look.skin, [0.8, 0.4, 0.8], [x, 1.1, 0]);
    m.box(look.shoes, [1, 0.45, 1.35], [x, 0.22, 0.12]);
  }
  m.part('torso', [0, 2, 0]);
  m.box(look.shirt, [2.05, 1.9, 1.15], [0, 3.05, 0]);
  m.box('#263238', [1.3, 0.85, 0.06], [0, 3.25, 0.58]);
  for (const [i, c] of ['#ff5252', '#ffd740', '#69f0ae'].entries()) m.box(c, [0.24, 0.24, 0.06], [-0.4 + i * 0.4, 3.42, 0.62]);
  m.box(glow, [1.0, 0.12, 0.06], [0, 3.05, 0.62]);
  for (const [side, sx] of SIDES) {
    const x = sx * 1.45;
    m.part(`arm${side}`, [x, 3.8, 0]);
    m.ball(look.shoes, [0.46, 0.46, 0.46], [x, 3.7, 0]);
    m.box(look.skin, [0.56, 1.3, 0.56], [x, 3.05, 0]);
    m.box(look.shoes, [0.72, 0.4, 0.72], [x, 2.3, 0]);
    for (const dx of [-0.22, 0.22]) m.box(look.shoes, [0.18, 0.4, 0.3], [x + dx, 1.95, 0]);
  }
  m.part('head', [0, 4.1, 0]);
  m.tube(look.shoes, 0.35, 0.35, 0.3, [0, 4.1, 0]);
  m.box(look.skin, [1.6, 1.15, 1.2], [0, 4.8, 0]);
  m.box('#263238', [1.3, 0.46, 0.06], [0, 4.92, 0.6]);
  for (const [, sx] of SIDES) {
    m.box('#ff5252', [0.32, 0.24, 0.06], [sx * 0.34, 4.92, 0.64]);
    m.box(look.shoes, [0.2, 0.5, 0.5], [sx * 0.88, 4.8, 0]);
  }
  for (let i = 0; i < 5; i++) m.box('#263238', [0.14, 0.2, 0.06], [-0.4 + i * 0.2, 4.44, 0.6]);
  m.tube('#90a4ae', 0.05, 0.05, 0.6, [0, 5.65, 0], undefined, 6);
  m.ball('#ff5252', [0.17, 0.17, 0.17], [0, 6, 0]);
  return m.build('walk', 6.2, { scale: 0.96 });
}

/** 🐷 ブタさん：つりズボンをはいて立っている */
function pig(look: CharacterLook): Model {
  const m = new ModelBuilder();
  const snout = '#ee7f98';
  legs(m, look);
  m.part('torso', [0, 2, 0]);
  m.box(look.skin, [2.05, 2, 1.1], [0, 3, 0]);
  m.box(look.shirt, [2.1, 1.0, 1.16], [0, 2.5, 0]);
  m.box(look.shirt, [1.2, 0.7, 0.08], [0, 3.3, 0.56]);
  for (const [, sx] of SIDES) {
    m.box(look.shirt, [0.26, 1.1, 1.18], [sx * 0.62, 3.5, 0]);
    m.ball('#ffd54f', [0.12, 0.12, 0.08], [sx * 0.5, 3.45, 0.62]);
  }
  // くるんとしたしっぽ
  m.box(snout, [0.16, 0.16, 0.4], [0, 2.5, -0.75], [0.6, 0, 0]);
  m.box(snout, [0.16, 0.36, 0.16], [0.08, 2.72, -0.92], [0, 0, 0.6]);
  arms(m, look.skin, look.skin);
  m.part('head', [0, 4, 0]);
  m.box(look.skin, [1.5, 1.25, 1.2], [0, 4.62, 0]);
  m.box(snout, [0.72, 0.46, 0.3], [0, 4.44, 0.72]);
  for (const [, sx] of SIDES) {
    m.box('#a8485f', [0.13, 0.2, 0.05], [sx * 0.17, 4.44, 0.88]);
    m.box(look.skin, [0.46, 0.5, 0.16], [sx * 0.55, 5.36, 0.15], [0.25, 0, -sx * 0.35]);
    m.box(snout, [0.26, 0.3, 0.06], [sx * 0.55, 5.34, 0.25], [0.25, 0, -sx * 0.35]);
  }
  eyePair(m, 4.88, 0.61, 0.42, 0.26);
  angryBrows(m, '#a8485f', 5.1, 0.63, 0.42, 0.38);
  return m.build('walk', 5.6);
}

/** 🎃 かぼちゃ男 */
function pumpkin(look: CharacterLook): Model {
  const m = new ModelBuilder();
  const glow = '#ffeb3b';
  legs(m, look);
  m.part('torso', [0, 2, 0]);
  m.box(look.shirt, [2, 2, 1], [0, 3, 0]);
  m.box('#f57c00', [0.4, 1.9, 0.05], [0, 3, 0.52]);
  for (const y of [2.5, 3.0, 3.5]) m.box(BLACK, [0.14, 0.14, 0.05], [0, y, 0.55]);
  m.box('#7cb342', [1.5, 0.3, 1.12], [0, 3.95, 0]);
  arms(m, look.shirt, '#f5f5f5');
  m.part('head', [0, 4, 0]);
  m.ball(look.skin, [0.95, 0.82, 0.85], [0, 4.82, 0]);
  for (const [, sx] of SIDES) {
    m.ball('#ef6c00', [0.55, 0.8, 0.8], [sx * 0.55, 4.82, 0]);
    m.triangle(glow, 0.24, [sx * 0.36, 5.0, 0.8]);
  }
  m.triangle(glow, 0.12, [0, 4.76, 0.84]);
  m.box(glow, [0.86, 0.2, 0.1], [0, 4.48, 0.76]);
  for (const x of [-0.24, 0.24]) m.box(look.skin, [0.14, 0.13, 0.12], [x, 4.54, 0.77]);
  m.box(look.skin, [0.14, 0.13, 0.12], [0, 4.42, 0.77]);
  m.tube('#558b2f', 0.1, 0.17, 0.5, [0.04, 5.78, 0], [0, 0, -0.2], 7);
  return m.build('walk', 6);
}

/** 👀 大きな目の かげぼうし */
function eyes(look: CharacterLook): Model {
  const m = new ModelBuilder();
  legs(m, look);
  m.part('torso', [0, 2, 0]);
  m.box(look.shirt, [1.9, 2, 0.95], [0, 3, 0]);
  arms(m, look.skin, look.skin);
  m.part('head', [0, 4, 0]);
  m.box(look.skin, [1.7, 1.4, 1.2], [0, 4.7, 0]);
  for (const [, sx] of SIDES) {
    m.ball(WHITE, [0.4, 0.56, 0.24], [sx * 0.42, 4.85, 0.58]);
    m.ball(BLACK, [0.19, 0.27, 0.12], [sx * 0.34, 4.8, 0.76]);
  }
  m.box('#1c2333', [0.6, 0.1, 0.05], [0, 4.2, 0.61]);
  return m.build('walk', 5.5);
}

/** 👁️ ひとつ目モンスター */
function cyclops(look: CharacterLook): Model {
  const m = new ModelBuilder();
  legs(m, look, '#f3e5f5');
  m.part('torso', [0, 2, 0]);
  m.box(look.shirt, [2.1, 2, 1.1], [0, 3, 0]);
  m.ball('#d2b4de', [0.7, 0.75, 0.12], [0, 2.9, 0.53]);
  arms(m, look.skin, look.skin);
  m.part('head', [0, 4, 0]);
  m.box(look.skin, [1.7, 1.45, 1.25], [0, 4.72, 0]);
  m.ball(WHITE, [0.62, 0.55, 0.3], [0, 4.9, 0.58]);
  m.ball('#26a69a', [0.3, 0.3, 0.14], [0, 4.88, 0.8]);
  m.ball(BLACK, [0.15, 0.17, 0.08], [0, 4.88, 0.91]);
  m.box(look.pants, [1.3, 0.2, 0.3], [0, 5.42, 0.62], [0.15, 0, 0]);
  m.box('#4a235a', [0.9, 0.2, 0.05], [0, 4.2, 0.64]);
  for (const x of [-0.26, 0.26]) m.cone(WHITE, 0.09, 0.22, [x, 4.24, 0.68], undefined, 5);
  for (const [, sx] of SIDES) m.cone('#f3e5f5', 0.18, 0.5, [sx * 0.6, 5.65, 0], [0, 0, -sx * 0.4]);
  return m.build('walk', 5.9);
}

/** 👻 おばけ：白い布の下から足が出ている */
function ghost(look: CharacterLook): Model {
  const m = new ModelBuilder();
  for (const [side, sx] of SIDES) {
    const x = sx * 0.45;
    m.part(`leg${side}`, [x, 1.3, 0]);
    m.box(look.pants, [0.55, 1.1, 0.55], [x, 0.75, 0]);
    m.box(look.shoes, [0.7, 0.32, 0.95], [x, 0.16, 0.14]);
  }
  m.part('torso', [0, 1, 0]);
  m.ball(look.skin, [1.14, 1.15, 1.14], [0, 3.5, 0]);
  m.tube(look.skin, 1.13, 1.3, 2.3, [0, 2.4, 0], undefined, 16);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    m.ball(look.skin, [0.42, 0.34, 0.42], [Math.cos(a) * 1.0, 1.25, Math.sin(a) * 1.0]);
  }
  for (const [, sx] of SIDES) {
    m.ball(BLACK, [0.2, 0.3, 0.1], [sx * 0.4, 3.6, 1.05], [0, sx * 0.35, 0]);
    m.ball('#f8bbd0', [0.2, 0.12, 0.08], [sx * 0.7, 3.2, 0.9], [0, sx * 0.65, 0]);
  }
  m.ball('#4a1c2a', [0.24, 0.3, 0.1], [0, 2.95, 1.12]);
  for (const [side, sx] of SIDES) {
    m.part(`arm${side}`, [sx * 1.1, 3, 0]);
    m.ball(look.skin, [0.38, 0.75, 0.38], [sx * 1.28, 2.55, 0], [0, 0, sx * 0.3]);
  }
  return m.build('walk', 4.7, { scale: 1.05 });
}

/** 👾 インベーダー：4 本足のブロックモンスター */
function invader(look: CharacterLook): Model {
  const m = new ModelBuilder();
  for (const [side, sx] of SIDES) {
    for (const [end, z] of [
      ['F', 0.4],
      ['B', -0.4],
    ] as const) {
      const x = sx * 0.75;
      m.part(`leg${end}${side}`, [x, 1.1, z]);
      m.box(look.pants, [0.5, 1.1, 0.5], [x, 0.65, z]);
      m.box(look.shoes, [0.64, 0.3, 0.74], [x, 0.15, z + 0.08]);
    }
  }
  m.part('torso', [0, 1, 0]);
  m.box(look.skin, [2.6, 1.5, 1.4], [0, 1.95, 0]);
  m.box(look.skin, [1.8, 0.5, 1.2], [0, 2.9, 0]);
  for (const [, sx] of SIDES) {
    m.box(look.skin, [0.28, 0.6, 0.28], [sx * 0.7, 3.35, 0]);
    m.box(look.skin, [0.28, 0.28, 0.28], [sx * 0.95, 3.72, 0]);
    m.box(WHITE, [0.56, 0.6, 0.08], [sx * 0.55, 2.3, 0.71]);
    m.box(BLACK, [0.26, 0.34, 0.08], [sx * 0.48, 2.24, 0.75]);
  }
  angryBrows(m, look.shoes, 2.7, 0.75, 0.55, 0.7);
  m.box('#2e1247', [1.4, 0.34, 0.06], [0, 1.58, 0.71]);
  for (const x of [-0.45, -0.15, 0.15, 0.45]) m.box(WHITE, [0.17, 0.16, 0.08], [x, 1.67, 0.72]);
  for (const [side, sx] of SIDES) {
    m.part(`arm${side}`, [sx * 1.4, 2.2, 0]);
    m.box(look.pants, [0.45, 1.0, 0.5], [sx * 1.55, 1.85, 0]);
    m.box(look.shoes, [0.5, 0.35, 0.55], [sx * 1.55, 1.25, 0]);
  }
  return m.build('beast', 3.9, { scale: 0.95 });
}

/** 🐺 オオカミ */
function wolf(look: CharacterLook): Model {
  const m = new ModelBuilder();
  const light = '#cfd8dc';
  for (const [side, sx] of SIDES) {
    for (const [end, z] of [
      ['F', 1.0],
      ['B', -1.15],
    ] as const) {
      const x = sx * 0.45;
      m.part(`leg${end}${side}`, [x, 1.7, z]);
      m.box(look.pants, [0.46, 1.6, 0.54], [x, 0.95, z]);
      m.box(look.shoes, [0.52, 0.28, 0.74], [x, 0.14, z + 0.1]);
    }
  }
  m.part('torso', [0, 1.7, 0]);
  m.box(look.skin, [1.3, 1.15, 2.9], [0, 2.1, -0.05]);
  m.box(light, [1.1, 0.3, 2.3], [0, 1.52, -0.05]);
  m.box(look.pants, [1.44, 1.3, 1.1], [0, 2.25, 0.85]);
  m.part('tail', [0, 2.4, -1.4]);
  m.box(look.skin, [0.4, 0.4, 1.3], [0, 2.2, -2.0], [-0.35, 0, 0]);
  m.box(light, [0.34, 0.34, 0.4], [0, 1.95, -2.7], [-0.35, 0, 0]);
  m.part('head', [0, 2.7, 1.3]);
  m.box(look.pants, [0.8, 0.9, 0.7], [0, 2.75, 1.35], [0.4, 0, 0]);
  m.box(look.skin, [1.2, 1.05, 1.0], [0, 3.25, 1.75]);
  m.box(light, [0.6, 0.42, 0.85], [0, 2.98, 2.55]);
  m.box(BLACK, [0.3, 0.2, 0.14], [0, 3.16, 2.98]);
  m.box('#5b0f0f', [0.56, 0.12, 0.7], [0, 2.72, 2.52]);
  for (const [, sx] of SIDES) {
    m.cone(look.skin, 0.28, 0.62, [sx * 0.4, 4.02, 1.6], undefined, 4);
    m.box('#ffeb3b', [0.26, 0.2, 0.06], [sx * 0.34, 3.42, 2.26]);
    m.box(BLACK, [0.1, 0.18, 0.06], [sx * 0.3, 3.42, 2.29]);
    m.cone(WHITE, 0.07, 0.22, [sx * 0.2, 2.72, 2.85], [Math.PI, 0, 0], 5);
  }
  angryBrows(m, look.shoes, 3.6, 2.28, 0.34, 0.4);
  return m.build('beast', 4.3, { scale: 0.9 });
}

/** 🐊 ワニ */
function croc(look: CharacterLook): Model {
  const m = new ModelBuilder();
  const belly = '#c5d99a';
  for (const [side, sx] of SIDES) {
    for (const [end, z] of [
      ['F', 0.75],
      ['B', -0.95],
    ] as const) {
      const x = sx * 0.95;
      m.part(`leg${end}${side}`, [x, 0.9, z]);
      m.box(look.pants, [0.5, 0.85, 0.55], [x, 0.55, z]);
      m.box(look.shoes, [0.62, 0.24, 0.8], [x, 0.12, z + 0.12]);
    }
  }
  m.part('torso', [0, 0.9, 0]);
  m.box(look.skin, [1.6, 0.85, 2.6], [0, 1.1, -0.1]);
  m.box(belly, [1.4, 0.2, 2.5], [0, 0.66, -0.1]);
  for (const z of [-1.1, -0.6, -0.1, 0.4, 0.9]) for (const [, sx] of SIDES) m.cone(look.shoes, 0.17, 0.3, [sx * 0.36, 1.65, z], undefined, 4);
  m.part('tail', [0, 1.1, -1.4]);
  m.box(look.skin, [1.1, 0.65, 0.9], [0, 1.0, -1.8]);
  m.box(look.skin, [0.7, 0.45, 0.9], [0, 0.88, -2.6]);
  m.box(look.pants, [0.36, 0.3, 0.8], [0, 0.78, -3.35]);
  for (const z of [-1.8, -2.5, -3.2]) m.cone(look.shoes, 0.16, 0.3, [0, 1.45 - (-1.8 - z) * 0.28, z], undefined, 4);
  m.part('head', [0, 1.2, 1.2]);
  m.box(look.skin, [1.35, 0.75, 0.9], [0, 1.35, 1.55]);
  m.box(look.skin, [0.95, 0.35, 1.5], [0, 1.42, 2.6]);
  m.box(look.pants, [0.4, 0.14, 0.3], [0, 1.64, 3.15]);
  m.box('#7b1f1f', [0.8, 0.12, 1.4], [0, 1.2, 2.55]);
  for (const z of [2.1, 2.5, 2.9, 3.25]) for (const [, sx] of SIDES) m.cone(WHITE, 0.08, 0.2, [sx * 0.42, 1.2, z], [Math.PI, 0, 0], 5);
  for (const [, sx] of SIDES) {
    m.ball(look.skin, [0.28, 0.28, 0.28], [sx * 0.42, 1.8, 1.6]);
    m.ball('#ffeb3b', [0.2, 0.2, 0.14], [sx * 0.42, 1.86, 1.78]);
    m.box(BLACK, [0.07, 0.24, 0.06], [sx * 0.42, 1.86, 1.92]);
  }
  m.part('jaw', [0, 1.0, 1.7]);
  m.box(belly, [0.9, 0.22, 1.6], [0, 0.95, 2.45]);
  return m.build('beast', 2.2, { scale: 0.92 });
}

/** 🦖 きょうりゅう（ティラノサウルス） */
function dino(look: CharacterLook): Model {
  const m = new ModelBuilder();
  const belly = '#dcedc1';
  const claw = '#fff8e1';
  for (const [side, sx] of SIDES) {
    const x = sx * 0.62;
    m.part(`leg${side}`, [x, 2.1, -0.2]);
    m.box(look.pants, [0.75, 1.3, 1.1], [x, 1.75, -0.15]);
    m.box(look.pants, [0.5, 1.0, 0.5], [x, 0.75, -0.3]);
    m.box(look.shoes, [0.75, 0.34, 1.15], [x, 0.17, 0.05]);
    for (const dx of [-0.24, 0, 0.24]) m.box(claw, [0.15, 0.15, 0.2], [x + dx, 0.09, 0.68]);
  }
  m.part('torso', [0, 2.2, 0]);
  m.box(look.skin, [1.4, 1.5, 2.0], [0, 2.8, 0], [-0.35, 0, 0]);
  m.box(belly, [1.0, 1.3, 0.3], [0, 2.65, 0.92], [-0.35, 0, 0]);
  for (const [y, z] of [
    [3.85, -0.05],
    [3.55, -0.65],
    [3.15, -1.2],
  ])
    m.cone('#ef6c00', 0.2, 0.44, [0, y, z], [-0.5, 0, 0], 4);
  m.part('tail', [0, 2.5, -0.9]);
  m.box(look.skin, [1.0, 0.95, 1.1], [0, 2.45, -1.35], [-0.15, 0, 0]);
  m.box(look.skin, [0.66, 0.6, 1.0], [0, 2.3, -2.2], [-0.1, 0, 0]);
  m.box(look.pants, [0.36, 0.34, 0.9], [0, 2.22, -3.0]);
  for (const [side, sx] of SIDES) {
    m.part(`arm${side}`, [sx * 0.75, 3.0, 0.85]);
    m.box(look.pants, [0.26, 0.28, 0.75], [sx * 0.8, 2.9, 1.15], [0.35, 0, 0]);
    m.box(claw, [0.22, 0.14, 0.16], [sx * 0.8, 2.74, 1.55]);
  }
  m.part('head', [0, 3.6, 0.7]);
  m.box(look.skin, [0.95, 1.1, 0.9], [0, 3.85, 0.75], [0.35, 0, 0]);
  m.box(look.skin, [1.35, 1.05, 1.15], [0, 4.6, 1.15]);
  m.box(look.skin, [1.15, 0.62, 1.1], [0, 4.6, 2.1]);
  for (const [, sx] of SIDES) {
    m.box(BLACK, [0.1, 0.1, 0.05], [sx * 0.25, 4.78, 2.66]);
    m.box('#fff59d', [0.08, 0.34, 0.36], [sx * 0.68, 4.82, 1.3]);
    m.box(BLACK, [0.1, 0.26, 0.14], [sx * 0.69, 4.8, 1.38]);
    m.box(look.pants, [0.3, 0.14, 0.7], [sx * 0.55, 5.12, 1.35], [0.2, 0, 0]);
    for (const z of [1.75, 2.05, 2.35, 2.6]) m.cone(WHITE, 0.08, 0.24, [sx * 0.5, 4.2, z], [Math.PI, 0, 0], 5);
  }
  m.part('jaw', [0, 4.2, 1.1]);
  m.box('#8e2b2b', [0.95, 0.08, 1.35], [0, 4.12, 1.85]);
  m.box(look.pants, [1.05, 0.26, 1.45], [0, 3.98, 1.85]);
  return m.build('dino', 5.3, { scale: 0.92 });
}

const SNAKE_SEGMENTS = 9;

/** 🐍 ヘビ：足はないので、体をくねらせて進む */
function snake(look: CharacterLook): Model {
  const m = new ModelBuilder();
  const mark = '#fdd835';
  m.part('head', [0, 0.6, 1.3]);
  m.ball(look.skin, [0.36, 0.9, 0.36], [0, 1.1, 1.35], [0.2, 0, 0]);
  m.ball(mark, [0.22, 0.7, 0.1], [0, 1.1, 1.66], [0.2, 0, 0]);
  m.ball(look.skin, [0.58, 0.42, 0.72], [0, 2.0, 1.7]);
  for (const [, sx] of SIDES) {
    m.ball('#ffeb3b', [0.16, 0.18, 0.14], [sx * 0.32, 2.2, 2.08]);
    m.box(BLACK, [0.06, 0.2, 0.06], [sx * 0.32, 2.2, 2.22]);
    m.box('#ff5252', [0.05, 0.05, 0.4], [sx * 0.08, 1.92, 2.75], [0, sx * 0.4, 0]);
  }
  m.box('#ff5252', [0.08, 0.05, 0.4], [0, 1.92, 2.45]);
  for (let i = 0; i < SNAKE_SEGMENTS; i++) {
    const r = 0.46 - Math.max(0, i - 3) * 0.055;
    const z = 1.05 - i * 0.52;
    m.part(`seg${i}`, [0, r, z]);
    m.ball(look.skin, [r, r, 0.42], [0, r, z]);
    m.ball(mark, [r * 0.55, r * 0.3, 0.2], [0, r * 1.82, z]);
  }
  return m.build('slither', 2.5);
}

/** 🦈 サメ：足はないので、ひれで泳ぐように進む */
function shark(look: CharacterLook): Model {
  const m = new ModelBuilder();
  const belly = '#eceff1';
  const y = 1.7;
  m.part('torso', [0, y, 0]);
  m.ball(look.skin, [0.95, 0.9, 2.1], [0, y, 0.2]);
  m.ball(belly, [0.82, 0.7, 1.85], [0, y - 0.28, 0.28]);
  m.cone(look.skin, 0.62, 1.3, [0, y + 1.1, -0.1], [-0.45, 0, 0], 4);
  for (const [, sx] of SIDES) {
    m.box(look.skin, [1.2, 0.12, 0.6], [sx * 1.15, y - 0.45, 0.35], [0, sx * 0.55, -sx * 0.4]);
    m.ball(WHITE, [0.14, 0.19, 0.19], [sx * 0.7, y + 0.22, 1.3]);
    m.ball(BLACK, [0.08, 0.12, 0.12], [sx * 0.78, y + 0.22, 1.36]);
    for (const i of [0, 1, 2]) m.box('#37474f', [0.04, 0.4, 0.06], [sx * 0.93, y, 0.5 - i * 0.2]);
  }
  m.box('#7b1f1f', [0.9, 0.26, 0.3], [0, y - 0.42, 1.78], [0.35, 0, 0]);
  for (const x of [-0.32, -0.11, 0.11, 0.32]) m.cone(WHITE, 0.1, 0.22, [x, y - 0.32, 1.95], [Math.PI, 0, 0], 4);
  m.part('tail', [0, y, -1.6]);
  m.ball(look.skin, [0.42, 0.42, 0.9], [0, y, -1.9]);
  m.box(look.skin, [0.12, 1.3, 0.5], [0, y + 0.55, -2.75], [-0.6, 0, 0]);
  m.box(look.skin, [0.12, 0.9, 0.42], [0, y - 0.4, -2.65], [0.6, 0, 0]);
  return m.build('swim', 3.4, { scale: 0.92 });
}

/** 🦇 コウモリ：小さな足をぶらさげて飛ぶ */
function bat(look: CharacterLook): Model {
  const m = new ModelBuilder();
  const y = 2.6;
  const wing = '#463763';
  m.part('torso', [0, y, 0]);
  m.ball(look.skin, [0.7, 0.8, 0.62], [0, y, 0]);
  m.ball('#a594c4', [0.42, 0.5, 0.14], [0, y - 0.1, 0.54]);
  for (const [, sx] of SIDES) {
    m.box(look.shoes, [0.16, 0.55, 0.16], [sx * 0.28, y - 0.95, 0]);
    m.box(look.shoes, [0.3, 0.14, 0.4], [sx * 0.28, y - 1.22, 0.1]);
  }
  m.ball(look.skin, [0.62, 0.56, 0.56], [0, y + 1.0, 0.12]);
  for (const [, sx] of SIDES) {
    m.cone(look.skin, 0.26, 0.7, [sx * 0.36, y + 1.7, 0.05], [0, 0, -sx * 0.2], 4);
    m.ball('#ffeb3b', [0.15, 0.17, 0.08], [sx * 0.24, y + 1.08, 0.62]);
    m.ball(BLACK, [0.07, 0.09, 0.05], [sx * 0.22, y + 1.08, 0.69]);
    m.cone(WHITE, 0.06, 0.2, [sx * 0.12, y + 0.7, 0.62], [Math.PI, 0, 0], 5);
  }
  for (const [side, sx] of SIDES) {
    m.part(`wing${side}`, [sx * 0.6, y + 0.3, -0.05]);
    m.box(wing, [1.1, 1.1, 0.08], [sx * 1.15, y + 0.2, -0.05]);
    m.box(wing, [0.9, 0.75, 0.08], [sx * 2.1, y + 0.38, -0.05]);
    m.box(look.skin, [2.0, 0.14, 0.16], [sx * 1.55, y + 0.78, -0.05]);
    for (const x of [0.8, 1.35, 2.2]) m.cone(wing, 0.24, 0.42, [sx * x, y - (x > 2 ? 0.1 : 0.5), -0.05], [Math.PI, 0, 0], 4);
  }
  return m.build('fly', 4.7);
}

/** 🐝 ハチ：6 本の足をぶらさげて飛ぶ */
function bee(look: CharacterLook): Model {
  const m = new ModelBuilder();
  const y = 2.4;
  m.part('torso', [0, y, 0]);
  m.ball(look.skin, [0.78, 0.74, 1.05], [0, y, -0.45]);
  for (const [z, r] of [
    [-0.05, 0.74],
    [-0.6, 0.78],
    [-1.1, 0.62],
  ])
    m.tube(BLACK, r, r, 0.24, [0, y, z], [Math.PI / 2, 0, 0], 16);
  m.cone(BLACK, 0.14, 0.5, [0, y, -1.7], [-Math.PI / 2, 0, 0], 6);
  m.ball(look.skin, [0.62, 0.6, 0.55], [0, y + 0.12, 0.85]);
  for (const [, sx] of SIDES) {
    m.ball(BLACK, [0.19, 0.26, 0.12], [sx * 0.28, y + 0.2, 1.3]);
    m.ball(WHITE, [0.06, 0.08, 0.04], [sx * 0.25, y + 0.3, 1.41]);
    m.tube(BLACK, 0.04, 0.04, 0.6, [sx * 0.22, y + 0.9, 1.0], [0.4, 0, -sx * 0.3], 5);
    m.ball(BLACK, [0.1, 0.1, 0.1], [sx * 0.31, y + 1.18, 1.12]);
    for (const z of [0.35, -0.1, -0.55]) {
      m.box(BLACK, [0.1, 0.5, 0.1], [sx * 0.48, y - 0.85, z], [0, 0, sx * 0.3]);
      m.box(BLACK, [0.1, 0.1, 0.24], [sx * 0.55, y - 1.08, z + 0.07]);
    }
  }
  angryBrows(m, BLACK, y + 0.52, 1.28, 0.28, 0.34);
  for (const [side, sx] of SIDES) {
    m.part(`wing${side}`, [sx * 0.3, y + 0.6, -0.1]);
    m.ball('#e1f5fe', [0.95, 0.06, 0.5], [sx * 1.15, y + 0.72, -0.1], [0, sx * 0.25, sx * 0.2]);
    m.ball('#b3e5fc', [0.65, 0.05, 0.36], [sx * 0.95, y + 0.66, -0.7], [0, -sx * 0.3, sx * 0.15]);
  }
  return m.build('fly', 3.8, { scale: 0.95 });
}

/** 専用モデルのない絵文字：人型のからだに絵文字の顔（顔の板は buildMonster で貼る） */
function generic(look: CharacterLook): Model {
  const m = new ModelBuilder();
  legs(m, look);
  m.part('torso', [0, 2, 0]);
  m.box(look.shirt, [2, 2, 1], [0, 3, 0]);
  arms(m, look.shirt, look.skin);
  m.part('head', [0, 4, 0]);
  m.box(look.skin, [1.5, 1.4, 1.2], [0, 4.7, 0]);
  return m.build('walk', 5.4);
}

const BUILDERS: Record<BodyKind, (look: CharacterLook) => Model> = {
  oni,
  devil,
  police,
  alien,
  robot,
  pig,
  pumpkin,
  eyes,
  cyclops,
  ghost,
  invader,
  wolf,
  croc,
  dino,
  snake,
  shark,
  bat,
  bee,
  generic,
};

const modelCache = new Map<BodyKind, Model>();

function modelOf(look: CharacterLook): Model {
  // generic は絵文字ごとに色がちがうので使い回さない
  const cached = look.kind === 'generic' ? undefined : modelCache.get(look.kind);
  if (cached) return cached;
  const model = BUILDERS[look.kind](look);
  if (look.kind !== 'generic') modelCache.set(look.kind, model);
  return model;
}

/** 絵文字に対応する 3D モデルを作る */
export function buildMonster(emoji: string): MonsterRig {
  const look = characterLook(emoji);
  const model = modelOf(look);
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const parts = new Map<string, THREE.Mesh>();
  for (const p of model.parts) {
    const mesh = new THREE.Mesh(p.geometry, mat);
    mesh.name = p.name;
    mesh.position.copy(p.pivot);
    mesh.castShadow = true;
    group.add(mesh);
    parts.set(p.name, mesh);
  }
  if (look.kind === 'generic') {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(STUD * 1.4, STUD * 1.3), new THREE.MeshBasicMaterial({ map: faceTexture(emoji, look.skin) }));
    face.position.set(0, STUD * 0.7, STUD * 0.61);
    parts.get('head')!.add(face);
  }

  const rest = new Map(model.parts.map((p) => [p.name, p.pivot]));
  const turn = (name: string, x: number, y = 0, z = 0) => parts.get(name)?.rotation.set(x, y, z);
  /** 支点を上下・左右にずらす */
  const shift = (name: string, dx: number, dy: number) => {
    const mesh = parts.get(name);
    const p = rest.get(name);
    if (mesh && p) mesh.position.set(p.x + dx, p.y + dy, p.z);
  };

  const pose = ({ walk, moving, chasing, time }: MonsterState): void => {
    const swing = moving ? Math.sin(walk) : 0;
    const breath = Math.sin(time * 2.5);
    switch (model.motion) {
      case 'walk': {
        turn('legL', -swing * 0.75);
        turn('legR', swing * 0.75);
        const bob = moving ? Math.abs(Math.cos(walk)) * 0.03 : breath * 0.008;
        for (const n of ['torso', 'head', 'armL', 'armR']) shift(n, 0, bob);
        turn('head', 0, moving ? 0 : Math.sin(time * 0.9) * 0.25, swing * 0.05);
        if (chasing && model.chase === 'club') {
          // 金棒をふり上げて追いかける
          turn('armL', -1.3 + swing * 0.25);
          turn('armR', -1.75 + Math.sin(time * 9) * 0.45);
        } else if (chasing && model.chase === 'grab') {
          turn('armL', -1.45 + Math.sin(time * 8) * 0.15);
          turn('armR', -1.45 - Math.sin(time * 8) * 0.15);
        } else {
          turn('armL', swing * 0.7, 0, -0.05 - breath * 0.02);
          turn('armR', -swing * 0.7, 0, 0.05 + breath * 0.02);
        }
        break;
      }
      case 'beast': {
        // 四つ足：対角の足をそろえて出す
        turn('legFL', -swing * 0.65);
        turn('legBR', -swing * 0.65);
        turn('legFR', swing * 0.65);
        turn('legBL', swing * 0.65);
        turn('tail', 0, Math.sin(time * (chasing ? 9 : 4)) * 0.3);
        turn('head', breath * 0.05);
        turn('jaw', 0.12 + Math.max(0, Math.sin(time * (chasing ? 8 : 2))) * 0.25);
        turn('armL', swing * 0.5, 0, -0.35 - breath * 0.12);
        turn('armR', -swing * 0.5, 0, 0.35 + breath * 0.12);
        break;
      }
      case 'dino': {
        turn('legL', -swing * 0.6);
        turn('legR', swing * 0.6);
        turn('tail', 0, Math.sin(moving ? walk : time * 1.5) * 0.25);
        turn('torso', 0, 0, swing * 0.04);
        turn('head', breath * 0.05, 0, swing * 0.04);
        // あごは頭と別の部位なので、頭と同じだけ傾けて開閉する
        turn('jaw', 0.1 + Math.max(0, Math.sin(time * (chasing ? 8 : 2))) * 0.3, 0, swing * 0.04);
        turn('armL', Math.sin(time * 5) * 0.2);
        turn('armR', -Math.sin(time * 5) * 0.2);
        break;
      }
      case 'fly': {
        const flap = Math.sin(time * (look.kind === 'bee' ? 45 : 13)) * 0.55;
        turn('wingL', 0, 0, -flap);
        turn('wingR', 0, 0, flap);
        const bob = Math.sin(time * 4) * 0.06;
        for (const n of ['torso', 'wingL', 'wingR']) shift(n, 0, bob);
        break;
      }
      case 'slither': {
        const t = moving ? time * 7 : time * 2;
        const wave = (i: number) => Math.sin(t - i * 0.85) * 0.14 * Math.min(1, 0.35 + i * 0.15);
        for (let i = 0; i < SNAKE_SEGMENTS; i++) shift(`seg${i}`, wave(i), 0);
        shift('head', wave(0), 0);
        turn('head', breath * 0.06, Math.sin(t) * 0.12);
        break;
      }
      case 'swim': {
        const t = time * (moving ? 7 : 3);
        turn('tail', 0, Math.sin(t) * 0.45);
        turn('torso', 0, Math.sin(t - 1) * 0.08);
        const bob = Math.sin(time * 2.5) * 0.05;
        for (const n of ['torso', 'tail']) shift(n, 0, bob);
        break;
      }
    }
  };
  pose({ walk: 0, moving: false, chasing: false, time: 0 });
  return { group, height: model.height, pose };
}
