/** Thanh Sương ở Đấu trường: ngự kiếm đánh xa, càng trúng càng nhanh. */
import type { BattleSim } from '../../BattleSim';
import * as combat from '../../arena/combat';
import type { Unit } from '../../arena/types';
import { kiemtrieuMult, THANHSUONG_TUNING as T } from '../../../config/thanhsuong';
import { aim, announce, cue, fitX, fitY, gain, inCircle, slow, stun } from '../arenaCast';
import { makeTriKit, triFoeThink, type ArenaHeroKit } from '../arenaKit';

/** Kiếm bay: mỗi px mất chừng này ms, nên kẻ đứng xa trúng muộn hơn một chút. */
const FLIGHT_MS_PER_PX = 0.45;

function startBasic(sim: BattleSim, h: Unit, target: Unit): void {
  const t = T.basic;
  const a = sim.beginAction(h, 'thanhsuongBasic', t.duration, target.id);
  h.nextAttack = sim.time + h.attackInterval / sim.attackSpeed(h);
  sim.schedule(a.start + t.hitAt, a.token, () => {
    const tgt = combat.resolveTarget(sim, h, a);
    if (!tgt) {
      sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'jab' });
      return;
    }
    const full = h.pearl >= T.kiemy.max && sim.can(h.level, 'kiemtam');
    h.basicSwings++;
    combat.dealDamage(sim, h, tgt, t.mult, 'thanhsuongBasic');
    if (full) pierce(sim, h, tgt);
    // Song Kiếm Hợp Bích: cứ ba đòn thường thì thêm một thanh kiếm bay theo.
    if (h.basicSwings % T.songkiem.every === 0 && sim.can(h.level, 'songkiem')) {
      sim.schedule(sim.time + T.songkiem.delayMs, 0, () => {
        if (h.alive && tgt.alive && !sim.ended) combat.dealDamage(sim, h, tgt, T.songkiem.mult, 'thanhsuongTwin');
      });
    }
  });
}

/** Kiếm Tâm Thông Minh: Kiếm Ý đầy thì phi kiếm xuyên tiếp qua mọi kẻ đứng sau đích. */
function pierce(sim: BattleSim, h: Unit, tgt: Unit): void {
  const c = T.kiemtam;
  const dir = tgt.x >= h.x ? 1 : -1;
  cue(sim, h, 'thanhsuong', 'pierce', tgt, { x: fitX(h.x + dir * c.reach), y: tgt.y });
  for (const e of sim.foes(h)) {
    const fwd = (e.x - h.x) * dir;
    if (e !== tgt && fwd > 0 && fwd <= c.reach && Math.abs(e.y - tgt.y) <= c.halfY) combat.dealDamage(sim, h, e, c.mult, 'thanhsuongPierce');
  }
}

/** Chiêu 1: Ngự Kiếm Hồi Phong. Nhảy lùi, ba thanh kiếm xoè quạt phóng ra. Đứng sát thì trúng cả ba. */
function startSkill1(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.hoiphong;
  const target = aim(sim);
  const dir = h.facing;
  h.cooldowns.skill1 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'thanhsuongSkill1', c.duration, target?.id);
  a.dash = { fromX: h.x, fromY: h.y, toX: fitX(h.x - dir * c.backDist), toY: h.y, startOffset: c.dashStart, endOffset: c.dashEnd };
  h.nextAttack = a.end + 40;
  announce(sim, h, 'thanhsuong', 1, a.dash.toX, h.y);
  sim.schedule(a.start + c.hitAt, a.token, () => {
    const x0 = h.x;
    let hitAny = false;
    for (let s = -1; s <= 1; s++) {
      for (const e of sim.foes(h)) {
        const fwd = (e.x - x0) * dir;
        if (fwd < -20 || fwd > c.reach + sim.bodyExtra(h, e) || Math.abs(e.y - h.y - (s * c.spreadY * fwd) / c.reach) > c.halfY) continue;
        hitAny = true;
        sim.schedule(sim.time + Math.max(0, fwd) * FLIGHT_MS_PER_PX, 0, () => {
          if (sim.ended || !h.alive || !e.alive) return;
          combat.dealDamage(sim, h, e, c.mult, 'thanhsuongSkill1');
          slow(sim, e, c.slowMs);
        });
      }
    }
    if (hitAny) gain(h, c.energyGain);
  });
}

/** Chiêu 2: Kiếm Triều. Tiêu hết Kiếm Ý thành đàn kiếm, bay đi rồi bay về, trúng hai lượt. */
function startSkill2(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.kiemtrieu;
  const target = aim(sim);
  const dir = h.facing;
  const stacks = Math.floor(h.pearl);
  const mult = kiemtrieuMult(stacks);
  const y = target ? fitY(h.y + Math.max(-70, Math.min(70, target.y - h.y))) : h.y;
  const end = { x: fitX(h.x + dir * c.reach, 10), y };
  h.pearl = 0;
  h.cooldowns.skill2 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'thanhsuongSkill2', c.duration, target?.id);
  h.nextAttack = a.end + 60;
  announce(sim, h, 'thanhsuong', 2, end.x, end.y);
  cue(sim, h, 'thanhsuong', 'swarm', h, end, c.baseSwords + stacks);
  [c.outAt, c.backAt].forEach((at, i) => {
    sim.schedule(a.start + at, a.token, () => {
      let hitAny = false;
      for (const e of sim.foes(h)) {
        const fwd = (e.x - h.x) * dir;
        if (fwd < -25 || fwd > c.reach + sim.bodyExtra(h, e) || Math.abs(e.y - y) > c.halfY) continue;
        hitAny = true;
        combat.dealDamage(sim, h, e, mult, 'thanhsuongSkill2');
      }
      if (i === 0 && hitAny) gain(h, c.energyGain);
    });
  });
}

/** Chiêu 3: Vạn Kiếm Quy Tông. Mưa kiếm phủ một vùng, rồi một thanh cự kiếm cắm xuống giữa vùng. */
function startSkill3(sim: BattleSim): void {
  const h = sim.hero;
  const c = T.vankiem;
  const target = aim(sim);
  const at = target && sim.dist(h, target) <= c.range + sim.bodyExtra(h, target) ? { x: fitX(target.x), y: fitY(target.y) } : { x: fitX(h.x + h.facing * 260), y: h.y };
  h.energy = Math.max(0, h.energy - c.cost);
  h.cooldowns.ultimate = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'thanhsuongSkill3', c.duration, target?.id);
  h.nextAttack = a.end + 60;
  announce(sim, h, 'thanhsuong', 3, at.x, at.y);
  for (let i = 0; i < c.hits; i++) {
    sim.schedule(a.start + c.firstAt + i * c.every, a.token, () => {
      for (const e of inCircle(sim, h, at, c.radius)) combat.dealDamage(sim, h, e, c.mult, 'thanhsuongRain', undefined, undefined, !sim.wits);
    });
  }
  sim.schedule(a.start + c.finalAt, a.token, () => {
    for (const e of inCircle(sim, h, at, c.finalRadius)) {
      combat.dealDamage(sim, h, e, c.finalMult, 'thanhsuongSkill3');
      stun(sim, e, c.stunMs);
    }
  });
}

export const arenaKit: ArenaHeroKit = {
  triKit: (sim, def) => makeTriKit(def, (h, t) => startBasic(sim, h, t), () => startSkill1(sim), () => startSkill2(sim), () => startSkill3(sim)),
  autoThink(sim, h, d) {
    if (d <= 440 && sim.canSkill3().ok) sim.requestSkill3();
    // Kiếm Triều tiêu hết Kiếm Ý nên chờ gom được vài tầng.
    else if (d <= 430 && h.pearl >= 5 && sim.canSkill2().ok) sim.requestSkill2();
    else if (d <= 240 && sim.canSkill1().ok) sim.requestSkill1();
  },
  foeThink: (sim, _h, near) => triFoeThink(sim, near, near),
  // Kiếm Cương Hộ Thể: khiên khi máu thấp.
  autoShield(sim, h) {
    if (sim.can(h.level, 'kiemcuong')) combat.raiseShield(sim, h, T.kiemcuong);
  },
  // Kiếm Ý: mỗi tầng đánh nhanh hơn.
  aspd: (_sim, _hc, u) => u.pearl * T.kiemy.aspdPerStack,
  onHitLanded(_sim, _ac, att, _tgt, kind) {
    if (kind === 'thanhsuongBasic' || kind === 'thanhsuongSkill1') att.pearl = Math.min(T.kiemy.max, att.pearl + 1);
  },
};
