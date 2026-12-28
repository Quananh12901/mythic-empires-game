import type { HeroId } from '../config/heroes';
import Phaser from 'phaser';
import { formatNumber } from '../utils/format';
import { fightSettings } from './fightSettings';

/**
 * Hiệu ứng chiến đấu chạy theo đồng hồ hiển thị do cảnh truyền vào (không theo đồng hồ của Phaser),
 * nên dừng, chạy chậm 0.25x và bước từng khung trong trình xem đều đúng, và x2 nhanh gấp đôi.
 */

type Fx = {
  objs: Phaser.GameObjects.GameObject[];
  born: number;
  /** Mốc tạo hiệu ứng (trước born nếu có delay). Đồng hồ lùi về trước mốc này nghĩa là đã sang trận mới. */
  created: number;
  life: number;
  step: (u: number, now: number) => void;
  /** Có thì gọi lúc hết giờ, thay cho việc gỡ hình. */
  done?: () => void;
};

/** Các kiểu chữ bay trên sân: cỡ chữ, viền, và số dòng dựng sẵn khi mở trận. `total` là tổng sát thương của chiêu đánh dồn. */
const LABELS = {
  big: { size: 29, stroke: 6, edge: '#1a0f08', ready: 6 },
  normal: { size: 20, stroke: 4, edge: '#1a0f08', ready: 10 },
  small: { size: 18, stroke: 4, edge: '#1a0f08', ready: 8 },
  total: { size: 28, stroke: 5, edge: '#281407', ready: 3 },
} as const;
type LabelLook = keyof typeof LABELS;

const GOLD = 0xffc94a;
const HOT = 0xfff3c4;
const LEFT_TINT = 0xd9f3ff;
const RIGHT_TINT = 0xffb347;

const easeOut = (u: number) => 1 - Math.pow(1 - u, 3);

export class FightFx {
  private list: Fx[] = [];
  private now = 0;
  /**
   * Chữ bay đã dùng xong, cất lại để dùng tiếp. Tạo một dòng mới phải dựng cả canvas lẫn texture,
   * nên chiêu trúng cả đám mà tạo từng dòng thì hình khựng lại.
   */
  private readonly spare: Record<LabelLook, Phaser.GameObjects.Text[]> = { big: [], normal: [], small: [], total: [] };
  private totals = new Map<string, { label: Phaser.GameObjects.Text; amount: number; last: number }>();
  /** Số bật ra dồn dập (combo) xếp tầng lên nhau thay vì chồng một chỗ. */
  private numStack = { at: -1e9, i: 0 };
  /** Số hồi máu xếp riêng: hút máu khi hóa rồng bật liên tục, không được chồng lên nhau. */
  private healStack = { at: -1e9, i: 0 };
  /** Bảng đếm combo: số đòn và tổng sát thương cộng dồn, thay cho từng số rời khi đánh liên hoàn. */
  private counter: { hits: Phaser.GameObjects.Text; total: Phaser.GameObjects.Text; last: number; pop: number } | null = null;
  /** Hệ số cỡ chữ của số sát thương và dòng chữ lớn. Sân nhìn từ xa (Đánh làng) phóng chữ lên cho đọc được. */
  textScale = 1;
  /** Đang phát đòn mà tướng đã tự vẽ (heroVfx.hit): bỏ tia lửa, vòng đất, bụi, đá mặc định, giữ số sát thương. */
  quiet = false;
  /** Đang vẽ chiêu của Phó tướng hoặc tướng gác: bớt tối nền, không loé cả màn, để tướng người chơi cầm vẫn nổi nhất. */
  soft = false;
  /** Sân cỏ sáng (mọi sân nhìn từ xa). */
  meadow = false;
  /** Đang vẽ đè thay vì cộng sáng (kit `flatly`): trên nền cỏ, trắng cộng vào xanh thành xanh chanh. */
  flat = false;
  /** Lớp hiệu ứng nằm trên nhân vật; lớp đất nằm dưới. */
  constructor(
    readonly scene: Phaser.Scene,
    readonly depthTop = 5000,
    readonly depthGround = 1,
  ) {
    // Giữ vòng báo đòn và tư thế tướng luôn thấy được ngay cả khung đầu khi lóe sáng.
    scene.cameras.main.flashEffect.alpha = 0.16;
    for (const look of Object.keys(LABELS) as LabelLook[]) for (let i = 0; i < LABELS[look].ready; i++) this.stow(look, this.newLabel(look, '0', '#ffffff'));
  }

  private newLabel(look: LabelLook, text: string, color: string): Phaser.GameObjects.Text {
    const { size, stroke, edge } = LABELS[look];
    return this.scene.add
      .text(0, 0, text, {
        fontFamily: '"Be Vietnam Pro", sans-serif',
        fontStyle: '800',
        fontSize: `${size}px`,
        color,
        stroke: edge,
        strokeThickness: stroke,
      })
      .setOrigin(0.5)
      .setDepth(this.depthTop + 50);
  }

  private stow(look: LabelLook, t: Phaser.GameObjects.Text): void {
    this.spare[look].push(t.setVisible(false));
  }

  /** Lấy một dòng chữ bay, ưu tiên dòng đã cất. */
  private label(look: LabelLook, text: string, color: string): Phaser.GameObjects.Text {
    let t = this.spare[look].pop();
    // Dòng đã bị cảnh gỡ thì bỏ qua.
    while (t && !t.scene) t = this.spare[look].pop();
    if (!t) return this.newLabel(look, text, color);
    const sameText = t.text === text;
    const recolor = t.style.color !== color;
    t.style.color = color;
    if (!sameText) t.setText(text);
    else if (recolor) t.updateText();
    // Nằm trên những dòng đang bay, như một dòng vừa tạo.
    this.scene.children.bringToTop(t);
    return t.setVisible(true).setDepth(this.depthTop + 50);
  }

  get reduced(): boolean {
    return fightSettings().reducedFx;
  }

  /** Số hiệu ứng đang chạy: bộ hiệu ứng chiêu (battle/vfx) bớt hạt khi sân đã đông. */
  get load(): number {
    return this.list.length;
  }

  setNow(now: number): void {
    this.now = now;
  }

  update(now: number): void {
    this.now = now;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      const u = (now - f.born) / f.life;
      if (u >= 1 || now < f.created - 1) {
        this.end(f);
        this.list.splice(i, 1);
        continue;
      }
      // Hiệu ứng có delay: còn ẩn, chờ tới mốc born mới chạy (trước đây bị xoá ngay nên không bao giờ hiện).
      if (u < 0) continue;
      f.step(u, now);
    }
    for (const [key, group] of this.totals) {
      const age = now - group.last;
      if (age < 0 || age >= 580 || fightSettings().hideDamage) {
        this.stow('total', group.label);
        this.totals.delete(key);
        continue;
      }
      group.label.setAlpha(Math.min(1, (580 - age) / 190));
      if (!this.reduced) group.label.setScale(1 + 0.14 * Math.max(0, 1 - age / 120));
    }
    if (this.counter) {
      const c = this.counter;
      const age = now - c.last;
      const pop = 1 + 0.35 * Math.max(0, 1 - (now - c.pop) / 140);
      c.hits.setScale(pop);
      const a = age < 900 ? 1 : Math.max(0, 1 - (age - 900) / 300);
      c.hits.setAlpha(a);
      c.total.setAlpha(a);
      if (a <= 0 || age < -1) this.dropCounter();
    }
  }

  private end(f: Fx): void {
    if (f.done) f.done();
    else for (const o of f.objs) o.destroy();
  }

  clear(): void {
    for (const f of this.list) this.end(f);
    this.list = [];
    for (const group of this.totals.values()) this.stow('total', group.label);
    this.totals.clear();
    this.dropCounter();
  }

  /** Chiêu đánh liên tiếp cùng mục tiêu chỉ cần một dòng tổng sát thương. */
  burstTotal(key: string, x: number, y: number, amount: number, suffix = ''): void {
    if (fightSettings().hideDamage) return;
    let group = this.totals.get(key);
    const text = formatNumber((group?.amount ?? 0) + amount) + suffix;
    if (!group) this.totals.set(key, group = { label: this.label('total', text, '#ffdf88').setScale(1), amount: 0, last: this.now });
    group.amount += amount;
    group.last = this.now;
    const label = group.label.setText(text);
    const view = this.scene.cameras.main.worldView;
    const half = label.width * 0.58 + 4;
    const cx = Math.max(view.left + half, Math.min(view.right - half, x));
    label.setPosition(cx, y - 34).setAlpha(1);
  }

  private dropCounter(): void {
    this.counter?.hits.destroy();
    this.counter?.total.destroy();
    this.counter = null;
  }

  /** Cập nhật bảng đếm combo đặt trên đầu mục tiêu. */
  comboCounter(x: number, y: number, hits: number, total: number, final = false): void {
    if (fightSettings().hideDamage) return;
    if (!this.counter) {
      const style = (size: number, color: string) => ({
        fontFamily: '"Be Vietnam Pro", sans-serif',
        fontStyle: '800',
        fontSize: `${size}px`,
        color,
        stroke: '#1a0f08',
        strokeThickness: 5,
      });
      this.counter = {
        hits: this.scene.add.text(x, y, '', style(26, '#ffd76a')).setOrigin(0.5, 1).setDepth(this.depthTop + 60),
        total: this.scene.add.text(x, y + 2, '', style(16, '#ffffff')).setOrigin(0.5, 0).setDepth(this.depthTop + 60),
        last: this.now,
        pop: this.now,
      };
    }
    const c = this.counter;
    c.hits.setText(hits > 1 ? `${hits} đòn` : '').setPosition(x, y).setColor(final ? '#fff3c4' : '#ffd76a');
    c.total.setText(total.toLocaleString('vi-VN')).setPosition(x, y + 2);
    c.last = this.now + (final ? 500 : 0);
    c.pop = this.now;
  }

  /** Thêm một hiệu ứng tự vẽ: `step` nhận tiến độ 0..1, hết `life` thì các hình tự gỡ (hoặc gọi `done` nếu có). */
  add(objs: Phaser.GameObjects.GameObject[], life: number, step: Fx['step'], delay = 0, done?: () => void): void {
    const f: Fx = { objs, born: this.now + delay, created: this.now, life, step, done };
    if (delay > 0) for (const o of objs) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(false);
    const inner = step, { flat } = this;
    f.step = (u, now) => {
      for (const o of objs) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(true);
      // Hình dựng thêm giữa chừng theo kiểu hoà của hiệu ứng mẹ.
      const was = this.flat;
      this.flat = flat;
      inner(u, now);
      this.flat = was;
    };
    this.list.push(f);
    if (delay <= 0) f.step(0, this.now);
  }

  /** Kiểu hoà của lớp sáng lúc này. */
  get glow(): Phaser.BlendModes {
    return this.flat ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD;
  }

  img(key: string, x: number, y: number, tint: number, additive = true, depth = this.depthTop): Phaser.GameObjects.Image {
    const im = this.scene.add.image(x, y, key).setTint(tint).setDepth(depth);
    if (additive) im.setBlendMode(this.glow);
    return im;
  }

  // ------------------------------------------------------------ đòn đánh

  /** Vệt tay ngắn từ đúng vai đang đấm tới nắm tay. Mỏng, mờ nhanh để không che tay. */
  trail(x0: number, y0: number, x1: number, y1: number, hand: 'L' | 'R', scale = 1): void {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 4) return;
    const s = this.img('fx-streak', x1, y1, hand === 'L' ? LEFT_TINT : RIGHT_TINT, true, this.depthTop - 10);
    s.setOrigin(1, 0.5).setRotation(Math.atan2(y1 - y0, x1 - x0));
    const sx = len / 128;
    this.add([s], 110, (u) => {
      s.setScale(sx * (1 - 0.3 * u), 0.55 * scale * (1 - u));
      s.setAlpha(0.6 * (1 - u));
    });
  }

  /** Tia va chạm ở điểm trúng. Tay trái xanh trắng, tay phải cam vàng. */
  spark(x: number, y: number, hand: 'L' | 'R' | 'enemy', power = 1, facing = 1): void {
    if (this.quiet) return;
    const tint = hand === 'L' ? LEFT_TINT : hand === 'R' ? RIGHT_TINT : 0xc9a2ff;
    const flash = this.img('fx-flare', x, y, tint);
    const star = this.img('fx-star', x, y, HOT);
    star.setRotation(Math.random() * Math.PI);
    this.add([flash, star], 160 + 60 * power, (u) => {
      const e = easeOut(u);
      flash.setScale((0.35 + 0.5 * e) * power).setAlpha(1 - u);
      star.setScale((0.4 + 0.9 * e) * power, (0.25 + 0.5 * e) * power).setAlpha(1 - u * u);
    });
    const n = this.reduced ? 2 : Math.round(4 + 3 * power);
    for (let i = 0; i < n; i++) {
      const a = (Math.random() - 0.5) * 1.6 + (facing > 0 ? 0 : Math.PI);
      const sp = 40 + Math.random() * 70 * power;
      const d = this.img('fx-dot', x, y, i % 2 ? tint : GOLD);
      this.add([d], 180 + Math.random() * 120, (u) => {
        const e = easeOut(u);
        d.setPosition(x + Math.cos(a) * sp * e, y + Math.sin(a) * sp * e * 0.7 + 12 * u * u);
        d.setScale(0.22 * (1 - u) * power);
        d.setAlpha(1 - u);
      });
    }
  }

  /** Hạt sáng bay vào nắm tay khi tụ lực. Gọi mỗi khung, tần suất theo cường độ. */
  gather(x: number, y: number, intensity: number, dtMs: number): void {
    const rate = (this.reduced ? 0.012 : 0.04) * intensity;
    let n = rate * dtMs;
    while (n > 0) {
      if (n < 1 && Math.random() > n) break;
      n -= 1;
      const a = Math.random() * Math.PI * 2;
      const r = 50 + Math.random() * 45;
      const d = this.img('fx-dot', x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, Math.random() < 0.5 ? GOLD : HOT);
      this.add([d], 260, (u) => {
        const e = u * u;
        d.setPosition(x + Math.cos(a) * r * (1 - e), y + Math.sin(a) * r * 0.8 * (1 - e));
        d.setScale(0.12 + 0.18 * u);
        d.setAlpha(0.3 + 0.7 * u);
      });
    }
  }

  // ------------------------------------------------------------ Long Quyền

  /**
   * Cú kết thúc: lóe sáng, hàm rồng bung ra phía trước, vòng xung kích, bụi và đá văng.
   * `dragonKey` là lớp hàm rồng đã tách; `groundY` là mặt đất dưới mục tiêu.
   */
  finisher(x: number, y: number, facing: 1 | -1, groundY: number, dragonKey: string | null, scale = 1): void {
    const reduced = this.reduced;
    const flash = this.img('fx-flare', x, y, HOT);
    this.add([flash], 260, (u) => flash.setScale((1.2 + 2.6 * easeOut(u)) * scale).setAlpha(1 - u));
    if (dragonKey && this.scene.textures.exists(dragonKey)) {
      const d = this.img(dragonKey, x, y, 0xffffff);
      d.setOrigin(0.15, 0.5);
      const glow = this.img(dragonKey, x, y, GOLD);
      glow.setOrigin(0.15, 0.5);
      this.add([d, glow], 520, (u) => {
        const e = easeOut(u);
        const s = (1.15 + 1.1 * e) * scale;
        d.setPosition(x + facing * 70 * e * scale, y - 6 * e);
        d.setScale(s * facing, s).setAlpha(u < 0.25 ? 1 : 1 - (u - 0.25) / 0.75);
        glow.setPosition(d.x, d.y);
        glow.setScale(s * 1.18 * facing, s * 1.18).setAlpha(0.55 * (1 - u));
      });
    }
    // vòng xung kích dựng đứng tại điểm va chạm và vòng dẹt trên đất
    const shock = this.img('fx-shock', x, y, GOLD);
    this.add([shock], 360, (u) => {
      shock.setScale((0.25 + 0.75 * easeOut(u)) * scale * 0.9, (0.25 + 0.75 * easeOut(u)) * scale * 1.1).setAlpha(1 - u);
    });
    this.groundRing(x - facing * 10, groundY, 1.4 * scale, GOLD, 0);
    if (!reduced) this.groundRing(x - facing * 10, groundY, 2.1 * scale, HOT, 70);
    this.dust(x - facing * 20, groundY, reduced ? 4 : 10, 1.3 * scale, facing);
    if (!reduced) this.rocks(x, groundY, 8, facing, scale);
  }

  /** Mảnh băng của Tinh Linh Băng bay tới mục tiêu, để lại vệt lạnh, vỡ khi chạm. */
  shard(x: number, y: number, toX: number, toY: number, ms: number): void {
    const rot = Math.atan2(toY - y, toX - x);
    const core = this.img('fx-dot', x, y, 0xe8fbff);
    const glow = this.img('fx-dot', x, y, 0x5cc4ff);
    this.add([glow, core], ms, (u) => {
      const px = x + (toX - x) * u;
      const py = y + (toY - y) * u - 10 * Math.sin(u * Math.PI);
      core.setPosition(px, py).setRotation(rot).setScale(2.2, 0.55).setAlpha(1);
      glow.setPosition(px - Math.cos(rot) * 14, py - Math.sin(rot) * 14).setRotation(rot).setScale(4.2, 1.1).setAlpha(0.6);
    });
    this.groundRing(toX, toY + 40, 0.8, 0x9fdcff, ms, 0.7);
  }

  /** Dư chấn: vòng mờ và bụi lắng. */
  aftershock(x: number, groundY: number, scale = 1): void {
    this.groundRing(x, groundY, 1.8 * scale, GOLD, 0, 0.45);
    if (!this.reduced) this.groundRing(x, groundY, 2.6 * scale, GOLD, 160, 0.25);
    this.dust(x, groundY, this.reduced ? 2 : 5, 1.1 * scale, 0);
  }

  /**
   * Phát một chuỗi khung hiệu ứng từ sprite sheet (khung tên '0', '1', ...), một lần rồi biến mất.
   * Chế độ hoà màu Screen làm nền đen của tranh hiệu ứng trong suốt mà không cần tách nền.
   * `size` là bề rộng hiển thị (px thế giới); `ground` đặt đáy khung ở y thay vì tâm;
   * `from` bỏ qua các khung nhen nhóm để hình bùng lên đúng lúc trúng đòn; `originY` là hàng của mặt đất
   * trong khung (0..1) khi biết chính xác; `squash` ép dẹt tranh vẽ từ trên xuống cho nằm trên sàn.
   */
  sheetBurst(
    key: string,
    frames: number,
    fps: number,
    x: number,
    y: number,
    size: number,
    opts: { delay?: number; ground?: boolean; depth?: number; alpha?: number; flipX?: boolean; blend?: Phaser.BlendModes; from?: number; originY?: number; squash?: number } = {},
  ): void {
    if (!this.scene.textures.exists(key)) return;
    this.scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    const from = opts.from ?? 0;
    const left = frames - from;
    const im = this.scene.add.image(x, y, key, from).setBlendMode(opts.blend ?? Phaser.BlendModes.SCREEN);
    im.setOrigin(0.5, opts.originY ?? (opts.ground ? 0.92 : 0.5)).setDepth(opts.depth ?? this.depthTop);
    const s = size / Math.max(1, im.frame.width);
    im.setScale(opts.flipX ? -s : s, s * (opts.squash ?? 1));
    const alpha = opts.alpha ?? 1;
    const life = (left / fps) * 1000;
    this.add(
      [im],
      life,
      (u) => {
        const f = Math.min(frames - 1, from + Math.floor(u * left));
        if (String(im.frame.name) !== String(f)) im.setFrame(f);
        // Mờ dần ở hai khung cuối để không tắt cụt.
        im.setAlpha(alpha * Math.min(1, (1 - u) * (left / 2)));
      },
      opts.delay ?? 0,
    );
  }

  /**
   * Hiệu ứng bay chéo rồi nổ (nắm đấm vàng khổng lồ của Lục Đạo Thánh Quyền Lâm). Tranh vẽ nắm đấm chĩa
   * thẳng xuống: khi bay, khung 0..flyFrames-1 được xoay theo hướng bay (từ fromX, fromY tới toX, groundY) và giữ
   * nguyên cỡ; chạm đất thì đứng thẳng lại và phát các khung nổ còn lại tại chỗ.
   */
  flyingSheetBurst(
    key: string,
    frames: number,
    flyFrames: number,
    fps: number,
    fromX: number,
    fromY: number,
    toX: number,
    groundY: number,
    size: number,
    flyMs: number,
    opts: { delay?: number; blend?: Phaser.BlendModes } = {},
  ): void {
    if (!this.scene.textures.exists(key)) return;
    this.scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    const im = this.scene.add.image(fromX, fromY, key, 0).setBlendMode(opts.blend ?? Phaser.BlendModes.SCREEN);
    im.setDepth(this.depthTop + 6);
    const s = size / Math.max(1, im.frame.width);
    im.setScale(s, s);
    // Tranh chĩa xuống (+y), nên góc xoay = hướng bay − 90°.
    const rot = Math.atan2(groundY - fromY, toX - fromX) - Math.PI / 2;
    const rest = ((frames - flyFrames) / fps) * 1000;
    const life = flyMs + rest;
    this.add(
      [im],
      life,
      (u) => {
        const t = u * life;
        let f: number;
        if (t < flyMs) {
          const k = t / flyMs;
          // Lao nhanh dần về phía địch; đốt ngón tay (khoảng 84% chiều cao ô) là mũi bay.
          const e = k * k * 0.6 + k * 0.4;
          im.setOrigin(0.5, 0.84).setRotation(rot);
          im.setPosition(fromX + (toX - fromX) * e, fromY + (groundY - fromY) * e);
          f = Math.min(flyFrames - 1, Math.floor(k * flyFrames));
          im.setAlpha(Math.min(1, k * 6));
        } else {
          // Vòng chạm đất của tranh nằm ở ~78% chiều cao ô.
          im.setOrigin(0.5, 0.78).setRotation(0).setPosition(toX, groundY);
          const k = (t - flyMs) / Math.max(1, rest);
          f = Math.min(frames - 1, flyFrames + Math.floor(k * (frames - flyFrames)));
          im.setAlpha(Math.min(1, (1 - k) * 3));
        }
        if (String(im.frame.name) !== String(f)) im.setFrame(f);
      },
      opts.delay ?? 0,
    );
  }

  /**
   * Phóng sóng kiếm khí / trăng khuyết từ sprite sheet 4×4 bay dọc chiến trường (Bá Vương Trảm, Trảm Cành Đa).
   * Dùng chế độ hoà trộn SCREEN / ADD để nền đen tự biến mất hoàn toàn và giữ ánh sáng rực rỡ.
   */
  travelingSheetWave(
    key: string,
    frames: number,
    fps: number,
    fromX: number,
    y: number,
    toX: number,
    size: number,
    facing: 1 | -1,
    opts: { delay?: number; blend?: Phaser.BlendModes } = {},
  ): void {
    if (!this.scene.textures.exists(key)) return;
    this.scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    const im = this.scene.add.image(fromX, y, key, 0).setBlendMode(opts.blend ?? Phaser.BlendModes.ADD);
    im.setOrigin(0.5, 0.5).setDepth(this.depthTop + 8);
    const baseS = size / Math.max(1, im.frame.width);
    const life = (frames / fps) * 1000;
    this.add(
      [im],
      life,
      (u) => {
        const f = Math.min(frames - 1, Math.floor(u * frames));
        if (String(im.frame.name) !== String(f)) im.setFrame(f);
        const travel = 1 - Math.pow(1 - u, 1.8);
        const curS = baseS * (0.85 + 0.3 * Math.sin(Math.min(1, u * 1.4) * Math.PI));
        im.setPosition(fromX + (toX - fromX) * travel, y);
        im.setScale(facing * curS, curS);
        im.setAlpha(Math.min(1, (1 - u) * 3.2));
      },
      opts.delay ?? 0,
    );
  }

  /** Hạt lá đa vàng rơi nhẹ lơ lửng trong Lãnh Địa Mặt Trăng. */
  banyanLeaf(x: number, y: number, driftX: number, fallY: number, life = 1900): void {
    const leaf = this.img('fx-shard', x, y, Math.random() < 0.65 ? 0xffd76a : 0xffeeb0, true, this.depthTop + 20);
    const startRot = Math.random() * Math.PI * 2;
    const sway = 14 + Math.random() * 18;
    const phase = Math.random() * Math.PI * 2;
    const sc = 0.28 + Math.random() * 0.2;
    this.add([leaf], life, (u) => {
      const fade = u < 0.15 ? u / 0.15 : u > 0.8 ? (1 - u) / 0.2 : 1;
      leaf.setPosition(x + driftX * u + Math.sin(u * Math.PI * 3 + phase) * sway, y + fallY * u);
      leaf.setScale(sc, sc * (0.55 + 0.45 * Math.abs(Math.cos(u * 5 + phase))));
      leaf.setRotation(startRot + u * 2.8);
      leaf.setAlpha(0.85 * fade);
    });
  }

  groundRing(x: number, y: number, size: number, tint = GOLD, delay = 0, alpha = 0.9): void {
    if (this.quiet) return;
    const r = this.img('fx-ring', x, y, tint, true, this.depthGround + 2);
    this.add(
      [r],
      460,
      (u) => {
        r.setScale(0.2 + size * easeOut(u)).setAlpha(alpha * (1 - u));
      },
      delay,
    );
  }

  dust(x: number, y: number, n: number, size = 1, facing = 0): void {
    if (this.quiet) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI;
      const dir = facing ? -facing * (0.3 + Math.random()) : Math.cos(a);
      const sp = (30 + Math.random() * 60) * size;
      const d = this.img('fx-dust', x, y, 0xffffff, false, y + 2);
      d.setAlpha(0.8);
      const life = 520 + Math.random() * 400;
      this.add([d], life, (u) => {
        const e = easeOut(u);
        d.setPosition(x + dir * sp * e, y - 10 * size * e);
        d.setScale((0.5 + 0.9 * e) * size);
        d.setAlpha(0.75 * (1 - u));
      });
    }
  }

  rocks(x: number, y: number, n: number, facing: number, scale = 1): void {
    if (this.quiet) return;
    for (let i = 0; i < n; i++) {
      const vx = (facing * (40 + Math.random() * 110) + (Math.random() - 0.5) * 60) * scale;
      const vy = -(120 + Math.random() * 160) * scale;
      const r = this.img('fx-rock', x, y, 0xffffff, false, y + 5);
      const spin = (Math.random() - 0.5) * 12;
      const rs = 0.5 + Math.random() * 0.4;
      this.add([r], 620, (u) => {
        const t = u * 0.62;
        r.setPosition(x + vx * t, y + vy * t + 600 * t * t * scale);
        r.setRotation(spin * t);
        r.setScale(rs);
        r.setAlpha(u > 0.8 ? (1 - u) / 0.2 : 1);
      });
    }
  }

  // ------------------------------------------------------------ kỹ năng

  shieldPop(x: number, y: number, scale = 1): void {
    const s = this.img('fx-shock', x, y, 0x7fd8ff);
    this.add([s], 420, (u) => s.setScale((0.3 + 0.5 * easeOut(u)) * scale, (0.4 + 0.6 * easeOut(u)) * scale).setAlpha(1 - u));
  }

  /** Vảy sáng bay quanh thân khi Long Hóa. Gọi mỗi khung. */
  scales(x: number, y: number, height: number, dtMs: number): void {
    const rate = this.reduced ? 0.006 : 0.022;
    if (Math.random() > rate * dtMs) return;
    const sx = x + (Math.random() - 0.5) * height * 0.5;
    const sy = y - Math.random() * height;
    const s = this.img('fx-shard', sx, sy, Math.random() < 0.6 ? GOLD : HOT);
    const drift = (Math.random() - 0.5) * 30;
    s.setRotation(Math.random() * Math.PI);
    this.add([s], 700, (u) => {
      s.setPosition(sx + drift * u, sy - 40 * u);
      s.setScale(0.35 * (1 - u * 0.5)).setAlpha(Math.sin(u * Math.PI));
      s.rotation += 0.05;
    });
  }

  /** Biến hình: vòng xoáy, cột bụi, vòng xung kích lớn. */
  transformBurst(x: number, groundY: number, height: number): void {
    const flash = this.img('fx-flare', x, groundY - height * 0.5, HOT);
    this.add([flash], 500, (u) => flash.setScale(1 + 3 * easeOut(u)).setAlpha(0.56 * (1 - u)));
    this.groundRing(x, groundY, 2.4, GOLD, 0);
    this.groundRing(x, groundY, 3.4, HOT, 120, 0.6);
    this.dust(x, groundY, this.reduced ? 5 : 14, 1.6, 0);
    if (!this.reduced) this.rocks(x, groundY, 10, 0, 1.2);
  }

  /** Thiên Long Phá Giới: rồng vàng lao theo hướng mặt, kéo vệt sáng dài. */
  /**
   * Thiên Long Phá Giới: rồng vàng lao hết dải sát thương trong 1 giây đầu, lượn lại rồi tan.
   * Tổng 1,4 giây để người chơi kịp thấy tuyệt kỹ (trước là 0,7 giây, nhỏ hơn cả đòn Long Quyền).
   * `groundY`: mặt đất dưới tướng, để vẽ vòng xung kích dọc đường rồng bay.
   */
  dragonDash(x: number, y: number, facing: 1 | -1, length: number, dragonKey: string | null, groundY = y + 90): void {
    const LIFE = 1400;
    const trail = this.img('fx-streak', x, y, GOLD, true, this.depthTop - 5);
    trail.setOrigin(1, 0.5).setRotation(facing > 0 ? 0 : Math.PI);
    const head = dragonKey && this.scene.textures.exists(dragonKey) ? this.img(dragonKey, x, y, 0xffffff) : this.img('fx-flare', x, y, GOLD);
    head.setOrigin(0.2, 0.5);
    const glow = this.img('fx-flare', x, y, GOLD);
    const burst = this.img('fx-flare', x, y, 0xfff1c2);
    this.add([trail, head, glow, burst], LIFE, (u) => {
      // 0..0,7: lao tới cuối dải; 0,7..1: lượn lên nhẹ rồi mờ dần.
      const e = easeOut(Math.min(1, u / 0.7));
      const hx = x + facing * length * e;
      const lift = u < 0.7 ? 14 * Math.sin((u / 0.7) * Math.PI) : -30 * ((u - 0.7) / 0.3);
      head.setPosition(hx, y - lift);
      const pulse = 1 + 0.06 * Math.sin(u * Math.PI * 10);
      head.setScale(2.8 * pulse * facing, 2.8 * pulse).setAlpha(u < 0.8 ? 1 : (1 - u) / 0.2);
      glow.setPosition(hx + facing * 24, head.y).setScale(3.2 * pulse).setAlpha(0.8 * (1 - u));
      burst.setScale(1 + 5 * easeOut(Math.min(1, u * 4))).setAlpha(Math.max(0, 0.9 - u * 3.6));
      trail.setPosition(hx, head.y);
      trail.setScale(Math.max(0.1, (length * e) / 128), 6 * (1 - u * 0.6)).setAlpha(0.85 * (1 - u));
    });
    // Vòng xung kích nổ dọc đường rồng bay.
    const rings = this.reduced ? 2 : 5;
    for (let i = 0; i < rings; i++) {
      const k = (i + 1) / rings;
      this.groundRing(x + facing * length * k * 0.92, groundY, 1.6 + k, GOLD, 980 * easeOut(k) * 0.7, 0.85);
    }
  }

  // ------------------------------------------------------------ Tôn Ngộ Không

  /** Khói vàng khi phân thân hiện ra hoặc tan biến. */
  goldSmoke(x: number, groundY: number, scale = 1): void {
    const n = this.reduced ? 3 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const r = (14 + Math.random() * 26) * scale;
      const sx = x + Math.cos(a) * r;
      const sy = groundY - 50 * scale + Math.sin(a) * r * 0.9;
      const d = this.img('fx-dust', sx, sy, i % 3 ? 0xffe2a0 : 0xffc94a, false, groundY + 3);
      const rise = (24 + Math.random() * 30) * scale;
      this.add([d], 620 + Math.random() * 260, (u) => {
        const e = easeOut(u);
        d.setPosition(sx + Math.cos(a) * 18 * scale * e, sy - rise * e);
        d.setScale((0.6 + 1.1 * e) * scale);
        d.setAlpha(0.52 * (1 - u));
      });
    }
    const glow = this.img('fx-flare', x, groundY - 55 * scale, 0xffd76a);
    this.add([glow], 380, (u) => glow.setScale((0.6 + easeOut(u)) * scale).setAlpha(0.48 * (1 - u)));
  }

  /** Vệt mây sau lưng khi cưỡi Cân Đẩu Vân. Gọi mỗi khung. */
  cloudTrail(x: number, y: number, facing: number, dtMs: number, scale = 1): void {
    const rate = this.reduced ? 0.01 : 0.03;
    let n = rate * dtMs;
    while (n > 0) {
      if (n < 1 && Math.random() > n) break;
      n -= 1;
      const sx = x - facing * (20 + Math.random() * 20) * scale;
      const sy = y - Math.random() * 14 * scale;
      const d = this.img('fx-dust', sx, sy, 0xfff1c0, false, y + 1);
      this.add([d], 420, (u) => {
        d.setPosition(sx - facing * 26 * scale * u, sy - 6 * u);
        d.setScale((0.5 + 0.6 * u) * scale);
        d.setAlpha(0.7 * (1 - u));
      });
    }
  }

  /** Vòng lốc vàng nằm dẹt quanh thân khi Thất Thập Nhị Biến. */
  whirl(x: number, groundY: number, scale = 1): void {
    this.groundRing(x, groundY, 1.6 * scale, GOLD, 0, 0.8);
    if (!this.reduced) this.groundRing(x, groundY, 2.2 * scale, HOT, 90, 0.45);
  }

  /** Mây vàng phủ ngang chiến trường (Đại Náo Thiên Cung). */
  goldClouds(x0: number, x1: number, y: number, life = 2600): void {
    const n = this.reduced ? 2 : 7;
    for (let i = 0; i < n; i++) {
      const sx = x0 + ((i + Math.random() * 0.6) / n) * (x1 - x0);
      const sy = y + (Math.random() - 0.5) * 50;
      const c = this.img('fx-dust', sx, sy, i % 2 ? 0xffe2a0 : 0xffd06a, false, sy + 2);
      const big = 1.6 + Math.random() * 1.4;
      const drift = (Math.random() - 0.5) * 40;
      const delay = Math.random() * 300;
      this.add(
        [c],
        life,
        (u) => {
          const inA = Math.min(1, u * 6);
          const outA = u > 0.75 ? (1 - u) / 0.25 : 1;
          c.setPosition(sx + drift * u, sy - 10 * u);
          c.setScale(big * (0.7 + 0.3 * inA));
          c.setAlpha(0.35 * inA * outA);
        },
        delay,
      );
    }
    const wash = this.img('fx-glow', (x0 + x1) / 2, y - 60, 0xffd76a);
    this.add([wash], life, (u) => wash.setScale(9, 3).setAlpha(0.12 * Math.sin(Math.min(1, u * 1.2) * Math.PI)));
  }

  // ------------------------------------------------------------ Kael dạng rồng

  /** Mở mắt rồng: hai đốm đỏ loé lên ở chỗ mắt rồi tắt dần. `gap`: khoảng cách hai mắt (px). */
  dragonEyes(x: number, y: number, gap: number, scale = 1): void {
    for (const dx of [-gap / 2, gap / 2]) {
      const core = this.img('fx-flare', x + dx, y, 0xff3a2a, true, this.depthTop + 60);
      const glow = this.img('fx-dot', x + dx, y, 0xff6a3a, true, this.depthTop + 59);
      this.add([core, glow], 650, (u) => {
        const pop = u < 0.15 ? easeOut(u / 0.15) : 1;
        const a = u < 0.5 ? 1 : (1 - u) / 0.5;
        core.setScale(0.5 * pop * scale, 0.22 * pop * scale).setAlpha(a);
        glow.setScale(1.2 * pop * scale).setAlpha(0.55 * a);
      });
    }
  }

  /**
   * Tàn ảnh: một bản sao mờ của khung nhân vật, tan dần. `origin` là điểm neo (0 đến 1) của khung,
   * `sx` đã gồm hướng nhìn.
   */
  ghost(key: string, x: number, y: number, sx: number, sy: number, originX: number, originY: number, tint: number, alpha: number, life: number, depth: number, delay = 0): void {
    if (!this.scene.textures.exists(key)) return;
    const g = this.scene.add.image(x, y, key).setOrigin(originX, originY).setScale(sx, sy).setTint(tint).setDepth(depth).setBlendMode(Phaser.BlendModes.ADD);
    this.add([g], life, (u) => g.setAlpha(alpha * (1 - u)), delay);
  }

  /**
   * Bóng rồng nguyên thủy khổng lồ sau lưng Kael, cùng tư thế đấm. Hiện dần, đứng yên suốt nhịp Ngưng (`holdMs`),
   * rồi lao theo cú đấm và tan khi sóng quyền bùng ra.
   */
  dragonSpirit(key: string, x: number, y: number, sx: number, sy: number, originX: number, originY: number, facing: 1 | -1, holdMs: number, depth: number): void {
    if (!this.scene.textures.exists(key)) return;
    const tail = 520;
    const life = holdMs + tail;
    const s = this.scene.add.image(x, y, key).setOrigin(originX, originY).setTint(0xffc94a).setDepth(depth).setBlendMode(Phaser.BlendModes.ADD);
    const rim = this.scene.add.image(x, y, key).setOrigin(originX, originY).setTint(0xfff3c4).setDepth(depth + 0.01).setBlendMode(Phaser.BlendModes.ADD);
    const cut = holdMs / life;
    this.add([s, rim], life, (u) => {
      if (u < cut) {
        const k = easeOut(Math.min(1, u / (cut * 0.5)));
        const breathe = 1 + 0.015 * Math.sin(u * 40);
        s.setScale(sx * (0.92 + 0.08 * k) * breathe, sy * (0.92 + 0.08 * k) * breathe).setAlpha(0.42 * k).setX(x);
        rim.setScale(sx * 1.01, sy * 1.01).setAlpha(0.12 * k).setX(x);
      } else {
        const v = (u - cut) / (1 - cut);
        const e = easeOut(v);
        s.setX(x + facing * 140 * e).setScale(sx * (1 + 0.15 * e), sy * (1 + 0.05 * e)).setAlpha(0.6 * (1 - v));
        rim.setX(x + facing * 160 * e).setAlpha(0.3 * (1 - v));
      }
    });
  }

  /**
   * Sóng quyền của Long Thần Nhất Quyền: luồng sáng bắn thẳng theo hướng đấm, vòng xung kích và đá văng dọc đường.
   * `y`: độ cao nắm đấm, `groundY`: mặt đất.
   */
  fistWave(x: number, y: number, facing: 1 | -1, length: number, groundY: number, scale = 1): void {
    const reduced = this.reduced;
    const beam = this.img('fx-streak', x, y, HOT, true, this.depthTop + 20);
    const halo = this.img('fx-streak', x, y, GOLD, true, this.depthTop + 19);
    beam.setOrigin(0, 0.5);
    halo.setOrigin(0, 0.5);
    if (facing < 0) {
      beam.setFlipX(true).setOrigin(1, 0.5);
      halo.setFlipX(true).setOrigin(1, 0.5);
    }
    this.add([beam, halo], 620, (u) => {
      const reach = easeOut(Math.min(1, u / 0.35));
      const thick = u < 0.35 ? 1 : 1 - (u - 0.35) / 0.65;
      beam.setScale((length / 128) * reach, 0.9 * scale * thick).setAlpha(thick);
      halo.setScale((length / 128) * reach * 1.04, 2.4 * scale * thick).setAlpha(0.55 * thick);
    });
    const burst = this.img('fx-shock', x, y, HOT, true, this.depthTop + 21);
    this.add([burst], 420, (u) => burst.setScale((0.5 + 2.2 * easeOut(u)) * scale).setAlpha(1 - u));
    const flare = this.img('fx-flare', x, y, 0xffffff, true, this.depthTop + 22);
    this.add([flare], 300, (u) => flare.setScale((1.2 + 3 * easeOut(u)) * scale).setAlpha(1 - u));
    const rings = reduced ? 2 : 5;
    for (let i = 0; i < rings; i++) {
      const k = (i + 1) / rings;
      this.groundRing(x + facing * length * k * 0.95, groundY, (1.2 + 0.8 * k) * scale, i % 2 ? HOT : GOLD, 220 * k, 0.85);
    }
    this.groundRing(x, groundY, 3 * scale, HOT, 0, 0.95);
    this.dust(x, groundY, reduced ? 4 : 12, 1.6 * scale, -facing);
    if (!reduced) this.rocks(x + facing * 30, groundY, 12, facing, 1.3 * scale);
  }

  /** Nứt đất dọc đường lướt: chuỗi bụi và vòng nhỏ từ `x0` tới `x1`. */
  groundCrack(x0: number, x1: number, y0: number, y1: number, scale = 1): void {
    const n = this.reduced ? 3 : 7;
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const x = x0 + (x1 - x0) * k;
      const y = y0 + (y1 - y0) * k;
      this.groundRing(x, y, 0.7 * scale, GOLD, 30 * i, 0.55);
      if (!this.reduced || i % 2 === 0) this.dust(x, y, 2, 0.9 * scale, Math.sign(x1 - x0) || 1);
    }
  }

  /** Gạt đòn (Long Bộ Tá Lực): vòng cung sáng xanh trước mặt. */
  parryFlash(x: number, y: number, facing: 1 | -1, scale = 1): void {
    const arc = this.img('fx-shock', x, y, 0x9fe3ff, true, this.depthTop + 10);
    const spark = this.img('fx-flare', x, y, 0xffffff, true, this.depthTop + 11);
    arc.setRotation(facing > 0 ? -0.3 : 0.3);
    this.add([arc, spark], 260, (u) => {
      arc.setScale((0.35 + 0.35 * easeOut(u)) * scale, (0.7 + 0.4 * easeOut(u)) * scale).setAlpha(0.9 * (1 - u));
      spark.setScale((0.6 + 0.8 * easeOut(u)) * scale).setAlpha(1 - u);
    });
  }

  /** Hai vệt chém giao nhau khi phản công. Điểm chạm giữ nguyên khi máy quay di chuyển. */
  counterSlash(x: number, y: number, facing: number): void {
    this.spark(x, y, 'L', this.reduced ? 0.85 : 1.5, facing);
    if (this.reduced) return;
    for (const side of [-1, 1]) {
      const arc = this.img('fx-streak', x, y, side < 0 ? 0x5dfbff : 0xffdc81, true, this.depthTop + 14);
      const angle = facing * side * 0.78;
      arc.setRotation(angle);
      this.add([arc], 315, (t) => {
        const offset = (easeOut(t) - 0.44) * 112 * facing;
        arc.setPosition(x + Math.cos(angle) * offset, y + Math.sin(angle) * offset)
          .setScale(1.15 + 1.4 * t, 1.7 * (1 - t)).setAlpha(1 - t);
      }, side < 0 ? 0 : 52);
    }
  }

  /** Khi có thanh thông báo, gắn tên chiêu vào đó để tránh che nút điều khiển. */
  presentBanner?: (text: string, sub?: string, hero?: HeroId, form?: boolean) => void;

  /** Các dòng tên chiêu còn trên màn, để dòng mới tránh ra. */
  private banners: { text: Phaser.GameObjects.Text; half: number }[] = [];

  /** Dòng chữ tên tuyệt kỹ, bật lên giữa màn. `form`: tướng ra chiêu đang ở dạng biến hình (đổi chân dung cạnh tên). */
  banner(x: number, y: number, text: string, sub?: string, hero?: HeroId, form?: boolean): void {
    if (this.presentBanner) return this.presentBanner(text, sub, hero, form);
    const style = { fontFamily: '"Be Vietnam Pro", sans-serif', fontStyle: '900', color: '#ffe08a', stroke: '#3a1d05', strokeThickness: 8 };
    const t = this.scene.add.text(x, y, text, { ...style, fontSize: '46px' }).setOrigin(0.5).setDepth(this.depthTop + 80);
    // Giữ cả dòng chữ trong khung nhìn: thu nhỏ nếu rộng hơn khung (điện thoại), rồi đẩy vào trong mép.
    const view = this.scene.cameras.main.worldView;
    const fit = Math.min(this.textScale, (view.width - 32) / t.width);
    const half = (t.width * fit) / 2 + 16;
    x = view.width > half * 2 ? Math.min(view.right - half, Math.max(view.x + half, x)) : view.centerX;
    // Hai tướng tung tuyệt kỹ cùng lúc: dòng sau đứng trên dòng trước, không đè chữ lên nhau.
    this.banners = this.banners.filter((b) => b.text.active).sort((a, b) => b.text.y - a.text.y);
    const tall = (sub ? 98 : 54) * this.textScale;
    for (const b of this.banners) if (Math.abs(b.text.x - x) < b.half + half && Math.abs(b.text.y - y) < tall) y = b.text.y - tall;
    y = Math.max(view.y + 34, y);
    this.banners.push({ text: t, half });
    t.setPosition(x, y);
    const objs: Phaser.GameObjects.GameObject[] = [t];
    let st: Phaser.GameObjects.Text | null = null;
    if (sub) {
      st = this.scene.add
        .text(x, y + 44 * fit, sub, { ...style, fontStyle: '700', fontSize: '20px', color: '#fff3c4', strokeThickness: 5 })
        .setOrigin(0.5)
        .setDepth(this.depthTop + 80);
      st.setScale(Math.min(this.textScale, (view.width - 32) / st.width));
      objs.push(st);
    }
    this.add(objs, 1700, (u) => {
      const pop = u < 0.12 ? 0.6 + 0.4 * easeOut(u / 0.12) * 1.08 : 1 + 0.04 * (1 - u);
      const a = u < 0.8 ? 1 : (1 - u) / 0.2;
      t.setScale(pop * fit).setAlpha(a);
      st?.setAlpha(a * Math.min(1, u * 4));
    });
  }

  deathPoof(x: number, y: number): void {
    this.dust(x, y, this.reduced ? 3 : 8, 1.2, 0);
    const r = this.img('fx-shock', x, y - 40, 0xb48cff);
    this.add([r], 500, (u) => r.setScale(0.3 + 0.8 * easeOut(u)).setAlpha(0.8 * (1 - u)));
  }

  /** Số sát thương bay lên. */
  /** `tint`: màu thay cho màu mặc định của loại số (ví dụ số ngả đỏ theo tầng Huyết Mạch). */
  number(x: number, y: number, text: string, kind: 'normal' | 'big' | 'heal' | 'enemy' | 'shield', tint?: string): void {
    // Cài đặt "Ẩn số sát thương": bỏ số sát thương, vẫn giữ số hồi máu và khiên.
    if (fightSettings().hideDamage && kind !== 'heal' && kind !== 'shield') return;
    const color = tint ?? (kind === 'heal' ? '#7dff9a' : kind === 'enemy' ? '#ff8a8a' : kind === 'shield' ? '#9fe3ff' : kind === 'big' ? '#ffd76a' : '#ffffff');
    const look: LabelLook = kind === 'big' || kind === 'normal' ? kind : 'small';
    const t = this.label(look, text, color);
    const k = this.textScale;
    if (kind === 'normal' || kind === 'big') {
      this.numStack.i = this.now - this.numStack.at < 180 ? (this.numStack.i + 1) % 4 : 0;
      this.numStack.at = this.now;
      y -= this.numStack.i * 15 * k;
      x += (this.numStack.i % 2 ? 1 : -1) * this.numStack.i * 6 * k;
    } else if (kind === 'heal') {
      this.healStack.i = this.now - this.healStack.at < 400 ? (this.healStack.i + 1) % 4 : 0;
      this.healStack.at = this.now;
      y -= this.healStack.i * 18 * k;
      x -= (26 + this.healStack.i * 4) * k;
    }
    // giữ cả dòng chữ trong khung nhìn (chữ dài như "chí mạng" không bị cắt ở mép)
    const view = this.scene.cameras.main.worldView;
    const half = (t.width * k * (kind === 'big' ? 1.26 : 1)) / 2 + 20;
    if (view.width > half * 2) x = Math.min(view.right - half, Math.max(view.x + half, x));
    const dx = (Math.random() - 0.5) * 30;
    this.add([t], kind === 'big' ? 1000 : 700, (u) => {
      const pop = kind === 'big' ? 1 + 0.26 * Math.max(0, 1 - u * 6) : 1;
      t.setPosition(x + dx * u, y - 46 * k * easeOut(u));
      t.setScale(pop * k);
      t.setAlpha(u < 0.7 ? 1 : (1 - u) / 0.3);
    }, 0, () => this.stow(look, t));
  }
}
