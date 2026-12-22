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
import { showTitle } from './account/TitleScreen';

import Phaser from 'phaser';
import { setupGameAudio } from './audio/gameAudio';
import { accountApi, ApiError, type RemoteSave } from './account/api';
import { pickCiv, pickSave, showFatal, signIn } from './account/AccountScreen';
import { planStartSave } from './account/startPlan';
import { CloudSync } from './account/CloudSync';
import { greetPvp } from './account/pvp';
import { setAccount } from './account/session';
import { DEV_SAVE_KEY, GUEST_SAVE_KEY, SAVE_KEY } from './config/constants';
import { heroTrial } from './ui/dev/HeroTrial';
import { PROLOGUE } from './config/prologue';
import { setHeroViewer } from './config/exclusive';
import { bus } from './core/EventBus';
import { GameContext, setGame } from './core/GameContext';
import type { TerritoryEvent } from './systems/TerritoryManager';
import { AnimLabScene } from './scenes/AnimLabScene';
import { WukongLabScene } from './scenes/WukongLabScene';
import { ArenaScene, type ArenaData } from './scenes/ArenaScene';
import { BootScene } from './scenes/BootScene';
import { DefenseScene, type DefenseData } from './scenes/DefenseScene';
import { WorldScene } from './scenes/WorldScene';
import { accountSaveKey, applyCiv, claimDeviceSave, readDeviceSave, SaveManager, sessionStore, type LoadResult } from './systems/SaveManager';
import { setWallThumb } from './ui/common';
import { setupDevPanel } from './ui/dev/DevPanel';
import { setupEvolutionBanner } from './ui/EvolutionBanner';
import { initDailyQuests } from './systems/DailyQuestManager';
import { Hud } from './ui/Hud';
import { closeAllModals } from './ui/Modal';
import { showSyncStopped } from './ui/syncStopped';
import { initHeroAwakening, openHeroes } from './ui/panels/HeroPanel';
import { preloadHeroArt } from './ui/preloadImages';
import { offerPrologue } from './ui/prologue';
import { setupToasts, toast } from './ui/Toast';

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
    const choice = await pickCiv(session.username, device);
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

async function openSave(): Promise<OpenedSave> {
  if (!SHOW_MENU) {
    // ?dev không đăng nhập: bản lưu chỉ nằm trên máy, không gửi lên máy chủ, nên xem được mọi tướng.
    setHeroViewer('all');
    const saves = new SaveManager(undefined, { key: DEV_SAVE_KEY, seedFrom: SAVE_KEY, migrateLegacy: false });
    return { saves, loaded: saves.load() };
  }
  if (!sessionStore.read() && !DEV_MODE) {
    const saves = new SaveManager(undefined, { key: GUEST_SAVE_KEY, migrateLegacy: false });
    const mode = await showTitle(saves.storedUpdatedAt() > 0);
    if (mode === 'guest') {
      setHeroViewer(null);
      const loaded = saves.load();
      if (!loaded.data.civ) {
        const choice = await pickCiv(null, null);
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
  const ctx = new GameContext(saves, loaded);
  setGame(ctx);
  // Mở trên console để kiểm tra: __mythic.data, __mythic.resources.add({ gold: 1000 })
  if (CHEATS_ALLOWED) (window as unknown as { __mythic: GameContext }).__mythic = ctx;

  await waitForFonts();
  setupToasts();
  initDailyQuests();
  new Hud();
  setupEvolutionBanner(document.getElementById('hud')!);
  if (DEV_MODE && CHEATS_ALLOWED) setupDevPanel(document.getElementById('hud')!);
  initHeroAwakening();
  setupGameAudio();
  bus.on('ui:openHeroes', () => openHeroes());

  let dpr = currentDpr();
  const phaserGame = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#24421d',
    width: Math.round(window.innerWidth * dpr),
    height: Math.round(window.innerHeight * dpr),
    scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
    render: { antialias: true, powerPreference: 'high-performance', roundPixels: false },
    input: { activePointers: 3 },
    banner: false,
    scene: [BootScene, WorldScene, ArenaScene, DefenseScene, AnimLabScene, WukongLabScene],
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

  if (import.meta.env.DEV) {
    const w = window as unknown as { __phaser: Phaser.Game; __bus: typeof bus };
    w.__phaser = phaserGame;
    w.__bus = bus;
  }

  // Canvas luôn có độ phân giải bằng kích thước CSS × dpr để hình nét trên màn hình Retina.
  const resize = () => {
    const next = currentDpr();
    if (next !== dpr) {
      dpr = next;
      phaserGame.registry.set('dpr', dpr);
      phaserGame.scale.setZoom(1 / dpr);
    }
    phaserGame.scale.resize(Math.round(window.innerWidth * dpr), Math.round(window.innerHeight * dpr));
  };
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);

  // Đấu trường và trình xem chuyển động: làng ngủ (giữ nguyên trạng thái), giao diện làng ẩn.
  const leaveTo = (key: 'Arena' | 'Defense' | 'AnimLab' | 'WukongLab', data?: object) => {
    closeAllModals();
    document.body.classList.add('in-arena');
    phaserGame.scene.sleep('World');
    phaserGame.scene.start(key, data);
  };
  const showTrial = !SHOW_MENU && new URLSearchParams(location.search).has('heroes')
    ? heroTrial((heroId, court, level, roster) => leaveTo('Arena', {
        heroId, court, level, roster, dev: false, prologue: true, showcase: true,
      } satisfies ArenaData))
    : null;
  bus.on('ui:enterArena', (opts) => {
    const team = ctx.heroes.activeTeam();
    // Ải Thu Phục: Megumi luôn dẫn đầu, các tướng khác trong đội hình vào trợ chiến.
    const lead = opts?.duel ? opts.duel.me : opts?.taming ? 'megumi' : (team[0] ?? ctx.heroes.leader());
    // Đối luyện là trận một đấu một, không có Phó tướng.
    const allies = opts?.duel || opts?.prologue ? [] : team.filter((id) => id !== lead).map((id) => ({ heroId: id, level: ctx.heroes.level(id) || 1 }));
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
      duel: opts?.duel ? { heroId: opts.duel.foe, level: ctx.heroes.level(opts.duel.foe) || 1 } : undefined,
    };
    leaveTo('Arena', data);
  });
  bus.on('ui:enterDefense', ({ stage, tile, mode, foeCiv, pvp }) => {
    const data: DefenseData = { stage, tile, mode, foeCiv, pvp };
    leaveTo('Defense', data);
  });
  bus.on('ui:openAnimLab', () => DEV_MODE && leaveTo('AnimLab'));
  bus.on('ui:openWukongLab', () => DEV_MODE && leaveTo('WukongLab'));
  bus.on('ui:leaveArena', () => {
    for (const k of ['Arena', 'Defense', 'AnimLab', 'WukongLab']) if (phaserGame.scene.isActive(k) || phaserGame.scene.isPaused(k)) phaserGame.scene.stop(k);
    document.body.classList.remove('in-arena');
    phaserGame.scene.wake('World');
    showTrial?.();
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
    const tex = phaserGame.textures.get('wall-preview');
    const src = tex?.getSourceImage() as HTMLCanvasElement | undefined;
    if (src && 'toDataURL' in src) setWallThumb(src.toDataURL());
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
    else offerPrologue();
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
