# Graph Report - src  (2026-12-18)

## Corpus Check
- 140 files · ~299,696 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 1 file(s) not represented in the graph (top: (none) 1)

## Summary
- 2255 nodes · 8364 edges · 71 communities (54 shown, 17 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 455 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Mô phỏng trận đánh
- Công trình và tiến hóa
- Tướng và quân viễn chinh
- Combo chiêu và phòng thử hoạt ảnh
- Giao diện học và thi
- HUD và bảng thông tin
- Rig sprite sheet và rừng
- Lõi mô phỏng phòng thủ
- Kiểu dữ liệu dịch vụ học
- Ngộ Không biểu diễn
- Tướng ba chiêu trong đấu trường
- Dữ liệu phòng thủ
- Cảnh đấu trường
- Hiển thị công trình
- Modal và tiện ích DOM
- Cảnh phòng thủ
- Lưu trữ và kiểm tra bản lưu
- Logic lãnh thổ
- Tranh Kael và rig địch
- Phòng thử Ngộ Không
- Khởi động và API
- Ngân hàng câu hỏi theo môn
- Quản lý quân và tự đánh
- Rig sheet tướng
- Hiệu ứng giao tranh
- Đồng bộ đám mây
- Hiển thị quân phòng thủ
- Cầu nguyện gacha
- Cảnh thế giới
- Quản lý lãnh thổ
- Quản lý công trình
- Quản lý tướng
- HUD đấu trường
- Tranh công trình và lưới iso
- Nhiệm vụ hằng ngày và tháp
- Hiển thị tướng phụ
- Đặt công trình trên lưới
- Tướng đi dạo trong làng
- Hiệu ứng chiêu đấu trường
- Nguồn câu hỏi API
- Nạp tranh lúc khởi động
- Tháp thử thách
- Texture vẽ bằng code
- Điều khiển camera
- Màn hình tài khoản và quân
- HUD phòng thủ
- Ngữ cảnh game và phần thưởng
- Chương trình học
- Tranh Ngộ Không
- Bảng chiến dịch
- Quản lý gacha
- Hiển thị lãnh thổ
- Âm thanh
- Dịch vụ học
- Dữ liệu chiến dịch
- Dịch vụ thi
- Quản lý tài nguyên
- Dịch vụ bài học
- Hiển thị quân
- Phòng thủ phụ B
- Phòng thủ phụ C
- Biểu diễn tướng Kael
- Câu hỏi cục bộ
- Ôn tập
- Cài đặt giao tranh
- Menu triệu hồi
- Mô phỏng trận phụ
- Lãnh thổ phụ A
- Lãnh thổ phụ B

## God Nodes (most connected - your core abstractions)
1. `BattleSim` - 181 edges
2. `h()` - 156 edges
3. `DefenseSim` - 124 edges
4. `game()` - 95 edges
5. `ArenaScene` - 72 edges
6. `HeroId` - 63 edges
7. `Resources` - 61 edges
8. `FightFx` - 60 edges
9. `DefenseScene` - 59 edges
10. `getDef()` - 57 edges

## Surprising Connections (you probably didn't know these)
- `HeroCtx` --references--> `HeroId`  [EXTRACTED]
  battle/BattleSim.ts → config/heroes.ts
- `WarOrderSpec` --references--> `Resources`  [EXTRACTED]
  config/defense.ts → core/types.ts
- `heroesFor()` --indirect_call--> `heroUsable()`  [INFERRED]
  systems/SaveManager.ts → config/exclusive.ts
- `provider()` --calls--> `QuestionBankProvider`  [EXTRACTED]
  core/GameContext.ts → systems/learning/QuestionBankProvider.ts
- `DailyQuestDef` --references--> `Resources`  [EXTRACTED]
  systems/DailyQuestManager.ts → core/types.ts

## Import Cycles
- None detected.

## Communities (71 total, 17 thin omitted)

### Community 0 - "Mô phỏng trận đánh"
Cohesion: 0.06
Nodes (12): BattleSim, hitFoe(), fx(), area(), clampDrop(), mulberry32(), noPending(), forestIdOf() (+4 more)

### Community 1 - "Công trình và tiến hóa"
Cohesion: 0.07
Nodes (73): BUILDING_LIST, BuildingCategory, BuildingDef, BUILDINGS, CATEGORY_LABELS, costFor(), forgePower(), getDef() (+65 more)

### Community 2 - "Tướng và quân viễn chinh"
Cohesion: 0.05
Nodes (60): CivChoice, DefenseResult, SUMMON_COST_GROWTH, TROOP_DEFS, TROOP_GROWTH_PER_LEVEL, TROOP_IDS, TROOP_MAX_LEVEL, TroopBaseStats (+52 more)

### Community 3 - "Combo chiêu và phòng thử hoạt ảnh"
Cohesion: 0.09
Nodes (39): actionCues(), actionDuration(), ActionPose, actionPose(), CueType, BASIC_DURATION, buildCombo(), clamp01() (+31 more)

### Community 4 - "Giao diện học và thi"
Cohesion: 0.06
Nodes (56): files, hasLessonFile(), loaders, loadLesson(), lessonNo(), Block, BOX_TITLES, BoxKind (+48 more)

### Community 5 - "HUD và bảng thông tin"
Cohesion: 0.08
Nodes (41): ProductionSpec, StatLine, RESOURCE_INFO, ResourceInfo, STARTING_RESOURCES, EventBus, RESOURCE_TYPES, ResourceType (+33 more)

### Community 6 - "Rig sprite sheet và rừng"
Cohesion: 0.06
Nodes (47): UnitAction, FileSet, cutSheet(), ensureForestSheets(), finish(), start(), hasSheet(), info (+39 more)

### Community 8 - "Kiểu dữ liệu dịch vụ học"
Cohesion: 0.06
Nodes (49): AutoSummonInput, TroopDef, AdventureStageDef, MarketOfferDef, WishBoxDef, FactionId, TowerReward, bus (+41 more)

### Community 9 - "Ngộ Không biểu diễn"
Cohesion: 0.08
Nodes (39): sfx, CloudMove, WukongHitKind, CommanderSkillCast, Fx, DEFAULTS, FightSettings, fightSettings() (+31 more)

### Community 10 - "Tướng ba chiêu trong đấu trường"
Cohesion: 0.07
Nodes (45): ActionKind, AnyHitKind, ARENA, DashMove, DragonFxKind, DragonHitKind, ENEMY_PUNCH, HeroCtx (+37 more)

### Community 11 - "Dữ liệu phòng thủ"
Cohesion: 0.07
Nodes (44): BASTION_TARGET, CASTLE_TARGET, DEF_MAX_FRAME_MS, DEF_STEP_MS, DefenseClone, DefenseHeroFxKind, DefenseSide, ENEMY_CASTLE_TARGET (+36 more)

### Community 12 - "Cảnh đấu trường"
Cohesion: 0.10
Nodes (4): Unit, PerformCtx, TileDef, ArenaScene

### Community 13 - "Hiển thị công trình"
Cohesion: 0.11
Nodes (4): scaffoldFor(), BuildingView, formatShort(), Effects

### Community 14 - "Modal và tiện ích DOM"
Cohesion: 0.10
Nodes (30): currentAccount(), logout(), setAccount(), SUBJECT_IDS, SUBJECTS, CHAPTER_PASS, levelFromXp(), xpForLevel() (+22 more)

### Community 15 - "Cảnh phòng thủ"
Cohesion: 0.10
Nodes (4): AllyHeroUnit, AllyVisualEvent, parseCivLook(), DefenseScene

### Community 16 - "Lưu trữ và kiểm tra bản lưu"
Cohesion: 0.10
Nodes (35): HERO_OWNERS, heroAllowedFor(), HeroesLike, heroUsable(), stripExclusiveHeroes(), applyCiv(), claimDeviceSave(), clamp() (+27 more)

### Community 17 - "Logic lãnh thổ"
Cohesion: 0.07
Nodes (38): ARMY_HERO_POS, ARMY_POWER, ARMY_TROOP_POS, BASE_PER_HOUR, CAPITAL_REGION_BONUS, CAPITAL_SELF_MULT, CIV_RING, floorOfLevel() (+30 more)

### Community 18 - "Tranh Kael và rig địch"
Cohesion: 0.11
Nodes (25): EnemyRig, EnemyState, Look, lookOf(), LOOKS, KaelRig, RigState, FOREST_UNITS (+17 more)

### Community 19 - "Phòng thử Ngộ Không"
Cohesion: 0.14
Nodes (5): WukongPerformer, WukongLabScene, scrub(), seg(), toggle()

### Community 20 - "Khởi động và API"
Cohesion: 0.10
Nodes (27): accountApi, ApiError, AuthResult, RemoteSave, request(), SyncState, setGame(), SaveData (+19 more)

### Community 21 - "Ngân hàng câu hỏi theo môn"
Cohesion: 0.08
Nodes (22): EXAM, ExamFormat, extraChapter(), lhp, SubjectDef, ttnh, ttnhExamBank(), vimo (+14 more)

### Community 22 - "Quản lý quân và tự đánh"
Cohesion: 0.10
Nodes (14): pickAutoSummonKind(), canPay(), isMeleeDps(), isRangedDps(), isSupport(), isTank(), clampLevel(), round10() (+6 more)

### Community 23 - "Rig sheet tướng"
Cohesion: 0.09
Nodes (20): CommanderSkillKind, HERO_TINT, HERO_VFX_KEYS, heroSaintSkillsSheetKey(), HeroSheetRig, HeroSheetUpdate, heroSkillsSheetKey(), heroTierSheetKey() (+12 more)

### Community 24 - "Hiệu ứng giao tranh"
Cohesion: 0.17
Nodes (3): easeOut(), FightFx, f

### Community 25 - "Đồng bộ đám mây"
Cohesion: 0.12
Nodes (9): CloudSync, ActiveAccount, planStartSave(), StartPlan, setHeroViewer(), openAccountSave(), openSave(), bodyOf() (+1 more)

### Community 26 - "Hiển thị quân phòng thủ"
Cohesion: 0.11
Nodes (25): ArmySource, META, TroopSheetMeta, TroopSlot, TroopView, TroopUnit, TroopVisualEvent, DefenseUnit (+17 more)

### Community 27 - "Cầu nguyện gacha"
Cohesion: 0.12
Nodes (28): CivDef, CIVS, BOX_CIV_BIAS, DAILY_SPIN_CAP, FREE_SPIN_CORRECT, LEGENDARY_PITY, MARKET_OFFERS, MARKET_TIMES (+20 more)

### Community 28 - "Cảnh thế giới"
Cohesion: 0.16
Nodes (3): game(), WorldScene, footprintCenter()

### Community 29 - "Quản lý lãnh thổ"
Cohesion: 0.14
Nodes (3): tileBaseRate(), mulberry32(), TerritoryManager

### Community 31 - "Quản lý tướng"
Cohesion: 0.17
Nodes (8): BattleConfig, CommanderState, DefenseConfig, HeroId, heroTierOf(), TeamMemberSpec, HeroProgress, HeroManager

### Community 32 - "HUD đấu trường"
Cohesion: 0.13
Nodes (5): BattleResult, ArenaHud, mkAutoChip(), stat(), fmtTime()

### Community 33 - "Tranh công trình và lưới iso"
Cohesion: 0.15
Nodes (23): GRID_ORIGIN_X, GRID_ORIGIN_Y, TILE_HALF_H, TILE_HALF_W, axisLine(), depthFor(), footprintBottom(), gridToWorld() (+15 more)

### Community 34 - "Nhiệm vụ hằng ngày và tháp"
Cohesion: 0.11
Nodes (26): highestTowerFloor(), isBossFloor(), round10(), towerLevel(), towerReward(), towerRewardId(), CAMPAIGN_CHAPTERS, CAMPAIGN_STAGES (+18 more)

### Community 36 - "Đặt công trình trên lưới"
Cohesion: 0.17
Nodes (5): GridPoint, clampToGrid(), footprintCorners(), GridOverlay, PlacementController

### Community 37 - "Tướng đi dạo trong làng"
Cohesion: 0.15
Nodes (10): worldToGrid(), worldToTile(), BlockedFn, DIRS, findPath(), free(), inside(), nearestFreeTile() (+2 more)

### Community 38 - "Hiệu ứng chiêu đấu trường"
Cohesion: 0.22
Nodes (6): BattleEvent, DefenseEvent, shakeScreen(), skillDef(), shake(), mixHex()

### Community 39 - "Nguồn câu hỏi API"
Cohesion: 0.16
Nodes (5): ApiLearningConfig, ApiLearningProvider, QuestionBankProvider, AnswerResult, LearningQuestion

### Community 40 - "Nạp tranh lúc khởi động"
Cohesion: 0.25
Nodes (14): preloadArmyAssets(), isSheetHero(), preloadSheetHero(), hasOrQueued(), preloadSubHeroes(), allBuildingTextureKeys(), formKey(), allFrames() (+6 more)

### Community 41 - "Tháp thử thách"
Cohesion: 0.13
Nodes (19): EnemySpec, AdventureEnemyPlacement, adventureUnits(), ForestUnitId, rosterUnits(), ELITES, REGULARS, rng() (+11 more)

### Community 42 - "Texture vẽ bằng code"
Cohesion: 0.14
Nodes (17): probeForestSheets(), Box, boxBounds(), createFxTextures(), createWallTextures(), drawStoneBox(), drawTrim(), line() (+9 more)

### Community 44 - "Màn hình tài khoản và quân"
Cohesion: 0.18
Nodes (18): authForm(), mount(), pickCiv(), setLabel(), showFatal(), signIn(), civTroops(), factionTroops() (+10 more)

### Community 45 - "HUD phòng thủ"
Cohesion: 0.16
Nodes (6): siegeFortress(), hasSkill(), DefenseHud, mkAutoBtn(), stat(), fmtTime()

### Community 46 - "Ngữ cảnh game và phần thưởng"
Cohesion: 0.12
Nodes (4): GameContext, provider(), RewardService, PlayerManager

### Community 47 - "Chương trình học"
Cohesion: 0.15
Nodes (3): LearningStats, Curriculum, pruneLearning()

### Community 48 - "Tranh Ngộ Không"
Cohesion: 0.18
Nodes (16): WukongRigState, cloudFrameAt(), cloudPlan(), frameAt(), frameName(), hasWukongFrame(), rowFrames(), TierData (+8 more)

### Community 49 - "Bảng chiến dịch"
Cohesion: 0.27
Nodes (19): setFightSetting(), adventureStagesOfChapter(), unclaimedQuestCount(), toggle(), rewardRow(), openCampaign(), civFortCard(), civFrontView() (+11 more)

### Community 50 - "Quản lý gacha"
Cohesion: 0.21
Nodes (6): WishBoxId, between(), dayKey(), GachaManager, rollRarity(), wishHeroPool()

### Community 51 - "Hiển thị lãnh thổ"
Cohesion: 0.17
Nodes (15): factionName(), raidStage(), flagOf(), fmtCountdown(), svg(), territoryView(), alerts(), detail() (+7 more)

### Community 54 - "Dữ liệu chiến dịch"
Cohesion: 0.20
Nodes (15): ADVENTURE_CHAPTERS, ADVENTURE_MAX_STAGE, ADVENTURE_STAGES, AdventureChapterDef, adventureEnemies(), adventureRepeatReward(), adventureRewardId(), adventureStage() (+7 more)

### Community 55 - "Dịch vụ thi"
Cohesion: 0.23
Nodes (4): SubjectId, ExamService, localDay(), ExamTabOptions

### Community 63 - "Câu hỏi cục bộ"
Cohesion: 0.33
Nodes (5): LocalQuizProvider, Pending, rand(), shuffle(), makeId()

### Community 64 - "Ôn tập"
Cohesion: 0.46
Nodes (8): reviewTab(), choose(), load(), onKey(), renderPreview(), renderStats(), renderTopics(), chip()

### Community 66 - "Cài đặt giao tranh"
Cohesion: 0.33
Nodes (6): FightSpeed, ArenaRosterId, ArenaData, CampaignStageDef, ArenaHudCallbacks, DefenseHudCallbacks

### Community 69 - "Lãnh thổ phụ A"
Cohesion: 0.50
Nodes (4): buildTerritoryMap(), hp(), link(), round1()

## Knowledge Gaps
- **17 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `BattleSim` connect `Mô phỏng trận đánh` to `HUD đấu trường`, `Hiển thị tướng phụ`, `Hiệu ứng chiêu đấu trường`, `Tướng ba chiêu trong đấu trường`, `Dữ liệu phòng thủ`, `Cảnh đấu trường`, `Hiệu ứng giao tranh`, `Quản lý tướng`?**
  _High betweenness centrality (0.126) - this node is a cross-community bridge._
- **Should `Mô phỏng trận đánh` be split into smaller, more focused modules?**
  _Cohesion score 0.0566401340594889 - nodes in this community are weakly interconnected._
- **Why does `DefenseSim` connect `Lõi mô phỏng phòng thủ` to `Tướng và quân viễn chinh`, `Hiệu ứng chiêu đấu trường`, `Dữ liệu phòng thủ`, `HUD phòng thủ`, `Cảnh phòng thủ`, `Rig sheet tướng`, `Phòng thủ phụ A`, `Hiển thị quân phòng thủ`, `Phòng thủ phụ B`, `Phòng thủ phụ C`?**
  _High betweenness centrality (0.080) - this node is a cross-community bridge._
- **Should `Công trình và tiến hóa` be split into smaller, more focused modules?**
  _Cohesion score 0.06520247083047358 - nodes in this community are weakly interconnected._
- **Why does `game()` connect `Cảnh thế giới` to `Công trình và tiến hóa`, `Tướng và quân viễn chinh`, `Giao diện học và thi`, `HUD và bảng thông tin`, `Tướng ba chiêu trong đấu trường`, `Cảnh đấu trường`, `Modal và tiện ích DOM`, `Cảnh phòng thủ`, `Logic lãnh thổ`, `Tranh Kael và rig địch`, `Khởi động và API`, `Hiển thị quân phòng thủ`, `Cầu nguyện gacha`, `Tranh công trình và lưới iso`, `Nhiệm vụ hằng ngày và tháp`, `Hiển thị tướng phụ`, `Đặt công trình trên lưới`, `Tướng đi dạo trong làng`, `Màn hình tài khoản và quân`, `Bảng chiến dịch`, `Hiển thị lãnh thổ`, `Dữ liệu chiến dịch`, `Phòng thủ phụ B`, `Phòng thủ phụ C`, `Ôn tập`, `Menu triệu hồi`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
- **Should `Tướng và quân viễn chinh` be split into smaller, more focused modules?**
  _Cohesion score 0.05220288781932617 - nodes in this community are weakly interconnected._
- **Should `Combo chiêu và phòng thử hoạt ảnh` be split into smaller, more focused modules?**
  _Cohesion score 0.08567774936061381 - nodes in this community are weakly interconnected._