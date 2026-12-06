import type { ResourceType } from '../core/types';

export interface ResourceInfo {
  id: ResourceType;
  name: string;
  /** Đường dẫn biểu tượng, cắt từ tranh công trình gốc. */
  icon: string;
  color: string;
}

export const RESOURCE_INFO: Record<ResourceType, ResourceInfo> = {
  gold: { id: 'gold', name: 'Vàng', icon: 'assets/icons/gold.png', color: '#ffd45c' },
  wood: { id: 'wood', name: 'Gỗ', icon: 'assets/icons/wood.png', color: '#e0a060' },
  stone: { id: 'stone', name: 'Đá', icon: 'assets/icons/stone.png', color: '#c9d2dc' },
  knowledge: { id: 'knowledge', name: 'Tri thức', icon: 'assets/icons/knowledge.png', color: '#7fc8ff' },
};

/** Tài nguyên khởi đầu, giống bản v1. */
export const STARTING_RESOURCES = { gold: 500, wood: 300, stone: 200, knowledge: 10 };
