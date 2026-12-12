/**
 * Nền văn minh. Mỗi tướng thuộc một nền văn minh, và lính của nền văn minh nào đi theo tướng của nền văn minh đó.
 * Thêm nền văn minh mới: thêm mục vào CIVS, gán `civ` cho tướng trong heroes.ts và cho lính trong army.ts.
 */

export type CivId = 'hoaquason' | 'longtoc' | 'tamquoc' | 'nguyettoc' | 'hoangco';

export interface CivDef {
  id: CivId;
  /** Tên hiện trên giao diện. */
  name: string;
  /** Một câu giới thiệu ngắn. */
  motto: string;
  /** Tên gọi chung của lính nền văn minh này. */
  troopName: string;
  /** Tài nguyên phụ để nâng cấp lính (cùng với vàng). */
  troopResource: 'wood' | 'stone';
  /** Màu nhấn trên giao diện. */
  color: string;
  /** Tiền tố texture Nhà chính 5 bậc riêng (mặc định dùng `townhall_t1..5`). */
  townhallPrefix?: string;
}

export const CIVS: Record<CivId, CivDef> = {
  hoaquason: {
    id: 'hoaquason',
    name: 'Hoa Quả Sơn',
    motto: 'Núi tiên của bầy khỉ đá. Lính nhanh, đông và giỏi quấy rối.',
    troopName: 'Hầu binh',
    troopResource: 'wood',
    color: '#e9b44c',
  },
  longtoc: {
    id: 'longtoc',
    name: 'Long Tộc',
    motto: 'Hậu duệ của rồng cổ. Lính bền bỉ, đánh nặng tay.',
    troopName: 'Long binh',
    troopResource: 'stone',
    color: '#d9644a',
  },
  tamquoc: {
    id: 'tamquoc',
    name: 'Tam Quốc',
    motto: 'Thời đại anh hùng tranh bá. Chiến tướng xung phong, tinh binh phá trận.',
    troopName: 'Tinh binh',
    troopResource: 'stone',
    color: '#c8322b',
    townhallPrefix: 'tamquoc_townhall',
  },
  nguyettoc: {
    id: 'nguyettoc',
    name: 'Nguyệt Tộc',
    motto: 'Cư dân Quảng Hàn Cung dưới gốc đa thần. Ánh trăng thanh tẩy và khống chế chiến trường.',
    troopName: 'Nguyệt binh',
    troopResource: 'wood',
    color: '#4fd1c5',
    townhallPrefix: 'nguyettoc_townhall',
  },
  hoangco: {
    id: 'hoangco',
    name: 'Thánh Địa Hoang Cổ',
    motto: 'Tu sĩ luyện thân thành thánh, phá giới nghịch thiên.',
    troopName: 'Tu sĩ',
    troopResource: 'stone',
    color: '#d4a62a',
    townhallPrefix: 'hoangco_townhall',
  },
};

/** Thứ tự hiện các nền văn minh trên giao diện. */
export const CIV_ORDER: CivId[] = ['hoaquason', 'longtoc', 'tamquoc', 'nguyettoc', 'hoangco'];
