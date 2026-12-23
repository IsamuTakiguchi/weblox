/**
 * 2D でキャラクターを描く。
 * 👹 や 🐱 のような顔だけの絵文字には、からだ・腕・足をつけて全身にする。
 */
import { characterLook, type CharacterLook } from './characters';

export interface CharacterPose {
  /** 歩行の位相（ラジアン） */
  walk?: number;
  moving?: boolean;
  /** 向き。-1 なら左右反転 */
  facing?: 1 | -1;
  /** ジャンプ中（足をひらいて両手を上げる） */
  air?: boolean;
  /** 服の色（アバターの色を使うとき） */
  colors?: Partial<Pick<CharacterLook, 'skin' | 'shirt' | 'pants'>>;
}

/** 全身の高さ ÷ size。頭の上に名前や ❗ を出す位置に使う */
export const CHARACTER_HEIGHT = 1.08;

function emojiAt(ctx: CanvasRenderingContext2D, emoji: string, y: number, px: number): void {
  ctx.font = `${Math.max(1, Math.round(px))}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000';
  ctx.fillText(emoji, 0, y);
}

/** 付け根 (x, y) から angle だけふった手足。先に tip（手・くつ）をつける */
function limb(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, w: number, len: number, color: string, tip: string, foot: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -w * 0.2, w, len, w * 0.3);
  ctx.fill();
  ctx.fillStyle = tip;
  ctx.beginPath();
  // くつは前（右）に少し長い
  if (foot) ctx.roundRect(-w * 0.55, len - w * 0.65, w * 1.4, w * 0.65, w * 0.25);
  else ctx.arc(0, len - w * 0.25, w * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** とらがらの しま（おにのパンツ） */
function tigerStripes(ctx: CanvasRenderingContext2D, s: number, y: number, h: number): void {
  ctx.strokeStyle = '#2b1a14';
  ctx.lineWidth = s * 0.03;
  ctx.beginPath();
  for (const x of [-0.11, 0, 0.11]) {
    ctx.moveTo(x * s - s * 0.015, y + h * 0.15);
    ctx.lineTo(x * s + s * 0.015, y + h * 0.75);
  }
  ctx.stroke();
}

/** おにの金棒（手に持つ） */
function club(ctx: CanvasRenderingContext2D, s: number, x: number, y: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#455a64';
  ctx.beginPath();
  ctx.moveTo(-s * 0.025, s * 0.06);
  ctx.lineTo(s * 0.025, s * 0.06);
  ctx.lineTo(s * 0.07, -s * 0.36);
  ctx.lineTo(-s * 0.07, -s * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#cfd8dc';
  for (const [dx, dy] of [
    [-0.03, -0.3],
    [0.03, -0.24],
    [-0.02, -0.17],
  ]) {
    ctx.beginPath();
    ctx.arc(dx * s, dy * s, s * 0.018, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * キャラクターを描く。(x, feetY) が足元の中心、size はマスの大きさ(px)。
 */
export function drawCharacter(ctx: CanvasRenderingContext2D, emoji: string, x: number, feetY: number, size: number, pose: CharacterPose = {}): void {
  const look = characterLook(emoji);
  const s = size;
  const { walk = 0, moving = false, facing = 1, air = false } = pose;
  const skin = pose.colors?.skin ?? look.skin;
  const shirt = pose.colors?.shirt ?? look.shirt;
  const pants = pose.colors?.pants ?? look.pants;
  const swing = moving && !air ? Math.sin(walk) * 0.65 : 0;
  // 足のひらき（＋で外へ）。閉じるときは少しだけにして、2 本が重なって 1 本に見えないようにする
  const spread = air ? 0.45 : swing > 0 ? swing : swing * 0.2;
  const bob = moving && !air ? Math.abs(Math.sin(walk)) * s * 0.03 : 0;

  ctx.save();
  ctx.translate(x, feetY);
  if (facing < 0) ctx.scale(-1, 1);

  if (look.flat === 'full') {
    emojiAt(ctx, emoji, -s * 0.44 - bob, s * 0.85);
    ctx.restore();
    return;
  }

  const legLen = s * 0.24;
  const hipY = -legLen;
  if (look.flat === 'legs') {
    for (const dir of [-1, 1]) limb(ctx, dir * s * 0.12, hipY, -dir * spread, s * 0.11, legLen, pants, look.shoes, true);
    emojiAt(ctx, emoji, -s * 0.56 - bob, s * 0.78);
    ctx.restore();
    return;
  }

  // 奥の手足 → 胴 → 手前の手足 → 顔 の順に重ねる
  const torsoW = s * 0.36;
  const torsoH = s * 0.27;
  const torsoY = hipY - torsoH + s * 0.03 - bob;
  const shoulderY = torsoY + s * 0.07;
  const armLen = s * 0.25;
  const armUp = air ? Math.PI * 0.75 : 0.22;
  const isOni = look.kind === 'oni';

  limb(ctx, -s * 0.09, hipY, spread, s * 0.14, legLen, isOni ? skin : pants, look.shoes, true);
  limb(ctx, s * 0.09, hipY, -spread, s * 0.14, legLen, isOni ? skin : pants, look.shoes, true);
  limb(ctx, -torsoW / 2, shoulderY, armUp + swing * 0.6, s * 0.11, armLen, shirt, skin, false);

  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.roundRect(-torsoW / 2, torsoY, torsoW, torsoH, s * 0.06);
  ctx.fill();
  ctx.fillStyle = pants;
  ctx.fillRect(-torsoW / 2, torsoY + torsoH * 0.68, torsoW, torsoH * 0.36);
  if (isOni) tigerStripes(ctx, s, torsoY + torsoH * 0.68, torsoH * 0.36);

  const armA = -armUp + swing * 0.6;
  if (isOni) club(ctx, s, torsoW / 2 - Math.sin(armA) * armLen * 0.9, shoulderY + Math.cos(armA) * armLen * 0.9, armA * 0.5 + 0.55);
  limb(ctx, torsoW / 2, shoulderY, armA, s * 0.11, armLen, shirt, skin, false);

  const headY = -s * 0.74 - bob;
  if (look.head) {
    ctx.fillStyle = look.head;
    ctx.beginPath();
    ctx.roundRect(-s * 0.29, headY - s * 0.27, s * 0.58, s * 0.52, s * 0.16);
    ctx.fill();
    emojiAt(ctx, emoji, headY, s * 0.46);
  } else {
    emojiAt(ctx, emoji, headY, s * 0.62);
  }
  ctx.restore();
}

const urlCache = new Map<string, string>();

/** つくる画面のマスやパレットで使う、全身の絵（data URL）。Canvas が使えない環境では null */
export function characterDataUrl(emoji: string, px = 96): string | null {
  const key = `${emoji}|${px}`;
  const cached = urlCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = px;
  c.height = px;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  drawCharacter(ctx, emoji, px / 2, px * 0.96, px * 0.86);
  const url = c.toDataURL('image/png');
  urlCache.set(key, url);
  return url;
}
