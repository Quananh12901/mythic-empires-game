import type { ShikigamiId } from '../config/megumi';
import { sampleMahoragaFlurry } from './mahoragaFlurry';

type Action = { kind: string; start: number; end: number; hand?: string };
export type GuardianSheet = 'base' | 'combo' | 'extra' | 'skills';

/** Tâm bánh xe trong từng ô 300 × 300. Tọa độ theo tranh gốc, trước khi lật và xoay. */
const wheel: Record<GuardianSheet, [number, number][]> = {
  base: [[162,59],[157,58],[156,63],[158,59],[191,63],[189,69],[190,70],[185,66],[183,68],[185,68],[159,59],[162,59]],
  combo: [[169,60],[177,66],[165,64],[167,61],[172,60],[176,66],[164,66],[172,65],[161,62],[142,64],[139,64],[169,60]],
  skills: [[209,75],[245,84],[200,79],[183,59],[193,44],[110,59],[178,109],[169,94],[167,71],[146,59],[180,57],[163,31]],
  extra: [[103,62],[108,61],[165,65],[160,59],[140,93],[140,100],[176,103],[150,108],[164,69],[162,70],[157,59],[162,59]],
};

function pose(sheet: GuardianSheet, frame: number) {
  return { sheet, frame, wheel: wheel[sheet][frame] };
}

/** Giữ đúng bốn tấm gốc, đặc biệt hai hàng quyền trái và phải. */
export function guardianPose(a: Action | null, vis: number, moving: boolean, moveSince: number, hurtAt: number, falling: number) {
  if (falling >= 0) return pose('extra', 4 + Math.min(3, Math.floor(falling * 4)));
  if (a && vis < a.end) {
    const ms = Math.max(0, vis - a.start);
    const step = Math.min(3, Math.floor(4 * ms / Math.max(1, a.end - a.start)));
    switch (a.kind) {
      case 'shikiPunch': return pose('combo', (a.hand === 'L' ? 4 : 0) + step);
      case 'shikiFlurry': return pose('combo', sampleMahoragaFlurry(ms).frame);
      case 'mahoRush': return pose('skills', ms < 300 ? 0 : ms < 460 ? 1 : ms < 620 ? 2 : 3);
      case 'mahoSlam': return pose('skills', ms < 250 ? 4 : ms < 560 ? 5 : ms < 780 ? 6 : 7);
      case 'mahoJudge': return pose('skills', ms < 720 ? 8 : ms < 940 ? 9 : 10);
      case 'shikiAttack': return pose('base', 8 + step);
      case 'shikiSpecial': return pose('extra', 8 + step);
    }
  }
  const hurt = vis - hurtAt;
  if (hurt >= 0 && hurt < 260) return pose('extra', Math.floor(hurt / 65));
  if (moving) return pose('base', 4 + Math.floor(Math.max(0, vis - moveSince) / 110) % 4);
  return pose('base', Math.floor(vis / 170) % 4);
}

/** Năm thức thần còn lại dùng một tấm tám tư thế cho mỗi loài. */
export function spiritPose(id: ShikigamiId, action: Action | null,
  time: number, moving: boolean, since: number, hurtAt: number, dead: boolean): number {
  if (dead) return 7;
  if (action && time < action.end) {
    const u = Math.max(0, time - action.start) / Math.max(1, action.end - action.start);
    switch (action.kind) {
      case 'shikiSpawn': return u < .65 ? 4 : 0;
      case 'shikiAttack': return u < .29 ? 4 : u < .74 ? 5 : 0;
      case 'shikiSpecial': return u < .22 ? 4 : u < .83 ? 6 : 0;
    }
  }
  if (time >= hurtAt && time - hurtAt < 145) return 7;
  if (id === 'nue') return [0, 1, 0, 2][Math.floor(time / 140) % 4];
  if (!moving) return 0;
  const phase = Math.floor(Math.max(0, time - since) / 110) % 4;
  return id === 'maxElephant' ? [0, 1, 0, 2][phase] : [1, 2, 3, 0][phase];
}
