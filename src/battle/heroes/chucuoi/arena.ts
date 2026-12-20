/** Chú Cuội ở Đấu trường: đánh thường và ba chiêu bấm. */
import type { BattleSim } from '../../BattleSim';
import * as combat from '../../arena/combat';
import { CHUCUOI_TUNING } from '../../../config/chucuoi';
import { SKILL_TUNING } from '../../../config/heroes';
import { ARENA, type Unit } from '../../arena/types';
import { makeTriKit, triAutoThink, triFoeThink, type ArenaHeroKit } from '../arenaKit';

export function startChucuoiBasic(sim: BattleSim, h: Unit, target: Unit): void {
  const t = CHUCUOI_TUNING.basic;
  const a = sim.beginAction(h, 'chucuoiBasic', t.duration, target.id);
  h.nextAttack = sim.time + h.attackInterval / sim.attackSpeed(h);
  sim.schedule(a.start + t.hitAt, a.token, () => {
    const tgt = combat.resolveTarget(sim, h, a);
    if (tgt) {
      h.basicSwings += 1;
      // Đòn đầu tiên sau Nguyệt Ảnh Lướt mạnh hơn.
      const empowered = sim.time <= h.empoweredUntil;
      if (empowered) h.empoweredUntil = 0;
      combat.dealDamage(sim, h, tgt, t.mult * (empowered ? 1 + CHUCUOI_TUNING.nguyetanh.empoweredBonus : 1), 'chucuoiBasic');
      if (h.alive && sim.can(h.level, 'hoithocayda') && h.basicSwings % CHUCUOI_TUNING.hoithocayda.everyHits === 0) {
        const gain = Math.min(h.maxHp - h.hp, Math.max(1, Math.round(h.maxHp * CHUCUOI_TUNING.hoithocayda.healPct)));
        if (gain > 0) {
          h.hp += gain;
          sim.emit({ type: 'heroHeal', t: sim.time, unit: h.id, amount: gain });
        }
      }
    } else {
      sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'jab' });
    }
  });
}

/** Chiêu 1 Chú Cuội: Nguyệt Ảnh Lướt — lướt nhanh về trước chém Nguyệt Phủ + tăng tốc chạy ngắn. */
export function startChucuoiSkill1(sim: BattleSim): void {
  const h = sim.hero;
  const c = CHUCUOI_TUNING.nguyetanh;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);
  const fromX = h.x;
  const fromY = h.y;
  const toX = Math.min(ARENA.width - 44, Math.max(44, fromX + h.facing * c.dashDist));
  const toY = target ? Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, fromY + Math.max(-52, Math.min(52, target.y - fromY)))) : fromY;

  h.cooldowns.skill1 = sim.time + c.cooldown;
  h.hasteUntil = Math.max(h.hasteUntil, sim.time + c.hasteMs);
  h.empoweredUntil = sim.time + c.duration + c.empoweredMs;
  const a = sim.beginAction(h, 'chucuoiSkill1', c.duration, target?.id);
  a.dash = { fromX, fromY, toX, toY, startOffset: c.dashStart, endOffset: c.dashEnd };
  h.nextAttack = a.end + 70;
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'chucuoi', slot: 1, x: fromX, y: fromY, toX, toY, facing: h.facing });

  sim.schedule(a.start + c.hitAt, a.token, () => {
    const minX = Math.min(fromX, toX) - 38;
    const maxX = Math.max(fromX, toX) + 64;
    const midY = (fromY + toY) * 0.5;
    let hitAny = false;
    for (const e of sim.foes(h)) {
      if (e.x >= minX && e.x <= maxX && Math.abs(e.y - midY) <= c.corridorHalfY) {
        hitAny = true;
        combat.dealDamage(sim, h, e, c.mult, 'chucuoiSkill1');
      }
    }
    if (hitAny) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
  });
}

/** Chiêu 2 Chú Cuội: Trảm Cành Đa — vung rìu phóng sóng ánh trăng lá đa hình quạt + làm chậm địch. */
export function startChucuoiSkill2(sim: BattleSim): void {
  const h = sim.hero;
  const c = CHUCUOI_TUNING.tramcanhda;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);

  h.cooldowns.skill2 = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'chucuoiSkill2', c.duration, target?.id);
  h.nextAttack = a.end + 80;
  const endFanX = Math.min(ARENA.width - 30, Math.max(30, h.x + h.facing * c.fanRange));
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'chucuoi', slot: 2, x: h.x, y: h.y, toX: endFanX, toY: h.y, facing: h.facing });

  sim.schedule(a.start + c.hitAt, a.token, () => {
    let hitAny = false;
    for (const e of sim.foes(h)) {
      const dx = (e.x - h.x) * h.facing;
      if (dx < -20 || dx > c.fanRange) continue;
      const tSpan = Math.max(0, Math.min(1, dx / c.fanRange));
      const halfY = c.fanNearHalfY + (c.fanFarHalfY - c.fanNearHalfY) * tSpan;
      if (Math.abs(e.y - h.y) <= halfY) {
        hitAny = true;
        combat.dealDamage(sim, h, e, c.mult, 'chucuoiSkill2');
        if (e.alive) e.slowedUntil = Math.max(e.slowedUntil, sim.time + c.slowMs);
      }
    }
    if (hitAny) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
  });
}

/** Chiêu 3 (Tuyệt kỹ) Chú Cuội: Cây Đa Lên Trăng — mở Lãnh Địa Mặt Trăng điện ảnh 15 giây. */
export function startChucuoiSkill3(sim: BattleSim): void {
  const h = sim.hero;
  const c = CHUCUOI_TUNING.caydalentrang;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);

  h.energy = Math.max(0, h.energy - c.cost);
  h.cooldowns.ultimate = sim.time + c.cooldown;
  const a = sim.beginAction(h, 'chucuoiSkill3', c.castDuration, target?.id);
  h.dodgeFrom = a.start;
  h.dodgeUntil = a.end;
  h.nextAttack = a.end + 60;
  const centerX = target ? (h.x + target.x) * 0.5 : ARENA.width * 0.5;
  const centerY = (ARENA.floorTop + ARENA.floorBottom) * 0.5;
  sim.emit({ type: 'heroSkill', t: sim.time, unit: h.id, heroId: 'chucuoi', slot: 3, x: h.x, y: h.y, toX: centerX, toY: centerY, facing: h.facing });

  // Mở Lãnh Địa Mặt Trăng kéo dài đủ thời gian bất kể Chú Cuội đổi động tác sau khi đáp đất
  const domainToken = ++sim.tokenSeq;
  sim.schedule(a.start + c.ascendStartAt, domainToken, () => {
    if (sim.ended || !h.alive) return;
    for (const e of sim.foes(h)) {
      if (sim.dist(h, e) <= 320 || Math.hypot(e.x - centerX, (e.y - centerY) * 1.6) <= 320) {
        combat.dealDamage(sim, h, e, c.openBurstMult, 'chucuoiSkill3');
      }
    }
    if (sim.ended) return;
    const endAt = sim.time + c.domainDuration;
    sim.moonDomainUntil = endAt;
    sim.emit({ type: 'moonDomain', t: sim.time, on: true, duration: c.domainDuration, unit: h.id });

    for (let k = 1; k <= c.ticks; k++) {
      sim.schedule(sim.time + k * c.tickEveryMs, 0, () => {
        // Lãnh địa dài hơn hồi chiêu: mở lãnh địa mới thì các nhịp của lãnh địa cũ dừng, không đánh hai lần.
        if (sim.ended || !h.alive || sim.time > endAt + 5 || sim.moonDomainUntil !== endAt) return;
        // 1) Kẻ địch chịu sát thương ánh trăng mỗi giây
        for (const foe of sim.foes(h)) {
          combat.dealDamage(sim, h, foe, c.moonDotMult, 'moonDot');
        }
        if (sim.ended) return;
        // 2) Chú Cuội và quân đoàn đồng minh được hồi máu mỗi giây
        const heroGain = Math.min(h.maxHp - h.hp, Math.max(1, Math.round(h.maxHp * c.heroHealPctPerSec)));
        if (heroGain > 0) {
          h.hp += heroGain;
          sim.emit({ type: 'heroHeal', t: sim.time, unit: h.id, amount: heroGain });
        }
        // Lính phe địch là đơn vị thường: hồi như đồng minh cùng phe.
        if (sim.cur !== sim.player) {
          for (const o of sim.units) {
            if (!o.alive || o.team !== h.team || o === h || o.untargetable) continue;
            const g = Math.min(o.maxHp - o.hp, Math.max(1, Math.round(o.maxHp * c.troopHealPctPerSec)));
            if (g > 0) {
              o.hp += g;
              sim.emit({ type: 'heroHeal', t: sim.time, unit: o.id, amount: g });
            }
          }
        }
        for (const tr of sim.cur === sim.player ? sim.troops : []) {
          const trGain = Math.min(tr.maxHp - tr.hp, Math.max(1, Math.round(tr.maxHp * c.troopHealPctPerSec)));
          if (trGain > 0) {
            tr.hp += trGain;
            sim.troopQueue.push({ type: 'heal', t: sim.time, troopId: tr.id, fromX: h.x, fromY: h.y, x: tr.x, y: tr.y, amount: trGain });
          }
        }
      });
    }

    sim.schedule(endAt, 0, () => {
      if (!sim.ended && sim.moonDomainUntil <= sim.time + 5) {
        sim.moonDomainUntil = 0;
        sim.emit({ type: 'moonDomain', t: sim.time, on: false, duration: 0, unit: h.id });
      }
    });
  });
}

export const arenaKit: ArenaHeroKit = {
  triKit: (sim, def) =>
    makeTriKit(def, (h, t) => startChucuoiBasic(sim, h, t), () => startChucuoiSkill1(sim), () => startChucuoiSkill2(sim), () => startChucuoiSkill3(sim)),
  // Chú Cuội mở Lãnh Địa Mặt Trăng ngay khi đủ năng lượng.
  autoThink: (sim, _h, d) => void triAutoThink(sim, d, true),
  foeThink: (sim, _h, near) => triFoeThink(sim, near),
  // Hơi Thở Cây Đa: giảm sát thương nhận vào.
  hurtRaw: (sim, tc, tgt, raw) => (sim.canAt(tc, tgt.level, 'hoithocayda') ? raw * (1 - CHUCUOI_TUNING.hoithocayda.dmgReduce) : raw),
  // Quảng Hàn: đánh mạnh hơn vào đối thủ đang chậm hoặc trong Lãnh Địa Mặt Trăng.
  attackMods(sim, ac, att, tgt, _kind, hit) {
    if (!sim.canAt(ac, att.level, 'quanghan')) return;
    if (tgt.slowedUntil > sim.time || sim.domainOn(ac)) hit.raw *= 1 + CHUCUOI_TUNING.quanghan.moonBonus;
  },
  allyAssist(sim, a, foes, _primary, hitFoe) {
    for (const e of foes) {
      const fwd = (e.x - a.x) * a.facing;
      if (fwd >= -25 && fwd <= 390 && Math.abs(e.y - a.y) <= 115) {
        e.slowedUntil = Math.max(e.slowedUntil, sim.time + 3000);
        hitFoe(e, 1.75);
      }
    }
    const h = sim.player.hero;
    if (h.alive && h.hp < h.maxHp) {
      const gain = Math.min(h.maxHp - h.hp, Math.max(1, Math.round(h.maxHp * 0.06)));
      h.hp += gain;
      sim.allyQueue.push({ type: 'heal', t: sim.time, x: h.x, y: h.y, amount: gain });
    }
    return true;
  },
};
