// ВНИМАНИЕ: файл сгенерирован скриптом scripts/build-presets.mjs (2026-12-29).
// Каталог проверен через API Modrinth: у каждого мода есть файл под указанные
// версию Minecraft и загрузчик, а обязательные зависимости (dep: true) включены
// в список и ставятся вместе со сборкой. Для сборок с CurseForge-модами
// используются проверенные прямые CDN-ссылки (скачивание без API-ключа).
// Правки вручную будут перезаписаны — меняйте SPECS в скрипте и пересобирайте.

export const PRESETS = [
  {
    "id": "fps-boost",
    "title": "Турбо FPS",
    "category": "Оптимизация",
    "tagline": "Максимальная плавность без потери картинки",
    "description": "Sodium, Lithium, FerriteCore и ещё десяток проверенных оптимизаций: выше FPS, стабильнее кадровое время и меньше фризов даже на слабом железе.",
    "mcVersion": "26.4.1",
    "loader": "fabric",
    "loaderVersion": "0.20.1",
    "accent": "#2fb8a6",
    "icon": "Gauge",
    "mods": [
      {
        "slug": "sodium",
        "name": "Sodium"
      },
      {
        "slug": "lithium",
        "name": "Lithium"
      },
      {
        "slug": "ferrite-core",
        "name": "FerriteCore"
      },
      {
        "slug": "sodium-extra",
        "name": "Sodium Extra"
      },
      {
        "slug": "iris",
        "name": "Iris Shaders"
      },
      {
        "slug": "immediatelyfast",
        "name": "ImmediatelyFast"
      },
      {
        "slug": "entityculling",
        "name": "Entity Culling"
      },
      {
        "slug": "dynamic-fps",
        "name": "Dynamic FPS"
      },
      {
        "slug": "c2me-fabric",
        "name": "Concurrent Chunk Management Engine (Fabric)"
      },
      {
        "slug": "badoptimizations",
        "name": "BadOptimizations"
      },
      {
        "slug": "clumps",
        "name": "Clumps"
      },
      {
        "slug": "scalablelux",
        "name": "ScalableLux"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      }
    ]
  },
  {
    "id": "creative-studio",
    "title": "Творческая мастерская",
    "category": "Креатив",
    "tagline": "Стройте быстрее: схематики, WorldEdit и полёт камеры",
    "description": "Набор для строителей и творческих режимов: Litematica и Axiom для больших проектов, WorldEdit, ReplayMod и Flashback для съёмки, Tweakeroo и синхронизация построек.",
    "mcVersion": "26.4.1",
    "loader": "fabric",
    "loaderVersion": "0.20.1",
    "accent": "#e3a65c",
    "icon": "Palette",
    "mods": [
      {
        "slug": "litematica",
        "name": "Litematica"
      },
      {
        "slug": "axiom",
        "name": "Axiom"
      },
      {
        "slug": "worldedit",
        "name": "WorldEdit"
      },
      {
        "slug": "iris",
        "name": "Iris Shaders"
      },
      {
        "slug": "malilib",
        "name": "MaLiLib"
      },
      {
        "slug": "tweakeroo",
        "name": "Tweakeroo"
      },
      {
        "slug": "minihud",
        "name": "MiniHUD"
      },
      {
        "slug": "syncmatica",
        "name": "Syncmatica"
      },
      {
        "slug": "item-scroller",
        "name": "Item Scroller"
      },
      {
        "slug": "gamma-utils",
        "name": "Gamma Utils (Fullbright)"
      },
      {
        "slug": "fancymenu",
        "name": "FancyMenu"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      },
      {
        "slug": "sodium",
        "name": "Sodium",
        "dep": true,
        "dependencyOf": "iris"
      },
      {
        "slug": "cloth-config",
        "name": "Cloth Config API",
        "dep": true,
        "dependencyOf": "gamma-utils"
      },
      {
        "slug": "melody",
        "name": "Melody",
        "dep": true,
        "dependencyOf": "fancymenu"
      },
      {
        "slug": "konkrete",
        "name": "Konkrete",
        "dep": true,
        "dependencyOf": "fancymenu"
      }
    ]
  },
  {
    "id": "adventure-call",
    "title": "Зов приключений",
    "category": "Приключение",
    "tagline": "Подземелья, руины и новые земли за каждым холмом",
    "description": "When Dungeons Arise, YUNG’s структуры и Dungeons and Taverns превращают обычный мир в книгу приключений, а Waystones и рюкзаки помогают не терять путь домой.",
    "mcVersion": "26.4.1",
    "loader": "fabric",
    "loaderVersion": "0.20.1",
    "accent": "#4aa3d8",
    "icon": "Compass",
    "mods": [
      {
        "slug": "terralith",
        "name": "Terralith"
      },
      {
        "slug": "structory",
        "name": "Structory"
      },
      {
        "slug": "moogs-voyager-structures",
        "name": "MVS - Moog's Voyager Structures"
      },
      {
        "slug": "mes-moogs-end-structures",
        "name": "MES - Moog's End Structures"
      },
      {
        "slug": "repurposed-structures-fabric",
        "name": "Repurposed Structures - Fabric"
      },
      {
        "slug": "betterend",
        "name": "BetterEnd"
      },
      {
        "slug": "betternether",
        "name": "BetterNether"
      },
      {
        "slug": "formations",
        "name": "Formations (Structure Library)"
      },
      {
        "slug": "formations-overworld",
        "name": "Formations Overworld"
      },
      {
        "slug": "formations-nether",
        "name": "Formations Nether"
      },
      {
        "slug": "nullscape",
        "name": "Nullscape"
      },
      {
        "slug": "waystones",
        "name": "Waystones"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      },
      {
        "slug": "lithostitched",
        "name": "Lithostitched",
        "dep": true,
        "dependencyOf": "terralith"
      },
      {
        "slug": "moogs-structure-lib",
        "name": "Moog's Structure Lib (moogs_structures)",
        "dep": true,
        "dependencyOf": "moogs-voyager-structures"
      },
      {
        "slug": "midnightlib",
        "name": "MidnightLib",
        "dep": true,
        "dependencyOf": "repurposed-structures-fabric"
      },
      {
        "slug": "worldweaver",
        "name": "World Weaver",
        "dep": true,
        "dependencyOf": "betterend"
      },
      {
        "slug": "bclib",
        "name": "BCLib",
        "dep": true,
        "dependencyOf": "betterend"
      },
      {
        "slug": "wunderlib",
        "name": "WunderLib",
        "dep": true,
        "dependencyOf": "betterend"
      },
      {
        "slug": "balm",
        "name": "Balm",
        "dep": true,
        "dependencyOf": "waystones"
      }
    ]
  },
  {
    "id": "server-toolkit",
    "title": "Серверный набор",
    "category": "Сервер",
    "tagline": "Стабильный TPS и порядок на общем сервере",
    "description": "Серверные оптимизации и утилиты: Krypton и C2ME для сети и чанков, Chunky для предгенерации, Spark для диагностики, Carpet и антиспам-утилиты для честной игры.",
    "mcVersion": "26.4.1",
    "loader": "fabric",
    "loaderVersion": "0.20.1",
    "accent": "#5b9bd5",
    "icon": "Server",
    "mods": [
      {
        "slug": "chunky",
        "name": "Chunky"
      },
      {
        "slug": "spark",
        "name": "spark"
      },
      {
        "slug": "c2me-fabric",
        "name": "Concurrent Chunk Management Engine (Fabric)"
      },
      {
        "slug": "lithium",
        "name": "Lithium"
      },
      {
        "slug": "ferrite-core",
        "name": "FerriteCore"
      },
      {
        "slug": "scalablelux",
        "name": "ScalableLux"
      },
      {
        "slug": "packet-fixer",
        "name": "Packet Fixer"
      },
      {
        "slug": "clumps",
        "name": "Clumps"
      },
      {
        "slug": "carpet",
        "name": "Carpet"
      },
      {
        "slug": "no-chat-reports",
        "name": "No Chat Reports"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      }
    ]
  },
  {
    "id": "smp-community",
    "title": "SMP: тёплый круг",
    "category": "SMP",
    "tagline": "Голос, метки и общие цели для дружного сервера",
    "description": "Всё, чтобы играть большой компанией: Simple Voice Chat и Plasmo Voice для общения, Jade и Xaero’s для ориентирования, Waystones, Open Parties and Claims и общие достижения.",
    "mcVersion": "26.4.1",
    "loader": "fabric",
    "loaderVersion": "0.20.1",
    "accent": "#3fae7a",
    "icon": "Users",
    "mods": [
      {
        "slug": "simple-voice-chat",
        "name": "Simple Voice Chat"
      },
      {
        "slug": "jade",
        "name": "Jade 🔍"
      },
      {
        "slug": "xaeros-minimap",
        "name": "Xaero's Minimap"
      },
      {
        "slug": "xaeros-world-map",
        "name": "Xaero's World Map"
      },
      {
        "slug": "appleskin",
        "name": "AppleSkin"
      },
      {
        "slug": "mouse-tweaks",
        "name": "Mouse Tweaks"
      },
      {
        "slug": "waystones",
        "name": "Waystones"
      },
      {
        "slug": "ping-wheel",
        "name": "Ping Wheel"
      },
      {
        "slug": "chat-heads",
        "name": "Chat Heads"
      },
      {
        "slug": "presence-footsteps",
        "name": "Presence Footsteps"
      },
      {
        "slug": "sound-physics-remastered",
        "name": "Sound Physics Remastered"
      },
      {
        "slug": "plasmo-voice",
        "name": "Plasmo Voice"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      },
      {
        "slug": "balm",
        "name": "Balm",
        "dep": true,
        "dependencyOf": "waystones"
      }
    ]
  },
  {
    "id": "horror-night",
    "title": "Ночь страха",
    "category": "Хоррор",
    "tagline": "То, что прячется в тумане, уже рядом",
    "description": "Атмосферный хоррор для игры с друзьями или в одиночку: From The Fog, Cave Dweller, Mutant Monsters и другие существа, от которых хочется включить свет.",
    "mcVersion": "1.21.11",
    "loader": "fabric",
    "loaderVersion": "0.20.1",
    "accent": "#b06a6a",
    "icon": "Ghost",
    "mods": [
      {
        "slug": "from-the-fog",
        "name": "From The Fog"
      },
      {
        "slug": "still-watching",
        "name": "Still Watching"
      },
      {
        "slug": "mutant-monsters",
        "name": "Mutant Monsters"
      },
      {
        "slug": "server-side-horror",
        "name": "Server-Side Horror"
      },
      {
        "slug": "kenny",
        "name": "Kenny [HORROR]"
      },
      {
        "slug": "hollowsteve",
        "name": "Hollow Steve [HORROR]"
      },
      {
        "slug": "corner-entity",
        "name": "Corner Entity [Horror]"
      },
      {
        "slug": "mooseman",
        "name": "Mooseman"
      },
      {
        "slug": "murk",
        "name": "The Murk - Darkness Consumes"
      },
      {
        "slug": "darkfear",
        "name": "DarkFear"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      },
      {
        "slug": "forge-config-api-port",
        "name": "Forge Config API Port",
        "dep": true,
        "dependencyOf": "mutant-monsters"
      },
      {
        "slug": "puzzles-lib",
        "name": "Puzzles Lib",
        "dep": true,
        "dependencyOf": "mutant-monsters"
      },
      {
        "slug": "deimos",
        "name": "Deimos",
        "dep": true,
        "dependencyOf": "server-side-horror"
      },
      {
        "slug": "geckolib",
        "name": "Geckolib",
        "dep": true,
        "dependencyOf": "kenny"
      }
    ]
  },
  {
    "id": "tech-works",
    "title": "Технокузница",
    "category": "Технологии",
    "tagline": "Create, Aeronautics и Mekanism: от шестерёнки до дирижабля",
    "description": "Инженерная песочница на NeoForge 1.21.1: Create и Create Aeronautics, Mekanism, Powah, Refined Storage и восемь аддонов Create — от первой шестерёнки до дирижабля и завода.",
    "mcVersion": "1.21.1",
    "loader": "neoforge",
    "loaderVersion": "21.1.268",
    "accent": "#d9a441",
    "icon": "Factory",
    "mods": [
      {
        "slug": "create",
        "name": "Create"
      },
      {
        "slug": "create-aeronautics",
        "name": "Create Aeronautics"
      },
      {
        "slug": "mekanism",
        "name": "Mekanism"
      },
      {
        "slug": "powah",
        "name": "Powah!"
      },
      {
        "slug": "refined-storage",
        "name": "Refined Storage"
      },
      {
        "slug": "createaddition",
        "name": "Create Crafts & Additions"
      },
      {
        "slug": "create-new-age",
        "name": "Create: New Age"
      },
      {
        "slug": "create-connected",
        "name": "Create: Connected"
      },
      {
        "slug": "create-diesel-generators",
        "name": "Create: Diesel Generators"
      },
      {
        "slug": "create-big-cannons",
        "name": "Create Big Cannons"
      },
      {
        "slug": "create-central-kitchen",
        "name": "Create: Central Kitchen"
      },
      {
        "slug": "create-jetpack",
        "name": "Create Jetpack"
      },
      {
        "slug": "create-enchantment-industry",
        "name": "Create: Enchantment Industry"
      },
      {
        "slug": "sable",
        "name": "Sable",
        "dep": true,
        "dependencyOf": "create-aeronautics"
      },
      {
        "slug": "cloth-config",
        "name": "Cloth Config API",
        "dep": true,
        "dependencyOf": "powah"
      },
      {
        "slug": "guideme",
        "name": "GuideME",
        "dep": true,
        "dependencyOf": "powah"
      },
      {
        "slug": "rpl",
        "name": "Ritchie's Projectile Library",
        "dep": true,
        "dependencyOf": "create-big-cannons"
      },
      {
        "slug": "create-dragons-plus",
        "name": "Create: Dragons Plus",
        "dep": true,
        "dependencyOf": "create-central-kitchen"
      },
      {
        "slug": "kotlin-for-forge",
        "name": "Kotlin for Forge",
        "dep": true,
        "dependencyOf": "create-jetpack"
      }
    ]
  },
  {
    "id": "arcane-academy",
    "title": "Академия магии",
    "category": "Магия",
    "tagline": "Заклинания, алтари и запретные знания",
    "description": "Магическая сборка для исследования: Ars Nouveau, Iron’s Spellbooks, Botania, Apotheosis, Malum и Occultism. Стройте мастерскую, изучайте школы магии и создавайте собственные чары.",
    "mcVersion": "1.21.1",
    "loader": "neoforge",
    "loaderVersion": "21.1.268",
    "accent": "#8f7fd6",
    "icon": "Sparkles",
    "mods": [
      {
        "slug": "ars-nouveau",
        "name": "Ars Nouveau"
      },
      {
        "slug": "irons-spells-n-spellbooks",
        "name": "Iron's Spells 'n Spellbooks"
      },
      {
        "slug": "curios",
        "name": "Curios API"
      },
      {
        "slug": "geckolib",
        "name": "Geckolib"
      },
      {
        "slug": "patchouli",
        "name": "Patchouli"
      },
      {
        "slug": "ars-additions",
        "name": "Ars Additions"
      },
      {
        "slug": "ars-creo",
        "name": "Ars Creo"
      },
      {
        "slug": "apotheosis",
        "name": "Apotheosis"
      },
      {
        "slug": "apothic-enchanting",
        "name": "Apothic-Enchanting"
      },
      {
        "slug": "malum",
        "name": "Malum"
      },
      {
        "slug": "occultism",
        "name": "Occultism"
      },
      {
        "slug": "irons-lib",
        "name": "Iron's Lib",
        "dep": true,
        "dependencyOf": "irons-spells-n-spellbooks"
      },
      {
        "slug": "playeranimator",
        "name": "playerAnimator",
        "dep": true,
        "dependencyOf": "irons-spells-n-spellbooks"
      },
      {
        "slug": "create",
        "name": "Create",
        "dep": true,
        "dependencyOf": "ars-creo"
      },
      {
        "slug": "apothic-spawners",
        "name": "Apothic-Spawners",
        "dep": true,
        "dependencyOf": "apotheosis"
      },
      {
        "slug": "placebo",
        "name": "Placebo",
        "dep": true,
        "dependencyOf": "apotheosis"
      },
      {
        "slug": "apothic-attributes",
        "name": "Apothic Attributes",
        "dep": true,
        "dependencyOf": "apotheosis"
      },
      {
        "slug": "lodestonelib",
        "name": "Lodestone",
        "dep": true,
        "dependencyOf": "malum"
      },
      {
        "slug": "smartbrainlib",
        "name": "SmartBrainLib",
        "dep": true,
        "dependencyOf": "occultism"
      },
      {
        "slug": "modonomicon",
        "name": "Modonomicon",
        "dep": true,
        "dependencyOf": "occultism"
      }
    ]
  },
  {
    "id": "blade-and-destiny",
    "title": "Клинок и судьба",
    "category": "RPG",
    "tagline": "Настоящие бои, классы и добыча с характером",
    "description": "Ролевая сборка: Better Combat и Simply Swords меняют ощущение боя, Mythic Metals и Aquamirae добавляют снаряжение, а уровень, профессии и деревья навыков превращают выживание в путь героя.",
    "mcVersion": "1.21.1",
    "loader": "neoforge",
    "loaderVersion": "21.1.268",
    "accent": "#d98b5f",
    "icon": "Swords",
    "mods": [
      {
        "slug": "better-combat",
        "name": "Better Combat"
      },
      {
        "slug": "simply-swords",
        "name": "Simply Swords"
      },
      {
        "slug": "spell-engine",
        "name": "Spell Engine"
      },
      {
        "slug": "runecraft",
        "name": "RuneCraft"
      },
      {
        "slug": "archers",
        "name": "Archers (RPG Series)"
      },
      {
        "slug": "expanded-combat",
        "name": "Expanded Combat"
      },
      {
        "slug": "combat-roll",
        "name": "Combat Roll"
      },
      {
        "slug": "jobsplus",
        "name": "Jobs+"
      },
      {
        "slug": "dawn-of-time",
        "name": "Dawn of Time"
      },
      {
        "slug": "obscure-tooltips",
        "name": "Obscure Tooltips"
      },
      {
        "slug": "aquamirae",
        "name": "Aquamirae"
      },
      {
        "slug": "cloth-config",
        "name": "Cloth Config API",
        "dep": true,
        "dependencyOf": "better-combat"
      },
      {
        "slug": "playeranimator",
        "name": "playerAnimator",
        "dep": true,
        "dependencyOf": "better-combat"
      },
      {
        "slug": "fzzy-config",
        "name": "Fzzy Config",
        "dep": true,
        "dependencyOf": "simply-swords"
      },
      {
        "slug": "simply-tooltips",
        "name": "Simply Tooltips",
        "dep": true,
        "dependencyOf": "simply-swords"
      },
      {
        "slug": "architectury-api",
        "name": "Architectury API",
        "dep": true,
        "dependencyOf": "simply-swords"
      },
      {
        "slug": "kotlin-for-forge",
        "name": "Kotlin for Forge",
        "dep": true,
        "dependencyOf": "fzzy-config"
      },
      {
        "slug": "curios",
        "name": "Curios API",
        "dep": true,
        "dependencyOf": "spell-engine"
      },
      {
        "slug": "spell-power",
        "name": "Spell Power Attributes",
        "dep": true,
        "dependencyOf": "spell-engine"
      },
      {
        "slug": "patchouli",
        "name": "Patchouli",
        "dep": true,
        "dependencyOf": "runecraft"
      },
      {
        "slug": "structure-pool-api",
        "name": "Structure Pool API",
        "dep": true,
        "dependencyOf": "archers"
      },
      {
        "slug": "ranged-weapon-api",
        "name": "Ranged Weapon API",
        "dep": true,
        "dependencyOf": "archers"
      },
      {
        "slug": "armor-model-api",
        "name": "Armor Model API",
        "dep": true,
        "dependencyOf": "archers"
      },
      {
        "slug": "knot",
        "name": "Knot",
        "dep": true,
        "dependencyOf": "jobsplus"
      },
      {
        "slug": "yaml-config",
        "name": "YAML Config",
        "dep": true,
        "dependencyOf": "jobsplus"
      },
      {
        "slug": "arc",
        "name": "Arc Lib",
        "dep": true,
        "dependencyOf": "jobsplus"
      },
      {
        "slug": "ui-lib",
        "name": "UI Lib",
        "dep": true,
        "dependencyOf": "jobsplus"
      },
      {
        "slug": "item-restrictions",
        "name": "Item Restrictions",
        "dep": true,
        "dependencyOf": "jobsplus"
      },
      {
        "slug": "fusion-connected-textures",
        "name": "Fusion (Connected Textures)",
        "dep": true,
        "dependencyOf": "dawn-of-time"
      },
      {
        "slug": "fragmentum",
        "name": "Fragmentum",
        "dep": true,
        "dependencyOf": "obscure-tooltips"
      },
      {
        "slug": "geckolib",
        "name": "Geckolib",
        "dep": true,
        "dependencyOf": "aquamirae"
      }
    ]
  },
  {
    "id": "hero-chronicle",
    "title": "Летопись героя",
    "category": "Квесты",
    "tagline": "Квесты, награды и смысл каждому дню",
    "description": "Сборка для тех, кто любит цель: FTB Quests и Bountiful дают задания, FTB Teams и Chunks — уютный общий дом, а Waystones и карты не дадут потеряться на пути к награде.",
    "mcVersion": "1.21.1",
    "loader": "fabric",
    "loaderVersion": "0.20.1",
    "accent": "#c9a35b",
    "icon": "ScrollText",
    "mods": [
      {
        "slug": "jei",
        "name": "Just Enough Items (JEI)",
        "source": "curseforge",
        "projectId": "238222",
        "fileId": "7014280",
        "fileName": "jei-1.21.1-fabric-19.24.0.317.jar",
        "url": "https://mediafilez.forgecdn.net/files/7014/280/jei-1.21.1-fabric-19.24.0.317.jar",
        "size": 1512834,
        "sha1": "17f9aee77fd120888219134e53049f4276d595f9"
      },
      {
        "slug": "bountiful",
        "name": "Bountiful"
      },
      {
        "slug": "advancement-plaques",
        "name": "Advancement Plaques"
      },
      {
        "slug": "better-advancements",
        "name": "Better Advancements"
      },
      {
        "slug": "simple-quests",
        "name": "Simple Quests"
      },
      {
        "slug": "daily-quests",
        "name": "Daily Quests"
      },
      {
        "slug": "levelz",
        "name": "LevelZ"
      },
      {
        "slug": "xaeros-minimap",
        "name": "Xaero's Minimap"
      },
      {
        "slug": "xaeros-world-map",
        "name": "Xaero's World Map"
      },
      {
        "slug": "waystones",
        "name": "Waystones"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      },
      {
        "slug": "iceberg",
        "name": "Iceberg",
        "dep": true,
        "dependencyOf": "advancement-plaques"
      },
      {
        "slug": "collective",
        "name": "Collective",
        "dep": true,
        "dependencyOf": "daily-quests"
      },
      {
        "slug": "libz",
        "name": "LibZ",
        "dep": true,
        "dependencyOf": "levelz"
      },
      {
        "slug": "cloth-config",
        "name": "Cloth Config API",
        "dep": true,
        "dependencyOf": "levelz"
      },
      {
        "slug": "balm",
        "name": "Balm",
        "dep": true,
        "dependencyOf": "waystones"
      }
    ]
  },
  {
    "id": "distant-lands",
    "title": "Дальние земли",
    "category": "Исследование",
    "tagline": "Мир без края: биомы, структуры и горизонты",
    "description": "Terralith, Tectonic и Distant Horizons раскрывают масштаб мира, а YUNG’s структуры, When Dungeons Arise и Nature’s Compass превращают исследование в бесконечное путешествие.",
    "mcVersion": "26.4.1",
    "loader": "fabric",
    "loaderVersion": "0.20.1",
    "accent": "#4fae9f",
    "icon": "Map",
    "mods": [
      {
        "slug": "terralith",
        "name": "Terralith"
      },
      {
        "slug": "terrablender",
        "name": "TerraBlender"
      },
      {
        "slug": "lithostitched",
        "name": "Lithostitched"
      },
      {
        "slug": "xaeros-minimap",
        "name": "Xaero's Minimap"
      },
      {
        "slug": "xaeros-world-map",
        "name": "Xaero's World Map"
      },
      {
        "slug": "waystones",
        "name": "Waystones"
      },
      {
        "slug": "travelersbackpack",
        "name": "Traveler's Backpack"
      },
      {
        "slug": "structory",
        "name": "Structory"
      },
      {
        "slug": "structory-towers",
        "name": "Structory: Towers"
      },
      {
        "slug": "moogs-voyager-structures",
        "name": "MVS - Moog's Voyager Structures"
      },
      {
        "slug": "mes-moogs-end-structures",
        "name": "MES - Moog's End Structures"
      },
      {
        "slug": "repurposed-structures-fabric",
        "name": "Repurposed Structures - Fabric"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      },
      {
        "slug": "balm",
        "name": "Balm",
        "dep": true,
        "dependencyOf": "waystones"
      },
      {
        "slug": "forge-config-api-port",
        "name": "Forge Config API Port",
        "dep": true,
        "dependencyOf": "travelersbackpack"
      },
      {
        "slug": "moogs-structure-lib",
        "name": "Moog's Structure Lib (moogs_structures)",
        "dep": true,
        "dependencyOf": "moogs-voyager-structures"
      },
      {
        "slug": "midnightlib",
        "name": "MidnightLib",
        "dep": true,
        "dependencyOf": "repurposed-structures-fabric"
      }
    ]
  },
  {
    "id": "arena-pvp",
    "title": "Арена PvP",
    "category": "PvP",
    "tagline": "Чистые бои: точный удар, честный обзор",
    "description": "PvP-набор для арен и тренировок: индикаторы здоровья и брони, динамический прицел, счётчик тотемов, настройки боя и Better Combat с Simply Swords для зрелищных дуэлей.",
    "mcVersion": "1.21.11",
    "loader": "fabric",
    "loaderVersion": "0.20.1",
    "accent": "#d96b6b",
    "icon": "Crosshair",
    "mods": [
      {
        "slug": "pvphitsound",
        "name": "PvP Hit Sound"
      },
      {
        "slug": "pvptweak",
        "name": "PVP Tweaks"
      },
      {
        "slug": "combo-pvp",
        "name": "Combo PvP"
      },
      {
        "slug": "pvp-hitboxes",
        "name": "PVP hitboxes"
      },
      {
        "slug": "old-pvp-swords",
        "name": "old pvp swords"
      },
      {
        "slug": "dynamiccrosshair",
        "name": "Dynamic Crosshair"
      },
      {
        "slug": "better-combat",
        "name": "Better Combat"
      },
      {
        "slug": "hitbox-plus",
        "name": "Hitbox+"
      },
      {
        "slug": "crosshair",
        "name": "PolyCrosshair (Custom Crosshairs)"
      },
      {
        "slug": "totemcounter",
        "name": "TotemCounter"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      },
      {
        "slug": "cloth-config",
        "name": "Cloth Config API",
        "dep": true,
        "dependencyOf": "better-combat"
      },
      {
        "slug": "player-animation-library",
        "name": "Player Animation Library",
        "dep": true,
        "dependencyOf": "better-combat"
      },
      {
        "slug": "modmenu",
        "name": "Mod Menu",
        "dep": true,
        "dependencyOf": "hitbox-plus"
      },
      {
        "slug": "placeholder-api",
        "name": "Text Placeholder API",
        "dep": true,
        "dependencyOf": "modmenu"
      },
      {
        "slug": "fabric-language-kotlin",
        "name": "Fabric Language Kotlin",
        "dep": true,
        "dependencyOf": "crosshair"
      },
      {
        "slug": "oneconfig",
        "name": "OneConfig",
        "dep": true,
        "dependencyOf": "crosshair"
      },
      {
        "slug": "polycompose",
        "name": "PolyCompose",
        "dep": true,
        "dependencyOf": "oneconfig"
      },
      {
        "slug": "ukulib",
        "name": "ukulib",
        "dep": true,
        "dependencyOf": "totemcounter"
      }
    ]
  },
  {
    "id": "decor-studio",
    "title": "Декор и уют",
    "category": "Декор",
    "tagline": "Мебель, блоки и детали для дома мечты",
    "description": "Сборка для декораторов на Quilt: Macaw’s и Cluttered, Handcrafted, Rechiseled, Chipped, Supplementaries и Quark. Тысячи новых блоков и предметов для интерьеров и фасадов.",
    "mcVersion": "26.4.1",
    "loader": "quilt",
    "loaderVersion": "0.31.0-beta.9",
    "accent": "#c98f6b",
    "icon": "Armchair",
    "mods": [
      {
        "slug": "rechiseled",
        "name": "Rechiseled"
      },
      {
        "slug": "exlines-furniture",
        "name": "Exline's Furniture"
      },
      {
        "slug": "skniros-furniture",
        "name": "Skniro's Furniture"
      },
      {
        "slug": "polydecorations",
        "name": "PolyDecorations"
      },
      {
        "slug": "stoneworks",
        "name": "Stoneworks"
      },
      {
        "slug": "diagonal-fences",
        "name": "Diagonal Fences"
      },
      {
        "slug": "athena-ctm",
        "name": "Athena"
      },
      {
        "slug": "continuity",
        "name": "Continuity"
      },
      {
        "slug": "fusion-connected-textures",
        "name": "Fusion (Connected Textures)"
      },
      {
        "slug": "beautify-refabricated",
        "name": "Beautify: Refabricated"
      },
      {
        "slug": "simply-cozy",
        "name": "Simply Cozy"
      },
      {
        "slug": "decocraft",
        "name": "Decocraft"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      },
      {
        "slug": "supermartijn642s-config-lib",
        "name": "SuperMartijn642's Config Lib",
        "dep": true,
        "dependencyOf": "rechiseled"
      },
      {
        "slug": "supermartijn642s-core-lib",
        "name": "SuperMartijn642's Core Lib",
        "dep": true,
        "dependencyOf": "rechiseled"
      },
      {
        "slug": "polymer",
        "name": "Polymer",
        "dep": true,
        "dependencyOf": "polydecorations"
      },
      {
        "slug": "puzzles-lib",
        "name": "Puzzles Lib",
        "dep": true,
        "dependencyOf": "stoneworks"
      },
      {
        "slug": "forge-config-api-port",
        "name": "Forge Config API Port",
        "dep": true,
        "dependencyOf": "stoneworks"
      },
      {
        "slug": "cloth-config",
        "name": "Cloth Config API",
        "dep": true,
        "dependencyOf": "beautify-refabricated"
      }
    ]
  },
  {
    "id": "one-life",
    "title": "Один шанс",
    "category": "Хардкор",
    "tagline": "Жизнь одна — и смерть имеет вес",
    "description": "Хардкорная сборка с ограниченными жизнями и возрождением: Hardcore Revival, Lives, First Aid, жажда и температура, суровые зимы и опасные ночи. Проверьте, на что способны.",
    "mcVersion": "1.21.11",
    "loader": "fabric",
    "loaderVersion": "0.20.1",
    "accent": "#c75b6e",
    "icon": "HeartPulse",
    "mods": [
      {
        "slug": "hardcore-revival",
        "name": "Hardcore Revival"
      },
      {
        "slug": "tough-as-nails",
        "name": "Tough As Nails"
      },
      {
        "slug": "hardcore-lite",
        "name": "Hardcore Lite - You Die You Lose a Heart (LifeDrain)"
      },
      {
        "slug": "difficulty-lock",
        "name": "Difficulty Lock"
      },
      {
        "slug": "survivalist",
        "name": "Survivalist"
      },
      {
        "slug": "universal-graves",
        "name": "Universal Graves"
      },
      {
        "slug": "better-respawn",
        "name": "Better Respawn"
      },
      {
        "slug": "notsohardcore",
        "name": "Not So Hardcore"
      },
      {
        "slug": "nine_lifes",
        "name": "Nine lifes"
      },
      {
        "slug": "hardcore-revive-plus",
        "name": "Hardcore Revive+ Legacy"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      },
      {
        "slug": "balm",
        "name": "Balm",
        "dep": true,
        "dependencyOf": "hardcore-revival"
      },
      {
        "slug": "glitchcore",
        "name": "GlitchCore",
        "dep": true,
        "dependencyOf": "tough-as-nails"
      },
      {
        "slug": "collective",
        "name": "Collective",
        "dep": true,
        "dependencyOf": "difficulty-lock"
      },
      {
        "slug": "polymer",
        "name": "Polymer",
        "dep": true,
        "dependencyOf": "universal-graves"
      },
      {
        "slug": "yacl",
        "name": "YetAnotherConfigLib (YACL)",
        "dep": true,
        "dependencyOf": "nine_lifes"
      },
      {
        "slug": "fabric-language-kotlin",
        "name": "Fabric Language Kotlin",
        "dep": true,
        "dependencyOf": "nine_lifes"
      }
    ]
  },
  {
    "id": "factory-floor",
    "title": "Завод под ключ",
    "category": "Автоматизация",
    "tagline": "Create, Aeronautics и Mekanism: завод, который летает",
    "description": "Заводская сборка на NeoForge 1.21.1: Create и Create Aeronautics, Mekanism и восемь аддонов Create. Автоматизируйте производство, стройте дирижабли и поднимайте заводы в небо.",
    "mcVersion": "1.21.1",
    "loader": "neoforge",
    "loaderVersion": "21.1.268",
    "accent": "#e0a458",
    "icon": "Workflow",
    "mods": [
      {
        "slug": "create",
        "name": "Create"
      },
      {
        "slug": "create-aeronautics",
        "name": "Create Aeronautics"
      },
      {
        "slug": "mekanism",
        "name": "Mekanism"
      },
      {
        "slug": "createaddition",
        "name": "Create Crafts & Additions"
      },
      {
        "slug": "create-new-age",
        "name": "Create: New Age"
      },
      {
        "slug": "create-connected",
        "name": "Create: Connected"
      },
      {
        "slug": "create-diesel-generators",
        "name": "Create: Diesel Generators"
      },
      {
        "slug": "create-big-cannons",
        "name": "Create Big Cannons"
      },
      {
        "slug": "create-central-kitchen",
        "name": "Create: Central Kitchen"
      },
      {
        "slug": "create-jetpack",
        "name": "Create Jetpack"
      },
      {
        "slug": "create-enchantment-industry",
        "name": "Create: Enchantment Industry"
      },
      {
        "slug": "sable",
        "name": "Sable",
        "dep": true,
        "dependencyOf": "create-aeronautics"
      },
      {
        "slug": "rpl",
        "name": "Ritchie's Projectile Library",
        "dep": true,
        "dependencyOf": "create-big-cannons"
      },
      {
        "slug": "create-dragons-plus",
        "name": "Create: Dragons Plus",
        "dep": true,
        "dependencyOf": "create-central-kitchen"
      },
      {
        "slug": "kotlin-for-forge",
        "name": "Kotlin for Forge",
        "dep": true,
        "dependencyOf": "create-jetpack"
      }
    ]
  },
  {
    "id": "harvest-farm",
    "title": "Урожайная ферма",
    "category": "Ферма",
    "tagline": "Грядки, кухня и животные для уютной фермы",
    "description": "Сельская сборка: Farmer’s Delight с дополнениями, Croptopia и Cooking for Blockheads, загоны для животных и питомцы. Выращивайте, готовьте и обустраивайте ферму мечты.",
    "mcVersion": "1.21.1",
    "loader": "fabric",
    "loaderVersion": "0.20.1",
    "accent": "#79b356",
    "icon": "Wheat",
    "mods": [
      {
        "slug": "jei",
        "name": "Just Enough Items (JEI)",
        "source": "curseforge",
        "projectId": "238222",
        "fileId": "7014280",
        "fileName": "jei-1.21.1-fabric-19.24.0.317.jar",
        "url": "https://mediafilez.forgecdn.net/files/7014/280/jei-1.21.1-fabric-19.24.0.317.jar",
        "size": 1512834,
        "sha1": "17f9aee77fd120888219134e53049f4276d595f9"
      },
      {
        "slug": "farmers-delight-refabricated",
        "name": "Farmer's Delight Refabricated"
      },
      {
        "slug": "cooking-for-blockheads",
        "name": "Cooking for Blockheads"
      },
      {
        "slug": "farming-for-blockheads",
        "name": "Farming for Blockheads"
      },
      {
        "slug": "storage-delight",
        "name": "Storage Delight"
      },
      {
        "slug": "more-delight",
        "name": "More Delight (for Farmer's Delight)"
      },
      {
        "slug": "cultural-delights",
        "name": "Cultural Delights"
      },
      {
        "slug": "rightclickharvest",
        "name": "RightClickHarvest"
      },
      {
        "slug": "tree-harvester",
        "name": "Tree Harvester"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      },
      {
        "slug": "balm",
        "name": "Balm",
        "dep": true,
        "dependencyOf": "cooking-for-blockheads"
      },
      {
        "slug": "jamlib",
        "name": "JamLib",
        "dep": true,
        "dependencyOf": "rightclickharvest"
      },
      {
        "slug": "architectury-api",
        "name": "Architectury API",
        "dep": true,
        "dependencyOf": "rightclickharvest"
      },
      {
        "slug": "collective",
        "name": "Collective",
        "dep": true,
        "dependencyOf": "tree-harvester"
      }
    ]
  },
  {
    "id": "family-coop",
    "title": "Для всей семьи",
    "category": "Семья",
    "tagline": "Добрые звери, общие приключения и никакой токсичности",
    "description": "Сборка для игры с детьми и близкими: Alex’s Mobs, Naturalist и питомцы делают мир живым, Ambience и Xaero’s помогают исследовать, а Waystones и Comforts — возвращаться домой.",
    "mcVersion": "1.21.1",
    "loader": "fabric",
    "loaderVersion": "0.20.1",
    "accent": "#e09f6b",
    "icon": "Baby",
    "mods": [
      {
        "slug": "jei",
        "name": "Just Enough Items (JEI)",
        "source": "curseforge",
        "projectId": "238222",
        "fileId": "7014280",
        "fileName": "jei-1.21.1-fabric-19.24.0.317.jar",
        "url": "https://mediafilez.forgecdn.net/files/7014/280/jei-1.21.1-fabric-19.24.0.317.jar",
        "size": 1512834,
        "sha1": "17f9aee77fd120888219134e53049f4276d595f9"
      },
      {
        "slug": "naturalist",
        "name": "Naturalist"
      },
      {
        "slug": "adorable-hamster-pets",
        "name": "Adorable Hamster Pets"
      },
      {
        "slug": "friends-and-foes",
        "name": "Friends&Foes (Fabric/Quilt)"
      },
      {
        "slug": "ecologics",
        "name": "Ecologics"
      },
      {
        "slug": "critters-and-companions",
        "name": "Critters and Companions"
      },
      {
        "slug": "animalpens",
        "name": "Animal Pens"
      },
      {
        "slug": "cobblemon",
        "name": "Cobblemon"
      },
      {
        "slug": "ambientsounds",
        "name": "AmbientSounds"
      },
      {
        "slug": "sound-physics-remastered",
        "name": "Sound Physics Remastered"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      },
      {
        "slug": "geckolib",
        "name": "Geckolib",
        "dep": true,
        "dependencyOf": "critters-and-companions"
      },
      {
        "slug": "yacl",
        "name": "YetAnotherConfigLib (YACL)",
        "dep": true,
        "dependencyOf": "critters-and-companions"
      },
      {
        "slug": "architectury-api",
        "name": "Architectury API",
        "dep": true,
        "dependencyOf": "critters-and-companions"
      },
      {
        "slug": "creativecore",
        "name": "CreativeCore",
        "dep": true,
        "dependencyOf": "ambientsounds"
      }
    ]
  },
  {
    "id": "cozy-evening",
    "title": "Тихий вечер",
    "category": "Уют",
    "tagline": "Мягкий свет, звуки природы и дом, где хочется остаться",
    "description": "Атмосферная сборка для неспешной игры: Ambience и Sound Physics для звука, Fallingleaves и Visuality для деталей, Supplementaries, Comforts и Handcrafted для уюта, Farmers Delight — для тёплого ужина.",
    "mcVersion": "26.4.1",
    "loader": "fabric",
    "loaderVersion": "0.20.1",
    "accent": "#c9a38b",
    "icon": "Coffee",
    "mods": [
      {
        "slug": "sound-physics-remastered",
        "name": "Sound Physics Remastered"
      },
      {
        "slug": "presence-footsteps",
        "name": "Presence Footsteps"
      },
      {
        "slug": "visuality",
        "name": "Visuality"
      },
      {
        "slug": "simply-cozy",
        "name": "Simply Cozy"
      },
      {
        "slug": "beautify-refabricated",
        "name": "Beautify: Refabricated"
      },
      {
        "slug": "farmers-delight-refabricated",
        "name": "Farmer's Delight Refabricated"
      },
      {
        "slug": "storage-delight",
        "name": "Storage Delight"
      },
      {
        "slug": "cooking-for-blockheads",
        "name": "Cooking for Blockheads"
      },
      {
        "slug": "more-delight",
        "name": "More Delight (for Farmer's Delight)"
      },
      {
        "slug": "cultural-delights",
        "name": "Cultural Delights"
      },
      {
        "slug": "brewery",
        "name": "Patbox's Brewery"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      },
      {
        "slug": "cloth-config",
        "name": "Cloth Config API",
        "dep": true,
        "dependencyOf": "visuality"
      },
      {
        "slug": "balm",
        "name": "Balm",
        "dep": true,
        "dependencyOf": "cooking-for-blockheads"
      },
      {
        "slug": "delight-lib",
        "name": "Delight Lib",
        "dep": true,
        "dependencyOf": "more-delight"
      },
      {
        "slug": "polymer",
        "name": "Polymer",
        "dep": true,
        "dependencyOf": "brewery"
      }
    ]
  },
  {
    "id": "golden-classic",
    "title": "Золотая классика",
    "category": "Классика",
    "tagline": "Forge 1.20.1 — эпоха, в которую играют до сих пор",
    "description": "Проверенная временем классика Forge: Ice and Fire, Alex’s Mobs, Biomes O’ Plenty, Quark, Supplementaries, YUNG’s структуры и Dungeons and Taverns. Тот самый Minecraft, только богаче.",
    "mcVersion": "1.20.1",
    "loader": "forge",
    "loaderVersion": "1.20.1-47.4.32",
    "accent": "#c2a35a",
    "icon": "Landmark",
    "mods": [
      {
        "slug": "alexs-mobs",
        "name": "Alex's Mobs"
      },
      {
        "slug": "biomes-o-plenty",
        "name": "Biomes O' Plenty"
      },
      {
        "slug": "quark",
        "name": "Quark"
      },
      {
        "slug": "supplementaries",
        "name": "Supplementaries"
      },
      {
        "slug": "farmers-delight",
        "name": "Farmer's Delight"
      },
      {
        "slug": "waystones",
        "name": "Waystones"
      },
      {
        "slug": "comforts",
        "name": "Comforts"
      },
      {
        "slug": "travelersbackpack",
        "name": "Traveler's Backpack"
      },
      {
        "slug": "sophisticated-backpacks",
        "name": "Sophisticated Backpacks"
      },
      {
        "slug": "jei",
        "name": "Just Enough Items (JEI)"
      },
      {
        "slug": "journeymap",
        "name": "JourneyMap"
      },
      {
        "slug": "chipped",
        "name": "Chipped"
      },
      {
        "slug": "rechiseled",
        "name": "Rechiseled"
      },
      {
        "slug": "citadel",
        "name": "Citadel",
        "dep": true,
        "dependencyOf": "alexs-mobs"
      },
      {
        "slug": "terrablender",
        "name": "TerraBlender",
        "dep": true,
        "dependencyOf": "biomes-o-plenty"
      },
      {
        "slug": "zeta",
        "name": "Zeta",
        "dep": true,
        "dependencyOf": "quark"
      },
      {
        "slug": "moonlight",
        "name": "Moonlight Lib",
        "dep": true,
        "dependencyOf": "supplementaries"
      },
      {
        "slug": "balm",
        "name": "Balm",
        "dep": true,
        "dependencyOf": "waystones"
      },
      {
        "slug": "sophisticated-core",
        "name": "Sophisticated Core",
        "dep": true,
        "dependencyOf": "sophisticated-backpacks"
      },
      {
        "slug": "mezzconfig",
        "name": "MezzConfig",
        "dep": true,
        "dependencyOf": "jei"
      },
      {
        "slug": "athena-ctm",
        "name": "Athena",
        "dep": true,
        "dependencyOf": "chipped"
      },
      {
        "slug": "resourceful-lib",
        "name": "Resourceful Lib",
        "dep": true,
        "dependencyOf": "chipped"
      },
      {
        "slug": "supermartijn642s-config-lib",
        "name": "SuperMartijn642's Config Lib",
        "dep": true,
        "dependencyOf": "rechiseled"
      },
      {
        "slug": "supermartijn642s-core-lib",
        "name": "SuperMartijn642's Core Lib",
        "dep": true,
        "dependencyOf": "rechiseled"
      },
      {
        "slug": "fusion-connected-textures",
        "name": "Fusion (Connected Textures)",
        "dep": true,
        "dependencyOf": "rechiseled"
      }
    ]
  },
  {
    "id": "vanilla-plus",
    "title": "Ванильный плюс",
    "category": "Ваниль+",
    "tagline": "Тот же Minecraft — просто удобнее и красивее",
    "description": "Бережное улучшение ванилы: Jade и AppleSkin, Mouse Tweaks, Supplementaries, Quark, Comforts, Waystones и лёгкие визуальные штрихи. Ничего лишнего, только качество жизни.",
    "mcVersion": "26.4.1",
    "loader": "fabric",
    "loaderVersion": "0.20.1",
    "accent": "#52b3c9",
    "icon": "Star",
    "mods": [
      {
        "slug": "jade",
        "name": "Jade 🔍"
      },
      {
        "slug": "appleskin",
        "name": "AppleSkin"
      },
      {
        "slug": "mouse-tweaks",
        "name": "Mouse Tweaks"
      },
      {
        "slug": "waystones",
        "name": "Waystones"
      },
      {
        "slug": "rightclickharvest",
        "name": "RightClickHarvest"
      },
      {
        "slug": "tree-harvester",
        "name": "Tree Harvester"
      },
      {
        "slug": "inventory-profiles-next",
        "name": "Inventory Profiles Next"
      },
      {
        "slug": "controlling",
        "name": "Controlling"
      },
      {
        "slug": "searchables",
        "name": "Searchables"
      },
      {
        "slug": "better-advancements",
        "name": "Better Advancements"
      },
      {
        "slug": "enchantment-descriptions",
        "name": "Enchantment Descriptions"
      },
      {
        "slug": "easy-anvils",
        "name": "Easy Anvils"
      },
      {
        "slug": "vanilla-refresh",
        "name": "Vanilla Refresh"
      },
      {
        "slug": "fabric-api",
        "name": "Fabric API"
      },
      {
        "slug": "balm",
        "name": "Balm",
        "dep": true,
        "dependencyOf": "waystones"
      },
      {
        "slug": "jamlib",
        "name": "JamLib",
        "dep": true,
        "dependencyOf": "rightclickharvest"
      },
      {
        "slug": "collective",
        "name": "Collective",
        "dep": true,
        "dependencyOf": "tree-harvester"
      },
      {
        "slug": "libipn",
        "name": "libIPN",
        "dep": true,
        "dependencyOf": "inventory-profiles-next"
      },
      {
        "slug": "fabric-language-kotlin",
        "name": "Fabric Language Kotlin",
        "dep": true,
        "dependencyOf": "inventory-profiles-next"
      },
      {
        "slug": "prickle",
        "name": "Prickle",
        "dep": true,
        "dependencyOf": "enchantment-descriptions"
      },
      {
        "slug": "puzzles-lib",
        "name": "Puzzles Lib",
        "dep": true,
        "dependencyOf": "easy-anvils"
      },
      {
        "slug": "forge-config-api-port",
        "name": "Forge Config API Port",
        "dep": true,
        "dependencyOf": "easy-anvils"
      }
    ]
  }
];

export const PRESET_CATEGORIES = ["Оптимизация","Креатив","Приключение","Сервер","SMP","Хоррор","Технологии","Магия","RPG","Квесты","Исследование","PvP","Декор","Хардкор","Автоматизация","Ферма","Семья","Уют","Классика","Ваниль+"];

export function getPreset(id) {
  const key = String(id == null ? '' : id);
  return PRESETS.find((p) => p.id === key) || null;
}

export function presetModCount(preset) {
  return preset && Array.isArray(preset.mods) ? preset.mods.length : 0;
}

export default PRESETS;
