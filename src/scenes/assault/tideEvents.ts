/** Biến sự kiện của Thú triều thành hình ảnh, tiếng và lời báo: đợt quái tới, boss ra sân, từng cú nổ, phần nghỉ giữa các đợt. */
import Phaser from 'phaser';
import { sfx } from '../../audio/Sfx';
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import { toField, toTile, type Pt } from '../../battle/assault/grid';
import { TB } from '../../battle/assault/tideBoss';
import type { ZoneShape } from '../../battle/assault/tideTypes';
import type { RaidEvent } from '../../battle/assault/types';
import { inZone } from '../../battle/assault/zones';
import { SHAKE_PX, shakeScreen } from '../../battle/screenShake';
import { BOSSES, bossMove, type BossId } from '../../config/bosses';
import { TIDE_BOSS } from '../../config/tide';
import { formatNumber } from '../../utils/format';
import { BLOWS, burst, fallArt, FLASH, flashCam, ice, pick, pillar, ringOf, rnd, roarArt, smoke } from '../arena/bossArt';
import { SAFE } from '../arena/bossZones';
import type { AssaultScene } from '../AssaultScene';
import { beastHeight } from './beastView';
import { fillShape, FLAT, wideOf } from './bossZones';
import { seen, sideOf } from './shared';

type Strike = Extract<RaidEvent, { type: 'bossStrike' }>;

/** Trả về false khi sự kiện không thuộc Thú triều. */
export function onTideEvent(scene: AssaultScene, sim: AssaultSim, ev: RaidEvent): boolean {
  const { fx } = scene;
  switch (ev.type) {
    case 'tideSoon':
      soon(scene, sim, ev);
      return true;
    case 'tideWave':
      for (const p of ev.points) {
        fx.groundRing(p.x, p.y, 3.4, 0xff5a4a, 0, 0.95);
        fx.dust(p.x, p.y, fx.reduced ? 5 : 14, 1.6);
      }
      if (ev.points.some((p) => seen(scene, p.x, p.y))) shakeScreen(scene, SHAKE_PX.light, 160);
      sfx.rumble();
      return true;
    case 'tideClear':
      sfx.star(ev.rest ? 2 : 0);
      scene.hud.tide?.cleared(ev.n, ev.rest);
      scene.loadAhead(ev.n + 1);
      return true;
    case 'mend':
      fx.groundRing(ev.x, ev.y, 1.5, 0x7dffa6, 0, 0.75);
      return true;
    case 'guardBack':
      fx.groundRing(ev.x, ev.y + 2, 0.9, 0x7dffa6, 0, 0.9);
      fx.dust(ev.x, ev.y, 3, 0.8);
      return true;
    case 'rise': {
      const u = sim.unit(ev.unit);
      smoke(scene, ev.x, ev.y, 0xd9b36a, pick(scene, 6, 2), 0.9);
      fx.groundRing(ev.x, ev.y + 2, 1.3, 0xffd45c, 0, 0.9);
      if (u?.beast !== 'pharaoh') return true;
      sfx.roar();
      scene.hud.tide?.title({ small: 'Chưa xong đâu', big: `${BOSSES.pharaoh.name} đứng dậy`, css: BOSSES.pharaoh.css, ms: 2400 });
      return true;
    }
    case 'bossHide':
    case 'bossShow':
      smoke(scene, ev.x, ev.y, 0x4a2b8a, pick(scene, 9, 3), 1.2);
      fx.groundRing(ev.x, ev.y + 2, 1.7, 0xa06bff, 0, 0.9);
      if (seen(scene, ev.x, ev.y)) sfx.whoosh();
      return true;
    case 'bossCall':
      fx.groundRing(ev.x, ev.y + 2, 2, 0xffd45c, 0, 0.9);
      fx.dust(ev.x, ev.y, pick(scene, 8, 3), 1.2);
      return true;
    case 'venom':
      if (seen(scene, ev.x, ev.y, 0)) fx.number(ev.x, ev.y - 88, formatNumber(ev.amount), 'enemy', '#c8f06a');
      return true;
    case 'bossEnter':
      enter(scene, ev.boss, ev, !!sim.field);
      return true;
    case 'bossDown':
      down(scene, ev.boss, ev);
      return true;
    case 'bossPhase':
      phase(scene, ev.boss, ev.phase, ev);
      return true;
    case 'bossMove':
      begin(scene, sim, ev);
      return true;
    case 'bossStrike':
      strike(scene, sim, ev);
      return true;
    case 'pulled':
      fx.dust(ev.x, ev.y, 4, 1);
      if (seen(scene, ev.x, ev.y)) sfx.whoosh();
      return true;
    default:
      return false;
  }
}

// ------------------------------------------------------------ đợt quái và boss ra sân

/** Nối các hướng thành một câu: "phía trên, bên trái và góc dưới bên phải". */
const listed = (parts: readonly string[]): string => (parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} và ${parts[parts.length - 1]}`);

function soon(scene: AssaultScene, sim: AssaultSim, ev: Extract<RaidEvent, { type: 'tideSoon' }>): void {
  const from = listed([...new Set(ev.points.map((p) => sideOf(sim, p.x, p.y)))]);
  const boss = listed(ev.bosses.map((id) => BOSSES[id].name));
  scene.landing.show(ev.points, sim.time + ev.inMs);
  scene.hud.tide?.note(`Đợt ${ev.n}: ${boss ? `${boss} dẫn ${ev.leg}` : ev.leg} tới từ ${from}`, ev.inMs + 600, 'bad');
  sfx.horn();
  if (boss) sfx.rumble();
}

function enter(scene: AssaultScene, id: BossId, at: Pt, field: boolean): void {
  const { fx } = scene;
  const def = BOSSES[id];
  const h = beastHeight(id);
  sfx.roar();
  sfx.boom();
  shakeScreen(scene, SHAKE_PX.heavy, 220);
  for (const [i, k] of [1, 1.7, 2.6].entries()) fx.groundRing(at.x, at.y + 2, ringOf(120 * k), i % 2 ? 0xffffff : def.color, i * 140, 0.95);
  pillar(scene, at.x, at.y, def.color, h * 2.6, h * 0.7, { life: 900, alpha: 0.75 });
  fx.dust(at.x, at.y, pick(scene, 14, 4), 1.9);
  scene.hud.tide?.title({ small: field ? 'Boss xuất hiện' : 'Boss xông vào làng', big: def.name, line: def.phases[0].cry, css: def.css, ms: 2800 });
}

function down(scene: AssaultScene, id: BossId, at: Pt): void {
  const def = BOSSES[id];
  sfx.roar();
  sfx.boom();
  shakeScreen(scene, SHAKE_PX.heavy, 180);
  fallArt(scene, at.x, at.y, beastHeight(id), def.color);
  scene.hud.tide?.title({ small: 'Đã hạ boss', big: def.name, css: def.css, ms: 2200 });
}

function phase(scene: AssaultScene, id: BossId, n: number, at: Pt): void {
  const def = BOSSES[id];
  const p = def.phases[n - 1];
  sfx.roar();
  sfx.boom();
  shakeScreen(scene, SHAKE_PX.heavy, 160);
  roarArt(scene, at.x, at.y, beastHeight(id), wideOf(TIDE_BOSS.roarTiles), def.color);
  scene.hud.tide?.title({ small: `${def.name}, giai đoạn ${n}`, big: p.name, line: p.cry, css: def.css, ms: 2600 });
}

function begin(scene: AssaultScene, sim: AssaultSim, ev: Extract<RaidEvent, { type: 'bossMove' }>): void {
  const u = sim.unit(ev.unit);
  if (!u) return;
  if (!bossMove(ev.move)?.big) {
    if (seen(scene, u.x, u.y)) sfx.charge(Math.min(500, ev.inMs * 0.6));
    return;
  }
  sfx.roar();
  sfx.charge(Math.min(900, ev.inMs));
  const { color } = BOSSES[ev.boss];
  scene.fx.groundRing(u.x, u.y + 2, ringOf(190), color, 0, 0.9);
  scene.fx.groundRing(u.x, u.y + 2, ringOf(280), color, 130, 0.6);
}

// ------------------------------------------------------------ cú nổ

/** Loé sáng đúng hình vùng vừa nổ, để thấy rõ chỗ nào trúng. Vòng an toàn sáng thêm một nhịp. */
function flashZone(scene: AssaultScene, z: ZoneShape, color: number, alpha: number): void {
  const g = scene.add.graphics().setDepth(1.7).setBlendMode(Phaser.BlendModes.ADD);
  fillShape(g, z, color, 1);
  scene.fx.add([g], 280, (u) => g.setAlpha(alpha * (1 - u) ** 3 * (scene.fx.reduced ? 0.5 : 1)));
  if (!z.safe?.length) return;
  const ring = scene.add.graphics().setDepth(1.75);
  for (const s of z.safe) {
    const c = toField(s.x, s.y);
    const w = 2 * wideOf(s.r);
    ring.lineStyle(8, 0x052815, 0.6).strokeEllipse(c.x, c.y, w, w * FLAT, 48);
    ring.lineStyle(4.5, SAFE, 1).strokeEllipse(c.x, c.y, w, w * FLAT, 48);
  }
  scene.fx.add([ring], 620, (u) => ring.setAlpha(1 - u));
}

/** Các điểm rải đều trên một vành khăn. */
function around(z: ZoneShape, n: number, fn: (x: number, y: number, i: number) => void): void {
  const mid = ((z.inner ?? 0) + z.r) / 2;
  const off = Math.random() * Math.PI;
  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * Math.PI * 2;
    const p = toField(z.x + Math.cos(a) * mid, z.y + Math.sin(a) * mid);
    fn(p.x, p.y, i);
  }
}

/** Các điểm rải khắp vùng, cách nhau chừng `step` ô, chừa chỗ an toàn. */
function scatter(scene: AssaultScene, z: ZoneShape, step: number, clear: number, fn: (x: number, y: number) => void): void {
  const gap = scene.fx.reduced ? step * 1.8 : step;
  for (let y = -z.r + gap / 2; y < z.r; y += gap) {
    for (let x = -z.r + gap / 2; x < z.r; x += gap) {
      const p = { x: z.x + x + rnd(-0.4, 0.4), y: z.y + y + rnd(-0.4, 0.4) };
      if (!inZone(z, p, -clear)) continue;
      const f = toField(p.x, p.y);
      fn(f.x, f.y);
    }
  }
}

/** Các điểm dọc theo một vệt thẳng, `k` chạy 0..1 từ chân tới đầu vệt. */
function along(z: ZoneShape, n: number, fn: (x: number, y: number, k: number) => void): void {
  const [c, s] = [Math.cos(z.angle ?? 0), Math.sin(z.angle ?? 0)];
  for (let i = 0; i < n; i++) {
    const k = (i + 0.6) / n;
    const f = toField(z.x + c * k * (z.len ?? 0), z.y + s * k * (z.len ?? 0));
    fn(f.x, f.y, k);
  }
}

function strike(scene: AssaultScene, sim: AssaultSim, ev: Strike): void {
  const { fx } = scene;
  const z = ev.zone;
  const c = toField(z.x, z.y);
  const r = wideOf(z.r);
  if (ev.tick > 0) return linger(scene, ev, c, r);
  // Vũng dung nham đọng lại sau cú búa: mặt đất đã tự vẽ.
  if (ev.move === 'lavaHammer' && z.r < TB.slamR * 0.9) return void fx.groundRing(c.x, c.y, ringOf(r), 0xff7a2a, 0, 0.8);
  scene.beasts?.lastHit.set(ev.unit, ev.t);
  // Cú nổ ở góc làng không nhìn thấy thì khỏi rung, khỏi kêu.
  const here = seen(scene, c.x, c.y, Math.max(120, r * 0.7));
  const shake = (px: number, ms: number) => here && shakeScreen(scene, px, ms);
  const blow = BLOWS[ev.move];
  flashZone(scene, z, FLASH[ev.boss], blow || z.shape === 'line' ? 0.55 : 0.4);
  if (blow) {
    burst(scene, blow.fx, c.x, c.y, r * (blow.k ?? 1), { rate: blow.rate });
    if (blow.rocks) fx.rocks(c.x, c.y, pick(scene, blow.rocks, 2), 0, 1.1);
    if (blow.dust) fx.dust(c.x, c.y, pick(scene, blow.dust, 2), 1.3);
    if (blow.shake === 2) fx.groundRing(c.x, c.y, ringOf(r * 1.25), FLASH[ev.boss], 40, 0.9);
    if (blow.shake) shake(blow.shake === 2 ? SHAKE_PX.heavy : SHAKE_PX.medium, 130);
    if (here) (blow.shake ? sfx.boom() : sfx.rumble());
  }
  special(scene, ev, c, r, here, shake);
  // Tướng người chơi đang lái ăn trọn đòn: loé đỏ cả màn.
  const lead = sim.commander;
  if (scene.piloting && lead && lead.hurtAt === ev.t && inZone(z, toTile(lead.x, lead.y))) flashCam(scene, 0xff3a2a, 190);
}

/** Phần riêng của các chiêu có hình khác một vụ nổ tròn. */
function special(scene: AssaultScene, ev: Strike, c: Pt, r: number, here: boolean, shake: (px: number, ms: number) => void): void {
  const { fx } = scene;
  const z = ev.zone;
  const boom = () => here && sfx.boom();
  /** Cả một góc làng nổ: rung mạnh, loé sáng. */
  const big = (color: number) => {
    shake(SHAKE_PX.heavy, 170);
    if (here) flashCam(scene, color, 380);
    sfx.boom();
    sfx.rumble();
  };
  switch (ev.move) {
    case 'forestWrath':
      scatter(scene, z, 2.5, 0.5, (x, y) => burst(scene, 'wrath', x, y, 118, { delay: rnd(0, 170) }));
      big(0x9be36a);
      break;
    case 'darkHammer':
      if (z.shape === 'circle') {
        burst(scene, 'quake', c.x, c.y, r * 1.05);
        fx.rocks(c.x, c.y, pick(scene, 8, 2), 0, 1.2);
        shake(SHAKE_PX.heavy, 150);
      } else {
        const half = wideOf(z.r - (z.inner ?? 0)) / 2;
        around(z, pick(scene, Math.round(z.r * 4), 6), (x, y, i) => {
          if (i % 2) pillar(scene, x, y, 0x9a62ff, 130, 30, { delay: rnd(0, 60) });
          else burst(scene, 'quake', x, y, half * 1.15, { rate: 1.25, delay: rnd(0, 50), alpha: 0.9 });
        });
        fx.groundRing(c.x, c.y, ringOf(r), 0xc79bff, 0, 0.9);
        shake(SHAKE_PX.medium, 130);
      }
      boom();
      break;
    case 'blackHole':
      burst(scene, 'hole', c.x, c.y, r * 1.15, { from: 12, rate: 0.6 });
      burst(scene, 'quake', c.x, c.y, r * 1.3, { delay: 40 });
      around({ ...z, inner: z.r * 0.7 }, pick(scene, 9, 4), (x, y) => pillar(scene, x, y, 0xa06bff, 240, 44, { delay: rnd(30, 150) }));
      fx.groundRing(c.x, c.y, ringOf(r * 1.7), 0xb48cff, 60, 0.9);
      fx.rocks(c.x, c.y, pick(scene, 12, 3), 0, 1.4);
      big(0x9a62ff);
      break;
    case 'lavaHammer':
      around({ ...z, inner: z.r * 0.6 }, pick(scene, 7, 3), (x, y) => pillar(scene, x, y, 0xff7a2a, rnd(90, 160), 24, { delay: rnd(0, 90) }));
      break;
    case 'fireChain':
      // Dây xích đã phóng từ lúc báo trước (bossZones).
      if (here) sfx.whoosh();
      shake(SHAKE_PX.medium, 130);
      break;
    case 'meteorRain':
      // Thiên thạch đã rơi từ lúc báo trước (bossZones), ở đây chỉ còn cú chạm đất.
      fx.groundRing(c.x, c.y, ringOf(r * 1.15), 0xffa04a, 0, 0.9);
      fx.rocks(c.x, c.y, pick(scene, 5, 1), 0, 1);
      shake(SHAKE_PX.medium, 110);
      boom();
      break;
    case 'fireRings': {
      const half = wideOf(z.r - (z.inner ?? 0)) / 2;
      if (!z.inner) {
        burst(scene, 'magma', c.x, c.y, r * 1.05);
        fx.rocks(c.x, c.y, pick(scene, 9, 3), 0, 1.2);
      } else {
        around(z, pick(scene, Math.round(z.r * 3.2), 7), (x, y, i) => {
          if (i % 2) pillar(scene, x, y, 0xff7a2a, rnd(150, 220), 38, { delay: rnd(0, 70) });
          else burst(scene, 'magma', x, y, half * 1.1, { rate: 1.2, delay: rnd(0, 50) });
        });
      }
      shake(SHAKE_PX.heavy, 140);
      boom();
      break;
    }
    case 'iceLance':
      // Băng mọc nối nhau từ tay Nữ Hoàng ra đầu ngọn thương, cụm sau to hơn cụm trước.
      along(z, pick(scene, 8, 4), (x, y, k) => ice(scene, x, y, wideOf(z.r) * (1.1 + 0.5 * k), k * 190, 1.8));
      if (here) {
        sfx.whoosh();
        sfx.shield(false);
      }
      shake(SHAKE_PX.medium, 130);
      break;
    case 'iceBloom':
      ice(scene, c.x, c.y, r * 0.72, 40, 1.4);
      fx.groundRing(c.x, c.y, ringOf(r), 0xbfeaff, 0, 0.9);
      break;
    case 'blizzardEye':
      scatter(scene, z, 3, 0.3, (x, y) => burst(scene, 'blizzard', x, y, 130, { delay: rnd(0, 160) }));
      if (here) flashCam(scene, 0xdff4ff, 420);
      shake(SHAKE_PX.heavy, 150);
      sfx.whoosh();
      sfx.rumble();
      break;
    case 'sunSweep':
      // Hàng cột sáng mọc dọc theo tia, từ chân Pharaoh ra ngoài.
      along(z, pick(scene, 7, 4), (x, y, k) => pillar(scene, x, y, 0xffb63a, 230, 46, { delay: k * 90, life: 430 }));
      along(z, pick(scene, 4, 2), (x, y, k) => burst(scene, 'sunfall', x, y, wideOf(z.r) * 1.15, { delay: k * 90, rate: 1.2 }));
      shake(SHAKE_PX.medium, 120);
      boom();
      break;
    case 'sunMark':
      pillar(scene, c.x, c.y, 0xffc23a, 640, 130, { life: 640 });
      if (here) flashCam(scene, 0xffdc8a, 260);
      break;
    case 'hushBell':
      burst(scene, 'mind', c.x, c.y, r);
      for (const [i, k] of [0.6, 0.9, 1.15].entries()) fx.groundRing(c.x, c.y, ringOf(r * k), 0xc9b4ff, i * 70, 0.9);
      shake(SHAKE_PX.medium, 140);
      if (here) sfx.shield(true);
      boom();
      break;
    case 'memoryTide':
      if (z.inner) around(z, pick(scene, Math.round(z.r * 2.6), 6), (x, y) => burst(scene, 'mind', x, y, wideOf(TB.tideStep) * 0.62, { delay: rnd(0, 80) }));
      else burst(scene, 'mind', c.x, c.y, r * 1.1);
      fx.groundRing(c.x, c.y, ringOf(r), 0xa994ff, 0, 0.9);
      shake(SHAKE_PX.medium, 140);
      boom();
      break;
    default:
      break;
  }
}

/** Vùng đọng cắn thêm một nhịp: chỉ vài hạt nhỏ, vì hình chính do bossZones vẽ liên tục. */
function linger(scene: AssaultScene, ev: Strike, c: Pt, r: number): void {
  const { fx } = scene;
  if (ev.move === 'raBeam') {
    fx.dust(c.x, c.y, 2, 1);
    fx.groundRing(c.x, c.y, ringOf(r * 1.1), 0xffc04a, 0, 0.6);
  } else if (ev.move === 'lavaHammer' && ev.hits && !fx.reduced) fx.spark(c.x + rnd(-40, 40), c.y - 10, 'R', 0.7, 1);
}
