/** Vẽ ba điểm tranh chấp giữa sân (config/outposts.ts): công trình, cờ của bên giữ, vòng chiếm và máu trại. */
import type { DefenseScene } from '../DefenseScene';
import { sfx } from '../../audio/Sfx';
import type { DefenseEvent, DefenseSim } from '../../battle/DefenseSim';
import { OUTPOST, OUTPOST_DEFS, type OutpostKind } from '../../config/outposts';

import { FIELD_LIGHT, groundShadow } from './shared';

const key = (id: string) => `outpost-${id}`;
const ART = ['watch', 'village', 'camp', 'camp_empty', 'flag_ally', 'flag_enemy', 'flag_none'];
/** Chiều cao trên sân, chỗ chạm đất (tỉ lệ ảnh), chỗ dựng cờ so với điểm. */
const LOOK: Record<OutpostKind, { h: number; oy: number; flagX: number }> = {
  watch: { h: 184, oy: 0.98, flagX: 70 },
  village: { h: 76, oy: 0.97, flagX: 118 },
  camp: { h: 84, oy: 0.92, flagX: 104 },
};
const FLAG_H = 92;
const COLOR = { ally: 0x5fb4ff, enemy: 0xb06bff, none: 0xf4e3b0 };

export function preloadOutposts(scene: DefenseScene): void {
  for (const id of ART) if (!scene.textures.exists(key(id))) scene.load.image(key(id), `assets/outpost/${id}.webp`);
}

export function clearOutposts(scene: DefenseScene): void {
  scene.outpostImgs.forEach((o) => {
    o.base.destroy();
    o.flag.destroy();
  });
  scene.outpostImgs.clear();
}

export function drawOutposts(scene: DefenseScene, sim: DefenseSim): void {
  const g = scene.plotGfx;
  const t = sim.time;
  for (const o of sim.outposts) {
    if (!scene.textures.exists(key(o.kind))) continue;
    const L = LOOK[o.kind];
    const y = o.y - 14;
    let imgs = scene.outpostImgs.get(o.kind);
    if (!imgs) {
      imgs = { base: scene.add.image(o.x, y, key(o.kind)).setOrigin(0.5, L.oy), flag: scene.add.image(o.x + L.flagX, y + 6, key('flag_none')).setOrigin(0.5, 0.94) };
      scene.outpostImgs.set(o.kind, imgs);
    }
    const { base, flag } = imgs;
    const tex = o.kind === 'camp' && o.owner ? 'camp_empty' : o.kind;
    if (base.texture.key !== key(tex)) base.setTexture(key(tex));
    const s = L.h / scene.textures.get(key(o.kind)).getSourceImage().height;
    const shake = t - o.hurtAt < 160 ? Math.sin(t / 14) * 2 : 0;
    base
      .setPosition(o.x + shake, y)
      .setScale(s)
      .setDepth(o.y - 16)
      .setTint(t - o.hurtAt < 110 ? 0xffb09a : FIELD_LIGHT[scene.art]);
    groundShadow(g, o.x, y + 1, base.displayWidth);

    // Cờ kéo lên theo mức chiếm; bên nào đang chiếm thì thấy cờ bên đó.
    const lead = o.progress > 0.02 ? 'ally' : o.progress < -0.02 ? 'enemy' : null;
    const side = o.owner ?? (Math.abs(o.progress) > 0.5 ? lead : null);
    const fk = key(side ? `flag_${side}` : 'flag_none');
    if (flag.texture.key !== fk) flag.setTexture(fk);
    const fs = FLAG_H / flag.height;
    flag
      .setScale(fs * (1 + 0.03 * Math.sin(t / 260 + o.x)), fs)
      .setDepth(o.y - 12)
      .setAlpha(o.owner || !side ? 1 : 0.65);

    const col = COLOR[o.owner ?? 'none'];
    const ry = 34;
    g.fillStyle(col, o.owner ? 0.13 : 0.08).fillEllipse(o.x, o.y + 6, OUTPOST.radius * 2, ry * 2);
    g.lineStyle(2, col, 0.55).strokeEllipse(o.x, o.y + 6, OUTPOST.radius * 2, ry * 2);
    // Phần vòng đậm: mức chiếm, hoặc thời gian chờ trại mở lại.
    const part = o.kind === 'camp' ? (o.owner ? 1 - Math.max(0, o.next - t) / OUTPOST.campResetMs : 0) : Math.abs(o.progress);
    if (part > 0.01 && (part < 1 || o.contested)) {
      const c = o.contested && Math.floor(t / 250) % 2 ? 0xff8a5a : COLOR[o.kind === 'camp' ? 'none' : (lead ?? 'none')];
      g.lineStyle(5, c, 0.95).beginPath();
      const n = Math.max(2, Math.round(48 * part));
      for (let i = 0; i <= n; i++) {
        const a = -Math.PI / 2 + (i / 48) * Math.PI * 2;
        const px = o.x + Math.cos(a) * OUTPOST.radius;
        const py = o.y + 6 + Math.sin(a) * ry;
        if (i) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
      g.strokePath();
    }
    if (o.kind === 'camp' && !o.owner && o.hp < o.maxHp) {
      const bw = 84;
      const by = y - L.h * L.oy - 6;
      scene.bars.fillStyle(0x100d18, 0.86).fillRoundedRect(o.x - bw / 2 - 1.5, by - 1.5, bw + 3, 9, 2);
      scene.bars.fillStyle(0xf0c060, 1).fillRoundedRect(o.x - bw / 2, by, bw * (o.hp / o.maxHp), 6, 1.5);
    }
  }
}

export function onOutpostEvent(scene: DefenseScene, ev: Extract<DefenseEvent, { type: 'outpost' }>): void {
  const name = OUTPOST_DEFS[ev.kind].name;
  const ally = ev.side === 'ally';
  switch (ev.act) {
    case 'take':
      scene.fx.groundRing(ev.x, ev.y + 6, 2.6, ally ? COLOR.ally : COLOR.enemy, 0, 0.9);
      if (ev.kind === 'camp') scene.fx.goldSmoke(ev.x, ev.y, 0.9);
      scene.fx.banner(ev.x, ev.y - 170, ally ? `Chiếm được ${name}` : `Địch chiếm ${name}`);
      if (ally) sfx.ui();
      else sfx.rumble();
      break;
    case 'lose':
      if (ally) scene.fx.banner(ev.x, ev.y - 170, `Mất ${name}`);
      break;
    case 'hit':
      scene.fx.spark(ev.x + (ally ? -34 : 34), ev.y - 34, 'R', 0.7, 1);
      break;
    case 'open':
      scene.fx.groundRing(ev.x, ev.y + 6, 1.8, COLOR.none, 0, 0.8);
      break;
    case 'troop':
      scene.fx.groundRing(ev.x, ev.y + 4, 1.1, ally ? COLOR.ally : COLOR.enemy, 0, 0.9);
      break;
  }
}
