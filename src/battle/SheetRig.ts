import { fightSettings } from './fightSettings';
import { hasOrQueued } from './loadGuard';
import Phaser from 'phaser';
import { clipMs, FOREST_UNITS, SHEET_EXTS, type ForestSkillId, type ForestUnitDef, type ForestUnitId } from '../config/forest';
import { isBossId } from '../config/bosses';
import { hasBlackBackdrop, keyOutBlack, sheetAnchor } from '../systems/sprites/sheetPixels';

/**
 * Bộ nạp sprite sheet chuẩn và hình nhân vật vẽ từ sheet (quái chương Khu rừng bị nguyền rủa).
 *
 * Mỗi sheet chia lưới đều, khung đặt tên '0', '1', ... theo hàng. Sheet nhân vật nền đen được tách
 * nền khi tải (một lần); sheet hiệu ứng giữ nguyên vì vẽ bằng chế độ Screen.
 * Tranh mặc định nhìn sang phải; lật ngang bằng scaleX âm.
 */

interface SheetInfo {
  fw: number;
  fh: number;
  anchorX: number;
  anchorY: number;
  refHeight: number;
}

const info = new Map<string, SheetInfo>();
/** Sheet không tải được (chưa có tranh). Ghi nhớ cả phiên để khỏi gọi lại mỗi lần vào trận. */
const missing = new Set<string>();

export const sheetKey = (unit: ForestUnitId, sheet: string) => `forest-${unit}-${sheet}`;
const rawKey = (key: string) => `${key}#raw`;
const isVfx = (sheet: string) => sheet.startsWith('vfx_');

/** Có sheet này chưa (đã tải và cắt khung). */
export const hasSheet = (unit: ForestUnitId, sheet: string) => info.has(sheetKey(unit, sheet));

/** Kết quả dò tranh: đường dẫn (không đuôi) → tệp ảnh thật đầu tiên tìm thấy. Chưa dò xong thì null. */
let present: Map<string, string> | null = null;
let probing: Promise<void> | null = null;

/**
 * Dò trước tranh nào đã có, gọi một lần lúc khởi động. Máy chủ phát triển và nhiều host trả trang HTML
 * thay vì lỗi 404 cho tệp thiếu, nên kiểm tra kiểu nội dung là ảnh. Nhờ vậy trận chỉ tải tranh có thật
 * và console không đầy lỗi khi chưa thả tranh vào.
 */
export function probeForestSheets(): Promise<void> {
  if (probing) return probing;
  const isImage = (url: string) =>
    fetch(url, { method: 'HEAD', cache: 'no-cache' })
      .then((r) => r.ok && (r.headers.get('content-type') ?? '').startsWith('image/'))
      .catch(() => false);
  const paths = Object.values(FOREST_UNITS).flatMap((u) => Object.values(u.sheets).map((s) => s.path));
  probing = Promise.all(
    paths.map(async (path) => {
      // WebP (đã tách nền bằng npm run forest) trước, PNG thả tay sau.
      for (const ext of SHEET_EXTS) if (await isImage(path + ext)) return [path, path + ext] as const;
      return null;
    }),
  ).then((found) => {
    present = new Map(found.filter((f): f is readonly [string, string] => !!f));
  });
  return probing;
}

/** Xếp hàng tải mọi sheet của các quái cần cho trận. Gọi trong preload của cảnh. */
export function preloadForestSheets(scene: Phaser.Scene, units: ForestUnitId[]): void {
  let queued = false;
  for (const u of units) {
    for (const [name, def] of Object.entries(FOREST_UNITS[u].sheets)) {
      const key = sheetKey(u, name);
      if (info.has(key) || missing.has(key) || scene.textures.exists(key)) continue;
      const url = present ? present.get(def.path) : def.path + SHEET_EXTS[0];
      if (!url) {
        missing.add(key);
        continue;
      }
      scene.load.image(rawKey(key), url);
      queued = true;
    }
  }
  if (!queued) return;
  const onError = (file: Phaser.Loader.File) => {
    if (typeof file.key === 'string' && file.key.startsWith('forest-')) missing.add(file.key.replace('#raw', ''));
  };
  scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
  scene.load.once(Phaser.Loader.Events.COMPLETE, () => scene.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onError));
}

/**
 * Tải (nếu chưa có) rồi cắt khung sheet của các quái, gọi được giữa cảnh, ví dụ khi đổi đội hình.
 * `done` chạy khi xong, kể cả khi thiếu tranh (lúc đó quái dùng hình tạm).
 */
export function ensureForestSheets(scene: Phaser.Scene, units: ForestUnitId[], done: () => void): void {
  const finish = () => {
    prepareForestSheets(scene, units);
    done();
  };
  const start = () => {
    preloadForestSheets(scene, units);
    if (scene.load.list.size === 0 && !scene.load.isLoading()) {
      finish();
      return;
    }
    scene.load.once(Phaser.Loader.Events.COMPLETE, finish);
    if (!scene.load.isLoading()) scene.load.start();
  };
  // Đợi dò tranh xong (thường đã xong từ lúc khởi động) để không gọi tệp không có.
  if (probing) void probing.then(start);
  else start();
}

/** Cắt khung và tách nền cho các sheet vừa tải. Gọi đầu create của cảnh. */
export function prepareForestSheets(scene: Phaser.Scene, units: ForestUnitId[]): void {
  for (const u of units) {
    const def = FOREST_UNITS[u];
    for (const [name, sh] of Object.entries(def.sheets)) {
      const key = sheetKey(u, name);
      if (info.has(key)) continue;
      const raw = rawKey(key);
      if (!hasOrQueued(scene, raw)) continue;
      try {
        cutSheet(scene, key, raw, sh.cols, sh.rows, isVfx(name), u);
      } catch (err) {
        console.warn('Không xử lý được sprite sheet', sh.path, err);
        missing.add(key);
      }
      if (scene.textures.exists(raw)) scene.textures.remove(raw);
    }
  }
}

function cutSheet(scene: Phaser.Scene, key: string, raw: string, cols: number, rows: number, vfx: boolean, unit: ForestUnitId): void {
  const src = scene.textures.get(raw).getSourceImage() as HTMLImageElement;
  const w = src.naturalWidth || src.width;
  const h = src.naturalHeight || src.height;
  const fw = Math.floor(w / cols);
  const fh = Math.floor(h / rows);
  if (fw < 4 || fh < 4) throw new Error(`Ảnh quá nhỏ cho lưới ${cols}×${rows}`);
  let tex: Phaser.Textures.Texture;
  let meta: SheetInfo;
  if (vfx || rows === 2) {
    // Tranh 4×2 đã tách nền và neo theo chân. Tái dùng texture, tránh sao chép qua canvas khi vào trận.
    scene.textures.renameTexture(raw, key);
    tex = scene.textures.get(key);
    const height = FOREST_UNITS[unit].artHeight ?? (unit === 'wolf' ? 170 : unit === 'salamander' ? 112 : fh === 300 ? 232 : 181);
    meta = vfx ? { fw, fh, anchorX: fw / 2, anchorY: fh / 2, refHeight: fh }
      : { fw, fh, anchorX: fw / 2, anchorY: fh - 14, refHeight: height };
  } else {
    const canvas = scene.textures.createCanvas(key, w, h)!;
    const ctx = canvas.getContext();
    ctx.drawImage(src, 0, 0);
    const img = ctx.getImageData(0, 0, w, h);
    if (hasBlackBackdrop(img.data, w, h, cols, rows)) {
      keyOutBlack(img.data, w, h, { cols, rows });
      ctx.putImageData(img, 0, 0);
    }
    const a = sheetAnchor(img.data, w, h, cols, rows);
    canvas.refresh();
    tex = canvas;
    meta = { fw, fh, ...a };
  }
  for (let i = 0; i < cols * rows; i++) tex.add(String(i), 0, (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh);
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  info.set(key, meta);
}

/** Trạng thái hiển thị mỗi khung, do đấu trường đọc từ mô phỏng. Mọi mốc tính bằng ms đồng hồ hiển thị. */
export interface SheetUnitState {
  x: number;
  y: number;
  facing: 1 | -1;
  /** Đồng hồ cho các chuỗi lặp (đứng, chạy). */
  time: number;
  moving: boolean;
  alive: boolean;
  /** ms kể từ lúc bắt đầu cú đánh thường, -1 nếu không đánh. */
  attackT: number;
  /** Kỹ năng đang tung và ms kể từ lúc bắt đầu. */
  skill: { id: ForestSkillId; t: number; duration: number } | null;
  /** ms kể từ lần trúng đòn gần nhất. */
  hurtAge: number;
  /** ms kể từ lúc xuất hiện. */
  spawnT: number;
  /** ms kể từ lúc gục. */
  deadT: number;
  /** Đẩy lùi thêm (px thế giới). */
  knock: number;
  /** Quỵ xuống chờ đứng dậy: 1 là quỵ hẳn, 0 là đứng. */
  fallen?: number;
  /** Boss Đấu trường: tư thế của chiêu đang tung (ô trong tấm 4×2). Thiếu thì tự chọn theo trạng thái. */
  pose?: number;
  /** Độ rõ của hình: 0 là đã tan vào bóng tối. */
  seen?: number;
  /** Phủ màu lên hình (nguội đá, đóng băng). */
  tint?: number;
  /** Bị đánh văng: cao khỏi mặt đất (px), xoay quanh giữa thân (radian), và đã tan tới đâu (0..1). */
  thrown?: { lift: number; spin: number; fade: number };
}

/** Thời gian nháy trắng khi trúng đòn (ms). */
const FLASH_MS = 80;
/** Boss gục: đứng khựng, rung lên rồi mới tan (ms). */
export const BOSS_FALL_MS = 1900;

export class SheetRig {
  private im: Phaser.GameObjects.Image;
  private flash: Phaser.GameObjects.Image;
  private backlight?: Phaser.GameObjects.Image;
  readonly shadow: Phaser.GameObjects.Image;
  private def: ForestUnitDef;
  /** Tấm 4×2 của boss: ô 3 là quỵ, chạy bằng ô 1 và 2. */
  private boss: boolean;
  /** Cỡ chuẩn: chiều cao hiển thị chia chiều cao nhân vật trong sheet base. */
  private baseScale: number;
  private baseAnchor: { anchorX: number; anchorY: number };

  /** Có đủ tranh để vẽ quái này bằng sheet không (ít nhất phải có base.png). */
  static available(unit: ForestUnitId): boolean {
    return hasSheet(unit, 'base');
  }

  constructor(
    scene: Phaser.Scene,
    private unit: ForestUnitId,
    /** Chiều cao hiển thị mong muốn (px thế giới). */
    readonly heightPx: number,
  ) {
    this.def = FOREST_UNITS[unit];
    this.boss = this.def.skills.length > 0 || isBossId(unit);
    const b = info.get(sheetKey(unit, 'base'))!;
    this.baseScale = heightPx / Math.max(1, b.refHeight);
    this.baseAnchor = { anchorX: b.anchorX, anchorY: b.anchorY };
    this.shadow = scene.add.image(0, 0, 'fx-shadow').setAlpha(0.55);
    if (this.def.boss && scene.textures.exists('fx-glow')) {
      this.backlight = scene.add.image(0, 0, 'fx-glow').setBlendMode('SCREEN').setVisible(false)
        .setDisplaySize(heightPx * 1.68, heightPx * 1.45).setTint(this.def.glow ?? 0xffd3a1);
    }
    this.im = scene.add.image(0, 0, sheetKey(unit, 'base'), '0');
    this.flash = scene.add.image(0, 0, sheetKey(unit, 'base'), '0').setTintFill(0xffffff).setAlpha(0);
  }

  /** Các khung đều neo theo chân. Dùng đúng mốc va chạm của mô phỏng cho cả đòn nặng và chiêu. */
  private pose(s: SheetUnitState): number {
    const boss = this.boss;
    const recoil = boss ? 3 : 7;
    if (!s.alive || (s.fallen ?? 0) > 0) return recoil;
    if (s.pose !== undefined) return s.pose;
    if (s.skill) {
      const sk = this.def.skills.find(k => k.id === s.skill!.id);
      if (sk) {
        const i = Math.floor(Math.max(0, s.skill.t) * sk.clip.fps / 1000);
        return sk.clip.poses[Math.min(i, sk.clip.count - 1)];
      }
    }
    if (s.attackT >= 0) {
      const { hitAt, duration } = this.def.attack;
      if (s.attackT < hitAt) return 4;
      if (s.attackT > duration * .84) return 0;
      return this.def.slam || this.unit === 'shadowBrute' || this.unit === 'lavaGolem' ? 6 : 5;
    }
    if (s.hurtAge < 125) return recoil;
    if (!s.moving) return 0;
    const k = Math.floor(s.time * this.def.clips.run.fps / 1000) % 4;
    return boss ? [0, 1, 0, 2][k] : [1, 2, 3, 0][k];
  }

  update(s: SheetUnitState): void {
    const key = sheetKey(this.unit, 'base');
    const meta = info.get(key);
    if (!meta) {
      this.setVisible(false);
      return;
    }
    // Boss lớn gục: khựng lại một nhịp rồi mới đổ và tan.
    const fall = this.def.boss && this.boss ? Math.max(0, s.deadT - BOSS_FALL_MS * 0.42) / (BOSS_FALL_MS * 0.58) : s.deadT / (clipMs(this.def.clips.defeat) + 160);
    const fade = s.thrown?.fade ?? Math.min(1, Math.max(0, fall));
    const alpha = (s.alive ? Math.min(1, s.spawnT / 300) : 1 - fade) * (s.seen ?? 1);
    this.setVisible(alpha > 0.01);
    if (alpha <= 0.01) return;

    const S = this.baseScale;
    const anchor = this.baseAnchor;
    const hurtK = Math.max(0, 1 - s.hurtAge / 140);
    const knock = s.alive ? -s.facing * (hurtK * 8 + s.knock) : 0;
    // Vừa gục: rung mạnh rồi tắt dần.
    const shiver = !s.alive && this.boss && this.def.boss && !fightSettings().reducedFx ? 5 * Math.sin(s.deadT / 17) * Math.max(0, 1 - s.deadT / (BOSS_FALL_MS * 0.5)) : 0;
    const x = s.x + knock + shiver;
    const frame = String(this.pose(s));
    const light = fightSettings().reducedFx;
    const phase = Math.min(1, s.attackT / this.def.attack.duration);
    const surge = s.attackT < 0 ? 0 : phase < .5 ? -.036 * Math.sin(phase * Math.PI * 2)
      : .105 * Math.cos((phase - .5) * Math.PI);
    const step = s.moving && s.attackT < 0 && !s.skill ? 3.5 * Math.sin(s.time * this.def.clips.run.fps * .00157) ** 2 : 0;
    const fallen = s.fallen ?? 0;
    const lean = s.thrown ? 0 : fallen > 0 ? (this.def.skills ? -0.05 : -0.3) * fallen : s.alive ? (s.attackT < 0 && !s.skill ? .012 * Math.sin(s.time / 345 + s.y) : surge * .48) : -.59 * fade;
    // Thân xoay quanh giữa người, không quanh gót chân.
    const mid = this.heightPx * 0.45;
    const air = s.thrown ? { x: -Math.sin(s.thrown.spin) * mid, y: (Math.cos(s.thrown.spin) - 1) * mid - s.thrown.lift } : null;
    const advance = s.alive ? surge * this.heightPx : 0;
    for (const im of [this.im, this.flash]) {
      if (im.texture.key !== key) im.setTexture(key, frame);
      else if (im.frame.name !== frame) im.setFrame(frame);
      im.setOrigin(anchor.anchorX / meta.fw, anchor.anchorY / meta.fh);
      im.setPosition(x + (air?.x ?? (light ? 0 : advance * s.facing)), s.y + (air?.y ?? (light ? 0 : -step)));
      im.setRotation(s.thrown?.spin ?? (light ? 0 : lean * s.facing));
      im.setScale(S * s.facing, S * (1 - 0.1 * fallen));
      im.setDepth((s.alive || s.thrown ? s.y : s.y - 40) + (im === this.flash ? 0.01 : 0));
    }
    this.im.setAlpha(alpha * (1 - 0.35 * fallen));
    if (s.tint === undefined) this.im.clearTint();
    else this.im.setTint(s.tint);
    this.backlight?.setPosition(x, s.y - this.heightPx * .55).setDepth(-1)
      .setVisible(!fightSettings().reducedFx).setAlpha((.24 + .13 * hurtK) * alpha);
    const flash = s.alive ? (s.hurtAge >= 0 && s.hurtAge < FLASH_MS ? 1 - s.hurtAge / FLASH_MS : 0) : s.thrown ? Math.max(0, 1 - s.deadT / 130) : this.boss && this.def.boss ? Math.max(0, 1 - s.deadT / 260) : 0;
    // Tranh nhiều chi tiết: phủ trắng 60% là đủ thấy đòn trúng mà không xoá mất hình khi bị đánh liên hoàn.
    this.flash.setAlpha(0.6 * flash * alpha);
    const w = this.heightPx * 0.8;
    this.shadow
      .setPosition(x, s.y + 2)
      .setScale(w / 128, (w * 0.32) / 48)
      .setDepth(s.y - 1)
      .setAlpha(0.55 * alpha);
  }

  /** Tàn ảnh của một tư thế đặt ở chỗ khác, đúng cỡ và đúng chỗ chạm chân. Người gọi tự gỡ. */
  echo(scene: Phaser.Scene, frame: number, x: number, y: number, facing: 1 | -1): Phaser.GameObjects.Image {
    const key = sheetKey(this.unit, 'base');
    const meta = info.get(key)!;
    return scene.add
      .image(x, y, key, String(frame))
      .setOrigin(this.baseAnchor.anchorX / meta.fw, this.baseAnchor.anchorY / meta.fh)
      .setScale(this.baseScale * facing, this.baseScale)
      .setDepth(y);
  }

  private setVisible(v: boolean): void {
    this.im.setVisible(v);
    this.flash.setVisible(v);
    this.shadow.setVisible(v);
    if (!v) this.backlight?.setVisible(false);
  }

  destroy(): void {
    this.im.destroy();
    this.flash.destroy();
    this.shadow.destroy();
    this.backlight?.destroy();
  }
}
