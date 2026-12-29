import '@fontsource/philosopher/400.css';
import '@fontsource/philosopher/700.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import './styles/main.css';
import './styles/account.css';
import './styles/title.css';
import './styles/kingdom.css';
import './styles/battle.css';
import './styles/warRoom.css';
import './styles/campaign.css';
import './styles/result.css';
import './styles/story.css';
import './styles/wits.css';
import './styles/hall.css';
import './styles/wish.css';
import './styles/quiz.css';
import './styles/figures.css';
import './styles/modes.css';
import './styles/squad.css';
import './styles/prep.css';
import './styles/assault.css';
import './styles/pvp.css';
import './styles/boss.css';
import './styles/layout.css';
import './styles/study.css';
import { showTitle } from './account/TitleScreen';

import Phaser from 'phaser';
import { setupGameAudio } from './audio/gameAudio';
import { accountApi, ApiError, type RemoteSave } from './account/api';
import { pickCiv, pickSave, showFatal, signIn } from './account/AccountScreen';
import { planStartSave } from './account/startPlan';
import { CloudSync } from './account/CloudSync';
import { greetPvp } from './account/pvp';
import { setAccount } from './account/session';
import type { CivId } from './config/civilizations';
import { DEV_SAVE_KEY, GUEST_SAVE_KEY } from './config/constants';
import { heroTrial } from './ui/dev/HeroTrial';
import { PROLOGUE } from './config/prologue';
import { setHeroViewer } from './config/exclusive';
import { bus } from './core/EventBus';
import { GameContext, setGame } from './core/GameContext';
import type { SaveData } from './core/types';
import type { TerritoryEvent } from './systems/TerritoryManager';
import { AnimLabScene } from './scenes/AnimLabScene';
import { WukongLabScene } from './scenes/WukongLabScene';
import { ArenaScene, type ArenaData } from './scenes/ArenaScene';
import { AssaultScene } from './scenes/AssaultScene';
import type { AssaultData } from './scenes/assault/shared';
import { BootScene, warmVillage } from './scenes/BootScene';
import { DefenseScene, type DefenseData } from './scenes/DefenseScene';
import { WorldScene } from './scenes/WorldScene';
import { SharpnessGuard } from './systems/sharpness';
import { accountSaveKey, applyCiv, claimDeviceSave, heroesFor, readDeviceSave, SaveManager, sessionStore, type LoadResult } from './systems/SaveManager';
import { setupDevPanel } from './ui/dev/DevPanel';
import { setupEvolutionBanner } from './ui/EvolutionBanner';
import { setupAgeMoments } from './ui/story/Ages';
import { playIntroFilm } from './ui/story/IntroFilm';
import { setupLevelUp } from './ui/story/LevelUp';
import { blinkHome, CURTAIN_IN_MS, showCurtain, type CurtainInfo } from './ui/battle/Curtain';
import { arenaCurtain, assaultCurtain, defenseCurtain } from './ui/battle/curtainInfo';
import { initDailyQuests } from './systems/DailyQuestManager';
import { Hud } from './ui/Hud';
import { closeAllModals } from './ui/Modal';
import { showHeroJoin } from './ui/heroes/HeroJoin';
import { showSyncStopped } from './ui/syncStopped';
import { openArmy } from './ui/panels/ArmyPanel';
import { openCampaign } from './ui/panels/CampaignPanel';
import { initHeroAwakening, openHeroes } from './ui/panels/HeroPanel';
import { openLearning } from './ui/panels/LearningPanel';
import { preloadHeroArt } from './ui/preloadImages';
import { setupToasts, toast } from './ui/Toast';
import { useLightArcs } from './world/lightArcs';
import { useOffThreadImages } from './world/offThreadImages';

const MAX_DPR = 2;
const currentDpr = () => Math.min(window.devicePixelRatio || 1, MAX_DPR);

async function waitForFonts(): Promise<void> {
  const fonts = ['800 16px "Be Vietnam Pro"', '700 16px "Be Vietnam Pro"', '700 16px "Philosopher"'];
  const timeout = new Promise<void>((r) => setTimeout(r, 2500));
  await Promise.race([Promise.all(fonts.map((f) => document.fonts.load(f, 'Ạầẩ'))).then(() => undefined), timeout]);
}

/** Mở trang với ?dev để vào chế độ nhà phát triển, dùng khoá lưu riêng. */
const DEV_MODE = new URLSearchParams(location.search).has('dev');
/** Chế độ nhà phát triển có thể bỏ qua đăng nhập. `?dev&auth` để thử đăng nhập khi đang phát triển. */
const SHOW_MENU = !DEV_MODE || new URLSearchParams(location.search).has('auth');
/**
 * Công cụ sửa số liệu (`__mythic` trên console, bảng nhà phát triển) chỉ bật khi chạy máy chủ phát triển,
 * hoặc ở `?dev` không đăng nhập (bản lưu chỉ nằm trên máy). Trang thật đã đăng nhập thì không có,
 * để không ai tự cộng tài nguyên rồi đồng bộ lên máy chủ.
 */
const CHEATS_ALLOWED = import.meta.env.DEV || !SHOW_MENU;

interface OpenedSave {
  saves: SaveManager;
  loaded: LoadResult;
  sync?: CloudSync;
  /** Thông báo về đồng bộ khi mở game, hiện sau khi tải xong. */
  notice?: string;
}

/**
 * Đăng nhập, lấy bản lưu của tài khoản (bản trên máy chủ hay bản trên máy, bản nào mới hơn thì dùng),
 * và cho tài khoản mới chọn nền văn minh.
 */
async function openAccountSave(): Promise<OpenedSave> {
  const session = await signIn();
  // Đặt trước khi đọc bản lưu: tướng độc quyền của tài khoản khác bị gỡ ngay khi nạp.
  setHeroViewer(session.username);
  const saves = new SaveManager(undefined, { key: accountSaveKey(session.username), migrateLegacy: false });
  let remote: RemoteSave = { save: null, updatedAt: 0 };
  if (!session.offline) {
    try {
      remote = await accountApi.getSave(session.token);
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 0) throw err;
      session.offline = true;
    }
  }
  const localAt = saves.storedUpdatedAt();
  const hadLocal = localAt > 0;
  // Mốc bản trên máy chủ mà bản trên máy này dựa vào; xem `planStartSave`.
  const syncedBase = saves.syncedBase();
  let base = syncedBase;
  let notice: string | undefined;
  let keepLocal = false;
  if (!session.offline) {
    const plan = planStartSave({ localAt, syncedBase, remoteAt: remote.updatedAt, hasRemote: !!remote.save, sent: saves.sentMarks() });
    const local = plan.ask ? saves.stored() : null;
    if (local && remote.save && (await pickSave(local, remote.save)) === 'local') {
      // Giữ bản trên máy: bản trên máy chủ được sao lưu, rồi bị thay ở lần gửi đầu tiên.
      saves.backup(remote.save);
      keepLocal = true;
    } else if (plan.useRemote && remote.save) {
      // Máy này có chơi thêm mà chưa gửi được: giữ lại ở khoá sao lưu thay vì xoá mất.
      if (plan.backupLocal && hadLocal) {
        saves.backupStored();
        notice = 'Đã tải bản trên tài khoản. Bản trên máy này được sao lưu';
      }
      saves.seed(remote.save);
    }
    base = remote.updatedAt;
    saves.setSyncedBase(base);
  }
  let loaded = saves.load();
  if (!loaded.data.civ) {
    // Tài khoản mới: chưa có bản lưu nào thì hỏi có mang theo tiến trình đang chơi trên máy này không.
    const device = !remote.save && !hadLocal ? readDeviceSave() : null;
    await playIntroFilm();
    const choice = await pickCiv(session.username, device);
    if (!choice.importDevice) await welcomeHero(choice.civ, loaded.data);
    if (choice.importDevice && device) {
      device.origin = 'device-import';
      saves.seed(applyCiv(device, choice.civ));
      claimDeviceSave(session.username);
      loaded = saves.load();
    } else {
      applyCiv(loaded.data, choice.civ);
    }
    saves.saveNow();
  }
  const sync = new CloudSync(session.token, saves, base, undefined, showSyncStopped);
  setAccount({ username: session.username, token: session.token, sync, saves });
  // Bản trên máy mới hơn (chơi lúc mất mạng, vừa chọn phe, vừa bắt đầu lại): gửi lên ngay.
  if (keepLocal || loaded.data.updatedAt > remote.updatedAt) sync.schedule(0);
  return { saves, loaded, sync, notice };
}

/** Người chơi mới gặp tướng đầu tiên ngay sau khi chọn phe. Trong lúc họ đọc thì tranh làng tải sẵn ở nền. */
const welcomeHero = (civ: CivId, village: SaveData) => {
  const hero = heroesFor(civ)[0];
  warmVillage(civ, village.buildings, hero);
  return showHeroJoin(hero, { kicker: 'Tướng đầu tiên của bạn', done: 'Vào vương quốc' });
};

async function openSave(): Promise<OpenedSave> {
  if (!SHOW_MENU) {
    // ?dev không đăng nhập: bản lưu chỉ nằm trên máy, không gửi lên máy chủ, nên xem được mọi tướng.
    setHeroViewer('all');
    const saves = new SaveManager({getItem:()=>null,setItem:()=>{},removeItem:()=>{}}, { key: DEV_SAVE_KEY, migrateLegacy: false });
    return { saves, loaded: saves.load() };
  }
  if (!sessionStore.read() && !DEV_MODE) {
    const saves = new SaveManager(undefined, { key: GUEST_SAVE_KEY, migrateLegacy: false });
    const kept = saves.stored();
    if (kept) warmVillage(kept.civ ?? null, kept.buildings);
    const mode = await showTitle(saves.storedUpdatedAt() > 0);
    if (mode === 'guest') {
      setHeroViewer(null);
      const loaded = saves.load();
      if (!loaded.data.civ) {
        await playIntroFilm();
        const choice = await pickCiv(null, null);
        await welcomeHero(choice.civ, loaded.data);
        applyCiv(loaded.data, choice.civ);
        saves.saveNow();
      }
      return { saves, loaded };
    }
  }
  for (;;) {
    try {
      return await openAccountSave();
    } catch (err) {
      console.error(err);
      await new Promise<void>((retry) => showFatal(err instanceof Error ? err.message : 'Có lỗi xảy ra', retry));
    }
  }
}

async function boot(): Promise<void> {
  const { saves, loaded, sync, notice } = await openSave();
  bus.on('save:otherTab', () => {
    sync?.halt();
    showSyncStopped('Trò chơi đang mở ở một thẻ khác. Thẻ này đã ngừng lưu. Đóng thẻ này, hoặc tải lại trang để chơi tiếp ở đây.');
  });
  loaded.data.buildings.push({id:'qa-hall',type:'herohall',x:3,y:3,level:25} as any);
  loaded.data.buildings.push({id:'qa-army',type:'barracks',x:12,y:12,level:25} as any);
  const ctx = new GameContext(saves, loaded);
  setGame(ctx);
  // Mở trên console để kiểm tra: __mythic.data, __mythic.resources.add({ gold: 1000 })
  if (CHEATS_ALLOWED) (window as unknown as { __mythic: GameContext }).__mythic = ctx;

  const query = new URLSearchParams(location.search);
  const ids = ['kael','duongtien','megumi','hangnga','diepham'] as const;
  ids.forEach((id,i)=>{ctx.heroes.devGrant(id);ctx.data.heroes.roster[id]!.level=100;ctx.data.heroes.team[i]=id});
  ctx.data.prologueSeen = true;
  await waitForFonts();
  setupToasts();
  initDailyQuests();
  new Hud();
  setupEvolutionBanner(document.getElementById('hud')!);
  setupAgeMoments();
  setupLevelUp();
  if (DEV_MODE && CHEATS_ALLOWED) setupDevPanel(document.getElementById('hud')!);
  initHeroAwakening();
  setupGameAudio();
  bus.on('ui:openHeroes', (e) => openHeroes(e?.focus));
  // Chỉ các trang chế độ trong Viễn chinh phát sự kiện này, nên bảng mở chồng lên trang đang xem.
  bus.on('ui:openArmy', () => openArmy(true));

  useLightArcs();
  let screenDpr = currentDpr();
  let sharp = new SharpnessGuard(screenDpr);
  let dpr = screenDpr;
  const phaserGame = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#24421d',
    width: Math.round(window.innerWidth * dpr),
    height: Math.round(window.innerHeight * dpr),
    scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
    render: {
      // Phaser tự bật pixelArt khi zoom khác 1 (mọi màn hình có dpr khác 1): tranh bị răng cưa, chuyển động giật từng pixel. Phải tắt rõ ràng.
      pixelArt: false,
      antialias: true,
      // Khử răng cưa cho nét vẽ. Màn hình dpr 2 đã đủ mịn nên bỏ cho nhẹ máy.
      antialiasGL: dpr < 2,
      roundPixels: false,
      // Mipmap chỉ có ở ảnh cạnh luỹ thừa của 2: tranh thu nhỏ nhiều (dân làng, đồ vật) không bị rỗ khi phóng xa.
      mipmapFilter: 'LINEAR_MIPMAP_NEAREST',
      powerPreference: 'high-performance',
    },
    input: { activePointers: 3 },
    banner: false,
    scene: [BootScene, WorldScene, ArenaScene, DefenseScene, AssaultScene, AnimLabScene, WukongLabScene],
    callbacks: {
      preBoot: (g) => g.registry.set('dpr', dpr),
      postBoot: ({ renderer }) => {
        // Kiểm tra bất đồng bộ của Phaser có thể chưa xong lúc khởi tạo Canvas.
        // Nếu SCREEN bị thay bằng source-over, tranh hiệu ứng cũ sẽ lộ nền đen.
        if (renderer instanceof Phaser.Renderer.Canvas.CanvasRenderer) {
          const ctx = renderer.gameContext;
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          renderer.blendModes[Phaser.BlendModes.SCREEN] = ctx.globalCompositeOperation === 'screen' ? 'screen' : 'lighter';
          ctx.restore();
        }
      },
    },
  });

  void useOffThreadImages(phaserGame);

  if (import.meta.env.DEV) {
    const w = window as unknown as { __phaser: Phaser.Game; __bus: typeof bus };
    w.__phaser = phaserGame;
    w.__bus = bus;
  }

  // Canvas có độ phân giải bằng kích thước CSS × dpr để hình nét trên màn hình Retina. Máy vẽ không kịp thì `sharp` hạ dpr xuống.
  const resize = () => {
    if (currentDpr() !== screenDpr) {
      // Kéo cửa sổ sang màn hình khác hoặc phóng to trang: đo lại từ đầu.
      screenDpr = currentDpr();
      sharp = new SharpnessGuard(screenDpr);
    }
    if (sharp.cap !== dpr) {
      dpr = sharp.cap;
      phaserGame.registry.set('dpr', dpr);
    }
    phaserGame.scale.resize(Math.round(window.innerWidth * dpr), Math.round(window.innerHeight * dpr));
    // Luôn đặt lại zoom: khi zoom đúng bằng 1, `resize` của Phaser bỏ qua cỡ hiển thị nên canvas giữ nguyên cỡ cũ.
    phaserGame.scale.setZoom(1 / dpr);
  };
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);

  // Đo từng khung hình. Đổi độ nét ở ngay đầu khung, trước khi vẽ, để không lộ khung nào trống.
  let last = 0;
  let began = 0;
  let code = 0;
  phaserGame.events.on(Phaser.Core.Events.PRE_STEP, () => {
    const now = performance.now();
    if (last && sharp.frame(now - last, code)) resize();
    last = now;
    began = performance.now();
  });
  phaserGame.events.on(Phaser.Core.Events.PRE_RENDER, () => (code = performance.now() - began));

  // Đấu trường và trình xem chuyển động: làng ngủ (giữ nguyên trạng thái), giao diện làng ẩn.
  let leaving = false;
  const leaveTo = (key: 'Arena' | 'Defense' | 'Assault' | 'AnimLab' | 'WukongLab', data?: object, curtain?: CurtainInfo) => {
    if (leaving) return;
    closeAllModals();
    const go = () => {
      leaving = false;
      document.body.classList.add('in-arena');
      if (sharp.newScene()) resize();
      // Đánh lại hay sang làng kế thì làng mình đã ngủ sẵn.
      if (phaserGame.scene.isActive('World')) phaserGame.scene.sleep('World');
      phaserGame.scene.start(key, data);
    };
    if (!curtain) return go();
    // Màn chờ phủ kín rồi mới dựng sân: việc tải tranh làm trình duyệt khựng, không được để lộ sân trống.
    leaving = true;
    showCurtain(curtain);
    window.setTimeout(go, CURTAIN_IN_MS);
  };
  const showTrial = !SHOW_MENU && new URLSearchParams(location.search).has('heroes')
    ? heroTrial((heroId, court, level, roster) => {
        const data: ArenaData = { heroId, court, level, roster, dev: false, prologue: true, showcase: true };
        leaveTo('Arena', data, arenaCurtain(data));
      })
    : null;
  bus.on('ui:enterArena', (opts) => {
    const team = ctx.heroes.activeTeam();
    // Ải Thu Phục: Megumi luôn dẫn đầu, các tướng khác trong đội hình vào trợ chiến.
    const lead = opts?.duel ? opts.duel.me : opts?.taming ? 'megumi' : (team[0] ?? ctx.heroes.leader());
    // Đối luyện và Trí Chiến là trận một đấu một, không có Phó tướng.
    const allies = opts?.duel || opts?.prologue || opts?.wits ? [] : team.filter((id) => id !== lead).map((id) => ({ heroId: id, level: ctx.heroes.level(id) || 1 }));
    const data: ArenaData = {
      level: opts?.prologue ? PROLOGUE.heroLevel : ctx.heroes.level(lead) || 1,
      prologue: opts?.prologue,
      dev: DEV_MODE && CHEATS_ALLOWED,
      heroId: lead,
      allies,
      roster: opts?.roster,
      trial: opts?.trial,
      tower: opts?.tower,
      tile: opts?.tile,
      campaign: opts?.campaign,
      taming: opts?.taming,
      wits: opts?.wits,
      duel: opts?.duel ? { heroId: opts.duel.foe, level: ctx.heroes.level(opts.duel.foe) || 1 } : undefined,
    };
    leaveTo('Arena', data, arenaCurtain(data));
  });
  bus.on('ui:enterDefense', ({ stage, mode, foeCiv, start }) => {
    const data: DefenseData = { stage, mode, foeCiv, start };
    leaveTo('Defense', data, defenseCurtain(data));
  });
  bus.on('ui:enterAssault', (goal) => {
    const data: AssaultData = goal;
    leaveTo('Assault', data, assaultCurtain(data));
  });
  bus.on('ui:openAnimLab', () => DEV_MODE && leaveTo('AnimLab'));
  bus.on('ui:openWukongLab', () => DEV_MODE && leaveTo('WukongLab'));
  bus.on('ui:leaveArena', (after) => {
    for (const k of ['Arena', 'Defense', 'Assault', 'AnimLab', 'WukongLab']) if (phaserGame.scene.isActive(k) || phaserGame.scene.isPaused(k)) phaserGame.scene.stop(k);
    document.body.classList.remove('in-arena');
    if (sharp.newScene()) resize();
    phaserGame.scene.wake('World');
    blinkHome();
    if (showTrial) showTrial();
    // Vừa đánh thử bản nháp: quay lại đúng chỗ đang sửa.
    else if (ctx.layout) return;
    else if (after?.open === 'heroes') openHeroes();
    else if (after?.open === 'learning') openLearning('review');
    else if (after?.open) openCampaign(after.open);
  });

  // Phản công của địch: kiểm tra mỗi phút để báo ngay khi có ô bị tấn công hoặc vừa mất ô.
  const announce = (events: TerritoryEvent[]) => {
    for (const e of events) {
      const name = ctx.territory.tile(e.tileId)?.name ?? 'một ô';
      if (e.type === 'raid') toast(`Địch đang tấn công ${name}! Mở Viễn chinh để giữ ô`, 'error');
      else toast(`Đã mất ${name} vào tay địch`, 'error');
    }
  };
  window.setInterval(() => announce(ctx.territory.tick()), 60_000);

  bus.on('world:ready', () => {
    // Ưu tiên bản đồ. Hình trong các bảng chỉ cần tải nền sau khi đã vào làng.
    void preloadHeroArt();
    document.getElementById('loading')?.classList.add('done');
    setTimeout(() => document.getElementById('loading')?.remove(), 600);
    if (loaded.source === 'migrated-v1') toast('Đã chuyển dữ liệu từ bản cũ. Tài nguyên và công trình được giữ nguyên', 'success');
    if (loaded.source === 'recovered') toast('Bản lưu bị hỏng nên đã tạo vương quốc mới. Bản hỏng vẫn được giữ lại', 'error');
    if (!saves.persistent) toast('Trình duyệt đang chặn lưu trữ. Tiến trình chỉ được giữ trong phiên này.', 'error');
    if (loaded.warning) toast(loaded.warning, 'error');
    if (notice) toast(notice, 'success');
    announce(ctx.startupTerritoryEvents);
    void greetPvp();
    if (showTrial) showTrial();
    else if (DEV_MODE && new URLSearchParams(location.search).has('lab')) bus.emit('ui:openAnimLab');
    else if (query.has('auto')) bus.emit('ui:enterAssault',{kind:'hunt',auto:true});
    else if (!query.has('quick')) openCampaign('hunt');
    else setTimeout(()=>void checkAll(),1000);
  });

  // Lưu ngay khi rời trang hoặc chuyển ứng dụng trên điện thoại.
  const flush = () => {
    // Chỉ ghi khi có thay đổi: thẻ để mở mà không chơi thì không đóng dấu giờ mới.
    saves.saveIfChanged();
    sync?.flushOnLeave();
  };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());

  // Chặn cử chỉ phóng to trang của trình duyệt, để hai ngón tay chỉ zoom bản đồ.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
}

boot().catch((err) => {
  console.error(err);
  const label = document.getElementById('loading-label');
  if (label) label.textContent = 'Không khởi động được trò chơi. Mở công cụ nhà phát triển (F12) để xem lỗi.';
});

/** Bấm qua mọi bảng và mở thử từng chế độ trận, rồi để kết quả ở `window.testReport`. */
async function checkAll(): Promise<void> {
const w = window as unknown as { __phaser: Phaser.Game; __bus: { emit(ev: string, arg?: unknown): void }; testReport?: string };
const { __phaser, __bus } = w;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 60 && document.getElementById('loading'); i++) await wait(500);
const errors: string[] = [], overflow: string[] = [], fights: { arg: string; active: boolean }[] = [];
window.addEventListener('error', (e) => errors.push(e.message));
const shut = async () => { document.querySelectorAll<HTMLElement>('.modal-close').forEach((b) => b.click()); await wait(250); };
await shut();
for (const btn of document.querySelectorAll<HTMLElement>('.hud-side button, .learn-btn')) {
  btn.click(); await wait(400);
  const name = btn.getAttribute('aria-label');
  const body = document.querySelector('.modal-body');
  if (!body) errors.push('không mở được: ' + name);
  const tabs = document.querySelectorAll('.modal [role=tab]').length;
  for (let i = 0; i < Math.max(1, tabs); i++) {
    const t = document.querySelectorAll<HTMLElement>('.modal [role=tab]')[i];
    if (t && t.offsetParent) { t.click(); await wait(120); }
    const b = document.querySelector('.modal-body');
    if (b && b.scrollWidth - b.clientWidth > 1) overflow.push(name + ' / ' + (t ? t.textContent : ''));
  }
  await shut();
}
for (const [ev, arg, key] of ([
  ['ui:enterArena', { campaign: 1 }, 'Arena'],
  ['ui:enterArena', { tower: 1 }, 'Arena'],
  ['ui:enterArena', { wits: 1 }, 'Arena'],
  ['ui:enterAssault', { kind: 'village', no: 1 }, 'Assault'],
  ['ui:enterAssault', { kind: 'hold', stage: 1 }, 'Assault'],
  ['ui:enterAssault', { kind: 'hunt' }, 'Assault'],
  ['ui:enterAssault', { kind: 'tide' }, 'Assault'],
  ['ui:enterDefense', { stage: 1 }, 'Defense'],
  ['ui:enterDefense', { stage: 1, mode: 'siege' }, 'Defense'],
] as [string, unknown, string][])) {
  __bus.emit(ev, arg);
  // Có thẻ chuẩn bị (sân làng thì có hàng thẻ quân) và rèm chờ đã kéo lên thì trận tải xong.
  for (let i = 0; i < 60 && !(document.querySelector('.prep-act .btn-gold, .raid-ui .rd-cards') && !document.querySelector('.curtain')); i++) await wait(250);
  fights.push({ arg: JSON.stringify(arg), active: __phaser.scene.isActive(key) && !!(__phaser.scene.getScene(key) as unknown as { sim?: unknown }).sim });
  __bus.emit('ui:leaveArena'); await wait(1200);
}

w.testReport=JSON.stringify({errors,overflow,active:fights.map(f=>f.active)})
}
