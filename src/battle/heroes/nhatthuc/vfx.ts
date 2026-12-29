import { SUN } from '../../../config/nhatthuc';
import { sizeOf, slotOf, rim } from '../../vfx/cast';
import { afterimages, crack, groundWave, implode, impact, pillar, sparks, stroke, sprite, easeIn, easeOut, envelope } from '../../vfx/kit';
import type { HeroVfx } from '../heroVfx';

const FIRE = 0xff491f, GOLD = 0xffbd42;
const colors = [FIRE, GOLD, 0xfff9cc];

/** Mặt trời đen tụ trên cao, rơi đúng lúc sóng đầu tiên chạm đất. */
export const vfx: HeroVfx = {
  cast(fx, c) {
    const slot = slotOf(c.action), h = sizeOf(c);
    if (!slot) return true;
    const s = SUN.skills[slot - 1];
    const x = slot === 2 ? c.x : c.toX, y = slot === 2 ? c.y : c.toY;
    if (slot === 1) {
      afterimages(fx, c.body, x, y, 3, FIRE, 350, { stagger: 65, delay: 80 });
      stroke(fx, c.x, c.y - h * 0.4, x, y - h * 0.4, h * 0.2, GOLD, 270, { delay: 140 });
    }
    if (slot === 3) {
      implode(fx, x, y - h * 1.45, h * 1.45, 530, colors);
      for (const [k, tint] of [[1.9, FIRE], [1.35, GOLD], [1.1, 0x13071c]]) {
        sprite(fx, 'fx-glow', x, y, tint, s.at + 120, (im, u) => {
          im.setY(y - h * 1.45 * (1 - easeIn(Math.min(1, u / 0.87))));
          im.setScale(k * h / 128 * easeOut(Math.min(1, u * 2))).setAlpha(envelope(u, 0.18, 0.14));
        }, { additive: tint !== 0x13071c });
      }
    }
    for (let i = 0; i < s.hits; i++) {
      const delay = s.at + i * s.gap;
      const p = slot === 2 ? rim(x, y, h * 0.65, i * Math.PI / 2 + 0.6) : { x, y };
      const tint = i % 2 ? FIRE : GOLD;
      pillar(fx, p.x, p.y, h * 0.45, h * (slot === 3 ? 2.6 : 1.2), tint, 330, { delay });
      groundWave(fx, p.x, p.y, slot === 2 ? h : s.radius, tint, 470, { delay });
      if (i === s.hits - 1) crack(fx, x, y, s.radius, FIRE, 850, { delay });
    }
    return true;
  },
  hit(fx, e) {
    impact(fx, e.x, e.y, e.h * 0.74, GOLD);
    sparks(fx, e.x, e.y, 5, e.h * 3.5, colors, { life: 310 });
    return true;
  },
};
