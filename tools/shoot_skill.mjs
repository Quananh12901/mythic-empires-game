/**
 * Chụp một chiêu tướng thành tấm nhiều khung để xem chất lượng hiệu ứng. Chạy trên trình duyệt ẩn, hồ sơ trống,
 * nên không đụng bản lưu của ai. Cần máy chủ dev đang chạy và Chrome trên máy.
 *
 *   node tools/shoot_skill.mjs <tướng> <chiêu> [--scene arena|assault] [--level 100] [--size 1280x720|375x812]
 *        [--at 0,80,160,...] [--crop] [--foe wukong] [--out tệp.png] [--url http://localhost:5176]
 *
 * <chiêu>: 1 2 3 (nút chiêu), basic, hoặc biểu thức JS nhận `sim` (ví dụ "sim.castTransform()").
 * Thêm --perf thì đo thời gian vẽ mỗi khung thay cho chụp ảnh.
 * Thêm --sub <tướng> thì chụp chiêu của Phó tướng đó (<tướng> đầu vẫn là tướng cầm), --scene tide là Thú triều.
 * Tham số --pre là biểu thức JS chạy trước chiêu, --wait số ms trận chạy trước chiêu.
 */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, rmdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, tmpdir } from 'node:os';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
const [hero, skill] = argv;
if (!hero || !skill) { console.error('Thiếu tham số: node tools/shoot_skill.mjs <tướng> <chiêu>'); process.exit(2); }
const base = opt('url', 'http://localhost:5176');
const [W, H] = opt('size', '1280x720').split('x').map(Number);
const times = opt('at', '0,80,160,240,320,400,500,600,720,850,1000,1200').split(',').map(Number);
const out = opt('out', `shot-${hero}-${/^\w+$/.test(skill) ? skill : 'x'}.png`);
const tide = opt('scene', 'arena') === 'tide', sub = opt('sub', null);
const sceneKey = { arena: 'Arena', assault: 'Assault', tide: 'Assault' }[opt('scene', 'arena')];

function playwright() {
  const cache = join(homedir(), 'AppData/Local/npm-cache/_npx');
  const roots = [process.cwd(), ...(existsSync(cache) ? readdirSync(cache).map((d) => join(cache, d)) : [])];
  for (const r of roots) if (existsSync(join(r, 'node_modules/playwright-core'))) return createRequire(join(r, 'x.js'))('playwright-core');
  throw new Error('Không thấy playwright-core. Chạy một lần: npx playwright --version');
}

// Nhiều người chụp cùng lúc: tối đa 3 trình duyệt chạy một lượt để máy không nghẽn.
async function takeSlot() {
  for (;;) {
    for (let i = 0; i < 3; i++) {
      const dir = join(tmpdir(), `mythic-shoot-${i}`);
      try {
        if (existsSync(dir) && Date.now() - statSync(dir).mtimeMs > 120_000) rmdirSync(dir);
        mkdirSync(dir);
        process.on('exit', () => { try { rmdirSync(dir); } catch { /* đã gỡ */ } });
        return;
      } catch { /* đang có người dùng */ }
    }
    await new Promise((r) => setTimeout(r, 700));
  }
}

const { chromium } = playwright();
await takeSlot();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--mute-audio', '--ignore-gpu-blocklist'] });
const timer = setTimeout(() => { console.error('Quá 80 giây, dừng.'); void browser.close().finally(() => process.exit(3)); }, 80_000);
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  // Cắt kênh tự tải lại của Vite: người khác lưu file giữa chừng không làm trang đang chụp tải lại.
  await page.addInitScript(() => { window.WebSocket = class { addEventListener() {} removeEventListener() {} send() {} close() {} }; });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 400)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  await page.goto(`${base}/?dev`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__bus && window.__mythic && window.__phaser?.scene.isActive('World') && !document.querySelector('#loading:not(.done)'), null, { timeout: 45_000 });
  await page.evaluate(({ hero, foe, level, sceneKey, tide, sub }) => {
    const m = window.__mythic, g = window.__phaser;
    if (sceneKey === 'Arena') {
      // Vào thẳng cảnh với cấp cho trước: đổi cấp qua bản lưu sẽ bật màn thức tỉnh che hết trận.
      document.body.classList.add('in-arena');
      document.querySelectorAll('.modal-close').forEach((el) => el.click());
      g.scene.sleep('World');
      g.scene.start('Arena', { heroId: hero, level, allies: sub ? [{ heroId: sub, level }] : [], dev: true, duel: { heroId: foe, level } });
      return;
    }
    m.heroes.devGrant?.(hero);
    m.heroes.devSetLevel(hero, level);
    m.heroes.setTeamSlot(0, hero);
    if (sub) {
      m.heroes.teamSlots = () => 5;
      m.heroes.devGrant?.(sub);
      m.heroes.devSetLevel(sub, level);
      m.heroes.setTeamSlot(1, sub);
    }
    window.__bus.emit('ui:enterAssault', tide ? { kind: 'tide' } : { kind: 'village', no: 1 });
  }, { hero, foe: opt('foe', hero === 'lubu' ? 'kael' : 'lubu'), level: Number(opt('level', '100')), sceneKey, tide, sub });
  await page.waitForFunction((k) => window.__phaser.scene.isActive(k) && window.__phaser.scene.getScene(k).sim && !document.querySelector('.curtain') && document.querySelector('.prep-act .btn-gold, .raid-ui .rd-cards'), sceneKey, { timeout: 40_000 });
  await page.waitForTimeout(400);
  for (let i = 0; i < 4; i++) {
    if (sceneKey === 'Arena') await page.evaluate(() => window.__phaser.scene.getScene('Arena').phase === 'deploy' && document.querySelector('.prep-act .btn-gold')?.click());
    else await page.mouse.click(W / 2, 40);
    await page.waitForTimeout(250);
  }
  const extra = opt('ready', '');
  if (extra) await page.evaluate((c) => new Function('scene', 'sim', c)(window.__phaser.scene.getScene('Assault') ?? null, null), extra);
  await page.waitForTimeout(700);
  // Từ đây trận chỉ chạy khi được bảo: ngắt vòng lặp của Phaser rồi bước tay 1/60 giây.
  await page.evaluate(({ k, wait, pre, live }) => {
    const g = window.__phaser, scene = g.scene.getScene(k);
    g.loop.stop();
    let t = performance.now() + 1000;
    window.__step = (ms) => { for (let left = ms; left > 0; left -= 1000 / 60) { t += 1000 / 60; g.step(t, 1000 / 60); } };
    // Chờ hết màn dàn trận và đếm ngược.
    for (let i = 0; i < 900 && scene.phase !== undefined && scene.phase !== 'fight'; i++) window.__step(17);
    window.__step(wait);
    const sim = scene.sim, hero = sim.hero ?? sim.commander;
    if (hero) { hero.energy = 100; if (hero.maxHp) hero.hp = hero.maxHp; }
    if (sim.foe) for (const u of sim.units) if (u.team !== 'hero') { u.hp = u.maxHp = u.maxHp * 50; }
    // Đối thủ đứng yên để chỉ thấy hiệu ứng của chiêu cần xem. Thêm --live nếu muốn đánh nhau thật.
    sim.setAutoSkill?.(false);
    if (sim.foe && !live) sim.foe.hero.stunnedUntil = 1e9;
    if (pre) new Function('sim', 'scene', pre)(sim, scene);
  }, { k: sceneKey, wait: Number(opt('wait', '1200')), pre: opt('pre', ''), live: argv.includes('--live') });
  const cast = await page.evaluate(({ k, skill, sub }) => {
    const scene = window.__phaser.scene.getScene(k), sim = scene.sim;
    if (sub) {
      // Chỉ để ô chiêu cần xem sẵn sàng rồi chờ Phó tướng tự ra chiêu.
      if (k === 'Assault') sim.begin?.();
      if (!sim.allyHeroes.length) return 'KHÔNG CÓ PHÓ TƯỚNG';
      for (let i = 0; i < 4000; i++) {
        const a = sim.allyHeroes.find((o) => o.heroId === sub);
        if (sim.blessings?.offer) sim.pickBlessing(sim.blessings.offer[0]);
        if (a) {
          a.hp = a.maxHp;
          if (a.actionKind === 'skill' + skill || (skill === 'basic' && a.actionKind === 'basic') || (skill === 't' && a.actionKind === 'transform')) {
            const cam = scene.cameras.main;
            if (k === 'Assault') { cam.setZoom(Math.max(cam.zoom, 1.3)); cam.centerOn(a.x, a.y - 40); }
            return `${sub}:${a.castSkill?.skillId ?? a.actionKind}${a.dragon ? ' (rồng)' : ''}`;
          }
          a.skillCd = [0, 1, 2, 3].map((n) => (n === Number(skill) ? 0 : 1e9));
        }
        if (k === 'Assault') for (const u of sim.units) if (u.side === 'enemy' && u.alive) u.hp = u.maxHp = Math.max(u.maxHp, 1e6);
        window.__step(16);
      }
      return 'PHÓ TƯỚNG KHÔNG RA CHIÊU ' + JSON.stringify(sim.allyHeroes.map((a) => [a.heroId, a.alive, a.actionKind, a.dragon]));
    }
    if (skill === 'basic') return 'basic';
    const n = Number(skill);
    if (k === 'Assault') {
      // Thả tướng sát làng, cầm lái, chờ tới gần địch rồi bấm chiêu.
      const id = scene.leader.heroId;
      const mid = sim.homes?.[0] ?? { x: 1140, y: 641 };
      let spot = null;
      for (let r = 60; r < 1400 && !spot; r += 30) for (let d = 0; d < 24 && !spot; d++) {
        const x = mid.x + Math.cos((d / 24) * 6.283) * r, y = mid.y + Math.sin((d / 24) * 6.283) * r * 0.6;
        if (sim.canDrop(x, y)) spot = { x, y };
      }
      if (!spot || !sim.deployHero(id, spot.x, spot.y)) return 'KHÔNG THẢ ĐƯỢC TƯỚNG ' + JSON.stringify(spot);
      window.__step(2600);
      const st = () => sim.cmdState, c = sim.commander;
      sim.setAutoSkill?.(false);
      scene.setPiloting?.(true);
      if (c) { c.maxHp *= 50; c.hp = c.maxHp; }
      const ask = { kael: ['requestCombo', 'requestUltimate', 'requestTransform'], wukong: ['requestUltimate', 'requestTransform', 'requestTransform'] }[id]?.[n - 1] ?? `requestSkill${n}`;
      const box = scene.cameras.main;
      for (let i = 0; i < 400; i++) {
        if (i === 0 && c) { box.setZoom(Math.max(box.zoom, 1.1)); box.centerOn(c.x, c.y - 40); }
        if (!st()?.cast) { st().energy = 100; for (const key of Object.keys(st().cooldowns ?? {})) st().cooldowns[key] = 0; sim[ask]?.(); }
        window.__step(16);
        if (st()?.cast) return String(st().cast.kind);
      }
      return 'KHÔNG BẤM ĐƯỢC ' + JSON.stringify([ask, typeof sim[ask], Object.keys(st() ?? {})]);
    }
    const code = n ? null : skill;
    if (code) return JSON.stringify(new Function('sim', 'scene', `return (${code})`)(sim, scene) ?? 'ok');
    // Mỗi tướng một cách gọi chiêu: tướng 3 nút dùng requestSkill, Kael và Ngộ Không có tên riêng.
    const names = { kael: ['requestCombo', 'requestUltimate', 'requestTransform'], wukong: ['requestUltimate', 'requestTransform', 'requestTransform'] }[sim.heroId];
    const ask = names?.[n - 1] ?? `requestSkill${n}`;
    const want = { kael: /combo|rampage|ultimate|chase|storm|avatar/i, wukong: /clone|havoc/ }[sim.heroId] ?? new RegExp(`Skill${n}|saint|stomp|fists|channel`, 'i');
    let asked = false;
    for (let i = 0; i < 420; i++) {
      const h = sim.hero;
      if (asked && h.action && want.test(h.action.kind)) return h.action.kind;
      if ((!h.action || /Channel/.test(h.action.kind)) && !asked) {
        h.energy = 100;
        for (const c of Object.keys(h.cooldowns)) h.cooldowns[c] = c === 'cloud' || c === 'spin' ? 1e9 : 0;
        asked = sim[ask]();
      }
      window.__step(16);
    }
    return 'KHÔNG BẤM ĐƯỢC: ' + JSON.stringify([scene.phase, sim.heroId, sim.time, asked, sim.hero.action?.kind, sim[ask.replace('request', 'can')]?.()]);
  }, { k: sceneKey, skill, sub });
  if (argv.includes('--perf')) {
    // Đo thời gian mỗi khung (CPU và GPU) trong 2 giây từ lúc bấm chiêu, thay cho chụp ảnh.
    const ms = await page.evaluate(() => {
      const gl = window.__phaser.renderer.gl, px = new Uint8Array(4), out = []; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // chờ hết việc vẽ còn tồn
      for (let i = 0; i < 120; i++) {
        const t = performance.now();
        window.__step(16);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        out.push(performance.now() - t);
      }
      return out;
    });
    const sorted = [...ms].sort((x, y) => x - y), at = (q) => +sorted[Math.floor(q * (sorted.length - 1))].toFixed(1);
    console.log(JSON.stringify({ hero, skill, cast, trungVi: at(0.5), p95: at(0.95), caoNhat: at(1), khungCham: ms.map((v, i) => [i * 17, +v.toFixed(0)]).filter(([, v]) => v > 33), errors: errors.slice(0, 3) }));
    process.exitCode = 0;
  } else {
  const shots = [];
  let now = 0;
  for (const t of times) {
    await page.evaluate((ms) => window.__step(ms), Math.max(1, t - now));
    now = t;
    shots.push((await page.screenshot({ type: 'jpeg', quality: 90 })).toString('base64'));
  }
  const cols = W > H ? 3 : 6, w = W > H ? 640 : 300, h = Math.round((w * H) / W);
  const sheet = await browser.newPage({ viewport: { width: cols * w, height: Math.ceil(shots.length / cols) * h } });
  await sheet.setContent(`<body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(${cols},${w}px);font:700 18px sans-serif;color:#fff">${shots.map((s, i) => `<div style="position:relative;height:${h}px"><img src="data:image/jpeg;base64,${s}" width="${w}" height="${h}"><b style="position:absolute;left:6px;top:4px;text-shadow:0 0 4px #000">${times[i]} ms</b></div>`).join('')}</body>`);
  await sheet.screenshot({ path: out });
  console.log(JSON.stringify({ out, cast, errors: errors.slice(0, 5) }));
  }
} finally {
  clearTimeout(timer);
  await browser.close();
}
