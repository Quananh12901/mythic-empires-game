/**
 * Quái và boss của Thú triều trên sân làng: dáng đứng, đòn đánh, lúc nằm chờ đứng dậy, tư thế theo chiêu của boss,
 * ánh sáng lúc lấy đà và lúc tan vào bóng tối. Tranh dùng chung với Đấu trường (SheetRig).
 */
import Phaser from 'phaser';
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import { willRise } from '../../battle/assault/beasts';
import type { TideBoss } from '../../battle/assault/tideTypes';
import type { DefenseUnit } from '../../battle/DefenseSim';
import { SheetRig } from '../../battle/SheetRig';
import { BOSSES, isBossId } from '../../config/bosses';
import { isSilenced } from '../../config/counters';
import { FOREST_UNITS, type ForestUnitId } from '../../config/forest';
import { TIDE_BOSS } from '../../config/tide';

/** Chiều cao trên sân làng (px). Tướng cao chừng 118. */
const HEIGHT: Record<ForestUnitId, number> = {
  wolf: 86,
  alphaWolf: 116,
  salamander: 94,
  lavaGolem: 178,
  snowWolf: 90,
  iceSprite: 104,
  yeti: 168,
  scarab: 68,
  mummy: 120,
  scorpion: 128,
  shadowRunner: 106,
  shadowSoldier: 118,
  shadowBrute: 174,
  treantBoss: 280,
  infernoLord: 285,
  frostQueen: 262,
  pharaoh: 272,
  shadowLord: 280,
  voMinh: 280,
};

export const beastHeight = (id: ForestUnitId): number => HEIGHT[id];
/** Bề ngang thanh máu dưới chân. Boss có thanh riêng ở đầu màn nên trả về 0. */
export const beastBar = (id: ForestUnitId): number => (isBossId(id) ? 0 : Math.round(HEIGHT[id] * 0.55));

/** Khoảng cách từ chỗ chạm tới thân hoặc chân một kẻ địch. Con to thì dễ chạm trúng hơn. */
export function tapGap(u: DefenseUnit, x: number, y: number): number {
  const h = u.beast ? HEIGHT[u.beast] : 92;
  const body = Math.hypot(u.x - x, (u.y - h / 2 - y) * 1.1) - Math.max(0, h - 92) * 0.35;
  return Math.min(body, Math.hypot(u.x - x, (u.y - y) * 1.2));
}

/** Quỵ ở ô 3 của tấm tranh 4×2. */
const KNEEL = 3;

/** Tư thế của boss theo chiêu đang tung, tính từ mốc nổ thật của các vùng. `lastHit`: mốc cú nổ gần nhất. */
function bossPose(sim: AssaultSim, b: TideBoss, lastHit: number): number | undefined {
  const t = sim.time;
  if (!b.unit.alive) return undefined;
  if (t < b.unit.stunnedUntil) return KNEEL;
  if (t < b.braceUntil) {
    // Cúi xuống gồng rồi bung người gầm.
    const k = 1 - (b.braceUntil - t) / TIDE_BOSS.braceMs;
    return k < 0.2 || k > 0.92 ? KNEEL : BOSSES[b.id].roar;
  }
  const a = b.act;
  if (!a || t >= a.end) return undefined;
  const [wind, high, hit, back] = a.move.poses;
  const mine = sim.tide!.zones.filter((z) => z.act === a);
  if (mine.some((z) => z.struck && z.every && t < z.endAt)) return hit;
  if (lastHit >= a.start && t - lastHit < 240) return hit;
  const next = Math.min(...mine.filter((z) => !z.struck).map((z) => z.hitAt), t < a.hitAt ? a.hitAt : Infinity);
  const left = next - t;
  if (left === Infinity) return back;
  if (left <= 70) return hit;
  return left > Math.max(260, a.move.windup * 0.45) ? wind : high;
}

/** Cả làng cùng đánh một con thì mỗi giây nó trúng gần chục đòn. Chỉ loé trắng và giật lùi cách nhau ít nhất chừng này (ms). */
const FLINCH_MS = { boss: 900, beast: 260 };

interface View {
  rig: SheetRig;
  /** Độ rõ: tan dần khi boss vào bóng tối. */
  seen: number;
  /** Lần loé trắng gần nhất. */
  flinch: number;
}

export class BeastView {
  private views = new Map<number, View>();
  private charges = new Map<number, Phaser.GameObjects.Image>();
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly floor: Phaser.GameObjects.Graphics;
  /** Mốc cú nổ gần nhất của từng boss. */
  readonly lastHit = new Map<number, number>();
  /** Con đã trao hình đi để vẽ lúc văng: không dựng lại hình cho nó nữa. */
  private readonly given = new Set<number>();

  constructor(private scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(4690);
    this.floor = scene.add.graphics().setDepth(1.6);
  }

  destroy(): void {
    this.views.forEach((v) => v.rig.destroy());
    this.views.clear();
    this.charges.forEach((im) => im.destroy());
    this.charges.clear();
    this.g.destroy();
    this.floor.destroy();
  }

  /** Trao hình của một con vừa gục cho phần vẽ xác văng (fling.ts). Từ đó người nhận tự vẽ và tự gỡ. */
  release(id: number): SheetRig | null {
    const v = this.views.get(id);
    if (!v) return null;
    this.views.delete(id);
    this.given.add(id);
    return v.rig;
  }

  update(sim: AssaultSim, dt: number): void {
    const t = sim.time;
    const tide = sim.tide!;
    this.g.clear();
    this.floor.clear();
    const here = new Set<number>();
    for (const u of sim.units) {
      const id = u.beast;
      if (!id) continue;
      here.add(u.id);
      if (this.given.has(u.id)) continue;
      const boss = tide.bosses.find((b) => b.unit === u);
      if (!SheetRig.available(id)) {
        this.stand(u, id);
        continue;
      }
      let v = this.views.get(u.id);
      if (!v) this.views.set(u.id, (v = { rig: new SheetRig(this.scene, id, HEIGHT[id]), seen: 1, flinch: -1e9 }));
      if (u.hurtAt - v.flinch >= (boss ? FLINCH_MS.boss : FLINCH_MS.beast)) v.flinch = u.hurtAt;
      const hidden = !!boss && t < boss.hiddenUntil;
      v.seen += ((hidden ? 0 : 1) - v.seen) * (1 - Math.exp(-dt / 70));
      const rising = willRise(sim, u);
      const acting = t >= u.actionStart && t < u.actionEnd && t >= u.stunnedUntil && u.alive && !boss?.act && (!boss || t >= boss.braceUntil);
      const down = t - u.deadAt;
      v.rig.update({
        x: u.x,
        y: u.y,
        facing: u.facing,
        time: t + u.id * 137,
        moving: u.moving,
        alive: u.alive || rising,
        attackT: acting ? t - u.actionStart : -1,
        skill: null,
        hurtAge: t - v.flinch,
        // Con vừa đứng dậy đã nằm sẵn ở đó, không hiện dần lại từ đầu.
        spawnT: tide.risen.has(u.id) || rising ? 1e4 : t - u.born,
        deadT: u.alive ? 0 : down,
        knock: 0,
        fallen: rising ? Math.min(1, down / 180, Math.max(0, (FOREST_UNITS[id].rise!.delayMs - down) / 350)) : undefined,
        pose: boss ? bossPose(sim, boss, this.lastHit.get(u.id) ?? -1e9) : undefined,
        seen: v.seen,
      });
      if (boss && u.alive && !hidden) this.aura(sim, boss);
      if (id === 'iceSprite' && acting) this.bolt(sim, u, t - u.actionStart);
    }
    for (const [id, v] of this.views) {
      if (here.has(id)) continue;
      v.rig.destroy();
      this.views.delete(id);
      this.lastHit.delete(id);
    }
    for (const id of this.given) if (!here.has(id)) this.given.delete(id);
    for (const [id, im] of this.charges) {
      const b = tide.bosses.find((o) => o.unit.id === id);
      if (b?.act && b.unit.alive && t < b.act.hitAt && t >= b.hiddenUntil) continue;
      im.destroy();
      this.charges.delete(id);
    }
  }

  /** Bóng của boss ở chỗ khác, đứng đúng tư thế `frame`. */
  echo(id: number, frame: number, x: number, y: number, facing: 1 | -1): Phaser.GameObjects.Image | null {
    return this.views.get(id)?.rig.echo(this.scene, frame, x, y, facing) ?? null;
  }

  /** Vòng màu dưới chân boss, và ánh sáng dồn lại sau lưng trong lúc lấy đà. */
  private aura(sim: AssaultSim, b: TideBoss): void {
    const { unit: u, act } = b;
    const t = sim.time;
    const { color } = BOSSES[b.id];
    const beat = 0.5 + 0.5 * Math.sin(t / 260);
    this.floor.fillStyle(color, 0.1).fillEllipse(u.x, u.y + 2, 190, 107, 44);
    this.floor.lineStyle(4, color, 0.5 + 0.3 * beat).strokeEllipse(u.x, u.y + 2, 190, 107, 44);
    if (u.wardHp && t < (u.wardUntil ?? 0)) this.floor.lineStyle(7, 0xeafaff, 0.55 + 0.3 * beat).strokeEllipse(u.x, u.y + 2, 212, 119, 44);
    if (!act || t >= act.hitAt) return;
    const k = (t - act.start) / Math.max(1, act.hitAt - act.start);
    const h = HEIGHT[b.id];
    let im = this.charges.get(u.id);
    if (!im) this.charges.set(u.id, (im = this.scene.add.image(0, 0, 'fx-glow').setBlendMode(Phaser.BlendModes.ADD)));
    const size = h * (act.move.big ? 2.5 : 1.8) * (0.55 + 0.5 * k);
    im.setTint(color).setPosition(u.x, u.y - h * 0.55).setDisplaySize(size, size).setAlpha(0.5 * k).setDepth(u.y - 0.5);
  }

  /** Quả băng Tinh Linh Băng ném: rời tay ở `releaseAt`, chạm lúc `hitAt`. */
  private bolt(sim: AssaultSim, u: DefenseUnit, age: number): void {
    const { releaseAt = 0, hitAt } = FOREST_UNITS.iceSprite.attack;
    if (age < releaseAt || age > hitAt) return;
    const m = sim.mind(u.id);
    const k = (age - releaseAt) / (hitAt - releaseAt);
    const from = { x: u.x + u.facing * 26, y: u.y - 62 };
    const x = from.x + (m.hitX - from.x) * k;
    const y = from.y + (m.hitY - 40 - from.y) * k - 26 * Math.sin(k * Math.PI);
    this.g.fillStyle(0x7fd8ff, 0.3).fillCircle(x, y, 17);
    this.g.fillStyle(0xc9f1ff, 0.95).fillTriangle(x - 12, y, x + 12, y, x, y - 8).fillTriangle(x - 12, y, x + 12, y, x, y + 8);
    this.g.fillStyle(0xffffff, 0.95).fillCircle(x, y, 4);
  }

  /** Chưa có tranh: một bóng tròn đánh dấu chỗ đứng. */
  private stand(u: DefenseUnit, id: ForestUnitId): void {
    if (!u.alive) return;
    const h = HEIGHT[id];
    this.g.fillStyle(0x3a1430, 0.85).fillEllipse(u.x, u.y - h * 0.45, h * 0.6, h * 0.9);
    this.g.fillStyle(0xff6a55, 1).fillCircle(u.x - 7, u.y - h * 0.65, 4).fillCircle(u.x + 7, u.y - h * 0.65, 4);
  }
}

/** Trạng thái quái và boss đặt lên người mình: choáng, trói chân, lạnh, câm lặng. */
export function drawHexes(g: Phaser.GameObjects.Graphics, sim: AssaultSim): void {
  const t = sim.time;
  for (const f of sim.homeFolk()) {
    if (!f.alive) continue;
    if (t < (f.stunnedUntil ?? 0)) {
      // Ba đốm sao chạy vòng trên đầu.
      g.lineStyle(2, 0xffe066, 0.55).strokeEllipse(f.x, f.y - 122, 40, 13);
      for (let i = 0; i < 3; i++) g.fillStyle(0xfff2a8, 1).fillCircle(f.x + Math.cos(t / 150 + i * 2.09) * 20, f.y - 122 + Math.sin(t / 150 + i * 2.09) * 6.5, 3.4);
    }
    if (t < (f.rootedUntil ?? 0)) {
      g.lineStyle(4, 0x8a5a2a, 0.95).strokeEllipse(f.x, f.y + 2, 54, 30);
      for (let i = 0; i < 6; i++) {
        const [c, s] = [Math.cos(i * 1.05), Math.sin(i * 1.05)];
        g.lineStyle(4, 0xb07a3c, 0.95).lineBetween(f.x + c * 27, f.y + 2 + s * 15, f.x + c * 17, f.y - 13 + s * 8);
      }
    }
    if (t < (f.chillUntil ?? 0)) g.lineStyle(3, 0x9be8ff, 0.85).strokeEllipse(f.x, f.y + 2, 48, 27);
    if (isSilenced(f, t)) g.lineStyle(3, 0xc9b4ff, 0.9).strokeEllipse(f.x, f.y - 108, 30, 11).lineBetween(f.x - 11, f.y - 103, f.x + 11, f.y - 113);
  }
}
