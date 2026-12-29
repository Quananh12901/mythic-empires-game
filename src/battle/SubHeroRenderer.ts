import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { allyKitSkillName } from '../config/allyKit';
import { CHUCUOI_TUNING } from '../config/chucuoi';
import { DIEPHAM_TUNING } from '../config/diepham';
import { DUONGTIEN_TUNING, giantSize, isChop, isGiant, isYang, type GiantForm } from '../config/duongtien';
import { formKey, HEROES, heroTierOf, SKILL_TUNING, type HeroId } from '../config/heroes';
import { LUBU_TUNING } from '../config/lubu';
import { MEGUMI_CHANNEL_POSE } from '../config/megumi';
import { NGUU_TUNING } from '../config/nguumavuong';
import { NHAITI_TUNING } from '../config/nhaiti';
import { triSheetScale, triSkillHero } from '../config/triSkillHeroes';
import { WUKONG_TUNING } from '../config/wukong';
import { actionPose, type ActionPose } from '../heroes/actions';
import { restPose } from '../heroes/combo';
import { godFistBeats } from '../heroes/dragonMoves';
import { frameMeta, poseFrame, texKey } from '../heroes/kaelArt';
import { cloudFlight, cloudPlan, wukongFrameFor, type CloudPlan, type WukongState } from '../heroes/wukongArt';
import { formatNumber } from '../utils/format';
import type { AllyHeroUnit, AllyVisualEvent } from './BattleSim';
import type { FightFx } from './FightFx';
import { HeroSheetRig, isSheetHero, type SheetHeroAnim } from './HeroSheetRig';
import { heroVfx, type HeroBody } from './heroes/heroVfx';
import { eyeOf } from './heroes/kael/forms';
import * as kaelVfx from './heroes/kael/vfx';
import * as vanlongVfx from './heroes/vanlong/vfx';
import { KaelRig } from './KaelRig';
import { WukongRig } from './WukongRig';
import { SHAKE_PX, shakeScreen } from './screenShake';
import { at, clamp01, softly } from './vfx/kit';

interface SubRigEntry {
  heroId: HeroId;
  kael?: KaelRig;
  wk?: WukongRig;
  sh?: HeroSheetRig;
  state: string;
  since: number;
  /** Chiêu đang ra: mốc bắt đầu, chỗ đứng lúc bắt đầu và lộ trình mây của Ngộ Không. */
  castAt: number;
  fromX: number;
  fromY: number;
  plan: CloudPlan | null;
  /** Chỗ đang vẽ và chiều cao trên màn. */
  x: number;
  y: number;
  h: number;
  /** Lần cuối vẽ, để tính quãng thời gian giữa hai khung. */
  seenAt: number;
  /** Dương Tiễn đang ở dạng Pháp Tướng, và nhát đang vung là cú bổ. */
  giant: boolean;
  chop: boolean;
}

/** Khoảng thời gian lướt trong chiêu (ms từ lúc bắt đầu). Mô phỏng dời Phó tướng ngay lúc ra chiêu, hình thì lướt theo đúng nhịp này. */
function dashSpan(u: AllyHeroUnit, plan: CloudPlan | null): readonly [number, number] | null {
  if (!u.castSkill?.dash) return null;
  if (plan) return [plan.takeoff, plan.takeoff + plan.ride];
  if (u.heroId === 'kael') {
    const b = godFistBeats();
    return [b.dash, b.contact];
  }
  if (u.heroId === 'nhaiti') {
    const { anhtap, tatbao } = NHAITI_TUNING;
    return u.actionKind === 'skill3' ? [tatbao.leapStart, tatbao.leapEnd] : [anhtap.vanishAt, anhtap.appearAt];
  }
  if (u.heroId === 'duongtien') return [DUONGTIEN_TUNING.hoaung.riseAt, DUONGTIEN_TUNING.hoaung.hitAt];
  const t = u.heroId === 'lubu' ? LUBU_TUNING.xichtho : u.heroId === 'chucuoi' ? CHUCUOI_TUNING.nguyetanh : u.heroId === 'diepham' ? DIEPHAM_TUNING.hanhtubi : u.heroId === 'nguumavuong' ? NGUU_TUNING.manngu : null;
  return t && [t.dashStart, t.dashEnd];
}

/** Tên động tác mà bộ hiệu ứng của tướng (heroes/<tướng>/vfx.ts) nhận ở sân nhìn từ xa. Đòn thường vẽ lúc trúng. */
export function castName(u: Pick<AllyHeroUnit, 'heroId' | 'actionKind' | 'dragon' | 'castSkill'> & GiantForm): string | null {
  const ak = u.actionKind;
  if (!ak || ak === 'basic') return null;
  if (u.heroId === 'kael') {
    if (ak === 'transform') return 'transform';
    if (ak === 'skill1') return u.dragon ? 'rampage' : 'combo';
    if (ak === 'skill2') return 'upper';
    return u.dragon ? 'godfist' : 'ultimate';
  }
  if (u.heroId === 'wukong') return ak === 'skill1' ? 'cloud' : ak === 'skill3' ? 'havoc' : 'spin';
  if (u.castSkill?.summon === 'channel') return 'channel';
  if (isGiant(u) && ak.startsWith('skill')) return ak.replace('skill', 'saint');
  return ak === 'assist' || ak === 'transform' ? 'skill2' : ak;
}

/**
 * Bộ dựng hình và hiệu ứng dùng chung cho các Phó tướng (ô 2–5 đội hình)
 * trong cả Đấu trường (ArenaScene) lẫn các trận trên sân làng (AssaultScene).
 */
export class SubHeroRenderer {
  private rigs = new Map<number, SubRigEntry>();
  /** Chiêu gần nhất của từng tướng: sự kiện trúng đòn không ghi mã chiêu. */
  private skills = new Map<number, { id: string; many: boolean }>();

  /** Đánh một boss cao gấp mấy lần người: điểm trúng đòn được nâng lên chừng này px, và chỉ tuyệt chiêu mới hiện tên. */
  giantFoe: (() => number) | null = null;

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
    this.skills.clear();
  }

  destroy(): void {
    this.reset();
  }

  update(units: readonly AllyHeroUnit[], events: readonly AllyVisualEvent[], bars: Phaser.GameObjects.Graphics | null, t: number, showBars = true): void {
    for (const u of units) {
      const sk = u.castSkill;
      if (sk && u.actionKind !== 'basic') this.skills.set(u.id, { id: sk.skillId, many: !!sk.hits });
    }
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
          castAt: -1,
          fromX: u.x,
          fromY: u.y,
          plan: null,
          x: u.x,
          y: u.y,
          h: 110,
          seenAt: t,
          giant: false,
          chop: false,
        };
        this.rigs.set(u.id, entry);
      }

      const fade = u.alive ? 1 : Math.max(0, 1 - (t - u.deadAt) / 650);
      const acting = u.alive && u.actionKind !== null && t >= u.actionStart && t < u.actionEnd;
      const hurtAge = t - u.hurtAt;
      const tier = heroTierOf(u.level, HEROES[u.heroId]);
      let top = 100;
      const fresh = acting && u.actionStart !== entry.castAt;
      if (fresh) {
        const dash = !!u.castSkill?.dash;
        entry.castAt = u.actionStart;
        entry.fromX = dash ? entry.x : u.x;
        entry.fromY = dash ? entry.y : u.y;
        entry.plan = castName(u) === 'cloud' ? cloudPlan(Math.hypot(u.x - entry.fromX, u.y - entry.fromY)) : null;
      }
      const span = acting ? dashSpan(u, entry.plan) : null;
      const go = span ? clamp01((t - u.actionStart - span[0]) / (span[1] - span[0])) : 1;
      const x = entry.fromX + (u.x - entry.fromX) * go, y = entry.fromY + (u.y - entry.fromY) * go;
      entry.x = span ? x : u.x;
      entry.y = span ? y : u.y;
      let body: HeroBody | undefined;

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
          depthY: entry.y,
          form: asDragon ? 'dragon' : formKey(tier),
          pose,
          x: entry.x,
          y: entry.y,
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
        body = entry.kael.body;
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
        const lift = entry.plan && st === 'cloud' ? cloudFlight(entry.plan, t - entry.since).lift : 0;
        entry.wk.update({
          pose: st,
          frame: wukongFrameFor(st, t - entry.since, st === 'cloud' ? entry.plan ?? undefined : undefined),
          elapsed: t - entry.since,
          duration: u.actionEnd - u.actionStart,
          lift,
          tier,
          x: entry.x,
          y: entry.y,
          facing: u.facing,
          scale: wkScale,
          alpha: fade,
          hurt: hurtAge < 120 ? 1 - hurtAge / 120 : 0,
          time: t,
          depthY: entry.y,
        });
        entry.wk.setVisible(fade > 0.01);
        top = entry.wk.height(wkScale) + lift;
        body = entry.wk.body;
      } else if (entry.sh) {
        const ak = u.actionKind;
        const form = isGiant(u);
        const anim: SheetHeroAnim = acting
          ? ak === 'assist' || ak === 'skill2'
            ? form ? 'saint2' : 'skill2'
            : ak === 'skill1'
              ? form ? 'saint1' : 'skill1'
              : ak === 'skill3'
                ? form ? 'saint3' : 'skill3'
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
        const sc = triSheetScale(u.heroId, scaleCfg, u.level) * 0.94 * giantSize(u, t);
        const tri = triSkillHero(u.heroId);
        const lift = anim.startsWith('skill') ? tri?.lift?.(anim, t - entry.since, u.swings) ?? 0 : 0;
        entry.sh.update({
          lift,
          tier,
          anim,
          elapsedMs: channel ? MEGUMI_CHANNEL_POSE : t - entry.since,
          durationMs: channel ? 1 : Math.max(300, u.actionEnd - u.actionStart),
          x: entry.x,
          y: entry.y,
          facing: u.facing,
          scale: sc,
          alpha: fade * (tri?.fade?.(anim, t - entry.since, false) ?? 1),
          hurt: hurtAge < 120 ? 1 - hurtAge / 120 : 0,
          comboStep: (form ? u.swings + 2 : u.swings) % 3,
          saint: form,
          time: t,
          depthY: entry.y,
        });
        entry.sh.setVisible(fade > 0.01);
        top = entry.sh.height(sc) + lift;
        body = entry.sh.body;
      }

      entry.h = Math.max(40, top - (entry.sh || entry.wk ? Math.max(0, entry.y - (body?.y ?? entry.y)) : 0));
      if (body && u.alive) {
        const dt = t - entry.seenAt;
        if (dt > 0 && dt < 200) heroVfx(u.heroId).frame?.(this.fx, { body, groundY: entry.y, h: entry.h, t, dt, giant: isGiant(u), yang: isYang(u, t) });
        if (fresh) this.startCast(u, entry, body);
        if (isGiant(u) !== entry.giant) {
          entry.giant = isGiant(u);
          softly(this.fx, true, () => heroVfx(u.heroId).cue?.(this.fx, {
            cue: 'giant', arena: false, x: entry.x, y: entry.y, toX: entry.x, toY: entry.y, n: entry.giant ? 1 : 0, ms: Math.max(0, (u.giantUntil ?? 0) - t), facing: u.facing, h: entry.h, body,
          }));
        }
      }
      entry.seenAt = t;
      entry.chop = isGiant(u) && isChop(u.swings);

      if (bars && showBars && u.alive) {
        const bw = 54;
        const bx = entry.x - bw / 2;
        const by = entry.y - top - 14;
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

  /** Mở đầu chiêu: hình của chính tướng đó, tên chiêu và tiếng. Phần trúng đòn vẽ ở `playEvent`. */
  private startCast(u: AllyHeroUnit, e: SubRigEntry, body: HeroBody): void {
    const action = castName(u);
    if (!action) return;
    const { fx } = this, f = u.facing, h = e.h, x = e.fromX, y = e.fromY;
    const toX = u.castSkill?.dash && action !== 'godfist' ? u.x : u.aimX ?? u.x + f * 160;
    const toY = u.castSkill?.dash && action !== 'godfist' ? u.y : u.aimY ?? u.y;
    softly(fx, true, () => {
      heroVfx(u.heroId).cast?.(fx, { action, arena: false, aimed: true, x, y, facing: f, toX, toY, h, body });
      if (action === 'godfist') this.godFist(u, e, body);
    });
    if (action === 'transform') return; // tên và tiếng theo sự kiện transform
    const grand = u.actionKind === 'skill3';
    const name = u.castSkill && allyKitSkillName(u.heroId, u.castSkill.skillId);
    if (name && action !== 'godfist' && (grand || !this.giantFoe)) {
      this.label(x, y - h - 26, name, grand);
    }
    if (action === 'godfist') sfx.rumble();
    else if (grand || action === 'rampage') sfx.roar();
    else sfx.whoosh();
  }

  /** Long Thần Nhất Quyền của Phó tướng: đủ năm nhịp như tướng chính nhưng không ngưng thời gian và không phủ tối cả sân. */
  private godFist(u: AllyHeroUnit, e: SubRigEntry, body: HeroBody): void {
    const { fx } = this, f = u.facing, h = e.h, b = godFistBeats(), start = u.actionStart;
    // Bị choáng hoặc gục giữa chừng thì các nhịp sau không hiện.
    const beat = (ms: number, fn: () => void) => at(fx, ms, () => {
      if (body.active && u.alive && e.castAt === start && this.rigs.get(u.id) === e && !this.broken(u)) fn();
    });
    kaelVfx.godStill(fx, e.fromX, e.fromY, f, h);
    beat(b.eyes, () => kaelVfx.godEyes(fx, eyeOf(body, e.x, e.y, f, h), f, h));
    beat(b.dash, () => {
      kaelVfx.godDash(fx, body, e.x, e.y, u.x, u.y, f, h);
      sfx.whoosh();
    });
    beat(b.contact, () => {
      const key = poseFrame('dragon', 'crossR', 0);
      if (this.scene.textures.exists(texKey(key))) {
        const m = frameMeta(key), big = (h / 190) * 2.1;
        kaelVfx.godSpirit(fx, texKey(key), e.x - f * (h / 190) * 70, e.y + 8, big * f, big, (m.anchorX ?? m.w / 2) / m.w, (m.anchorY ?? m.h) / m.h, f, body.depth - 1);
      }
      kaelVfx.godFreeze(fx, e.kael?.fist() ?? { x: e.x + f * h * 0.5, y: e.y - h * 0.6 }, f, h);
      this.label(e.x, e.y - h - 26, allyKitSkillName('kael', 'longthan'), true);
    });
  }

  /** Tên chiêu của Phó tướng: chữ nhỏ trên đầu, tuyệt chiêu màu vàng. Dòng chữ lớn giữa sân để dành cho tướng đang cầm. */
  private label(x: number, y: number, name: string, grand: boolean): void {
    this.fx.number(x, y, name, 'shield', grand ? '#ffd97a' : undefined);
  }

  /** Mô phỏng Đấu trường và sân làng sửa ngay trên đối tượng tướng, nên đọc được chiêu đã bị ngắt. */
  private broken(u: AllyHeroUnit): boolean {
    return u.actionKind !== 'skill3';
  }

  private playEvent(ev: AllyVisualEvent): void {
    const { fx } = this;
    if (ev.type === 'heal') {
      fx.groundRing(ev.x, ev.y + 2, 1.0, 0x4fd1c5, 0, 0.8);
      fx.number(ev.x, ev.y - 115, `+${formatNumber(ev.amount)}`, 'heal');
      return;
    }
    if (ev.type === 'transform') {
      sfx.roar();
      this.label(ev.x, ev.y - 170, allyKitSkillName('kael', 'longhoa'), true);
      return;
    }
    if (ev.type === 'parry') {
      fx.number(ev.x, ev.y - 150, 'Gạt đòn', 'shield');
      return;
    }
    if (ev.type === 'hit') this.playHit(ev);
    else this.playImpact(ev);
  }

  private playHit(ev: Extract<AllyVisualEvent, { type: 'hit' }>): void {
    const { fx } = this, e = this.rigs.get(ev.allyId), h = e?.h ?? 110, skill = ev.isAssist ? this.skills.get(ev.allyId) : undefined;
    const facing = ev.fromX <= ev.x ? 1 : -1;
    const up = this.giantFoe?.() ?? 0;
    softly(fx, true, () => {
      const dragon = ev.heroId === 'kael' && !!e?.kael?.body.texture.key.startsWith('kael-dragon');
      fx.quiet = !!heroVfx(ev.heroId).hit?.(fx, {
        kind: ev.isAssist ? 'strike' : e?.giant ? (e.chop ? 'giantChop' : 'giantBasic') : dragon ? 'dragonBasic' : 'basic', arena: false,
        x: ev.x, y: ev.y - 52 - up, groundY: ev.y, facing, h, targetH: h * 0.8, crit: false, killed: false, from: { x: ev.fromX, y: ev.fromY },
      });
      if (ev.heroId === 'vanlong') {
        if (!ev.isAssist) vanlongVfx.fieldJet(fx, e?.x ?? ev.fromX, e?.y ?? ev.fromY, ev.x, ev.y, facing, h);
        else if (skill?.id === 'longchau') vanlongVfx.chainBolt(fx, ev.x, ev.y - h * 0.32, ev.y);
        else if (skill?.id === 'cuuthienloivu') vanlongVfx.stormStrike(fx, ev.x, ev.y);
      }
    });
    // Chiêu nhiều nhịp gộp thành một dòng tổng ở mỗi đích, để số không phủ kín sân.
    if (up && ev.damage <= 0) {
      // Khiên của boss chặn hết: phần nhìn của trận Săn boss hiện tổng riêng.
    } else if (skill?.many) fx.burstTotal(`${ev.allyId}:${Math.round(ev.x / 40)}:${Math.round(ev.y / 30)}`, ev.x, ev.y - 96 - up, ev.damage);
    else fx.number(ev.x, ev.y - 88 - up, formatNumber(ev.damage), ev.isAssist ? 'big' : 'normal', ev.isAssist ? '#7ff5e6' : undefined);
    fx.spark(ev.x, ev.y - 52 - up, facing > 0 ? 'L' : 'R', ev.isAssist ? 1.15 : 0.75, facing);
    fx.quiet = false;
  }

  /** Chiêu chạm đích lần đầu: phần hình phóng ra từ tay tướng, tiếng nổ và rung. */
  private playImpact(ev: Extract<AllyVisualEvent, { type: 'assist' }>): void {
    const { fx } = this, e = this.rigs.get(ev.allyId), h = e?.h ?? 110, f = ev.facing, x = e?.x ?? ev.x, y = e?.y ?? ev.y;
    if (ev.heroId === 'megumi') return;
    if (ev.heroId === 'kael') {
      const fist = e?.kael?.fist() ?? { x: x + f * h * 0.5, y: y - h * 0.6 };
      softly(fx, true, () => {
        if (ev.skillId === 'longthan') kaelVfx.godBurst(fx, fist, f, SKILL_TUNING.longthan.waveLength, y, h);
        else if (ev.skillId === 'thienlong') kaelVfx.skyDragon(fx, fist, f, 470, y, h, (e?.kael?.body.depth ?? y) - 0.2);
        else if (ev.skillId === 'longlan') kaelVfx.heavy(fx, fist.x, fist.y, y, f, h);
      });
    }
    if (ev.slot !== 3) {
      if (ev.skillId === 'lucdao' || ev.skillId === 'longchau' || ev.skillId === 'longlan') sfx.boom();
      return;
    }
    if (ev.heroId === 'kael') sfx.ultimate();
    if (ev.heroId !== 'chucuoi') sfx.boom();
    shakeScreen(this.scene, SHAKE_PX.medium, 200);
  }
}
