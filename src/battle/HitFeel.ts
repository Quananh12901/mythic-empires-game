import type { AnyHitKind } from './BattleSim';

/**
 * Cảm giác lực của đòn: khựng hình khi trúng đòn nặng, chậm lại ở đòn kết liễu.
 * Chỉ bẻ cong thời gian đưa vào mô phỏng và phần vẽ, nên kết quả trận không đổi.
 */
export class HitFeel {
  private clock = 0;
  private stopLeft = 0;
  private lastStop = -1e9;
  private slowLeft = 0;
  private slowScale = 1;

  /** Đòn trúng nhiều địch hoặc đánh liên hoàn chỉ khựng một lần trong khoảng này. */
  constructor(private gapMs = 240) {}

  stop(ms: number): void {
    if (ms <= 0 || this.clock - this.lastStop < this.gapMs) return;
    this.lastStop = this.clock;
    this.stopLeft = ms;
  }

  slow(ms: number, scale: number): void {
    this.slowLeft = ms;
    this.slowScale = scale;
  }

  reset(): void {
    this.stopLeft = this.slowLeft = 0;
    this.lastStop = -1e9;
  }

  /** Đổi thời gian thực của khung hình sang thời gian trận. */
  step(dt: number): number {
    this.clock += dt;
    const held = Math.min(dt, this.stopLeft);
    this.stopLeft -= held;
    const rest = dt - held;
    const slowed = Math.min(rest, this.slowLeft);
    this.slowLeft -= slowed;
    return slowed * this.slowScale + (rest - slowed);
  }
}

export interface Impact {
  /** Thời gian khựng hình (ms). */
  stop: number;
  /** Độ lùi của quái (px ở cỡ gốc). */
  push: number;
  /** Camera phóng vào (phần trăm cỡ). */
  zoom: number;
}

const NONE: Impact = { stop: 0, push: 0, zoom: 0 };
const LIGHT: Impact = { stop: 0, push: 13, zoom: 0 };
const MEDIUM: Impact = { stop: 45, push: 24, zoom: 0 };
const HEAVY: Impact = { stop: 80, push: 36, zoom: 0.035 };

const HEAVY_KINDS = new Set<AnyHitKind>(['stormLast', 'dragonBurst', 'dragonAvatar', 'nhatthucSkill3', 'nhatthucSwallow', 'nhatthucGiantSkill1', 'nhatthucGiantSkill3', 'riposte', 'finisher', 'ultimate', 'havoc', 'dragonUpper', 'lubuSkill3', 'chucuoiSkill3', 'diephamFinal', 'diephamSkill3', 'diephamStomp', 'nguumavuongQuake', 'nguumavuongSkill3', 'nhaitiSkill3', 'hangngaSkill3', 'thanhsuongSkill3', 'duongtienSkill1', 'duongtienCut', 'duongtienGiantSkill2', 'duongtienGiantSkill3']);
const MEDIUM_KINDS = new Set<AnyHitKind>(['dragonRoar', 'nhatthucSkill1', 'nhatthucShell', 'nhatthucErupt', 'slam', 'cloud', 'lubuSkill1', 'lubuSkill2', 'chucuoiSkill1', 'chucuoiSkill2', 'diephamHeavy', 'diephamSkill1', 'diephamFist', 'vanlongBolt', 'dragonCounter', 'nguumavuongSkill1', 'nguumavuongSkill2', 'nhaitiSkill1', 'giacatluongSkill1', 'giacatluongStar', 'hangngaSkill1', 'thanhsuongSkill1', 'thanhsuongSkill2', 'duongtienSkill2', 'duongtienQuake', 'duongtienRay', 'duongtienChop', 'duongtienYank']);
/** Sát thương theo nhịp, và chiêu đã có màn dừng hình riêng (Thiên Nhãn và Thiên Cẩu của Dương Tiễn). */
const SILENT_KINDS = new Set<AnyHitKind>(['nhatthucHalo', 'lubuBurn', 'moonDot', 'shikiBleed', 'vanlongStorm', 'enemy', 'nguumavuongThorn', 'giacatluongTrap', 'hangngaDust', 'thanhsuongRain', 'duongtienSkill3', 'duongtienDevour']);

/** Lực của một đòn do phe người chơi đánh trúng. Chí mạng thì nặng hơn một bậc. */
export function impactOf(kind: AnyHitKind, crit = false): Impact {
  if (SILENT_KINDS.has(kind)) return NONE;
  if (HEAVY_KINDS.has(kind)) return HEAVY;
  if (MEDIUM_KINDS.has(kind) || crit) return MEDIUM;
  return LIGHT;
}
