/**
 * Nền văn minh. Mỗi tướng thuộc một nền văn minh, và lính của nền văn minh nào đi theo tướng của nền văn minh đó.
 * Thêm nền văn minh mới: thêm mục vào CIVS, gán `civ` cho tướng trong heroes.ts và cho lính trong army.ts.
 */

export type CivId = 'hoaquason' | 'longtoc';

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
};

/** Thứ tự hiện các nền văn minh trên giao diện. */
export const CIV_ORDER: CivId[] = ['hoaquason', 'longtoc'];
