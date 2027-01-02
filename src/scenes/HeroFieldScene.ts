import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { ArmyRenderer } from '../battle/ArmyRenderer';
import type { DefenseSim } from '../battle/DefenseSim';
import { FightFx } from '../battle/FightFx';
import { fightSettings } from '../battle/fightSettings';
import { createFightTextures } from '../battle/fightTextures';
import { HERO_VFX_KEYS, HeroSheetRig, isSheetHero } from '../battle/HeroSheetRig';
import { HeroSignature } from '../battle/HeroSignature';
import { KaelRig } from '../battle/KaelRig';
import { ShikigamiRenderer } from '../battle/ShikigamiRenderer';
import { SubHeroRenderer } from '../battle/SubHeroRenderer';
import { WukongRig } from '../battle/WukongRig';
import type { HeroId } from '../config/heroes';
import { MEGUMI_TUNING } from '../config/megumi';
import type { TeamMemberSpec } from '../config/teamSynergy';
import { game } from '../core/GameContext';
import type { WukongState } from '../heroes/wukongArt';
import { ItemStrip } from '../ui/itemStrip';
import { toast } from '../ui/Toast';
import { bus } from '../core/EventBus';
import { CINE_DIM_DEPTH, KAEL_BASE } from './defense/shared';
import * as heroFx from './defense/heroFx';
import * as unitDraw from './defense/units';

/** Phần giao diện trận mà cảnh gọi tới khi đổi tướng hoặc bật tắt điều khiển tay. */
export interface FieldHud {
  readonly root: HTMLElement;
  setPiloting(on: boolean): void;
  syncControlledHero(heroId: HeroId, level: number): void;
  update(sim: DefenseSim): void;
  destroy(): void;
}

/**
 * Phần chung của các trận đánh theo đội tướng trên sân rộng, hiện là các trận trên sân
 * làng (AssaultScene). Giữ dáng tướng, hiệu ứng chiêu, việc đổi tướng, điều khiển tay và phím tắt. Sân đấu, luồng trận và
 * máy quay do cảnh con lo.
 */
export abstract class HeroFieldScene extends Phaser.Scene {
  abstract sim: DefenseSim | null;
  abstract hud: FieldHud;

  phase: 'deploy' | 'fight' | 'result' = 'deploy';
  /** Tướng đang điều khiển, và các tướng còn lại trong đội. */
  leader: { heroId: HeroId; level: number } | null = null;
  allies: TeamMemberSpec[] = [];
  /** Người chơi đang trực tiếp điều khiển tướng. Tắt thì tướng tự đánh; ấn khung tướng để bật/tắt. */
  piloting = false;
  /** Ô trang bị đặc biệt trong trận (ô của tướng thống lĩnh bấm được). */
  itemStrip = new ItemStrip('defense', () => this.useItem());
  cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  /** Máy quay không tự chạy theo quân trước mốc này (người chơi vừa kéo sân). */
  manualCamUntil = 0;

  // ---- dáng tướng
  subHeroes!: SubHeroRenderer;
  /** Tướng trấn thủ của địch. */
  guardHeroes: SubHeroRenderer | null = null;
  kaelRig: KaelRig | null = null;
  wkRig: WukongRig | null = null;
  shRig: HeroSheetRig | null = null;
  shRigs = new Map<HeroId, HeroSheetRig>();
  activeRigHero: HeroId | null = null;
  cmdState: { state: string; since: number } = { state: 'idle', since: 0 };
  cloneRigs = new Map<number, WukongRig>();
  cloneStates = new Map<number, { state: WukongState; since: number }>();
  /** Thức thần của Megumi đứng trên sân (vẽ bằng bộ vẽ của Đấu trường). */
  shikiR: ShikigamiRenderer | null = null;

  // ---- lớp vẽ và hiệu ứng
  fx!: FightFx;
  signature!: HeroSignature;
  army!: ArmyRenderer;
  foeArmy: ArmyRenderer | null = null;
  bars!: Phaser.GameObjects.Graphics;
  statusGfx!: Phaser.GameObjects.Graphics;
  ctrlGfx!: Phaser.GameObjects.Graphics;
  auraRing!: Phaser.GameObjects.Image;
  moonOverlay!: Phaser.GameObjects.Graphics;
  /** Nền Lãnh Địa Mặt Trăng phủ cả trận khi Chú Cuội mở lãnh địa (giống Đấu trường). */
  moonBg: Phaser.GameObjects.Image | null = null;
  moonAlpha = 0;
  cineDim!: Phaser.GameObjects.Rectangle;
  cineDimTarget = 0;
  leafTimer = 0;

  /** Điểm trúng đòn trên đích này cao hơn người thường chừng nào (px). */
  hitRise(_target: number): number {
    return 0;
  }

  /** Phần tranh đã tải, cho thanh tiến độ của màn chờ. */
  protected reportLoading(value: number): void {
    bus.emit('battle:loading', { value });
  }

  /** Đội tướng đang ra trận theo Đại sảnh tướng: người đầu là tướng thống lĩnh. */
  protected readTeam(): void {
    const { heroes } = game();
    const [lead, ...rest] = heroes.activeTeam();
    this.leader = lead ? { heroId: lead, level: heroes.level(lead) } : null;
    this.allies = rest.map((id) => ({ heroId: id, level: heroes.level(id) || 1 }));
  }

  protected get squad(): TeamMemberSpec[] {
    return [...(this.leader ? [this.leader] : []), ...this.allies];
  }

  /** Dựng các lớp vẽ tướng và hiệu ứng. `width`, `height`: cỡ sân, để màn đêm của Chú Cuội phủ kín. */
  protected createHeroLayers(width: number, height: number): void {
    createFightTextures(this);
    this.fx = new FightFx(this, 5000, 2);
    this.fx.meadow = true;
    this.signature = new HeroSignature(this, this.fx);
    this.shikiR = new ShikigamiRenderer(this, this.fx, MEGUMI_TUNING.scale.defense / MEGUMI_TUNING.scale.arena);
    this.bars = this.add.graphics().setDepth(4800);
    this.statusGfx = this.add.graphics().setDepth(4785);
    this.moonOverlay = this.add.graphics().setDepth(-5).setAlpha(0);
    this.moonOverlay.fillStyle(0x0b223d, 0.42).fillRect(-1000, -800, width + 2000, height + 1400);
    this.cineDim = this.add.rectangle(0, 0, 10, 10, 0x05030a).setOrigin(0.5).setDepth(CINE_DIM_DEPTH).setAlpha(0).setVisible(false);
    this.moonBg = this.textures.exists(HERO_VFX_KEYS.moonDomainBg)
      ? this.add.image(0, 0, HERO_VFX_KEYS.moonDomainBg).setDepth(-9).setAlpha(0).setVisible(false)
      : null;
    this.army = new ArmyRenderer(this, this.fx);
    this.subHeroes = new SubHeroRenderer(this, this.fx, 'defense');
    this.auraRing = this.add.image(0, 0, 'fx-shock').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(3);
    this.ctrlGfx = this.add.graphics().setDepth(4);
    this.activeRigHero = null;
    if (this.leader) this.ensureCommanderRig(this.leader.heroId);
  }

  /** Xoá hình của trận cũ trước khi đánh lại. */
  protected resetHeroLayers(): void {
    this.fx.clear();
    this.signature.clear();
    this.army.reset();
    this.foeArmy?.reset();
    this.subHeroes.reset();
    this.guardHeroes?.reset();
    this.dropClones();
    this.shikiR?.destroy();
    this.ctrlGfx.clear();
    this.bars.clear();
    this.statusGfx.clear();
    this.moonOverlay.setAlpha(0);
    this.moonAlpha = 0;
    this.moonBg?.setAlpha(0).setVisible(false);
    this.cineDimTarget = 0;
    this.cineDim.setAlpha(0).setVisible(false);
  }

  protected destroyHeroLayers(): void {
    this.itemStrip.destroy();
    this.army?.destroy();
    this.foeArmy?.destroy();
    this.foeArmy = null;
    this.subHeroes?.destroy();
    this.guardHeroes?.destroy();
    this.guardHeroes = null;
    this.fx?.clear();
    this.dropClones();
    this.kaelRig?.destroy();
    this.wkRig?.destroy();
    this.shRigs.forEach((r) => r.destroy());
    this.shRigs.clear();
    this.shikiR?.destroy();
    this.shikiR = null;
    this.kaelRig = null;
    this.wkRig = null;
    this.shRig = null;
    this.activeRigHero = null;
  }

  private dropClones(): void {
    this.cloneRigs.forEach((r) => r.destroy());
    this.cloneRigs.clear();
    this.cloneStates.clear();
  }

  /** Lãnh Địa Mặt Trăng (cả trận lên cung trăng, lá đa rơi) và màn tối lúc Dương Tiễn dừng thời gian. */
  protected updateScreenFx(sim: DefenseSim, dt: number): void {
    heroFx.updateMoonDomain(this, sim, dt);
    heroFx.updateCineDim(this, sim, dt);
  }

  // ------------------------------------------------------------ đổi tướng và điều khiển tay

  ensureCommanderRig(heroId: HeroId): void {
    if (this.activeRigHero === heroId) return;
    this.kaelRig?.setVisible(false);
    this.wkRig?.setVisible(false);
    this.shRig?.setVisible(false);
    if (heroId === 'kael') {
      if (!this.kaelRig) this.kaelRig = new KaelRig(this, KAEL_BASE);
    } else if (heroId === 'wukong') {
      if (!this.wkRig) this.wkRig = new WukongRig(this);
    } else if (isSheetHero(heroId)) {
      let rig = this.shRigs.get(heroId);
      if (!rig) {
        rig = new HeroSheetRig(this, heroId);
        this.shRigs.set(heroId, rig);
      }
      this.shRig = rig;
    }
    this.activeRigHero = heroId;
    this.cmdState = { state: 'idle', since: this.sim?.time ?? 0 };
  }

  selectControlledHero(heroId: HeroId): void {
    const sim = this.sim;
    if (!sim || sim.ended) return;
    const prev = sim.cmdState?.heroId;
    // Ấn lại khung của tướng đang điều khiển: thoát chế độ điều khiển, tướng tự đánh.
    if (this.phase === 'fight' && this.piloting && heroId === prev) {
      this.setPiloting(false);
      sfx.unlock();
      sfx.ui();
      return;
    }
    if (!sim.selectHero(heroId)) return;
    this.afterHeroSwitch(sim, prev !== heroId);
  }

  cycleControlledHero(): void {
    const sim = this.sim;
    if (!sim || sim.ended) return;
    const next = sim.cycleHero();
    if (next) this.afterHeroSwitch(sim, true);
  }

  private afterHeroSwitch(sim: DefenseSim, changed: boolean): void {
    if (this.phase === 'fight') this.setPiloting(true);
    const st = sim.cmdState;
    if (!st) return;
    this.leader = { heroId: st.heroId, level: st.level };
    this.ensureCommanderRig(st.heroId);
    this.hud.syncControlledHero(st.heroId, st.level);
    this.hud.update(sim);
    sfx.unlock();
    sfx.ui();
    if (changed && sim.commander) {
      this.fx.groundRing(sim.commander.x, sim.commander.y + 3, 1.5, unitDraw.leaderColor(this), 0, 0.9);
      this.manualCamUntil = 0;
    }
  }

  /** Bật hoặc tắt điều khiển Mahoraga. Nắm Mahoraga thì cũng chuyển sang điều khiển tay. */
  togglePilotShiki(): void {
    const sim = this.sim;
    if (this.phase !== 'fight' || !sim) return;
    if (!sim.togglePilotMahoraga()) return;
    sfx.unlock();
    sfx.ui();
    if (sim.pilotingShiki && !this.piloting) this.setPiloting(true);
    this.manualCamUntil = 0;
  }

  /** Bật/tắt chế độ điều khiển tay. Tắt: bỏ lệnh tay, tướng tự di chuyển. Tự dùng chiêu hay không là theo công tắc. */
  setPiloting(on: boolean): void {
    this.piloting = on;
    if (!on) this.sim?.releaseControl();
    this.sim?.setAutoSkill(fightSettings().autoSkill);
    this.sim?.setAutoSub(fightSettings().autoSub);
    this.hud.setPiloting(on);
  }

  /** Dùng trang bị đặc biệt của tướng thống lĩnh (phím V hoặc chạm ô trang bị). */
  useItem(): void {
    if (this.phase !== 'fight' || !this.sim || this.sim.ended) return;
    const r = this.sim.requestItem();
    if (!r.ok) toast(r.reason, 'error');
    else sfx.ui();
  }

  /** Kael đầy Long Huyết: hóa rồng (phím T, chạm vào Kael hoặc nhãn trên khung tướng). Trả về false khi chưa hóa được. */
  wakeKael(): boolean {
    if (this.phase !== 'fight' || !this.sim?.requestWake()) return false;
    sfx.ui();
    return true;
  }

  /** Chiêu theo ô 1, 2, 3 (phím Q, W, E) của tướng đang điều khiển, hoặc của Mahoraga khi đang nắm Mahoraga. */
  castSlot(slot: 1 | 2 | 3): void {
    const sim = this.sim;
    if (this.phase !== 'fight' || !sim) return;
    if (sim.pilotingShiki) sim.requestMahoragaSkill(slot);
    else if (sim.isTriSkillCommander()) [() => sim.requestSkill1(), () => sim.requestSkill2(), () => sim.requestSkill3()][slot - 1]();
    // Kael: Q Bách Liệt Quyền, W Thiên Long Phá Giới, E Bão Quyền. Ngộ Không: Q Phân Thân, W Đại Náo.
    else if (sim.isKaelCommander()) [() => sim.requestCombo(), () => sim.requestUltimate(), () => sim.requestTransform()][slot - 1]();
    else if (slot === 1) sim.requestUltimate();
    else if (slot === 2) sim.requestTransform();
  }

  /** Phím của tướng: Q/W/E, F (nắm Mahoraga), G (Trấn Bóng), V (trang bị), Tab (đổi tướng), mũi tên (đi). */
  protected bindHeroKeys(): void {
    const kb = this.input.keyboard;
    kb?.on('keydown-Q', () => this.castSlot(1));
    kb?.on('keydown-W', () => this.castSlot(2));
    kb?.on('keydown-E', () => this.castSlot(3));
    kb?.on('keydown-F', () => this.togglePilotShiki());
    kb?.on('keydown-V', () => this.useItem());
    kb?.on('keydown-T', () => this.wakeKael());
    // Trấn Bóng dùng được cả khi đang điều khiển Mahoraga.
    kb?.on('keydown-G', () => {
      if (this.phase === 'fight') this.sim?.requestChannel();
    });
    kb?.on('keydown-TAB', (ev: KeyboardEvent) => {
      ev.preventDefault();
      this.cycleControlledHero();
    });
    this.cursors = kb?.createCursorKeys() ?? null;
  }

  /** Mũi tên dẫn tướng đang điều khiển. */
  protected steerByKeys(sim: DefenseSim): void {
    const dx = (this.cursors?.right.isDown ? 1 : 0) - (this.cursors?.left.isDown ? 1 : 0);
    const dy = (this.cursors?.down.isDown ? 1 : 0) - (this.cursors?.up.isDown ? 1 : 0);
    if (!this.piloting) sim.setMoveVector(0, 0);
    else {
      sim.setMoveVector(dx, dy);
      if (dx !== 0 || dy !== 0) this.manualCamUntil = 0;
    }
  }
}
