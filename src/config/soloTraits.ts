/**
 * Nội tại của tướng tự đánh: Phó tướng ở mọi sân và tướng địch trên sân làng.
 * Cùng số liệu với lúc tướng đó làm thống lĩnh, nên đứng vai nào cũng mạnh như nhau.
 * Mã trận chỉ gọi các hàm `solo…` ở cuối file, không hỏi tên tướng.
 * Nội tại của dạng rồng và dạng khổng lồ nằm ở config/allyKit.ts.
 */
import type { AllyKitSkill } from './allyKit';
import { CHUCUOI_TUNING } from './chucuoi';
import { addWard, mend, wardLeft, type CounterMarks } from './counters';
import { DIEPHAM_TUNING } from './diepham';
import { DUONGTIEN_TUNING } from './duongtien';
import { GIACAT_TUNING } from './giacatluong';
import { freshSolo, isGiant, type GiantForm, type SoloState } from './giant';
import { HANGNGA_TUNING } from './hangnga';
import { hasSkill, SKILL_TUNING, type HeroId } from './heroes';
import { LUBU_TUNING } from './lubu';
import { NGUU_TUNING } from './nguumavuong';
import { NHAITI_TUNING } from './nhaiti';
import { armShell, isTotal, soakShell, SUN, sunStage } from './nhatthuc';
import { THANHSUONG_TUNING } from './thanhsuong';
import { VANLONG_TUNING } from './vanlong';
import { WUKONG_TUNING } from './wukong';

/** Nơi giữ trạng thái: chính Phó tướng, hoặc `guard` của tướng địch. */
export type SoloForm = GiantForm & { heroId: HeroId; dragon?: boolean };

/** Thân đang đứng trên sân. */
export interface SoloBody extends CounterMarks {
  x: number;
  y: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  level: number;
}

export interface SoloFoe extends CounterMarks {
  x: number;
  y: number;
  alive: boolean;
  hp: number;
  maxHp: number;
  look?: string;
  burnUntil?: number;
  slowedUntil?: number;
  stunnedUntil?: number;
  rootedUntil?: number;
  wetUntil?: number;
}

/** Những điều nội tại cần hỏi trận đấu. */
export interface SoloWorld {
  now: number;
  /** Sân làng, nơi Hoả Nhãn của Ngộ Không soi được mọi kẻ địch. Ở Đấu trường chỉ soi được quái bóng tối. */
  field: boolean;
  /** Lãnh Địa Mặt Trăng của phe này đang mở. */
  moon: boolean;
  /** Ô hồi chiêu của tướng. */
  cds?: number[];
  /** Có bao nhiêu địch trong vòng này quanh tướng. */
  near(radius: number): number;
  /** Hồi cho người yếu máu nhất cùng phe chừng này phần máu tối đa của người đó. */
  mendWeakest(pct: number): void;
}

/** Một cú đánh thường chạm vào ai, nặng bao nhiêu, kèm choáng hay đẩy lùi. */
export interface SoloHit<T> {
  foe: T;
  mult: number;
  stunMs?: number;
  pushPx?: number;
}

/** Nội tại thêm gì cho một đòn: nhân sát thương, bỏ qua bao nhiêu phần giáp, có chí mạng không. */
export interface SoloEdge {
  mult: number;
  pierce: number;
  crit: boolean;
}

/** Việc nội tại nhờ trận đấu làm ngay trong nhịp này. */
export type SoloAct =
  /** Khiên vừa bật. */
  | { do: 'shield'; ms: number }
  /** Ngắt đòn đang ra của quái và lính quanh đó. */
  | { do: 'hush'; radius: number; ms: number }
  /** Giải mọi khống chế đang dính. */
  | { do: 'free' }
  /** Đánh mọi địch quanh tướng. `raw`: đúng chừng này sát thương trước giáp, thay cho `mult` lần công. `shell`: Nhật Giáp nổ. */
  | { do: 'blast'; radius: number; mult: number; raw?: number; stunMs?: number; shell?: boolean };

interface Me {
  s: SoloState;
  f: SoloForm;
  u: SoloBody;
  w: SoloWorld;
  has(skillId: string): boolean;
}

interface Trait {
  shield?: { skillId: string; hpThreshold: number; shieldPct: number; duration: number; cooldown: number };
  /** Khiên vừa bật thì kèm thêm gì. */
  onShield?(m: Me): SoloAct[];
  /** Cú đánh thường thứ `n`. Thiếu: một cú hệ số `basic` lên đích. */
  swing?<T extends SoloFoe>(m: Me, n: number, foe: T, foes: readonly T[]): SoloHit<T>[];
  /** Mọi đòn (đánh thường khi thiếu `sk`) lên `e`. */
  edge?(m: Me, e: SoloFoe, sk?: AllyKitSkill): SoloEdge;
  /** Đòn vừa trúng kéo theo một tia nữa vào cùng người. */
  echo?(m: Me, sk?: AllyKitSkill): AllyKitSkill | null;
  landed?(m: Me, e: SoloFoe, dealt: number, crit: boolean, sk?: AllyKitSkill): void;
  slain?(m: Me, sk?: AllyKitSkill): void;
  /** Còn nhận bao nhiêu phần của một đòn. */
  cut?(m: Me): number;
  /** Vừa trúng đòn của `by`. Trả về phần sát thương dội ngược lại kẻ đánh. */
  hurt?(m: Me, by?: SoloFoe): number;
  /** Sắp gục: trả về máu còn lại nếu đứng dậy được. */
  rise?(m: Me): number;
  cast?(m: Me, sk: AllyKitSkill): void;
  tick?(m: Me): SoloAct[];
  mods?(s: SoloState, now: number): Partial<SoloMods>;
}

/** Nội tại cộng vào chỉ số hình người: công, giáp, tốc đánh cộng thêm; bước chân và tầm đánh nhân thêm. */
export interface SoloMods {
  atk: number;
  def: number;
  aspd: number;
  move: number;
  range: number;
}

const PLAIN: SoloEdge = { mult: 1, pierce: 0, crit: false };
const NONE: SoloAct[] = [];

const guard = (skillId: string, t: { hpThreshold: number; shieldPct: number; duration: number; cooldown: number }): Trait['shield'] => ({ skillId, hpThreshold: t.hpThreshold, shieldPct: t.shieldPct, duration: t.duration, cooldown: t.cooldown });
const held = (e: SoloFoe, now: number): boolean => Math.max(e.stunnedUntil ?? 0, e.rootedUntil ?? 0, e.snareUntil ?? 0) > now;
const slowed = (e: SoloFoe, now: number): boolean => (e.slowedUntil ?? 0) > now;
/** Khoảng cách trên sân nhìn nghiêng, đo như chiêu của thống lĩnh: Đấu trường nghiêng hơn sân làng. */
export const apart = (a: { x: number; y: number }, b: { x: number; y: number }, field: boolean): number => Math.hypot(a.x - b.x, (a.y - b.y) * (field ? 1.25 : 2));

/** Tướng tự đánh không có thanh năng lượng, nên chừng này năng lượng quy ra bấy nhiêu ms hồi chiêu. */
export const charge = (energy: number): number => (energy / SKILL_TUNING.energy.perSecond) * 1000;

/** Chí mạng chia đều: cứ dồn đủ 1 thì một cú chí mạng. Không gieo ngẫu nhiên nên trận nào chạy lại cũng y hệt. */
function roll(s: SoloState, chance: number): boolean {
  s.luck += chance;
  if (s.luck < 1) return false;
  s.luck -= 1;
  return true;
}

/** Rút ngắn hồi chiêu ở ô `slot`, không lùi quá lúc này. */
function hurry(m: Me, slot: number, ms: number): void {
  const cds = m.w.cds;
  if (cds?.[slot]) cds[slot] = Math.max(Math.min(cds[slot], m.w.now), cds[slot] - ms);
}

/** Huyết Mạch thêm một tầng. Đầy tầng thì Bách Liệt Quyền hồi xong ngay (Long Mạch Tuần Hoàn). */
function thicken(m: Me): void {
  const max = SKILL_TUNING.huyetmach.maxStacks;
  if ((m.f.dragon && m.w.field) || m.s.stacks >= max || !m.has('huyetmach')) return;
  m.s.stacks++;
  if (m.s.stacks >= max && m.has('longmach')) hurry(m, 1, Infinity);
}

/** Tia Thấu Thị của Dương Tiễn. */
const RAY: AllyKitSkill = { slot: 0, skillId: 'thauthi', cooldownMs: 0, range: 0, shape: 'circle', mult: DUONGTIEN_TUNING.thauthi.mult, pierce: DUONGTIEN_TUNING.thauthi.pierce, castMs: 0, impactMs: 0 };

const SOLO: Record<HeroId, Trait> = {
  kael: {
    shield: guard('longlan', SKILL_TUNING.longlan),
    swing(m, n, foe) {
      const t = SKILL_TUNING;
      if (m.w.field) thicken(m);
      if (m.has('longmach')) for (const slot of [1, 3]) hurry(m, slot, t.longmach.cdCutMs);
      if (m.f.dragon && n % t.balongtrao.every === 0) return [{ foe, mult: t.balongtrao.mult, stunMs: t.balongtrao.airMs }];
      return [{ foe, mult: n % 2 ? t.basic.jabMult : t.basic.crossMult }];
    },
    edge(m, _e, sk) {
      const t = SKILL_TUNING.huyetmach;
      const full = sk?.skillId === 'bachliet' && sk.final && m.s.stacks >= t.maxStacks;
      // Ở Đấu trường Huyết Mạch vẫn còn tác dụng khi đã là rồng.
      const blood = m.f.dragon && !m.w.field ? 1 + m.s.stacks * t.perStack : 1;
      return full || blood > 1 ? { mult: blood * (full ? t.finisherCrit : 1), pierce: 0, crit: !!full } : PLAIN;
    },
    landed(m, _e, _dealt, _crit, sk) {
      if (!m.w.field || sk?.skillId === 'bachliet') thicken(m);
    },
    mods: (s) => ({ atk: s.stacks * SKILL_TUNING.huyetmach.perStack }),
  },
  wukong: {
    swing: (_m, _n, foe) => [{ foe, mult: WUKONG_TUNING.basic.mult }],
    edge(m, e) {
      const t = WUKONG_TUNING.hoanhan;
      if (!m.has('hoanhan')) return PLAIN;
      const crit = roll(m.s, t.critChance);
      const seen = m.w.field || e.look?.startsWith('shadow');
      return { mult: (seen ? 1 + t.illusionBonus : 1) * (crit ? t.critMult : 1), pierce: 0, crit };
    },
    // Đại Náo cần đầy năng lượng: mỗi đòn trúng và mỗi lần trúng đòn làm nó tới sớm hơn. Trên sân làng chiêu chỉ nạp một lần.
    landed(m, _e, _dealt, _crit, sk) {
      if (!sk || !m.w.field) hurry(m, 4, charge(SKILL_TUNING.energy.perHit));
    },
    hurt(m) {
      hurry(m, 4, charge(SKILL_TUNING.energy.perHurt));
      return 0;
    },
    cast(m, sk) {
      if (m.w.field) hurry(m, 4, charge(sk.skillId === 'bienhoa' ? 8 : sk.skillId === 'candau' ? 6 : 0));
      if (sk.energy && m.w.cds?.[4]) m.w.cds[4] += charge(sk.energy);
    },
  },
  lubu: {
    shield: guard('chienthan', LUBU_TUNING.chienthan),
    swing: (_m, _n, foe) => [{ foe, mult: LUBU_TUNING.basic.mult }],
    edge(m, e) {
      const t = LUBU_TUNING.vosong;
      if (!m.has('vosong')) return PLAIN;
      const weak = (e.burnUntil ?? 0) > m.w.now || (e.stunnedUntil ?? 0) > m.w.now;
      return { mult: weak ? 1 + t.debuffBonus : 1, pierce: t.armorIgnore, crit: false };
    },
    slain(m) {
      if (m.has('satthan')) m.s.stacks = Math.min(LUBU_TUNING.satthan.maxStacks, m.s.stacks + 1);
    },
    mods: (s) => ({ atk: s.stacks * LUBU_TUNING.satthan.atkPerStack }),
  },
  chucuoi: {
    swing(m, n, foe) {
      const t = CHUCUOI_TUNING;
      const bold = m.w.now <= m.s.boldUntil;
      m.s.boldUntil = 0;
      if (m.has('hoithocayda') && n % t.hoithocayda.everyHits === 0) mend(m.u, m.u.maxHp * t.hoithocayda.healPct, m.w.now);
      return [{ foe, mult: t.basic.mult * (bold ? 1 + t.nguyetanh.empoweredBonus : 1) }];
    },
    edge: (m, e) => (m.has('quanghan') && (m.w.moon || slowed(e, m.w.now)) ? { mult: 1 + CHUCUOI_TUNING.quanghan.moonBonus, pierce: 0, crit: false } : PLAIN),
    cut: (m) => (m.has('hoithocayda') ? 1 - CHUCUOI_TUNING.hoithocayda.dmgReduce : 1),
    cast(m, sk) {
      if (sk.skillId !== 'nguyetanh') return;
      const t = CHUCUOI_TUNING.nguyetanh;
      m.s.hasteUntil = m.w.now + t.hitAt + t.hasteMs;
      m.s.boldUntil = m.w.now + t.hitAt + t.empoweredMs;
    },
    mods: (s, now) => (now < s.hasteUntil ? { move: CHUCUOI_TUNING.nguyetanh.hasteMult } : {}),
  },
  diepham: {
    swing(m, n, foe, foes) {
      const t = DIEPHAM_TUNING;
      const k = (n - 1) % t.basic.mults.length;
      const own = { foe, mult: t.basic.mults[k], pushPx: k === t.basic.mults.length - 1 ? t.basic.knockbackPx : undefined };
      if (!inSaint(m.s, m.w.now)) return [own];
      const c = t.bangthien;
      const wave = foes.filter((e) => {
        const fwd = (e.x - m.u.x) * m.u.facing;
        return e !== foe && e.alive && fwd > -30 && fwd <= c.waveRange && Math.abs(e.y - m.u.y) <= c.waveHalfY + 24;
      });
      return [own, ...wave.map((e) => ({ foe: e, mult: c.waveMult }))];
    },
    landed(m, _e, dealt) {
      const t = DIEPHAM_TUNING.khihuyet;
      if (m.u.hp < m.u.maxHp * t.hpThreshold && m.has('khihuyet')) mend(m.u, dealt * t.lifesteal, m.w.now);
    },
    rise(m) {
      const t = DIEPHAM_TUNING.kimhuyet;
      if (m.s.risen || !m.has('kimhuyet')) return 0;
      m.s.risen = true;
      m.s.safeUntil = Math.max(m.s.safeUntil, m.w.now + t.invulnMs);
      return m.u.maxHp * t.reviveHpPct;
    },
    mods: (s, now) => (inSaint(s, now) ? { atk: DIEPHAM_TUNING.hienhoa.dmg, def: DIEPHAM_TUNING.hienhoa.def, range: 1.2 } : {}),
  },
  vanlong: {
    shield: guard('vanlonghothe', VANLONG_TUNING.vanlonghothe),
    swing(m, _n, foe) {
      pearls(m, 1);
      return [{ foe, mult: VANLONG_TUNING.basic.mult }];
    },
    // Thần Long Chi Uy: sét đánh vào người đang ướt thì mạnh hơn.
    edge(m, e, sk) {
      const shock = (sk?.skillId === 'longchau' || sk?.skillId === 'cuuthienloivu') && (e.wetUntil ?? 0) > m.w.now && m.has('thanlongchiuy');
      return shock ? { mult: 1 + VANLONG_TUNING.thanlongchiuy.shockBonus, pierce: 0, crit: false } : PLAIN;
    },
    landed(m, e, _dealt, _crit, sk) {
      if (sk && sk.skillId !== 'thuylongquyen') return;
      e.wetUntil = Math.max(e.wetUntil ?? 0, m.w.now + VANLONG_TUNING.thanlongchiuy.wetMs);
      // Thuỷ Long Quyền cho một viên Long Châu với mỗi người bị cuốn, chia đều cho các nhịp.
      if (sk) pearls(m, 1 / VANLONG_TUNING.thuylongquyen.ticks);
    },
    cast(m, sk) {
      if (sk.skillId === 'longchau') pour(m.s);
    },
  },
  megumi: {},
  nguumavuong: {
    shield: guard('thietnguugiap', NGUU_TUNING.thietnguugiap),
    swing(m, _n, foe, foes) {
      const t = NGUU_TUNING;
      const big = t.binhthien;
      if (m.s.stacks >= big.hits && m.has('binhthien')) {
        m.s.stacks = 0;
        mend(m.u, m.u.maxHp * big.healPct, m.w.now);
        return foes.filter((e) => e.alive && (e === foe || apart(foe, e, m.w.field) <= big.radius)).map((e) => ({ foe: e, mult: big.mult, stunMs: big.stunMs }));
      }
      const beside = foes.filter((e) => e !== foe && e.alive && apart(foe, e, m.w.field) <= t.basic.cleaveRadius && (e.x - m.u.x) * m.u.facing > -30);
      return [{ foe, mult: t.basic.mult }, ...beside.map((e) => ({ foe: e, mult: t.basic.mult * t.basic.cleaveMult }))];
    },
    cut(m) {
      const t = NGUU_TUNING;
      const brace = m.w.now < (m.u.braceUntil ?? 0) ? 1 - t.binhthienhong.guardCut : 1;
      if (!m.has('minhdong')) return brace;
      const c = t.minhdong;
      const crowd = Math.min(c.maxFoes, m.w.near(c.radius)) * c.cutPerFoe;
      return brace * (1 - crowd - (m.u.hp < m.u.maxHp * c.lowHp ? c.lowHpCut : 0));
    },
    hurt(m) {
      if (m.has('binhthien')) m.s.stacks = Math.min(NGUU_TUNING.binhthien.hits, m.s.stacks + 1);
      return m.w.now < (m.u.braceUntil ?? 0) ? NGUU_TUNING.binhthienhong.thornMult : 0;
    },
    cast(m, sk) {
      const t = NGUU_TUNING.binhthienhong;
      if (sk.skillId === 'binhthienhong') m.u.braceUntil = m.w.now + t.hitAt + t.guardMs;
    },
  },
  nhaiti: {
    shield: guard('annanh', NHAITI_TUNING.annanh),
    onShield(m) {
      const t = NHAITI_TUNING.annanh;
      m.s.safeUntil = Math.max(m.s.safeUntil, m.w.now + t.stealthMs);
      m.s.hasteUntil = m.w.now + t.hasteMs;
      return NONE;
    },
    swing: (_m, _n, foe) => [{ foe, mult: NHAITI_TUNING.basic.mult }],
    edge(m, e, sk) {
      const t = NHAITI_TUNING;
      const crit = sk?.crit ?? roll(m.s, t.basic.critChance + (m.has('khatmau') ? t.khatmau.critChance : 0));
      const owed = (e.grudgeUntil ?? 0) > m.w.now && m.has('thuan');
      return { mult: (crit ? t.basic.critMult : 1) * (owed ? 1 + t.thuan.bonus : 1), pierce: 0, crit };
    },
    landed(m, _e, dealt, crit) {
      if (crit && m.has('khatmau')) mend(m.u, dealt * NHAITI_TUNING.khatmau.heal, m.w.now);
    },
    // Hạ được con mồi thì bóng lại sẵn sàng và uống máu nó.
    slain(m, sk) {
      const t = NHAITI_TUNING;
      if (sk?.skillId === 'anhtap') {
        if (m.w.cds) m.w.cds[1] = m.w.now + t.anhtap.killReadyMs;
        mend(m.u, m.u.maxHp * t.anhtap.killHealPct, m.w.now);
      } else if (sk?.skillId === 'tatbao') mend(m.u, m.u.maxHp * t.tatbao.healPct, m.w.now);
    },
    hurt(m, by) {
      if (by && m.has('thuan')) by.grudgeUntil = m.w.now + NHAITI_TUNING.thuan.markMs;
      return 0;
    },
    mods: (s, now) => (now < s.hasteUntil ? { aspd: NHAITI_TUNING.annanh.aspd, move: CHUCUOI_TUNING.nguyetanh.hasteMult } : {}),
  },
  giacatluong: {
    shield: guard('khongthanh', GIACAT_TUNING.khongthanh),
    onShield: () => [{ do: 'hush', radius: GIACAT_TUNING.khongthanh.radius, ms: GIACAT_TUNING.khongthanh.hushMs }],
    swing: (_m, _n, foe) => [{ foe, mult: GIACAT_TUNING.basic.mult }],
    edge: (m, e) => (m.has('lienhoan') && (held(e, m.w.now) || slowed(e, m.w.now)) ? { mult: 1 + GIACAT_TUNING.lienhoan.bonus, pierce: 0, crit: false } : PLAIN),
    // Đòn chí tử thổi tắt một ngọn đèn thay vì hạ được Gia Cát Lượng.
    rise(m) {
      const t = GIACAT_TUNING.thattinh;
      if (m.s.lamps <= 0) return 0;
      m.s.lamps--;
      m.s.safeUntil = Math.max(m.s.safeUntil, m.w.now + t.saveMs);
      return m.u.maxHp * t.saveHpPct;
    },
    cast(m, sk) {
      if (sk.skillId === 'thattinh') m.s.lamps = GIACAT_TUNING.thattinh.lamps;
      if (m.has('camnang')) for (const slot of [1, 2, 3]) if (slot !== sk.slot) hurry(m, slot, GIACAT_TUNING.camnang.cdCutMs);
    },
  },
  hangnga: {
    shield: guard('vuy', HANGNGA_TUNING.vuy),
    swing(m, _n, foe) {
      m.w.mendWeakest(HANGNGA_TUNING.basic.healPct);
      return [{ foe, mult: HANGNGA_TUNING.basic.mult }];
    },
  },
  thanhsuong: {
    shield: guard('kiemcuong', THANHSUONG_TUNING.kiemcuong),
    swing(m, n, foe, foes) {
      const t = THANHSUONG_TUNING;
      const full = m.s.stacks >= t.kiemy.max && m.has('kiemtam');
      swords(m.s);
      const twin = n % t.songkiem.every === 0 && m.has('songkiem') ? t.songkiem.mult : 0;
      const line = full
        ? foes.filter((e) => {
            const fwd = (e.x - m.u.x) * m.u.facing;
            return e !== foe && e.alive && fwd > -20 && fwd <= t.kiemtam.reach && Math.abs(e.y - m.u.y) <= t.kiemtam.halfY;
          })
        : [];
      return [{ foe, mult: t.basic.mult + twin }, ...line.map((e) => ({ foe: e, mult: t.kiemtam.mult }))];
    },
    landed(m, _e, _dealt, _crit, sk) {
      if (sk?.skillId === 'hoiphong') swords(m.s);
    },
    cast(m, sk) {
      if (sk.skillId === 'kiemtrieu') pour(m.s);
    },
    mods: (s) => ({ aspd: s.stacks * THANHSUONG_TUNING.kiemy.aspdPerStack }),
  },
  duongtien: {
    shield: guard('huyencong', DUONGTIEN_TUNING.huyencong),
    onShield(m) {
      mend(m.u, m.u.maxHp * DUONGTIEN_TUNING.huyencong.healPct, m.w.now);
      return [{ do: 'free' }];
    },
    // Đao ba mũi đâm xuyên: người đứng ngay sau đích cũng dính.
    swing(m, _n, foe, foes) {
      const t = DUONGTIEN_TUNING.basic;
      const behind = foes.filter((e) => {
        const past = (e.x - foe.x) * m.u.facing;
        return e !== foe && e.alive && past > 0 && past <= t.pierceReach && Math.abs(e.y - foe.y) <= t.pierceHalfY;
      });
      return [{ foe, mult: t.mult }, ...behind.map((e) => ({ foe: e, mult: t.pierceMult }))];
    },
    echo(m, sk) {
      if (isGiant(m.f) || sk === RAY || sk?.slot === 3 || !m.has('thauthi')) return null;
      if (++m.s.stacks < DUONGTIEN_TUNING.thauthi.every) return null;
      m.s.stacks = 0;
      return RAY;
    },
  },
  nhatthuc: {
    shield: guard('nhatgiap', SUN.guard),
    onShield(m) {
      armShell(m.f, wardLeft(m.u, m.w.now));
      return NONE;
    },
    tick(m) {
      const acts: SoloAct[] = [];
      const soaked = soakShell(m.f, wardLeft(m.u, m.w.now), m.w.now >= (m.u.wardUntil ?? 0));
      if (soaked > 0) acts.push({ do: 'blast', radius: SUN.guard.radius, mult: 0, raw: soaked * SUN.guard.back, stunMs: SUN.guard.stun, shell: true });
      if (sunStage(m.f) >= 2 && m.w.now >= (m.f.haloAt ?? 0)) {
        m.f.haloAt = m.w.now + SUN.halo.every;
        acts.push({ do: 'blast', radius: SUN.halo.radius * (isTotal(m.f) ? SUN.form.size ** 0.5 : 1), mult: SUN.halo.mult });
      }
      return acts;
    },
  },
};

/** Diệp Phàm đang ở Thánh Thể. */
const inSaint = (s: SoloState, now: number): boolean => now < s.saintUntil;
/** Dạng này là Thánh Thể của Diệp Phàm tự đánh. */
export const isSaint = (f: GiantForm, now: number): boolean => !!f.solo && inSaint(f.solo, now);

/** Trút hết số tầng đang có vào chiêu sắp ra. */
function pour(s: SoloState): void {
  s.charge = Math.floor(s.stacks + 1e-6);
  s.stacks = 0;
}

function pearls(m: Me, n: number): void {
  if (m.has('longchau')) m.s.stacks = Math.min(VANLONG_TUNING.longchau.maxPearl, m.s.stacks + n);
}

function swords(s: SoloState): void {
  s.stacks = Math.min(THANHSUONG_TUNING.kiemy.max, s.stacks + 1);
}

const meOf = (f: SoloForm, u: SoloBody, w: SoloWorld): Me => ({ s: (f.solo ??= freshSolo()), f, u, w, has: (id) => hasSkill(f.heroId, u.level, id) });

// ------------------------------------------------------------ các hàm mã trận gọi

/** Gọi mỗi nhịp khi tướng còn đứng: bật khiên lúc yếu máu, vòng lửa và khiên nổ của La Hầu. Trả về việc trận đấu phải làm hộ. */
export function soloTick(f: SoloForm, u: SoloBody, w: SoloWorld): SoloAct[] {
  const t = SOLO[f.heroId];
  const s = (f.solo ??= freshSolo());
  const c = t.shield;
  let acts = t.tick?.(meOf(f, u, w)) ?? NONE;
  if (c && !f.dragon && !isGiant(f) && w.now >= s.guardAt && u.hp <= u.maxHp * c.hpThreshold && hasSkill(f.heroId, u.level, c.skillId)) {
    s.guardAt = w.now + c.cooldown;
    addWard(u, u.maxHp * c.shieldPct, w.now + c.duration, w.now);
    acts = [...acts, { do: 'shield', ms: c.duration }, ...(t.onShield?.(meOf(f, u, w)) ?? NONE)];
  }
  return acts;
}

/** Cú đánh thường thứ `swing` ở hình người, dạng rồng hoặc Thánh Thể trúng những ai. Gọi đúng một lần mỗi cú. */
export function soloSwing<T extends SoloFoe>(f: SoloForm, u: SoloBody, swing: number, foe: T, foes: readonly T[], w: SoloWorld): SoloHit<T>[] {
  return SOLO[f.heroId].swing?.(meOf(f, u, w), swing, foe, foes) ?? [{ foe, mult: 1 }];
}

/** Nội tại thêm gì cho một đòn lên `e`. Gọi đúng một lần mỗi đòn. */
export function soloEdge(f: SoloForm, u: SoloBody, e: SoloFoe, sk: AllyKitSkill | undefined, w: SoloWorld): SoloEdge {
  const k = SOLO[f.heroId].edge?.(meOf(f, u, w), e, sk) ?? PLAIN;
  return sk?.pierce ? { ...k, pierce: Math.max(k.pierce, sk.pierce) } : k;
}

/** Đòn vừa trúng. Trả về tia đánh kèm vào cùng người, nếu có. */
export function soloLanded(f: SoloForm, u: SoloBody, e: SoloFoe, dealt: number, crit: boolean, sk: AllyKitSkill | undefined, w: SoloWorld): AllyKitSkill | null {
  const t = SOLO[f.heroId];
  if (!t.landed && !t.echo) return null;
  const m = meOf(f, u, w);
  t.landed?.(m, e, dealt, crit, sk);
  return t.echo?.(m, sk) ?? null;
}

/** Đòn vừa hạ được một người. */
export function soloSlain(f: SoloForm, u: SoloBody, sk: AllyKitSkill | undefined, w: SoloWorld): void {
  SOLO[f.heroId].slain?.(meOf(f, u, w), sk);
}

/** Còn nhận bao nhiêu phần của một đòn. */
export const soloCut = (f: SoloForm, u: SoloBody, w: SoloWorld): number => SOLO[f.heroId].cut?.(meOf(f, u, w)) ?? 1;

/** Vừa mất máu vì đòn của `by`. Trả về phần sát thương dội ngược lại kẻ đánh. */
export const soloHurt = (f: SoloForm, u: SoloBody, by: SoloFoe | undefined, w: SoloWorld): number => SOLO[f.heroId].hurt?.(meOf(f, u, w), by) ?? 0;

/** Sắp gục: nội tại cứu được thì trả về máu còn lại, không thì 0. */
export const soloRise = (f: SoloForm, u: SoloBody, w: SoloWorld): number => Math.round(SOLO[f.heroId].rise?.(meOf(f, u, w)) ?? 0);

/** Vừa bắt đầu chiêu `sk`, `from` là hoành độ trước khi lướt tới. */
export function soloCast(f: SoloForm, u: SoloBody, sk: AllyKitSkill, w: SoloWorld, from: number): void {
  const s = (f.solo ??= freshSolo());
  s.dashed = Math.abs(u.x - from);
  if (sk.safeMs) s.safeUntil = Math.max(s.safeUntil, w.now + sk.safeMs);
  SOLO[f.heroId].cast?.(meOf(f, u, w), sk);
}

/** Lúc này không đòn nào chạm được tướng. */
export const soloSafe = (f: GiantForm, now: number): boolean => now < (f.solo?.safeUntil ?? 0);

/** Phần nội tại cộng vào chỉ số ở hình người. */
export function soloMods(f: GiantForm & { heroId?: HeroId }, now: number): SoloMods {
  const own = f.solo && f.heroId ? SOLO[f.heroId].mods?.(f.solo, now) : undefined;
  return { atk: 0, def: 0, aspd: 0, move: 1, range: 1, ...own };
}

/** Quế Hoa: Hằng Nga hồi máu mạnh hơn cho người còn dưới nửa máu. */
export const soloMend = (heroId: HeroId, level: number, f: { hp: number; maxHp: number }): number =>
  heroId === 'hangnga' && f.hp < f.maxHp * HANGNGA_TUNING.quehoa.lowHp && hasSkill(heroId, level, 'quehoa') ? 1 + HANGNGA_TUNING.quehoa.bonus : 1;

/** Trăng Tròn: máu Hằng Nga hồi dư `over` thành khiên cho người đó, dồn tới trần. */
export function soloSpill(heroId: HeroId, level: number, f: CounterMarks & { maxHp: number }, over: number, now: number): void {
  const t = HANGNGA_TUNING.trangtron;
  if (heroId !== 'hangnga' || over <= 0 || !hasSkill(heroId, level, 'trangtron')) return;
  const cap = f.maxHp * t.wardCapPct;
  const left = wardLeft(f, now);
  if (left < cap) addWard(f, Math.min(cap, left + over), now + t.wardMs, now);
}

// ------------------------------------------------------------ đổi tướng giữa trận

/** Lúc làm thống lĩnh, số tầng nội tại của từng tướng nằm ở trường nào. */
const LEAD_STACKS: Partial<Record<HeroId, 'passiveStacks' | 'killStacks' | 'pearl'>> = {
  kael: 'passiveStacks',
  nguumavuong: 'passiveStacks',
  lubu: 'killStacks',
  vanlong: 'pearl',
  thanhsuong: 'pearl',
  duongtien: 'pearl',
};

interface LeadState {
  passiveStacks: number;
  killStacks: number;
  pearl: number;
  reviveUsed: boolean;
  saint: boolean;
  energy: number;
  shield: number;
  shieldUntil: number;
  cooldowns: { shield: number };
}

const SAINT_DRAIN = DIEPHAM_TUNING.hienhoa.energyPerSec / 1000;

/** Thống lĩnh `body` lui về làm Phó tướng `u`: mang theo số tầng, khiên và Thánh Thể đang có, không để lại gì cho người lên thay. */
export function soloFromLead(id: HeroId, st: LeadState, body: CounterMarks, u: CounterMarks, now: number): SoloState {
  const key = LEAD_STACKS[id];
  const s = freshSolo(st.reviveUsed);
  if (key) s.stacks = st[key];
  s.guardAt = st.cooldowns.shield;
  if (st.saint) s.saintUntil = now + st.energy / SAINT_DRAIN;
  const own = now < st.shieldUntil ? st.shield : 0;
  const left = own + wardLeft(body, now);
  if (left > 0) addWard(u, left, Math.max(own ? st.shieldUntil : 0, body.wardUntil ?? 0), now);
  st.shield = body.wardHp = 0;
  return s;
}

/** Phó tướng `u` lên làm thống lĩnh: trả lại số tầng, khiên đang mang, thời gian hồi khiên và Thánh Thể cho trạng thái của thống lĩnh. */
export function soloToLead(id: HeroId, u: CounterMarks & GiantForm, st: LeadState, now: number): void {
  st.shield = wardLeft(u, now);
  st.shieldUntil = st.shield ? (u.wardUntil ?? 0) : 0;
  const s = u.solo;
  if (!s) return;
  const key = LEAD_STACKS[id];
  if (key) st[key] = Math.floor(s.stacks);
  st.reviveUsed ||= s.risen;
  st.cooldowns.shield = Math.max(st.cooldowns.shield, s.guardAt);
  if (id !== 'diepham') return;
  st.saint = inSaint(s, now);
  if (st.saint) st.energy = Math.min(SKILL_TUNING.energy.max, (s.saintUntil - now) * SAINT_DRAIN);
}
