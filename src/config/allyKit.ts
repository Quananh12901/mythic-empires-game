import { SUN } from './nhatthuc';
import { DUONGTIEN_FORM_SKILLS, HEROES, KAEL_DRAGON_SKILLS, SKILL_TUNING, hasSkill, type HeroId } from './heroes';
import { CHUCUOI_TUNING } from './chucuoi';
import { DIEPHAM_TUNING } from './diepham';
import { DUONGTIEN_TUNING, giantPower, growGiant, isChop, isGiant, shrinkGiant, type GiantForm } from './duongtien';
import { LUBU_TUNING } from './lubu';
import { MEGUMI_CHANNEL, MEGUMI_SKILLS } from './megumi';
import { VANLONG_TUNING } from './vanlong';
import { GIACAT_TUNING } from './giacatluong';
import { HANGNGA_TUNING } from './hangnga';
import { NGUU_TUNING } from './nguumavuong';
import { LIENANH_MS, NHAITI_TUNING } from './nhaiti';
import { THANHSUONG_TUNING } from './thanhsuong';
import { animDuration, WUKONG_ANIMS, WUKONG_TUNING } from './wukong';

/**
 * Bộ chiêu của Phó tướng (ô 2–5 đội hình) khi tự đánh cùng Chủ tướng trong Đấu trường và Quân đoàn.
 * Mỗi tướng dùng 3 chiêu của chính mình (chiêu 1, chiêu 2, tuyệt chiêu), mở theo cấp như khi tự điều khiển.
 * Đây là bản rút gọn cho máy tự đánh: hình dạng vùng trúng, hệ số sát thương và hiệu ứng đi kèm.
 */
export type AllyKitSlot = 1 | 2 | 3 | 4;

export interface AllyKitSkill {
  slot: AllyKitSlot;
  /** Mã chiêu trong HEROES, dùng để lấy tên và cấp mở khoá. */
  skillId: string;
  cooldownMs: number;
  /** Khoảng cách tối đa tới mục tiêu để ra chiêu. */
  range: number;
  /**
   * line: quét thẳng phía trước (reach × width). circle: vòng tròn quanh tâm. chain: nảy qua nhiều đối thủ gần nhau.
   * field: mọi đối thủ trong bán kính lớn quanh Phó tướng.
   */
  shape: 'line' | 'circle' | 'chain' | 'field';
  reach?: number;
  width?: number;
  radius?: number;
  /** Tâm vòng tròn đặt tại mục tiêu thay vì tại Phó tướng. */
  atTarget?: boolean;
  chain?: number;
  mult: number;
  /** Lướt về phía mục tiêu trước khi ra đòn (px). */
  dash?: number;
  /** Khoảng chừa lại trước mục tiêu khi lướt (px, mặc định 40). Chiêu lấy đà lâu cần rộng hơn để địch không đi lọt ra sau lưng. Số âm: hiện ra sau lưng mục tiêu. */
  dashGap?: number;
  burnMs?: number;
  slowMs?: number;
  stunMs?: number;
  wetMs?: number;
  /** Hồi máu bản thân theo % máu tối đa. */
  selfHealPct?: number;
  /** Hồi máu Chủ tướng (và quân mình nếu chế độ có) theo % máu tối đa. */
  teamHealPct?: number;
  /** Thời gian ra đòn (ms) và mốc gây sát thương tính từ lúc bắt đầu. */
  castMs: number;
  impactMs: number;
  /** Chiêu đánh nhiều nhịp: số nhịp và khoảng cách giữa hai nhịp (ms). `mult` tính cho mỗi nhịp. */
  hits?: number;
  hitGapMs?: number;
  /** Cú cuối tách riêng: cách cú trước `finalGapMs` và đánh `finalMult`. */
  finalGapMs?: number;
  finalMult?: number;
  /** Hệ số cho các đối thủ trúng lan ngoài mục tiêu chính (thiếu thì bằng `mult`). */
  splashMult?: number;
  /** Megumi: không gây sát thương mà gọi thức thần kế tiếp, ra hiệu lệnh, Đại Triệu Hồi, hoặc đứng yên cường hóa thức thần (Trấn Bóng). */
  summon?: 'next' | 'command' | 'grand' | 'channel';
  /** Khiêu khích, trói chân, đẩy lùi kẻ trúng chiêu. Boss và tướng không bị. */
  tauntMs?: number;
  rootMs?: number;
  pushPx?: number;
  /** Mỗi nhịp hồi cho cả đội chừng này phần máu tối đa của từng người. */
  squadHealPct?: number;
  /** Nhịp cuối: phủ khiên cả đội, thổi Chiến ý, gọi một Phó tướng gục đứng dậy với chừng này máu. */
  squadWardPct?: number;
  rallyMs?: number;
  reviveHpPct?: number;
  /** Nhịp đầu: tự phủ khiên. Mọi khiên của chiêu đều kéo dài `wardMs`. */
  selfWardPct?: number;
  wardMs?: number;
  /** Mục tiêu chính mất hết máu thì cộng thêm chừng này lần sát thương. */
  missingBonus?: number;
  /** Choáng riêng của cú cuối. */
  finalStunMs?: number;
  /** Nhịp đầu: xích kẻ trúng chiêu rồi giật về trước mặt. Boss và tướng không bị. */
  yank?: Yank;
}

/** Giật một người về trước mặt: chờ `delayMs`, trượt trong `ms`, dừng cách `gap`, lệch trên dưới tối đa `spread`. */
export interface Yank {
  delayMs: number;
  ms: number;
  gap: number;
  spread: number;
}

/** Từng nấc của một cú giật: nấc nào, lúc nào, và đi bao nhiêu phần quãng còn lại (nấc cuối đi hết). */
export function yankSteps(c: Yank): { at: number; share: number }[] {
  const n = Math.max(1, Math.round(c.ms / 20));
  return Array.from({ length: n }, (_, i) => ({ at: c.delayMs + (c.ms * (i + 1)) / n, share: 1 / (n - i) }));
}

const NGUU = NGUU_TUNING;
const NHAI = NHAITI_TUNING;
const GIACAT = GIACAT_TUNING;
const HANGNGA = HANGNGA_TUNING;
const THANH = THANHSUONG_TUNING;
const DUONG = DUONGTIEN_TUNING;
const EYE = DUONG.thiennhan;
const STORM = VANLONG_TUNING.cuuthienloivu;

/** Mốc trúng và thời gian ra đòn lấy theo chiêu của tướng chính, để hình (heroes/<tướng>/vfx.ts) chạm đúng lúc mất máu. */
export const ALLY_KIT: Record<HeroId, readonly AllyKitSkill[]> = {
  kael: [
    { slot: 1, skillId: 'bachliet', cooldownMs: 6000, range: 230, shape: 'line', reach: 260, width: 95, mult: 0.26, hits: 9, hitGapMs: 220, castMs: 2300, impactMs: 120 },
    { slot: 2, skillId: 'longlan', cooldownMs: 12_000, range: 200, shape: 'circle', radius: 150, mult: 1.1, selfHealPct: 0.12, castMs: 620, impactMs: SKILL_TUNING.balongtrao.hitAt },
    { slot: 3, skillId: 'thienlong', cooldownMs: 12_000, range: 360, shape: 'line', reach: 470, width: 105, mult: 3.2, castMs: SKILL_TUNING.thienlong.castTime, impactMs: SKILL_TUNING.thienlong.hitAt },
  ],
  wukong: [
    { slot: 1, skillId: 'candau', cooldownMs: 6000, range: 360, shape: 'circle', radius: 125, atTarget: true, dash: 220, mult: 1.6, castMs: 820, impactMs: 650 },
    { slot: 2, skillId: 'bienhoa', cooldownMs: 7500, range: 190, shape: 'circle', radius: 195, mult: 2.0, castMs: animDuration(WUKONG_ANIMS.spin), impactMs: WUKONG_TUNING.bienhoa.slamAt },
    { slot: 3, skillId: 'dainao', cooldownMs: 12_000, range: 300, shape: 'circle', radius: 270, mult: 3.0, stunMs: 800, castMs: animDuration(WUKONG_ANIMS.havoc) - 500, impactMs: WUKONG_TUNING.dainao.hitAt },
  ],
  lubu: [
    { slot: 1, skillId: 'xichtho', cooldownMs: 5000, range: 330, shape: 'line', reach: 250, width: 100, dash: 220, mult: 1.8, castMs: LUBU_TUNING.xichtho.duration, impactMs: LUBU_TUNING.xichtho.hitAt },
    { slot: 2, skillId: 'bavuong', cooldownMs: 8000, range: 330, shape: 'line', reach: 410, width: 112, mult: 2.1, burnMs: 3000, castMs: LUBU_TUNING.bavuong.duration, impactMs: LUBU_TUNING.bavuong.hitAt },
    { slot: 3, skillId: 'mathan', cooldownMs: 12_000, range: 320, shape: 'circle', radius: 220, atTarget: true, mult: 3.0, stunMs: 1500, castMs: LUBU_TUNING.mathan.duration, impactMs: LUBU_TUNING.mathan.slamAt },
  ],
  chucuoi: [
    { slot: 1, skillId: 'nguyetanh', cooldownMs: 5000, range: 300, shape: 'line', reach: 210, width: 95, dash: 180, mult: 1.5, castMs: CHUCUOI_TUNING.nguyetanh.duration, impactMs: CHUCUOI_TUNING.nguyetanh.hitAt },
    { slot: 2, skillId: 'tramcanhda', cooldownMs: 8000, range: 320, shape: 'line', reach: 390, width: 116, mult: 1.9, slowMs: 3000, castMs: CHUCUOI_TUNING.tramcanhda.duration, impactMs: CHUCUOI_TUNING.tramcanhda.hitAt },
    { slot: 3, skillId: 'caydalentrang', cooldownMs: 25_000, range: 380, shape: 'field', radius: 320, mult: 2.4, teamHealPct: 0.1, castMs: CHUCUOI_TUNING.caydalentrang.castDuration, impactMs: CHUCUOI_TUNING.caydalentrang.ascendStartAt },
  ],
  diepham: [
    { slot: 1, skillId: 'hanhtubi', cooldownMs: 5000, range: 320, shape: 'line', reach: 210, width: 95, dash: 220, mult: 1.6, castMs: DIEPHAM_TUNING.hanhtubi.duration, impactMs: DIEPHAM_TUNING.hanhtubi.hitAt },
    { slot: 2, skillId: 'lucdao', cooldownMs: 7500, range: 280, shape: 'line', reach: 340, width: 106, mult: 2.2, stunMs: 1000, castMs: DIEPHAM_TUNING.lucdao.duration, impactMs: DIEPHAM_TUNING.lucdao.punchTimes[DIEPHAM_TUNING.lucdao.punchTimes.length - 1] },
    { slot: 3, skillId: 'kimhuyet', cooldownMs: 12_000, range: 220, shape: 'circle', radius: 160, mult: 1.3, selfHealPct: 0.15, castMs: DIEPHAM_TUNING.hienhoa.castDuration, impactMs: DIEPHAM_TUNING.hienhoa.burstAt },
  ],
  vanlong: [
    { slot: 1, skillId: 'thuylongquyen', cooldownMs: 5500, range: 400, shape: 'line', reach: 400, width: 92, mult: 1.7, wetMs: 4000, castMs: 820, impactMs: 420 },
    { slot: 2, skillId: 'longchau', cooldownMs: 8000, range: 480, shape: 'chain', chain: 4, mult: 1.9, wetMs: 4000, castMs: VANLONG_TUNING.longchau.duration, impactMs: VANLONG_TUNING.longchau.hitAt },
    { slot: 3, skillId: 'cuuthienloivu', cooldownMs: 12_000, range: 560, shape: 'field', radius: 700, mult: 0.37, hits: STORM.strikes, hitGapMs: STORM.strikeEvery, stunMs: 300, castMs: STORM.duration, impactMs: STORM.firstStrikeAt },
  ],
  // Chỉ tướng trấn thủ địch dùng bản này. Megumi làm Phó tướng gọi thức thần thật (MEGUMI_SUB_KIT).
  megumi: [
    { slot: 1, skillId: 'canhbong', cooldownMs: 6000, range: 360, shape: 'chain', chain: 3, mult: 1.5, castMs: 700, impactMs: 360 },
    { slot: 2, skillId: 'ketthua', cooldownMs: 9000, range: 260, shape: 'circle', radius: 170, atTarget: true, mult: 1.6, castMs: 760, impactMs: 380 },
    { slot: 3, skillId: 'ochuthuc', cooldownMs: 12_000, range: 420, shape: 'field', radius: 420, mult: 2.2, slowMs: 2500, castMs: 1000, impactMs: 520 },
  ],
  nguumavuong: [
    { slot: 1, skillId: 'manngu', cooldownMs: 6000, range: 330, shape: 'line', reach: 260, width: 92, dash: 240, dashGap: 60, mult: 1.6, stunMs: 600, castMs: NGUU.manngu.duration, impactMs: 360 },
    { slot: 2, skillId: 'binhthienhong', cooldownMs: 9000, range: 240, shape: 'circle', radius: 230, mult: 1.2, tauntMs: 3000, selfWardPct: 0.12, wardMs: 4000, castMs: NGUU.binhthienhong.duration, impactMs: NGUU.binhthienhong.hitAt },
    { slot: 3, skillId: 'bachnguu', cooldownMs: 12_000, range: 260, shape: 'circle', radius: 250, mult: 0.75, hits: 3, hitGapMs: 480, finalGapMs: 540, finalMult: 1.6, finalStunMs: 800, castMs: NGUU.bachnguu.duration, impactMs: NGUU.bachnguu.stomps[0].at },
  ],
  nhaiti: [
    { slot: 1, skillId: 'anhtap', cooldownMs: 5500, range: 380, shape: 'circle', radius: 80, atTarget: true, dash: 420, dashGap: -NHAI.anhtap.behind, mult: 2.4, castMs: NHAI.anhtap.duration, impactMs: NHAI.anhtap.hitAt },
    { slot: 2, skillId: 'lienanh', cooldownMs: 8000, range: 320, shape: 'chain', chain: 4, mult: 0.9, hits: 3, hitGapMs: 150, castMs: LIENANH_MS, impactMs: NHAI.lienanh.firstAt },
    { slot: 3, skillId: 'tatbao', cooldownMs: 12_000, range: 420, shape: 'chain', chain: 1, dash: 360, dashGap: NHAI.tatbao.gap, mult: 3.6, missingBonus: 0.8, castMs: NHAI.tatbao.duration, impactMs: NHAI.tatbao.hitAt },
  ],
  giacatluong: [
    { slot: 1, skillId: 'giodong', cooldownMs: 6500, range: 380, shape: 'line', reach: 430, width: 110, mult: 1.8, slowMs: 2500, pushPx: 90, castMs: GIACAT.giodong.duration, impactMs: GIACAT.giodong.hitAt },
    { slot: 2, skillId: 'battran', cooldownMs: 9500, range: 430, shape: 'circle', radius: 170, atTarget: true, mult: 0.9, hits: 2, hitGapMs: 420, rootMs: 1300, slowMs: 2200, castMs: GIACAT.battran.duration, impactMs: GIACAT.battran.openAt },
    { slot: 3, skillId: 'thattinh', cooldownMs: 14_000, range: 460, shape: 'chain', chain: 3, mult: 0.5, hits: 7, hitGapMs: 200, stunMs: 300, castMs: 1900, impactMs: GIACAT.thattinh.lightAt },
  ],
  hangnga: [
    { slot: 1, skillId: 'trangram', cooldownMs: 6500, range: 430, shape: 'circle', radius: 130, atTarget: true, mult: 1.5, squadHealPct: 0.04, castMs: HANGNGA.trangram.duration, impactMs: HANGNGA.trangram.hitAt },
    { slot: 2, skillId: 'thongoc', cooldownMs: 11_000, range: 460, shape: 'field', radius: HANGNGA.thongoc.radius, mult: HANGNGA.thongoc.mult, hits: 3, hitGapMs: 200, squadHealPct: 0.01, squadWardPct: 0.06, wardMs: 5000, rallyMs: 4000, castMs: HANGNGA.thongoc.duration, impactMs: HANGNGA.thongoc.pounds[0] },
    { slot: 3, skillId: 'linhduoc', cooldownMs: 16_000, range: 420, shape: 'field', radius: 330, mult: 1.8, slowMs: 2500, stunMs: 700, squadHealPct: 0.09, reviveHpPct: 0.25, castMs: HANGNGA.linhduoc.duration, impactMs: HANGNGA.linhduoc.waveAt },
  ],
  nhatthuc: SUN.skills.map((s, i): AllyKitSkill => ({
    slot: (i + 1) as 1 | 2 | 3, skillId: s.id, cooldownMs: s.cooldown, range: s.range,
    shape: 'circle', radius: s.radius, atTarget: i !== 1, mult: s.mult, hits: s.hits, hitGapMs: s.gap,
    ...(i === 0 && { dash: 440, dashGap: 60, stunMs: s.stun }), ...(i === 2 && { finalStunMs: s.stun }),
    castMs: s.duration, impactMs: s.at,
  })),
  thanhsuong: [
    { slot: 1, skillId: 'hoiphong', cooldownMs: 5500, range: 400, shape: 'line', reach: 440, width: 96, mult: 1.5, slowMs: 1500, castMs: THANH.hoiphong.duration, impactMs: THANH.hoiphong.hitAt },
    { slot: 2, skillId: 'kiemtrieu', cooldownMs: 7500, range: 440, shape: 'line', reach: 470, width: 84, mult: 0.95, hits: 2, hitGapMs: 360, castMs: THANH.kiemtrieu.duration, impactMs: THANH.kiemtrieu.outAt },
    { slot: 3, skillId: 'vankiem', cooldownMs: 13_000, range: 460, shape: 'circle', radius: 220, atTarget: true, mult: 0.2, hits: 13, hitGapMs: THANH.vankiem.every, finalGapMs: 230, finalMult: 1.2, finalStunMs: 700, castMs: THANH.vankiem.duration, impactMs: THANH.vankiem.firstAt },
  ],
  // Thiên Nhãn của Phó tướng không dừng hình cả sân, để người chơi vẫn điều khiển được tướng chính.
  duongtien: [
    { slot: 1, skillId: 'hoaung', cooldownMs: 6000, range: 420, shape: 'circle', radius: 130, atTarget: true, dash: 440, dashGap: DUONG.hoaung.gap, mult: 1.9, stunMs: 600, castMs: DUONG.hoaung.duration, impactMs: DUONG.hoaung.hitAt },
    { slot: 2, skillId: 'phachson', cooldownMs: 8500, range: 380, shape: 'line', reach: DUONG.phachson.reach, width: 100, mult: 1.7, hits: 2, hitGapMs: DUONG.phachson.quakeAt - DUONG.phachson.hitAt, finalMult: 1.1, finalStunMs: 700, slowMs: DUONG.phachson.slowMs, castMs: DUONG.phachson.duration, impactMs: DUONG.phachson.hitAt },
    { slot: 3, skillId: 'thiennhan', cooldownMs: 14_000, range: 460, shape: 'field', radius: 460, mult: 0.4, hits: EYE.sweepHits + 1, hitGapMs: 160, finalGapMs: EYE.burstAt - EYE.sweepAt - 160 * (EYE.sweepHits - 1), finalMult: 3, finalStunMs: 1000, castMs: EYE.duration, impactMs: EYE.sweepAt },
  ],
};

/** Các chiêu Phó tướng đã mở ở cấp hiện tại, xếp tuyệt chiêu trước để máy ưu tiên. */
export function allyKitFor(heroId: HeroId, level: number): AllyKitSkill[] {
  return ALLY_KIT[heroId].filter((s) => hasSkill(heroId, level, s.skillId)).sort((a, b) => b.slot - a.slot);
}

/** Megumi làm Phó tướng: cùng bốn chiêu như khi tự điều khiển, thức thần ra sân thật. */
const MEGUMI_SUB_KIT: readonly AllyKitSkill[] = [
  { slot: 3, skillId: 'daitrieuhoi', cooldownMs: MEGUMI_SKILLS.grand.cooldown, range: 900, shape: 'field', mult: 0, summon: 'grand', castMs: MEGUMI_SKILLS.grand.duration, impactMs: MEGUMI_SKILLS.grand.at },
  { slot: 2, skillId: 'hieulenh', cooldownMs: MEGUMI_SKILLS.command.cooldown, range: 900, shape: 'field', mult: 0, summon: 'command', castMs: MEGUMI_SKILLS.command.duration, impactMs: MEGUMI_SKILLS.command.at },
  { slot: 1, skillId: 'trieuhoi', cooldownMs: 2500, range: 900, shape: 'field', mult: 0, summon: 'next', castMs: MEGUMI_SKILLS.summon.duration, impactMs: MEGUMI_SKILLS.summon.at },
  { slot: 4, skillId: MEGUMI_CHANNEL.skillId, cooldownMs: MEGUMI_CHANNEL.cooldown, range: 900, shape: 'field', mult: 0, summon: 'channel', castMs: MEGUMI_CHANNEL.subMs, impactMs: 150 },
];

const RAMPAGE = SKILL_TUNING.cuonglong;
const GOD_FIST = SKILL_TUNING.longthan;
const GOD_FIST_HIT = GOD_FIST.still + GOD_FIST.eyes + GOD_FIST.dash + GOD_FIST.freeze;

/**
 * Kael làm Phó tướng khi đã hóa rồng. Long Bộ Tá Lực và Dã Long Huyết là nội tại, tính ở `formMods` và lúc bị đánh.
 * Long Thần Nhất Quyền của Phó tướng không dừng thời gian cả sân, để người chơi vẫn điều khiển được tướng chính.
 */
const KAEL_DRAGON_SUB_KIT: readonly AllyKitSkill[] = [
  { slot: 3, skillId: 'longthan', cooldownMs: 15_000, range: 420, shape: 'line', reach: GOD_FIST.waveLength, width: 105, dash: 330, dashGap: 110, mult: 5, splashMult: GOD_FIST.waveMult, stunMs: GOD_FIST.stunMs, castMs: GOD_FIST_HIT + GOD_FIST.recover, impactMs: GOD_FIST_HIT },
  { slot: 1, skillId: 'cuonglong', cooldownMs: 7500, range: 150, shape: 'circle', radius: 190, mult: 0.28, hits: RAMPAGE.hits, hitGapMs: RAMPAGE.gap, finalGapMs: RAMPAGE.finalAt - RAMPAGE.firstAt - (RAMPAGE.hits - 2) * RAMPAGE.gap, finalMult: 0.98, castMs: RAMPAGE.duration, impactMs: RAMPAGE.firstAt },
];

/** Chờ bao lâu tới nhịp kế của chiêu nhiều nhịp, khi còn `left` nhịp chưa đánh. */
export const hitGapOf = (sk: AllyKitSkill, left: number): number => (left === 1 ? sk.finalGapMs : undefined) ?? sk.hitGapMs ?? 200;

const NET = DUONG.thienla;
const PEAK = DUONG.dison;
const ECLIPSE = DUONG.thucnhat;
/**
 * Dương Tiễn tự đánh khi đã hóa Pháp Tướng. Hoành Tảo Thiên Quân ở `swingHits`, ba nội tại ở `formMods` và `feedGiant`.
 * Thiên Cẩu Thực Nhật của Phó tướng không dừng hình cả sân, để người chơi vẫn điều khiển được tướng chính.
 */
const DUONG_GIANT_SUB_KIT: readonly AllyKitSkill[] = [
  { slot: 3, skillId: 'thucnhat', cooldownMs: 14_000, range: 460, shape: 'field', radius: 460, mult: 4, stunMs: 1100, castMs: ECLIPSE.duration, impactMs: ECLIPSE.burstAt },
  { slot: 2, skillId: 'dison', cooldownMs: 9500, range: PEAK.range, shape: 'circle', radius: PEAK.radius, atTarget: true, mult: 3, stunMs: 1000, slowMs: PEAK.slowMs, castMs: PEAK.duration, impactMs: PEAK.hitAt },
  { slot: 1, skillId: 'thienla', cooldownMs: 7000, range: 460, shape: 'line', reach: NET.range, width: 120, mult: 0.8, hits: 2, hitGapMs: NET.landAt - NET.bindAt, finalMult: 1.3, finalStunMs: 800, yank: { delayMs: NET.yankAt - NET.bindAt, ms: NET.landAt - NET.yankAt - 20, gap: NET.gap + 30, spread: NET.spread }, castMs: NET.duration, impactMs: NET.bindAt },
];

const FINALS = new Map<AllyKitSkill, AllyKitSkill>();
/** Chiêu ở nhịp đang đánh: nhịp cuối có hệ số hoặc choáng riêng thì thay `mult`, `stunMs`, và không giật thêm lần nữa. */
export function hitSkill(sk: AllyKitSkill, left: number): AllyKitSkill {
  if (left !== 1 || (sk.finalMult === undefined && sk.finalStunMs === undefined)) return sk;
  if (!FINALS.has(sk)) FINALS.set(sk, { ...sk, mult: sk.finalMult ?? sk.mult, stunMs: sk.finalStunMs ?? sk.stunMs, yank: undefined });
  return FINALS.get(sk)!;
}

type Spot = { x: number; y: number; alive: boolean };
/** Một cú đánh thường của tướng tự đánh trúng những ai, nặng bao nhiêu. Pháp Tướng quét cả hàng trước mặt, cú thứ ba nện sóng quanh đích. */
export function swingHits<T extends Spot>(form: GiantForm, by: { x: number; y: number; facing: 1 | -1; range: number }, swing: number, primary: T, foes: readonly T[]): { foe: T; mult: number }[] {
  if (!isGiant(form)) return [{ foe: primary, mult: 1 }];
  const c = DUONG.hoanhtao;
  const chop = isChop(swing);
  const reach = by.range * DUONG.phaptuong.reach * 1.15;
  const beside = foes.filter((e) => {
    if (e === primary || !e.alive) return false;
    if (chop) return Math.hypot(e.x - primary.x, (e.y - primary.y) * 1.3) <= c.chop.radius;
    const fwd = (e.x - by.x) * by.facing;
    return fwd > -30 && fwd <= reach && Math.abs(e.y - by.y) <= c.halfY;
  });
  return [{ foe: primary, mult: chop ? c.chop.mult : c.mult }, ...beside.map((foe) => ({ foe, mult: chop ? c.chop.shockMult : c.sweepMult }))];
}

/** Hệ số của đòn lên mục tiêu chính: chiêu kết liễu đánh mạnh hơn khi mục tiêu đã mất nhiều máu. */
export function primaryMult(sk: AllyKitSkill, e: { hp: number; maxHp: number }): number {
  return sk.missingBonus ? sk.mult * (1 + sk.missingBonus * (1 - e.hp / e.maxHp)) : sk.mult;
}

/** Bộ chiêu một Phó tướng phe ta đang dùng (theo tướng, cấp và dạng đang mang), tuyệt chiêu trước. */
export function subKitFor(a: { heroId: HeroId; level: number; dragon?: boolean } & GiantForm): AllyKitSkill[] {
  if (a.heroId === 'megumi') return MEGUMI_SUB_KIT.filter((s) => hasSkill('megumi', a.level, s.skillId));
  if (a.heroId === 'kael' && a.dragon) return [...KAEL_DRAGON_SUB_KIT];
  if (isGiant(a)) return [...DUONG_GIANT_SUB_KIT];
  return allyKitFor(a.heroId, a.level);
}

/** Phó tướng Kael đã mở Nguyên Thủy Long Hóa mà chưa hóa rồng. */
export function canSubDragon(a: { heroId: HeroId; level: number; dragon?: boolean }): boolean {
  return a.heroId === 'kael' && !a.dragon && hasSkill('kael', a.level, 'longhoa');
}

/** Tướng tự đánh vừa xong động tác `done` (chiêu `cast`): Kael thành rồng sau Long Hóa, Dương Tiễn cấp 100 hóa Pháp Tướng sau Khai Thiên Nhãn. */
export function takeForm(a: { dragon?: boolean } & GiantForm, level: number, done: string | null, cast: AllyKitSkill | null | undefined, cds: number[] | undefined, time: number): void {
  if (done === 'transform') a.dragon = true;
  else if (cast?.skillId === 'thiennhan' && hasSkill('duongtien', level, 'phaptuong')) {
    growGiant(a, time);
    if (cds) cds.splice(1, 3, time, time, time + DUONG.phaptuong.ultAfter);
  }
}

/** Dương Tiễn tự đánh còn đang hóa Pháp Tướng không, gọi mỗi nhịp. Hết giờ thì ra nốt động tác đang dở (tới `busyUntil`) rồi mới về hình người. */
export function keepGiant(a: GiantForm, time: number, busyUntil: number, cds?: number[]): boolean {
  if (a.giantUntil === undefined) return false;
  if (time < a.giantUntil || time < busyUntil) return true;
  shrinkGiant(a, time);
  if (cds) cds[3] = Math.max(cds[3], time + DUONG.phaptuong.rest);
  return false;
}

/** Hệ số chỉ số của tướng tự đánh theo dạng đang mang lúc `now`: 1 ở dạng người, theo Long Hóa và Dã Long Huyết khi là rồng, theo ba nội tại của Pháp Tướng khi khổng lồ. */
export function formMods(a: { dragon?: boolean; hp: number; maxHp: number } & GiantForm, now: number): {
  atk: number;
  def: number;
  aspd: number;
  move: number;
  range: number;
  lifesteal: number;
  /** Một đòn lấy nhiều nhất chừng này phần máu tối đa. */
  hitCap: number;
} {
  if (isGiant(a)) {
    const g = DUONG.phaptuong;
    const p = giantPower(a, now);
    // Giảm sát thương quy ra giáp: ở cấp 100 giáp gấp bấy nhiêu lần cho mức giảm gần bằng tướng chính.
    return { atk: p.dmg, def: 1 / (1 - DUONG.vanphap.cut), aspd: 1 + g.aspd, move: 1, range: g.reach, lifesteal: p.lifesteal, hitCap: DUONG.vanphap.hitCap };
  }
  if (!a.dragon) return { atk: 1, def: 1, aspd: 1, move: 1, range: 1, lifesteal: 0, hitCap: Infinity };
  const t = SKILL_TUNING.longhoa;
  const d = SKILL_TUNING.dalong;
  const hp = Math.max(0, Math.min(1, a.hp / Math.max(1, a.maxHp)));
  return {
    atk: 1 + t.dmg,
    def: 1 + t.def,
    aspd: 1 + t.aspd + d.aspdMax * (1 - hp),
    move: t.moveMult,
    range: 1.35,
    lifesteal: hp < d.frenzyHp ? d.lowHpLifesteal : t.lifesteal,
    hitCap: Infinity,
  };
}

/** Sát thương còn lại sau phòng thủ của một tướng tự đánh, theo dạng đang mang lúc `now`. */
export function formHurt(a: { dragon?: boolean; hp: number; maxHp: number; def: number } & GiantForm, raw: number, now: number): number {
  const m = formMods(a, now);
  return Math.min(Math.max(1, Math.round((raw * 100) / (100 + a.def * m.def))), Math.ceil(a.maxHp * m.hitCap));
}

/** Tên chiêu, kể cả chiêu của dạng rồng và dạng Pháp Tướng. */
export function allyKitSkillName(heroId: HeroId, skillId: string): string {
  return [...HEROES[heroId].skills, ...KAEL_DRAGON_SKILLS, ...DUONGTIEN_FORM_SKILLS].find((s) => s.id === skillId)?.name ?? skillId;
}

/** Khoảng nghỉ tối thiểu giữa hai chiêu của cùng một Phó tướng, để không xả hết chiêu một lúc. */
export const ALLY_SKILL_GAP_MS = 1400;

/** Khoảng cách tối thiểu giữa các tướng cùng phe để hình không đè lên nhau. */
export const HERO_SPACING = { x: 58, y: 34 } as const;

/** Vị trí đứng lệch nhau của các Phó tướng quanh mục tiêu (theo chỉ số ô), để không dồn vào một chỗ. */
export const ALLY_SLOT_OFFSETS: readonly { back: number; dy: number }[] = [
  { back: 0, dy: -52 },
  { back: 0, dy: 52 },
  { back: 54, dy: -18 },
  { back: 54, dy: 26 },
];

/**
 * Chỗ đứng đánh quanh mục tiêu cho ô thứ `slot`: luôn nằm trong tầm đánh (khoảng cách tính y nhân 1,4 như mô phỏng),
 * lệch dọc theo ô để các Phó tướng không dồn một chỗ. Trả về độ lệch so với mục tiêu (dx luôn dương, đứng phía sau).
 */
export function engageOffset(range: number, slotIdx: number): { dx: number; dy: number } {
  const slot = ALLY_SLOT_OFFSETS[slotIdx % ALLY_SLOT_OFFSETS.length];
  const reach = Math.max(36, range - 12);
  const maxDy = (reach * 0.6) / 1.4;
  const dy = Math.max(-maxDy, Math.min(maxDy, slot.dy));
  const dx = Math.sqrt(Math.max(0, reach * reach - (dy * 1.4) ** 2));
  return { dx: Math.max(30, dx), dy };
}

/**
 * Chỉ coi là đang chạy khi thật sự dời chỗ đủ xa trong khung này (sau khi đã giãn hàng),
 * để tướng bị đẩy qua lại tại chỗ không giẫm chân chạy mà đứng yên.
 */
export function settleMoving(units: { x: number; y: number; moving: boolean; alive: boolean }[], before: { x: number; y: number }[], minStep: number): void {
  units.forEach((u, i) => {
    const b = before[i];
    if (!u.alive || !b) return;
    if (u.moving && Math.hypot(u.x - b.x, u.y - b.y) < minStep) u.moving = false;
  });
}

/** Chọn các đối thủ trúng chiêu theo hình dạng vùng đánh (dùng chung cho Đấu trường và Quân đoàn). */
export function allyKitTargets<T extends { x: number; y: number; alive: boolean }>(
  sk: AllyKitSkill,
  a: { x: number; y: number; facing: 1 | -1 },
  primary: T,
  foes: readonly T[],
): T[] {
  const live = foes.filter((e) => e.alive);
  if (sk.shape === 'chain') {
    return [...live].sort((p, q) => Math.hypot(p.x - primary.x, p.y - primary.y) - Math.hypot(q.x - primary.x, q.y - primary.y)).slice(0, sk.chain ?? 3);
  }
  if (sk.shape === 'line') {
    const reach = sk.reach ?? 300;
    const width = sk.width ?? 100;
    return live.filter((e) => {
      const fwd = (e.x - a.x) * a.facing;
      return fwd >= -25 && fwd <= reach && Math.abs(e.y - a.y) <= width;
    });
  }
  const cx = sk.atTarget ? primary.x : a.x;
  const cy = sk.atTarget ? primary.y : a.y;
  const r = sk.radius ?? 180;
  return live.filter((e) => Math.hypot(e.x - cx, (e.y - cy) * 1.3) <= r);
}

/** Đẩy các Phó tướng ra khỏi nhau và khỏi Chủ tướng khi đứng quá sát (Chủ tướng giữ nguyên vị trí). */
export function spreadHeroes(
  lead: { x: number; y: number; alive: boolean } | null,
  allies: { x: number; y: number; alive: boolean }[],
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
): void {
  const sx = HERO_SPACING.x;
  const sy = HERO_SPACING.y;
  const push = (m: { x: number; y: number }, o: { x: number; y: number }, share: number, salt: number) => {
    const dx = m.x - o.x;
    const dy = m.y - o.y;
    if (Math.abs(dx) >= sx || Math.abs(dy) >= sy) return;
    // Tách theo trục y là chính (đứng thành hàng dọc), x phụ để không chắn nhau.
    const dirY = dy !== 0 ? Math.sign(dy) : salt % 2 === 0 ? 1 : -1;
    const dirX = dx !== 0 ? Math.sign(dx) : salt % 2 === 0 ? -1 : 1;
    const needY = sy - Math.abs(dy);
    const needX = sx - Math.abs(dx);
    m.y += dirY * Math.min(needY, 6) * share;
    m.x += dirX * Math.min(needX, 3) * share;
    m.x = Math.max(bounds.minX, Math.min(bounds.maxX, m.x));
    m.y = Math.max(bounds.minY, Math.min(bounds.maxY, m.y));
  };
  for (let i = 0; i < allies.length; i++) {
    const m = allies[i];
    if (!m.alive) continue;
    if (lead?.alive) push(m, lead, 1, i);
    for (let j = 0; j < allies.length; j++) {
      if (i === j || !allies[j].alive) continue;
      push(m, allies[j], 0.5, i + j);
    }
  }
}
