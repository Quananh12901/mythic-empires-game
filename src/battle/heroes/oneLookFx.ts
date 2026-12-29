/**
 * Tiếng, tên chiêu, rung màn hình và số sát thương của các tướng một bộ tranh (`ONE_LOOK_IDS`), dùng cho Đấu trường và các sân nhìn từ xa.
 * Hình của chiêu nằm trong `vfx.ts` của từng tướng.
 */
import { sfx } from '../../audio/Sfx';
import { DUONGTIEN_TUNING } from '../../config/duongtien';
import { GIACAT_TUNING } from '../../config/giacatluong';
import { HANGNGA_TUNING } from '../../config/hangnga';
import type { OneLookId } from '../../config/heroArt';
import { NGUU_TUNING } from '../../config/nguumavuong';
import { NHAITI_TUNING } from '../../config/nhaiti';
import { THANHSUONG_TUNING } from '../../config/thanhsuong';
import type { ArenaScene } from '../../scenes/ArenaScene';
import type { HeroFieldScene } from '../../scenes/HeroFieldScene';
import * as stage from '../../scenes/arena/stage';
import { formatNumber } from '../../utils/format';
import type { BattleEvent, Unit } from '../BattleSim';
import { SHAKE_PX, shakeScreen } from '../screenShake';
import type { HeroCueKind } from '../arena/types';
import type { FightFx } from '../FightFx';

/** Một nhịp của chiêu, tính từ lúc ra tay (ms). */
interface Beat {
  at: number;
  play?: () => void;
  shake?: keyof typeof SHAKE_PX;
}
interface SkillSound {
  /** Tuyệt kỹ hiện tên giữa sân kèm một dòng ngắn. */
  title?: string;
  sub?: string;
  /** Chiêu dừng hình cả sân: phủ lớp tối trên mọi đơn vị, tướng và hiệu ứng vẫn sáng. Hai cảnh tự gỡ khi hết dừng hình. */
  dims?: boolean;
  beats: Beat[];
}

const N = NGUU_TUNING, W = NHAITI_TUNING, G = GIACAT_TUNING, M = HANGNGA_TUNING, S = THANHSUONG_TUNING, D = DUONGTIEN_TUNING;

const SKILLS: Record<OneLookId, readonly [SkillSound, SkillSound, SkillSound]> = {
  nguumavuong: [
    { beats: [{ at: N.manngu.dashStart, play: () => { sfx.whoosh(); sfx.rumble(); }, shake: 'light' }] },
    { beats: [{ at: N.binhthienhong.hitAt - 90, play: () => sfx.roar() }, { at: N.binhthienhong.hitAt, play: () => sfx.gong(), shake: 'medium' }] },
    {
      title: 'Bạch Ngưu Pháp Tướng',
      sub: 'Ba cú dậm, cú sau rộng hơn cú trước',
      beats: [
        { at: 60, play: () => sfx.roar() },
        ...N.bachnguu.stomps.map((s, i): Beat => ({ at: s.at, play: () => { sfx.boom(); if (i === 2) sfx.gong(true); }, shake: i === 2 ? 'heavy' : 'medium' })),
      ],
    },
  ],
  nhaiti: [
    { beats: [{ at: W.anhtap.vanishAt, play: () => sfx.whoosh() }, { at: W.anhtap.appearAt, play: () => sfx.whoosh() }] },
    { beats: Array.from({ length: W.lienanh.hops }, (_, i): Beat => ({ at: W.lienanh.firstAt + i * W.lienanh.gap, play: () => sfx.whoosh() })) },
    {
      title: 'Nhai Tí Tất Báo',
      sub: 'Con mồi càng ít máu, nhát cắn càng nặng',
      beats: [{ at: 0, play: () => sfx.roar() }, { at: W.tatbao.leapStart, play: () => sfx.whoosh() }, { at: W.tatbao.hitAt, play: () => sfx.bite(), shake: 'heavy' }],
    },
  ],
  giacatluong: [
    { beats: [{ at: 120, play: () => sfx.zither(2) }, { at: G.giodong.hitAt - 40, play: () => { sfx.whoosh(); sfx.rumble(); }, shake: 'light' }] },
    { beats: [{ at: 160, play: () => sfx.zither(0) }, { at: 290, play: () => sfx.zither(3) }, { at: G.battran.openAt, play: () => { sfx.zither(4); sfx.rumble(); }, shake: 'light' }] },
    {
      title: 'Thất Tinh Đăng',
      sub: 'Còn đèn cháy thì quân sư chưa gục',
      beats: [0, 1, 2, 3].map((i): Beat => ({ at: 90 + i * 130, play: () => sfx.zither(i * 2) })),
    },
  ],
  hangnga: [
    { beats: [{ at: 60, play: () => sfx.moonBell(0) }, { at: M.trangram.hitAt, play: () => sfx.moonBell(3), shake: 'light' }] },
    { beats: M.thongoc.pounds.map((at, i): Beat => ({ at, play: () => { sfx.pound(); sfx.moonBell(i); } })) },
    {
      title: 'Linh Dược Trường Sinh',
      sub: 'Hồi máu cả đội, gọi người đã gục đứng dậy',
      beats: [
        { at: M.linhduoc.riseStart, play: () => sfx.moonBell(0) },
        { at: M.linhduoc.riseEnd - 180, play: () => sfx.moonBell(2) },
        { at: M.linhduoc.healAt, play: () => sfx.moonBell(4) },
        { at: M.linhduoc.waveAt, play: () => sfx.shield(true), shake: 'medium' },
      ],
    },
  ],
  nhatthuc: [
    { beats: [{ at: 90, play: () => sfx.whoosh() }, { at: 370, play: () => sfx.pound(), shake: 'medium' }] },
    { beats: [270, 455, 640, 825].map((at): Beat => ({ at, play: () => sfx.pound(), shake: 'light' })) },
    { title: 'Hắc Nhật', sub: 'Ba đợt sóng nuốt mặt trời', beats: [
      { at: 40, play: () => sfx.charge(720) }, { at: 800, play: () => sfx.boom() }, { at: 1450, play: () => sfx.boom(), shake: 'heavy' },
    ] },
  ],
  thanhsuong: [
    { beats: [{ at: S.hoiphong.dashStart, play: () => sfx.whoosh() }, { at: S.hoiphong.hitAt, play: () => sfx.swordSong(4) }] },
    { beats: [{ at: 60, play: () => sfx.swordSong(0) }, { at: S.kiemtrieu.outAt - 60, play: () => sfx.swordSong(5) }, { at: S.kiemtrieu.backAt - 60, play: () => sfx.swordSong(9) }] },
    {
      title: 'Vạn Kiếm Quy Tông',
      sub: 'Mưa kiếm rồi một thanh cự kiếm',
      beats: [
        { at: 40, play: () => sfx.swordSong(0) },
        ...Array.from({ length: S.vankiem.hits }, (_, i): Beat => ({ at: S.vankiem.firstAt + i * S.vankiem.every, play: () => sfx.swordSong(i) })),
        { at: S.vankiem.finalAt, play: () => { sfx.boom(); sfx.swordSong(12); }, shake: 'heavy' },
      ],
    },
  ],
  duongtien: [
    { beats: [{ at: D.hoaung.riseAt, play: () => sfx.whoosh() }, { at: D.hoaung.riseAt + 230, play: () => sfx.heaven('hawk') }, { at: D.hoaung.hitAt, play: () => sfx.boom(), shake: 'medium' }] },
    {
      beats: [
        { at: 60, play: () => sfx.charge(D.phachson.hitAt - 130) },
        { at: D.phachson.hitAt - 80, play: () => sfx.whoosh() },
        { at: D.phachson.hitAt, play: () => sfx.boom(), shake: 'medium' },
        { at: D.phachson.quakeAt, play: () => sfx.heaven('thunder'), shake: 'heavy' },
      ],
    },
    {
      title: 'Khai Thiên Nhãn',
      sub: 'Không né và không gạt được',
      dims: true,
      beats: [
        { at: D.thiennhan.slitAt, play: () => sfx.heaven('cut') },
        { at: D.thiennhan.openAt, play: () => sfx.heaven('open'), shake: 'light' },
        { at: D.thiennhan.sweepAt, play: () => sfx.heaven('gaze') },
        { at: D.thiennhan.closeAt, play: () => sfx.heaven('shut') },
        { at: D.thiennhan.cutAt, play: () => sfx.heaven('cut') },
        { at: D.thiennhan.burstAt, play: () => { sfx.boom(); sfx.heaven('thunder'); }, shake: 'heavy' },
      ],
    },
  ],
};

/** Ba chiêu của dạng biến hình. */
const FORM_SKILLS: Partial<typeof SKILLS> = {
  duongtien: [
    { beats: [{ at: 60, play: () => sfx.whoosh() }, { at: D.thienla.bindAt - 230, play: () => sfx.heaven('chain'), shake: 'light' }, { at: D.thienla.yankAt, play: () => sfx.heaven('yank'), shake: 'light' }] },
    {
      beats: [
        { at: D.dison.ripAt, play: () => { sfx.heaven('thunder'); sfx.rumble(); }, shake: 'light' },
        { at: D.dison.lockAt + 40, play: () => sfx.whoosh() },
        { at: D.dison.hitAt, play: () => { sfx.boom(); sfx.gong(true); }, shake: 'heavy' },
      ],
    },
    {
      title: 'Thiên Cẩu Thực Nhật',
      sub: `Nuốt luôn quái còn dưới ${Math.round(D.thucnhat.devour * 100)}% máu`,
      dims: true,
      beats: [
        { at: 30, play: () => sfx.heaven('cut') },
        { at: D.thucnhat.leapAt - 120, play: () => sfx.heaven('howl') },
        { at: D.thucnhat.biteAt, play: () => sfx.heaven('gulp'), shake: 'medium' },
        { at: D.thucnhat.eyesAt, play: () => sfx.heaven('growl') },
        { at: D.thucnhat.jawAt, play: () => sfx.heaven('sweep') },
        { at: D.thucnhat.burstAt - 20, play: () => sfx.heaven('crunch'), shake: 'heavy' },
      ],
    },
  ],
};

type Scene = ArenaScene | HeroFieldScene;

function run(scene: Scene, id: OneLookId, slot: number | undefined, form: boolean, name: (title: string, sub?: string) => void): void {
  const s = ((form && FORM_SKILLS[id]) || SKILLS[id])[(slot ?? 0) - 1];
  if (!s) return;
  if (s.title) name(s.title, s.sub);
  if (s.dims) scene.cineDimTarget = scene.fx.reduced ? 0.45 : 0.7;
  for (const b of s.beats) {
    const play = () => {
      if (!scene.sys.isActive()) return;
      b.play?.();
      if (b.shake) shakeScreen(scene, SHAKE_PX[b.shake], b.shake === 'heavy' ? 165 : 120);
    };
    if (b.at > 0) scene.time.delayedCall(b.at, play);
    else play();
  }
}

/** Lúc tung chiêu ở Đấu trường: tên tuyệt kỹ trên đầu tướng. */
export const arenaSkill = (id: OneLookId) => (scene: ArenaScene, e: Extract<BattleEvent, { type: 'heroSkill' }>): void =>
  run(scene, id, e.slot, !!e.form, (title, sub) => scene.fx.banner(e.x, e.y - 180, title, sub, id, e.form));

/** Lúc tung chiêu trên sân nhìn từ xa: tên tuyệt kỹ nằm dưới chân để không che hiệu ứng. */
export const fieldSkill = (id: OneLookId) => (scene: HeroFieldScene, e: { slot?: number; kind: string; x: number; y: number }): void =>
  run(scene, id, e.slot, e.kind.startsWith('saint'), (title) => scene.fx.banner(e.x, e.y + 70, title));

/** Tiếng của các nhịp riêng (`heroCue`). */
export function cueSound(cue: HeroCueKind, n: number): void {
  if (cue === 'quake') {
    sfx.boom();
    sfx.gong();
  } else if (cue === 'veil') sfx.whoosh();
  else if (cue === 'star') sfx.zither(n);
  else if (cue === 'hush') sfx.zither(1);
  else if (cue === 'mend' && n) sfx.shield(true);
  else if (cue === 'pierce') sfx.swordSong(8);
  else if (cue === 'ray') sfx.heaven('ray');
  else if (cue === 'mystic') {
    sfx.gong();
    sfx.shield(true);
  } else if (cue === 'giant') n ? sfx.heaven('grow') : sfx.whoosh();
  else if (cue === 'enroll') sfx.heaven('write');
  else if (cue === 'ward') sfx.heaven('ward');
}

/** Đòn theo nhịp dồn vào một dòng tổng ở mỗi đích, để số không phủ kín sân. */
const POOLED: Partial<Record<string, string>> = {
  nhaitiSkill2: '',
  giacatluongTrap: '',
  hangngaDust: '',
  thanhsuongRain: '',
  nguumavuongThorn: ' dội lại',
  duongtienSkill3: '',
};
/** Đòn nặng: hất kẻ trúng và nổ trầm. */
const HEAVY: ReadonlySet<string> = new Set(['nguumavuongSkill1', 'nguumavuongSkill3', 'nguumavuongQuake', 'nhaitiSkill3', 'hangngaSkill3', 'thanhsuongSkill3', 'duongtienSkill1', 'duongtienCut', 'duongtienChop', 'duongtienYank', 'duongtienGiantSkill2', 'duongtienGiantSkill3']);
const BIG: ReadonlySet<string> = new Set([...HEAVY, 'nguumavuongSkill2', 'nhaitiSkill1', 'giacatluongSkill1', 'giacatluongStar', 'hangngaSkill1', 'thanhsuongSkill1', 'thanhsuongSkill2', 'duongtienSkill2', 'duongtienQuake', 'duongtienRay']);
/** Chữ báo trạng thái kèm số. */
const NOTE: Partial<Record<string, string>> = {
  nguumavuongSkill1: ' · Choáng',
  nguumavuongSkill2: ' · Khiêu khích',
  nguumavuongQuake: ' · Choáng',
  giacatluongStar: ' · Choáng',
  hangngaSkill3: ' · Choáng',
  thanhsuongSkill3: ' · Choáng',
  duongtienSkill1: ' · Choáng',
  duongtienQuake: ' · Choáng',
  duongtienCut: ' · Choáng',
  duongtienYank: ' · Choáng',
  duongtienGiantSkill2: ' · Choáng',
  duongtienGiantSkill3: ' · Choáng',
  duongtienDevour: ' · Bị nuốt',
};

/** Nhát quét của Pháp Tướng có tiếng gió riêng. */
const SWEEPS: ReadonlySet<string> = new Set(['duongtienGiantBasic', 'duongtienChop', 'giantBasic', 'giantChop']);
export function swingSound(move: string): void {
  if (SWEEPS.has(move)) sfx.heaven('sweep');
}

/** Đòn trúng ở Đấu trường: số sát thương, tiếng và cú hất. */
export function arenaHit(scene: ArenaScene, id: OneLookId, tgt: Unit, e: Extract<BattleEvent, { type: 'hit' }>, top: number): void {
  swingSound(e.kind);
  const pool = POOLED[e.kind];
  if (pool !== undefined) {
    scene.fx.burstTotal(e.kind + tgt.id, tgt.x, top, e.damage, pool);
    if (e.kind === 'nhaitiSkill2') sfx.strike(id);
    return;
  }
  const big = BIG.has(e.kind) || !!e.crit;
  const text = `${formatNumber(e.damage)}${e.crit ? ' chí mạng' : NOTE[e.kind] ?? ''}`;
  scene.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, text, big ? 'big' : 'normal');
  if (HEAVY.has(e.kind)) {
    stage.knock(scene, tgt.id);
    sfx.boom();
  } else sfx.strike(id, big);
}

/** Chiêu nhiều nhịp trên sân nhìn từ xa: số của các nhịp nhỏ dồn vào một dòng. Nhát cuối nặng tay vẫn hiện riêng. */
const FIELD_POOLED: Partial<Record<OneLookId, 1 | 2 | 3>> = { nhaiti: 2, giacatluong: 2, hangnga: 2, thanhsuong: 3, duongtien: 3 };
/** `move`: tên đòn. Chiêu của dạng biến hình (`saint…`) trúng một hai nhịp nên không dồn. */
export const fieldPooled = (id: OneLookId, e: { slot?: number; strike?: boolean }, move: string): boolean => !!e.slot && !e.strike && FIELD_POOLED[id] === e.slot && !move.startsWith('saint');

/** Số hồi máu cho tướng vừa hút máu. */
export function leech(fx: FightFx, x: number, y: number, heal: number): void {
  if (heal > 0) fx.number(x, y, `+${formatNumber(heal)}`, 'heal');
}
