/** Kết thúc trận Bảo vệ thành và Công thành: tính thưởng, lưu tiến trình và hiện bảng kết quả. */
import type { DefenseScene } from '../DefenseScene';
import { music } from '../../audio/Music';
import { DefenseSim } from '../../battle/DefenseSim';
import { civSiegeFortress, civSiegeLevel, civSiegeRepeatReward, civSiegeReward, civSiegeRewardId } from '../../config/siegeCivs';
import {
  defenseReward,
  SIEGE_MAX_STAGE,
  siegeRepeatReward,
  siegeReward,
  siegeRewardId,
} from '../../config/defense';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { type DefenseRewardSummary } from '../../ui/defense/DefenseHud';

export function onEnd(scene: DefenseScene, sim: DefenseSim): void {
  scene.fortPanel?.setPhase('result');
  music.duck(3200);
  const r = sim.result!;
  const ctx = game();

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
        summary = { label: `Chiến lợi phẩm: +${rep.heroXp} XP tướng`, resources: rep.resources, heroXp: rep.heroXp };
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
            label: `Thưởng lần đầu phá Pháo đài ${r.stage}: +${rw.xp} XP, +${rw.heroXp} XP tướng`,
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
          label: `Chiến lợi phẩm: +${rep.heroXp} XP tướng`,
          resources: rep.resources,
          heroXp: rep.heroXp,
        };
      }
    }
    scene.hud.showResult(r, summary, Math.min(SIEGE_MAX_STAGE, ctx.troops.maxPlayableSiegeStage));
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
