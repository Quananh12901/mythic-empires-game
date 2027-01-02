import { GIANT_SKILLS, HEROES, KAEL_DRAGON_SKILLS, SKILL_TUNING, hasSkill, type HeroId } from './heroes';
import { CHUCUOI_TUNING } from './chucuoi';
import { dim, mend, wardLeft, type CounterMarks } from './counters';
import { DIEPHAM_SAINT_SKILLS, DIEPHAM_TUNING } from './diepham';
import { DUONGTIEN_TUNING, feedGiant, giantCap, giantPower, isChop } from './duongtien';
import { freshSolo, growGiant, isGiant, shrinkGiant, type GiantForm } from './giant';
import { avatarFists, brand, chaseAt, feedBlood, flurryHits, flurryPrey, isBloodFull, KAEL, sleepDragon, sunderMult, wakeDragon, type BloodState, type FlurryField } from './kael';
import { eat, isFull, isTotal, SUN, sunStage, undying, type Bite } from './nhatthuc';
import { LUBU_TUNING } from './lubu';
import { MEGUMI_CHANNEL, MEGUMI_SKILLS } from './megumi';
import { VANLONG_TUNING } from './vanlong';
import { GIACAT_TUNING } from './giacatluong';
import { HANGNGA_TUNING } from './hangnga';
import { NGUU_TUNING } from './nguumavuong';
import { LIENANH_MS, NHAITI_TUNING } from './nhaiti';
import { apart, charge, isSaint, soloMods, soloSwing, type SoloBody, type SoloFoe, type SoloForm, type SoloHit, type SoloWorld } from './soloTraits';
import { kiemtrieuMult, THANHSUONG_TUNING } from './thanhsuong';
import { animDuration, WUKONG_ANIMS, WUKONG_TUNING } from './wukong';
import { COMBO } from '../heroes/combo';

/**
 * Bộ chiêu của tướng tự đánh: Phó tướng (ô 2–5 đội hình) ở mọi sân và tướng địch trên sân làng.
 * Mỗi tướng dùng đủ bộ chiêu của chính mình, mở theo cấp như khi có người cầm. Hệ số, vùng trúng, hồi chiêu lấy thẳng từ số liệu
 * của tướng đó, nên làm Phó tướng cũng mạnh như làm thống lĩnh. Nội tại đi kèm nằm ở config/soloTraits.ts.
 */
/** Ô hồi chiêu. 0: không phải chờ hồi. */
export type AllyKitSlot = 0 | 1 | 2 | 3 | 4;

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
  /** Nửa bề rộng của đường quét. `nearWidth`: nửa bề rộng ngay trước mặt, xoè dần ra tới `width`. */
  width?: number;
  nearWidth?: number;
  radius?: number;
  /** Trên sân làng vùng trúng rộng thêm chừng này, như chiêu của thống lĩnh ở đó. */
  slack?: number;
  /** Ở Đấu trường chỉ trúng người đứng gần cùng hàng, lệch dọc không quá chừng này. */
  row?: number;
  /** Ở Đấu trường cả chiêu chỉ trúng mục tiêu chính. */
  solo?: boolean;
  /** Ở Đấu trường hồi chiêu tính từ lúc thu thế. */
  coolAfter?: boolean;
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
  /** Phần lan riêng của cú cuối (thiếu thì bằng `finalMult`). */
  finalSplashMult?: number;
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
  /** Chỉ dùng khi đích đứng xa hơn chừng này. */
  minRange?: number;
  /** Từ lúc bắt đầu chiêu, không đòn nào chạm được tướng trong chừng này. */
  safeMs?: number;
  /** Vết cháy mỗi giây gây chừng này lần công, trong `burnMs`. */
  burnMult?: number;
  /** Bỏ qua chừng này phần giáp. `crit`: luôn chí mạng hoặc không bao giờ chí mạng (thiếu thì theo nội tại). */
  pierce?: number;
  crit?: boolean;
  /** Mỗi người trúng thêm chừng này sát thương, tính tối đa `crowdMax` người. */
  crowdBonus?: number;
  crowdMax?: number;
  /** Chiêu nảy: qua mỗi người sau còn lại chừng này phần. */
  falloff?: number;
  /** Mỗi tầng nội tại trút vào chiêu thêm chừng này. Chưa đủ `needStacks` tầng thì để dành, trừ khi có từ `orCrowd` địch quanh đó. */
  perStack?: number;
  needStacks?: number;
  orCrowd?: number;
  /** Để dành tới khi đích còn không quá chừng này phần máu, lâu quá `RIPE_MS` thì vẫn tung. */
  ripe?: number;
  /** Mỗi nhịp nhắm một người khác trong tầm, gần trước xa sau. */
  roam?: boolean;
  /** Tung xong là mất dạng biến hình đang mang. Máy chỉ tung khi trận chỉ còn một kẻ địch và chiêu đủ sức hạ nó (`finishes`). */
  finisher?: boolean;
  /** Mưa nắm đấm của Kael: ngoài vùng quanh thân, mỗi nhịp còn đánh dọc đường bay tới kẻ bị nhắm (`flurryHits`). Kẻ đó gục hoặc ra khỏi tầm thì nhắm người khác. */
  lane?: boolean;
  /** Vùng trúng riêng và cú hất lùi riêng của nhịp cuối. */
  finalRadius?: number;
  finalPushPx?: number;
  /** Nhịp cuối của chiêu nhiều nhịp, do `hitSkill` gắn. */
  final?: boolean;
  /** Mỗi nhịp là một vật từ trên trời rơi xuống, bay đi trước lúc trúng chừng này. Chỉ để vẽ. */
  flyMs?: number;
  /** Phần chiêu còn để lại trên sân sau khi tướng đã thu thế. */
  after?: Linger;
  /** Ngộ Không gọi phân thân ra đánh cùng. */
  clones?: { count: number; life: number };
  /** Tốn chừng này năng lượng đang dồn cho chiêu ở ô 4, nên chiêu đó lùi lại. Gần đủ cho nó thì để dành. */
  energy?: number;
  /** Kẻ trúng chiêu còn dưới chừng này phần máu thì gục luôn. Boss và tướng không bị. */
  devour?: number;
  /** Choáng riêng của cú cuối. */
  finalStunMs?: number;
  /** Nhịp đầu: xích kẻ trúng chiêu rồi giật về trước mặt. Boss và tướng không bị. */
  yank?: Yank;
  /** Mỗi nhịp đổi chỗ rồi đấm một người và gài ám kình vào người đó (`chaseTick`). `sunder`: nhịp cuối, mọi vết ám kình cùng nổ. */
  chase?: boolean;
  sunder?: boolean;
}

/** Nhịp vẽ giữa chiêu: trận đồ mở, bảy đèn thắp, một đèn tắt, một ngôi sao rơi, một nắm đấm trời bay đi. */
export type KitCue = 'trap' | 'lamps' | 'lampOut' | 'star' | 'fist';

/** Những nhịp đánh còn lại sau động tác: trận đồ đứng tại chỗ, sao rơi lần lượt, ánh trăng rọi cả sân. */
export interface Linger {
  times: number;
  everyMs: number;
  mult: number;
  /** Từ lúc tới nhịp tới lúc trúng (sao đang rơi). */
  fallMs?: number;
  radius?: number;
  splashMult?: number;
  /** Mỗi nhịp rơi vào một địch khác trong vòng này quanh tướng. Thiếu thì đánh mãi vào chỗ chiêu đã nhắm. */
  roam?: number;
  /** Rọi trúng mọi địch trên sân. */
  all?: boolean;
  stunMs?: number;
  slowMs?: number;
  /** Mỗi nhịp tắt một ngọn đèn, hết đèn thì thôi. */
  lamps?: boolean;
  /** Hình của nhịp: trận đồ mở ngay lúc đầu, sao thì mỗi nhịp một ngôi. */
  cue?: 'trap' | 'star';
}

/** Giật một người về trước mặt: chờ `delayMs`, trượt trong `ms`, dừng cách `gap`, lệch trên dưới tối đa `spread`. `center`: hút về mục tiêu chính thay vì về người tung chiêu. */
export interface Yank {
  delayMs: number;
  ms: number;
  gap: number;
  spread: number;
  center?: boolean;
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
const GUST = KAEL.storm;
const AVATAR = KAEL.avatar;
const [SUN_DASH, SUN_SPIN, SUN_DARK] = SUN.skills;
const CLOUD = WUKONG_TUNING.candau;
const WHIRL = WUKONG_TUNING.bienhoa;
const HAVOC = WUKONG_TUNING.dainao;
const MOON = CHUCUOI_TUNING.caydalentrang;
const LEAP = LUBU_TUNING.mathan;
const PUNCHES = DIEPHAM_TUNING.lucdao;
const WHIRLPOOL = VANLONG_TUNING.thuylongquyen;
const PEARLS = VANLONG_TUNING.longchau;
const TRAP = GIACAT.battran;
const STARS = GIACAT.thattinh;
const [STOMP, , LAST_STOMP] = NGUU.bachnguu.stomps;
const RAIN = THANH.vankiem;
/** Trên sân làng, chiêu của Lữ Bố, Chú Cuội, Diệp Phàm, Vân Long quét rộng hơn số liệu chừng này. */
const WIDE = 24;

/** Bách Liệt Quyền: mười hai cú nhẹ chia đều nhịp, cú đầu và cú cuối đúng lúc như khi có người cầm. */
const COMBO_LIGHT = COMBO.hits.slice(0, -1);
const COMBO_FIRST = COMBO_LIGHT[0].at;
const COMBO_LAST = COMBO.hits[COMBO.hits.length - 1];
const COMBO_GAP = Math.round((COMBO_LIGHT[COMBO_LIGHT.length - 1].at - COMBO_FIRST) / (COMBO_LIGHT.length - 1));

/** Diệp Phàm giữ Thánh Thể được chừng này và nghỉ chừng này, bằng lúc máy cầm thống lĩnh bật tắt theo năng lượng. */
const SAINT_MS = 52_000;
const SAINT_REST = 6000;

/** Mốc trúng và thời gian ra đòn lấy theo chiêu của tướng chính, để hình (heroes/<tướng>/vfx.ts) chạm đúng lúc mất máu. */
export const ALLY_KIT: Record<HeroId, readonly AllyKitSkill[]> = {
  kael: [
    { slot: 1, skillId: 'bachliet', solo: true, coolAfter: true, cooldownMs: SKILL_TUNING.bachliet.cooldown, range: 150, shape: 'line', reach: 175, width: 75, mult: COMBO_LIGHT.reduce((n, h) => n + h.mult, 0) / COMBO_LIGHT.length, splashMult: 0, hits: COMBO.hits.length, hitGapMs: COMBO_GAP, finalGapMs: COMBO_LAST.at - COMBO_FIRST - COMBO_GAP * (COMBO_LIGHT.length - 1), finalMult: COMBO_LAST.mult, castMs: COMBO.duration, impactMs: COMBO_FIRST },
    { slot: 3, skillId: 'thienlong', cooldownMs: SKILL_TUNING.thienlong.cooldown, range: 520, shape: 'line', reach: SKILL_TUNING.thienlong.length, width: SKILL_TUNING.thienlong.width * 0.75, mult: SKILL_TUNING.thienlong.mult, castMs: SKILL_TUNING.thienlong.castTime, impactMs: SKILL_TUNING.thienlong.hitAt },
    { slot: 4, skillId: 'baoquyen', cooldownMs: GUST.cooldown, range: 520, shape: 'circle', radius: GUST.radius, atTarget: true, dash: 460, dashGap: 64, rootMs: GUST.gap * 2, mult: GUST.mult, splashMult: GUST.sideMult, hits: GUST.hits + 1, hitGapMs: GUST.gap, finalGapMs: GUST.lastAt - GUST.from - GUST.gap * (GUST.hits - 1), finalMult: GUST.lastMult, finalSplashMult: GUST.lastSideMult, finalStunMs: GUST.stun, safeMs: GUST.lastAt + 60, castMs: GUST.duration, impactMs: GUST.from },
  ],
  wukong: [
    { slot: 1, skillId: 'candau', coolAfter: true, cooldownMs: CLOUD.cooldown, range: 420, minRange: CLOUD.minDistance, shape: 'chain', chain: 1, dash: 380, dashGap: 60, mult: CLOUD.landMult, castMs: 820, impactMs: 650 },
    { slot: 2, skillId: 'bienhoa', coolAfter: true, cooldownMs: WHIRL.cooldown, range: WHIRL.radius, shape: 'circle', radius: WHIRL.radius, dash: 90, dashGap: 46, finalRadius: WHIRL.slamRadius, mult: WHIRL.spinMult, hits: WHIRL.spinHits.length + 1, hitGapMs: WHIRL.spinHits[1] - WHIRL.spinHits[0], finalGapMs: WHIRL.slamAt - WHIRL.spinHits[WHIRL.spinHits.length - 1], finalMult: WHIRL.slamMult, safeMs: WHIRL.dodgeTo, castMs: animDuration(WUKONG_ANIMS.spin), impactMs: WHIRL.spinHits[0] },
    { slot: 3, skillId: 'phanthan', cooldownMs: WUKONG_TUNING.phanthan.cooldown, range: 460, shape: 'field', radius: 1, mult: 0, clones: WUKONG_TUNING.phanthan, energy: WUKONG_TUNING.phanthan.cost, castMs: animDuration(WUKONG_ANIMS.clone), impactMs: WUKONG_TUNING.phanthan.spawnAt },
    { slot: 4, skillId: 'dainao', cooldownMs: charge(HAVOC.cost), range: 460, shape: 'field', radius: 2400, mult: HAVOC.mult, stunMs: 1200, clones: HAVOC, safeMs: animDuration(WUKONG_ANIMS.havoc), castMs: animDuration(WUKONG_ANIMS.havoc), impactMs: HAVOC.hitAt },
  ],
  lubu: [
    { slot: 1, skillId: 'xichtho', cooldownMs: LUBU_TUNING.xichtho.cooldown, range: 330, shape: 'line', reach: LUBU_TUNING.xichtho.dashDist + 56, width: LUBU_TUNING.xichtho.corridorHalfY, slack: WIDE, dash: LUBU_TUNING.xichtho.dashDist, mult: LUBU_TUNING.xichtho.mult, pushPx: LUBU_TUNING.xichtho.knockbackPx, castMs: LUBU_TUNING.xichtho.duration, impactMs: LUBU_TUNING.xichtho.hitAt },
    { slot: 2, skillId: 'bavuong', cooldownMs: LUBU_TUNING.bavuong.cooldown, range: 330, shape: 'line', reach: LUBU_TUNING.bavuong.waveRange, width: LUBU_TUNING.bavuong.waveHalfY, slack: WIDE, mult: LUBU_TUNING.bavuong.mult, burnMs: LUBU_TUNING.bavuong.burnDuration, burnMult: LUBU_TUNING.bavuong.burnMultPerTick, castMs: LUBU_TUNING.bavuong.duration, impactMs: LUBU_TUNING.bavuong.hitAt },
    { slot: 3, skillId: 'mathan', cooldownMs: LEAP.cooldown, range: LEAP.maxLeapDist, shape: 'circle', radius: LEAP.radius, atTarget: true, mult: LEAP.mult, stunMs: LEAP.stunMs, safeMs: LEAP.slamAt + 80, castMs: LEAP.duration, impactMs: LEAP.slamAt },
  ],
  chucuoi: [
    { slot: 1, skillId: 'nguyetanh', cooldownMs: CHUCUOI_TUNING.nguyetanh.cooldown, range: 300, shape: 'line', reach: CHUCUOI_TUNING.nguyetanh.dashDist + 56, width: CHUCUOI_TUNING.nguyetanh.corridorHalfY, slack: WIDE, dash: CHUCUOI_TUNING.nguyetanh.dashDist, mult: CHUCUOI_TUNING.nguyetanh.mult, castMs: CHUCUOI_TUNING.nguyetanh.duration, impactMs: CHUCUOI_TUNING.nguyetanh.hitAt },
    { slot: 2, skillId: 'tramcanhda', cooldownMs: CHUCUOI_TUNING.tramcanhda.cooldown, range: 320, shape: 'line', reach: CHUCUOI_TUNING.tramcanhda.fanRange, nearWidth: CHUCUOI_TUNING.tramcanhda.fanNearHalfY, width: CHUCUOI_TUNING.tramcanhda.fanFarHalfY, slack: 20, mult: CHUCUOI_TUNING.tramcanhda.mult, slowMs: CHUCUOI_TUNING.tramcanhda.slowMs, castMs: CHUCUOI_TUNING.tramcanhda.duration, impactMs: CHUCUOI_TUNING.tramcanhda.hitAt },
    { slot: 3, skillId: 'caydalentrang', cooldownMs: MOON.cooldown, range: 380, shape: 'field', radius: 520, mult: MOON.openBurstMult, safeMs: MOON.castDuration, after: { times: MOON.ticks, everyMs: MOON.tickEveryMs, mult: MOON.moonDotMult, all: true }, castMs: MOON.castDuration, impactMs: MOON.ascendStartAt },
  ],
  // Hành Tự Bí lướt được hai lần liền mỗi lượt hồi, nên hồi bằng nửa.
  diepham: [
    { slot: 1, skillId: 'hanhtubi', cooldownMs: DIEPHAM_TUNING.hanhtubi.cooldown / 2, range: 320, shape: 'line', reach: DIEPHAM_TUNING.hanhtubi.dashDist, width: DIEPHAM_TUNING.hanhtubi.corridorHalfY, slack: WIDE, dash: DIEPHAM_TUNING.hanhtubi.dashDist, mult: DIEPHAM_TUNING.hanhtubi.mult, castMs: DIEPHAM_TUNING.hanhtubi.duration, impactMs: DIEPHAM_TUNING.hanhtubi.hitAt },
    { slot: 2, skillId: 'lucdao', cooldownMs: PUNCHES.cooldown, range: 280, shape: 'line', reach: PUNCHES.range, width: PUNCHES.halfY, slack: WIDE, mult: PUNCHES.smallMult, hits: PUNCHES.punchTimes.length, hitGapMs: PUNCHES.punchTimes[1] - PUNCHES.punchTimes[0], finalGapMs: PUNCHES.punchTimes[PUNCHES.punchTimes.length - 1] - PUNCHES.punchTimes[PUNCHES.punchTimes.length - 2], finalMult: PUNCHES.finalMult, finalStunMs: PUNCHES.stunMs, finalPushPx: PUNCHES.launchPx, castMs: PUNCHES.duration, impactMs: PUNCHES.punchTimes[0] },
    { slot: 3, skillId: 'hienhoa', cooldownMs: DIEPHAM_TUNING.hienhoa.castDuration + SAINT_MS + SAINT_REST, range: 460, shape: 'circle', radius: DIEPHAM_TUNING.hienhoa.burstRadius, mult: DIEPHAM_TUNING.hienhoa.burstMult, pushPx: DIEPHAM_TUNING.hienhoa.knockbackPx, safeMs: DIEPHAM_TUNING.hienhoa.castDuration, castMs: DIEPHAM_TUNING.hienhoa.castDuration, impactMs: DIEPHAM_TUNING.hienhoa.burstAt },
  ],
  vanlong: [
    { slot: 1, skillId: 'thuylongquyen', cooldownMs: WHIRLPOOL.cooldown, range: WHIRLPOOL.reach + 130, shape: 'circle', radius: WHIRLPOOL.radius, slack: WIDE, atTarget: true, mult: WHIRLPOOL.multPerTick, hits: WHIRLPOOL.ticks, hitGapMs: WHIRLPOOL.tickEvery, castMs: WHIRLPOOL.duration, impactMs: WHIRLPOOL.firstTickAt },
    { slot: 2, skillId: 'longchau', cooldownMs: PEARLS.cooldown, range: PEARLS.range + 60, shape: 'chain', chain: PEARLS.chainTargets, mult: PEARLS.baseMult, perStack: PEARLS.perPearl, falloff: PEARLS.chainFalloff, needStacks: 2, orCrowd: 2, castMs: PEARLS.duration, impactMs: PEARLS.hitAt },
    { slot: 3, skillId: 'cuuthienloivu', cooldownMs: STORM.cooldown, range: 560, shape: 'field', radius: 2400, mult: STORM.multPerStrike, hits: STORM.strikes, hitGapMs: STORM.strikeEvery, finalMult: STORM.multPerStrike, finalStunMs: STORM.lastStrikeStunMs, castMs: STORM.duration, impactMs: STORM.firstStrikeAt },
  ],
  // Chỉ tướng trấn thủ địch dùng bản này. Megumi làm Phó tướng gọi thức thần thật (MEGUMI_SUB_KIT).
  megumi: [
    { slot: 1, skillId: 'canhbong', cooldownMs: 6000, range: 360, shape: 'chain', chain: 3, mult: 1.5, castMs: 700, impactMs: 360 },
    { slot: 2, skillId: 'ketthua', cooldownMs: 9000, range: 260, shape: 'circle', radius: 170, atTarget: true, mult: 1.6, castMs: 760, impactMs: 380 },
    { slot: 3, skillId: 'ochuthuc', cooldownMs: 12_000, range: 420, shape: 'field', radius: 420, mult: 2.2, slowMs: 2500, castMs: 1000, impactMs: 520 },
  ],
  nguumavuong: [
    { slot: 1, skillId: 'manngu', cooldownMs: NGUU.manngu.cooldown, range: 330, shape: 'line', reach: NGUU.manngu.dashDist, width: NGUU.manngu.corridorHalfY, dash: NGUU.manngu.dashDist, dashGap: NGUU.manngu.carryGap, mult: NGUU.manngu.mult, stunMs: NGUU.manngu.stunMs, castMs: NGUU.manngu.duration, impactMs: 360 },
    { slot: 2, skillId: 'binhthienhong', cooldownMs: NGUU.binhthienhong.cooldown, range: NGUU.binhthienhong.radius - 30, shape: 'circle', radius: NGUU.binhthienhong.radius, mult: NGUU.binhthienhong.mult, tauntMs: NGUU.binhthienhong.tauntMs, castMs: NGUU.binhthienhong.duration, impactMs: NGUU.binhthienhong.hitAt },
    { slot: 3, skillId: 'bachnguu', cooldownMs: NGUU.bachnguu.cooldown, range: 250, shape: 'circle', radius: (STOMP.radius + NGUU.bachnguu.stomps[1].radius) / 2, finalRadius: LAST_STOMP.radius, mult: (STOMP.mult + NGUU.bachnguu.stomps[1].mult) / 2, hits: 3, hitGapMs: NGUU.bachnguu.stomps[1].at - STOMP.at, finalGapMs: LAST_STOMP.at - NGUU.bachnguu.stomps[1].at, finalMult: LAST_STOMP.mult, finalStunMs: NGUU.bachnguu.stunMs, slowMs: NGUU.bachnguu.slowMs, selfWardPct: NGUU.bachnguu.shieldPct, wardMs: NGUU.bachnguu.shieldMs, castMs: NGUU.bachnguu.duration, impactMs: STOMP.at },
  ],
  nhaiti: [
    { slot: 1, skillId: 'anhtap', cooldownMs: NHAI.anhtap.cooldown, range: NHAI.anhtap.range, shape: 'chain', chain: 1, dash: NHAI.anhtap.range, dashGap: -NHAI.anhtap.behind, mult: NHAI.anhtap.mult, crit: true, safeMs: NHAI.anhtap.hitAt, castMs: NHAI.anhtap.duration, impactMs: NHAI.anhtap.hitAt },
    { slot: 2, skillId: 'lienanh', cooldownMs: NHAI.lienanh.cooldown, range: NHAI.lienanh.hopRange, shape: 'chain', chain: 1, roam: true, mult: NHAI.lienanh.mult, hits: NHAI.lienanh.hops, hitGapMs: NHAI.lienanh.gap, safeMs: NHAI.lienanh.firstAt + NHAI.lienanh.hops * NHAI.lienanh.gap + 60, castMs: LIENANH_MS, impactMs: NHAI.lienanh.firstAt },
    { slot: 3, skillId: 'tatbao', cooldownMs: NHAI.tatbao.cooldown, range: NHAI.tatbao.range, shape: 'chain', chain: 1, dash: NHAI.tatbao.range, dashGap: NHAI.tatbao.gap, mult: NHAI.tatbao.mult, missingBonus: NHAI.tatbao.missingBonus, crit: false, ripe: 0.65, safeMs: NHAI.tatbao.stealthMs, castMs: NHAI.tatbao.duration, impactMs: NHAI.tatbao.hitAt },
  ],
  giacatluong: [
    { slot: 1, skillId: 'giodong', cooldownMs: GIACAT.giodong.cooldown, range: 380, shape: 'line', reach: GIACAT.giodong.reach, nearWidth: GIACAT.giodong.nearHalfY, width: GIACAT.giodong.farHalfY, mult: GIACAT.giodong.mult, slowMs: GIACAT.giodong.slowMs, pushPx: GIACAT.giodong.pushPx, castMs: GIACAT.giodong.duration, impactMs: GIACAT.giodong.hitAt },
    { slot: 2, skillId: 'battran', cooldownMs: TRAP.cooldown, range: TRAP.range, shape: 'circle', radius: TRAP.radius, atTarget: true, mult: TRAP.multPerTick, rootMs: TRAP.rootMs, slowMs: TRAP.slowMs, after: { cue: 'trap', times: TRAP.lastMs / TRAP.tickMs - 1, everyMs: TRAP.tickMs, mult: TRAP.multPerTick, radius: TRAP.radius, slowMs: TRAP.slowMs }, castMs: TRAP.duration, impactMs: TRAP.openAt },
    { slot: 3, skillId: 'thattinh', cooldownMs: STARS.cooldown, range: 460, shape: 'field', radius: 1, mult: 0, after: { cue: 'star', times: STARS.lamps, everyMs: STARS.starEvery, fallMs: STARS.starFallMs, mult: STARS.mult, radius: STARS.splashRadius, splashMult: STARS.mult * STARS.splashMult, roam: 620, stunMs: STARS.stunMs, lamps: true }, castMs: STARS.duration, impactMs: STARS.lightAt },
  ],
  hangnga: [
    { slot: 1, skillId: 'trangram', cooldownMs: HANGNGA.trangram.cooldown, range: HANGNGA.trangram.range, shape: 'circle', radius: HANGNGA.trangram.radius, atTarget: true, mult: HANGNGA.trangram.mult, squadHealPct: HANGNGA.trangram.healPct, castMs: HANGNGA.trangram.duration, impactMs: HANGNGA.trangram.hitAt },
    { slot: 2, skillId: 'thongoc', cooldownMs: HANGNGA.thongoc.cooldown, range: 460, shape: 'field', radius: HANGNGA.thongoc.radius, mult: HANGNGA.thongoc.mult, hits: HANGNGA.thongoc.pounds.length, hitGapMs: HANGNGA.thongoc.pounds[1] - HANGNGA.thongoc.pounds[0], squadHealPct: HANGNGA.thongoc.healPct, squadWardPct: HANGNGA.thongoc.wardPct, wardMs: HANGNGA.thongoc.wardMs, rallyMs: HANGNGA.thongoc.rallyMs, castMs: HANGNGA.thongoc.duration, impactMs: HANGNGA.thongoc.pounds[0] },
    { slot: 3, skillId: 'linhduoc', cooldownMs: HANGNGA.linhduoc.cooldown, range: 420, shape: 'field', radius: HANGNGA.linhduoc.waveRadius, mult: HANGNGA.linhduoc.mult, slowMs: HANGNGA.linhduoc.slowMs, stunMs: HANGNGA.linhduoc.stunMs, squadHealPct: HANGNGA.linhduoc.healPct, reviveHpPct: HANGNGA.linhduoc.reviveHpPct, safeMs: HANGNGA.linhduoc.fallAt + 60, castMs: HANGNGA.linhduoc.duration, impactMs: HANGNGA.linhduoc.waveAt },
  ],
  // Xung Nhật: nhịp hai là mặt trời bay về. Hắc Nhật: nhịp đầu là lúc hút cả đám vào tâm.
  nhatthuc: [
    { slot: 1, skillId: 'xungnhat', cooldownMs: SUN_DASH.cooldown, range: SUN_DASH.range, shape: 'circle', radius: SUN_DASH.radius, atTarget: true, dash: 440, dashGap: 60, mult: SUN_DASH.mult, stunMs: SUN_DASH.stun, hits: 2, hitGapMs: SUN.trail.at + SUN.trail.ms / 2 - SUN_DASH.at, finalMult: SUN.trail.mult, finalStunMs: 0, safeMs: SUN_DASH.at, castMs: SUN.trail.at + SUN.trail.ms, impactMs: SUN_DASH.at },
    { slot: 2, skillId: 'tuphach', cooldownMs: SUN_SPIN.cooldown, range: SUN_SPIN.radius - 20, shape: 'circle', radius: SUN_SPIN.radius, mult: SUN_SPIN.mult, hits: SUN_SPIN.hits, hitGapMs: SUN_SPIN.gap, castMs: SUN_SPIN.duration, impactMs: SUN_SPIN.at },
    { slot: 3, skillId: 'hacnhat', cooldownMs: SUN_DARK.cooldown, range: SUN_DARK.range, shape: 'circle', radius: SUN_DARK.radius, atTarget: true, mult: (SUN_DARK.mult * SUN_DARK.hits) / (SUN_DARK.hits + 1), hits: SUN_DARK.hits + 1, hitGapMs: SUN_DARK.gap, finalStunMs: SUN_DARK.stun, yank: { delayMs: 0, ms: SUN.pull.ms, gap: 0, spread: SUN.pull.spread, center: true }, castMs: SUN_DARK.duration, impactMs: SUN_DARK.at - SUN_DARK.gap },
  ],
  // Hồi Phong phóng ba thanh kiếm xoè ra: đứng gần thì dính cả ba.
  thanhsuong: [
    { slot: 1, skillId: 'hoiphong', cooldownMs: THANH.hoiphong.cooldown, range: 240, shape: 'line', reach: THANH.hoiphong.reach, width: THANH.hoiphong.spreadY, mult: THANH.hoiphong.mult, splashMult: THANH.hoiphong.mult * 0.66, hits: THANH.hoiphong.swords, hitGapMs: 40, slowMs: THANH.hoiphong.slowMs, castMs: THANH.hoiphong.duration, impactMs: THANH.hoiphong.hitAt },
    { slot: 2, skillId: 'kiemtrieu', cooldownMs: THANH.kiemtrieu.cooldown, range: 440, shape: 'line', reach: THANH.kiemtrieu.reach, width: THANH.kiemtrieu.halfY, mult: kiemtrieuMult(0), perStack: THANH.kiemtrieu.multPerSword, needStacks: 5, hits: 2, hitGapMs: THANH.kiemtrieu.backAt - THANH.kiemtrieu.outAt, castMs: THANH.kiemtrieu.duration, impactMs: THANH.kiemtrieu.outAt },
    { slot: 3, skillId: 'vankiem', cooldownMs: RAIN.cooldown, range: RAIN.range, shape: 'circle', radius: RAIN.radius, finalRadius: RAIN.finalRadius, atTarget: true, mult: RAIN.mult, hits: RAIN.hits + 1, hitGapMs: RAIN.every, finalGapMs: RAIN.finalAt - RAIN.firstAt - RAIN.every * (RAIN.hits - 1), finalMult: RAIN.finalMult, finalStunMs: RAIN.stunMs, castMs: RAIN.duration, impactMs: RAIN.firstAt },
  ],
  // Thiên Nhãn của Phó tướng không dừng hình cả sân, để người chơi vẫn điều khiển được tướng chính.
  duongtien: [
    { slot: 1, skillId: 'hoaung', cooldownMs: DUONG.hoaung.cooldown, range: DUONG.hoaung.range, shape: 'circle', radius: DUONG.hoaung.radius, atTarget: true, dash: 440, dashGap: DUONG.hoaung.gap, mult: DUONG.hoaung.mult, stunMs: DUONG.hoaung.stunMs, safeMs: DUONG.hoaung.hitAt + 60, castMs: DUONG.hoaung.duration, impactMs: DUONG.hoaung.hitAt },
    { slot: 2, skillId: 'phachson', cooldownMs: DUONG.phachson.cooldown, range: 380, shape: 'line', reach: DUONG.phachson.reach, width: DUONG.phachson.halfY, mult: DUONG.phachson.mult, hits: 2, hitGapMs: DUONG.phachson.quakeAt - DUONG.phachson.hitAt, finalMult: DUONG.phachson.quakeMult, finalStunMs: DUONG.phachson.stunMs, slowMs: DUONG.phachson.slowMs, castMs: DUONG.phachson.duration, impactMs: DUONG.phachson.hitAt },
    { slot: 3, skillId: 'thiennhan', cooldownMs: EYE.cooldown, range: 460, shape: 'field', radius: EYE.radius, mult: EYE.sweepMult, hits: EYE.sweepHits + 1, hitGapMs: EYE.sweepGap, finalGapMs: EYE.burstAt - EYE.sweepAt - EYE.sweepGap * (EYE.sweepHits - 1), finalMult: EYE.cutMult, finalStunMs: EYE.stunMs, safeMs: EYE.duration, castMs: EYE.duration, impactMs: EYE.sweepAt },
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
const CHASE = KAEL.chase;

/** Kael làm Phó tướng khi đã hóa rồng. Long Bộ Tá Lực và Dã Long Huyết là nội tại, tính ở `formMods` và lúc bị đánh. */
const KAEL_DRAGON_SUB_KIT: readonly AllyKitSkill[] = [
  { slot: 3, skillId: 'longthan', cooldownMs: SKILL_TUNING.longthan.cooldown, range: CHASE.range, shape: 'circle', radius: CHASE.radius, atTarget: true, chase: true, rootMs: CHASE.gap * 2, mult: CHASE.mult, splashMult: CHASE.sideMult, hits: CHASE.hops + 1, hitGapMs: CHASE.gap, finalGapMs: CHASE.burstAt - chaseAt(CHASE.hops - 1), finalMult: CHASE.burst, finalStunMs: CHASE.stun, safeMs: CHASE.burstAt + 60, castMs: CHASE.duration, impactMs: CHASE.from },
  { slot: 1, skillId: 'cuonglong', coolAfter: true, cooldownMs: RAMPAGE.cooldown, range: KAEL.flurry.dragon.think, shape: 'circle', radius: 175, row: 54, lane: true, flyMs: KAEL.flurry.dragon.flyMs, mult: RAMPAGE.mult, crowdBonus: RAMPAGE.crowdBonus, crowdMax: RAMPAGE.crowdMax, hits: RAMPAGE.hits, hitGapMs: RAMPAGE.gap, finalGapMs: RAMPAGE.finalAt - RAMPAGE.firstAt - (RAMPAGE.hits - 2) * RAMPAGE.gap, finalMult: RAMPAGE.finalMult, castMs: RAMPAGE.duration, impactMs: RAMPAGE.firstAt },
];

/** Kael đủ Long Huyết thì gầm một tiếng, xong là thành rồng (`takeForm`). */
const KAEL_WAKE: AllyKitSkill = { slot: 0, skillId: 'longhoa', cooldownMs: 0, range: GUST.range, shape: 'circle', radius: KAEL.roar.radius, mult: KAEL.roar.mult, stunMs: KAEL.roar.stun, pushPx: KAEL.roar.push, safeMs: SKILL_TUNING.longhoa.castTime, castMs: SKILL_TUNING.longhoa.castTime, impactMs: SKILL_TUNING.longhoa.castTime - 10 };
/** Pháp Tướng Quyền theo số nắm đấm tích được, từ `base` tới `max`: mỗi nắm đấm rơi vào một người, nhịp cuối là cú nện, xong là về hình người. */
const KAEL_AVATARS: readonly AllyKitSkill[] = Array.from({ length: AVATAR.max - AVATAR.base + 1 }, (_, i) => {
  const n = AVATAR.base + i;
  const gap = Math.round(AVATAR.rainMs / n);
  const first = AVATAR.rainAt + AVATAR.fallMs;
  return { slot: 4, skillId: 'phaptuongquyen', cooldownMs: 0, range: AVATAR.reach, shape: 'circle', radius: AVATAR.fistRadius, finalRadius: AVATAR.radius, atTarget: true, roam: true, dash: 460, dashGap: 90, slowMs: 400, mult: AVATAR.fistMult, hits: n + 1, hitGapMs: gap, finalGapMs: AVATAR.blastAt - first - gap * (n - 1), finalMult: AVATAR.mult, finalStunMs: AVATAR.stun, finisher: true, safeMs: AVATAR.duration, castMs: AVATAR.duration, impactMs: first };
});
/** Pháp Tướng Quyền của Kael lúc này, theo số nắm đấm đã tích được. */
export const avatarSkill = (f: BloodState): AllyKitSkill => KAEL_AVATARS[avatarFists(f) - AVATAR.base];
/** Chiêu không bị choáng cắt ngang. */
const UNBROKEN: ReadonlySet<string> = new Set(['baoquyen', 'longhoa', 'longthan', 'phaptuongquyen']);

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
  { slot: 3, skillId: 'thucnhat', cooldownMs: ECLIPSE.cooldown, range: 460, shape: 'field', radius: ECLIPSE.radius, mult: ECLIPSE.mult, devour: ECLIPSE.devour, stunMs: ECLIPSE.stunMs, safeMs: ECLIPSE.duration, castMs: ECLIPSE.duration, impactMs: ECLIPSE.burstAt },
  { slot: 2, skillId: 'dison', cooldownMs: PEAK.cooldown, range: PEAK.range, shape: 'circle', radius: PEAK.radius, atTarget: true, mult: PEAK.mult, stunMs: PEAK.stunMs, slowMs: PEAK.slowMs, castMs: PEAK.duration, impactMs: PEAK.hitAt },
  { slot: 1, skillId: 'thienla', cooldownMs: NET.cooldown, range: 460, shape: 'line', reach: NET.range, width: NET.halfY, mult: NET.mult, hits: 2, hitGapMs: NET.landAt - NET.bindAt, finalMult: NET.yankMult, finalStunMs: NET.stunMs, yank: { delayMs: NET.yankAt - NET.bindAt, ms: NET.landAt - NET.yankAt - 20, gap: NET.gap + 30, spread: NET.spread }, castMs: NET.duration, impactMs: NET.bindAt },
];

const SAINT_LEAP = DIEPHAM_TUNING.thanhhu;
const SAINT_FISTS = DIEPHAM_TUNING.quyenlam;
/** Diệp Phàm tự đánh ở Thánh Thể. Sóng quyền Bàng Thiên và chỉ số của dạng này nằm ở config/soloTraits.ts. */
const DIEPHAM_SAINT_KIT: readonly AllyKitSkill[] = [
  { slot: 2, skillId: 'quyenlam', cooldownMs: SAINT_FISTS.cooldown, range: SAINT_FISTS.range, shape: 'circle', radius: SAINT_FISTS.radius, atTarget: true, roam: true, mult: SAINT_FISTS.mult, hits: SAINT_FISTS.fists, hitGapMs: SAINT_FISTS.interval, flyMs: SAINT_FISTS.flyMs, castMs: SAINT_FISTS.firstImpact + SAINT_FISTS.interval * (SAINT_FISTS.fists - 1) + 180, impactMs: SAINT_FISTS.firstImpact },
  { slot: 1, skillId: 'thanhhu', cooldownMs: SAINT_LEAP.cooldown, range: SAINT_LEAP.reach, shape: 'circle', radius: SAINT_LEAP.radius, atTarget: true, dash: SAINT_LEAP.reach, dashGap: 50, mult: SAINT_LEAP.mult, stunMs: SAINT_LEAP.stunMs, safeMs: SAINT_LEAP.landAt + 60, castMs: SAINT_LEAP.duration, impactMs: SAINT_LEAP.landAt },
];

const SWALLOW = SUN.swallow;
const CLASH = SUN.hopnhat;
const NINE = SUN.cuunhat;
const BREAK = SUN.toainhat;
/** Một lần nổ của Giao Thực, cộng thẳng vào đòn vì máy tự đánh không đếm ấn. */
const ERUPT = SUN.giaothuc.mult;
/** La Hầu ăn đủ mặt trời thì nuốt chửng nó trước mọi chiêu khác. Cấp 100 thì nuốt xong là hóa Toàn Thực (`takeForm`). */
const SUN_SWALLOW: AllyKitSkill = { slot: 4, skillId: 'toanthuc', cooldownMs: 0, range: BREAK.radius, shape: 'circle', radius: SWALLOW.radius, mult: SWALLOW.mult, stunMs: SWALLOW.stun, selfHealPct: SWALLOW.heal, safeMs: SWALLOW.duration, castMs: SWALLOW.duration, impactMs: SWALLOW.at };
/**
 * La Hầu tự đánh ở dạng Toàn Thực. Hai nắm đấm ở `swingHits`, Cam Lộ ở `formCap`.
 * Cửu Nhật Quyền: tám nắm đấm nổ thêm hai lần, cú cuối nổ lần thứ ba. Hợp Nhật Quyền: nhịp đầu là lúc ép cả đám vào giữa.
 */
const SUN_TOTAL_KIT: readonly AllyKitSkill[] = [
  { slot: 2, skillId: 'cuunhat', cooldownMs: NINE.cooldown, range: NINE.range, shape: 'circle', radius: NINE.radius, atTarget: true, rootMs: 320, mult: (NINE.mult + (2 * ERUPT) / NINE.fists), hits: NINE.fists + 1, hitGapMs: NINE.gap, finalGapMs: NINE.lastAt - NINE.from - NINE.gap * (NINE.fists - 1), finalMult: (NINE.lastMult + ERUPT), finalStunMs: NINE.stun, castMs: NINE.duration, impactMs: NINE.from },
  { slot: 1, skillId: 'hopnhat', cooldownMs: CLASH.cooldown, range: CLASH.range, shape: 'circle', radius: CLASH.radius, atTarget: true, mult: 0.3, hits: 2, hitGapMs: CLASH.hitAt - CLASH.from, finalMult: (CLASH.mult + ERUPT - 0.3), finalStunMs: CLASH.stun, yank: { delayMs: 0, ms: CLASH.hitAt - CLASH.from - 20, gap: 0, spread: CLASH.spread, center: true }, castMs: CLASH.duration, impactMs: CLASH.from },
];
/** Đập nát mặt trời: chỉ tung khi dạng này sắp hết giờ, xong là về hình người. */
const SUN_BREAK: AllyKitSkill = { slot: 3, skillId: 'toainhat', cooldownMs: 0, range: 2400, shape: 'field', radius: BREAK.radius, mult: BREAK.mult, stunMs: BREAK.stun, selfHealPct: BREAK.heal, castMs: BREAK.duration, impactMs: BREAK.at };
/** Hết giờ mà chưa đập được mặt trời (đang đuổi theo địch ở xa) thì chờ thêm chừng này rồi mới tự về hình người. */
const BREAK_GRACE = 3000;

const FINALS = new Map<AllyKitSkill, AllyKitSkill>();
/** Chiêu ở nhịp đang đánh: nhịp cuối có hệ số hoặc choáng riêng thì thay `mult`, `stunMs`, và không giật thêm lần nữa. */
export function hitSkill(sk: AllyKitSkill, left: number): AllyKitSkill {
  if (left !== 1 || (sk.finalMult === undefined && sk.finalStunMs === undefined)) return sk;
  if (!FINALS.has(sk)) {
    const splashMult = sk.finalSplashMult ?? (sk.finalMult === undefined ? sk.splashMult : undefined);
    FINALS.set(sk, { ...sk, final: true, mult: sk.finalMult ?? sk.mult, splashMult, stunMs: sk.finalStunMs ?? sk.stunMs, radius: sk.finalRadius ?? sk.radius, pushPx: sk.finalPushPx ?? sk.pushPx, roam: sk.finalRadius === undefined && sk.roam, yank: undefined, chase: undefined, sunder: sk.chase });
  }
  return FINALS.get(sk)!;
}

type Spot = { x: number; y: number; alive: boolean };

/** Sân đang đánh, để chiêu của tướng tự đánh trúng đúng những người mà chiêu của thống lĩnh sẽ trúng. */
export interface Ground<T = Spot> {
  /** Sân làng. Thiếu là Đấu trường, nơi sân nhìn nghiêng hơn. */
  field: boolean;
  /** Địch to hơn người thường bao nhiêu thì chiêu với tới sớm hơn bấy nhiêu. */
  bulk?(e: T): number;
}
type Swinger = SoloBody & { range: number };

/**
 * Một lần đánh thường của La Hầu. Hình người: quét cả hàng trước mặt, từ nhật thực một phần trở lên thì thêm lưỡi lửa bay thẳng.
 * Toàn Thực: đủ hai nắm đấm xuyên cả hàng, ai trúng cũng dính đủ hai ấn nên nổ luôn.
 */
function sunSwing<T extends Spot>(form: GiantForm, by: Swinger, primary: T, foes: readonly T[]): { foe: T; mult: number }[] {
  const ahead = (e: T, far: number, halfY: number): boolean => {
    const fwd = (e.x - by.x) * by.facing;
    return fwd > -30 && fwd <= far && Math.abs(e.y - by.y) <= halfY;
  };
  const c = SUN.basic;
  const fists = SUN.songhoa;
  const blade = sunStage(form) >= 1 ? SUN.crescent : null;
  const weigh = isTotal(form)
    ? (foe: T) => (foe === primary ? fists.mult * 2 + ERUPT : ahead(foe, fists.reach, fists.halfY) ? fists.sideMult * 2 + ERUPT : 0)
    : (foe: T) => (foe === primary ? c.mult : ahead(foe, by.range * 1.15, c.halfY) ? c.sideMult : 0) + (blade && ahead(foe, blade.reach, blade.halfY) ? blade.mult : 0);
  return [primary, ...foes.filter((e) => e !== primary && e.alive)].map((foe) => ({ foe, mult: weigh(foe) })).filter((s) => s.mult > 0);
}

/**
 * Một cú đánh thường của tướng tự đánh trúng những ai, nặng bao nhiêu. Gọi đúng một lần mỗi cú: La Hầu ăn thêm mặt trời,
 * Kael tích thêm Long Huyết, các tướng khác thêm tầng nội tại ở đây. Pháp Tướng quét cả hàng trước mặt, cú thứ ba nện sóng quanh đích.
 */
export function swingHits<T extends SoloFoe>(form: SoloForm, by: Swinger, swing: number, primary: T, foes: readonly T[], w: SoloWorld): SoloHit<T>[] {
  if (form.heroId === 'nhatthuc') {
    eat(form, 'basic');
    return sunSwing(form, by, primary, foes);
  }
  if (form.heroId === 'kael') feedBlood(form, 'basic', w.now);
  if (!isGiant(form)) return soloSwing(form, by, swing, primary, foes, w);
  const c = DUONG.hoanhtao;
  const chop = isChop(swing);
  const reach = by.range * DUONG.phaptuong.reach * 1.15;
  const beside = foes.filter((e) => {
    if (e === primary || !e.alive) return false;
    if (chop) return apart(e, primary, w.field) <= c.chop.radius;
    const fwd = (e.x - by.x) * by.facing;
    return fwd > -30 && fwd <= reach && Math.abs(e.y - by.y) <= c.halfY;
  });
  return [{ foe: primary, mult: chop ? c.chop.mult : c.mult }, ...beside.map((foe) => ({ foe, mult: chop ? c.chop.shockMult : c.sweepMult }))];
}

/** Hệ số của đòn lên mục tiêu chính: chiêu kết liễu đánh mạnh hơn khi mục tiêu đã mất nhiều máu. */
export function primaryMult(sk: AllyKitSkill, e: { hp: number; maxHp: number }): number {
  return sk.missingBonus ? sk.mult * (1 + sk.missingBonus * (1 - e.hp / e.maxHp)) : sk.mult;
}

/** Người thứ `i` trong vòng `range` quanh `by`, gần trước xa sau, hết vòng thì quay lại. Chỉ chia cho `most` người gần nhất. */
function inTurn<T extends Spot>(by: { x: number; y: number }, foes: readonly T[], range: number, i: number, g: Ground<T>, most = Infinity): T | undefined {
  const near = foes.filter((e) => e.alive && apart(by, e, g.field) <= range + (g.bulk?.(e) ?? 0)).sort((p, q) => apart(by, p, g.field) - apart(by, q, g.field));
  return near[i % Math.max(1, Math.min(near.length, most))];
}

/** Sân của chiêu 1 dạng rồng, cùng cách đo với thống lĩnh. */
const flurryField = <T extends Spot>(g: Ground<T>): FlurryField<T> => ({ flat: g.field ? 1.25 : 2, bulk: (e) => g.bulk?.(e) ?? 0 });

/** Nhịp thứ `beat` nhắm vào ai: chiêu rải khắp nơi thì mỗi nhịp một người, mưa nắm đấm thì giữ một kẻ tới khi nó gục, chiêu khác thì mãi là mục tiêu chính. */
export function beatPrey<T extends Spot>(sk: AllyKitSkill, by: { x: number; y: number }, primary: T, foes: readonly T[], beat: number, g: Ground<T>): T {
  if (sk.lane) return flurryPrey(by, primary, foes.filter((e) => e.alive), flurryField(g)) ?? primary;
  return (sk.roam && inTurn(by, foes, sk.range, beat, g)) || primary;
}

/** Lúc từng vật của chiêu bay đi, tính từ đầu chiêu. Chiêu không có vật bay thì rỗng. */
export function launchTimes(sk: AllyKitSkill): number[] {
  const { flyMs, hits = 1, hitGapMs = 0, finalGapMs = hitGapMs } = sk;
  if (flyMs === undefined) return [];
  return Array.from({ length: hits }, (_, i) => Math.max(0, sk.impactMs + i * hitGapMs + (i && i === hits - 1 ? finalGapMs - hitGapMs : 0) - flyMs));
}

/**
 * Một nhịp chiêu `sk` của tướng mang dạng `f` trúng những ai, nặng bao nhiêu. Gọi đúng một lần mỗi nhịp, `beat` là nhịp thứ mấy (từ 0).
 * Long Thần Truy Kích gài ám kình ở đây. Nhịp cuối của nó trúng mọi kẻ còn mang ám kình, ở đâu cũng trúng.
 */
export function kitHits<T extends Spot & { hp: number; maxHp: number }>(sk: AllyKitSkill, f: BloodState & GiantForm, by: { x: number; y: number; facing: 1 | -1 }, primary: T, foes: readonly T[], beat: number, g: Ground<T>): { foe: T; mult: number }[] {
  const run = f.chase;
  if (sk.sunder) {
    const marks = [...((run?.marks ?? new Map()) as Map<T, number>)];
    return marks.filter(([e]) => e.alive).map(([foe, n]) => ({ foe, mult: sunderMult(n) * CHASE.crit + (foe === run!.prey ? CHASE.lastMult : 0) }));
  }
  if (sk.chase) {
    // Kẻ đang bị nhắm gục trước khi cú đấm tới thì cú này hụt.
    if (run?.prey !== primary) return [];
    brand(run.marks, primary);
  }
  const hub = beatPrey(sk, by, primary, foes, beat, g);
  const zone = allyKitTargets(sk, by, hub, foes, g, sk.dash ? (f.solo?.dashed ?? 0) : 0);
  const struck = sk.lane ? flurryHits(by, hub, foes.filter((e) => e.alive), (e) => zone.includes(e), flurryField(g)) : zone.map((foe) => ({ foe, share: 1 }));
  const extra = (sk.perStack ?? 0) * (f.solo?.charge ?? 0);
  // Cuồng Long ở Đấu trường chỉ mạnh thêm từ người thứ hai, trên sân làng tính từ người đầu. Kẻ chỉ dính đường bay không tính.
  const full = struck.filter((s) => s.share === 1).length;
  const crowd = 1 + (sk.crowdBonus ?? 0) * Math.max(0, Math.min(sk.crowdMax ?? Infinity, full) - (g.field ? 0 : 1));
  return struck
    .map(({ foe, share }, i) => ({ foe, mult: ((foe === hub ? primaryMult(sk, foe) : (sk.splashMult ?? sk.mult)) + extra) * crowd * share * (sk.falloff ?? 1) ** i }))
    .filter((h) => h.mult > 0);
}

/** Ngôi sao thứ `i` nhắm vào ai. Chiêu đánh mãi một chỗ thì không nhắm ai. */
export const lingerPrey = <T extends Spot>(c: Linger, by: { x: number; y: number }, foes: readonly T[], i: number, g: Ground<T>): T | undefined => (c.roam ? inTurn(by, foes.filter((e) => e.alive), c.roam, i, g, 5) : undefined);

/** Nhịp thứ `i` (từ 0) của phần chiêu còn để lại trên sân trúng những ai. `by`: tướng, `at`: chỗ chiêu đã nhắm, `aimed`: người ngôi sao đang rơi xuống. */
export function lingerHits<T extends Spot>(c: Linger, by: { x: number; y: number }, at: { x: number; y: number }, foes: readonly T[], i: number, g: Ground<T>, aimed?: T): { foe: T; mult: number }[] {
  const live = foes.filter((e) => e.alive);
  if (c.all) return live.map((foe) => ({ foe, mult: c.mult }));
  const prey = aimed?.alive ? aimed : lingerPrey(c, by, live, i, g);
  if (c.roam && !prey) return [];
  const spot = prey ?? at;
  return live.filter((e) => e === prey || apart(spot, e, g.field) <= (c.radius ?? 0) + (g.bulk?.(e) ?? 0)).map((foe) => ({ foe, mult: !prey || foe === prey ? c.mult : (c.splashMult ?? c.mult) }));
}

/** Năng lượng đã tới mức này thì để dành cho chiêu ở ô 4. */
const SAVE_ENERGY = 78;
/** Chiêu để dành chờ con mồi yếu máu thì sau chừng này kể từ lúc hồi xong cũng tung. */
const RIPE_MS = 6000;

/** Chiêu máy tung lúc này: đã hồi, đích vừa tầm và đáng tung. `crowd` đếm địch quanh đó, `ok` là điều kiện riêng của từng sân. */
export function pickSkill(kit: readonly AllyKitSkill[], f: GiantForm, cds: readonly number[], target: { hp: number; maxHp: number }, dist: number, now: number, crowd: () => number, ok: (sk: AllyKitSkill) => boolean): AllyKitSkill | undefined {
  return kit.find((k) => {
    const ready = cds[k.slot] ?? 0;
    if (now < ready || dist > k.range || dist < (k.minRange ?? 0)) return false;
    if (k.needStacks && (f.solo?.stacks ?? 0) < k.needStacks && !(k.orCrowd && crowd() >= k.orCrowd)) return false;
    if (k.ripe && target.hp > target.maxHp * k.ripe && now < ready + RIPE_MS) return false;
    if (k.energy && kit.some((o) => o.slot === 4)) {
      const have = SKILL_TUNING.energy.max - ((cds[4] ?? 0) - now) / charge(1);
      if (have < k.energy || have >= SAVE_ENERGY) return false;
    }
    return ok(k);
  });
}

/** Chiêu kết liễu `sk` hạ được kẻ còn `hp` máu không. `hurt`: một đòn hệ số 1 làm nó mất chừng này. Tính dè dặt, kẻo mất dạng biến hình mà nó vẫn đứng. */
export const finishes = (sk: AllyKitSkill, hurt: number, hp: number): boolean => hurt * (sk.mult * ((sk.hits ?? 1) - 1) + (sk.finalMult ?? sk.mult)) * 0.85 >= hp;

/**
 * Nhịp này có báo cho phần vẽ biết chiêu đã trúng không. Chiêu nhiều nhịp chỉ báo ở nhịp đầu (`left`: còn mấy nhịp, tính cả nhịp này),
 * riêng Long Thần Truy Kích báo lúc ám kình nổ.
 */
export const showsNow = (sk: AllyKitSkill, left: number | undefined): boolean => (sk.chase ? false : sk.sunder || !sk.hits || (left ?? sk.hits) >= sk.hits);

type Fed = SoloForm;

/** Một nhịp chiêu `sk` của tướng tự đánh vừa trúng ai đó, `last` là nhịp cuối: La Hầu ăn thêm mặt trời, Kael tích thêm Long Huyết. */
export function castFed(f: Fed, sk: AllyKitSkill, last: boolean, now: number): void {
  if (f.heroId === 'nhatthuc' && sk.skillId in SUN.feed) eat(f, sk.skillId as Bite);
  if (f.heroId !== 'kael') return;
  if (sk.skillId === 'baoquyen') feedBlood(f, last ? 'blast' : 'storm', now);
  else if (sk.skillId === 'bachliet' || sk.skillId === 'cuonglong') feedBlood(f, 'combo', now);
  else if (sk.skillId === 'thienlong' || sk.skillId === 'longthan') feedBlood(f, 'thienlong', now);
}

/** Tướng tự đánh vừa hạ một kẻ địch: Pháp Tướng kéo dài thêm, La Hầu ăn thêm mặt trời, Kael tích thêm Long Huyết. */
export function killFed(f: Fed, now: number): void {
  if (f.heroId === 'nhatthuc') eat(f, 'kill');
  else if (f.heroId === 'kael') feedBlood(f, 'kill', now);
  else feedGiant(f, now);
}

/** Tướng tự đánh vừa trúng đòn: Kael tích thêm Long Huyết. */
export function hurtFed(f: Fed, now: number): void {
  if (f.heroId === 'kael') feedBlood(f, 'hurt', now);
}

/** Phệ Quang của La Hầu tự đánh: kẻ trúng đòn mờ mắt, máu nó hồi được trong lúc đó chảy bớt sang thân `body` của La Hầu. */
export function dimStrike(heroId: HeroId, level: number, body: CounterMarks & { hp: number; maxHp: number }, foe: CounterMarks, now: number): void {
  if (heroId !== 'nhatthuc' || !hasSkill(heroId, level, 'phequang')) return;
  const stolen = dim(foe, now);
  if (stolen > 0) mend(body, stolen, now);
}

/** Bộ chiêu một Phó tướng phe ta đang dùng lúc `now` (theo tướng, cấp và dạng đang mang), tuyệt chiêu trước. */
export function subKitFor(a: { heroId: HeroId; level: number; dragon?: boolean } & GiantForm, now = 0): AllyKitSkill[] {
  if (a.heroId === 'megumi') return MEGUMI_SUB_KIT.filter((s) => hasSkill('megumi', a.level, s.skillId));
  if (a.heroId === 'kael' && a.dragon) return [avatarSkill(a), ...KAEL_DRAGON_SUB_KIT];
  if (a.heroId === 'kael' && isBloodFull(a) && hasSkill('kael', a.level, 'longhoa')) return [KAEL_WAKE];
  if (isTotal(a)) return a.giantUntil! - now < SUN.form.breakUnder ? [SUN_BREAK] : [...SUN_TOTAL_KIT];
  if (isGiant(a)) return [...DUONG_GIANT_SUB_KIT];
  if (a.heroId === 'diepham' && isSaint(a, now)) return [...DIEPHAM_SAINT_KIT];
  if (a.heroId === 'nhatthuc' && isFull(a)) return [SUN_SWALLOW];
  return allyKitFor(a.heroId, a.level);
}

/**
 * Tướng tự đánh vừa xong chiêu `cast`: Kael thành rồng sau tiếng gầm và về hình người sau Pháp Tướng Quyền, Diệp Phàm vào Thánh Thể,
 * Dương Tiễn cấp 100 hóa Pháp Tướng sau Khai Thiên Nhãn, La Hầu cấp 100 hóa Toàn Thực sau khi nuốt mặt trời và về hình người sau khi đập nát nó.
 */
export function takeForm(a: { dragon?: boolean } & GiantForm, level: number, cast: AllyKitSkill | null | undefined, cds: number[] | undefined, time: number): void {
  if (cast === KAEL_WAKE) {
    wakeDragon(a, time);
    if (cds) cds.splice(1, 4, time, time, time, time + KAEL.lockMs);
  } else if (cast?.skillId === 'phaptuongquyen') {
    sleepDragon(a);
    if (cds) cds[4] = time + AVATAR.rest;
  } else if (cast?.skillId === 'thiennhan' && hasSkill('duongtien', level, 'phaptuong')) {
    growGiant(a, 'duongtien', time);
    if (cds) cds.splice(1, 3, time, time, time + DUONG.phaptuong.ultAfter);
  } else if (cast === SUN_SWALLOW) {
    a.eaten = 0;
    if (!hasSkill('nhatthuc', level, 'toanthuc')) return;
    growGiant(a, 'nhatthuc', time);
    if (cds) cds.splice(1, 3, time, time, time);
  } else if (cast === SUN_BREAK) endGiant(a, time, cds);
  else if (cast?.skillId === 'hienhoa') {
    (a.solo ??= freshSolo()).saintUntil = time + SAINT_MS;
    if (cds) cds.splice(1, 2, time, time);
  }
}

function endGiant(a: GiantForm, time: number, cds?: number[]): void {
  const rest = a.giantOf === 'nhatthuc' ? BREAK.rest : DUONG.phaptuong.rest;
  shrinkGiant(a, time);
  if (cds) cds[3] = Math.max(cds[3], time + rest);
}

/**
 * Gọi mỗi nhịp: giữ dạng biến hình của tướng tự đánh, trả về lúc này có bị khống chế được không (true là không).
 * Dạng khổng lồ hết giờ thì ra nốt động tác đang dở (`cast`, tới `busyUntil`) rồi mới về hình người. Dạng rồng của Kael không có giờ.
 */
export function keepForm(a: { dragon?: boolean } & GiantForm, time: number, busyUntil: number, cast?: AllyKitSkill | null, cds?: number[]): boolean {
  if (a.giantUntil === undefined) return !!cast && time < busyUntil && UNBROKEN.has(cast.skillId);
  if (time < a.giantUntil + (isTotal(a) ? BREAK_GRACE : 0) || time < busyUntil) return true;
  endGiant(a, time, cds);
  return false;
}

/** Hệ số chỉ số của tướng tự đánh lúc `now`: theo nội tại ở hình người, theo Long Hóa và Dã Long Huyết khi là rồng, theo nội tại của từng dạng khi khổng lồ. */
export function formMods(a: { heroId?: HeroId; dragon?: boolean; hp: number; maxHp: number } & GiantForm, now: number): {
  atk: number;
  def: number;
  aspd: number;
  move: number;
  range: number;
  lifesteal: number;
} {
  if (isTotal(a)) return { atk: 1 + SUN.form.dmg, def: 1, aspd: 1 + SUN.form.aspd, move: 1, range: SUN.form.reach, lifesteal: 0 };
  if (isGiant(a)) {
    const g = DUONG.phaptuong;
    const p = giantPower(a, now);
    // Giảm sát thương quy ra giáp: ở cấp 100 giáp gấp bấy nhiêu lần cho mức giảm gần bằng tướng chính.
    return { atk: p.dmg, def: 1 / (1 - DUONG.vanphap.cut), aspd: 1 + g.aspd, move: 1, range: g.reach, lifesteal: p.lifesteal };
  }
  if (!a.dragon) {
    const n = soloMods(a, now);
    return { atk: 1 + n.atk, def: 1 + n.def, aspd: 1 + n.aspd, move: n.move, range: n.range, lifesteal: 0 };
  }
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
  };
}

/** Phần còn lại của một đòn đã tính giáp, lên tướng tự đánh mang dạng `f` có thân `u`: trần mỗi đòn của Pháp Tướng, Cam Lộ của Toàn Thực (ăn vào thời gian của `f`). */
export const formCap = (f: GiantForm, u: CounterMarks & { hp: number; maxHp: number }, dmg: number, now: number): number => undying(f, u.hp, u.maxHp, giantCap(f, u.maxHp, dmg), now, wardLeft(u, now));

/** Sát thương còn lại sau phòng thủ của một tướng tự đánh, theo dạng đang mang lúc `now`. */
export function formHurt(a: CounterMarks & { heroId?: HeroId; dragon?: boolean; hp: number; maxHp: number; def: number } & GiantForm, raw: number, now: number): number {
  return formCap(a, a, Math.max(1, Math.round((raw * 100) / (100 + a.def * formMods(a, now).def))), now);
}

/** Tên chiêu, kể cả chiêu của dạng rồng, dạng khổng lồ và Thánh Thể. */
export function allyKitSkillName(heroId: HeroId, skillId: string): string {
  return [...HEROES[heroId].skills, ...KAEL_DRAGON_SKILLS, ...DIEPHAM_SAINT_SKILLS, ...(GIANT_SKILLS[heroId] ?? [])].find((s) => s.id === skillId)?.name ?? skillId;
}

/** Khoảng nghỉ tối thiểu giữa hai chiêu của cùng một Phó tướng, để không xả hết chiêu một lúc. */
export const ALLY_SKILL_GAP_MS = 500;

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
  g: Ground<T>,
  dashed: number,
): T[] {
  const live = foes.filter((e) => e.alive);
  const slack = g.field ? (sk.slack ?? 0) : 0;
  const bulk = (e: T): number => g.bulk?.(e) ?? 0;
  if (sk.shape === 'chain') {
    return [...live].sort((p, q) => Math.hypot(p.x - primary.x, p.y - primary.y) - Math.hypot(q.x - primary.x, q.y - primary.y)).slice(0, sk.chain ?? 3);
  }
  if (sk.solo && !g.field) return live.filter((e) => e === primary);
  if (sk.shape === 'line') {
    // Đường lướt tính từ chỗ bắt đầu lao, như của thống lĩnh.
    const reach = (sk.reach ?? 300) - dashed;
    const far = sk.width ?? 100;
    const near = sk.nearWidth ?? far;
    return live.filter((e) => {
      const fwd = (e.x - a.x) * a.facing;
      const half = near + (far - near) * Math.max(0, Math.min(1, fwd / reach));
      return (fwd >= -25 && fwd <= reach + bulk(e) && Math.abs(e.y - a.y) <= half + slack) || (dashed > 0 && e === primary);
    });
  }
  const hub = sk.atTarget ? primary : a;
  return live.filter((e) => apart(hub, e, g.field) <= (sk.radius ?? 180) + slack + bulk(e) && (g.field || !sk.row || Math.abs(e.y - hub.y) <= sk.row));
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
