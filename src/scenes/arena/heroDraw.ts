/** Vẽ tướng trên sân Đấu trường: Kael, Ngộ Không và các tướng vẽ bằng tấm hình (Lữ Bố, Chú Cuội, Diệp Phàm, Vân Long, Megumi, các tướng một bộ tranh). */
import type { ArenaScene } from '../ArenaScene';
import { triSheetScale, triSkillHero } from '../../config/triSkillHeroes';
import { ARENA, BattleSim, type Unit } from '../../battle/BattleSim';
import { type PerformCtx } from '../../battle/HeroPerformer';
import { type SheetHeroAnim, type SheetHeroId } from '../../battle/HeroSheetRig';
import { shikiHeight } from '../../battle/ShikigamiRenderer';
import { MEGUMI_CHANNEL_POSE } from '../../config/megumi';
import { wukongCues, type WkPerformCtx } from '../../battle/WukongPerformer';
import { WukongRig } from '../../battle/WukongRig';
import { chucuoiAscendLift } from '../../config/chucuoi';
import { hangngaLift } from '../../config/hangnga';
import { DIEPHAM_TUNING, diephamLeapLift, diephamStompLift } from '../../config/diepham';
import { hoaungLift, isYang } from '../../config/duongtien';
import { giantSize, isGiant } from '../../config/giant';
import { formKey, HEROES, heroTierOf, SKILL_TUNING } from '../../config/heroes';
import { avatarFists } from '../../config/kael';
import { lubuLeapLift } from '../../config/lubu';
import { stepStart, WUKONG_ANIMS, WUKONG_TUNING } from '../../config/wukong';
import { heroVfx } from '../../battle/heroes/heroVfx';
import { aloftDepth } from '../../battle/heroes/kael/formVfx';
import { dismissPuff } from '../../battle/heroes/wukong/vfx';
import { cloudFlight, wukongFrameFor, type WukongState } from '../../heroes/wukongArt';
import { actionCues, actionPose, cuesBetween, type HeroActionKind } from '../../heroes/actions';
import { avatarLift } from '../../heroes/bloodMoves';
import { restPose } from '../../heroes/combo';
import { frameMeta, poseFrame, type FormKey } from '../../heroes/kaelArt';
import {
  WK_STATES,
  WK_FADE_MS,
  BASE,
  CINE_HERO_DEPTH,
  PARRY_SNAP_MS,
  PARRY_MS,
  COUNTER_SHOW_MS,
  SLIP_FRAMES,
  SLIP_SHIFT,
  COUNTER_FRAMES,
} from './shared';

export function heroLook(scene: ArenaScene, sim: BattleSim): { form: FormKey; scale: number; aura: boolean } {
  const h = sim.hero;
  const tierForm = formKey(heroTierOf(h.level));
  if (h.action?.kind === 'transform') {
    const p = actionPose('transform', scene.vis - h.action.start);
    return { form: p.swapped ? 'dragon' : tierForm, scale: 1 + (SKILL_TUNING.longhoa.scale - 1) * (p.grow ?? 0), aura: !!p.swapped };
  }
  if (h.dragon) return { form: 'dragon', scale: h.scale, aura: true };
  return { form: tierForm, scale: 1, aura: false };
}

/** Động tác của trận ứng với tư thế nào của Kael. */
const KAEL_POSE: Partial<Record<NonNullable<Unit['action']>['kind'], HeroActionKind>> = {
  basic: 'basic',
  combo: 'combo',
  ultimate: 'ultimate',
  transform: 'transform',
  storm: 'storm',
  dragonRampage: 'rampage',
  dragonChase: 'chase',
  dragonAvatar: 'avatar',
};
/** Đang ra những chiêu này thì không đổi sang dáng lách và phản đòn. */
const WHOLE: ReadonlySet<HeroActionKind> = new Set(['chase', 'transform', 'avatar']);

export function drawHero(scene: ArenaScene, sim: BattleSim, dtVis: number): { frozen: boolean; ctx: PerformCtx } {
  const h = sim.hero;
  const look = heroLook(scene, sim);
  const a = h.action;
  let kind: HeroActionKind = h.moving ? 'run' : 'idle';
  let t = 0;
  if (a && h.alive && scene.vis < a.end + (sim.ended ? 0 : 1)) {
    kind = a.variant === 'upper' ? 'upper' : KAEL_POSE[a.kind] ?? 'idle';
    t = scene.vis - a.start;
  }
  let pose = kind === 'idle' || kind === 'run' ? restPose() : actionPose(kind, t, a?.hand, avatarFists(h));
  const lift = kind === 'avatar' ? avatarLift(t, scene.heroRig.height(look.scale)) : 0;
  // Long Bộ Tá Lực né kiểu boxer: giật vào thế slip (ra ngoài, vào trong, cúi luồn, luân phiên), giữ thế,
  // rồi đấm phản. Đang Loạn Vũ thì giữ khung đấm loạn, chỉ cộng nhịp lắc người.
  let heroFrame: string | undefined;
  const parryAge = scene.vis - scene.parryAt;
  const counterAge = scene.vis - scene.counterAt;
  if (h.dragon && h.alive && !WHOLE.has(kind)) {
    const own = kind !== 'rampage';
    if (counterAge >= 0 && counterAge < COUNTER_SHOW_MS && own) {
      heroFrame = COUNTER_FRAMES[scene.counterSide];
      const k = Math.sin((counterAge / COUNTER_SHOW_MS) * Math.PI);
      pose = { ...restPose(), phase: 'basic', a: 'crossR', b: 'crossR', ext: 1, hand: 'R', lunge: 18 * k };
    } else if (parryAge >= 0 && parryAge < PARRY_MS) {
      // vào thế gắt (ease out), giữ, 25% cuối thả về
      const inK = Math.min(1, parryAge / PARRY_SNAP_MS);
      const outK = parryAge > PARRY_MS * 0.75 ? 1 - (parryAge - PARRY_MS * 0.75) / (PARRY_MS * 0.25) : 1;
      const k = (1 - Math.pow(1 - inK, 3)) * outK;
      const shift = SLIP_SHIFT[scene.parrySide] * k;
      if (own) {
        heroFrame = k > 0.3 ? SLIP_FRAMES[scene.parrySide] : 'dragon_punch3';
        pose = { ...restPose(), phase: 'basic', lunge: shift };
      } else pose = { ...pose, lunge: pose.lunge + shift, lean: pose.lean + 0.06 * k * (scene.parrySide === 0 ? -1 : 1) };
    }
  }
  const hurtAge = scene.vis - h.hurtAt;
  // Đang ra đòn: vẽ tướng trên các đối thủ đứng sát, để tay đấm luôn rõ.
  let depthY = h.y;
  if (kind !== 'idle' && kind !== 'run')
    for (const e of sim.enemies()) if (e.alive && Math.abs(e.x - h.x) < 170 * look.scale) depthY = Math.max(depthY, e.y + 0.5);
  if (lift > 0) depthY = aloftDepth(scene.fx);
  scene.heroRig.update({
    depthY,
    form: look.form,
    pose,
    frame: heroFrame,
    x: h.x,
    y: h.y,
    lift,
    facing: h.facing,
    scale: look.scale,
    time: scene.vis,
    moving: h.moving && !a,
    hurt: hurtAge < 120 ? 0.4 * (1 - hurtAge / 120) : 0,
    shield: h.shield > 0 ? 1 : 0,
    dragonAura: look.aura,
    // Cuồng Bạo (Dã Long Huyết): quầng huyết khí đập mạnh như đủ tầng.
    blood: h.frenzy ? 1 : h.passiveStacks / SKILL_TUNING.huyetmach.maxStacks,
    tint: h.frenzy ? 0xffc8b8 : undefined,
    alpha: h.alive ? 1 : Math.max(0, 1 - (scene.vis - (scene.deadAt.get(h.id) ?? scene.vis)) / 900),
  });
  const target = a?.targetId ? sim.unit(a.targetId) : null;
  const size = BASE * look.scale;
  const ctx: PerformCtx = {
    rig: scene.heroRig,
    fx: scene.fx,
    form: look.form,
    facing: h.facing,
    size,
    x: h.x,
    y: h.y,
    target: target ? { x: target.x, y: target.y - 100 * BASE, groundY: target.y } : null,
  };
  // mốc hiển thị không gây sát thương: vệt gió, tụ lực, dư chấn, gầm, rồng lao
  if (a && kind !== 'idle' && kind !== 'run') {
    if (a.token !== scene.actionToken) {
      scene.actionToken = a.token;
      scene.lastCueT = -1;
    }
    for (const c of cuesBetween(actionCues(kind, a.hand), scene.lastCueT, Math.min(t, a.end - a.start))) {
      if (c.type === 'hit' || c.type === 'impact') continue;
      if (sim.ended && c.type !== 'aftershock') continue;
      scene.perf.cue(c, ctx);
    }
    scene.lastCueT = Math.max(scene.lastCueT, t);
  }
  if (pose.glow > 0.05) {
    const f = poseFrame(look.form, 'charge', 0);
    const m = frameMeta(f);
    if (m.glowX !== undefined && m.glowY !== undefined) {
      const gp = scene.heroRig.framePoint(f, m.glowX, m.glowY);
      if (gp) scene.fx.gather(gp.x, gp.y, pose.glow, dtVis);
    }
  }
  if (look.aura) {
    scene.fx.scales(h.x, h.y - lift, 190 * size, dtVis);
    if (h.moving && Math.random() < dtVis * 0.012) scene.fx.dust(h.x - h.facing * 20, h.y, 1, 1, h.facing);
  }
  return { frozen: pose.frozen, ctx };
}

export function wkScale(): number {
  return WUKONG_TUNING.scale.arena;
}

/** Bối cảnh hiệu ứng cho một đơn vị phe Ngộ Không. */
export function wkCtx(scene: ArenaScene, sim: BattleSim, u: Unit): WkPerformCtx {
  const v = scene.cameras.main.worldView;
  const target = u.action?.targetId ? sim.unit(u.action.targetId) : null;
  return {
    fx: scene.fx,
    x: u.x,
    y: u.y,
    facing: u.facing,
    scale: wkScale(),
    target: target ? { x: target.x, groundY: target.y } : null,
    view: { left: v.x, right: v.x + v.width, centerX: v.centerX, top: v.y + Math.min(140, v.height * 0.22), groundY: (ARENA.floorTop + ARENA.floorBottom) / 2 },
    foes: sim.enemies().filter((e) => e.alive).map((e) => ({ x: e.x, y: e.y })),
    artH: 205 * wkScale(),
  };
}

/** Chỗ đứng vẽ của phân thân quanh địch (lệch so với địch, x tính theo phía bản thể đứng). */
const WK_CLONE_SLOTS = [[-118, -4], [138, -40], [-84, 48], [-74, -52], [122, 48]] as const;
/** Độ lệch đang vẽ của từng phân thân, đuổi dần theo chỗ đứng. */
const wkCloneShift = new WeakMap<WukongRig, { x: number; y: number }>();

/**
 * Trong mô phỏng các phân thân dồn về cùng một điểm. Chỉ ở phần vẽ, toả chúng ra vây quanh địch để thấy rõ từng con.
 * `owner`: người thả, phân thân ưu tiên đứng sang phía người đó. Trả về vị trí vẽ, hướng mặt và cờ còn đang chạy tới chỗ.
 */
function spreadClone(sim: BattleSim, u: Unit, owner: { x: number }, rig: WukongRig, dtVis: number): { x: number; y: number; facing: 1 | -1; going: boolean } {
  const cur = wkCloneShift.get(rig) ?? { x: 0, y: 0 };
  wkCloneShift.set(rig, cur);
  let foe: Unit | null = null, best = 240;
  for (const e of sim.enemies()) {
    const d = e.alive ? Math.hypot(e.x - u.x, (e.y - u.y) * 2) : Infinity;
    if (d < best) { best = d; foe = e; }
  }
  let tx = 0, ty = 0;
  if (foe) {
    // Càng gần địch càng toả hẳn ra; địch bị đẩy lùi thì phân thân vẫn giữ vòng vây khi chạy theo.
    const near = Math.min(1, (240 - best) / 80);
    const slot = WK_CLONE_SLOTS[sim.units.filter((o) => o.ownerId === u.ownerId && o.id < u.id && o.alive).length % WK_CLONE_SLOTS.length];
    const side = owner.x < foe.x ? -1 : 1;
    tx = Math.min(ARENA.width - 40, Math.max(40, foe.x + side * slot[0])) - u.x;
    tx *= near;
    ty = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, foe.y + slot[1])) - u.y;
    ty *= near;
  }
  const k = 1 - Math.exp(-Math.max(0, dtVis) / 130);
  cur.x += (tx - cur.x) * k;
  cur.y += (ty - cur.y) * k;
  const x = u.x + cur.x;
  return { x, y: u.y + cur.y, facing: foe && Math.abs(foe.x - x) > 6 ? (foe.x < x ? -1 : 1) : u.facing, going: Math.hypot(tx - cur.x, ty - cur.y) > 14 };
}

/** Thất Thập Nhị Biến: thân bật khỏi đất và quay mặt liên tục trong lúc hoá lốc. */
function spinPose(t: number, facing: 1 | -1): { lift: number; facing: 1 | -1 } {
  const from = stepStart(WUKONG_ANIMS.spin, 1), whirl = stepStart(WUKONG_ANIMS.spin, 2), slam = WUKONG_TUNING.bienhoa.slamAt;
  if (t < from || t > slam) return { lift: 0, facing };
  const up = Math.min(1, (t - from) / 160), down = Math.min(1, Math.max(0, (slam - t) / 70));
  const flip = t >= whirl && t < slam - 40 && Math.floor((t - whirl) / 70) % 2 === 1;
  return { lift: 26 * Math.sin((up * Math.PI) / 2) * down, facing: flip ? (-facing as 1 | -1) : facing };
}

/** Vẽ Ngộ Không và các phân thân. Mỗi đơn vị một lớp hình đặc, khung chọn theo nhịp trong config/wukong.ts. */
export function drawWukong(scene: ArenaScene, sim: BattleSim, dtVis: number): { frozen: boolean; ctx: PerformCtx | null } {
  // Chỉ Ngộ Không của tướng đang vẽ và phân thân của nó (hai phe có thể cùng là Ngộ Không). Phân thân dùng cùng bộ tranh với bản thể.
  for (const u of sim.units) if (u === sim.hero || u.ownerId === sim.hero.id) drawMonkey(scene, sim, u, sim.hero, heroTierOf(scene.level), dtVis);
  return { frozen: false, ctx: null };
}

/** Phân thân do Phó tướng Ngộ Không gọi ra. Người thả vừa đổi chỗ với tướng khác thì phân thân cũ vẫn tan dần ở đây. */
export function drawSubClones(scene: ArenaScene, sim: BattleSim, dtVis: number): void {
  for (const owner of sim.allyHeroes) {
    for (const u of sim.units) if (u.ownerId === owner.id && u.look === 'wukongClone') drawMonkey(scene, sim, u, owner, heroTierOf(u.level, HEROES.wukong), dtVis);
  }
}

function drawMonkey(scene: ArenaScene, sim: BattleSim, u: Unit, owner: { x: number; y: number }, tier: number, dtVis: number): void {
  const scale = wkScale();
  const isClone = u.ownerId !== null;
  // phân thân tan khi hết giờ hoặc khi trận kết thúc: nổ cụm mây, rơi vài sợi lông rồi mờ dần
  if (isClone && (!u.alive || sim.ended) && !scene.wkGone.has(u.id)) {
    scene.wkGone.set(u.id, scene.vis);
    const old = scene.wkRigs.get(u.id)?.body;
    dismissPuff(scene.fx, old?.x ?? u.x, old?.y ?? u.y, 205 * scale);
  }
  const goneAt = scene.wkGone.get(u.id);
  const fade = goneAt === undefined ? 1 : Math.max(0, 1 - (scene.vis - goneAt) / WK_FADE_MS);
  let rig = scene.wkRigs.get(u.id);
  if (fade <= 0) {
    if (rig) {
      rig.destroy();
      scene.wkRigs.delete(u.id);
    }
    return;
  }
  if (!rig) {
    rig = new WukongRig(scene);
    scene.wkRigs.set(u.id, rig);
  }
  const a = u.action;
  let state: WukongState = u.moving ? 'run' : 'idle';
  let t = 0;
  if (a && (u.alive || isClone) && WK_STATES.includes(a.kind as WukongState) && scene.vis < a.end + (sim.ended ? 0 : 1)) {
    state = a.kind as WukongState;
    t = scene.vis - a.start;
  } else {
    const st = scene.wkState.get(u.id);
    if (!st || st.state !== state) scene.wkState.set(u.id, { state, since: scene.vis });
    t = scene.vis - (scene.wkState.get(u.id)?.since ?? scene.vis);
  }
  if (a && state === a.kind) scene.wkState.set(u.id, { state, since: scene.vis });
  const plan = state === 'cloud' ? a?.cloud?.plan : undefined;
  const spin = state === 'spin' && !scene.fx.reduced ? spinPose(t, u.facing) : null;
  const lift = plan ? cloudFlight(plan, t).lift : spin?.lift ?? 0;
  const at = isClone ? spreadClone(sim, u, owner, rig, dtVis) : { x: u.x, y: u.y, facing: spin?.facing ?? u.facing, going: false };
  if (at.going && state === 'idle') state = 'run';
  let depthY = at.y;
  if (!isClone && state !== 'idle' && state !== 'run')
    for (const e of sim.enemies()) if (e.alive && Math.abs(e.x - u.x) < 170) depthY = Math.max(depthY, e.y + 0.5);
  const hurtAge = scene.vis - u.hurtAt;
  const heroDead = !isClone && !u.alive;
  rig.update({
    frame: wukongFrameFor(state, t, plan),
    pose: state, elapsed: t, duration: a ? a.end - a.start : undefined,
    tier,
    x: at.x,
    y: at.y,
    facing: at.facing,
    scale,
    lift,
    alpha: (heroDead ? Math.max(0, 1 - (scene.vis - (scene.deadAt.get(u.id) ?? scene.vis)) / 900) : 1) * (isClone ? (at.y < owner.y - 12 ? 1.25 : 1.75) : 1) * fade, // rig nhân 0,55 cho phân thân: bù lại để hiện gần đặc, con đứng sau mờ hơn
    hurt: !isClone && hurtAge < 120 ? 1 - hurtAge / 120 : 0,
    tint: isClone ? WUKONG_TUNING.clone.tint : undefined,
    aura: isClone ? 1 : state === 'havoc' ? 1 : 0,
    time: scene.vis + u.id * 211,
    depthY,
  });
  // mốc nghe nhìn của bản thể (phân thân không phát tiếng để trận đỡ ồn)
  if (isClone || !a || state !== a.kind || sim.ended) return;
  if (a.token !== scene.actionToken) {
    scene.actionToken = a.token;
    scene.lastCueT = -1;
  }
  const now = Math.min(t, a.end - a.start);
  for (const c of wukongCues(state, plan)) if (c.at > scene.lastCueT && c.at <= now) scene.wkPerf.cue(c, wkCtx(scene, sim, u));
  scene.lastCueT = Math.max(scene.lastCueT, now);
}

/** Hình và thanh máu cùng theo điểm neo hiển thị kể cả khi bay hoặc biến hình. */
export function heroBody(scene: ArenaScene, u: Unit) {
  return scene.heroId === 'kael' ? scene.heroRig.body
    : scene.heroId === 'wukong' ? scene.wkRigs.get(u.id)?.body : scene.sheetHeroRig?.body;
}

export function heroHeight(scene: ArenaScene, u: Unit): number {
  if (u.shiki) return shikiHeight(u);
  if (scene.heroId === 'wukong') return 205 * wkScale();
  if (scene.sheetHeroRig) {
    return scene.sheetHeroRig.body.visible ? scene.sheetHeroRig.drawnHeight : scene.sheetHeroRig.height(sheetScale(scene) * u.scale);
  }
  return scene.heroRig.height(u.scale);
}

/** Lớp hình đi theo tướng địch mỗi khung hình (kiếm quanh thân, chó săn, vành sáng). Tướng của mình thì `HeroSignature` lo. */
export function drawFoeLayer(scene: ArenaScene, sim: BattleSim, dt: number): void {
  const h = sim.hero, body = heroBody(scene, h);
  if (!h.alive || !body?.visible || scene.fx.reduced || dt <= 0 || dt >= 200) return;
  heroVfx(scene.heroId).frame?.(scene.fx, { body, groundY: h.y, h: Math.max(40, heroHeight(scene, h)), t: scene.vis, dt, stacks: h.pearl, giant: isGiant(h), yang: isYang(h, scene.vis), eaten: h.eaten, blood: h.blood });
}

/** Tỉ lệ vẽ tướng chuẩn lưới 4×3 trên sân đấu. */
export function sheetScale(scene: ArenaScene): number {
  return triSheetScale(scene.heroId, 'arena', scene.level);
}

/** Dựng hình Lữ Bố hoặc Chú Cuội theo đúng bậc tiến hóa 1..5 và chuỗi khung kỹ năng. */
export function drawSheetHero(scene: ArenaScene, sim: BattleSim, id: SheetHeroId, dtVis: number): { frozen: boolean; ctx: PerformCtx | null } {
  const rig = scene.sheetHeroRig;
  if (!rig) return { frozen: false, ctx: null };
  const h = sim.hero;
  const saint = id === 'diepham' && sim.isSaint(h);
  // Dạng Thánh Thể lớn dần trong 300ms đầu thay vì bật cỡ đột ngột.
  if (saint && scene.saintSince < 0) scene.saintSince = scene.vis;
  if (!saint) scene.saintSince = -1;
  const giant = giantSize(h, scene.vis);
  const grow = saint ? 1 + (DIEPHAM_TUNING.hienhoa.sizeMult - 1) * Math.min(1, (scene.vis - scene.saintSince) / 300) : giant;
  const scale = sheetScale(scene) * grow;
  const tier = heroTierOf(scene.level, HEROES[id]);
  const a = h.action;
  let anim: SheetHeroAnim = h.moving ? 'run' : 'idle';
  let elapsed = 0;
  let duration = 540;

  if (a && h.alive && scene.vis < a.end + (sim.ended ? 0 : 1)) {
    // Động tác của tướng vẽ bằng tấm hình đều tên `<mã tướng>Basic`, `<mã tướng>Skill1..3`. Dạng khổng lồ thêm `Giant` ở giữa.
    const move = /(Giant)?(Basic|Chop|Skill)([123])?$/.exec(a.kind);
    if (move) anim = (move[3] ? (move[1] ? 'saint' : 'skill') + move[3] : 'basic') as SheetHeroAnim;
    else if (a.kind === 'megumiChannel') anim = 'skill3';
    else if (a.kind === 'nhatthucSwallow') anim = 'gulp';
    else if (a.kind === 'diephamStomp') anim = 'saint1';
    else if (a.kind === 'diephamFists') anim = 'saint2';
    else if (a.kind === 'diephamRevert') anim = 'saint3';
    if (anim !== 'idle' && anim !== 'run') {
      elapsed = Math.max(0, scene.vis - a.start);
      duration = a.end - a.start;
      scene.shAnimState = { anim, since: scene.vis };
      if (a.kind === 'megumiChannel') {
        // Trấn Bóng: giữ thế chắp tay, vũng bóng do heroes/megumi/vfx.ts vẽ.
        elapsed = MEGUMI_CHANNEL_POSE;
        duration = 1;
      }
    }
  }
  if (anim === 'idle' || anim === 'run') {
    if (scene.shAnimState.anim !== anim) scene.shAnimState = { anim, since: scene.vis };
    elapsed = scene.vis - scene.shAnimState.since;
  }

  let lift = 0;
  if (a?.kind === 'lubuSkill3') lift = lubuLeapLift(elapsed);
  else if (a?.kind === 'chucuoiSkill3') lift = chucuoiAscendLift(elapsed);
  else if (a?.kind === 'hangngaSkill3') lift = hangngaLift(elapsed);
  else if (a?.kind === 'duongtienSkill1') lift = hoaungLift(elapsed);
  else if (a?.kind === 'diephamBasic' && (h.basicSwings + 2) % 3 === 2) lift = diephamLeapLift(elapsed) * grow;
  else if (a?.kind === 'diephamStomp') lift = diephamStompLift(elapsed) * grow;
  else if (id === 'chucuoi' && sim.isMoonDomainActive() && h.alive) {
    lift = 5 + 3.5 * Math.sin(scene.vis / 260);
  }

  let depthY = h.y;
  // Người khổng lồ luôn che kẻ đứng sát, kể cả lúc đứng yên.
  if ((anim !== 'idle' && anim !== 'run') || giant > 1) {
    for (const e of sim.enemies()) if (e.alive && Math.abs(e.x - h.x) < 175 * giant) depthY = Math.max(depthY, e.y + 0.5);
  }
  // Hai tuyệt kỹ của Dương Tiễn phủ tối cả sân: tướng đứng sáng trên lớp tối.
  if ((a?.kind === 'duongtienSkill3' || a?.kind === 'duongtienGiantSkill3') && (scene.cineDimTarget > 0 || scene.cineDim.alpha > 0.02)) depthY = CINE_HERO_DEPTH;
  const hurtAge = scene.vis - h.hurtAt;
  const inHaste = sim.time < h.hasteUntil;
  if (inHaste && h.moving && Math.random() < dtVis * 0.03) {
    scene.fx.groundRing(h.x - h.facing * 12, h.y + 2, 0.45, 0x4fd1c5, 0, 0.4);
  }

  rig.update({
    tier,
    anim,
    elapsedMs: elapsed,
    durationMs: duration,
    x: h.x,
    y: h.y,
    facing: h.facing,
    scale,
    lift,
    alpha: h.alive ? triSkillHero(id)?.fade?.(anim, elapsed, sim.time < h.dodgeUntil) ?? 1 : Math.max(0, 1 - (scene.vis - (scene.deadAt.get(h.id) ?? scene.vis)) / 900),
    hurt: hurtAge < 120 ? 1 - hurtAge / 120 : 0,
    shield: h.shield > 0 ? 1 : 0,
    aura: anim === 'skill3' || saint || (id === 'chucuoi' && sim.isMoonDomainActive()) ? 1 : inHaste ? 0.55 : 0,
    time: scene.vis,
    depthY,
    saint: saint || isGiant(h),
    comboStep: a?.kind === 'diephamBasic' ? (h.basicSwings + 2) % 3 : a?.kind === 'duongtienGiantChop' ? 2 : 0,
  });
  return { frozen: false, ctx: null };
}
