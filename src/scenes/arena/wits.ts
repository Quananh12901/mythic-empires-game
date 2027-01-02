/**
 * Trí Chiến trên sân: hỏi, chờ trả lời, đánh một lượt, hỏi tiếp.
 * Luật ở battle/wits/rules.ts, lượt đánh ở battle/wits/WitsDuel.ts, bảng câu hỏi ở ui/arena/WitsPanel.ts.
 */
import type { ArenaScene } from '../ArenaScene';
import { sfx } from '../../audio/Sfx';
import { fightSettings } from '../../battle/fightSettings';
import type { BattleEvent, BattleSim, Unit } from '../../battle/BattleSim';
import { shakeScreen, SHAKE_PX } from '../../battle/screenShake';
import { witsSkill } from '../../battle/wits/moves';
import { barMs, freshScore, resolveAnswer, tierOf, veilMs, type WitsScore, type WitsTurn } from '../../battle/wits/rules';
import { WITS_SPOTS } from '../../battle/wits/WitsDuel';
import { witsStage, type WitsStage } from '../../config/wits';
import { game } from '../../core/GameContext';
import type { Resources } from '../../core/types';
import type { LearningQuestion } from '../../systems/learning/types';
import { WitsPanel } from '../../ui/arena/WitsPanel';
import { formatNumber } from '../../utils/format';
import * as enemyDraw from './enemyDraw';
import * as heroDraw from './heroDraw';
import * as stage from './stage';
import { WitsFx, type WitsBody } from './witsFx';

export interface WitsMissed {
  prompt: string;
  answer: string;
  explanation?: string;
}

/** Dữ liệu cho bảng kết quả. */
export interface WitsSummary {
  no: number;
  bossName: string;
  /** Phần máu còn lại của boss, 0..1. */
  bossLeft: number;
  score: WitsScore;
  missed: WitsMissed[];
  /** Cộng dồn thưởng của các câu đúng trong trận. */
  earned: { resources: Partial<Resources>; xp: number; heroXp: number };
}

/** Sau khi chấm câu đúng, giữ bảng thêm chừng này để người chơi thấy đáp án sáng lên rồi mới đánh. */
const RIGHT_MS = 640;
/** Trả lời sai: boss ra đòn sau một nhịp ngắn, bảng vẫn mở để đọc lời giải. */
const WRONG_MS = 480;
/** Phần cảnh phải thấy quanh hai bên (đơn vị thế giới). */
const SIDE = { wide: 330, narrow: 206 };
const MAX_ZOOM = { wide: 1.32, narrow: 0.86 };

type State = 'idle' | 'loading' | 'failed' | 'ask' | 'judge' | 'turn' | 'over';

export class WitsFlow {
  readonly stage: WitsStage;
  readonly panel: WitsPanel;
  private fx: WitsFx;
  private state: State = 'idle';
  private score = freshScore();
  private missed: WitsMissed[] = [];
  private earned: WitsSummary['earned'] = { resources: {}, xp: 0, heroXp: 0 };
  private question: LearningQuestion | null = null;
  private turn: WitsTurn | null = null;
  private veil = 0;
  private bar = 1;
  private barTotal = 1;
  private wait = 0;
  private hintLeft = true;
  /** Người chơi đã đọc xong lời giải của câu sai. */
  private read = true;
  private hudTop = 110;

  constructor(
    private scene: ArenaScene,
    no: number,
  ) {
    this.stage = witsStage(no);
    this.panel = new WitsPanel(scene.hud.root, this.stage.trait, {
      onChoose: (i) => void this.choose(i),
      onHint: () => this.useHint(),
      onContinue: () => this.carryOn(),
    });
    this.fx = new WitsFx(scene);
    window.addEventListener('keydown', this.onKey);
  }

  /** Vào trận, kể cả khi đánh lại. */
  start(): void {
    this.score = freshScore();
    this.missed = [];
    this.earned = { resources: {}, xp: 0, heroXp: 0 };
    this.question = this.turn = null;
    this.hintLeft = true;
    this.read = true;
    this.state = 'idle';
    this.fx.clear();
    this.panel.reset();
    // Lúc dựng cảnh chưa có trận nên khung hình và tranh nền còn theo cỡ đấu trường thường.
    this.fit(this.scene.sim!);
  }

  get asking(): boolean {
    return this.state === 'ask' || this.state === 'loading';
  }

  summary(sim: BattleSim): WitsSummary {
    const foe = sim.wits!.foe;
    return { no: this.stage.no, bossName: foe.name, bossLeft: Math.max(0, foe.hp / foe.maxHp), score: this.score, missed: this.missed, earned: this.earned };
  }

  /** Mỗi khung hình trong trận. `real` là thời gian thực: thanh tốc độ không phụ thuộc tốc độ trận. */
  update(sim: BattleSim, real: number): void {
    if (this.scene.introLeft > 0) return;
    if (sim.ended) {
      if (this.state !== 'over') {
        this.state = 'over';
        this.panel.hide();
        this.fx.set('off');
      }
      return;
    }
    switch (this.state) {
      case 'idle':
        void this.ask();
        break;
      case 'ask':
        if (this.veil > 0) {
          this.veil -= real;
          if (this.veil <= 0) {
            this.panel.unveil();
            sfx.ui();
          }
        } else {
          this.bar = Math.max(0, this.bar - real);
          this.panel.setBar(this.bar / this.barTotal);
        }
        break;
      case 'judge':
        this.wait -= real;
        if (this.wait <= 0) this.strikeBack(sim);
        break;
      case 'turn':
        if (sim.wits!.phase === 'wait' && this.read) void this.ask();
        break;
    }
  }

  private async ask(): Promise<void> {
    this.state = 'loading';
    this.fx.set('ask');
    this.panel.setScore(this.score, this.nextSkill());
    let q: LearningQuestion;
    try {
      q = await game().learning.next();
    } catch (err) {
      console.error(err);
      if (this.state !== 'loading') return;
      this.state = 'failed';
      this.panel.failed();
      return;
    }
    // Rời sân hoặc đánh lại trong lúc chờ câu hỏi.
    if (this.state !== 'loading') return;
    this.question = q;
    this.barTotal = this.bar = barMs(q.prompt, q.choices, this.stage.trait);
    this.veil = veilMs(this.stage.trait);
    this.panel.ask(q, this.veil > 0 ? (this.stage.trait === 'frost' ? 'ice' : 'mist') : null);
    this.panel.setBar(1);
    this.state = 'ask';
  }

  /** Chiêu sẽ ra nếu trả lời đúng câu này. */
  private nextSkill(): ReturnType<typeof witsSkill> {
    const sim = this.scene.sim!;
    const { heroId, hero } = sim.player;
    return witsSkill(heroId, tierOf(this.score.streak + 1), hero, sim.can(hero.level, 'longhoa'));
  }

  private async choose(i: number): Promise<void> {
    const q = this.question;
    if (this.state !== 'ask' || this.veil > 0 || !q || !this.panel.canChoose(i)) return;
    this.state = 'judge';
    this.wait = Infinity;
    this.panel.lock();
    const speed = this.bar / this.barTotal;
    const sim = this.scene.sim!;
    let out: Awaited<ReturnType<ReturnType<typeof game>['learning']['answer']>>;
    try {
      out = await game().learning.answer(q, i);
    } catch (err) {
      console.error(err);
      this.state = 'failed';
      this.panel.failed();
      return;
    }
    if (this.scene.sim !== sim || sim.ended) return;
    const { correct, correctIndex, explanation } = out.result;
    const res = resolveAnswer(this.score, { correct, speed }, { gap: sim.hero.level - this.stage.level, trait: this.stage.trait, bite: this.stage.bite });
    this.score = res.score;
    this.turn = res.turn;
    if (correct) {
      if (out.reward) {
        for (const [k, v] of Object.entries(out.reward.resources) as [keyof Resources, number][]) this.earned.resources[k] = (this.earned.resources[k] ?? 0) + v;
        this.earned.xp += out.reward.xp ?? 0;
        this.earned.heroXp += out.reward.heroXp ?? 0;
      }
      sfx.correct(this.score.streak);
      this.fx.set('power');
    } else {
      // Sai hai lần cùng một câu thì bảng kết quả chỉ nhắc một lần.
      if (!this.missed.some((m) => m.prompt === q.prompt)) this.missed.push({ prompt: q.prompt, answer: q.choices[correctIndex], explanation });
      sfx.wrong();
      this.fx.set('dim');
      this.read = false;
    }
    this.panel.setScore(this.score, this.nextSkill());
    this.panel.verdict({ picked: i, correct, correctIndex, explanation, line: this.verdictLine(sim, res.turn, speed) }, q);
    this.wait = correct ? RIGHT_MS : WRONG_MS;
  }

  private verdictLine(sim: BattleSim, turn: WitsTurn, speed: number): string {
    if (turn.side === 'hero') {
      // Chỉ kèm một ý, để dòng này gọn trong một hàng trên điện thoại.
      const extra = turn.shieldGained ? ', nhận khiên' : turn.armored ? ', giáp chặn bớt' : speed >= 0.5 ? ', nhanh tay' : '';
      return `Trừ ${Math.round(turn.amount * 100)}% máu boss${extra}.`;
    }
    if (turn.shieldUsed) return 'Khiên Tri Thức đỡ thay bạn.';
    // Boss đang đầy máu thì không có gì để hồi.
    const { foe } = sim.wits!;
    const back = Math.min(turn.heal, 1 - foe.hp / foe.maxHp);
    const heal = back >= 0.005 ? `, ${foe.name} hồi ${Math.round(back * 100)}%` : '';
    return `Mất ${Math.round(turn.amount * 100)}% máu${heal}.`;
  }

  /** Hết nhịp xem đáp án: tới lượt tướng hoặc lượt boss. */
  private strikeBack(sim: BattleSim): void {
    const turn = this.turn!;
    this.state = 'turn';
    if (turn.side === 'hero') {
      this.panel.hide();
      sim.wits!.heroTurn(turn.amount, turn.tier);
    } else sim.wits!.foeTurn(turn.amount, turn.shieldUsed, turn.heal);
  }

  /** "Câu tiếp" sau khi đọc lời giải: đóng bảng, chờ boss đánh xong rồi hỏi tiếp. */
  private carryOn(): void {
    sfx.ui();
    if (this.state === 'failed') {
      void this.ask();
      return;
    }
    if (this.read) return;
    this.read = true;
    if (this.state === 'turn' && this.scene.sim?.wits?.phase === 'wait') return;
    this.panel.hide();
  }

  private useHint(): void {
    if (this.state !== 'ask' || this.veil > 0 || !this.hintLeft || !this.question) return;
    const out = game().learning.eliminate(this.question);
    if (!out.length) return;
    this.hintLeft = false;
    this.panel.strike(out);
    sfx.whoosh();
  }

  private onKey = (e: KeyboardEvent): void => {
    if (e.repeat || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || !this.panel.open) return;
    if ((e.target as HTMLElement | null)?.closest?.('input, select, textarea, dialog')) return;
    if (e.key === 'Enter' || e.key === ' ') {
      // Nút đang được chọn tự nhận phím này.
      if (this.read || (e.target as HTMLElement | null)?.closest?.('button')) return;
      e.preventDefault();
      this.carryOn();
      return;
    }
    const n = Number(e.key);
    if (n === 5) this.useHint();
    else if (n >= 1 && n <= 4) void this.choose(n - 1);
  };

  // ------------------------------------------------------------ hình ảnh

  onEvent(sim: BattleSim, e: Extract<BattleEvent, { type: 'wits' }>): void {
    const { scene } = this;
    const foe = sim.wits!.foe;
    const hero = sim.player.hero;
    const top = foe.y - enemyDraw.enemyHeight(foe);
    switch (e.fx) {
      case 'charge':
        this.fx.set('charge');
        sfx.charge(300);
        scene.camLook = { x: foe.x, y: top + (foe.y - top) * 0.4, k: scene.fx.reduced ? 0 : 0.1 };
        break;
      case 'strike':
        scene.camLook = null;
        this.fx.strike(foe.x, foe.y, foe.y - top, scene.vis);
        scene.fx.number(foe.x, top - 14, formatNumber(e.amount), 'big', '#ffe27a');
        scene.fx.groundRing(foe.x, foe.y + 2, 2.5, 0xffd76a);
        scene.fx.groundRing(foe.x, foe.y + 2, 1.5, 0xfff3c4, 90);
        scene.fx.dust(foe.x, foe.y, 6, 1.2);
        if (!scene.fx.reduced) {
          scene.fx.rocks(foe.x, foe.y, 7, foe.x < hero.x ? -1 : 1, 1);
          scene.feel.stop(85 / sim.speed);
          scene.camKick = 0.06;
        }
        shakeScreen(scene, SHAKE_PX.heavy, 210);
        stage.knock(scene, foe.id);
        sfx.boom();
        sfx.rumble();
        break;
      case 'shield':
        scene.fx.shieldPop(hero.x, hero.y - heroDraw.heroHeight(scene, hero) * 0.5, 1.6);
        scene.fx.number(hero.x, hero.y - heroDraw.heroHeight(scene, hero) - 12, 'Khiên đỡ', 'shield');
        sfx.shield(true);
        break;
      case 'heal':
        scene.fx.number(foe.x, top - 10, `+${formatNumber(e.amount)}`, 'heal');
        scene.fx.groundRing(foe.x, foe.y + 2, 1.9, 0x7dff9a);
        sfx.story('ember');
        break;
    }
  }

  draw(sim: BattleSim, real: number): void {
    const { scene } = this;
    const hero = sim.player.hero;
    const foe = sim.wits!.foe;
    const body = heroDraw.heroBody(scene, hero);
    const at = (u: Unit, h: number, x = u.x, y = u.y): WitsBody => ({ x, y, h, facing: u.facing });
    this.fx.update(real, scene.vis, at(hero, heroDraw.heroHeight(scene, hero), body?.x, body?.y), at(foe, enemyDraw.enemyHeight(foe)));
  }

  // ------------------------------------------------------------ khung hình

  /** Khung nhìn (px CSS) cho một mức bảng câu hỏi che `space` px ở đáy. */
  private view(sim: BattleSim, space: number): { x: number; y: number; zoom: number } {
    const { scene } = this;
    const dpr = (scene.registry.get('dpr') as number | undefined) ?? 1;
    const { side } = this.panel;
    const W = scene.scale.width / dpr - side;
    const H = scene.scale.height / dpr;
    const hero = sim.player.hero;
    const foe = sim.wits!.foe;
    const size = scene.narrow || side ? 'narrow' : 'wide';
    const tall = Math.max(enemyDraw.enemyHeight(foe), 170) + 52;
    const free = Math.max(150, H - space - this.hudTop);
    const span = Math.max(WITS_SPOTS.right - WITS_SPOTS.left, Math.abs(foe.x - hero.x)) + SIDE[size];
    const zoom = Math.max(0.5, Math.min(W / span, free / tall, MAX_ZOOM[size]));
    // Có bảng: chân hai bên nằm ngay trên bảng. Không có bảng: trận nằm giữa phần trống.
    const foot = space > 0 ? this.hudTop + free - 16 : Math.min(this.hudTop + free - 16, H * (scene.narrow ? 0.72 : 0.84));
    return { x: (hero.x + foe.x) / 2 + side / 2 / zoom, y: WITS_SPOTS.y + 14 - (foot - H / 2) / zoom, zoom: zoom * dpr };
  }

  private measure(): void {
    const bar = this.scene.hud.root.querySelector<HTMLElement>('.a-command');
    const r = bar?.getBoundingClientRect();
    if (r && r.height) this.hudTop = Math.round(r.bottom + 8);
  }

  /** Đổi cỡ màn hình: đo lại thanh trên, đặt camera ngay và phóng tranh nền đủ phủ cả hai kiểu khung. */
  fit(sim: BattleSim): void {
    this.measure();
    this.panel.measure();
    const v = this.view(sim, this.panel.space);
    this.scene.camX = v.x;
    this.scene.camY = v.y;
    this.scene.camZoom = v.zoom;
    const H = this.scene.scale.height;
    const dpr = (this.scene.registry.get('dpr') as number | undefined) ?? 1;
    // Bảng nằm bên thì khung nhìn đứng yên, chỉ lệch sang phải nên tranh phải rộng thêm chừng đó.
    const views = this.panel.side ? [this.view(sim, 0)] : [this.view(sim, 0), this.view(sim, (H / dpr) * 0.52)];
    stage.fitBackdrop(this.scene, {
      top: Math.min(...views.map((w) => w.y - H / 2 / w.zoom)),
      bottom: views[0].y + H / 2 / views[0].zoom,
      width: (this.scene.scale.width + this.panel.side * dpr) / Math.min(...views.map((w) => w.zoom)),
    });
  }

  camera(sim: BattleSim, dt: number): void {
    const { scene } = this;
    const v = this.view(sim, this.panel.space);
    const k = fightSettings().reducedFx ? 1 : 1 - Math.exp(-dt / 210);
    scene.camX += (v.x - scene.camX) * k;
    scene.camY += (v.y - scene.camY) * k;
    scene.camZoom += (v.zoom - scene.camZoom) * k;
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKey);
    this.state = 'over';
    this.panel.destroy();
    this.fx.destroy();
  }
}
