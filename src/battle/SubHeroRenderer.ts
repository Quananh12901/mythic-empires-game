import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { allyKitSkillName } from '../config/allyKit';
import { CHUCUOI_TUNING } from '../config/chucuoi';
import { DIEPHAM_TUNING } from '../config/diepham';
import { formKey, hasSkill, HEROES, heroTierOf, SKILL_TUNING, type HeroId } from '../config/heroes';
import { LUBU_TUNING } from '../config/lubu';
import { MEGUMI_CHANNEL_POSE, MEGUMI_TUNING } from '../config/megumi';
import { ASSIST_SKILL_INFO, type TeamMemberSpec } from '../config/teamSynergy';
import { VANLONG_TUNING, vanlongGrow } from '../config/vanlong';
import { WUKONG_TUNING } from '../config/wukong';
import { actionPose, type ActionPose } from '../heroes/actions';
import { restPose } from '../heroes/combo';
import { allFrames, preloadKaelFrames } from '../heroes/kaelArt';
import { allWukongFrames, preloadWukongFrames, wukongFrameFor, type WukongState } from '../heroes/wukongArt';
import { formatNumber } from '../utils/format';
import type { AllyHeroUnit, AllyVisualEvent } from './BattleSim';
import type { FightFx } from './FightFx';
import { HERO_VFX_KEYS, HeroSheetRig, isSheetHero, preloadSheetHero, type SheetHeroAnim } from './HeroSheetRig';
import { KaelRig } from './KaelRig';
import { WukongRig } from './WukongRig';
import { SHAKE_PX, shakeScreen } from './screenShake';

/** Tải trước bộ khung hình & VFX cho các Phó tướng xuất chiến. */
export function preloadSubHeroes(scene: Phaser.Scene, allies: readonly TeamMemberSpec[]): void {
  if (!allies.length) return;
  for (const m of allies) {
    const tier = heroTierOf(m.level, HEROES[m.heroId]);
    if (m.heroId === 'kael') {
      const form = formKey(tier);
      const dragon = hasSkill('kael', m.level, 'longhoa');
      preloadKaelFrames(scene, allFrames().filter((f) => f.startsWith(`${form}_`) || (dragon && f.startsWith('dragon_'))));
    } else if (m.heroId === 'wukong') {
      preloadWukongFrames(scene, allWukongFrames(), [tier]);
    } else if (isSheetHero(m.heroId)) {
      preloadSheetHero(scene, m.heroId, [...new Set([tier, 3])], true);
    }
  }
}

interface SubRigEntry {
  heroId: HeroId;
  kael?: KaelRig;
  wk?: WukongRig;
  sh?: HeroSheetRig;
  state: string;
  since: number;
}

/**
 * Bộ dựng hình và hiệu ứng dùng chung cho các Phó tướng (ô 2–5 đội hình)
 * trong cả Đấu trường (ArenaScene) lẫn Quân đoàn (DefenseScene).
 */
export class SubHeroRenderer {
  private rigs = new Map<number, SubRigEntry>();

  constructor(
    private scene: Phaser.Scene,
    private fx: FightFx,
    private mode: 'arena' | 'defense',
  ) {}

  reset(): void {
    for (const r of this.rigs.values()) {
      r.kael?.destroy();
      r.wk?.destroy();
      r.sh?.destroy();
    }
    this.rigs.clear();
  }

  destroy(): void {
    this.reset();
  }

  update(units: readonly AllyHeroUnit[], events: readonly AllyVisualEvent[], bars: Phaser.GameObjects.Graphics | null, t: number, showBars = true): void {
    for (const ev of events) this.playEvent(ev);

    const seen = new Set<number>();
    const kaelBase = this.mode === 'arena' ? 0.56 : 0.52;
    const wkScale = WUKONG_TUNING.scale.arena * (this.mode === 'arena' ? 0.94 : 0.88);

    for (const u of units) {
      seen.add(u.id);
      let entry = this.rigs.get(u.id);
      // Đổi tướng giữa trận: ô Phó tướng giữ nguyên id nhưng mang tướng khác, phải dựng lại hình theo tướng mới.
      if (entry && entry.heroId !== u.heroId) {
        entry.kael?.destroy();
        entry.wk?.destroy();
        entry.sh?.destroy();
        this.rigs.delete(u.id);
        entry = undefined;
      }
      if (!entry) {
        entry = {
          heroId: u.heroId,
          kael: u.heroId === 'kael' ? new KaelRig(this.scene, kaelBase) : undefined,
          wk: u.heroId === 'wukong' ? new WukongRig(this.scene) : undefined,
          sh: isSheetHero(u.heroId) ? new HeroSheetRig(this.scene, u.heroId) : undefined,
          state: 'idle',
          since: 0,
        };
        this.rigs.set(u.id, entry);
      }

      const fade = u.alive ? 1 : Math.max(0, 1 - (t - u.deadAt) / 650);
      const acting = u.alive && u.actionKind !== null && t >= u.actionStart && t < u.actionEnd;
      const hurtAge = t - u.hurtAt;
      const tier = heroTierOf(u.level, HEROES[u.heroId]);
      let top = 100;

      if (entry.kael) {
        const hand = u.swings % 2 ? 'L' : 'R';
        const ak = u.actionKind;
        const human = ak === 'assist' || ak === 'skill3' ? 'ultimate' : ak === 'skill1' ? 'combo' : ak === 'skill2' ? 'upper' : 'basic';
        const asDragonKind = ak === 'skill3' ? 'godfist' : ak === 'skill1' ? 'rampage' : human;
        const kind = ak === 'transform' ? 'transform' : u.dragon ? asDragonKind : human;
        const pose: ActionPose = acting ? actionPose(kind, t - u.actionStart, hand) : restPose();
        // Đang biến hình: lớn dần rồi đổi sang tranh rồng ở nửa sau, giống Kael do người chơi điều khiển.
        const asDragon = !!u.dragon || !!pose.swapped;
        const full = SKILL_TUNING.longhoa.scale * (this.mode === 'arena' ? 1 : 0.85);
        const size = u.dragon ? full : 1 + (full - 1) * (pose.grow ?? 0);
        entry.kael.update({
          depthY: u.y,
          form: asDragon ? 'dragon' : formKey(tier),
          pose,
          x: u.x,
          y: u.y,
          facing: u.facing,
          scale: size,
          dragonAura: asDragon,
          time: t,
          moving: u.moving && !acting,
          hurt: hurtAge < 120 ? 0.4 * (1 - hurtAge / 120) : 0,
          alpha: fade,
        });
        entry.kael.setVisible(fade > 0.01);
        top = entry.kael.height(size);
      } else if (entry.wk) {
        const ak = u.actionKind;
        const st: WukongState = acting
          ? ak === 'assist' || ak === 'skill2'
            ? 'spin'
            : ak === 'skill1'
              ? 'cloud'
              : ak === 'skill3'
                ? 'havoc'
                : 'staff'
          : u.moving
            ? 'run'
            : 'idle';
        const ref = acting ? u.actionStart : t;
        if (entry.state !== st || (acting && entry.since !== ref)) {
          entry.state = st;
          entry.since = ref;
        }
        entry.wk.update({
          frame: wukongFrameFor(st, t - entry.since), elapsed: t - entry.since,
          tier,
          x: u.x,
          y: u.y,
          facing: u.facing,
          scale: wkScale,
          alpha: fade,
          hurt: hurtAge < 120 ? 1 - hurtAge / 120 : 0,
          time: t,
          depthY: u.y,
        });
        entry.wk.setVisible(fade > 0.01);
        top = entry.wk.height(wkScale);
      } else if (entry.sh) {
        const ak = u.actionKind;
        const anim: SheetHeroAnim = acting
          ? ak === 'assist' || ak === 'skill2'
            ? 'skill2'
            : ak === 'skill1'
              ? 'skill1'
              : ak === 'skill3'
                ? 'skill3'
                : 'basic'
          : u.moving
            ? 'run'
            : 'idle';
        const ref = acting ? u.actionStart : t;
        if (entry.state !== anim || (acting && entry.since !== ref)) {
          entry.state = anim;
          entry.since = ref;
        }
        const channel = acting && u.castSkill?.summon === 'channel';
        const scaleCfg = this.mode === 'arena' ? 'arena' : 'defense';
        const sc =
          (u.heroId === 'lubu'
            ? LUBU_TUNING.scale[scaleCfg]
            : u.heroId === 'diepham'
              ? DIEPHAM_TUNING.scale[scaleCfg]
              : u.heroId === 'vanlong'
                ? VANLONG_TUNING.scale[scaleCfg] * vanlongGrow(tier)
                : u.heroId === 'megumi'
                  ? MEGUMI_TUNING.scale[scaleCfg]
                  : CHUCUOI_TUNING.scale[scaleCfg]) * 0.94;
        entry.sh.update({
          tier,
          anim,
          elapsedMs: channel ? MEGUMI_CHANNEL_POSE : t - entry.since,
          durationMs: channel ? 1 : Math.max(300, u.actionEnd - u.actionStart),
          x: u.x,
          y: u.y,
          facing: u.facing,
          scale: sc,
          alpha: fade,
          hurt: hurtAge < 120 ? 1 - hurtAge / 120 : 0,
          comboStep: u.swings % 3,
          time: t,
          depthY: u.y,
        });
        entry.sh.setVisible(fade > 0.01);
        top = entry.sh.height(sc);
      }

      if (bars && showBars && u.alive) {
        const bw = 54;
        const bx = u.x - bw / 2;
        const by = u.y - top - 14;
        bars.fillStyle(0x0b0806, 0.78).fillRoundedRect(bx - 1.5, by - 1.5, bw + 3, 7, 2);
        bars.fillStyle(0x52e5c9, 1).fillRoundedRect(bx, by, bw * Math.max(0, u.hp / u.maxHp), 4, 1.5);
      }
    }

    for (const [id, r] of this.rigs) {
      if (!seen.has(id)) {
        r.kael?.destroy();
        r.wk?.destroy();
        r.sh?.destroy();
        this.rigs.delete(id);
      }
    }
  }

  private playEvent(ev: AllyVisualEvent): void {
    if (ev.type === 'heal') {
      this.fx.groundRing(ev.x, ev.y + 2, 1.0, 0x4fd1c5, 0, 0.8);
      this.fx.number(ev.x, ev.y - 115, `+${formatNumber(ev.amount)}`, 'heal');
      return;
    }
    if (ev.type === 'transform') {
      sfx.roar();
      this.fx.banner(ev.x, ev.y - 200, 'Nguyên Thủy Long Hóa');
      this.scene.time.delayedCall(SKILL_TUNING.longhoa.castTime / 2, () => this.fx.transformBurst(ev.x, ev.y, 120));
      return;
    }
    if (ev.type === 'parry') {
      this.fx.number(ev.x, ev.y - 150, 'Gạt đòn', 'shield');
      return;
    }
    if (ev.type === 'hit') {
      this.fx.number(ev.x, ev.y - 88, formatNumber(ev.damage), ev.isAssist ? 'big' : 'normal', ev.isAssist ? '#7ff5e6' : undefined);
      this.fx.spark(ev.x, ev.y - 52, ev.fromX <= ev.x ? 'L' : 'R', ev.isAssist ? 1.15 : 0.75, ev.fromX <= ev.x ? 1 : -1);
      if (ev.heroId === 'vanlong' && !ev.isAssist) {
        this.fx.groundRing(ev.x, ev.y + 2, 0.65, 0x3fd0c9, 0, 0.55);
      }
      return;
    }

    // Megumi kết ấn: vũng bóng tím loang ở chỗ thức thần hiện ra, không có sóng đòn đánh.
    if (ev.heroId === 'megumi' && ev.skillId && ['trieuhoi', 'hieulenh', 'daitrieuhoi', 'tranbong'].includes(ev.skillId)) {
      const grand = ev.slot === 3;
      sfx.whoosh();
      this.fx.groundRing(ev.toX, ev.toY + 2, grand ? 2.2 : 1.2, 0x2a1d55, 0, 0.95);
      this.fx.groundRing(ev.toX, ev.toY + 2, grand ? 1.6 : 0.8, 0x7a5cff, 80, 0.8);
      const name = allyKitSkillName('megumi', ev.skillId);
      if (grand) this.fx.banner(ev.x, ev.y - 170, name);
      else this.fx.number(ev.x, ev.y - 125, name, 'shield');
      return;
    }
    // Cuồng Long Loạn Vũ đánh quanh thân, không phóng sóng quyền.
    if (ev.skillId === 'cuonglong') {
      sfx.roar();
      this.fx.number(ev.x, ev.y - 200, allyKitSkillName('kael', ev.skillId), 'shield');
      this.fx.groundRing(ev.x, ev.y + 2, 2, 0xffb83a, 0, 0.85);
      return;
    }

    // Tuyệt chiêu của Phó tướng: tên chiêu to giữa sân, rung màn hình và hiệu ứng riêng của từng tướng.
    if (ev.slot === 3 && ev.skillId) {
      this.playUltimate(ev);
      return;
    }
    // Chiêu của Phó tướng (hoặc tuyệt kỹ trợ chiến của tướng địch)
    this.fx.number(ev.x, ev.y - 125, ev.skillId ? allyKitSkillName(ev.heroId, ev.skillId) : ASSIST_SKILL_INFO[ev.heroId].name, 'shield');
    if (ev.heroId === 'vanlong') {
      sfx.boom();
      for (const p of ev.targets) {
        this.fx.sheetBurst(HERO_VFX_KEYS.vanlongLightning, 16, 32, p.x, p.y + 6, 210, { ground: true });
      }
    } else if (ev.heroId === 'lubu') {
      sfx.whoosh();
      this.fx.travelingSheetWave(HERO_VFX_KEYS.lubuCrescent, 15, 22, ev.x + ev.facing * 48, ev.y - 68, ev.x + ev.facing * 380, 220, ev.facing, {
        blend: Phaser.BlendModes.SCREEN,
      });
    } else if (ev.heroId === 'chucuoi') {
      sfx.whoosh();
      this.fx.travelingSheetWave(HERO_VFX_KEYS.chucuoiCrescent, 15, 22, ev.x + ev.facing * 46, ev.y - 66, ev.x + ev.facing * 370, 225, ev.facing, {
        blend: Phaser.BlendModes.SCREEN,
      });
    } else if (ev.heroId === 'diepham') {
      sfx.boom();
      const cx = ev.x + ev.facing * 175;
      this.fx.sheetBurst(HERO_VFX_KEYS.diephamWheel, 16, 22, cx, ev.y - 38, 250, { blend: Phaser.BlendModes.SCREEN });
      this.fx.groundRing(cx, ev.y + 2, 1.8, 0xffc23a, 0, 0.85);
    } else if (ev.heroId === 'wukong') {
      sfx.whoosh();
      this.fx.whirl(ev.x, ev.y + 2, 1.25);
    } else {
      sfx.ultimate();
      this.fx.fistWave(ev.x, ev.y - 64, ev.facing, 420, ev.y, 0.95);
    }
  }
  private playUltimate(ev: Extract<AllyVisualEvent, { type: 'assist' }>): void {
    const name = allyKitSkillName(ev.heroId, ev.skillId!);
    const main = ev.targets[0] ?? { x: ev.x + ev.facing * 160, y: ev.y };
    this.fx.banner(ev.x, ev.y - 170, name);
    this.fx.groundRing(ev.x, ev.y + 2, 2.2, 0xffd36b, 0, 0.9);
    shakeScreen(this.scene, SHAKE_PX.medium, 200);
    switch (ev.heroId) {
      case 'kael':
        sfx.roar();
        this.fx.fistWave(ev.x, ev.y - 70, ev.facing, 470, ev.y, 1.15);
        break;
      case 'wukong':
        sfx.roar();
        this.fx.goldSmoke(ev.x, ev.y, 1.2);
        this.fx.whirl(ev.x, ev.y + 2, 1.8);
        break;
      case 'lubu':
        sfx.boom();
        this.fx.sheetBurst(HERO_VFX_KEYS.lubuUltimate, 15, 20, main.x, main.y + 12, 330, { blend: Phaser.BlendModes.SCREEN });
        break;
      case 'chucuoi':
        sfx.shield(true);
        this.fx.sheetBurst(HERO_VFX_KEYS.chucuoiAscension, 15, 14, ev.x, ev.y + 22, 380, { blend: Phaser.BlendModes.SCREEN });
        break;
      case 'diepham':
        sfx.roar();
        this.fx.sheetBurst(HERO_VFX_KEYS.diephamAwaken, 16, 15, ev.x, ev.y + 20, 400, { blend: Phaser.BlendModes.SCREEN });
        break;
      case 'vanlong':
        sfx.boom();
        this.fx.sheetBurst(HERO_VFX_KEYS.vanlongStorm, 16, 30, ev.x, ev.y + 8, 260, { ground: true });
        for (const p of ev.targets.slice(0, 8)) this.fx.sheetBurst(HERO_VFX_KEYS.vanlongLightning, 16, 32, p.x, p.y + 6, 210, { ground: true });
        break;
      default:
        sfx.ultimate();
    }
  }
}
