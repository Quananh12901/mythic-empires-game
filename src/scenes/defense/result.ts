/** Kết thúc trận Bảo vệ thành và Công thành: tính thưởng, lưu tiến trình và hiện bảng kết quả. */
import type { DefenseScene } from '../DefenseScene';
import { music } from '../../audio/Music';
import { DefenseSim } from '../../battle/DefenseSim';
import { civSiegeFortress, civSiegeLevel, civSiegeRepeatReward, civSiegeReward, civSiegeRewardId } from '../../config/siegeCivs';
import {
  defenseReward,
  endlessBattleLoot,
  endlessWaveMilestoneReward,
  endlessWaveRewardId,
  SIEGE_MAX_STAGE,
  siegeRepeatReward,
  siegeReward,
  siegeRewardId,
} from '../../config/defense';
import { reportResult } from '../../account/pvp';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { type DefenseRewardSummary } from '../../ui/defense/DefenseHud';
import type { Resources } from '../../core/types';
import { RESOURCE_TYPES } from '../../core/types';

export function onEnd(scene: DefenseScene, sim: DefenseSim): void {
  scene.fortPanel?.setPhase('result');
  music.duck(3200);
  const r = sim.result!;
  const ctx = game();
  if (scene.tile) {
    scene.resolveHold(r.outcome === 'victory');
    scene.hud.showResult(r, null, ctx.troops.maxPlayableStage);
    scene.phase = 'result';
    return;
  }

  if (scene.pvp) {
    const won = r.outcome === 'victory';
    scene.hud.showResult(r, scene.pvp.id ? { label: 'Đang ghi kết quả...', resources: {} } : null, 1);
    scene.phase = 'result';
    if (scene.pvp.id && !scene.pvpReported) {
      scene.pvpReported = true;
      if (won) bus.emit('battle:victory', { source: 'pvp' });
      const hud = scene.hud;
      void reportResult(scene.pvp, won).then((o) => hud.setReward({ label: o.text, resources: o.resources }));
    }
    return;
  }

  if (scene.mode === 'siege' && scene.foeCiv) {
    const civ = scene.foeCiv;
    let summary: DefenseRewardSummary | null = null;
    if (r.outcome === 'victory') {
      bus.emit('battle:victory', { source: 'siege', stage: civSiegeLevel(r.stage) });
      if (ctx.troops.recordCivSiegeClear(civ, r.stage)) {
        const rw = civSiegeReward(r.stage);
        const g = ctx.rewards.grant({ id: civSiegeRewardId(civ, r.stage), source: 'siege', resources: rw.resources, xp: rw.xp, heroXp: rw.heroXp });
        if (g.granted) {
          summary = {
            label: `Thưởng lần đầu chiếm ${civSiegeFortress(civ, r.stage).name}: +${rw.xp} XP, +${rw.heroXp} XP tướng`,
            resources: rw.resources,
            xp: rw.xp,
            heroXp: rw.heroXp,
          };
        }
      } else {
        const rep = civSiegeRepeatReward(r.stage);
        ctx.resources.add(rep.resources);
        ctx.heroes.addXp(rep.heroXp);
        summary = { label: `Chiến lợi phẩm chinh phạt lại: +${rep.heroXp} XP tướng`, resources: rep.resources, heroXp: rep.heroXp };
      }
    }
    scene.hud.showResult(r, summary, ctx.troops.maxPlayableCivSiege(civ));
    scene.phase = 'result';
    return;
  }

  if (scene.mode === 'siege') {
    let summary: DefenseRewardSummary | null = null;
    if (r.outcome === 'victory') {
      bus.emit('battle:victory', { source: 'siege', stage: r.stage });
      if (ctx.troops.recordSiegeClear(r.stage)) {
        const rw = siegeReward(r.stage);
        const g = ctx.rewards.grant({
          id: siegeRewardId(r.stage),
          source: 'siege',
          resources: rw.resources,
          xp: rw.xp,
          heroXp: rw.heroXp,
        });
        if (g.granted) {
          summary = {
            label: `Thưởng phá đảo Pháo Đài ${r.stage}: +${rw.xp} XP, +${rw.heroXp} XP tướng`,
            resources: rw.resources,
            xp: rw.xp,
            heroXp: rw.heroXp,
          };
        }
      } else {
        const rep = siegeRepeatReward(r.stage);
        ctx.resources.add(rep.resources);
        ctx.heroes.addXp(rep.heroXp);
        summary = {
          label: `Chiến lợi phẩm chinh phạt lại: +${rep.heroXp} XP tướng`,
          resources: rep.resources,
          heroXp: rep.heroXp,
        };
      }
    }
    scene.hud.showResult(r, summary, Math.min(SIEGE_MAX_STAGE, ctx.troops.maxPlayableSiegeStage));
    scene.phase = 'result';
    return;
  }

  if (scene.mode === 'endless') {
    let summary: DefenseRewardSummary | null = null;
    let newBest: number | undefined;
    if (r.wavesCleared > 0) {
      bus.emit('battle:victory', { source: 'endless', stage: r.wavesCleared });
      const totalRes: Partial<Resources> = {};
      let totalXp = 0;
      let totalHeroXp = 0;
      const addRes = (src: Partial<Resources>) => {
        for (const k of RESOURCE_TYPES) {
          const v = src[k];
          if (v) totalRes[k] = (totalRes[k] ?? 0) + v;
        }
      };
      const rec = ctx.troops.recordEndlessWave(r.wavesCleared);
      if (rec) {
        newBest = rec.newBest;
        for (let w = rec.prevBest + 1; w <= rec.newBest; w++) {
          const mr = endlessWaveMilestoneReward(w);
          const g = ctx.rewards.grant({
            id: endlessWaveRewardId(w),
            source: 'endless',
            resources: mr.resources,
            xp: mr.xp,
            heroXp: mr.heroXp,
          });
          if (g.granted) {
            addRes(mr.resources);
            totalXp += mr.xp;
            totalHeroXp += mr.heroXp;
          }
        }
      }
      const loot = endlessBattleLoot(r.wavesCleared);
      if (loot) {
        ctx.resources.add(loot.resources);
        ctx.heroes.addXp(loot.heroXp);
        addRes(loot.resources);
        totalHeroXp += loot.heroXp;
      }
      summary = {
        label: newBest
          ? `Thưởng Kỷ Lục Mới (${newBest} đợt) + Chiến lợi phẩm: +${totalXp} XP, +${totalHeroXp} XP tướng`
          : `Chiến lợi phẩm Tử Thủ ${r.wavesCleared} đợt: +${totalHeroXp} XP tướng`,
        resources: totalRes,
        xp: totalXp,
        heroXp: totalHeroXp,
      };
    }
    scene.hud.showResult(r, summary, ctx.troops.maxPlayableStage, newBest);
    scene.phase = 'result';
    return;
  }

  let summary: DefenseRewardSummary | null = null;
  if (r.outcome === 'victory') {
    bus.emit('battle:victory', { source: 'defense', stage: r.stage });
    if (ctx.troops.recordClear(r.stage)) {
      const rw = defenseReward(r.stage);
      const g = ctx.rewards.grant({ id: `defense:stage:${r.stage}`, source: 'defense', resources: rw.resources, xp: rw.xp, heroXp: rw.heroXp });
      if (g.granted) {
        summary = {
          label: `Thưởng lần đầu qua màn ${r.stage}: +${rw.xp} XP, +${rw.heroXp} XP tướng`,
          resources: rw.resources,
          xp: rw.xp,
          heroXp: rw.heroXp,
        };
      }
    }
  }
  scene.hud.showResult(r, summary, ctx.troops.maxPlayableStage);
  scene.phase = 'result';
}
