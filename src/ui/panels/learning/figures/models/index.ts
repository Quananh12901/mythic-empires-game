import type { ModelId } from '../../../../../content/learning/figures/types';
import { blockchain } from './blockchain';
import { moneyMaking } from './moneyMaking';
import { societyLayers } from './societyLayers';
import { spiral } from './spiral';
import { stateMap } from './stateMap';
import { waterPhases } from './waterPhases';

const MODELS: Record<ModelId, () => HTMLElement[]> = { moneyMaking, waterPhases, spiral, stateMap, societyLayers, blockchain };

/** Dựng một mô hình: khung 3D, phần điều khiển và dòng giải thích. */
export function mountModel(id: ModelId): HTMLElement[] {
  return MODELS[id]();
}
