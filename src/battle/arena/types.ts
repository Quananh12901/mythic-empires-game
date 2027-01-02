/** Kiểu dữ liệu, hằng số và hàm nhỏ dùng chung cho Đấu trường (BattleSim và các module trong battle/arena). */
import { type HeroId } from '../../config/heroes';
import { type ShikigamiId } from '../../config/megumi';
import { type AdaptState } from '../../systems/shikigami';
import { type AllyKitSkill, type AllyKitSlot, type KitCue } from '../../config/allyKit';
import { type TeamMemberSpec } from '../../config/teamSynergy';
import { type Hand, type HitKind } from '../../heroes/combo';
import { type CounterMarks } from '../../config/counters';
import type { ItemId } from '../../config/equipment';
import { type ItemSpec } from '../../systems/itemSquad';
import { type CloudPlan } from '../../heroes/wukongArt';
import { type TerrainId } from '../../config/terrain';
import { type ForestSkillId, type ForestUnitId } from '../../config/forest';
import type { BossSkillId } from '../../config/bosses';
import type { OneLookId } from '../../config/heroArt';
import type { GiantForm, GiantId } from '../../config/giant';
import type { BossEvent, BossProp, BossState, HexState } from './bosses/types';


/** Bộ chiêu của một tướng dùng 3 kỹ năng bấm. */
export interface TriSkillKit {
  /** Mã 3 kỹ năng bấm, theo thứ tự phím 1, 2, 3. */
  ids: [string, string, string];
  /** Năng lượng chiêu 3 trừ một lần. */
  skill3Cost: number;
  basic(h: Unit, target: Unit): void;
  skill1(): void;
  skill2(): void;
  skill3(): void;
}

/** Mã kỹ năng dùng khi tướng không thuộc nhóm 3 chiêu (giữ như trước: bộ của Chú Cuội). */
export const TRI_FALLBACK = { ids: ['nguyetanh', 'tramcanhda', 'caydalentrang'] as [string, string, string] };

export const STEP_MS = 10;
export const MAX_FRAME_MS = 250;
export const ARENA = { width: 1200, height: 640, floorTop: 330, floorBottom: 600, dropMaxX: 480 };

/** Động tác của các tướng một bộ tranh: <mã tướng>Basic, <mã tướng>Skill1..3. Đòn trúng dùng chung tên này. */
export type OneLookAct = `${OneLookId}${'Basic' | 'Skill1' | 'Skill2' | 'Skill3'}`;
/** Động tác ở dạng khổng lồ (config/giant.ts). Đuôi tên giống hình người để các chỗ hỏi "đang ra chiêu mấy" nhận ra luôn. */
export type GiantAct = `${GiantId}Giant${'Basic' | 'Skill1' | 'Skill2' | 'Skill3'}`;

export type Team = 'hero' | 'enemy';
export type ActionKind =
  | 'basic'
  | 'combo'
  | 'ultimate'
  | 'transform'
  | 'enemyPunch'
  | 'staff'
  | 'cloud'
  | 'spin'
  | 'clone'
  | 'havoc'
  | 'enemySkill'
  /** Boss Đấu trường ra chiêu (battle/arena/bosses). */
  | 'bossMove'
  | 'spawn'
  | 'lubuBasic'
  | 'lubuSkill1'
  | 'lubuSkill2'
  | 'lubuSkill3'
  | 'chucuoiBasic'
  | 'chucuoiSkill1'
  | 'chucuoiSkill2'
  | 'chucuoiSkill3'
  | 'diephamBasic'
  | 'diephamSkill1'
  | 'diephamSkill2'
  | 'diephamSkill3'
  | 'diephamStomp'
  | 'diephamFists'
  | 'diephamRevert'
  | 'vanlongBasic'
  | 'vanlongSkill1'
  | 'vanlongSkill2'
  | 'vanlongSkill3'
  | 'megumiBasic'
  | 'megumiSkill1'
  | 'megumiSkill2'
  | 'megumiSkill3'
  | 'megumiChannel'
  | OneLookAct
  | GiantAct
  /** Pháp Tướng: cú đánh thường thứ ba bổ từ trên xuống. */
  | 'duongtienGiantChop'
  /** La Hầu nuốt chửng mặt trời. */
  | 'nhatthucSwallow'
  | 'shikiSpawn'
  | 'shikiAttack'
  | 'shikiSpecial'
  | 'shikiPunch'
  /** Ba chiêu của Mahoraga, mỗi chiêu một hoạt ảnh riêng: lao húc, nhảy dậm đất, gồng bánh xe rồi đấm. */
  | 'mahoRush'
  | 'mahoSlam'
  | 'mahoJudge'
  | 'shikiFlurry'
  | 'dragonRampage'
  /** Kael: Bão Quyền ở hình người, Long Thần Truy Kích của dạng rồng, Pháp Tướng Quyền khép lại dạng rồng. */
  | 'storm'
  | 'dragonChase'
  | 'dragonAvatar';
/** Loại đòn của Ngộ Không. */
export type WukongHitKind = 'staff' | 'cloud' | 'spin' | 'slam' | 'havoc';
/** Loại đòn của Lữ Bố và Chú Cuội. */
export type SheetHeroHitKind =
  | 'lubuBasic'
  | 'lubuSkill1'
  | 'lubuSkill2'
  | 'lubuBurn'
  | 'lubuSkill3'
  | 'chucuoiBasic'
  | 'chucuoiSkill1'
  | 'chucuoiSkill2'
  | 'chucuoiSkill3'
  | 'moonDot'
  | 'diephamBasic'
  | 'diephamHeavy'
  | 'diephamSkill1'
  | 'diephamSkill2'
  | 'diephamFinal'
  | 'diephamSkill3'
  | 'diephamSplash'
  | 'diephamStomp'
  | 'diephamFist'
  | 'vanlongBasic'
  | 'vanlongVortex'
  | 'vanlongBolt'
  | 'vanlongStorm'
  | 'megumiOrb'
  | 'shikiBite'
  | 'shikiBleed'
  | 'shikiBolt'
  | 'shikiStomp'
  | 'shikiHit'
  | 'shikiTongue'
  | 'shikiWave'
  | 'shikiWater'
  | 'mahoragaPunch'
  | 'mahoragaFlurry'
  | 'mahoragaRush'
  | 'mahoragaSlam'
  | 'mahoragaJudgement'
  | OneLookAct
  /** Ngưu Ma Vương: đòn lan của cú quét, đòn dội lại, cú côn nứt đất. */
  | 'nguumavuongCleave'
  | 'nguumavuongThorn'
  | 'nguumavuongQuake'
  /** Gia Cát Lượng: nhịp sát thương của Bát Trận Đồ, sao rơi của Thất Tinh Đăng. */
  | 'giacatluongTrap'
  | 'giacatluongStar'
  /** Hằng Nga: bụi thuốc lúc thỏ giã cối. */
  | 'hangngaDust'
  /** Thanh Sương: kiếm bay theo, kiếm xuyên hàng, mưa kiếm. */
  | 'thanhsuongTwin'
  | 'thanhsuongPierce'
  | 'thanhsuongRain'
  /** Dương Tiễn: mũi đao xuyên ra sau, đất nứt bùng lên, nhát chém của Thiên Nhãn, tia mắt thứ ba. */
  | 'duongtienPierce'
  | 'duongtienQuake'
  | 'duongtienCut'
  | 'duongtienRay'
  /** Dạng Pháp Tướng: kẻ đứng cạnh trúng nhát quét, cú bổ, sóng của cú bổ, lúc xích giật về, lúc bị nuốt. */
  | GiantAct
  | 'duongtienSweep'
  | 'duongtienChop'
  | 'duongtienShock'
  | 'duongtienYank'
  | 'duongtienDevour'
  /** La Hầu: kẻ đứng cạnh trúng nhát quét, lưỡi lửa bay, mặt trời bay về, vòng lửa quanh người, nuốt mặt trời, Nhật Giáp nổ, Giao Thực nổ. */
  | `nhatthuc${'Sweep' | 'Crescent' | 'Trail' | 'Halo' | 'Swallow' | 'Shell' | 'Erupt'}`;
/** Các nhịp riêng trong chiêu của tướng mà phần vẽ cần biết đúng lúc, đúng chỗ (móc `cue` trong vfx.ts của tướng). */
export type HeroCueKind =
  /** Ngưu Ma Vương dậm nứt đất. */
  | 'quake'
  /** Nhai Tí: một nhát lướt của Liên Ảnh Trảm, tan vào bóng (Ẩn Nanh), khắc Thù Ấn lên kẻ vừa đánh mình. */
  | 'hop'
  | 'veil'
  | 'grudge'
  /** Gia Cát Lượng: trận đồ mở, đèn thắp lên, một ngọn tắt (`ms` là 1 khi đèn vừa đỡ đòn chí tử), sao bắt đầu rơi, Không Thành Kế. */
  | 'trap'
  | 'lamps'
  | 'lampOut'
  | 'star'
  | 'hush'
  /** Hằng Nga: một người vừa được chữa, vừa được phủ khiên. */
  | 'mend'
  | 'veilWard'
  /** Thanh Sương: số kiếm thả ra trong Kiếm Triều, hàng kiếm xuyên khi Kiếm Ý đầy. */
  | 'swarm'
  | 'pierce'
  /** Dương Tiễn: tia mắt thứ ba, Bát Cửu Huyền Công bật, hóa Pháp Tướng (`n` là 1) hoặc trở về hình người (`n` là 0). */
  | 'ray'
  | 'mystic'
  | 'giant'
  /** Pháp Tướng: xích khóa một người (`n` là mã người đó, `ms` tới lúc giật về xong), núi bay tới chỗ rơi (`n` bán kính), Phong Thần Bảng ghi tên kẻ vừa gục. */
  | 'chain'
  | 'mountain'
  | 'enroll'
  /** Vạn Pháp Bất Xâm vừa chặn bớt một đòn quá nặng. */
  | 'ward'
  /** La Hầu: nhật thực sang nấc mới (`n`), lưỡi lửa bay đi, mặt trời bay về, bắt đầu nuốt (`ms` tới lúc nổ), Nhật Giáp nổ (`n` bán kính). Toàn Thực dùng chung `giant`. */
  | 'eclipse'
  | 'crescent'
  | 'trail'
  | 'swallow'
  | 'shell'
  /** Toàn Thực: một nắm đấm lửa bay đi (`n` là 0 tay vàng, 1 tay đen; Diệp Phàm: nắm đấm trời thứ `n`), Giao Thực nổ trên một kẻ (`n` bán kính lan), Cam Lộ vừa đổi thời gian lấy mạng. */
  | 'fist'
  | 'erupt'
  | 'nectar'
  /** Chiêu 1 của Kael: trượt tới cho vừa tầm đấm trong `ms`. Mưa nắm đấm của dạng rồng báo bằng `fist`, `n` là cú thứ mấy từ 0. */
  | 'surge'
  /** Bão Quyền: lướt một nhịp (`n` số thứ tự, `ms` thời gian lướt), đứng lấy đà (`ms` tới cú đấm nổ). */
  | 'gust'
  | 'gather'
  /** Pháp Tướng Quyền: nhảy lên (`n` số nắm đấm), ném một nắm đấm lửa (`n` chẵn tay trái, lẻ tay phải), pháp tướng nhập vào Kael. */
  | 'rise'
  | 'meteor'
  | 'merge'
  /** Cú đấm cuối nổ (`n` bán kính), của cả hai chiêu trên. */
  | 'burst'
  /**
   * Long Thần Truy Kích: chạy một chặng (`n` số thứ tự trong `CHASE_LEGS`, `ms` thời gian chạy), vết ám kình cháy trên một kẻ (`n` là mã kẻ đó,
   * `ms` tới lúc nổ), ám kình nổ (`n` số vết, `ms` là thứ tự của kẻ này trong loạt nổ, từ 0).
   */
  | 'chase'
  | 'brand'
  | 'sunder';
/** Hiệu ứng chiêu của thức thần (để cảnh vẽ). */
export type ShikiFxKind = 'howl' | 'tongue' | 'wave' | 'chain' | 'stomp' | 'water' | 'heal' | 'rush' | 'slam' | 'judgement' | 'charge';
/**
 * Loại đòn riêng của Kael. Hình người: tám cú lướt và cú đấm nổ của Bão Quyền. Dạng rồng: cú thứ tư nặng, loạn vũ, phản đòn Tá Lực,
 * các cú đấm của Long Thần Truy Kích và lúc ám kình nổ, tiếng gầm lúc hóa rồng, nắm đấm lửa và cú nện cuối của Pháp Tướng Quyền.
 */
export type KaelHitKind = 'storm' | 'stormLast' | `dragon${'Upper' | 'Rampage' | 'Counter' | 'Chase' | 'Burst' | 'Roar' | 'Meteor' | 'Avatar'}`;
export type AnyHitKind = HitKind | 'riposte' | 'enemy' | 'ultimate' | 'item' | WukongHitKind | SheetHeroHitKind | KaelHitKind;
/** Nhịp hiển thị của dạng rồng: vào và ra khỏi Cuồng Bạo. */
export type DragonFxKind = 'frenzyOn' | 'frenzyOff';

export interface CloudMove {
  plan: CloudPlan;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

export interface DashMove {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  startOffset: number;
  endOffset: number;
  /** Lùi lấy đà bao nhiêu px (ngược hướng lao) trước startOffset rồi mới lao tới. */
  windBack?: number;
}

export interface UnitAction {
  kind: ActionKind;
  start: number;
  end: number;
  token: number;
  targetId?: number;
  hand?: Hand;
  /** Cân Đẩu Vân: quãng bay. */
  cloud?: CloudMove;
  /** Đột kích / lướt / nhảy giáng đòn của Lữ Bố & Chú Cuội. */
  dash?: DashMove;
  /** Kỹ năng của boss đang tung (Trí Chiến). */
  skill?: ForestSkillId;
  /** Chiêu của boss Đấu trường. */
  move?: BossSkillId;
  /** Cú thứ tư của đòn đánh thường dạng rồng: cú đấm thẳng nặng (Bá Long Trảo Quyền). */
  variant?: 'upper';
}

export interface Unit extends CounterMarks, GiantForm {
  id: number;
  team: Team;
  name: string;
  /** Kiểu hiển thị: 'kael' hoặc kiểu đối thủ. */
  look: string;
  x: number;
  y: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  range: number;
  moveSpeed: number;
  attackInterval: number;
  /** Cỡ hiển thị (1 bình thường, 1.8 khi Long Hóa). */
  scale: number;
  alive: boolean;
  moving: boolean;
  /** Mốc bắt đầu di chuyển hoặc đứng yên gần nhất, dùng cho nhịp chạy. */
  moveSince: number;
  action: UnitAction | null;
  nextAttack: number;
  hurtAt: number;
  // chỉ tướng
  level: number;
  energy: number;
  shield: number;
  shieldUntil: number;
  passiveStacks: number;
  /** Lữ Bố, nội tại Sát Thần Chiến Ý: số tầng công cộng dồn từ lần hạ địch. */
  killStacks: number;
  /** Chú Cuội: đòn đánh thường đầu tiên trước mốc này (sau Nguyệt Ảnh Lướt) mạnh hơn. */
  empoweredUntil: number;
  /** Diệp Phàm: còn được lướt Hành Tự Bí lần hai trước mốc này; `dashCdEnd` là lúc hồi chiêu đầy đủ kết thúc. */
  dashRecastUntil: number;
  dashCdEnd: number;
  /** Kael đang là rồng, tới khi tung Pháp Tướng Quyền, gục hoặc hết trận. */
  dragon: boolean;
  nextHand: Hand;
  /** dragon: lúc bấm được nút thứ ba của Kael (Bão Quyền hoặc Pháp Tướng Quyền). */
  cooldowns: {
    combo: number;
    shield: number;
    ultimate: number;
    cloud: number;
    spin: number;
    dragon: number;
    skill1: number;
    skill2: number;
  };
  dealt: number;
  hitsLanded: number;
  /** Phân thân: mã của bản thể. */
  ownerId: number | null;
  /** Không bị nhắm tới (phân thân). */
  untargetable: boolean;
  /** Phân thân biến mất lúc này. */
  expireAt: number;
  /** Né mọi đòn trong khoảng này (Thất Thập Nhị Biến, Đại Náo Thiên Cung, nhảy giáng thế, thăng thiên). */
  dodgeFrom: number;
  dodgeUntil: number;
  /** Bị trói chân tới lúc này (Địa Căn Trói Buộc): vẫn đánh được nhưng không di chuyển. */
  rootedUntil: number;
  /** Bị choáng tới lúc này (Ma Thần Giáng Thế): không di chuyển và không ra đòn. */
  stunnedUntil: number;
  /** Đang bị thiêu đốt tới lúc này (Bá Vương Trảm). */
  burnUntil: number;
  /** Đang ướt tới lúc này (Thần Long Chi Uy của Vân Long): sét đánh trúng mạnh hơn. */
  wetUntil: number;
  /** Vân Long: số tầng sấm trong ngọc rồng (Long Châu Lôi Kích). */
  pearl: number;
  /** Đang bị làm chậm tới lúc này (Trảm Cành Đa). */
  slowedUntil: number;
  /** Tăng tốc độ di chuyển tới lúc này (Nguyệt Ảnh Lướt). */
  hasteUntil: number;
  /** Đếm đòn đánh thường (Hơi Thở Cây Đa, chuỗi 3 đấm của Diệp Phàm). */
  basicSwings: number;
  /** Diệp Phàm: dạng Hoang Cổ Thánh Thể Hiển Hóa còn tới lúc này. */
  /** Diệp Phàm đang ở dạng Thánh Thể (công tắc, không có hạn giờ). */
  saint: boolean;
  /** Diệp Phàm: đã dùng Kim Huyết Bất Diệt trong trận này. */
  reviveUsed: boolean;
  /** Kỹ năng boss: mốc dùng lại được của từng kỹ năng, và mốc sớm nhất cho kỹ năng kế tiếp. */
  skillReady: Record<string, number>;
  nextSkill: number;
  /** Dã Long Huyết: đang Cuồng Bạo (rồng, máu dưới ngưỡng). */
  frenzy: boolean;
  /** Lính địch (Viễn chinh): mã loại lính trong TROOP_DEFS. null với mọi đơn vị khác. */
  troopKind: number | null;
  /** Thức thần của Megumi (hoặc boss Ải Thu Phục): mã thức thần. null với mọi đơn vị khác. */
  shiki: ShikigamiId | null;
  /** Thích Nghi (Mahoraga): số lần mỗi chiêu đã trúng. */
  adapt: AdaptState | null;
  /** Mahoraga: số lần bị Long Bộ Tá Lực gạt đòn (thích nghi dần, xem MEGUMI_TUNING.parryAdapt). */
  parryAdapt?: number;
  /** Chảy máu (Ngọc Khuyển): tới lúc này, nhịp kế tiếp, đơn vị gây ra. */
  bleedUntil: number;
  bleedNext: number;
  bleedBy: number;
  /** Đánh nhanh hơn tới lúc này (Hiệu Lệnh Bóng, tiếng tru của Ngọc Khuyển). */
  buffUntil: number;
  /** Trấn Bóng của Megumi: thức thần được cường hóa tới mốc này. */
  empowerUntil: number;
  /** Quái do boss gọi ra: mã của boss. */
  calledBy?: number;
  /** Boss Đấu trường: giai đoạn, thanh Thế, nội tại. Trí Chiến không có. */
  boss?: BossState;
  /** Vật boss dựng trên sân (Tâm Rễ, Bình Linh Hồn): đứng yên, không đánh, không tính là địch còn lại. */
  prop?: BossProp;
  /** Tầng lạnh và ấn nguyền do boss gây ra. */
  hex?: HexState;
  /** Gia Cát Lượng: số ngọn đèn Thất Tinh còn cháy. */
  lamps?: number;
}

export type BattleEvent =
  | BossEvent
  /** Nhịp riêng trong chiêu của tướng (`HeroCueKind`). `n`: số thứ tự hoặc số còn lại, `ms`: thời gian của nhịp. */
  | { type: 'heroCue'; t: number; unit: number; heroId: HeroId; cue: HeroCueKind; x: number; y: number; toX: number; toY: number; n: number; ms: number }
  | { type: 'guard'; t: number; unit: number; attacker: number; perfect: boolean }
  | { type: 'hit'; t: number; attacker: number; target: number; damage: number; absorbed: number; heal: number; kind: AnyHitKind; hand?: Hand; index?: number; killed: boolean; crit?: boolean }
  /** `miss`: kẻ đánh đang mờ mắt nên đánh trượt. */
  | { type: 'dodge'; t: number; unit: number; attacker: number; parry?: boolean; miss?: boolean }
  /** Kael dạng rồng vào hoặc ra khỏi Cuồng Bạo. */
  | { type: 'dragonFx'; t: number; unit: number; fx: DragonFxKind }
  /** Huyết Mạch Long Đế vừa đủ tầng (Long Huyết bùng phát). */
  | { type: 'bloodline'; t: number; unit: number }
  | { type: 'clone'; t: number; unit: number; owner: number; on: boolean }
  | { type: 'whiff'; t: number; attacker: number; kind: HitKind; index?: number }
  | { type: 'action'; t: number; unit: number; action: ActionKind; hand?: Hand }
  | { type: 'cancel'; t: number; unit: number; action: ActionKind; dropped: number }
  | { type: 'shield'; t: number; unit: number; amount: number; on: boolean }
  | { type: 'transform'; t: number; unit: number; on: boolean }
  | { type: 'heroSkill'; t: number; unit: number; heroId: HeroId; slot: 1 | 2 | 3 | 4; x: number; y: number; toX: number; toY: number; facing: 1 | -1; /** Chiêu của dạng Pháp Tướng. */ form?: boolean }
  /** `unit`: tướng tạo lãnh địa (thiếu ở bản cũ thì là tướng người chơi). */
  | { type: 'moonDomain'; t: number; on: boolean; duration: number; unit?: number }
  | { type: 'heroHeal'; t: number; unit: number; amount: number }
  /** Diệp Phàm bật hoặc tắt dạng Thánh Thể (công tắc như Long Hóa). */
  | { type: 'saint'; t: number; unit: number; on: boolean }
  /** Chiêu dạng Thánh Thể của Diệp Phàm: sóng đấm, hố vàng, nắm đấm vàng rơi. */
  | { type: 'saintFx'; t: number; unit: number; fx: 'wave' | 'leap' | 'crater' | 'call' | 'fist'; x: number; y: number; toX: number; facing: 1 | -1; delay: number }
  /** Kim Huyết Bất Diệt: tướng gục rồi đứng dậy. */
  | { type: 'revive'; t: number; unit: number; hp: number }
  | { type: 'death'; t: number; unit: number }
  /** Thức thần ra sân (`on`) hoặc rời sân không chết (thu về, nhường ô). */
  | { type: 'shiki'; t: number; unit: number; owner: number; shiki: ShikigamiId; on: boolean }
  | { type: 'shikiFx'; t: number; unit: number; shiki: ShikigamiId; fx: ShikiFxKind; points: { x: number; y: number }[] }
  /** Cầu bóng của Megumi bay từ (x, y) tới (toX, toY) trong `travel` ms. */
  | { type: 'orb'; t: number; unit: number; x: number; y: number; toX: number; toY: number; travel: number }
  /** Kế Thừa: số tầng mới sau khi một thức thần ngã xuống. */
  | { type: 'totality'; t: number; unit: number; stacks: number }
  /** Người chơi bắt đầu (`on`) hoặc thôi điều khiển Mahoraga. */
  | { type: 'pilot'; t: number; unit: number; on: boolean }
  /** Thích Nghi: bánh xe Mahoraga xoay một nấc với chiêu `key`. */
  | { type: 'adapt'; t: number; unit: number; key: string; level: number; parry?: boolean }
  | { type: 'enemySkill'; t: number; unit: number; skill: ForestSkillId; targetId?: number }
  | { type: 'enemySkillHit'; t: number; unit: number; skill: ForestSkillId; points: { x: number; y: number }[]; tick: number }
  /** Quái đánh xa phóng đạn từ (x, y) tới (toX, toY) trong `travel` ms. */
  | { type: 'enemyShot'; t: number; unit: number; x: number; y: number; toX: number; toY: number; travel: number }
  | { type: 'wave'; t: number; wave: number; total: number }
  /** Trang bị đặc biệt của tướng `owner` vừa dùng từ (x, y) lên các mục tiêu (sát thương, máu hồi hoặc khiên). */
  | { type: 'item'; t: number; item: ItemId; owner: HeroId; x: number; y: number; targets: { id: number; x: number; y: number; amount: number }[] }
  /** Địa thế vừa tác động: các vòng và những người trúng (`amount` âm là hồi máu). */
  | { type: 'terrain'; t: number; terrain: TerrainId; points: { x: number; y: number }[]; hits: { x: number; y: number; amount: number; team: Team }[] }
  /** Trí Chiến: tụ lực, giáng Trí Lực Nhất Kích, Khiên Tri Thức đỡ đòn, boss hồi máu. */
  | { type: 'wits'; t: number; fx: 'charge' | 'strike' | 'shield' | 'heal'; unit: number; target: number; amount: number }
  | { type: 'end'; t: number; result: BattleResult };

export interface BattleResult {
  outcome: 'victory' | 'defeat' | 'timeout' | 'aborted';
  time: number;
  damage: number;
  hits: number;
  maxComboHits: number;
  enemiesDefeated: number;
}

export interface TroopUnit {
  id: number;
  kind: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  /** Chỉ số riêng theo cấp lính, không lấy từ tướng. */
  level: number;
  atk: number;
  def: number;
  heal: number;
  born: number;
  next: number;
  impact: number;
  actionStart: number;
  actionEnd: number;
  target: number;
  aimX: number;
  aimY: number;
  moving: boolean;
  facing: 1 | -1;
  hurtAt: number;
  blockAt: number;
}

export type TroopVisualEvent =
  | { type: 'summon'; t: number; troopId: number; kind: number; x: number; y: number }
  | { type: 'impact'; t: number; troopId: number; kind: number; fromX: number; fromY: number; x: number; y: number; facing: 1 | -1; hitPositions: { x: number; y: number }[] }
  | { type: 'heal'; t: number; troopId: number; fromX: number; fromY: number; x: number; y: number; amount: number }
  | { type: 'block'; t: number; troopId: number; kind: number; x: number; y: number; blocked: number; died: boolean }
  | { type: 'dissolve'; t: number; troopId: number; kind: number; x: number; y: number; facing: 1 | -1 };

/** Phó tướng (ô 2–5 đội hình) trực tiếp xuất chiến cùng Chủ tướng trong Đấu trường. */
export interface AllyHeroUnit extends CounterMarks, GiantForm {
  id: number;
  heroId: HeroId;
  level: number;
  x: number;
  y: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  range: number;
  moveSpeed: number;
  attackInterval: number;
  alive: boolean;
  moving: boolean;
  actionKind: 'basic' | 'assist' | 'skill1' | 'skill2' | 'skill3' | null;
  actionStart: number;
  actionEnd: number;
  impact: number;
  nextAttack: number;
  /** Mốc sớm nhất được ra chiêu kế tiếp (khoảng nghỉ giữa hai chiêu). */
  nextAssist: number;
  /** Phó tướng tự đánh: hồi chiêu theo ô 1..3 và chiêu đang ra. Thiếu ở tướng địch chỉ để hiển thị. */
  skillCd?: number[];
  castSkill?: AllyKitSkill | null;
  /** Số nhịp còn lại của chiêu đánh nhiều nhịp đang ra. */
  hitsLeft?: number;
  /** Kael đang ở dạng rồng (Nguyên Thủy Long Hóa). */
  dragon?: boolean;
  targetId: number;
  /** Chỗ chiêu đang ra nhắm tới, để vẽ. */
  aimX?: number;
  aimY?: number;
  hurtAt: number;
  deadAt: number;
  swings: number;
  /** Boss trói chân hoặc làm choáng, đóng băng tới mốc này. */
  rootedUntil?: number;
  stunnedUntil?: number;
  hex?: HexState;
}

export type AllyVisualEvent =
  | { type: 'assist'; t: number; allyId: number; heroId: HeroId; x: number; y: number; toX: number; toY: number; facing: 1 | -1; targets: { x: number; y: number }[]; skillId?: string; slot?: AllyKitSlot }
  | { type: 'hit'; t: number; allyId: number; heroId: HeroId; fromX: number; fromY: number; x: number; y: number; damage: number; isAssist?: boolean; /** Chiêu gây ra đòn này. */ skillId?: string }
  | { type: 'heal'; t: number; x: number; y: number; amount: number }
  /** Kael dạng rồng gạt được một đòn (Long Bộ Tá Lực). */
  | { type: 'parry'; t: number; allyId: number; x: number; y: number }
  /** Nội tại tự bật khiên, hoặc kéo tướng dậy lúc sắp gục. */
  | { type: 'guard'; t: number; allyId: number; heroId: HeroId; x: number; y: number; ms: number }
  | { type: 'rise'; t: number; allyId: number; heroId: HeroId; x: number; y: number; /** Số đèn Thất Tinh còn cháy. */ lamps?: number }
  /** Nhịp giữa chiêu: trận đồ mở, đèn thắp, sao rơi, nắm đấm trời bay đi. Vẽ bằng móc `cue` của tướng. */
  | { type: 'cue'; t: number; allyId: number; heroId: HeroId; cue: KitCue; x: number; y: number; toX: number; toY: number; n: number; ms: number }
  /** Đòn vào chỗ này trượt vì kẻ đánh đang mờ mắt. */
  | { type: 'miss'; t: number; x: number; y: number };

/** Megumi đang làm chủ thức thần: tướng trên sân hoặc Phó tướng. */
export type ShikiOwner = Unit | AllyHeroUnit;

export interface EnemySpec {
  name: string;
  look: string;
  /** Quái chương rừng: lấy tầm đánh, tốc độ, nhịp đòn và kỹ năng từ config/forest. */
  forest?: ForestUnitId;
  hpMult: number;
  atkMult: number;
  x: number;
  y: number;
}

export interface BattleConfig {
  heroId: HeroId;
  level: number;
  drop: { x: number; y: number };
  enemies?: EnemySpec[];
  timeLimit?: number;
  seed?: number;
  /** Năng lượng ban đầu (thử nghiệm và trình xem). */
  startEnergy?: number;
  /** Chế độ dùng thử: mở mọi kỹ năng bất kể cấp, năng lượng hồi nhanh. Không ảnh hưởng tiến trình thật. */
  unlockAllSkills?: boolean;
  /** Cấp của 8 loại lính theo mã kind. Thiếu thì coi là cấp 1. */
  troopLevels?: readonly number[];
  /** Phần trăm sức mạnh lính cộng thêm từ Lò rèn. */
  troopPower?: number;
  /**
   * Cấp đề xuất của đối thủ (Tháp thử thách). Khi có, máu và sức đánh quái tính từ chỉ số của chính tướng ở cấp này,
   * nên tướng người chơi cấp cao hơn thì thắng dễ hơn. Khi thiếu, quái quy theo tướng người chơi (Luyện tập).
   */
  enemyLevel?: number;
  /** Địa thế của vùng (config/terrain.ts). Thiếu thì sân không có hiện tượng nào. */
  terrain?: TerrainId;
  /** Lính của phe địch (Viễn chinh lãnh thổ). Có thì không thêm đối thủ tập luyện mặc định. */
  enemyTroops?: { kind: number; level: number; x: number; y: number }[];
  /** Tướng của phe địch (Viễn chinh lãnh thổ): dùng đủ kỹ năng, AI tự tung chiêu. */
  enemyHero?: { heroId: HeroId; level: number; x: number; y: number; hpMult?: number; atkMult?: number };
  /**
   * Các đợt quân tiếp viện (Lãnh thổ): đợt sau ra khi quân của đợt trước đã gục hết, thắng khi hết mọi đợt.
   * Quái và lính địch ở đây cũng được tăng sức theo enemyBuffFor (config/enemyBuff).
   * `heal`: cả đội hồi chừng này máu tối đa trước khi đợt đó ra.
   */
  waves?: { heal?: number; enemies?: EnemySpec[]; enemyTroops?: { kind: number; level: number; x: number; y: number }[] }[];
  /** Tự động tung kỹ năng chủ động và biến hình cho tướng người chơi. */
  autoSkill?: boolean;
  /**
   * Độ dao động sát thương (0,08 là ±8%) để số bật ra không giống hệt nhau. Trung bình không đổi. Mặc định 0:
   * kiểm thử và đo cân bằng cần số cố định.
   */
  damageSpread?: number;
  /**
   * Đối luyện: `enemyHero` là tướng của chính người chơi. Hai bên cùng luật: không tăng sức cho phe địch,
   * dùng chung bộ não tự đánh và cùng kho thức thần đã thu phục.
   */
  duel?: boolean;
  /** Các Phó tướng (ô 2–5 trong đội hình) xuất chiến trợ chiến và kích hoạt cộng hưởng đội hình. */
  allies?: readonly TeamMemberSpec[];
  /** Có mỏ vàng trong trận: thợ mỏ đào vàng, hạ địch được thưởng, lính chỉ mua bằng vàng này. */
  goldEconomy?: boolean;
  /** Thức thần Megumi người chơi đã thu phục. Thiếu thì chỉ có Ngọc Khuyển. */
  shikigami?: Partial<Record<ShikigamiId, boolean>>;
  /** Ải Thu Phục: đối thủ duy nhất là thức thần này (boss). */
  taming?: ShikigamiId;
  /** Trí Chiến (battle/wits): đánh theo lượt, mỗi câu trả lời là một lượt. Đối thủ là quái đầu tiên trong `enemies`. */
  wits?: boolean;
  /** Trang bị đặc biệt của các tướng trong đội (config/equipment.ts). Đối luyện không dùng. */
  items?: readonly ItemSpec[];
}

/**
 * Chiêu đang chờ. `combo` là Bách Liệt Quyền / Cuồng Long Loạn Vũ của Kael: bấm thì giữ lệnh tới `comboUntil`,
 * ra đòn ngay khi có địch trong tầm gọi (`KAEL.flurry`).
 */
export type PendingSkills = {
  ultimate: boolean;
  transform: boolean;
  skill1: boolean;
  skill2: boolean;
  skill3: boolean;
  combo: boolean;
  comboUntil: number;
  /** Phím chiêu bấm lúc đang dở chiêu trước (tướng có `queues`): xong chiêu đó thì ra ngay. */
  next?: 1 | 2 | 3;
};
export const noPending = (): PendingSkills => ({ ultimate: false, transform: false, skill1: false, skill2: false, skill3: false, combo: false, comboUntil: 0 });

/**
 * Trạng thái riêng của một tướng trong trận. Mã kỹ năng đọc `this.hero`, `this.heroId`… qua ngữ cảnh đang chạy,
 * nên cùng một đoạn mã phục vụ cả tướng người chơi lẫn tướng địch.
 */
export interface HeroCtx {
  side: 'player' | 'foe';
  hero: Unit;
  heroId: HeroId;
  trial: boolean;
  pending: PendingSkills;
  comboHitsThisAction: number;
  moonDomainUntil: number;
}

/** Thời gian một trận Đối luyện: dài hơn trận thường vì hai tướng đều hồi máu được. */
export const DUEL_TIME_MS = 180_000;

/** Đối thủ tập luyện mặc định. Chỉ số tính theo tướng để trận luôn kéo dài khoảng nửa phút. */
export const TRAINING_ENEMIES: EnemySpec[] = [
  { name: 'Bóng võ sinh', look: 'shadow', hpMult: 15, atkMult: 0.17, x: 860, y: 420 },
  { name: 'Bóng võ sinh', look: 'shadow', hpMult: 15, atkMult: 0.17, x: 900, y: 540 },
  { name: 'Bóng giáo đầu', look: 'shadowBoss', hpMult: 24, atkMult: 0.22, x: 1040, y: 480 },
];

export interface QueuedEvent {
  t: number;
  seq: number;
  token: number;
  fn: () => void;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ENEMY_PUNCH = { duration: 620, hitAt: 320, interval: 1250 };
/** Nhịp x1 nhanh hơn thời gian thực một chút cho trận gọn hơn; x2 vẫn là gấp đôi. */
export const X1_TEMPO = 1.15;
/** Chế độ dùng thử: năng lượng hồi nhanh gấp mấy lần. */
export const TRIAL_ENERGY_MULT = 6;
/** Chỗ đứng đánh của đối thủ quanh mục tiêu (px). Hàng đầu ngang mục tiêu, hai chỗ lệch sâu ±24. */
export const SLOT_DY = 24;
/** Hai thân rộng lồng vào nhau thì mỗi bước mô phỏng đẩy ra tối đa chừng này px. */
export const WIDE_PUSH = 4;
/** Đối thủ được đánh khi lệch chiều sâu không quá chừng này (px). */
export const ATTACK_DY = 34;
/** Tầm đánh của lính địch cận chiến và đánh xa (px sàn). */
export const TROOP_MELEE_RANGE = 70;
export const TROOP_RANGED_RANGE = 300;
/** AI tướng địch: tầm tung chiêu, năng lượng tối thiểu để Diệp Phàm biến Thánh Thể. */
export const FOE_SKILL_RANGE = 260;
export const FOE_SAINT_ENERGY = 70;
/**
 * Lính đỡ đòn (Khiên Hầu, Long Vệ…) kéo đối thủ thường trong bán kính này (khoảng cách sàn, chiều sâu nhân 2)
 * về phía mình khi nó đứng gần đối thủ hơn tướng. Boss không bị kéo.
 */
export const TAUNT_RADIUS = 230;

export interface ArenaSquadSlot {
  heroId: HeroId;
  level: number;
  hp: number;
  maxHp: number;
  energy: number;
  alive: boolean;
  active: boolean;
  x: number;
  y: number;
}

export interface SavedArenaHeroState {
  energy: number;
  cooldowns: Unit['cooldowns'];
  passiveStacks: number;
  killStacks: number;
  pearl: number;
  dragon: boolean;
  saint: boolean;
  reviveUsed: boolean;
  shield: number;
  shieldUntil: number;
  moonDomainUntil: number;
  savedAt: number;
}
