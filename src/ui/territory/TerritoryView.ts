import { CIVS } from '../../config/civilizations';
import { RESOURCE_INFO } from '../../config/resources';
import {
  factionName,
  KIND_LABEL,
  raidStage,
  RAID_MIN_HELD,
  TERRAIN_LABEL,
  tileEnemyLabel,
  tileReward,
  tileRewardId,
  type TileDef,
  type TileTerrain,
} from '../../config/territory';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { RESOURCE_TYPES, type Resources } from '../../core/types';
import { formatNumber } from '../../utils/format';
import { sfx } from '../../audio/Sfx';
import { button, resourceIcon, rewardRow } from '../common';
import { h } from '../dom';
import { toast } from '../Toast';

/**
 * Bản đồ Viễn chinh lãnh thổ (vẽ bằng SVG theo code). Tranh bản đồ thật sẽ vẽ bằng Gemini sau,
 * xem bảng "Tài nguyên đồ hoạ còn thiếu" trong README. Thành của người chơi ở giữa, vùng nhà bao quanh,
 * sáu vùng ngoài là bốn phe khác và hai vùng hoang.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Một đơn vị bản đồ ra px. Bản đồ rộng hơn màn điện thoại nên cuộn ngang, ô vẫn đủ lớn để chạm. */
const UNIT = 44;
const GLYPH: Record<TileTerrain, string> = { forest: '🌲', mine: '⛏️', village: '🏘️', temple: '🏛️' };

let selected: string | null = null;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, ...kids: (Node | string)[]): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  for (const c of kids) el.append(c);
  return el;
}

function fmtCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  return hh > 0 ? `${hh} giờ ${String(mm).padStart(2, '0')} phút` : `${mm} phút ${String(s % 60).padStart(2, '0')} giây`;
}

/** Dòng sản lượng mỗi giờ theo loại tài nguyên. */
function rateRow(rates: Partial<Resources>): HTMLElement {
  const row = h('div.cost-row.reward');
  for (const t of RESOURCE_TYPES) {
    const v = rates[t] ?? 0;
    if (!v) continue;
    row.append(h('span.cost', { title: `${RESOURCE_INFO[t].name} mỗi giờ` }, resourceIcon(t, 'cost-icon'), `+${formatNumber(v)}/giờ`));
  }
  if (!row.childElementCount) row.append(h('span.muted', {}, 'Chưa có sản lượng'));
  return row;
}

export interface TerritoryViewHandle {
  el: HTMLElement;
  dispose: () => void;
}

export function territoryView(): TerritoryViewHandle {
  const ctx = game();
  const terr = ctx.territory;
  const map = terr.map;
  const root = h('div.terr');
  let timer: number | undefined;

  const levelNote = (lv: number) => {
    const mine = ctx.heroes.level(ctx.heroes.leader());
    return h('span.terr-rec', { class: mine < lv ? 'warn' : undefined }, `Cấp đề xuất ${lv}${mine < lv ? ` (tướng cấp ${mine})` : ''}`);
  };

  // ---------- Tóm tắt, thu hoạch, phản công ----------
  const summary = () => {
    const pend = terr.pendingTotals();
    const hasPend = Object.keys(pend).length > 0;
    return h(
      'div.terr-summary',
      {},
      h(
        'div.terr-sum-main',
        {},
        h('div.terr-count', {}, h('span.muted', {}, 'Đang giữ'), h('strong', {}, `${terr.heldCount}/${Object.keys(map.tiles).length} ô`)),
        h('div.terr-rates', {}, rateRow(terr.totalRates())),
      ),
      h(
        'div.terr-collect',
        {},
        hasPend ? h('div.terr-pending', {}, h('span.muted', {}, 'Chờ thu:'), rewardRow(pend)) : h('span.muted', {}, 'Chưa có gì để thu'),
        button('Thu tài nguyên', {
          variant: 'green',
          disabled: !hasPend,
          onClick: () => {
            const got = terr.collectAll();
            if (Object.keys(got).length) {
              sfx.ui();
              toast('Đã thu tài nguyên từ các ô đất', 'success');
            }
          },
        }),
      ),
    );
  };

  const alerts = () => {
    const out: HTMLElement[] = [];
    const raid = terr.raid;
    if (raid) {
      const tile = terr.tile(raid.tileId)!;
      const left = h('strong.terr-left', {}, fmtCountdown(raid.expiresAt - Date.now()));
      out.push(
        h(
          'div.terr-alert.raid',
          {},
          h('div.terr-alert-text', {}, h('strong', {}, `${factionName(raid.from)} đang tấn công ${tile.name}!`), h('span', {}, 'Còn ', left, ' để giữ ô. Thua hoặc quá hạn là mất ô.')),
          button('Giữ ô', { variant: 'red', onClick: () => bus.emit('ui:enterDefense', { stage: raidStage(tile.level), tile: tile.id }) }),
        ),
      );
    } else if (terr.heldCount >= RAID_MIN_HELD && terr.nextRaidAt > Date.now()) {
      out.push(h('div.terr-alert.calm', {}, h('span', {}, `Địch sẽ phản công ô biên sớm nhất sau ${fmtCountdown(terr.nextRaidAt - Date.now())}.`)));
    } else if (terr.heldCount < RAID_MIN_HELD) {
      out.push(h('div.terr-alert.calm', {}, h('span', {}, `Giữ từ ${RAID_MIN_HELD} ô trở lên thì địch mới bắt đầu phản công.`)));
    }
    const loss = terr.lastLoss;
    if (loss && Date.now() - loss.at < 48 * 3_600_000 && terr.tile(loss.tileId) && !terr.isHeld(loss.tileId)) {
      out.push(h('div.terr-alert.lost', {}, h('span', {}, `Đã mất ${terr.tile(loss.tileId)!.name}. Chiếm lại bằng cách đánh ô này lần nữa.`)));
    }
    return out;
  };

  // ---------- Bản đồ ----------
  const mapEl = () => {
    const w = map.extent.x * 2 * UNIT;
    const hgt = map.extent.y * 2 * UNIT;
    const px = (x: number) => (x + map.extent.x) * UNIT;
    const py = (y: number) => (y + map.extent.y) * UNIT;
    const canvas = svg('svg', { viewBox: `0 0 ${w} ${hgt}`, width: w, height: hgt, role: 'group', 'aria-label': 'Bản đồ lãnh thổ', class: 'terr-svg' });

    // Vùng
    for (const r of map.regions) {
      const g = svg('g');
      g.append(svg('circle', { cx: px(r.cx), cy: py(r.cy), r: (r.home ? 3.5 : 3.1) * UNIT, fill: r.color, 'fill-opacity': r.home ? 0.16 : 0.1, stroke: r.color, 'stroke-opacity': 0.4, 'stroke-width': 2, 'stroke-dasharray': '6 6' }));
      const label = svg('text', { x: px(r.cx), y: py(r.cy) + (r.home ? 3.75 : r.cy < 0 ? -3.25 : 3.55) * UNIT, 'text-anchor': 'middle', class: 'terr-region' }, r.name);
      label.setAttribute('fill', r.color);
      g.append(label);
      canvas.append(g);
    }

    // Đường nối
    const seen = new Set<string>();
    const edges = svg('g', { class: 'terr-edges' });
    for (const t of Object.values(map.tiles)) {
      for (const n of t.neighbors) {
        const key = [t.id, n].sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        const o = map.tiles[n];
        const mine = terr.isHeld(t.id) && terr.isHeld(n);
        edges.append(svg('line', { x1: px(t.x), y1: py(t.y), x2: px(o.x), y2: py(o.y), class: mine ? 'e held' : 'e' }));
      }
      if (t.entry) edges.append(svg('line', { x1: px(0), y1: py(0), x2: px(t.x), y2: py(t.y), class: terr.isHeld(t.id) ? 'e held' : 'e' }));
    }
    canvas.append(edges);

    // Thành người chơi
    canvas.append(
      svg('circle', { cx: px(0), cy: py(0), r: 0.55 * UNIT, class: 'terr-castle' }),
      svg('text', { x: px(0), y: py(0) + 0.14 * UNIT, 'text-anchor': 'middle', class: 'terr-glyph big' }, '🏰'),
    );

    // Ô
    for (const t of Object.values(map.tiles)) {
      const held = terr.isHeld(t.id);
      const raided = terr.isRaided(t.id);
      const can = terr.canAttack(t.id).ok;
      const region = map.regions.find((r) => r.id === t.region)!;
      const r = (t.kind === 'capital' ? 0.58 : 0.44) * UNIT;
      const cls = ['terr-tile', held ? 'held' : can ? 'can' : 'locked', raided ? 'raided' : '', selected === t.id ? 'sel' : ''].filter(Boolean).join(' ');
      const g = svg('g', { class: cls, tabindex: 0, role: 'button', 'aria-label': `${t.name}, cấp ${t.level}, ${held ? 'đang giữ' : can ? 'đánh được' : 'chưa kề'}`, transform: `translate(${px(t.x)} ${py(t.y)})` });
      const pick = () => {
        selected = t.id;
        render();
      };
      g.addEventListener('click', pick);
      g.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick()));
      const body = svg('circle', { r, class: 'body' });
      body.style.setProperty('--region', region.color);
      g.append(
        svg('circle', { r: r + 5, class: 'halo' }),
        body,
        svg('text', { y: t.kind === 'capital' ? 0.2 * UNIT : 0.15 * UNIT, 'text-anchor': 'middle', class: 'terr-glyph' }, t.kind === 'capital' ? '👑' : GLYPH[t.terrain]),
        svg('text', { y: r + 14, 'text-anchor': 'middle', class: 'terr-lv' }, String(t.level)),
      );
      if (t.kind === 'elite') g.append(svg('text', { x: r * 0.8, y: -r * 0.55, class: 'terr-star' }, '★'));
      canvas.append(g);
    }
    const scroller = h('div.terr-map', { tabindex: 0, 'aria-label': 'Bản đồ, cuộn để xem' }, canvas as unknown as Node);
    // Mở ra thì căn giữa quanh thành.
    requestAnimationFrame(() => {
      scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2;
      scroller.scrollTop = (scroller.scrollHeight - scroller.clientHeight) / 2;
    });
    return scroller;
  };

  const legend = () =>
    h(
      'div.terr-legend',
      {},
      h('span', {}, h('i.k.held'), 'Đang giữ'),
      h('span', {}, h('i.k.can'), 'Đánh được'),
      h('span', {}, h('i.k.locked'), 'Chưa kề'),
      h('span', {}, h('i.k.raided'), 'Bị tấn công'),
      h('span', {}, '★ Tinh anh · 👑 Thủ phủ'),
    );

  // ---------- Thẻ chi tiết ô ----------
  const detail = (t: TileDef) => {
    const held = terr.isHeld(t.id);
    const raided = terr.isRaided(t.id);
    const check = terr.canAttack(t.id);
    const res = terr.resourceOf(t.id);
    const region = map.regions.find((r) => r.id === t.region)!;
    const claimed = ctx.rewards.hasClaimed(tileRewardId(t.id));
    const rw = tileReward(t);
    const facts: HTMLElement[] = [
      h('div.r-stat', {}, h('span', {}, 'Phe giữ'), h('strong', { style: `color:${region.color}` }, factionName(t.faction))),
      h('div.r-stat', {}, h('span', {}, 'Sản xuất'), h('strong', {}, `${TERRAIN_LABEL[t.terrain]} · ${RESOURCE_INFO[res].name}`)),
    ];
    let actions: HTMLElement;
    if (held) {
      const pend = terr.pending(t.id);
      facts.push(
        h('div.r-stat', {}, h('span', {}, 'Sản lượng'), h('strong', {}, `${terr.ratePerHour(t.id)}/giờ`)),
        h('div.r-stat', {}, h('span', {}, 'Chờ thu'), h('strong', {}, `${formatNumber(pend)}/${formatNumber(terr.capacity(t.id))}`)),
      );
      actions = h(
        'div.campaign-actions',
        {},
        raided ? button('Giữ ô', { variant: 'red', onClick: () => bus.emit('ui:enterDefense', { stage: raidStage(t.level), tile: t.id }) }) : null,
        button('Thu', {
          variant: 'green',
          disabled: pend <= 0,
          onClick: () => {
            if (terr.collect(t.id) > 0) sfx.ui();
          },
        }),
      );
    } else {
      facts.push(h('div.r-stat', {}, h('span', {}, 'Đối thủ'), h('strong', {}, tileEnemyLabel(t))));
      actions = h(
        'div.campaign-actions',
        {},
        check.ok ? null : h('span.muted', {}, check.reason),
        button(claimed ? 'Chiếm lại' : 'Đánh chiếm', { variant: t.kind === 'capital' ? 'red' : 'gold', disabled: !check.ok, onClick: () => bus.emit('ui:enterArena', { tile: t.id }) }),
      );
    }
    return h(
      'article.campaign-stage.terr-detail',
      { 'data-tier': t.kind === 'capital' ? 'boss' : t.kind === 'elite' ? 'elite' : 'common' },
      h(
        'div.campaign-stage-head',
        {},
        h('span.campaign-badge', { class: t.kind === 'capital' ? 'tier-boss' : t.kind === 'elite' ? 'tier-elite' : 'tier-common' }, KIND_LABEL[t.kind]),
        levelNote(t.level),
        held ? h('span.campaign-cleared', {}, raided ? 'Đang bị tấn công' : 'Đang giữ') : null,
      ),
      h('h3.campaign-title', {}, t.name),
      h('div.r-stats', {}, ...facts),
      held
        ? t.kind === 'capital'
          ? h('p.campaign-lore', {}, 'Giữ thủ phủ thì mọi ô còn lại của vùng sản xuất thêm 50%.')
          : null
        : h('div.campaign-reward', {}, h('span.muted', {}, claimed ? 'Đã nhận thưởng lần đầu' : 'Thưởng lần đầu:'), claimed ? null : rewardRow({ ...rw.resources })),
      actions,
    );
  };

  let ticks = 0;
  const tickCountdown = () => {
    // Sản lượng chờ thu tăng dần: vẽ lại nhẹ mỗi 30 giây.
    if (++ticks % 30 === 0) render();
    const raid = terr.raid;
    const el = root.querySelector('.terr-left');
    if (raid && el) el.textContent = fmtCountdown(raid.expiresAt - Date.now());
    // Quá hạn hoặc đến hẹn trong lúc đang xem: tính lại và vẽ lại.
    if ((raid && Date.now() >= raid.expiresAt) || (!raid && terr.nextRaidAt && Date.now() >= terr.nextRaidAt && terr.heldCount >= RAID_MIN_HELD)) {
      for (const e of terr.tick()) {
        const name = terr.tile(e.tileId)?.name ?? 'một ô';
        toast(e.type === 'raid' ? `Địch đang tấn công ${name}!` : `Đã mất ${name} vào tay địch`, 'error');
      }
    }
  };

  const render = () => {
    const tile = selected ? terr.tile(selected) : undefined;
    const keepScroll = root.querySelector('.terr-map');
    const sl = keepScroll?.scrollLeft;
    const st = keepScroll?.scrollTop;
    root.replaceChildren(
      h('p.campaign-intro', {}, `Chiếm ô đất để tài nguyên chảy về thành. Chỉ đánh được ô kề ô đã có (hoặc ô sát thành). Địch phản công ô biên, thua hoặc quá hạn là mất ô. Vùng nhà ${CIVS[map.home].name} ở giữa.`),
      summary(),
      ...alerts(),
      legend(),
      mapEl(),
      tile ? detail(tile) : h('p.muted.terr-hint', {}, 'Chạm vào một ô để xem chi tiết và đánh chiếm.'),
    );
    const sc = root.querySelector('.terr-map');
    if (sc && sl != null && st != null) {
      requestAnimationFrame(() => {
        sc.scrollLeft = sl;
        sc.scrollTop = st;
      });
    }
  };

  render();
  timer = window.setInterval(tickCountdown, 1000);
  const offs = [bus.on('territory:changed', render)];
  return {
    el: root,
    dispose: () => {
      if (timer) window.clearInterval(timer);
      offs.forEach((o) => o());
    },
  };
}
