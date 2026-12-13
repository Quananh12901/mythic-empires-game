# Tướng và lính địch trong Viễn chinh — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ô của nền văn minh khác ra trận với một tướng phe đó (đủ kỹ năng, AI tự tung chiêu) dẫn lính phe đó.

**Architecture:** Lính địch là `Unit` phe `'enemy'` có thêm `troopKind`, dùng thông số `TROOP_DEFS` (tầm, nhịp, AoE, hồi máu); lính người chơi giữ nguyên `TroopUnit`. Tướng địch dùng chung toàn bộ code kỹ năng nhờ "ngữ cảnh tướng" (`HeroCtx`): `this.hero`, `this.heroId`, `pending`… thành getter đọc ngữ cảnh đang chạy; `schedule()` nhớ ngữ cảnh lúc hẹn và khôi phục khi chạy. AI phía địch gọi các `request*` trên ngữ cảnh của nó.

**Tech Stack:** TypeScript, Phaser 3, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-tuong-dich-design.md`

## Global Constraints

- `src/battle/BattleSim.ts` không import Phaser. Cùng `seed` thì cùng kết quả.
- Trận không có `enemyHero`/`enemyTroops` (Tháp, Luyện tập, vùng quái) cho nhật ký sự kiện y hệt trước khi sửa: các test hiện có phải qua không sửa.
- Bản lưu không đổi.
- Chữ giao diện và chú thích tiếng Việt có dấu. Commit tiếng Việt không dấu.

## Review Focus

- Tướng địch trùng tướng người chơi (Kael đấu Kael): hai bên có Long Hóa, phân thân, Lãnh Địa riêng, không lẫn trạng thái.
- Đòn của tướng địch trúng tướng người chơi: hồi sinh (Kim Huyết), đỡ đòn, khiên của **người chơi** vẫn chạy (xét theo ngữ cảnh của nạn nhân, không theo người ra đòn).
- Long Thần Nhất Quyền của tướng địch: dừng hình mọi thứ trừ tướng địch.
- Tướng địch chết trước lính: trận chỉ thắng khi mọi đơn vị địch gục.
- Ô cấp thấp: tướng địch chỉ dùng chiêu đã mở theo cấp ô (`hasSkill`).

---

### Task 1: Lính địch trong BattleSim

**Files:** Modify `src/battle/BattleSim.ts`; Test `tests/enemyArmy.test.ts`

**Interfaces — Produces:**
- `BattleConfig.enemyTroops?: { kind: number; level: number; x: number; y: number }[]`
- `Unit.troopKind: number | null` (null cho mọi đơn vị khác); `look` = `troop:<kind>`.

- [ ] Test: `enemy troops fight` — config có 3 `enemyTroops` (một cận chiến, một đánh xa, một hồi máu của cùng phe), không `enemies` khác → `sim.enemies().length === 3`; chạy 60 s, tướng người chơi bị trúng đòn (`hp < maxHp`), lính hồi máu có sự kiện hồi máu cho đồng minh địch; cùng seed → cùng `result`.
- [ ] Test: `enemyTroops` có mà `enemies` rỗng thì không thêm `TRAINING_ENEMIES`.
- [ ] Code: chỉ số từ `troopStats(kind, level)`; tầm/nhịp từ `troopDef` (`melee` → tầm 70, xa → 300; nhịp `cooldownMs`; ra đòn sau `windupMs`; AoE `aoeRadius`; `heal` hồi đồng minh địch yếu nhất). Hành vi trong nhánh `u.team === 'enemy'` của `tick()` khi `u.troopKind !== null`. Sự kiện `hit` dùng `kind: 'enemy'`.
- [ ] `npm test` qua hết. Commit `Tuong dich: linh dich trong BattleSim`.

### Task 2: Ngữ cảnh tướng (HeroCtx)

**Files:** Modify `src/battle/BattleSim.ts`; Test `tests/enemyHero.test.ts`

**Interfaces — Produces:**
- `BattleConfig.enemyHero?: { heroId: HeroId; level: number; x: number; y: number; hpMult?: number; atkMult?: number }`
- `sim.foeHero: Unit | null`; `sim.heroIdOf(u: Unit): HeroId | null` (tướng hoặc phân thân của tướng).
- `sim.ctxRun<T>(side: 'player' | 'foe', fn: () => T): T` — chạy hàm trong ngữ cảnh một phe (để AI gọi `canSkill*`/`request*`).

- [ ] Test: `mirror duel` — mỗi tướng trong 6 tướng đấu chính nó (cấp 120, `enemyHero` cùng id cấp 120, không `enemies`), AI tự chạy; 90 s: trận kết thúc hoặc hết giờ, không lỗi, `pendingEvents()` hữu hạn, cùng seed → cùng `result`.
- [ ] Test: `foe uses skills` — Lữ Bố địch cấp 120: trong 60 s nhật ký có `heroSkill` với `unit === sim.foeHero.id`.
- [ ] Test: `low level foe` — Kael địch cấp 10 không có sự kiện `transform` hay `action: 'ultimate'` của tướng địch.
- [ ] Test: Diệp Phàm người chơi bị tướng địch hạ lần đầu thì có `revive`.
- [ ] Code: gom trạng thái theo phe vào `HeroCtx { hero, heroId, pending, comboHitsThisAction, moonDomainUntil, summonAt }`; `hero`/`heroId`/… thành getter của `this.cur`. `schedule()` lưu `this.cur`, khôi phục khi chạy. Ở mọi chỗ xử lý đơn vị bị đánh (sát thương, chết, đỡ, khiên, hồi sinh) và vòng đơn vị trong `tick()`, chuyển sang ngữ cảnh của đơn vị đó. Kiểm tra `team === 'hero'` / `'enemy'` mang nghĩa "phe mình/phe kia" đổi sang so với `cur.hero.team`; nghĩa "quái" đổi sang `isMonster(u)`. `cinematicUntil` kèm `cinematicBy` (mã đơn vị được cử động). Chiến thắng khi mọi đơn vị phe địch gục.
- [ ] Code: `foeAI()` mỗi bước (không chạy khi dừng hình): bộ 3 chiêu → chiêu 1, 2 khi `canSkillN().ok` và đối thủ gần nhất trong 260 px; chiêu 3 khi `ok`. Kael: tuyệt kỹ khi `ok`; Long Hóa khi máu < 60 % và chưa là rồng. Ngộ Không: phân thân khi `ok`, Đại Náo khi `ok`. Không có `rand` mới để trận cũ giữ nguyên.
- [ ] Test cũ qua. Commit `Tuong dich: ngu canh tuong va AI tuong dich`.

### Task 3: Đội địch theo ô

**Files:** Modify `src/config/territory.ts`, `tests/territory.test.ts`

**Interfaces — Produces:**
- `tileArmy(tile): { hero: { heroId: HeroId; level: number }; troops: { kind: number; level: number }[] } | null` — null khi `faction === 'wild'`.
- `tileEnemyLabel` hiện "Tướng X (cấp N), 2 Lính A, …" cho ô văn minh.

- [ ] Test: mọi ô phe văn minh có tướng thuộc `heroesOfCiv(faction)`, lính thuộc `civTroops(faction)`; ô thường 2 lính, tinh nhuệ 3, thủ phủ 4; cấp tướng = cấp ô; cùng ô → cùng kết quả; ô `wild` → `null`.
- [ ] Code: tướng chọn theo mã ô (băm chuỗi id) khi phe có nhiều tướng; cấp lính `max(1, round(level / 4))` (trần 30).
- [ ] Commit `Tuong dich: doi dich theo o`.

### Task 4: Vẽ tướng và lính địch, nối vào Viễn chinh

**Files:** Modify `src/scenes/ArenaScene.ts`, `src/battle/ArmyRenderer.ts` (nếu cần), `src/ui/territory/TerritoryView.ts` (nhãn)

- [ ] ArenaScene: ô có `tileArmy` thì truyền `enemyHero`/`enemyTroops` (vị trí phía phải, y rải trong sàn), nạp tranh của tướng địch. Tướng địch vẽ bằng bộ rig riêng theo `heroIdOf`, lật hướng theo `facing`; hiệu ứng chiêu theo `heroIdOf(attacker)` thay cho `this.heroId`. Lính địch vẽ bằng tranh `troop_<kind>`; thanh máu đỏ.
- [ ] Mở `http://localhost:5173/?dev`, chiếm vùng kề một nền văn minh, đánh một ô: tướng địch tung chiêu, lính địch đánh. Xem cả 375×812.
- [ ] `npm run typecheck`, `npm test`. Commit `Tuong dich: ve tuong va linh dich`.
