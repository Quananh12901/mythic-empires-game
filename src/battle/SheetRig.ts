import { hasOrQueued } from './loadGuard';
import Phaser from 'phaser';
import { clipMs, FOREST_UNITS, SHEET_EXTS, type ClipDef, type ForestSkillId, type ForestUnitDef, type ForestUnitId } from '../config/forest';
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
        cutSheet(scene, key, raw, sh.cols, sh.rows, isVfx(name));
      } catch (err) {
        console.warn('Không xử lý được sprite sheet', sh.path, err);
        missing.add(key);
      }
      if (scene.textures.exists(raw)) scene.textures.remove(raw);
    }
  }
}

function cutSheet(scene: Phaser.Scene, key: string, raw: string, cols: number, rows: number, vfx: boolean): void {
  const src = scene.textures.get(raw).getSourceImage() as HTMLImageElement;
  const w = src.naturalWidth || src.width;
  const h = src.naturalHeight || src.height;
  const fw = Math.floor(w / cols);
  const fh = Math.floor(h / rows);
  if (fw < 4 || fh < 4) throw new Error(`Ảnh quá nhỏ cho lưới ${cols}×${rows}`);
  let tex: Phaser.Textures.Texture;
  let meta: SheetInfo;
  if (vfx) {
    // Hiệu ứng: dùng ảnh gốc, không cần tách nền; gốc vẽ ở tâm khung.
    scene.textures.renameTexture(raw, key);
    tex = scene.textures.get(key);
    meta = { fw, fh, anchorX: fw / 2, anchorY: fh / 2, refHeight: fh };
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
}

/** Thời gian nháy trắng khi trúng đòn (ms). */
const FLASH_MS = 80;

export class SheetRig {
  private im: Phaser.GameObjects.Image;
  private flash: Phaser.GameObjects.Image;
  readonly shadow: Phaser.GameObjects.Image;
  private def: ForestUnitDef;
  /** Cỡ chuẩn: chiều cao hiển thị chia chiều cao nhân vật trong sheet base. */
  private baseScale: number;
  private baseCell: { fw: number; fh: number };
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
    const b = info.get(sheetKey(unit, 'base'))!;
    this.baseScale = heightPx / Math.max(1, b.refHeight);
    this.baseCell = { fw: b.fw, fh: b.fh };
    this.baseAnchor = { anchorX: b.anchorX, anchorY: b.anchorY };
    this.shadow = scene.add.image(0, 0, 'fx-shadow').setAlpha(0.55);
    this.im = scene.add.image(0, 0, sheetKey(unit, 'base'), '0');
    this.flash = scene.add.image(0, 0, sheetKey(unit, 'base'), '0').setTintFill(0xffffff).setAlpha(0);
  }

  /** Chọn chuỗi khung theo trạng thái. Trả về khoá sheet và số khung, hoặc null nếu nên ẩn. */
  private pick(s: SheetUnitState): { sheet: string; frame: number } | null {
    const c = this.def.clips;
    const play = (clip: ClipDef, t: number): { sheet: string; frame: number } | null => {
      if (!hasSheet(this.unit, clip.sheet)) return null;
      let i = Math.floor((Math.max(0, t) / 1000) * clip.fps);
      i = clip.loop ? i % clip.count : Math.min(clip.count - 1, i);
      return { sheet: clip.sheet, frame: clip.start + i };
    };
    if (!s.alive) return play(c.defeat, s.deadT) ?? play(c.idle, 0);
    if (s.spawnT < clipMs(c.spawn)) {
      const r = play(c.spawn, s.spawnT);
      if (r) return r;
    }
    if (s.skill) {
      const sk = this.def.skills.find((k) => k.id === s.skill!.id);
      const r = sk ? play(sk.clip, s.skill.t) : null;
      if (r) return r;
      // Thiếu tranh kỹ năng: kéo dãn cú đánh thường cho vừa thời gian tung chiêu.
      return play({ ...c.attack, fps: (c.attack.count / Math.max(1, s.skill.duration)) * 1000 }, s.skill.t);
    }
    if (s.attackT >= 0) return play(c.attack, s.attackT);
    if (s.hurtAge < clipMs(c.hurt)) {
      const r = play(c.hurt, s.hurtAge);
      if (r) return r;
    }
    return play(s.moving ? c.run : c.idle, s.time);
  }

  update(s: SheetUnitState): void {
    const p = this.pick(s);
    const key = p ? sheetKey(this.unit, p.sheet) : '';
    const meta = info.get(key);
    if (!p || !meta) {
      this.setVisible(false);
      return;
    }
    // Hết chuỗi gục thì ẩn hẳn; thiếu tranh gục thì mờ dần như bóng tập luyện.
    const defeatMs = clipMs(this.def.clips.defeat);
    const hasDefeat = hasSheet(this.unit, this.def.clips.defeat.sheet);
    let alpha = 1;
    if (!s.alive) alpha = hasDefeat ? Math.max(0, 1 - Math.max(0, s.deadT - defeatMs) / 250) : Math.max(0, 1 - s.deadT / 700);
    // Xuất hiện khi thiếu tranh: hiện dần.
    if (s.alive && !hasSheet(this.unit, this.def.clips.spawn.sheet)) alpha = Math.min(1, s.spawnT / 400);
    this.setVisible(alpha > 0.01);
    if (alpha <= 0.01) return;

    // Sheet cùng cỡ ô với base được vẽ cùng khổ: dùng chung tỉ lệ và điểm chân của base, để quầng sáng
    // tràn xuống đáy ô ở khung kỹ năng không làm boss nhấc lên. Khác cỡ thì quy theo chiều cao nhân vật.
    const sameCell = meta.fw === this.baseCell.fw && meta.fh === this.baseCell.fh;
    const S = sameCell ? this.baseScale : this.heightPx / Math.max(1, meta.refHeight);
    const anchor = sameCell ? this.baseAnchor : meta;
    const hurtK = Math.max(0, 1 - s.hurtAge / 140);
    const knock = s.alive ? -s.facing * (hurtK * 8 + s.knock) : 0;
    const x = s.x + knock;
    const frame = String(p.frame);
    for (const im of [this.im, this.flash]) {
      if (im.texture.key !== key) im.setTexture(key, frame);
      else if (im.frame.name !== frame) im.setFrame(frame);
      im.setOrigin(anchor.anchorX / meta.fw, anchor.anchorY / meta.fh);
      im.setPosition(x, s.y);
      im.setScale(S * s.facing, S);
      im.setDepth((s.alive ? s.y : s.y - 40) + (im === this.flash ? 0.01 : 0));
    }
    this.im.setAlpha(alpha);
    const flash = s.alive && s.hurtAge >= 0 && s.hurtAge < FLASH_MS ? 1 - s.hurtAge / FLASH_MS : 0;
    // Tranh nhiều chi tiết: phủ trắng 60% là đủ thấy đòn trúng mà không xoá mất hình khi bị đánh liên hoàn.
    this.flash.setAlpha(0.6 * flash * alpha);
    const w = this.heightPx * 0.8;
    this.shadow
      .setPosition(x, s.y + 2)
      .setScale(w / 128, (w * 0.32) / 48)
      .setDepth(s.y - 1)
      .setAlpha(0.55 * alpha);
  }

  private setVisible(v: boolean): void {
    this.im.setVisible(v);
    this.flash.setVisible(v);
    this.shadow.setVisible(v);
  }

  destroy(): void {
    this.im.destroy();
    this.flash.destroy();
    this.shadow.destroy();
  }
}
