# Graph Report - src  (2026-12-28)

## Corpus Check
- 518 files · ~821,152 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 1 file(s) not represented in the graph (top: (none) 1)

## Summary
- 7246 nodes · 30657 edges · 111 communities (109 shown, 2 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 1947 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `13145062`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- BattleSim
- toField
- HitFeel.ts
- core.ts
- formatNumber
- DefenseSim
- sprite
- DefenseSim.ts
- CameraController
- AnimLabScene.ts
- DefenseScene.ts
- AssaultSim.ts
- h
- arenaKit.ts
- dealDamage
- fightSettings.ts
- ref_phaser
- config/heroes.ts
- getDef
- garrison.ts
- EquipmentManager.ts
- HeroFieldScene
- GridPoint
- tideBoss.ts
- kael/vfx.ts
- createStage
- territory.ts
- thanhsuong/vfx.ts
- .tick
- subjects.ts
- rand
- GridPoint
- PvpPanel.ts
- act
- config/tide.ts
- GachaManager
- Curriculum
- VillageLife.ts
- WukongLabScene.ts
- ArenaScene.ts
- BuildingView
- kim.ts
- tideEvents.ts
- DefenseSim.ts
- Sfx.ts
- giacatluong/vfx.ts
- VillageLife
- TerritoryManager
- wukong/vfx.ts
- sprite
- battle/defense/fort.ts
- AssaultSim
- chartFigure.ts
- .constructor
- SaveManager
- MineCrew
- .enemies
- SaveData
- Art
- assault.ts
- ShikigamiRenderer.ts
- army.ts
- curtainInfo.ts
- AssaultManager
- .paint
- defenseShiki.ts
- BlessingId
- ref_phaser
- TerritoryManager.ts
- arenaKitOf
- moneyMaking
- core/types.ts
- diepham/vfx.ts
- BattleSim.ts
- lightArcs.ts
- FightFx
- AssaultSim
- WitsFlow
- makeTex
- villageGen.ts
- easeOut
- SubjectId
- buildTerritoryMap
- main.ts
- ArenaScene
- button
- HeroId
- CampaignMap.ts
- TroopManager
- outcome.ts
- forest.ts
- DefenseScene
- index.ts
- RaidGrid
- models/stage.ts
- blockchain.ts
- openLearning
- offThreadImages.ts
- allyKit.ts
- pvpVillage.ts
- forest.ts
- SaveManager.ts
- damageUnit
- ExamService.ts
- buildings.ts
- pictures.ts
- tileWaves
- assault/types.ts
- WitsDuel
- VillageHero
- arrange.ts

## God Nodes (most connected - your core abstractions)
1. `h()` - 421 edges
2. `BattleSim` - 282 edges
3. `DefenseSim` - 266 edges
4. `game()` - 243 edges
5. `clamp01()` - 188 edges
6. `HeroId` - 185 edges
7. `easeOut()` - 170 edges
8. `makeTex()` - 168 edges
9. `sprite()` - 153 edges
10. `Unit` - 142 edges

## Surprising Connections (you probably didn't know these)
- `Drop` --references--> `HeroId`  [EXTRACTED]
  battle/assault/autoRaid.ts → config/heroes.ts
- `line()` --calls--> `toField()`  [EXTRACTED]
  scenes/assault/village.ts → battle/assault/grid.ts
- `Landing` --references--> `TeamMemberSpec`  [EXTRACTED]
  battle/assault/waves.ts → config/teamSynergy.ts
- `AutoSummonInput` --references--> `Resources`  [EXTRACTED]
  battle/autoBattle.ts → core/types.ts
- `go()` --calls--> `fightSettings()`  [EXTRACTED]
  ui/panels/learning/Experiments.ts → battle/fightSettings.ts

## Import Cycles
- 2-file cycle: `scenes/arena/events.ts -> scenes/arena/stage.ts -> scenes/arena/events.ts`
- 2-file cycle: `battle/arena/allies.ts -> battle/arena/combat.ts -> battle/arena/allies.ts`
- 2-file cycle: `battle/arena/bosses/core.ts -> battle/arena/bosses/frost.ts -> battle/arena/bosses/core.ts`
- 2-file cycle: `battle/arena/bosses/core.ts -> battle/arena/bosses/inferno.ts -> battle/arena/bosses/core.ts`
- 2-file cycle: `battle/arena/bosses/core.ts -> battle/arena/bosses/pharaoh.ts -> battle/arena/bosses/core.ts`
- 2-file cycle: `battle/arena/bosses/core.ts -> battle/arena/bosses/shadow.ts -> battle/arena/bosses/core.ts`
- 2-file cycle: `battle/arena/bosses/core.ts -> battle/arena/bosses/treant.ts -> battle/arena/bosses/core.ts`
- 2-file cycle: `battle/arena/bosses/core.ts -> battle/arena/bosses/vominh.ts -> battle/arena/bosses/core.ts`
- 2-file cycle: `battle/arena/bosses/core.ts -> battle/arena/combat.ts -> battle/arena/bosses/core.ts`
- 2-file cycle: `battle/arena/bosses/core.ts -> battle/arena/troops.ts -> battle/arena/bosses/core.ts`
- 2-file cycle: `battle/arena/combat.ts -> battle/arena/enemies.ts -> battle/arena/combat.ts`
- 2-file cycle: `battle/arena/combat.ts -> battle/arena/troops.ts -> battle/arena/combat.ts`
- 2-file cycle: `battle/arena/combat.ts -> battle/heroes/kael/arena.ts -> battle/arena/combat.ts`
- 2-file cycle: `battle/arena/combat.ts -> battle/heroes/megumi/arena.ts -> battle/arena/combat.ts`
- 2-file cycle: `battle/arena/combat.ts -> battle/heroes/wukong/arena.ts -> battle/arena/combat.ts`
- 2-file cycle: `battle/arena/enemies.ts -> battle/arena/troops.ts -> battle/arena/enemies.ts`
- 2-file cycle: `battle/heroes/arenaKit.ts -> battle/heroes/chucuoi/arena.ts -> battle/heroes/arenaKit.ts`
- 2-file cycle: `battle/heroes/arenaKit.ts -> battle/heroes/diepham/arena.ts -> battle/heroes/arenaKit.ts`
- 2-file cycle: `battle/heroes/arenaKit.ts -> battle/heroes/duongtien/arena.ts -> battle/heroes/arenaKit.ts`
- 2-file cycle: `battle/heroes/arenaKit.ts -> battle/heroes/giacatluong/arena.ts -> battle/heroes/arenaKit.ts`

## Communities (111 total, 2 thin omitted)

### Community 0 - "BattleSim"
Cohesion: 0.03
Nodes (23): BossKit, BossProp, HexState, Shove, backOff(), separate(), TerrainField, AllyHeroUnit (+15 more)

### Community 1 - "toField"
Cohesion: 0.06
Nodes (44): PHARAOH, BossZone, setupKeepers(), toField(), place(), setupHome(), TideZone, setupVillage() (+36 more)

### Community 2 - "HitFeel.ts"
Cohesion: 0.13
Nodes (9): HEAVY, HEAVY_KINDS, HitFeel, Impact, LIGHT, MEDIUM, MEDIUM_KINDS, NONE (+1 more)

### Community 3 - "core.ts"
Cohesion: 0.04
Nodes (120): act(), appear(), armor(), breakPoise(), checkPhase(), chill(), curse(), deathNear() (+112 more)

### Community 4 - "formatNumber"
Cohesion: 0.04
Nodes (114): logout(), AgeDef, ageEmblem(), ageLevel(), ageOf(), ageRewardId(), AGES, BUILDING_LIST (+106 more)

### Community 5 - "DefenseSim"
Cohesion: 0.03
Nodes (33): BlessingState, reviveCommander(), pickRouteY(), addMiner(), foeSummon(), foeTroop(), holdLine(), laneEconomy() (+25 more)

### Community 6 - "sprite"
Cohesion: 0.05
Nodes (130): hienHoa(), lucDao(), quake(), Ctx, curve(), EYE, lens(), plume() (+122 more)

### Community 7 - "DefenseSim.ts"
Cohesion: 0.04
Nodes (110): heroWindupMs(), makeCommanderState(), spawnSiegeBoss(), BASTION_TARGET, CAMP_TARGET, CASTLE_TARGET, CommanderSkillCast, CommanderSkillKind (+102 more)

### Community 9 - "AnimLabScene.ts"
Cohesion: 0.06
Nodes (67): bodyH(), HeroPerformer, KaelRig, RigState, SubRigEntry, actionCues(), actionDuration(), ActionPose (+59 more)

### Community 10 - "DefenseScene.ts"
Cohesion: 0.03
Nodes (95): music, ArmyRenderer, ArmySource, META, preloadArmyAssets(), TroopSheetMeta, TroopSlot, TroopView (+87 more)

### Community 11 - "AssaultSim.ts"
Cohesion: 0.06
Nodes (97): MID, RaidHero, SOFT_CASTS, houseTaken(), towerBoost(), against(), garrisonAct(), heroReady() (+89 more)

### Community 12 - "h"
Cohesion: 0.04
Nodes (97): action(), glyph(), localOnly, shapes, showBasics(), showTitle(), utilityButtons(), refresh() (+89 more)

### Community 13 - "arenaKit.ts"
Cohesion: 0.10
Nodes (71): Friend, friends(), heal(), healTroops(), hinder(), isUnit(), push(), revive() (+63 more)

### Community 14 - "dealDamage"
Cohesion: 0.11
Nodes (70): cutAction(), dealDamage(), heroAttack(), noteMahoragaParried(), resolveTarget(), startBasic(), castSkill(), isBoss() (+62 more)

### Community 15 - "fightSettings.ts"
Cohesion: 0.07
Nodes (23): applyVolume(), audioCore(), Core, onRunning, suspendAudio(), unlockAudio(), whenAudioRuns(), setupGameAudio() (+15 more)

### Community 16 - "ref_phaser"
Cohesion: 0.06
Nodes (61): BUILDINGS, CAMERA, MAP_IMAGE_H, MAP_IMAGE_W, FIELD_H, FIELD_W, groundKey(), HouseView (+53 more)

### Community 17 - "config/heroes.ts"
Cohesion: 0.04
Nodes (97): Threat, FightSpeed, Body, impactArt, Point, SKILL_ART, DIEPHAM_SAINT_SKILLS, DIEPHAM_TUNING (+89 more)

### Community 18 - "getDef"
Cohesion: 0.11
Nodes (3): BuildingManager, plus(), inBounds()

### Community 19 - "garrison.ts"
Cohesion: 0.13
Nodes (33): civTroops(), armySpace(), buildingRole(), canGuard(), homeGuardSpace(), GuardSave, preset(), arrangeGuard() (+25 more)

### Community 20 - "EquipmentManager.ts"
Cohesion: 0.05
Nodes (23): ItemCastFx, ITEM_FIRST_MS, ItemBannerCurrency, ItemId, itemPower(), EquipmentSave, between(), defaultEquipment() (+15 more)

### Community 21 - "HeroFieldScene"
Cohesion: 0.08
Nodes (4): WukongRig, FieldHud, HeroFieldScene, ItemStrip

### Community 22 - "GridPoint"
Cohesion: 0.13
Nodes (6): GridPoint, clampToGrid(), worldToGrid(), worldToTile(), GridOverlay, PlacementController

### Community 23 - "tideBoss.ts"
Cohesion: 0.06
Nodes (46): tidePace(), targetId(), Body, aims(), BOSS_TRAITS, bossAct(), checkPhase(), choose() (+38 more)

### Community 24 - "kael/vfx.ts"
Cohesion: 0.08
Nodes (74): f, brush(), Coat, Ctx, EMBER_COATS, grad(), HEAD, inkArt() (+66 more)

### Community 25 - "createStage"
Cohesion: 0.14
Nodes (12): choices(), societyLayers(), pick(), createStage(), draw(), loop(), place(), BODIES (+4 more)

### Community 26 - "territory.ts"
Cohesion: 0.07
Nodes (29): TROOP_DEFS, ARMY_HERO_POS, ARMY_POWER, ARMY_TROOP_POS, BASE_PER_HOUR, BOSS_TILE, CAPITAL_BOSS, CAPITAL_SELF_MULT (+21 more)

### Community 27 - "thanhsuong/vfx.ts"
Cohesion: 0.05
Nodes (121): HeroCueKind, LabelLook, LABELS, vfx, vfx, vfx, texDrop(), texLotus() (+113 more)

### Community 28 - ".tick"
Cohesion: 0.11
Nodes (34): hold(), announceShot(), bossSkill(), ok(), dodging(), enemyPunch(), isRising(), poison() (+26 more)

### Community 29 - "subjects.ts"
Cohesion: 0.07
Nodes (18): EXAM, ExamFormat, extraChapter(), lhp, SUBJECT_IDS, SubjectDef, triet, ttnh (+10 more)

### Community 30 - "rand"
Cohesion: 0.10
Nodes (58): claw(), Ctx, DRAGON_KINDS, DragonKind, DragonSkin, INK, lock(), Scene (+50 more)

### Community 31 - "GridPoint"
Cohesion: 0.09
Nodes (4): LayoutSave, LayoutEditor, along(), LayoutController

### Community 32 - "PvpPanel.ts"
Cohesion: 0.04
Nodes (146): HomeSide, setFightSetting(), chapterCivs(), chapterTitle(), starReward(), buildingImageUrl(), defenseReward(), SIEGE_FORTRESSES (+138 more)

### Community 33 - "act"
Cohesion: 0.15
Nodes (13): applyHeroLifesteal(), castTriSkill(), checkAutoShield(), cmdReady(), commanderAutoThink(), commanderTick(), defenseKitOf(), triAutoThink() (+5 more)

### Community 34 - "config/tide.ts"
Cohesion: 0.05
Nodes (70): BossState, Drop, dropLine(), edgeAt(), roomy(), spawnBeast(), VENOM, willRise() (+62 more)

### Community 35 - "GachaManager"
Cohesion: 0.19
Nodes (4): WishBoxId, between(), dayKey(), GachaManager

### Community 36 - "Curriculum"
Cohesion: 0.10
Nodes (5): GameContext, LearningStats, Curriculum, pruneLearning(), LessonService

### Community 37 - "VillageLife.ts"
Cohesion: 0.07
Nodes (44): COLORS, GRID_ORIGIN_X, GRID_ORIGIN_Y, GUEST_SAVE_KEY, MAP_TILES, TILE_HALF_H, TILE_HALF_W, AGE_DECOR (+36 more)

### Community 38 - "WukongLabScene.ts"
Cohesion: 0.07
Nodes (10): Fx, WukongPerformer, AnimLabScene, scrub(), seg(), toggle(), WukongLabScene, scrub() (+2 more)

### Community 39 - "ArenaScene.ts"
Cohesion: 0.04
Nodes (71): standing(), BattleSky, Brush, Image, prepare(), skyTextures(), lift(), HeroSheetRig (+63 more)

### Community 40 - "BuildingView"
Cohesion: 0.06
Nodes (10): scaffoldFor(), BuildingInstance, WorldScene, apply(), wallsShowingTimer(), BuildingView, formatShort(), Effects (+2 more)

### Community 41 - "kim.ts"
Cohesion: 0.24
Nodes (25): carved(), cast(), Ctx, ding(), fade(), glyph(), GLYPH_COUNT, GLYPHS (+17 more)

### Community 42 - "tideEvents.ts"
Cohesion: 0.08
Nodes (72): BossEvent, inZone(), BOSSES, bossMove(), ArtScene, BEAM_LAYERS, Blow, BLOWS (+64 more)

### Community 43 - "DefenseSim.ts"
Cohesion: 0.08
Nodes (59): arenaKit, canMegumiSkill(), canSubSummon(), commandShikis(), empowerShikis(), grandSummon(), nextShiki(), onShikiDeath() (+51 more)

### Community 44 - "Sfx.ts"
Cohesion: 0.04
Nodes (95): sfx, BattleEvent, DefenseEvent, FightSettings, playSkillFx(), diephamHitFx(), playSaintFx(), playSkillFx() (+87 more)

### Community 45 - "giacatluong/vfx.ts"
Cohesion: 0.12
Nodes (37): Ctx, Scene, texBagua(), texFan(), texFlag(), texGust(), texPlume(), texStar() (+29 more)

### Community 46 - "VillageLife"
Cohesion: 0.09
Nodes (13): ARRIVAL, ROLE_LINES, VillageNews, VillagerDef, villagerLine(), VillagerRole, villagerRoster(), VILLAGERS (+5 more)

### Community 47 - "TerritoryManager"
Cohesion: 0.14
Nodes (3): tileBaseRate(), mulberry32(), TerritoryManager

### Community 48 - "wukong/vfx.ts"
Cohesion: 0.10
Nodes (49): Ctx, curlLine(), drawStaff(), Lobe, lobes(), spiral(), texCloud(), texCurl() (+41 more)

### Community 49 - "sprite"
Cohesion: 0.06
Nodes (77): texRay(), Ambient, AmbientOpts, centers, live, markDomain(), moonAmbient(), banyan() (+69 more)

### Community 50 - "battle/defense/fort.ts"
Cohesion: 0.03
Nodes (113): aimFort(), buildBlock(), buildCost(), buildFort(), callEngine(), canEdit(), combatHurtTrap(), emit() (+105 more)

### Community 51 - "AssaultSim"
Cohesion: 0.05
Nodes (11): AutoRaid, playOut(), tapGap(), quitAsk(), VillageView, line(), AssaultScene, AssaultHud (+3 more)

### Community 52 - "chartFigure.ts"
Cohesion: 0.20
Nodes (15): crossing(), CurveShape, line(), Shifts, color(), draw(), dot(), label() (+7 more)

### Community 53 - ".constructor"
Cohesion: 0.09
Nodes (22): kill(), addEnemyTroop(), addFoeHero(), foesLeft(), nextWaveOrWin(), restTeam(), spawnEnemySpecs(), spawnTamingBoss() (+14 more)

### Community 54 - "SaveManager"
Cohesion: 0.10
Nodes (14): CloudSync, pack(), ActiveAccount, setAccount(), planStartSave(), StartPlan, setHeroViewer(), openAccountSave() (+6 more)

### Community 55 - "MineCrew"
Cohesion: 0.20
Nodes (3): CrewMiner, MineCrew, ARENA_ECONOMY

### Community 56 - ".enemies"
Cohesion: 0.08
Nodes (76): nearest(), pickTarget(), beginCast(), commanderAtk(), dealHeroDamage(), gainEnergy(), tickStatuses(), siegeTick() (+68 more)

### Community 57 - "SaveData"
Cohesion: 0.08
Nodes (13): RemoteSave, provider(), RewardRecord, SaveData, dropOldest(), isDatedRewardId(), isEphemeralRewardId(), isLearnRewardId() (+5 more)

### Community 58 - "Art"
Cohesion: 0.12
Nodes (17): Art, Banyan, Claws, Cloud, Drake, Fist, Flare, Leaf (+9 more)

### Community 59 - "assault.ts"
Cohesion: 0.07
Nodes (26): RaidWave, BORDER, botVillageNo(), CHAPTER_NAMES, CIV_VILLAGES, FLYER, HEALER, LAYOUTS (+18 more)

### Community 60 - "ShikigamiRenderer.ts"
Cohesion: 0.10
Nodes (21): FlurryHit, FlurryPose, MAHORAGA_FLURRY, MAHORAGA_FLURRY_MS, sampleMahoragaFlurry(), FrameMeta, FRAMES, sheetKey() (+13 more)

### Community 61 - "army.ts"
Cohesion: 0.07
Nodes (49): rank(), AutoSummonInput, pickAutoSummonKind(), canPay(), isMeleeDps(), isRangedDps(), isSupport(), isTank() (+41 more)

### Community 62 - "curtainInfo.ts"
Cohesion: 0.10
Nodes (45): holdSide(), keepersOf(), layoutOfSide(), pvpSide(), RaidSide, rivalPower(), tideSide(), tilePlan() (+37 more)

### Community 63 - "AssaultManager"
Cohesion: 0.13
Nodes (5): GuardDesk, AssaultManager, GuardLayout, VillagePlan, Scouted

### Community 64 - ".paint"
Cohesion: 0.11
Nodes (21): AllyVisualEvent, heroVfx(), castName(), dashSpan(), SubHeroRenderer, softly(), allyKitSkillName(), heroTop() (+13 more)

### Community 65 - "defenseShiki.ts"
Cohesion: 0.10
Nodes (45): act(), nearerSub(), taunter(), commanderAspd(), engineAct(), isEngine(), routeGoal(), laneAct() (+37 more)

### Community 66 - "BlessingId"
Cohesion: 0.10
Nodes (12): BLESSING_AUTO_MS, BLESSING_DEFENSE_WAVE, BLESSING_IDS, BLESSING_MAX, BlessingDef, BlessingId, BLESSINGS, BossRow (+4 more)

### Community 67 - "ref_phaser"
Cohesion: 0.04
Nodes (79): createFightTextures(), preloadFighters(), warmHeroArt(), reach, smooth(), stride(), BEATS, BREATH (+71 more)

### Community 68 - "TerritoryManager.ts"
Cohesion: 0.12
Nodes (14): CAPITAL_REGION_BONUS, FactionId, RAID_COOLDOWN_AFTER_LOSS_MS, RAID_FIRST_DELAY_MS, RAID_GAP_MIN_MS, RAID_GAP_SPAN_MS, RAID_WINDOW_MS, TERRAIN_RESOURCE (+6 more)

### Community 69 - "arenaKitOf"
Cohesion: 0.15
Nodes (12): autoShield(), raiseShield(), playerAutoThink(), arenaKitOf(), triAutoThink(), triFoeThink(), saintOutOfEnergy(), autoThink() (+4 more)

### Community 70 - "moneyMaking"
Cohesion: 0.47
Nodes (6): depositRounds(), moneyMultiplier(), moneyMaking(), n1(), show(), x()

### Community 71 - "core/types.ts"
Cohesion: 0.03
Nodes (140): PvpOutcome, PvpSettle, STAR_HEALTH_RATE, CIV_ORDER, CivDef, CIVS, WarOrderSpec, ITEM_IDS (+132 more)

### Community 72 - "diepham/vfx.ts"
Cohesion: 0.18
Nodes (24): texGlyph(), texPress(), bigFist(), CAST, dingKey(), Facing, FAR, followDing() (+16 more)

### Community 73 - "BattleSim.ts"
Cohesion: 0.04
Nodes (104): hurtAllyHero(), DOT_KINDS, itemHurt(), NO_ENERGY, SURE_HIT, skillAim(), BattleGuard, GUARD (+96 more)

### Community 74 - "lightArcs.ts"
Cohesion: 0.80
Nodes (3): arcSteps(), arcSweep(), useLightArcs()

### Community 75 - "FightFx"
Cohesion: 0.05
Nodes (43): civTintOfKind(), easeOut(), FightFx, HeroVfx, Beast, beast(), BeastOpts, drops() (+35 more)

### Community 76 - "AssaultSim"
Cohesion: 0.05
Nodes (11): AssaultSim, beastBite(), callPack(), TideShove, hurt(), RaidShot, lootTaken(), commanderDef() (+3 more)

### Community 77 - "WitsFlow"
Cohesion: 0.06
Nodes (21): barMs(), clamp(), freshScore(), levelHurt(), levelPower(), resolveAnswer(), tierOf(), veilMs() (+13 more)

### Community 78 - "makeTex"
Cohesion: 0.05
Nodes (88): Ctx, lacBird(), LEAF, leafPath(), S, texBark(), texCanopy(), texCrescent() (+80 more)

### Community 79 - "villageGen.ts"
Cohesion: 0.13
Nodes (23): ASSAULT, VillageLayout, isTower(), buildVillage(), best(), free(), levelOf(), put() (+15 more)

### Community 80 - "easeOut"
Cohesion: 0.09
Nodes (81): texSeal(), daoTroi(), hanhTuBi(), rise(), seal(), beamX(), glance(), step() (+73 more)

### Community 81 - "SubjectId"
Cohesion: 0.09
Nodes (24): DrillKind, DrillProgress, ExamRecord, SubjectId, DRILL_REWARD_BASE, DRILL_REWARD_PER_QUESTION, DrillAnswer, DrillFormula (+16 more)

### Community 82 - "buildTerritoryMap"
Cohesion: 0.67
Nodes (4): buildTerritoryMap(), hp(), link(), round1()

### Community 83 - "main.ts"
Cohesion: 0.03
Nodes (86): authForm(), backButton(), mount(), pickCiv(), pickSave(), saveCard(), setLabel(), showFatal() (+78 more)

### Community 84 - "ArenaScene"
Cohesion: 0.04
Nodes (23): DEFAULTS, fightSettings(), listeners, volume(), adventureEnemies(), adventureUnits(), ArenaRosterId, rosterUnits() (+15 more)

### Community 85 - "button"
Cohesion: 0.04
Nodes (98): byQuestion, LESSON_REFS, LessonRef, lessonRef(), SUBJECTS, ChapterDef, LessonDef, lessonNo() (+90 more)

### Community 86 - "HeroId"
Cohesion: 0.05
Nodes (22): crestTexture(), Body, clamp(), HeroSignature, Paint, star(), Strike, SWAYS (+14 more)

### Community 89 - "CampaignMap.ts"
Cohesion: 0.03
Nodes (140): ADVENTURE_CHAPTERS, ADVENTURE_MAX_STAGE, ADVENTURE_STAGES, AdventureChapterDef, AdventureChapterNo, AdventureEnemyPlacement, adventureRepeatReward(), adventureRewardId() (+132 more)

### Community 92 - "TroopManager"
Cohesion: 0.11
Nodes (7): CivChoice, CivId, HeroDef, CivSiegeFortressDef, unlockLevel(), DefenseData, TroopManager

### Community 93 - "outcome.ts"
Cohesion: 0.11
Nodes (29): RaidGoal, AfterBattle, OldMode, EventBus, GameEvents, Handler, LayoutAction, RaidJob (+21 more)

### Community 94 - "forest.ts"
Cohesion: 0.08
Nodes (30): BOSS_FALL_MS, cutSheet(), ensureForestSheets(), finish(), start(), hasSheet(), info, isVfx() (+22 more)

### Community 95 - "DefenseScene"
Cohesion: 0.06
Nodes (12): civFrontTitle(), clampCam(), fieldMaxX(), restCam(), viewSpan(), clearFort(), clearOutposts(), DefenseScene (+4 more)

### Community 96 - "index.ts"
Cohesion: 0.16
Nodes (9): loaders, chartFigure(), modelFigure(), MODELS, picture(), body(), cell(), placeFigures() (+1 more)

### Community 99 - "models/stage.ts"
Cohesion: 0.22
Nodes (14): LAYERS, at(), NAMES, spiral(), plant(), seed(), show(), tube() (+6 more)

### Community 100 - "blockchain.ts"
Cohesion: 0.17
Nodes (15): buildChain(), ChainBlock, chainValidity(), toyHash(), WaterPhase, waterPhase(), blockchain(), paint() (+7 more)

### Community 102 - "openLearning"
Cohesion: 0.09
Nodes (39): loadFigures(), files, hasLessonFile(), loaders, loadLesson(), Block, BOX_TITLES, BoxKind (+31 more)

### Community 104 - "offThreadImages.ts"
Cohesion: 0.19
Nodes (14): element(), freeSlot(), ImageFile, inTurn(), line, nextFrame(), OPTIONS, queued (+6 more)

### Community 105 - "allyKit.ts"
Cohesion: 0.06
Nodes (78): allyStrike(), marchAllyHeroes(), resolveAllyKitSkill(), spawnAllyHeroes(), startAllyKitSkill(), evadeAlly(), mustStay(), stepsIntoZone() (+70 more)

### Community 107 - "pvpVillage.ts"
Cohesion: 0.17
Nodes (20): ALL_TROOP_IDS, forgePower(), MAP_GROW, TEAM_SIZE, readGuardSave(), list(), hallLevel(), highest() (+12 more)

### Community 109 - "forest.ts"
Cohesion: 0.08
Nodes (22): ALL_SKILLS, baseSheets(), bossSheets(), ClipDef, DEFENSE_DIR, FOREST_DIR, FROST_DIR, FROST_SKILLS (+14 more)

### Community 110 - "SaveManager.ts"
Cohesion: 0.06
Nodes (57): LEGACY_TYPE_ORDER, LEGACY_SAVE_KEY, SAVE_BACKUP_KEY, SAVE_KEY, heroAllowedFor(), HeroesLike, heroUsable(), stripExclusiveHeroes() (+49 more)

### Community 112 - "damageUnit"
Cohesion: 0.09
Nodes (35): damageUnit(), foeTower(), hitFoeCastle(), killBounty(), noteMahoragaParried(), resolve(), subByTarget(), towers() (+27 more)

### Community 113 - "ExamService.ts"
Cohesion: 0.06
Nodes (18): ApiLearningConfig, ApiLearningProvider, LearningService, LocalQuizProvider, Pending, rand(), shuffle(), pickWrong() (+10 more)

### Community 115 - "buildings.ts"
Cohesion: 0.05
Nodes (77): BuildingCategory, BuildingDef, CATEGORY_LABELS, costFor(), getDef(), hasTierArt(), produce(), ProductionSpec (+69 more)

### Community 116 - "pictures.ts"
Cohesion: 0.27
Nodes (9): C, coin(), columns(), E(), O(), P(), person(), PICTURES (+1 more)

### Community 117 - "tileWaves"
Cohesion: 0.38
Nodes (10): asSpec(), floorOfLevel(), plainFloor(), tileBoss(), tileEnemies(), tileOpening(), tileUnits(), tileWaveCount() (+2 more)

### Community 118 - "assault/types.ts"
Cohesion: 0.05
Nodes (46): after, cellOf, cost, EDGE, head, HOP, LENGTH, NEIGHBOURS (+38 more)

### Community 121 - "WitsDuel"
Cohesion: 0.12
Nodes (9): ActionKind, MOVES, SKILL_IDS, WitsMove, witsMove(), witsSkill(), WitsTier, bite() (+1 more)

### Community 125 - "VillageHero"
Cohesion: 0.19
Nodes (5): findPath(), free(), inside(), randomFreeTile(), VillageHero

### Community 127 - "arrange.ts"
Cohesion: 0.12
Nodes (8): placeGuard(), removeGuard(), Pt, moveHome(), Aim, GuardArranger, POUR, LandingMark

## Knowledge Gaps
- **16 isolated node(s):** `Tide`, `Thunder`, `Scythe`, `Phoenix`, `Leaf` (+11 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 1194 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `BattleSim` connect `BattleSim` to `toField`, `core.ts`, `DefenseSim`, `h`, `arenaKit.ts`, `dealDamage`, `config/heroes.ts`, `EquipmentManager.ts`, `HeroFieldScene`, `.tick`, `ArenaScene.ts`, `tideEvents.ts`, `DefenseSim.ts`, `Sfx.ts`, `.constructor`, `MineCrew`, `army.ts`, `.paint`, `arenaKitOf`, `BattleSim.ts`, `WitsFlow`, `ArenaScene`, `HeroId`, `CampaignMap.ts`, `allyKit.ts`, `WitsDuel`?**
  _High betweenness centrality (0.080) - this node is a cross-community bridge._
- **What connects `Tide`, `Thunder`, `Scythe` to the rest of the system?**
  _16 weakly-connected nodes found - possible missing edges._
- **Should `BattleSim` be split into smaller, more focused modules?**
  _Cohesion score 0.03456419063975955 - nodes in this community are weakly interconnected._
- **Why does `h()` connect `h` to `BattleSim`, `core.ts`, `formatNumber`, `DefenseSim.ts`, `AnimLabScene.ts`, `ref_phaser`, `config/heroes.ts`, `HeroFieldScene`, `createStage`, `PvpPanel.ts`, `config/tide.ts`, `WukongLabScene.ts`, `battle/defense/fort.ts`, `AssaultSim`, `chartFigure.ts`, `army.ts`, `BlessingId`, `ref_phaser`, `moneyMaking`, `core/types.ts`, `WitsFlow`, `main.ts`, `ArenaScene`, `button`, `HeroId`, `CampaignMap.ts`, `outcome.ts`, `DefenseScene`, `index.ts`, `models/stage.ts`, `blockchain.ts`, `openLearning`, `allyKit.ts`, `buildings.ts`?**
  _High betweenness centrality (0.080) - this node is a cross-community bridge._
- **Should `toField` be split into smaller, more focused modules?**
  _Cohesion score 0.05948295584534431 - nodes in this community are weakly interconnected._
- **Why does `game()` connect `CampaignMap.ts` to `formatNumber`, `DefenseSim`, `DefenseSim.ts`, `DefenseScene.ts`, `h`, `ref_phaser`, `HeroFieldScene`, `GridPoint`, `territory.ts`, `GridPoint`, `PvpPanel.ts`, `VillageLife.ts`, `ArenaScene.ts`, `BuildingView`, `Sfx.ts`, `VillageLife`, `AssaultSim`, `army.ts`, `curtainInfo.ts`, `ref_phaser`, `core/types.ts`, `WitsFlow`, `main.ts`, `ArenaScene`, `button`, `TroopManager`, `outcome.ts`, `DefenseScene`, `openLearning`, `allyKit.ts`, `buildings.ts`, `VillageHero`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Should `HitFeel.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._