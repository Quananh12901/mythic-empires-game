/** Đợt quái của Bảo vệ thành và Tử Thủ vô tận: lịch ra quân và sinh quái. */
import type { DefenseSim } from '../DefenseSim';
import { civLook, civSkinFor } from '../../config/siegeCivs';
import { BLESSING_TUNING } from '../../config/blessings';
import {
  endlessWaveAffix,
  endlessWaveEnemies,
  ENDLESS_FIELD_CAP,
  packEndlessWave,
  endlessWaveMult,
  ENEMY_TYPES,
  FIELD,
  SIEGE_FIELD,
  siegeMult,
  SPAWN_INTERVAL_MS,
  stageMult,
  WAVE_GAP_MS,
  WAVE_MAX_MS,
  waveEnemies,
  type EnemyType,
} from '../../config/defense';
import { FORT, FORT_FIELD, fortWave, type FortRoute } from '../../config/fort';
import { type DefenseUnit, LANE_MID } from './types';

/** Số quái phe địch còn sống trên sân (không tính tướng trấn thủ). */
export function livingEnemyCount(sim: DefenseSim): number {
  let n = 0;
  for (const u of sim.units) if (u.side === 'enemy' && u.alive && !u.guard) n++;
  return n;
}

export function spawnEnemy(sim: DefenseSim, type: EnemyType, spawnXOverride?: number, power = 1, fromWave = sim.wave, route?: FortRoute): DefenseUnit {
  const d = ENEMY_TYPES[type];
  const affix = sim.mode === 'endless' ? (fromWave === sim.wave ? sim.currentAffix : endlessWaveAffix(fromWave)) : null;
  const baseMult =
    sim.mode === 'endless'
      ? endlessWaveMult(Math.max(1, fromWave))
      : sim.mode === 'siege'
        ? siegeMult(sim.power)
        : stageMult(sim.stage);
  const hpMult = baseMult * (affix ? affix.hpMult : 1);
  const spdMult = affix ? affix.speedMult : 1;
  const defBonus = affix ? affix.defBonus : 0;
  const y = route !== undefined
    ? FORT_FIELD.rowY[route] + (sim.rand() - 0.5) * 22
    : d.boss
    ? LANE_MID + (sim.rand() - 0.5) * 36
    : sim.laneTop + 10 + sim.rand() * (sim.laneBottom - sim.laneTop - 20);
  const sx = spawnXOverride ?? (sim.mode === 'siege' ? SIEGE_FIELD.enemyGateX - 20 : sim.fieldWidth - (FIELD.width - FIELD.spawnX));
  const skin = sim.foeCiv ? civSkinFor(sim.foeCiv, type, sim.skinSeq++) : null;
  const u = sim.add({
    side: 'enemy',
    kind: -1,
    hero: null,
    enemyType: type,
    look: skin ? civLook(skin) : d.look,
    name: `${skin ? skin.name : d.name}${power > 1 ? ' tinh anh' : ''}`,
    x: sx,
    y,
    hp: Math.round(d.hp * hpMult * sim.enemyBuff.hpMult * power),
    atk: Math.round(d.atk * baseMult * sim.enemyBuff.atkMult * power),
    def: d.def + defBonus + (sim.mode === 'siege' ? sim.power * 4 : 0),
    heal: 0,
    level: sim.mode === 'endless' ? sim.wave : sim.power,
    speed: d.speed * spdMult * (1 - BLESSING_TUNING.frostSlow) ** sim.bless('frost'),
    range: d.range,
    cooldownMs: d.cooldownMs,
    windupMs: d.windupMs,
    actionMs: d.actionMs,
    aoeRadius: d.aoeRadius ?? 0,
    weakenMs: 0,
    taunt: !!d.boss,
  });
  if (route !== undefined) u.routeY = y;
  if (power > 1) u.eliteMult = power;
  sim.events.push({ type: 'spawn', t: sim.time, unit: u.id, enemyType: type, x: u.x, y: u.y });
  if (d.boss) {
    sim.events.push({ type: 'bossAlert', t: sim.time, enemyType: type, name: u.name, x: u.x, y: u.y });
  }
  return u;
}

export function waves(sim: DefenseSim): void {
  // Tử Thủ: sân đã đủ ENDLESS_FIELD_CAP con thì quái chờ ra và đợt kế tiếp tạm hoãn tới khi sân thưa bớt.
  let room = sim.mode === 'endless' ? ENDLESS_FIELD_CAP - livingEnemyCount(sim) : Infinity;
  while (sim.spawnQueue.length && sim.spawnQueue[0].t <= sim.time && room > 0) {
    const item = sim.spawnQueue.shift()!;
    const u = spawnEnemy(sim, item.type, item.spawnX, item.power ?? 1, item.wave, item.route);
    sim.enemyWaveOf.set(u.id, item.wave);
    room--;
  }
  if (room <= 0) {
    for (const q of sim.spawnQueue) if (q.t < sim.time) q.t = sim.time;
    if (sim.nextWaveAt <= sim.time) sim.nextWaveAt = sim.time + 600;
  }
  if (sim.wave > 0 && sim.waveCleared < sim.wave) {
    // Đợt kế tiếp có thể kéo tới (sau WAVE_MAX_MS) khi đợt trước còn sót quái. Một đợt được tính là đã chặn
    // khi nó và mọi đợt trước đều đã ra hết quái và không còn con nào sống, để kỷ lục Tử Thủ không kẹt lại.
    const pendingWaves = new Set(sim.spawnQueue.map((q) => q.wave));
    const aliveWaves = new Set<number>();
    for (const u of sim.units) {
      if (u.side === 'enemy' && u.alive) aliveWaves.add(sim.enemyWaveOf.get(u.id) ?? sim.wave);
    }
    let w = sim.waveCleared;
    while (w < sim.wave && !pendingWaves.has(w + 1) && !aliveWaves.has(w + 1)) w++;
    if (w > sim.waveCleared) {
      sim.blessings?.onCleared(sim, sim.waveCleared, w);
      sim.waveCleared = w;
      if (w === sim.wave) sim.nextWaveAt = Math.min(sim.nextWaveAt, sim.time + (sim.fort ? FORT.waveGapMs : WAVE_GAP_MS));
    }
  }
  if (sim.wave < sim.totalWaves && sim.time >= sim.nextWaveAt) {
    sim.wave++;
    if (sim.mode === 'endless') {
      sim.currentAffix = endlessWaveAffix(sim.wave);
      const list = packEndlessWave(endlessWaveEnemies(sim.wave));
      const gap = Math.max(620, SPAWN_INTERVAL_MS - sim.wave * 18);
      list.forEach((e, i) => sim.spawnQueue.push({ t: sim.time + i * gap, type: e.type, power: e.power, wave: sim.wave }));
      sim.nextWaveAt = sim.time + WAVE_MAX_MS;
      sim.events.push({ type: 'wave', t: sim.time, wave: sim.wave });
    } else if (sim.fort) {
      const list = fortWave(sim.stage, sim.wave, sim.totalWaves);
      list.forEach((e, i) => sim.spawnQueue.push({ t: sim.time + i * FORT.spawnGapMs, type: e.type, power: e.power, wave: sim.wave, route: e.route }));
      sim.nextWaveAt = sim.time + list.length * FORT.spawnGapMs + WAVE_MAX_MS;
      sim.events.push({ type: 'wave', t: sim.time, wave: sim.wave });
    } else {
      const list = waveEnemies(sim.stage, sim.wave, sim.totalWaves);
      list.forEach((type, i) => sim.spawnQueue.push({ t: sim.time + i * SPAWN_INTERVAL_MS, type, wave: sim.wave }));
      sim.nextWaveAt = sim.time + WAVE_MAX_MS;
      sim.events.push({ type: 'wave', t: sim.time, wave: sim.wave });
    }
  }
}
