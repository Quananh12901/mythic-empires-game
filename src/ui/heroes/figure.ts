import { SUN } from '../../config/nhatthuc';
/** Hình đứng của tướng dùng trong giao diện, cùng tranh với lúc ra trận. */
import { isSheetHero, sheetHeroCellMeta, sheetHeroUrl } from '../../battle/HeroSheetRig';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { DIEPHAM_TUNING } from '../../config/diepham';
import { DUONGTIEN_TUNING } from '../../config/duongtien';
import { GIACAT_TUNING } from '../../config/giacatluong';
import { HANGNGA_TUNING } from '../../config/hangnga';
import { formKey, type HeroId } from '../../config/heroes';
import { LUBU_TUNING } from '../../config/lubu';
import { MEGUMI_TUNING } from '../../config/megumi';
import { NGUU_TUNING } from '../../config/nguumavuong';
import { NHAITI_TUNING } from '../../config/nhaiti';
import { THANHSUONG_TUNING } from '../../config/thanhsuong';
import { VANLONG_TUNING, vanlongGrow } from '../../config/vanlong';
import { WUKONG_TUNING } from '../../config/wukong';
import wukongFrames from '../../config/wukongFrames.json';
import { frameMeta } from '../../heroes/kaelArt';
import { h } from '../dom';

/** Tỉ lệ vẽ ở làng: các tướng đứng cạnh nhau đúng tầm vóc của nhau. */
const SCALE: Record<HeroId, number> = {
  kael: 0.22,
  wukong: WUKONG_TUNING.scale.village,
  lubu: LUBU_TUNING.scale.village,
  chucuoi: CHUCUOI_TUNING.scale.village,
  diepham: DIEPHAM_TUNING.scale.village,
  vanlong: VANLONG_TUNING.scale.village,
  megumi: MEGUMI_TUNING.scale.village,
  nguumavuong: NGUU_TUNING.scale.village,
  nhaiti: NHAITI_TUNING.scale.village,
  giacatluong: GIACAT_TUNING.scale.village,
  hangnga: HANGNGA_TUNING.scale.village,
  nhatthuc: SUN.scale.village,
  thanhsuong: THANHSUONG_TUNING.scale.village,
  duongtien: DUONGTIEN_TUNING.scale.village,
};
/** Với tỉ lệ trên thì một tướng cao chừng này. */
const TALL = 40;

type Cut = { url: string; w: number; h: number; ax: number; ay: number; grid?: string };

function cutOf(id: HeroId, tier: number): Cut {
  if (isSheetHero(id)) {
    const m = sheetHeroCellMeta(id, tier);
    return { url: sheetHeroUrl(id, tier), w: m.fw, h: m.fh, ax: m.anchorX, ay: m.anchorY, grid: '400% 300%' };
  }
  if (id === 'wukong') {
    const m = (wukongFrames.tiers as Record<string, { frames: { idle0: { w: number; h: number; anchorX: number; anchorY: number } } }>)[tier].frames.idle0;
    return { url: `assets/heroes/wukong/t${tier}/idle0.webp`, w: m.w, h: m.h, ax: m.anchorX, ay: m.anchorY };
  }
  const frame = `${formKey(tier)}_stand`;
  const m = frameMeta(frame);
  return { url: `assets/heroes/kael/${frame}.webp`, w: m.w, h: m.h, ax: m.anchorX ?? m.w / 2, ay: m.anchorY ?? m.h };
}

/**
 * Hình tướng đứng giữa đáy phần tử cha (cha cần `position`), mặt quay phải. Biến CSS `--tall` là chiều cao một tướng.
 */
export function heroFigure(id: HeroId, tier: number): HTMLElement {
  const c = cutOf(id, Math.min(5, Math.max(1, tier)));
  const k = (SCALE[id] * (id === 'vanlong' ? vanlongGrow(tier) : 1)) / TALL;
  const u = (px: number) => `calc(var(--tall) * ${(px * k).toFixed(3)})`;
  return h('i.hero-fig', {
    style: `width:${u(c.w)};height:${u(c.h)};margin-left:${u(-c.ax)};bottom:${u(c.ay - c.h)};background:url(${c.url}) 0 0/${c.grid ?? '100% 100%'} no-repeat;transform-origin:${((c.ax / c.w) * 100).toFixed(1)}% ${((c.ay / c.h) * 100).toFixed(1)}%`,
  });
}
