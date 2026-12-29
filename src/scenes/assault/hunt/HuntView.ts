/**
 * Phần nhìn của trận Săn boss: ghép thân boss, vầng nhật thực, vùng chiêu, bầu trời; biến từng sự kiện của La Hầu thành
 * hiệu ứng, tiếng và rung máy; giữ khung hình luôn có cả boss lẫn tướng người chơi. Chỉ đọc mô phỏng, không sửa.
 */
import type Phaser from 'phaser';
import { sfx } from '../../../audio/Sfx';
import type { AssaultSim } from '../../../battle/assault/AssaultSim';
import { toField, toTile, type Pt } from '../../../battle/assault/grid';
import { gapOf, type Eclipse } from '../../../battle/assault/hunt';
import type { SunEvent, SunZone } from '../../../battle/assault/huntTypes';
import { HitFeel } from '../../../battle/HitFeel';
import { HOT, HUE } from '../../../battle/heroes/nhatthuc/art';
import { blast, blaze, comet, corona, crater, cut, geyser, scar, scorch, shards, spike } from '../../../battle/heroes/nhatthuc/fire';
import { SHAKE_PX, shakeScreen } from '../../../battle/screenShake';
import { afterimages, at, dim, flash, flatly, groundWave, implode, motes, qty, rand, smoke, sparks, speedLines, stroke } from '../../../battle/vfx/kit';
import { SUN_FIGHT } from '../../../config/hunt';
import { formatNumber } from '../../../utils/format';
import type { AssaultScene } from '../../AssaultScene';
import { FLAT, wideOf } from '../bossZones';
import { SUN_TALL, SunBody, SunHalo } from './sunBody';
import { SunSky } from './sunSky';
import { SunZones } from './sunZones';

/** Hướng trên mặt đất chưa ép dẹt của một góc tính trong hệ ô: hệ ô xoay 45 độ so với màn hình. */
const plane = (angle: number) => angle + Math.PI / 4;
const clamp = (k: number, a = 0, b = 1) => Math.max(a, Math.min(b, k));

/** Khung hình trận muốn nhìn: tâm theo px sân, mức phóng theo px CSS trên một px sân, và độ nhanh khi trượt tới. */
export interface Shot {
  x: number;
  y: number;
  zoom: number;
  tau: number;
}

export class HuntView {
  /** Khựng hình và chạy chậm ở các cú lớn. */
  readonly feel = new HitFeel(200);
  private readonly body: SunBody;
  private readonly halo: SunHalo;
  private readonly zones: SunZones;
  private readonly sky: SunSky;
  private clock = 0;
  /** Cảnh đặc tả boss tới lúc này (giờ thật). */
  private focus = { until: 0, zoom: 1 };
  private night = 0;
  private dead = false;
  /** Máu khiên ở khung trước, để cộng dồn phần khiên vừa chặn. */
  private wardHp = 0;
  /** Vùng cấm thả nháy tới lúc này. */
  private warnUntil = 0;
  private readonly noDrop: Phaser.GameObjects.Graphics;
  /** Người chơi tự phóng sân thì máy quay thôi đổi mức phóng. */
  ownZoom = false;

  constructor(private scene: AssaultScene) {
    const { unit } = scene.sim!.hunt!;
    this.sky = new SunSky(scene, scene.fx, unit);
    this.halo = new SunHalo(scene);
    this.body = new SunBody(scene, scene.fx);
    this.zones = new SunZones(scene, scene.fx);
    this.noDrop = scene.add.graphics().setDepth(1.4);
    this.body.x = unit.x;
    this.body.y = unit.y;
  }

  destroy(): void {
    this.noDrop.destroy();
    this.sky.destroy();
    this.halo.destroy();
    this.body.destroy();
    this.zones.destroy();
  }

  /** Vừa thả nhầm vào sát boss: vòng đỏ nháy lên. */
  warnDrop(now: number): void {
    this.warnUntil = now + 650;
  }

  /** Chờ bao lâu sau khi trận khép lại rồi mới hiện bảng kết quả: thắng thì xem hết cảnh La Hầu gục xuống. */
  endMs(sim: AssaultSim): number {
    return sim.hunt!.unit.alive ? 1700 : 4600;
  }

  /** Đang cầm thẻ: vòng đỏ quanh La Hầu là chỗ chưa thả quân được. Vòng đi theo boss. */
  private drawNoDrop(now: number, holding: boolean): void {
    const g = this.noDrop.clear();
    const warned = now < this.warnUntil;
    if (!holding && !warned) return;
    const c = { x: this.body.x, y: this.body.y };
    const w = 2 * wideOf(SUN_FIGHT.clear);
    const beat = 0.5 + 0.5 * Math.sin(now / (warned ? 60 : 260));
    g.fillStyle(0xff3324, warned ? 0.3 : 0.12 + 0.05 * beat).fillEllipse(c.x, c.y, w, w * FLAT, 56);
    g.lineStyle(3 * this.scene.fx.textScale, 0xff6a4a, 0.85).strokeEllipse(c.x, c.y, w, w * FLAT, 56);
  }

  /** `holding`: đang cầm một thẻ quân nên phải thấy vùng cấm thả. */
  update(sim: AssaultSim, dt: number, now: number, holding: boolean): void {
    const h = sim.hunt!;
    const t = sim.time;
    this.clock = Math.max(this.clock, Math.min(h.clock, t - (h.stamp - h.clock)));
    const { clock } = this;
    this.zones.update(h, clock, t);
    const lead = sim.commander;
    const behind = !!lead?.alive && lead.y < this.body.y - 6 && lead.y > this.body.y - SUN_TALL * 0.92 && Math.abs(lead.x - this.body.x) < 120;
    this.body.update(h, clock, t, dt, this.zones.charge, behind && this.scene.phase === 'fight');
    this.placeSun(h, clock, t, dt);
    this.drawNoDrop(now, holding);
    // Đòn vào khiên không trừ máu: hiện một dòng tổng phần khiên đã chặn, thay cho loạt số 0.
    const ward = h.wardLeft(t) > 0 ? (h.unit.wardHp ?? 0) : 0;
    if (ward > 0 && ward < this.wardHp) this.scene.fx.burstTotal('sun-ward', this.body.x, this.body.chest.y - 40, this.wardHp - ward, ' vào khiên');
    this.wardHp = ward;
    for (const e of h.consume()) this.on(sim, h, e, now);
    if (!h.unit.alive && !this.dead) this.fall(now);
    const dark = h.zones.some((z) => !z.struck && z.part === 'dark' && clock >= z.warnAt);
    const pull = h.zones.find((z) => !z.struck && z.part === 'sun');
    const want = dark ? 1 : h.act?.id === 'totality' ? 0.55 : pull ? 0.2 + 0.5 * clamp((clock - pull.warnAt) / (pull.hitAt - pull.warnAt)) : 0;
    this.night += (want - this.night) * (1 - Math.exp(-dt / 220));
    this.sky.update(this.scene.cameras.main.worldView, dt, t, h.phase, this.night, sim.phase !== 'scout' && h.unit.alive);
  }

  /**
   * Vầng nhật thực: thường trôi sau lưng, lúc Hắc Nhật thì nằm trên hai tay, lúc Toàn Thực thì lên cao che kín trời.
   * Lúc La Hầu nhảy khuất, nó treo trên đầu người đang bị cái bóng đuổi theo, rồi La Hầu lao ra từ trong đó.
   */
  private placeSun(h: Eclipse, clock: number, t: number, dt: number): void {
    const { body } = this;
    const { act } = h;
    const age = act ? clock - act.start : 0;
    const sway = Math.sin(t / 900) * 5;
    const to = { face: body.facing, x: body.x - body.facing * 24, y: body.y - body.lift - SUN_TALL * 0.82 + sway, r: 82 + 10 * h.phase, phase: h.phase, lit: 1, depth: body.y - 1, lag: 85 };
    const shade = act?.id === 'drop' && body.lift > 60 ? h.zones.find((z) => !z.struck && z.part === 'crash') : undefined;
    if (!h.unit.alive) Object.assign(to, { lit: 0, r: 40, lag: 500 });
    else if (shade) {
      const p = toField(shade.x, shade.y);
      const k = clamp((clock - shade.warnAt) / (shade.hitAt - shade.warnAt));
      Object.assign(to, { x: p.x, y: p.y - 330 + sway, r: 92 + 46 * k, phase: 2, depth: p.y + 260, lag: 120 });
    }
    else if (act?.id === 'blacksun' && age > 380) {
      const k = clamp((age - 380) / (act.end - act.start - 640));
      // Mặt trời lớn dần ngay trên hai bàn tay, mép dưới luôn chạm tay.
      const r = 66 + 112 * k;
      Object.assign(to, { x: body.x, y: body.y - SUN_TALL * 1.0 - r * 0.94, r, phase: 2, lag: 70 });
      if (clock > act.end - 200) Object.assign(to, { r: 20, lag: 40 });
    } else if (act?.id === 'totality') {
      Object.assign(to, { x: body.x, y: body.y - body.lift - SUN_TALL * (age < SUN_FIGHT.totality.roar ? 0.86 : 1.2), r: age < SUN_FIGHT.totality.roar ? 104 : 178, lag: 260 });
    } else if (h.open || act?.id === 'weak') Object.assign(to, { lit: 0.12, r: 56 });
    this.halo.update(dt, t, to);
  }

  // ------------------------------------------------------------ máy quay

  private look(ms: number, zoom: number, now: number): void {
    this.focus = { until: now + ms, zoom };
  }

  /** `w`, `h`: phần sân nhìn thấy (px CSS), đã trừ thanh trên và dải thẻ. */
  shot(sim: AssaultSim, w: number, h: number, now: number): Shot {
    const { body } = this;
    // Hai chiêu phủ cả sân thì lùi máy ra, thấy trọn mặt trời đen trên đầu và các vòng an toàn dưới đất.
    const act = sim.hunt!.act?.id;
    const vast = act === 'blacksun' || act === 'totality';
    const base = clamp(Math.min(w / 1040, h / 690), 0.4, 0.96) * (vast ? 0.84 : 1);
    const boss = { x: body.x, y: body.y };
    const lead = sim.commander;
    if (now < this.focus.until || !sim.hunt!.unit.alive) return { x: boss.x, y: boss.y - 170, zoom: base * (now < this.focus.until ? this.focus.zoom : 1.12), tau: 190 };
    if (!lead?.alive || !sim.cmdState || sim.waiting.has(sim.cmdState.heroId)) return { x: boss.x, y: boss.y - 110, zoom: base, tau: 420 };
    // Boss và tướng cách xa nhau thì lùi máy ra, nhưng chỉ tới một mức để người vẫn đủ to.
    const dx = lead.x - boss.x;
    const dy = lead.y - boss.y;
    const zoom = clamp(Math.min(w / (Math.abs(dx) + 620), h / (Math.abs(dy) + 560)), base * 0.72, base);
    return { x: boss.x + dx * 0.45, y: boss.y + dy * 0.45 - (vast ? 190 : 100), zoom, tau: vast ? 520 : 330 };
  }

  // ------------------------------------------------------------ sự kiện

  /** Sóng lan trên đất. Vẽ màu đặc: ánh vàng cộng lên cỏ thì ngả xanh chanh. */
  private wave(x: number, y: number, r: number, tint: number, life: number, delay = 0): void {
    const { fx } = this.scene;
    flatly(fx, true, () => groundWave(fx, x, y, r, tint, life, { squash: FLAT, delay }));
  }

  /** Rung vài nhịp nhỏ dần cho các cú lớn. */
  private quake(px: number, ms = 0): void {
    const { fx } = this.scene;
    shakeScreen(this.scene, px, 150);
    for (let i = 1; i * 130 < ms; i++) at(fx, i * 130, () => shakeScreen(this.scene, px * (1 - (i * 130) / ms), 150));
  }

  private on(sim: AssaultSim, h: Eclipse, e: SunEvent, now: number): void {
    const { fx, hud } = this.scene;
    const c = toField(h.at.x, h.at.y);
    switch (e.type) {
      case 'act':
        return this.begin(e.id, c, now);
      case 'strike':
        return this.strike(sim, e.zone, e.tick, e.hits, now);
      case 'hit':
        if (e.tick) {
          if (e.hero) fx.burstTotal(`sun:${Math.round(e.x / 60)}`, e.x, e.y - 70, e.damage);
          return;
        }
        spike(fx, e.x, e.y - 34, e.hero ? 150 : 96, { depth: e.y + 40 });
        sparks(fx, e.x, e.y - 34, e.hero ? 9 : 4, 430, HOT, { life: 420 });
        if (e.hero) fx.number(e.x, e.y - 84, `-${formatNumber(e.damage)}`, 'enemy');
        return;
      case 'dash': {
        const a = toField(e.from.x, e.from.y);
        const b = toField(e.to.x, e.to.y);
        const front = Math.max(a.y, b.y) + 2;
        const up = SUN_TALL * 0.42;
        afterimages(fx, this.body.image, b.x, b.y, 7, HUE.fire, 430, { stagger: 24, alpha: 0.7, additive: false });
        stroke(fx, a.x, a.y - up, b.x, b.y - up, 300, HUE.dark, 460, { additive: false, alpha: 0.66, depth: Math.min(a.y, b.y) - 2 });
        comet(fx, { x: a.x, y: a.y - up }, { x: b.x, y: b.y - up }, 250, e.ms, { depth: front });
        stroke(fx, a.x, a.y - up - 6, b.x, b.y - up - 6, 44, HUE.core, 300, { depth: front + 1 });
        smoke(fx, a.x, a.y - 20, 6, 170, 0x2a1512, { alpha: 0.5, depth: a.y + 4 });
        speedLines(fx, b.x >= a.x ? 1 : -1, HUE.gold, 260, 14);
        sfx.eclipse('dash');
        return;
      }
      case 'leap':
        this.wave(c.x, c.y, 210, HUE.gold, 420);
        smoke(fx, c.x, c.y - 10, 10, 150, 0x34201a, { alpha: 0.55, depth: c.y + 6, spread: 90 });
        fx.rocks(c.x, c.y - 8, qty(fx, 7), 0, 1.2);
        this.quake(SHAKE_PX.medium);
        sfx.eclipse('leap');
        return;
      case 'land':
        return;
      case 'throw': {
        if (!e.blade.real) return;
        const p = this.body.chest;
        const { facing } = this.body;
        cut(fx, p.x + facing * 40, p.y + 30, 210, facing > 0 ? 0 : Math.PI, facing, { flat: 0.8, life: 300, depth: this.body.y + 8 });
        spike(fx, p.x + facing * 120, p.y + 20, 260, { depth: this.body.y + 9 });
        sfx.eclipse('throw');
        this.quake(SHAKE_PX.light);
        return;
      }
      case 'catch':
        if (!e.blade.real) return;
        spike(fx, this.body.chest.x, this.body.chest.y - 20, 200);
        sfx.eclipse('catch');
        return;
      case 'phase':
        hud.hunt?.phase(e.phase);
        return;
      case 'ward':
        if (e.up) {
          sfx.eclipse('ward');
          return;
        }
        if (h.act?.id === 'totality') return;
        shards(fx, c.x, c.y - SUN_TALL * 0.5, 46, 560, 160);
        blast(fx, c.x, c.y - SUN_TALL * 0.46, 640, { from: 1, life: 520, glow: 0.7, alpha: 0.9, depth: c.y - 2 });
        blaze(fx, c.x, c.y, 330, { life: 560 });
        for (const [i, r] of [260, 430].entries()) this.wave(c.x, c.y, r, i ? HUE.fire : HUE.core, 560, i * 90);
        flash(fx, HUE.core, 220);
        this.feel.slow(520, 0.3);
        this.quake(SHAKE_PX.heavy, 400);
        this.look(1100, 1.2, now);
        hud.hunt?.call('Vỡ khiên!', 'Dồn hết chiêu vào', 'open', 1900);
        sfx.eclipse('break');
        return;
      case 'open':
        if (e.on) motes(fx, c.x, c.y - 60, 14, 110, 150, [0x9fb4ff, 0xffffff], { life: 1400 });
        return;
    }
  }

  /** Vừa bắt đầu một động tác. */
  private begin(id: string, c: Pt, now: number): void {
    const { fx, hud } = this.scene;
    const { chest } = this.body;
    switch (id) {
      case 'awaken':
        hud.hunt?.enter();
        this.look(SUN_FIGHT.awaken - 250, 1.26, now);
        at(fx, 700, () => this.roar(c, 1));
        return;
      case 'totality':
        this.look(SUN_FIGHT.totality.roar + 500, 1.22, now);
        at(fx, 420, () => this.roar(c, 1.3));
        return;
      case 'weak':
        smoke(fx, c.x, c.y - 90, 8, 120, 0x3a3140, { alpha: 0.5, depth: c.y + 5, spread: 80, life: 1300 });
        sfx.eclipse('weary');
        return;
      case 'cleave':
      case 'quick':
        sfx.eclipse('draw');
        return;
      case 'wheel':
        implode(fx, chest.x, chest.y, 170, 560, HOT, 16);
        sfx.eclipse('draw');
        return;
      case 'rush':
        implode(fx, chest.x, chest.y, 190, 600, HOT, 20);
        smoke(fx, c.x, c.y - 6, 6, 110, 0x34201a, { alpha: 0.45, depth: c.y + 4, spread: 100 });
        sfx.eclipse('draw');
        return;
      case 'drop':
        implode(fx, c.x, c.y - 40, 150, 260, HOT, 14);
        return;
      case 'flares':
        at(fx, 300, () => {
          const p = this.body.chest;
          corona(fx, p.x + this.body.facing * 52, p.y - 128, 54, { life: 760, moon: true, spin: 1.2 });
          this.wave(c.x, c.y, 300, HUE.fire, 520);
        });
        sfx.eclipse('call');
        return;
      case 'blacksun':
        dim(fx, 0x0a0208, 0.35, 2500);
        sfx.eclipse('pull');
        at(fx, 900, () => sfx.eclipse('pull'));
        return;
      default:
        return;
    }
  }

  /** Tiếng gầm: sóng lửa lan từ chân, gió thổi tung bụi. */
  private roar(c: Pt, k: number): void {
    const { fx } = this.scene;
    for (const [i, r] of [260, 400, 560].entries()) this.wave(c.x, c.y, r * k, i % 2 ? HUE.gold : HUE.fire, 620, i * 110);
    blaze(fx, c.x, c.y, 330 * k, { life: 640 });
    corona(fx, c.x, c.y - SUN_TALL * 0.8, 96 * k, { depth: c.y - 2, life: 900 });
    smoke(fx, c.x, c.y - 10, 12, 170, 0x34201a, { alpha: 0.5, spread: 180, depth: c.y - 3 });
    sparks(fx, c.x, c.y - 170, 22, 760, HOT, { gravity: 260, life: 760 });
    flash(fx, HUE.fire, 200);
    this.quake(SHAKE_PX.heavy, 620);
    sfx.eclipse('roar');
  }

  // ------------------------------------------------------------ các cú đánh

  /** Rải điểm đều trên một vành, tính theo ô. */
  private around(z: SunZone, d: number, n: number, fn: (p: Pt, i: number) => void): void {
    const off = Math.random() * 6;
    for (let i = 0; i < n; i++) fn(toField(z.x + Math.cos(off + (i / n) * Math.PI * 2) * d, z.y + Math.sin(off + (i / n) * Math.PI * 2) * d), i);
  }

  private strike(sim: AssaultSim, z: SunZone, tick: number, hits: number, now: number): void {
    const { fx } = this.scene;
    const c = toField(z.x, z.y);
    const r = wideOf(z.r);
    if (tick) return;
    const lead = sim.commander;
    const near = !!lead?.alive && gapOf(toTile(lead.x, lead.y), z) < z.r + 0.4;
    switch (z.part) {
      case 'slash': {
        const a = plane(z.angle ?? 0);
        const heavy = z.move === 'cleave';
        cut(fx, c.x, c.y - 40, r * 1.02, a, z.side, { life: heavy ? 380 : 300 });
        cut(fx, c.x, c.y - 74, r * 0.8, a, z.side, { life: 280, delay: 34, alpha: 0.8 });
        scar(fx, c.x, c.y, r * 0.98, a);
        const n = heavy ? 9 : 6;
        for (let i = 0; i < n; i++) {
          const b = (z.angle ?? 0) + z.side * (z.arc ?? 0) * ((2 * i) / (n - 1) - 1);
          const p = toField(z.x + Math.cos(b) * z.r * 0.9, z.y + Math.sin(b) * z.r * 0.9);
          sparks(fx, p.x, p.y - 26, 3, 520, HOT, { angle: Math.atan2((p.y - c.y) / FLAT, p.x - c.x), spread: 0.5, delay: 20 + i * 12, life: 460 });
        }
        if (heavy) smoke(fx, c.x + Math.cos(a) * r * 0.75, c.y + Math.sin(a) * r * 0.75 * FLAT, 6, 130, 0x34201a, { alpha: 0.5, spread: 90, life: 760 });
        this.quake(heavy ? SHAKE_PX.medium : SHAKE_PX.light);
        if (hits) this.feel.stop(heavy ? 70 : 45);
        sfx.eclipse(heavy ? 'cut' : 'nick');
        return;
      }
      case 'spin': {
        // Hai lưỡi lửa nối nhau quét trọn một vòng.
        for (let i = 0; i < 4; i++) cut(fx, c.x, c.y - 46, r * (0.98 - 0.06 * (i % 2)), i * (Math.PI / 2) + 0.6, 1, { delay: i * 46, life: 420, sweep: 1.7 });
        blaze(fx, c.x, c.y, r * 1.04, { life: 560 });
        this.wave(c.x, c.y, r * 1.25, HUE.gold, 520);
        scorch(fx, c.x, c.y, r * 0.95);
        this.around(z, z.r * 0.92, qty(fx, 12), (p, i) => geyser(fx, p.x, p.y, rand(80, 130), { delay: 60 + i * 16 }));
        this.quake(SHAKE_PX.heavy, 260);
        if (hits) this.feel.stop(80);
        sfx.eclipse('cut');
        sfx.eclipse('crash');
        return;
      }
      case 'rush': {
        const len = z.len ?? 0;
        const n = Math.max(3, Math.round(len * 0.9));
        for (let i = 0; i < n; i++) {
          const k = (i + 0.5) / n;
          const p = toField(z.x + Math.cos(z.angle!) * len * k, z.y + Math.sin(z.angle!) * len * k);
          geyser(fx, p.x + rand(-20, 20), p.y, rand(110, 190), { delay: k * 90 });
        }
        const end = toField(z.x + Math.cos(z.angle!) * len, z.y + Math.sin(z.angle!) * len);
        crater(fx, end.x, end.y, 170, 1700);
        this.wave(end.x, end.y, 240, HUE.gold, 460, 60);
        smoke(fx, end.x, end.y - 8, 9, 170, 0x34201a, { alpha: 0.55, spread: 110, depth: end.y - 4, life: 1000 });
        this.quake(SHAKE_PX.heavy, 200);
        if (hits) this.feel.stop(75);
        sfx.eclipse('crash');
        return;
      }
      case 'crash':
        blast(fx, c.x, c.y - 70, 620, { life: 700, depth: c.y - 4 });
        blaze(fx, c.x, c.y, r * 1.35, { life: 620 });
        scorch(fx, c.x, c.y, r * 1.5, 3400);
        crater(fx, c.x, c.y, r * 1.12, 3200);
        for (const [i, k] of [1.4, 2.2].entries()) this.wave(c.x, c.y, r * k, i ? HUE.gold : HUE.core, 640, i * 80);
        smoke(fx, c.x, c.y - 20, 14, 200, 0x34201a, { alpha: 0.6, spread: 190, depth: c.y - 5, life: 1200 });
        fx.rocks(c.x, c.y - 12, qty(fx, 16), 0, 1.7);
        sparks(fx, c.x, c.y - 30, 30, 900, HOT, { life: 760 });
        flash(fx, HUE.gold, 180);
        this.quake(SHAKE_PX.heavy, 560);
        this.feel.stop(95);
        sfx.eclipse('crash');
        sfx.boom();
        return;
      case 'ring':
        this.around(z, (z.r + (z.inner ?? 0)) / 2, fx.reduced ? 7 : 16, (p, i) => {
          geyser(fx, p.x, p.y, rand(150, 230), { delay: (i % 4) * 22 });
          if (i % 2) blast(fx, p.x, p.y - 20, 190, { delay: (i % 4) * 22, depth: p.y + 4, life: 480 });
        });
        blaze(fx, c.x, c.y, r, { from: 0.6, life: 520 });
        this.wave(c.x, c.y, r * 1.2, HUE.fire, 560);
        this.quake(SHAKE_PX.heavy, 260);
        sfx.eclipse('flame');
        return;
      case 'flare':
        blast(fx, c.x, c.y - 34, r * 3.1, { life: 520, depth: c.y + 8 });
        crater(fx, c.x, c.y, r * 0.95, 1500);
        this.wave(c.x, c.y, r * 1.3, HUE.fire, 380);
        sparks(fx, c.x, c.y - 20, 8, 560, HOT, { angle: -Math.PI / 2, spread: 1.1, life: 520 });
        if (near) this.quake(SHAKE_PX.light);
        sfx.eclipse('flare');
        return;
      case 'sun': {
        // Nổ đúng chỗ mặt trời đen đang nằm trên tay.
        const up = this.halo.spot.y;
        blast(fx, c.x, up, 1180, { life: 900, glow: 0.8 });
        corona(fx, c.x, up, 210, { life: 1100, spin: 1.2 });
        for (const [i, k] of [0.5, 0.8, 1.1, 1.45].entries()) this.wave(c.x, c.y, r * k, i % 2 ? HUE.fire : HUE.gold, 760, i * 70);
        blaze(fx, c.x, c.y, r * 1.02, { from: 0.3, life: 820 });
        scorch(fx, c.x, c.y, r * 1.02, 4400);
        crater(fx, c.x, c.y, r * 0.66, 4200);
        for (const d of [0.45, 0.72, 0.95]) this.around(z, z.r * d, fx.reduced ? 5 : 11, (p) => geyser(fx, p.x, p.y, rand(150, 280), { delay: d * 230 + rand(0, 60) }));
        smoke(fx, c.x, c.y - 30, 16, 260, 0x2a1512, { alpha: 0.6, spread: r * 0.7, life: 1500, delay: 120 });
        flash(fx, HUE.core, 460);
        this.feel.slow(460, 0.26);
        this.quake(SHAKE_PX.heavy, 900);
        sfx.eclipse('nova');
        this.scene.hud.hunt?.call('Kiệt sức!', 'Giáp mỏng, dồn chiêu ngay', 'open', SUN_FIGHT.blacksun.open);
        return;
      }
      case 'dark': {
        // Trời sáng lại bằng một biển lửa: mọi chỗ ngoài vòng sáng cùng cháy.
        const view = this.scene.cameras.main.worldView;
        const n = fx.reduced ? 12 : 46;
        for (let i = 0; i < n; i++) {
          // Dãy rải đều hai chiều: hai bước nhảy phải độc lập, không thì mọi cột lửa nằm trên một đường chéo.
          const x = view.x + ((0.5 + i * 0.7549) % 1) * view.width;
          const y = view.y + view.height * (0.12 + 0.9 * ((0.5 + i * 0.5698) % 1));
          const q = toTile(x, y);
          if ((z.safe ?? []).some((s) => gapOf(q, s) < s.r + 0.35)) continue;
          geyser(fx, x, y, rand(200, 380), { delay: rand(0, 220), life: 1000 });
          if (i % 4 === 0) blast(fx, x, y - 60, rand(300, 460), { delay: rand(20, 160), depth: y + 5 });
          if (i % 5 === 0) crater(fx, x, y, rand(90, 150), 3000, 60);
        }
        corona(fx, c.x, c.y - SUN_TALL * 1.3, 230, { life: 1200, spin: 1.4 });
        flash(fx, HUE.fire, 520);
        this.feel.slow(420, 0.3);
        this.quake(SHAKE_PX.heavy, 900);
        this.look(700, 1.02, now);
        sfx.eclipse('nova');
        return;
      }
      default:
        return;
    }
  }

  /** La Hầu ngã xuống: chậm hẳn lại, lửa tắt, trời sáng dần. */
  private fall(now: number): void {
    this.dead = true;
    const { fx, hud } = this.scene;
    const c = { x: this.body.x, y: this.body.y };
    fx.clear();
    this.feel.slow(1500, 0.32);
    this.look(5200, 1.24, now);
    flash(fx, 0xffffff, 380);
    blast(fx, c.x, c.y - SUN_TALL * 0.6, 760, { life: 900, glow: 0.8 });
    corona(fx, c.x, c.y - SUN_TALL * 0.62, 150, { life: 1500, spin: 1 });
    shards(fx, c.x, c.y - SUN_TALL * 0.5, 34, 520, 90);
    for (const [i, r] of [300, 520, 780].entries()) this.wave(c.x, c.y, r, i % 2 ? HUE.core : HUE.gold, 1100, 90 + i * 170);
    motes(fx, c.x, c.y - 40, 40, 200, 420, [HUE.gold, HUE.core, 0xffffff], { life: 2600, delay: 500, size: 1.4 });
    at(fx, 1900, () => {
      crater(fx, c.x, c.y, 230, 3200);
      smoke(fx, c.x, c.y - 8, 12, 190, 0x5a4636, { alpha: 0.5, spread: 170 });
      this.quake(SHAKE_PX.heavy, 300);
      sfx.eclipse('land');
    });
    this.quake(SHAKE_PX.heavy, 800);
    hud.hunt?.fallen();
    sfx.eclipse('end');
  }
}
