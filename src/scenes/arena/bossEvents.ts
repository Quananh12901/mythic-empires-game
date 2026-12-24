/**
 * Cú nổ của từng chiêu boss và các khoảnh khắc lớn: sang giai đoạn, vỡ thế, hút hồn, hồi máu, vỡ kén, gục hẳn.
 * Mọi hình chạy theo đồng hồ trận (`scene.fx`), nên chậm lại và tăng tốc đều đúng nhịp.
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/Sfx';
import type { BattleSim } from '../../battle/BattleSim';
import { ARENA, type Unit } from '../../battle/arena/types';
import { inZone } from '../../battle/arena/bosses/zones';
import type { BossEvent, ZoneShot } from '../../battle/arena/bosses/types';
import { shakeScreen, SHAKE_PX } from '../../battle/screenShake';
import { BOSS_RULES, BOSSES, bossMove, type BossSkillId } from '../../config/bosses';
import { formatNumber } from '../../utils/format';
import type { ArenaScene } from '../ArenaScene';
import { BLOWS, burst, easeOut, fallArt, FLASH, flashCam, ice, orb, pick, pillar, ringOf, rnd, roarArt, shatter, smoke } from './bossArt';
import { fillShape, FLOOR, SAFE } from './bossZones';
import { enemyHeight } from './enemyDraw';

type Strike = Extract<BossEvent, { type: 'bossStrike' }>;
type Fx = Extract<BossEvent, { type: 'bossFx' }>;

export function bossEvent(scene: ArenaScene, sim: BattleSim, e: BossEvent): void {
  const u = sim.unit(e.unit);
  if (!u?.boss) return;
  switch (e.type) {
    case 'bossMove':
      begin(scene, u, e.move, e.ms);
      break;
    case 'bossStrike':
      strike(scene, sim, u, e);
      break;
    case 'bossPhase':
      phaseUp(scene, sim, u, e);
      break;
    case 'bossBreak':
      broken(scene, sim, u, e.on);
      break;
    case 'bossFx':
      small(scene, sim, u, e);
      break;
    case 'bossRiddle':
      scene.hud.panel.boss.ask(e.text);
      sfx.charge(420);
      break;
  }
}

// ------------------------------------------------------------ hình dùng chung

/** Chữ lớn báo một trạng thái quan trọng. Không phải số sát thương nên cài đặt "Ẩn số sát thương" không giấu. */
export function callout(scene: ArenaScene, x: number, y: number, text: string, color: string, size = 28, life = 1250): void {
  const t = scene.add
    .text(x, y, text, { fontFamily: '"Be Vietnam Pro", sans-serif', fontStyle: '900', fontSize: `${size}px`, color, stroke: '#140a12', strokeThickness: Math.max(5, size * 0.22) })
    .setOrigin(0.5)
    .setDepth(5075);
  const view = scene.cameras.main.worldView;
  const half = t.width / 2 + 14;
  const cx = view.width > half * 2 ? Math.min(view.right - half, Math.max(view.left + half, x)) : view.centerX;
  // Phần tư trên của màn là bảng máu boss: chữ phải nằm dưới đó.
  const cy = Math.max(y, view.top + view.height * 0.27 + 24);
  scene.fx.add([t], life, (u) => {
    t.setPosition(cx, cy - 24 * easeOut(u)).setScale(u < 0.12 ? 0.6 + 0.44 * easeOut(u / 0.12) : 1).setAlpha(u < 0.72 ? 1 : (1 - u) / 0.28);
  });
}

/** Loé sáng đúng hình vùng vừa nổ, để thấy rõ chỗ nào trúng. */
function flashZone(scene: ArenaScene, z: ZoneShot, color: number, alpha = 0.6, ms = 280): void {
  const g = scene.add.graphics().setDepth(1.7).setBlendMode(Phaser.BlendModes.ADD);
  fillShape(g, z, color, 1);
  // Tắt nhanh ở nửa đầu để chỉ thấy một nháy sáng, không đọng lại thành mảng màu phẳng.
  scene.fx.add([g], ms, (u) => g.setAlpha(alpha * (1 - u) ** 3 * (scene.fx.reduced ? 0.5 : 1)));
  // Vòng an toàn sáng thêm một nhịp giữa vụ nổ, để thấy vì sao mình không trúng.
  const safe = z.safe?.filter((s) => !s.label) ?? [];
  if (!safe.length) return;
  const ring = scene.add.graphics().setDepth(1.75);
  for (const s of safe) {
    ring.lineStyle(8, 0x052815, 0.6).strokeEllipse(s.x, s.y, 2 * s.r, s.r, 48);
    ring.lineStyle(4.5, SAFE, 1).strokeEllipse(s.x, s.y, 2 * s.r, s.r, 48);
  }
  scene.fx.add([ring], 620, (u) => ring.setAlpha(1 - u));
}

/** Các điểm rải đều trên một vành khăn, bỏ những điểm nằm ngoài sàn. */
function around(z: ZoneShot, n: number, fn: (x: number, y: number, i: number) => void): void {
  const mid = ((z.inner ?? 0) + z.r) / 2;
  const off = Math.random() * Math.PI;
  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * Math.PI * 2;
    const [x, y] = [z.x + Math.cos(a) * mid, z.y + (Math.sin(a) * mid) / 2];
    if (y > FLOOR.top - 4 && y < FLOOR.bottom && x > -50 && x < ARENA.width + 50) fn(x, y, i);
  }
}

/** Các điểm rải khắp phần sàn bị nổ, chừa chỗ an toàn. */
function scatter(scene: ArenaScene, z: ZoneShot, step: number, clear: number, fn: (x: number, y: number) => void): void {
  const rows = scene.fx.reduced ? [470] : [372, 470, 566];
  const gap = scene.fx.reduced ? step * 1.7 : step;
  for (const [i, y] of rows.entries()) {
    for (let x = 20 + (i % 2) * gap * 0.5; x < ARENA.width; x += gap) {
      const p = { x: x + rnd(-16, 16), y: y + rnd(-10, 10) };
      if (inZone(z, p, -clear)) fn(p.x, p.y);
    }
  }
}

// ------------------------------------------------------------ bắt đầu chiêu

function begin(scene: ArenaScene, u: Unit, move: BossSkillId, ms: number): void {
  const m = bossMove(move);
  if (!m) return;
  if (m.big) {
    sfx.roar();
    sfx.charge(Math.min(900, ms));
    if (!scene.fx.reduced) scene.camKick = Math.max(scene.camKick, 0.03);
    const def = BOSSES[u.boss!.id];
    scene.fx.groundRing(u.x, u.y + 2, ringOf(190), def.color, 0, 0.9);
    scene.fx.groundRing(u.x, u.y + 2, ringOf(280), def.color, 130, 0.6);
  } else sfx.charge(Math.min(500, ms * 0.6));
}

// ------------------------------------------------------------ cú nổ

function strike(scene: ArenaScene, sim: BattleSim, u: Unit, e: Strike): void {
  const id = u.boss!.id;
  const { fx } = scene;
  const z = e.zone;
  if (e.tick > 0) {
    linger(scene, e);
    return;
  }
  // Vũng dung nham hình thành sau cú búa: sàn đã tự vẽ.
  if (e.move === 'lavaHammer' && z.r < 120) {
    fx.groundRing(z.x, z.y, ringOf(z.r), 0xff7a2a, 0, 0.8);
    return;
  }
  scene.bossActors.lastHit.set(u.id, e.t);
  const blow = BLOWS[e.move];
  flashZone(scene, z, FLASH[id], blow || z.shape === 'line' ? 0.55 : 0.4);
  if (blow) {
    burst(scene, blow.fx, z.x, z.y, z.r * (blow.k ?? 1), { rate: blow.rate });
    if (blow.rocks) fx.rocks(z.x, z.y, pick(scene, blow.rocks, 2), 0, 1.2);
    if (blow.dust) fx.dust(z.x, z.y, pick(scene, blow.dust, 2), 1.4);
    if (blow.shake === 2) {
      fx.groundRing(z.x, z.y, ringOf(z.r * 1.25), FLASH[id], 40, 0.9);
      if (!fx.reduced) scene.camKick = Math.max(scene.camKick, 0.022);
      sfx.boom();
    } else if (blow.shake === 1) sfx.boom();
    else sfx.rumble();
    if (blow.shake) shakeScreen(scene, blow.shake === 2 ? SHAKE_PX.heavy : SHAKE_PX.medium, 140);
  }
  special(scene, u, e);
  // Tướng đang điều khiển ăn trọn đòn: khựng một nhịp, loé đỏ.
  const hero = sim.player.hero;
  if (hero.hurtAt === e.t && inZone(z, hero, 4)) {
    scene.feel.stop(70 / sim.speed);
    flashCam(scene, 0xff3a2a, 190);
  }
}

/** Phần riêng của các chiêu có hình khác một vụ nổ tròn. */
function special(scene: ArenaScene, u: Unit, e: Strike): void {
  const { fx } = scene;
  const z = e.zone;
  switch (e.move) {
    case 'forestWrath':
      scatter(scene, z, 150, 40, (x, y) => burst(scene, 'wrath', x, y, 108, { delay: rnd(0, 170) }));
      bigBlow(scene, 0x9be36a);
      break;
    case 'darkHammer':
      if (z.shape === 'circle') {
        burst(scene, 'quake', z.x, z.y, z.r * 1.05);
        fx.rocks(z.x, z.y, pick(scene, 8, 2), 0, 1.2);
        shakeScreen(scene, SHAKE_PX.heavy, 150);
        if (!fx.reduced) scene.camKick = Math.max(scene.camKick, 0.022);
      } else {
        const half = (z.r - (z.inner ?? 0)) / 2;
        around(z, pick(scene, Math.round(z.r / 20), 6), (x, y, i) => {
          if (i % 2) pillar(scene, x, y, 0x9a62ff, 130, 30, { delay: rnd(0, 60) });
          else burst(scene, 'quake', x, y, half * 1.15, { rate: 1.25, delay: rnd(0, 50), alpha: 0.9 });
        });
        fx.groundRing(z.x, z.y, ringOf(z.r), 0xc79bff, 0, 0.9);
        shakeScreen(scene, SHAKE_PX.medium, 130);
      }
      sfx.boom();
      break;
    case 'nightHunt':
      shadowHammer(scene, u, z);
      break;
    case 'blackHole':
      burst(scene, 'hole', z.x, z.y, z.r * 1.15, { from: 12, rate: 0.6 });
      burst(scene, 'quake', z.x, z.y, z.r * 1.3, { delay: 40 });
      around({ ...z, inner: z.r * 0.7 }, pick(scene, 9, 4), (x, y) => pillar(scene, x, y, 0xa06bff, 240, 44, { delay: rnd(30, 150) }));
      fx.groundRing(z.x, z.y, ringOf(z.r * 1.7), 0xb48cff, 60, 0.9);
      fx.rocks(z.x, z.y, pick(scene, 12, 3), 0, 1.5);
      bigBlow(scene, 0x9a62ff);
      break;
    case 'lavaHammer':
      around({ ...z, inner: z.r * 0.6 }, pick(scene, 7, 3), (x, y) => pillar(scene, x, y, 0xff7a2a, rnd(90, 160), 24, { delay: rnd(0, 90) }));
      break;
    case 'fireChain':
      // Dây xích đã phóng từ lúc báo trước (bossZones).
      sfx.whoosh();
      shakeScreen(scene, SHAKE_PX.medium, 130);
      break;
    case 'meteorRain':
      // Thiên thạch đã rơi từ lúc báo trước (bossZones), ở đây chỉ còn cú chạm đất.
      fx.groundRing(z.x, z.y, ringOf(z.r * 1.15), 0xffa04a, 0, 0.9);
      fx.rocks(z.x, z.y, pick(scene, 5, 1), 0, 1.1);
      shakeScreen(scene, SHAKE_PX.medium, 120);
      sfx.boom();
      break;
    case 'fireRings': {
      const half = (z.r - (z.inner ?? 0)) / 2;
      if (!z.inner) {
        burst(scene, 'magma', z.x, z.y, z.r * 1.05);
        fx.rocks(z.x, z.y, pick(scene, 9, 3), 0, 1.3);
      } else {
        around(z, pick(scene, Math.round(z.r / 22), 7), (x, y, i) => {
          if (i % 2) pillar(scene, x, y, 0xff7a2a, rnd(150, 220), 38, { delay: rnd(0, 70) });
          else burst(scene, 'magma', x, y, half * 1.1, { rate: 1.2, delay: rnd(0, 50) });
        });
      }
      shakeScreen(scene, SHAKE_PX.heavy, 140);
      sfx.boom();
      break;
    }
    case 'iceLance': {
      const c = Math.cos(z.angle ?? 0);
      const s = Math.sin(z.angle ?? 0);
      const n = pick(scene, 8, 4);
      for (let i = 0; i < n; i++) {
        const d = ((i + 0.6) / n) * (z.len ?? 0);
        const p = { x: z.x + c * d, y: z.y + (s * d) / 2 };
        if (p.y < FLOOR.top || p.y > FLOOR.bottom) continue;
        // Băng mọc nối nhau từ tay Nữ Hoàng ra đầu ngọn thương, cụm sau to hơn cụm trước.
        ice(scene, p.x, p.y, z.r * (1.1 + 0.5 * (i / n)), i * 24, 1.8);
      }
      sfx.whoosh();
      sfx.shield(false);
      shakeScreen(scene, SHAKE_PX.medium, 130);
      break;
    }
    case 'iceBloom':
      ice(scene, z.x, z.y, z.r * 0.72, 40, 1.4);
      fx.groundRing(z.x, z.y, ringOf(z.r), 0xbfeaff, 0, 0.9);
      break;
    case 'blizzardEye':
      scatter(scene, z, 210, 30, (x, y) => burst(scene, 'blizzard', x, y, 125, { delay: rnd(0, 160) }));
      flashCam(scene, 0xdff4ff, 420);
      shakeScreen(scene, SHAKE_PX.heavy, 150);
      sfx.whoosh();
      sfx.rumble();
      break;
    case 'iceCocoon':
      if (z.shape === 'field') {
        // Không phá kịp kén: băng phủ cả sân.
        scatter(scene, z, 150, 0, (x, y) => {
          ice(scene, x, y, 84, rnd(0, 120), 1.1);
          if (Math.random() < 0.5) burst(scene, 'frostStar', x, y, 100, { delay: rnd(0, 120) });
        });
        bigBlow(scene, 0xcfefff);
        break;
      }
      ice(scene, z.x, z.y, z.r * 0.7, 0, 1.7);
      burst(scene, 'frostStar', z.x, z.y, z.r, { rate: 1.4, alpha: 0.85 });
      shakeScreen(scene, SHAKE_PX.light, 120);
      sfx.shield(false);
      break;
    case 'sunSweep': {
      // Cột sáng cao gấp đôi khung hình: phần đỉnh mờ nằm ngoài màn.
      const tall = 2 * (FLOOR.bottom - scene.cameras.main.worldView.top);
      pillar(scene, z.x, FLOOR.bottom - 8, 0xffa42a, tall / 1.35, z.r * 1.15, { life: 420, depth: 690 });
      for (const y of pick(scene, 3, 1) === 1 ? [470] : [372, 470, 566]) burst(scene, 'sunfall', z.x, y, z.r * 1.15, { delay: rnd(0, 40), rate: 1.2 });
      shakeScreen(scene, SHAKE_PX.medium, 130);
      sfx.boom();
      break;
    }
    case 'sunMark':
      pillar(scene, z.x, z.y, 0xffc23a, 640, 130, { life: 640 });
      flashCam(scene, 0xffdc8a, 260);
      break;
    case 'hushBell':
      burst(scene, 'mind', z.x, z.y, z.r);
      for (const [i, k] of [0.6, 0.9, 1.15].entries()) fx.groundRing(z.x, z.y, ringOf(z.r * k), 0xc9b4ff, i * 70, 0.9);
      shakeScreen(scene, SHAKE_PX.medium, 140);
      sfx.shield(true);
      sfx.boom();
      break;
    case 'memoryTide':
      scatter(scene, z, 170, 30, (x, y) => burst(scene, 'mind', x, y, 112, { delay: Math.abs(x - (z.gap?.x ?? 600)) * 0.18 }));
      bigBlow(scene, 0x8a74ff);
      break;
    case 'riddle':
      scatter(scene, z, 165, 26, (x, y) => burst(scene, 'mind', x, y, 112, { delay: rnd(0, 170) }));
      bigBlow(scene, 0x8a74ff);
      break;
    default:
      break;
  }
}

/** Cả sân nổ: rung mạnh, loé sáng, camera giật nhẹ. */
function bigBlow(scene: ArenaScene, color: number): void {
  shakeScreen(scene, SHAKE_PX.heavy, 150);
  flashCam(scene, color, 380);
  if (!scene.fx.reduced) scene.camKick = Math.max(scene.camKick, 0.035);
  sfx.boom();
  sfx.rumble();
}

/** Dạ Hành: bóng của Chúa Tể hiện ra đúng tư thế nện búa rồi tan. */
function shadowHammer(scene: ArenaScene, u: Unit, z: ZoneShot): void {
  const rig = scene.sheetRigs.get(u.id);
  if (!rig) return;
  const facing = Math.random() < 0.5 ? 1 : -1;
  const im = rig.echo(scene, 7, z.x - facing * 62, z.y, facing).setTint(0x7a4be0);
  scene.fx.add([im], 420, (k) => im.setAlpha(k < 0.35 ? 0.95 : 0.95 * (1 - (k - 0.35) / 0.65)));
}

/** Vùng đọng cắn thêm một nhịp: chỉ vài hạt nhỏ, vì hình chính do bossZones vẽ liên tục. */
function linger(scene: ArenaScene, e: Strike): void {
  const { fx } = scene;
  const z = e.zone;
  if (e.move === 'raBeam') {
    fx.dust(z.x, z.y, 2, 1);
    fx.groundRing(z.x, z.y, ringOf(z.r * 1.1), 0xffc04a, 0, 0.6);
    return;
  }
  if (!e.hits || fx.reduced) return;
  if (e.move === 'lavaHammer') fx.spark(z.x + rnd(-40, 40), z.y - 10, 'R', 0.7, 1);
}

// ------------------------------------------------------------ khoảnh khắc lớn

function phaseUp(scene: ArenaScene, sim: BattleSim, u: Unit, e: Extract<BossEvent, { type: 'bossPhase' }>): void {
  const def = BOSSES[u.boss!.id];
  const { fx } = scene;
  const h = enemyHeight(u);
  sfx.roar();
  sfx.boom();
  shakeScreen(scene, SHAKE_PX.heavy, 150);
  roarArt(scene, u.x, u.y, h, BOSS_RULES.roarRadius, def.color);
  if (!fx.reduced) scene.lookAt({ x: u.x, y: u.y - h * 0.5, k: 0.2 }, 950);
  if (sim.speed === 1) scene.feel.slow(620, 0.35);
  scene.hud.showBossPhase(e.phase, e.name, e.cry, def.css);
}

function broken(scene: ArenaScene, sim: BattleSim, u: Unit, on: boolean): void {
  const { fx } = scene;
  const h = enemyHeight(u);
  if (!on) {
    fx.groundRing(u.x, u.y + 2, ringOf(150), BOSSES[u.boss!.id].color, 0, 0.9);
    sfx.roar();
    return;
  }
  callout(scene, u.x, u.y - h - 40, 'Vỡ thế!', '#ffe08a', 44, 1500);
  fx.groundRing(u.x, u.y + 2, ringOf(210), 0xffd76a, 0, 1);
  fx.groundRing(u.x, u.y + 2, ringOf(300), 0xffffff, 90, 0.7);
  shatter(scene, u.x, u.y - h * 0.55, u.y, [0xffe08a, 0xffffff, BOSSES[u.boss!.id].color], pick(scene, 18, 6), 1.15);
  flashCam(scene, 0xffe6a0, 260);
  shakeScreen(scene, SHAKE_PX.heavy, 150);
  if (!fx.reduced) scene.camKick = Math.max(scene.camKick, 0.04);
  if (sim.speed === 1) scene.feel.slow(460, 0.3);
  sfx.shield(false);
  sfx.boom();
}

/** Boss gục hẳn. */
export function bossDown(scene: ArenaScene, u: Unit): void {
  sfx.roar();
  sfx.boom();
  shakeScreen(scene, SHAKE_PX.heavy, 150);
  fallArt(scene, u.x, u.y, enemyHeight(u), BOSSES[u.boss!.id].color);
}

// ------------------------------------------------------------ nội tại

function small(scene: ArenaScene, sim: BattleSim, u: Unit, e: Fx): void {
  const { fx } = scene;
  const h = enemyHeight(u);
  const at = { x: e.x, y: e.y };
  const to = { x: e.toX ?? e.x, y: e.toY ?? e.y };
  const mid = { x: u.x, y: u.y - h * 0.5 };
  switch (e.fx) {
    case 'vanish':
      smoke(scene, at.x, at.y, 0x2a1448, pick(scene, 14, 5), 1.3);
      fx.groundRing(at.x, at.y, ringOf(120), 0x9a62ff, 0, 0.8);
      sfx.whoosh();
      break;
    case 'appear':
      smoke(scene, at.x, at.y, 0x3a1c66, pick(scene, 12, 4), 1.25);
      fx.groundRing(at.x, at.y, ringOf(130), 0xc79bff, 0, 0.9);
      sfx.whoosh();
      break;
    case 'heartGrow':
      burst(scene, 'rootBurst', at.x, at.y + 4, 78, { rate: 1.1 });
      fx.groundRing(at.x, at.y, ringOf(90), 0x7dff8a, 0, 0.9);
      fx.rocks(at.x, at.y, pick(scene, 4, 1), 0, 0.9);
      sfx.rumble();
      break;
    case 'heartHeal':
      if (e.amount) fx.number(u.x, u.y - h - 8, `+${formatNumber(e.amount)}`, 'heal');
      break;
    case 'heartBreak':
      shatter(scene, at.x, at.y - 50, at.y, [0x8a5a2c, 0x5b3a1a, 0x9dff9a], pick(scene, 16, 6));
      pillar(scene, at.x, at.y, 0x7dff8a, 260, 60);
      fx.groundRing(at.x, at.y, ringOf(130), 0x7dff8a, 0, 1);
      smoke(scene, at.x, at.y, 0x35502a, pick(scene, 6, 2), 1);
      if (u.alive) callout(scene, at.x, at.y - 118, 'Vỡ Tâm Rễ', '#b6ffb0', 25, 1100);
      shakeScreen(scene, SHAKE_PX.medium, 140);
      sfx.boom();
      break;
    case 'jarRise':
      burst(scene, 'sandGrasp', at.x, at.y + 4, 72, { rate: 1.3 });
      fx.dust(at.x, at.y, pick(scene, 6, 2), 1.3);
      sfx.rumble();
      break;
    case 'jarBreak':
      shatter(scene, at.x, at.y - 46, at.y, [0xe8b04a, 0x8a5a24, 0x3ad0c0, 0xfff0c0], pick(scene, 16, 6));
      fx.groundRing(at.x, at.y, ringOf(110), 0xffd45c, 0, 1);
      if (e.toX !== undefined) orb(scene, { x: at.x, y: at.y - 50 }, mid, 0xffd45c, { soul: true, ms: 720, size: 1.2 });
      else {
        // Đập vỡ thì mạng cất trong bình bay mất.
        orb(scene, { x: at.x, y: at.y - 50 }, { x: at.x + rnd(-60, 60), y: at.y - 330 }, 0xffd45c, { soul: true, ms: 1000, lift: 0, fade: true });
        if (u.alive) callout(scene, at.x, at.y - 118, 'Vỡ bình', '#ffe6a0', 25, 1100);
      }
      sfx.boom();
      break;
    case 'thorn':
      burst(scene, 'rootBurst', to.x, to.y + 4, 40, { rate: 1.7 });
      fx.trail(mid.x, mid.y, to.x, to.y - 70, 'R', 1.2);
      break;
    case 'burn':
      pillar(scene, to.x, to.y + 4, 0xff7a2a, 170, 40, { life: 360 });
      fx.spark(to.x, to.y - 70, 'R', 0.9, 1);
      break;
    case 'reflect':
      ice(scene, to.x, to.y + 4, 38, 0, 2);
      fx.spark(to.x, to.y - 74, 'L', 0.9, 1);
      break;
    case 'soul':
      orb(scene, { x: at.x, y: at.y - 40 }, mid, 0xb08cff, { soul: true, ms: 760 });
      break;
    case 'soulFree': {
      const n = Math.min(8, e.amount ?? 0);
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + ((i - (n - 1) / 2) / Math.max(1, n)) * 2.6;
        orb(scene, mid, { x: mid.x + Math.cos(a) * 260, y: mid.y + Math.sin(a) * 240 }, 0xd9c2ff, { soul: true, ms: 1000, lift: 0, fade: true, delay: i * 45 });
      }
      break;
    }
    case 'overheat':
      callout(scene, u.x, u.y - h - 44, 'Quá nhiệt!', '#ffb36a', 34, 1300);
      pillar(scene, u.x, u.y, 0xff6a1e, h * 2.5, h * 0.7, { life: 800 });
      for (const [i, k] of [0.7, 1.3].entries()) fx.groundRing(u.x, u.y + 2, ringOf(170 * k), 0xff8a3a, i * 110, 0.95);
      sfx.roar();
      break;
    case 'cool':
      callout(scene, u.x, u.y - h - 44, 'Nguội đá: đánh mạnh vào!', '#ffe08a', 28, 1700);
      smoke(scene, u.x, u.y, 0xcfc8c2, pick(scene, 16, 5), 1.5);
      sfx.shield(false);
      break;
    case 'freeze':
      ice(scene, at.x, at.y + 4, 62, 0, 1.3);
      burst(scene, 'frostStar', at.x, at.y, 92, { rate: 1.2 });
      callout(scene, at.x, at.y - 158, 'Đóng băng', '#bfeaff', 25, 1200);
      sfx.shield(false);
      break;
    case 'cocoon':
      burst(scene, 'frostStar', u.x, u.y, 210);
      ice(scene, u.x, u.y + 6, 130, 0, 1.2);
      callout(scene, u.x, u.y - h * 1.35 - 70, 'Phá Kén Băng!', '#e6f8ff', 34, 1800);
      sfx.shield(true);
      break;
    case 'cocoonBreak':
      shatter(scene, u.x, u.y - h * 0.6, u.y, [0xdff6ff, 0x7fcfff, 0xffffff], pick(scene, 30, 10), 1.5);
      burst(scene, 'frostStar', u.x, u.y, 240);
      flashCam(scene, 0xeafaff, 320);
      sfx.shield(false);
      break;
    case 'drain':
      for (let i = 0; i < pick(scene, 3, 1); i++) orb(scene, { x: at.x + rnd(-14, 14), y: at.y - rnd(50, 90) }, mid, 0xa994ff, { delay: i * 70, ms: 620, size: 0.8 });
      break;
    case 'silence':
      callout(scene, at.x, at.y - 158, 'Câm lặng', '#cdbcff', 25, 1200);
      fx.groundRing(at.x, at.y, ringOf(70), 0xa994ff, 0, 0.9);
      break;
    case 'pull':
      burst(scene, 'chains', at.x, at.y, 78);
      sfx.punch('R', 'cross');
      break;
    case 'riddleRight':
      callout(scene, at.x, at.y - 120, 'Chính xác!', '#a8ffbe', 36, 1500);
      scene.hud.panel.boss.answered(sim, true, String(e.amount ?? ''));
      pillar(scene, at.x, at.y, 0x7dffa6, 420, 130, { life: 800 });
      fx.groundRing(at.x, at.y, ringOf(130), 0x7dffa6, 0, 1);
      sfx.correct(1);
      break;
    case 'riddleWrong':
      callout(scene, at.x, at.y - 120, 'Đáp án ở đây', '#a8ffbe', 30, 1900);
      scene.hud.panel.boss.answered(sim, false, String(e.amount ?? ''));
      pillar(scene, at.x, at.y, 0x7dffa6, 360, 120, { life: 1300 });
      sfx.wrong();
      break;
    case 'summon':
      smoke(scene, u.x, u.y, BOSSES[u.boss!.id].id === 'pharaoh' ? 0xb98a3a : 0x2a1448, pick(scene, 8, 3), 1.2);
      fx.groundRing(u.x, u.y + 2, ringOf(200), BOSSES[u.boss!.id].color, 0, 0.8);
      sfx.rumble();
      break;
    default:
      break;
  }
}
