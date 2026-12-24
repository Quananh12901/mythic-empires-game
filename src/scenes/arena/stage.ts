/** Sân và máy quay của Đấu trường: canh khung, theo tướng, rung khi trúng đòn, nền sân. */
import { COURTS, type Court } from '../../config/courts';
import { witsStage } from '../../config/wits';
import { TERRAINS } from '../../config/terrain';
import type { ArenaScene } from '../ArenaScene';
import * as arenaEvents from './events';
import Phaser from 'phaser';
import { impactOf } from '../../battle/HitFeel';
import { ARENA, BattleSim, type BattleEvent } from '../../battle/BattleSim';
import { HERO_VFX_KEYS } from '../../battle/HeroSheetRig';
import { hasOrQueued } from '../../battle/loadGuard';
import { NARROW_VIEW_W, KNOCK_MS, LAVA_UNITS, packCourt, ARENA_BG_SCALE } from './shared';

/** Màn hẹp: camera trượt mềm theo điểm giữa tướng và đối thủ gần nhất, không ra ngoài sàn. */
export function followCamera(scene: ArenaScene, sim: BattleSim, dt: number): void {
  if (!scene.narrow) {
    // Chỉ tiến máy quay khi còn một đối thủ cận chiến và không cần quan sát đội hình.
    const h = sim.player.hero;
    const duel = scene.phase === 'fight' && !scene.piloting && !scene.fx.reduced &&
      scene.introLeft <= 0 && !sim.troops.length && !sim.allyHeroes.length;
    const foes = duel ? sim.enemies().filter(e => e.alive && !e.prop) : [];
    const foe = foes.length === 1 ? foes[0] : null;
    const closeness = foe ? Phaser.Math.Clamp((490 - Math.abs(h.x - foe.x)) / 270, 0, 1) : 0;
    const k = 1 - Math.exp(-dt / 310);
    const amount = scene.scale.height / scene.camZoom >= 670 ? 0.24 : 0.14;
    scene.duelZoom += (amount * closeness - scene.duelZoom) * k;
    const margin = scene.scale.width / (2 * scene.camZoom * (1 + scene.duelZoom));
    const dx = foe ? (h.x + foe.x - ARENA.width) / 2 : 0;
    const limit = Math.max(0, ARENA.width / 2 - margin);
    scene.duelOffset += (Phaser.Math.Clamp(dx, -limit, limit) - scene.duelOffset) * k;
    return;
  }
  scene.duelZoom = scene.duelOffset = 0;
  let target = NARROW_VIEW_W / 2 + 60;
  if (scene.phase !== 'deploy') {
    const h = sim.pilotUnit() ?? sim.hero;
    const foes = sim.enemies().filter((e) => e.alive && !e.prop);
    const near = foes.sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];
    // Chừa chỗ cho thân tướng và vòng phép khi kết ấn từ xa trên màn hình dọc.
    const reach = NARROW_VIEW_W / 2 - 98;
    target = near ? h.x + Phaser.Math.Clamp((near.x - h.x) / 2, -reach, reach) : h.x;
  }
  target = Math.min(ARENA.width - NARROW_VIEW_W / 2, Math.max(NARROW_VIEW_W / 2, target));
  scene.camX += (target - scene.camX) * Math.min(1, dt / 260);
  scene.cameras.main.centerOn(scene.camX, scene.camY);
}

/** Nâng cảnh cho vùng chọn chỗ đứng nằm trên bảng chuẩn bị. Vào trận thì trả về chỗ cũ. */
function aimPrepLift(scene: ArenaScene, dt: number): void {
  let want = 0;
  const dpr = (scene.registry.get('dpr') as number | undefined) ?? 1;
  // Điện thoại nằm ngang quá thấp: nâng lên thì tướng chui xuống dưới thanh máu trên cùng.
  const room = scene.narrow || scene.scale.height / dpr >= 600;
  const card = room && !scene.wits && scene.phase === 'deploy' ? scene.hud.root.querySelector('.prep')?.getBoundingClientRect() : null;
  if (card?.height) {
    const seenBottom = scene.camY + (card.top * dpr - scene.scale.height / 2) / scene.camZoom;
    want = Math.max(0, ARENA.floorBottom + 10 - seenBottom);
  }
  scene.prepLift += (want - scene.prepLift) * Math.min(1, dt / 160);
}

/** Camera phóng vào khi trúng đòn nặng, khi boss xuất hiện và ở đòn kết liễu. */
export function applyCamera(scene: ArenaScene, dt: number): void {
  aimPrepLift(scene, dt);
  scene.camKick *= Math.exp(-dt / 130);
  if (scene.camKick < 0.001) scene.camKick = 0;
  const want = scene.camLook ? 1 : 0;
  scene.camLookK += (want - scene.camLookK) * Math.min(1, dt / 170);
  if (!want && scene.camLookK < 0.004) scene.camLookK = 0;
  const look = scene.camLook ?? scene.lastLook;
  scene.lastLook = look;
  const k = look ? scene.camLookK : 0;
  const cam = scene.cameras.main;
  cam.setZoom(scene.camZoom * (1 + scene.camKick + scene.duelZoom * (1 - k) + (look ? look.k * k : 0)));
  const pull = 0.65 * k;
  // Lia theo mục tiêu nhưng không để lộ mép tranh nền.
  const bg = scene.arenaFloorImg;
  const room = bg ? Math.max(0, bg.displayWidth / 2 - scene.scale.width / cam.zoom / 2) : Infinity;
  const mid = bg?.x ?? scene.camX;
  const x = scene.camX + scene.duelOffset * (1 - k) + (look ? (look.x - scene.camX) * pull : 0);
  cam.centerOn(Math.max(mid - room, Math.min(mid + room, x)), scene.camY + scene.prepLift + (look ? (look.y - scene.camY) * pull : 0));
}

export function resetFeel(scene: ArenaScene): void {
  scene.feel.reset();
  scene.duelZoom = scene.duelOffset = 0;
  scene.introLeft = 0;
  scene.hadIntro = false;
  scene.camKick = 0;
  scene.camLook = scene.lastLook = null;
  scene.camLookK = 0;
}

/** Lực của đòn phe ta: quái lùi, khựng hình, camera nhích vào. */
export function applyImpact(scene: ArenaScene, sim: BattleSim, e: Extract<BattleEvent, { type: 'hit' }>): void {
  const att = sim.unit(e.attacker);
  const tgt = sim.unit(e.target);
  if (!att || !tgt || att.team !== 'hero' || tgt.team === 'hero') return;
  const im = impactOf(e.kind, e.crit);
  const boss = arenaEvents.isBossUnit(tgt);
  // Đòn nhẹ không cắt ngang cú lùi mạnh đang diễn ra.
  const push = im.push * (boss ? 0.35 : 1);
  const going = scene.vis - (scene.knockAt.get(tgt.id) ?? -1e9) < KNOCK_MS * 0.6 ? (scene.knockAmp.get(tgt.id) ?? 0) : 0;
  if (push > 0 && push >= going) {
    scene.knockAt.set(tgt.id, scene.vis);
    scene.knockAmp.set(tgt.id, push);
  }
  const stop = e.killed ? Math.max(im.stop, 55) : im.stop;
  scene.feel.stop(stop / sim.speed);
  if (im.zoom && !scene.fx.reduced) scene.camKick = Math.max(scene.camKick, im.zoom);
}

/** Cú hất mạnh của chiêu (boss vẫn chỉ nhích nhẹ). */
export function knock(scene: ArenaScene, id: number): void {
  const u = scene.sim?.unit(id);
  scene.knockAt.set(id, scene.vis);
  scene.knockAmp.set(id, u && arenaEvents.isBossUnit(u) ? 13 : 36);
}

/** Độ lùi hiện tại của quái: bật nhanh rồi trở về chậm. */
export function knockOf(scene: ArenaScene, id: number): number {
  const age = scene.vis - (scene.knockAt.get(id) ?? -1e9);
  if (age < 0 || age >= KNOCK_MS) return 0;
  const amp = scene.knockAmp.get(id) ?? 34;
  const out = KNOCK_MS * 0.18;
  return amp * (age < out ? age / out : (1 - (age - out) / (KNOCK_MS - out)) ** 2);
}

export function drawArena(scene: ArenaScene): void {
  // Ngoài vùng vẽ là đá tối, không để lộ màu xanh rêu của canvas.
  scene.cameras.main.setBackgroundColor(0x0d0b0a);
  if (scene.textures.exists(bgKey(scene))) {
    drawArenaPainting(scene);
    return;
  }
  // nền: làng phía xa, tối và mờ đi
  const map = scene.add.image(ARENA.width / 2, ARENA.floorTop - 40, 'map').setDepth(-20).setTint(0x343b52);
  map.setScale(Math.max((ARENA.width * 1.6) / map.width, 1));
  map.setOrigin(0.5, 0.78);
  const sky = scene.add.graphics().setDepth(-19);
  sky.fillGradientStyle(0x0d1222, 0x0d1222, 0x0d1222, 0x0d1222, 0.88, 0.88, 0.5, 0.5);
  sky.fillRect(-800, -900, ARENA.width + 1600, ARENA.floorTop + 900 - 40);
  // Sương sát chân tường che dải cỏ xanh sáng của bản đồ phía xa.
  const fog = scene.add.graphics().setDepth(-19);
  fog.fillGradientStyle(0x10141f, 0x10141f, 0x1a1712, 0x1a1712, 0, 0, 0.92, 0.92);
  fog.fillRect(-800, ARENA.floorTop - 190, ARENA.width + 1600, 130);
  // sàn đá
  if (!scene.textures.exists('arena-floor')) {
    const W = 1600;
    const Hh = 420;
    const tex = scene.textures.createCanvas('arena-floor', W, Hh);
    if (tex) {
      const ctx = tex.getContext();
      const g = ctx.createLinearGradient(0, 0, 0, Hh);
      g.addColorStop(0, '#5a4c3c');
      g.addColorStop(1, '#3a3027');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, Hh);
      // phiến đá theo phối cảnh
      ctx.strokeStyle = 'rgba(20,14,8,0.45)';
      ctx.lineWidth = 2;
      for (let r = 0; r < 9; r++) {
        const y = Math.pow(r / 9, 1.35) * Hh;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
        const step = 90 + r * 14;
        const off = (r % 2) * step * 0.5;
        const y2 = Math.pow((r + 1) / 9, 1.35) * Hh;
        for (let x = -step + off; x < W + step; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + (x - W / 2) * 0.05, y2);
          ctx.stroke();
        }
      }
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '255,240,210' : '0,0,0'},${Math.random() * 0.06})`;
        ctx.fillRect(Math.random() * W, Math.random() * Hh, 2 + Math.random() * 6, 1 + Math.random() * 3);
      }
      // vòng khắc giữa sàn
      ctx.save();
      ctx.translate(W / 2, Hh * 0.52);
      ctx.scale(1, 0.32);
      for (const [r, a] of [
        [520, 0.22],
        [500, 0.12],
        [300, 0.1],
      ] as const) {
        ctx.strokeStyle = `rgba(242,193,78,${a})`;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      // tối bốn góc
      const v = ctx.createRadialGradient(W / 2, Hh * 0.45, Hh * 0.3, W / 2, Hh * 0.45, W * 0.62);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, W, Hh);
      tex.refresh();
    }
  }
  scene.arenaFloorImg = scene.add.image(ARENA.width / 2, ARENA.floorTop - 60, 'arena-floor').setOrigin(0.5, 0).setDepth(-10);
  // Phần đá dưới mép sàn, nối liền màu đáy sàn rồi tối dần.
  const under = scene.add.graphics().setDepth(-10);
  under.fillGradientStyle(0x3a3027, 0x3a3027, 0x0d0b0a, 0x0d0b0a, 1, 1, 1, 1);
  under.fillRect(-800, ARENA.floorTop - 61 + 420, ARENA.width + 1600, 260);
  under.fillStyle(0x0d0b0a, 1).fillRect(-800, ARENA.floorTop - 61 + 680, ARENA.width + 1600, 1200);

  // Lớp chuyển cảnh Lãnh Địa Mặt Trăng (cross-fade mượt khi Chú Cuội tung Cây Đa Lên Trăng)
  const moonKey = scene.textures.exists(HERO_VFX_KEYS.moonDomainBg) ? HERO_VFX_KEYS.moonDomainBg : 'map';
  scene.moonBg = scene.add.image(ARENA.width / 2, ARENA.floorTop + 60, moonKey).setDepth(-8.5).setAlpha(0).setVisible(false);
  scene.moonFloorOverlay = scene.add.graphics().setDepth(-8.2).setAlpha(0).setVisible(false);
  scene.moonFloorOverlay.fillGradientStyle(0x091628, 0x091628, 0x10283f, 0x10283f, 0.35, 0.35, 0.88, 0.88);
  scene.moonFloorOverlay.fillRect(-600, ARENA.floorTop - 50, ARENA.width + 1200, 520);
  scene.moonFloorOverlay.lineStyle(2.5, 0x4fd1c5, 0.42);
  scene.moonFloorOverlay.strokeEllipse(ARENA.width / 2, (ARENA.floorTop + ARENA.floorBottom) / 2, 760, 190);
  scene.moonFloorOverlay.lineStyle(1.5, 0xffd76a, 0.32);
  scene.moonFloorOverlay.strokeEllipse(ARENA.width / 2, (ARENA.floorTop + ARENA.floorBottom) / 2, 520, 130);

  // Tối viền màn hình: một lớp phủ đi theo camera, sáng ở giữa, tối dần ra mép.
  if (!scene.textures.exists('arena-vignette')) {
    const tex = scene.textures.createCanvas('arena-vignette', 512, 512);
    if (tex) {
      const ctx = tex.getContext();
      const g = ctx.createRadialGradient(256, 236, 120, 256, 256, 362);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.6, 'rgba(4,3,8,0.22)');
      g.addColorStop(1, 'rgba(4,3,8,0.7)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
      tex.refresh();
    }
  }
  scene.vignette = scene.add.image(0, 0, 'arena-vignette').setDepth(4700);
  // mép sân và đuốc
  const rim = scene.add.graphics().setDepth(-9);
  rim.fillStyle(0x2a2119, 1);
  rim.fillRect(-200, ARENA.floorTop - 72, ARENA.width + 400, 14);
  rim.fillStyle(0xf2c14e, 0.25);
  rim.fillRect(-200, ARENA.floorTop - 60, ARENA.width + 400, 2);
  scene.torchObjs = [];
  for (const x of [60, 400, 800, 1140]) {
    scene.add.rectangle(x, ARENA.floorTop - 100, 10, 60, 0x3b2c1f).setDepth(-8.8);
    const flame = scene.add.image(x, ARENA.floorTop - 134, 'fx-dot').setTint(0xff9a2e).setBlendMode(Phaser.BlendModes.ADD).setDepth(-7);
    const halo = scene.add.image(x, ARENA.floorTop - 130, 'fx-dot').setTint(0xffb347).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.25).setScale(6).setDepth(-8);
    scene.torchObjs.push(flame, halo);
    scene.tweens.add({ targets: flame, scale: { from: 1.1, to: 1.5 }, alpha: { from: 0.8, to: 1 }, duration: 160 + Math.random() * 120, yoyo: true, repeat: -1 });
    scene.tweens.add({ targets: halo, alpha: { from: 0.18, to: 0.3 }, duration: 300, yoyo: true, repeat: -1 });
  }
}

/**
 * Sân hợp với trận hiện tại: sân của trận Trí Chiến, sân thử tướng, Ải Thu Phục, rồi tới vùng của ải hoặc tầng tháp.
 * Trận không thuộc vùng nào thì theo dòng quái, còn lại là sân nhà của tướng dẫn đầu.
 */
export function courtOf(scene: ArenaScene): Court {
  if (scene.witsNo) return witsStage(scene.witsNo).court;
  if (scene.showcase) return scene.court;
  if (scene.taming) return 'shrine';
  const zone = scene.terrainZone();
  if (zone) return TERRAINS[zone].court;
  const units = scene.neededUnits();
  const pack = scene.tile ? null : packCourt(units);
  if (pack) return pack;
  const lava = units.filter((u) => LAVA_UNITS.has(u)).length;
  return lava > 0 && lava * 2 >= units.length ? 'inferno' : scene.court;
}

const bgKey = (scene: ArenaScene): string => COURTS[courtOf(scene)].key;

/** Xếp hàng tranh sân của trận hiện tại nếu chưa có. */
export function queueCourt(scene: ArenaScene): void {
  const { key, art } = COURTS[courtOf(scene)];
  if (!hasOrQueued(scene, key)) scene.load.image(key, `assets/backgrounds/${art}.webp`);
}

/** Đổi tranh nền khi đổi đối thủ (chỉ khi đang dùng nền vẽ tay). */
export function applyBg(scene: ArenaScene): void {
  const bg = scene.arenaFloorImg;
  const key = bgKey(scene);
  if (!bg || !scene.textures.exists(key) || bg.texture.key === 'arena-floor') return;
  if (bg.texture.key === key) return;
  bg.setTexture(key);
  fitBackdrop(scene);
  scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
}

/** Giữ mép sau của sân ngay phía trên vùng chiến đấu, cả khi xoay điện thoại. */
/** `view`: phần cảnh phải phủ (toạ độ thế giới). Bỏ trống thì tính theo camera hiện tại. */
export function fitBackdrop(scene: ArenaScene, view?: { top: number; bottom: number; width: number }): void {
  const bg = scene.arenaFloorImg;
  if (!bg || bg.texture.key === 'arena-floor') return;
  const zoom = scene.camZoom;
  const halfH = scene.scale.height / (2 * zoom);
  const horizon = bg.texture.key === COURTS.phoenix.key ? 0.527 : 0.474;
  // La bàn ở giữa sàn, mặt trăng và mặt trời nằm phía trên lan can.
  // Dải tối dưới thanh kỹ năng đã che phần dưới tranh kể từ hàng 684.
  const edge = 312;
  const top = view?.top ?? scene.camY - halfH;
  const bottom = view ? Math.max(686, view.bottom + 6) : 686;
  const height = Math.max((edge + 12 - top) / horizon, (bottom - edge) / (1 - horizon));
  const width = Math.max(1220, (view?.width ?? scene.scale.width / zoom) + 16, height * 1.26);
  bg.setOrigin(0.5, horizon).setY(edge).setDisplaySize(width, height);
}

export function drawArenaPainting(scene: ArenaScene): void {
  const key = bgKey(scene);
  const bg = scene.add.image(ARENA.width / 2, ARENA.floorTop - 60, key).setDepth(-20);
  scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
  scene.arenaFloorImg = bg;
  const bottom = ARENA.floorTop - 60 + (768 - 550) * ARENA_BG_SCALE;
  // Hạ sáng một chút để hiệu ứng (vẽ kiểu cộng sáng) vẫn nổi trên nền chiều tà.
  const dim = scene.add.graphics().setDepth(-19);
  dim.fillStyle(0x0b0a14, 0.14).fillRect(-1200, -1200, ARENA.width + 2400, bottom + 1200);
  // Sàn gần người xem tối dần để thanh nút kỹ năng phía dưới dễ đọc.
  // Canvas và WebGL cùng dùng dải chuyển sắc để không hiện đường cắt ở mép tranh.
  // Chiều cao không được là luỹ thừa của 2: Phaser cho loại đó lặp mép, đầu trong suốt sẽ dính một vạch tối từ đầu kia.
  if (!scene.textures.exists('court-shade')) {
    const tex = scene.textures.createCanvas('court-shade', 4, 250);
    if (tex) {
      const ctx = tex.getContext();
      const gradient = ctx.createLinearGradient(0, 0, 0, 250);
      gradient.addColorStop(0, 'rgba(5,9,19,0)');
      gradient.addColorStop(0.65, 'rgba(5,9,19,0.4)');
      gradient.addColorStop(1, '#050913');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 4, 250);
      tex.refresh();
    }
  }
  scene.add.image(600, bottom, 'court-shade').setDepth(-18).setOrigin(0.5, 1).setDisplaySize(4800, 148);
  dim.fillStyle(0x050913, 1).fillRect(-1800, bottom - 1, 4800, 1600);

  if (!scene.textures.exists('arena-vignette')) {
    const tex = scene.textures.createCanvas('arena-vignette', 512, 512);
    if (tex) {
      const ctx = tex.getContext();
      const g = ctx.createRadialGradient(256, 236, 120, 256, 256, 362);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.6, 'rgba(4,3,8,0.22)');
      g.addColorStop(1, 'rgba(4,3,8,0.7)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
      tex.refresh();
    }
  }
  scene.vignette = scene.add.image(0, 0, 'arena-vignette').setDepth(4700);

  const moonKey = scene.textures.exists(HERO_VFX_KEYS.moonDomainBg) ? HERO_VFX_KEYS.moonDomainBg : bgKey(scene);
  scene.moonBg = scene.add.image(ARENA.width / 2, ARENA.floorTop + 60, moonKey).setDepth(-8.5).setAlpha(0).setVisible(false);
  scene.moonFloorOverlay = scene.add.graphics().setDepth(-8.2).setAlpha(0).setVisible(false);
  scene.moonFloorOverlay.fillGradientStyle(0x091628, 0x091628, 0x10283f, 0x10283f, 0.35, 0.35, 0.88, 0.88);
  scene.moonFloorOverlay.fillRect(-600, ARENA.floorTop - 50, ARENA.width + 1200, 520);
  scene.moonFloorOverlay.lineStyle(2.5, 0x4fd1c5, 0.42);
  scene.moonFloorOverlay.strokeEllipse(ARENA.width / 2, (ARENA.floorTop + ARENA.floorBottom) / 2, 760, 190);
  scene.moonFloorOverlay.lineStyle(1.5, 0xffd76a, 0.32);
  scene.moonFloorOverlay.strokeEllipse(ARENA.width / 2, (ARENA.floorTop + ARENA.floorBottom) / 2, 520, 130);
  scene.torchObjs = [];
}
