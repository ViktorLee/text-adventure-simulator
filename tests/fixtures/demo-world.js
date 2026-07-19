// Legacy deterministic world retained only for unit-level regression tests.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DemoWorld = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PLAYER_ID = 'noran';
  const COMPANION_ID = 'resha';

  const clone = value => {
    if (typeof structuredClone === 'function') return structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  };

  const colors = {
    noran: '#b88ad8',
    resha: '#65c7bd',
    imor: '#d9a657',
    meiko: '#d7799e',
    paluo: '#9bb5d0',
    duranya: '#c78b70',
    sorn: '#d87868',
    springLizard: '#8db36d'
  };

  const portraits = {
    noran: 'linear-gradient(145deg,#342234,#151a20 62%,#0b0e12)',
    resha: 'linear-gradient(145deg,#1f3538,#151a20 62%,#0b0e12)',
    imor: 'linear-gradient(145deg,#3a2e1f,#151a20 62%,#0b0e12)',
    meiko: 'linear-gradient(145deg,#51243b,#151a20 62%,#0b0e12)',
    paluo: 'linear-gradient(145deg,#253547,#151a20 62%,#0b0e12)',
    duranya: 'linear-gradient(145deg,#493126,#151a20 62%,#0b0e12)',
    sorn: 'linear-gradient(145deg,#482b29,#151a20 62%,#0b0e12)',
    springLizard: 'linear-gradient(145deg,#30442b,#151a20 62%,#0b0e12)'
  };

  const skillCatalog = {
    pulseWard: {
      icon: '幕', name: '脉火护幕', rank: 'I', attribute: '意志', category: '息术', source: '北路驿站的护送训练',
      text: '以短促呼吸牵动体内热意，在身体前方撑开一层能偏转冲击和热浪的薄幕。', actionIds: ['rescue_with_ward', 'combat_pulse_ward']
    },
    readIntent: {
      icon: '察', name: '察势', rank: 'II', attribute: '感知', category: '通用技能', source: '多年山路信使经历',
      text: '从站位、视线和呼吸判断局势下一刻会朝哪里变化。'
    },
    shortBlade: {
      icon: '刃', name: '短兵', rank: 'I', attribute: '敏捷', category: '武器战技', source: '铜雨镇民兵基础训练',
      text: '在狭窄地形中使用短刀、棍棒和临时武器。', actionIds: ['start_combat', 'finish_combat_lethal']
    },
    unweightStep: {
      icon: '踏', name: '卸势踏', rank: 'I', attribute: '敏捷', category: '近身战技', source: '芮莎在柳桥坡教授',
      text: '在重击落下前卸开重心，借对方的力量换取侧面位置。', actionIds: ['combat_unweight_step']
    },
    drawFlow: {
      icon: '流', name: '牵流术', rank: 'I', attribute: '意志', category: '息术', source: '柳桥坡的水流练习',
      text: '用连续呼吸牵引少量热水与蒸汽，使它们沿更精确的路径移动。', actionIds: ['combat_draw_flow', 'repair_with_flow']
    },
    ropeRunner: {
      icon: '绳', name: '走绳', rank: 'III', attribute: '敏捷', category: '职业技能', source: '灼溪诸邦的绳桥跑手',
      text: '在绳桥、桅杆与不稳固的高处快速移动，并替同伴建立安全绳。'
    },
    hookFighting: {
      icon: '钩', name: '钩刃格斗', rank: 'II', attribute: '体魄', category: '武器战技', source: '芮莎的渡桥护卫经历',
      text: '用短钩牵开武器、勾住支点，或在近身搏斗中破坏平衡。'
    }
  };

  const itemCatalog = {
    roadKnife: {
      icon: '刀', name: '山路短刀', rank: '优良', attribute: '单手武器', category: '装备', source: '旧信使装备',
      text: '刀背厚，尖端窄，既能切绳和削木，也适合在狭窄处防身。'
    },
    ropeCoil: {
      icon: '索', name: '蜡麻绳卷', rank: '普通', attribute: '工具', category: '工具', source: '旅行行装',
      text: '十二步长的耐热蜡麻绳，边缘已有使用留下的毛刺。', actionIds: ['rescue_with_rope']
    },
    coolingSalve: {
      icon: '膏', name: '凉灰膏', rank: '普通', attribute: '医疗', category: '消耗品', source: '晒绳街药摊',
      text: '涂在新鲜灼伤上会迅速吸热，药效过后只留一层灰白薄壳。', actionIds: ['use_cooling_salve'], consumable: true
    },
    doublePulley: {
      icon: '轮', name: '双齿滑轮', rank: '稀有', attribute: '机械', category: '工具', source: '帕洛亲手制作',
      text: '两枚互咬的青铜轮能在短距离内放大拉力，也能把绳索固定在刁钻角度。', actionIds: ['combat_use_pulley', 'repair_with_pulley']
    },
    redRidgeEgg: {
      icon: '卵', name: '赤脊泉蜥卵', rank: '稀有', attribute: '活体', category: '特殊物品', source: '上闸院',
      text: '温热的灰红色卵，壳内偶尔传出细小抓挠声。携带它会引来母兽。'
    },
    hookBlade: {
      icon: '钩', name: '短钩刃', rank: '优良', attribute: '单手武器', category: '装备', source: '芮莎的绳桥行装',
      text: '内弯的刃口方便割绳和勾取支点，护手上缠着防滑皮条。'
    }
  };

  const characters = {
    noran: {
      id: 'noran', shortName: '诺岚', name: '诺岚·维什', aliases: ['诺岚'], initial: '诺', age: 27, adult: true,
      role: '等级 1 · 山路信使', profession: '山路信使', partyRole: '主控角色', color: colors.noran, portrait: portraits.noran,
      vitals: { current: 28, max: 28, status: '整备' }, resources: { stamina: { current: 18, max: 18 }, focus: { current: 12, max: 12 } },
      progression: { level: 1, xp: 90, nextLevelXp: 100, levelUpPending: false },
      quote: '“先看清脚下，再决定要不要跑。”',
      summary: '二十七岁的人类山路信使，离开驿站后与芮莎结伴接活。他懂一点息术，擅长把危险拆成眼前能处理的步骤。',
      meters: [['生命','28 / 28',100,''],['耐力','18 / 18',100,'teal'],['专注','12 / 12',100,'violet']],
      facts: [['体魄','11'],['敏捷','14'],['意志','13'],['学识','10'],['魅力','11'],['感知','15']], statuses: [],
      traits: ['山路信使','谨慎好奇','息术入门'], abilities: ['pulseWard','readIntent','shortBlade'], items: ['roadKnife','ropeCoil']
    },
    resha: {
      id: 'resha', shortName: '芮莎', name: '芮莎·铎恩', aliases: ['芮莎'], initial: '芮', age: 29, adult: true,
      role: '等级 3 · 绳桥跑手', profession: '绳桥跑手', partyRole: '小队成员', color: colors.resha, portrait: portraits.resha,
      vitals: { current: 34, max: 34, status: '整备' }, resources: { stamina: { current: 24, max: 24 }, focus: { current: 8, max: 8 } },
      progression: { level: 3, xp: 280, nextLevelXp: 420, levelUpPending: false },
      quote: '“桥会晃，人也会。抓稳该抓的就行。”',
      summary: '二十九岁的角裔绳桥跑手，想攒钱买下镇外渡桥的一半经营权。她嘴快、笑点很坏，也会在同伴逞强时直接把人拽回来。',
      meters: [['生命','34 / 34',100,''],['耐力','24 / 24',100,'teal'],['专注','8 / 8',100,'violet']],
      facts: [['体魄','14'],['敏捷','16'],['意志','12'],['学识','9'],['魅力','13'],['感知','13']], statuses: [],
      traits: ['角裔','绳桥跑手','有自己的打算'], abilities: ['ropeRunner','hookFighting','readIntent'], items: ['hookBlade','ropeCoil']
    },
    imor: {
      id: 'imor', shortName: '伊莫', name: '伊莫·翻勺', aliases: ['伊莫', '馆主'], initial: '伊', age: 51, adult: true,
      role: '等级 2 · 翻锅馆馆主', profession: '公共食堂馆主', partyRole: '场景人物', color: colors.imor, portrait: portraits.imor,
      vitals: { current: 25, max: 25, status: '忙着备菜' }, resources: { stamina: { current: 15, max: 18 }, focus: { current: 10, max: 10 } },
      quote: '“先付饭钱，再谈拯救镇子。”', summary: '五十一岁的侏儒馆主，记得每位常客偏爱的汤和欠下的零钱。',
      meters: [['生命','25 / 25',100,'']], facts: [['体魄','8'],['敏捷','11'],['意志','13'],['学识','12'],['魅力','15'],['感知','12']], statuses: [],
      traits: ['熟客生意','厨房权威'], abilities: [], items: []
    },
    meiko: {
      id: 'meiko', shortName: '梅柯', name: '梅柯·七槽', aliases: ['梅柯', '水务主管'], initial: '梅', age: 47, adult: true,
      role: '等级 4 · 水务主管', profession: '水务主管', partyRole: '场景人物', color: colors.meiko, portrait: portraits.meiko,
      vitals: { current: 38, max: 38, status: '追查断流' }, resources: { stamina: { current: 27, max: 30 }, focus: { current: 18, max: 20 } },
      quote: '“七槽渠少一枚销钉，半个镇都得端着空桶骂人。”',
      summary: '四十七岁的矮人水务主管，负责铜雨镇的水渠、公共灶房与配水名册。',
      meters: [['生命','38 / 38',100,'']], facts: [['体魄','13'],['敏捷','9'],['意志','16'],['学识','15'],['魅力','10'],['感知','14']], statuses: [],
      traits: ['水渠专家','嗓门洪亮','精确'], abilities: [], items: []
    },
    paluo: {
      id: 'paluo', shortName: '帕洛', name: '帕洛·响铜', aliases: ['帕洛', '铸钟匠'], initial: '帕', age: 24, adult: true,
      role: '等级 2 · 铸钟匠', profession: '铸钟匠', partyRole: '场景人物', color: colors.paluo, portrait: portraits.paluo,
      vitals: { current: 21, max: 27, status: '受困' }, resources: { stamina: { current: 8, max: 17 }, focus: { current: 11, max: 13 } },
      quote: '“那根梁再往下半寸，我的新钟就只能给自己送葬了。”',
      summary: '二十四岁的哥布林铸钟匠，为丰水宴赶制新钟时被困在白灰旧窑。',
      meters: [['生命','21 / 27',78,'danger']], facts: [['体魄','9'],['敏捷','13'],['意志','12'],['学识','16'],['魅力','12'],['感知','11']], statuses: ['受困'],
      traits: ['铸钟匠','话多','手艺自豪'], abilities: [], items: []
    },
    duranya: {
      id: 'duranya', shortName: '杜兰娅', name: '杜兰娅·短锚', aliases: ['杜兰娅', '短锚队长'], initial: '杜', age: 34, adult: true,
      role: '等级 4 · 打捞队长', profession: '打捞队长', partyRole: '敌对人物', color: colors.duranya, portrait: portraits.duranya,
      vitals: { current: 46, max: 46, status: '戒备' }, resources: { stamina: { current: 31, max: 34 }, focus: { current: 9, max: 11 } },
      quote: '“债主不收勇气，只收能卖钱的东西。”',
      summary: '三十四岁的兽人打捞队长，带人闯入上闸院寻找能换钱的东西。',
      meters: [['生命','46 / 46',100,'']], facts: [['体魄','16'],['敏捷','11'],['意志','14'],['学识','10'],['魅力','13'],['感知','12']], statuses: [],
      traits: ['短锚队长','负债','敢谈也敢打'], abilities: [], items: []
    },
    sorn: {
      id: 'sorn', shortName: '索恩', name: '索恩·瓦里', aliases: ['索恩', '持矛队员'], initial: '索', age: 31, adult: true,
      role: '等级 3 · 短锚队员', profession: '打捞队员', partyRole: '敌对人物', color: colors.sorn, portrait: portraits.sorn,
      vitals: { current: 36, max: 36, status: '戒备' }, resources: { stamina: { current: 24, max: 26 }, focus: { current: 6, max: 8 } },
      quote: '“队长说能走，我们才走。”', summary: '三十一岁的人类打捞队员，持一柄拆下倒刺的短矛。',
      meters: [['生命','36 / 36',100,'']], facts: [['体魄','14'],['敏捷','12'],['意志','10'],['学识','8'],['魅力','8'],['感知','11']], statuses: [],
      traits: ['短锚队员','持矛'], abilities: [], items: []
    },
    springLizard: {
      id: 'springLizard', shortName: '赤脊泉蜥', name: '赤脊泉蜥母兽', aliases: ['赤脊泉蜥', '母兽'], initial: '蜥', age: null, adult: true,
      role: '大型泉栖兽', profession: '野兽', partyRole: '场景人物', color: colors.springLizard, portrait: portraits.springLizard,
      vitals: { current: 62, max: 62, status: '被锁住' }, resources: { stamina: { current: 40, max: 48 }, focus: { current: 0, max: 0 } },
      quote: '嘶鸣在石泵室里震得人牙根发酸。', summary: '生活在热水渠中的大型母兽，背脊鳞片会在高温下泛红。',
      meters: [['生命','62 / 62',100,'']], facts: [['体魄','18'],['敏捷','10'],['意志','12'],['学识','2'],['魅力','3'],['感知','15']], statuses: ['被锁住'],
      traits: ['护卵母兽','泉栖'], abilities: [], items: []
    }
  };

  const traitDetails = {
    '山路信使': '熟悉长途步行、天气变化、驿路暗号和临时营地。',
    '谨慎好奇': '会先确认风险，却很难把真正反常的事完全抛在脑后。',
    '息术入门': '能用呼吸牵动热、风和体内活力，规模有限但足够实用。',
    '角裔': '额角和耐热皮肤来自灼溪河谷常见的角裔血统。',
    '绳桥跑手': '能在高处和不稳固的支点间快速移动。',
    '有自己的打算': '芮莎想买下渡桥经营权，她会衡量每次冒险对自己生活的影响。',
    '熟客生意': '了解镇民的口味、往来与小道消息。',
    '厨房权威': '在翻锅馆里，伊莫能让最吵闹的客人先把碗递回来。',
    '水渠专家': '掌握七槽渠的结构、维护记录和危险位置。',
    '嗓门洪亮': '隔着半条街也能让人听清每一个字。',
    '精确': '习惯把费用、距离和损耗说成可以核对的数字。',
    '铸钟匠': '擅长合金、铸模和小型传动结构。',
    '话多': '紧张时会说得更快，很少让沉默持续太久。',
    '手艺自豪': '把作品看得很重，也愿意用自己的手艺偿还人情。',
    '短锚队长': '带领一支小型打捞队，熟悉水下作业和临时战术。',
    '负债': '急于偿还船料债务，这会影响她的交易底线。',
    '敢谈也敢打': '愿意在动手前谈条件，局势破裂后也不会迟疑。',
    '短锚队员': '接受过水上护卫与打捞训练。',
    '持矛': '使用适合狭窄甲板和泵室的短矛。',
    '护卵母兽': '会优先接近、保护或追逐自己的卵。',
    '泉栖': '适应高温水渠与蒸汽环境。'
  };

  const traitSources = Object.fromEntries(Object.keys(traitDetails).map(name => [name, '人物与世界设定']));

  const mapLocations = {
    town: ['铜雨镇', '已知地点', '红苔高地上的自由镇。公共灶房、铸造铺和层层水槽都依赖山上的七槽渠。'],
    canal: ['七槽渠', '尚未发现', '从热泉山腹引水到镇里的古老石渠，沿途分布着旧窑、绳桥和维护坡道。'],
    sluice: ['上闸院', '尚未发现', '七槽渠最高处的泵室与闸门院。此刻还没人知道断流的原因。']
  };

  const areaDefinitions = {
    inn: { locationId: 'town', name: '翻锅馆' },
    townGate: { locationId: 'town', name: '铜雨镇北坡' },
    canalFoot: { locationId: 'canal', name: '七槽渠脚' },
    kilnExterior: { locationId: 'canal', name: '白灰旧窑外' },
    kilnInterior: { locationId: 'canal', name: '白灰旧窑' },
    willowSlope: { locationId: 'canal', name: '柳桥坡' },
    sluiceExterior: { locationId: 'sluice', name: '上闸院外' },
    pumpRoom: { locationId: 'sluice', name: '上闸泵室' }
  };

  const questDefinitions = {
    kilnRescue: {
      id: 'kilnRescue',
      source: '帕洛 · 铸钟匠',
      title: '窑下的敲击声',
      description: '白灰旧窑的支架塌了，帕洛被压在漏汽管旁。热汽正在扩大裂缝，他需要有人把自己从坍塌范围里带出去。',
      initialObjective: '把帕洛带离漏汽和坍塌范围',
      targetLocationId: 'canal'
    }
  };

  const openingBeats = [
    { id: 'opening-1', type: 'narration', text: '丰水宴前一日，铜雨镇的翻锅馆从清晨起就没有安静过。厨台上三口铁锅轮流冒泡，跑腿人把湿红苔踩得到处都是；窗外的七道石槽原本该有水声，此刻只剩风吹过空槽时的低鸣。' },
    { id: 'opening-2', type: 'narration', text: '诺岚坐在靠窗长桌边，把最后一块烤根茎蘸进蛋黄。芮莎占着他对面的两张凳子，一张用来坐，一张用来搁绳卷；她正拿餐刀刮掉靴底凝住的树脂，刮下来的碎屑被伊莫看见一次，她就往自己盘子里拨一次。' },
    { id: 'opening-3', type: 'dialogue', speakerId: 'imor', delivery: '端着空水壶经过，语气很认真', text: '那张凳子昨晚还值两枚铜叶。你再刮三下，它就该算今日特价柴火了。' },
    { id: 'opening-4', type: 'dialogue', speakerId: 'resha', delivery: '停下餐刀，抬眼看向诺岚', text: '听见了吗？我们又遇上一笔稳赔不赚的生意：先替馆主保住凳子。' },
    { id: 'opening-5', type: 'narration', text: '靠墙的铜管忽然咳出一口浑浊热气，随即彻底没了动静。厨房里有人拧开水阀，空管发出一串干涩的敲击；伊莫脸上的笑先消失了一半，馆里仍有人叫着添汤、争论钟花该挂哪边，日子没有因为一根干管立刻停下来。' }
  ];

  const hasFlag = (state, flag) => state.flags.includes(flag);
  const did = (state, actionId) => state.history.some(entry => entry.actionId === actionId);
  const countAction = (state, actionId) => state.history.filter(entry => entry.actionId === actionId).length;
  const atArea = (state, areaId) => state.scene.areaId === areaId;
  const inventoryQuantity = (state, characterId, itemId) => state.inventory[characterId]?.[itemId] || 0;
  const knowsSkill = (state, characterId, skillId) => state.characters[characterId]?.abilities.includes(skillId);
  const encounterStage = state => state.encounters.sluice.stage;
  const intimacyStage = state => state.relationships.resha.intimacy.stage;

  const narration = (id, text, tags) => ({ id, type: 'narration', text, tags: tags || [] });
  const dialogue = (id, speakerId, text, delivery, tags) => ({ id, type: 'dialogue', speakerId, text, delivery: delivery || '平静地说', tags: tags || [] });
  const eventBeat = (id, title, text, variant, icon) => ({ id, type: 'event', title, text, variant: variant || 'story', icon: icon || '◇', tags: [] });
  const settlement = (id, kind, heading, text, extra) => ({ id, kind, heading, text, ...(extra || {}) });

  function createInitialState() {
    return {
      schemaVersion: 1,
      revision: 0,
      turn: -1,
      scene: {
        locationId: 'town', areaId: 'inn', timeLabel: '丰水宴前一日 · 清晨',
        presentCharacterIds: [], pulse: ['翻锅馆照常开门', '七槽渠的水声停了，镇民仍在准备明日的丰水宴。']
      },
      characters: clone(characters),
      inventory: {
        noran: { roadKnife: 1, ropeCoil: 1 },
        resha: { hookBlade: 1, ropeCoil: 1 }
      },
      knownCharacterIds: [PLAYER_ID, COMPANION_ID],
      knownLocationIds: ['town'],
      flags: [],
      history: [],
      rewardSources: [],
      questOffers: {},
      quests: {},
      trackedQuestId: null,
      threads: {
        waterShortage: { status: 'quiet', cisternLevel: 100, waterFlow: 'stopped', sluiceState: 'unknown', knownFacts: [] },
        oldChannelHeart: { status: 'rumor', knownFacts: ['芮莎在旧驿图上见过上闸院下方的空白结构'] }
      },
      encounters: {
        kiln: { paluoState: 'unknown' },
        sluice: { stage: 'unseen', raiderDisposition: 'unknown', motherState: 'unknown', eggState: 'unknown' }
      },
      relationships: {
        resha: {
          trust: 1, affection: 1, desireKnown: false,
          intimacy: { stage: 'none', sceneAreaId: null, grants: { noran: [], resha: [] }, lastChoice: null }
        }
      },
      corpses: {},
      timeline: [],
      hiddenClock: { minutes: 0 }
    };
  }

  function buildOpeningDraft(state) {
    return {
      id: 'draft-opening', baseRevision: state.revision, actionId: 'opening', actionText: '', turnNumber: 0,
      beats: clone(openingBeats),
      ops: [
        { type: 'setScene', locationId: 'town', areaId: 'inn', timeLabel: '丰水宴前一日 · 清晨', presentCharacterIds: ['resha', 'imor'], pulse: ['空水管咳出最后一口热气', '翻锅馆仍然忙碌，馆里的人继续各做各的事。'], evidenceRefs: ['opening-1', 'opening-5'] },
        { type: 'discoverCharacters', characterIds: ['resha', 'imor'], evidenceRefs: ['opening-2', 'opening-3'] },
        { type: 'timeline', title: '丰水宴前的早饭', preview: '翻锅馆照常开门，七槽渠却停止了送水。', summary: '诺岚和芮莎在翻锅馆吃早饭时，馆内铜管彻底断水。镇子仍按自己的节奏运转，异常尚未形成委托。', impact: '可以继续日常，也可以追问水管为什么停了。', evidenceRefs: ['opening-1', 'opening-5'] }
      ],
      settlements: [], stopReason: 'player-choice'
    };
  }

  const actions = [
    {
      id: 'talk_resha_breakfast', label: '和芮莎聊一会儿', priority: 90, keywords: ['芮莎', '聊天', '闲聊', '早饭'],
      available: state => atArea(state, 'inn') && countAction(state, 'talk_resha_breakfast') < 2,
      build(state) {
        const second = countAction(state, 'talk_resha_breakfast') > 0;
        const beats = second ? [
          narration('breakfast-talk-2a', '诺岚把空水管的事放到一边，问起芮莎最近一直在算的那笔钱。她用餐刀在桌上划出渡桥、收费棚和两条维修绳的位置，算到一半，又从诺岚盘里拿走一块烤根茎。'),
          dialogue('breakfast-talk-2b', 'resha', '还差一百六十枚铜叶。我买下半座桥以后，你过桥照样得付钱。熟人价就是让我亲自看着你把钱放进盒里。', '说到自己的渡桥时，眼睛亮了起来')
        ] : [
          dialogue('breakfast-talk-1a', 'resha', '你昨晚又盯着那张旧驿图看了半宿。图上那块空白要是真在上闸院下面，我们迟早得去；今天我更想先吃完这只蛋。', '压低声音，餐刀仍在蛋壳上轻轻敲着'),
          narration('breakfast-talk-1b', '她说完便把蛋掰成两半，较大的一半推给诺岚。窗边有人练习丰水宴的合唱，唱到第三句便集体跑调，芮莎忍了几息，还是笑出了声。')
        ];
        return { beats, ops: [{ type: 'relationship', relationshipId: 'resha', trust: 1, evidenceRefs: [beats[0].id] }], settlements: [], stopReason: 'conversation' };
      }
    },
    {
      id: 'help_imor_with_breakfast', label: '帮伊莫照看灶台', priority: 70, keywords: ['伊莫', '灶台', '帮忙', '厨房'],
      available: state => atArea(state, 'inn') && !did(state, 'help_imor_with_breakfast'),
      build() {
        return {
          beats: [
            narration('help-imor-1', '诺岚挽起袖口去转公共灶的长柄。锅底的炭火时明时暗，伊莫在一臂之外切酸果，刀落得飞快，每切十二片便回头看一眼仍旧干着的进水管。'),
            dialogue('help-imor-2', 'imor', '水停半天，午饭还能卖。停到晚上，麦糊就得按勺竞拍。你若去北坡，替我看看梅柯是不是又把整个人钻进了哪根管子。', '把一小碟焦脆锅边推到诺岚手旁')
          ],
          ops: [{ type: 'flag', flag: 'imor-helped', evidenceRefs: ['help-imor-1'] }], settlements: [], stopReason: 'daily-life'
        };
      }
    },
    {
      id: 'investigate_dry_pipe', label: '看看彻底断水的铜管', priority: 100, keywords: ['水管', '断水', '铜管', '七槽渠'],
      available: state => atArea(state, 'inn') && !hasFlag(state, 'water-visible'),
      build() {
        return {
          beats: [
            narration('dry-pipe-1', '诺岚拧开墙边检修阀，只接到几滴带铁锈味的温水。阀芯没有堵，铜管内侧也没有新刮痕；问题来自更高处，整条进水支线都失了压力。'),
            narration('dry-pipe-2', '馆门就在这时被人用肩膀顶开。一个矮人女人抱着卷成筒的渠图闯进来，湿靴在门槛上磕出两团红泥。伊莫叫了她一声“梅柯”，毛巾还没递过去，她便先把图铺在离灶火最远的桌上。'),
            dialogue('dry-pipe-3', 'meiko', '下三槽没有漏，镇脚的总阀也好好的。水是在山上断的。谁再跟我说“拧一拧就行”，我就请他亲自去拧那扇两千斤的上闸。', '喘匀气后，朝整间馆子宣布')
          ],
          ops: [
            { type: 'flag', flag: 'water-visible', evidenceRefs: ['dry-pipe-1', 'dry-pipe-3'] },
            { type: 'thread', threadId: 'waterShortage', patch: { status: 'visible', knownFactsAppend: ['断流来自山上的七槽渠'] }, evidenceRefs: ['dry-pipe-1', 'dry-pipe-3'] },
            { type: 'discoverCharacters', characterIds: ['meiko'], evidenceRefs: ['dry-pipe-2', 'dry-pipe-3'] },
            { type: 'discoverLocations', locationIds: ['canal'], evidenceRefs: ['dry-pipe-3'] },
            { type: 'setSceneCast', presentCharacterIds: ['resha', 'imor', 'meiko'], evidenceRefs: ['dry-pipe-2'] }
          ],
          settlements: [settlement('water-thread-visible', 'world', '世界动态 · 七槽渠断流', '铜雨镇的进水支线已经失压，蓄水池仍能支撑一段时间。')],
          stopReason: 'new-information'
        };
      }
    },
    {
      id: 'ask_meiko_about_canal', label: '问梅柯山上出了什么事', priority: 105, keywords: ['梅柯', '山上', '上闸', '断流原因'],
      available: state => atArea(state, 'inn') && hasFlag(state, 'water-visible') && !hasFlag(state, 'sluice-known'),
      build() {
        return {
          beats: [
            narration('ask-meiko-1', '诺岚帮梅柯压住渠图翘起的边角。她用沾着机油的指甲点过七槽渠脚、白灰旧窑和柳桥坡，最后停在最北面的上闸院。'),
            dialogue('ask-meiko-2', 'meiko', '巡渠人昨晚说上闸还响，今天清晨就没水了。闸门可能卡住，泵室也可能塌了。我得留在镇里配水、查下三槽；你们若本来就想往山上走，替我把看到的带回来。我现在给不了更多答案。', '每说一处便在图上敲一下'),
            dialogue('ask-meiko-3', 'resha', '我们原本就在找上闸院。顺路看看水去了哪里，至少能少听半天水桶吵架。', '看向诺岚，把决定留给他')
          ],
          ops: [
            { type: 'flag', flag: 'sluice-known', evidenceRefs: ['ask-meiko-1', 'ask-meiko-2'] },
            { type: 'discoverLocations', locationIds: ['sluice'], evidenceRefs: ['ask-meiko-1'] },
            { type: 'thread', threadId: 'waterShortage', patch: { knownFactsAppend: ['上闸院在今晨停止送水', '梅柯必须留在镇里组织配水'] }, evidenceRefs: ['ask-meiko-2'] }
          ],
          settlements: [], stopReason: 'player-choice'
        };
      }
    },
    {
      id: 'buy_cooling_salve', label: '去门口药摊买一罐凉灰膏', priority: 60, keywords: ['买', '凉灰膏', '药', '补给'],
      available: state => atArea(state, 'inn') && inventoryQuantity(state, PLAYER_ID, 'coolingSalve') === 0,
      build() {
        return {
          beats: [
            narration('buy-salve-1', '翻锅馆门外的药摊刚支起遮阳布。摊主把凉灰、薄荷油和泉盐捣成一罐黏稠灰膏，先在自己手腕上抹了一点，确认它仍会迅速发凉，才用蜡纸封住罐口。'),
            narration('buy-salve-2', '诺岚付出四枚铜叶，把小罐塞进腰包外层。它贴着布料透出凉意，和短刀的皮鞘碰在一起。')
          ],
          ops: [{ type: 'inventoryAdd', characterId: PLAYER_ID, itemId: 'coolingSalve', quantity: 1, evidenceRefs: ['buy-salve-2'] }],
          settlements: [settlement('get-cooling-salve', 'item', '获得物品 · 凉灰膏', '凉灰膏 ×1 已放入诺岚的行囊。')], stopReason: 'daily-life'
        };
      }
    },
    {
      id: 'practice_breath_with_resha', label: '和芮莎在院里练几轮呼吸', priority: 55, keywords: ['训练', '练习', '呼吸', '息术'],
      available: state => atArea(state, 'inn') && !did(state, 'practice_breath_with_resha'),
      build() {
        return {
          beats: [
            narration('practice-1', '两人借了翻锅馆后院一块晾菜的空地。芮莎用绳卷从侧面抽打，诺岚在每一次绳影逼近前收紧呼吸，让脉火护幕只亮一瞬；薄光被连续打散，热意却逐渐学会停在皮肤外侧。'),
            dialogue('practice-2', 'resha', '第三次开始像样了。你以前总想把护幕撑成一堵墙，现在终于肯让它只管眼前这一下。', '收回绳卷，用角尖轻轻碰了一下他的额头')
          ],
          ops: [{ type: 'skillPractice', characterId: PLAYER_ID, skillId: 'pulseWard', amount: 5, evidenceRefs: ['practice-1'] }],
          settlements: [settlement('practice-pulse-ward', 'skill', '技能经验 · 脉火护幕 +5', '诺岚对脉火护幕的控制更加稳定。')], stopReason: 'training'
        };
      }
    },
    {
      id: 'travel_to_canal', label: '前往七槽渠脚', priority: 80, keywords: ['前往七槽渠', '出发', '上山', '渠脚', '返回渠脚'],
      available: state => state.scene.locationId !== 'canal' && state.knownLocationIds.includes('canal') && encounterStage(state) !== 'combat',
      travelTarget: 'canal',
      build(state) {
        const returningFromSluice = state.scene.locationId === 'sluice';
        const corpseThere = Object.values(state.corpses).some(corpse => corpse.areaId === 'pumpRoom' && corpse.state === 'present');
        const sluiceExit = state.scene.areaId !== 'pumpRoom'
          ? '两人从院门外转回维护路。'
          : encounterStage(state) === 'resolved'
            ? corpseThere
              ? '两人跨过闸轮旁尚未干透的血迹，从泵室侧门退到院外；索恩的尸体和短矛都留在原处。'
              : '两人穿过散落的工具和空卵箱，从泵室侧门回到院外。'
            : encounterStage(state) === 'advantage'
              ? '诺岚没有把短刀继续往前送，和芮莎面朝短锚队退出泵室。杜兰娅等门槛隔开双方才用靴尖勾回排水沟里的斧柄，索恩也重新够到短矛；两人没有追出院门。'
            : '诺岚把短刀留在鞘里，和芮莎一前一后退过泵室门槛。杜兰娅没有追出院门，索恩的矛尖也只送到门内；链条摩擦石地的声音很快被山风压低。';
        return {
          beats: [
            narration('travel-canal-1', returningFromSluice
              ? sluiceExit + '他们沿维护路往山腰回走，弯曲水槽、旧窑岔路和柳桥坡逐段回到视野里；上山时踩断的银茅仍倒向同一边，白灰浅沟里的脚印也还没有被风抹平。'
              : '诺岚和芮莎沿镇北的红苔坡上行。身后是敲锅、试钟和叫卖声，越往高处，空水槽里的风声越清楚；晒绳人把横在路上的麻绳抬高，赶羊的孩子则忙着把一只离群羊从坡沟里撵回来。'),
            narration('travel-canal-2', '七槽渠脚的石拱出现在前方坡顶。最下面三道水槽干得发白，检修梯贴着山壁向上延伸；标着渠界的铜钉和第一座维护棚已经隔着一段缓坡清楚可见。')
          ],
          ops: [
            { type: 'setScene', locationId: 'canal', areaId: 'canalFoot', timeLabel: '丰水宴前一日 · 上午', presentCharacterIds: [], pulse: ['七道石槽全都失去了水声', '维护路仍可通行，山上的原因需要另行调查。'], evidenceRefs: ['travel-canal-2'] },
            ...(state.scene.areaId === 'pumpRoom' && encounterStage(state) === 'advantage'
              ? [{ type: 'encounter', encounterId: 'sluice', patch: { stage: 'confrontation', raiderDisposition: 'recovered' }, evidenceRefs: ['travel-canal-1'] }]
              : [])
          ],
          settlements: [settlement('arrive-canal', 'location', '◇ 旅途推进 · 七槽渠在望', '诺岚与芮莎已经走到渠界外，下一步可以靠近维护棚或改走别处。', { locationId: 'canal' })], stopReason: 'travel-complete'
        };
      }
    },
    {
      id: 'travel_to_town', label: '返回铜雨镇', priority: 45, keywords: ['返回铜雨镇', '回镇', '下山', '翻锅馆'],
      available: state => state.scene.locationId !== 'town' && encounterStage(state) !== 'combat',
      travelTarget: 'town',
      build(state) {
        const paluoRescued = state.encounters.kiln.paluoState === 'rescued'
          && ['kilnExterior', 'kilnInterior'].includes(state.scene.areaId);
        const corpseThere = Object.values(state.corpses).some(corpse => corpse.areaId === 'pumpRoom' && corpse.state === 'present');
        let departure = '';
        if (state.scene.areaId === 'kilnInterior' && state.encounters.kiln.paluoState === 'trapped') {
          departure = '诺岚告诉帕洛自己要先回镇，随后和芮莎从倾斜的窑门下退出来。青铜锤的三次敲击很快又在漏汽声里响起，隔着石墙仍能听见帕洛压着疼痛骂那根横梁。';
        } else if (state.scene.areaId === 'kilnExterior' && state.encounters.kiln.paluoState === 'trapped') {
          departure = '两人离开半塌窑门，沿白灰浅沟走回维护路。帕洛的锤声隔着石坡又响了三下，停歇比先前更久。';
        } else if (state.scene.areaId === 'kilnExterior' && state.encounters.kiln.paluoState === 'unknown') {
          departure = '两人转身离开半塌窑门。门内的三次敲击追着他们走过白灰浅沟，等重新踏上维护路才被山风盖住。';
        } else if (paluoRescued) {
          departure = '帕洛拄着一根削短的窑木和两人一起下坡。走到配水队的骡车旁，他扶着车沿爬上后厢，仍隔着一堆空桶向诺岚演示双齿滑轮该怎样扣销；骡车先一步拐向镇门。';
        } else if (state.scene.areaId === 'pumpRoom' && encounterStage(state) === 'advantage') {
          departure = '诺岚没有把短刀继续往前送，和芮莎面朝短锚队退过泵室门槛。杜兰娅等门板隔开双方才用靴尖勾回斧柄，索恩也重新够到短矛；他们没有追出院门。';
        } else if (state.scene.areaId === 'pumpRoom' && encounterStage(state) !== 'resolved') {
          departure = '诺岚和芮莎面朝短锚队退过泵室门槛。杜兰娅抬手拦住索恩，没有追出院门；等两人走下第一段石阶，身后才重新传来卵箱拖地和粗链绷紧的声音。';
        } else if (state.scene.areaId === 'pumpRoom') {
          departure = corpseThere
            ? '两人从泵室侧门离开，索恩的尸体仍躺在闸轮旁，短矛也留在血迹边。'
            : '两人穿过散落的工具，从泵室侧门回到院外。';
        } else if (state.scene.areaId === 'sluiceExterior') {
          departure = '两人从上闸院门外转身下坡，铁栅门和烟囱很快被第一道山脊挡住。';
        } else {
          departure = '两人离开渠边，沿维护路往山下走。';
        }
        return {
          beats: [
            narration('travel-town-1', departure + '铜雨镇层层屋顶在热雾下面重新展开，配水队推着空桶从坡道交错经过；上山时听不清的钟锤声，此刻已经能分辨出三种不同节拍。'),
            narration('travel-town-2', '北坡蓄水池的铜顶从下一道坡后露出来，镇界铜钉在雨沟旁排成一线。翻锅馆的炊烟、铸造街的火光和配水棚的叫号声都已经能够分辨，进镇后往哪边走仍由诺岚决定。')
          ],
          ops: [
            { type: 'setScene', locationId: 'town', areaId: 'townGate', timeLabel: '丰水宴前一日 · 傍晚', presentCharacterIds: [], pulse: ['铜雨镇仍在分配存水', '镇内日常没有停下，断流的影响正在扩大。'], evidenceRefs: ['travel-town-2'] },
            ...(paluoRescued ? [{ type: 'characterMove', characterId: 'paluo', areaId: 'townGate', evidenceRefs: ['travel-town-1'] }] : []),
            ...(state.scene.areaId === 'pumpRoom' && encounterStage(state) === 'advantage'
              ? [{ type: 'encounter', encounterId: 'sluice', patch: { stage: 'confrontation', raiderDisposition: 'recovered' }, evidenceRefs: ['travel-town-1'] }]
              : [])
          ],
          settlements: [settlement('arrive-town', 'location', '◇ 旅途推进 · 铜雨镇在望', '诺岚与芮莎已经回到镇界外，镇内去向仍待选择。', { locationId: 'town' })], stopReason: 'travel-complete'
        };
      }
    },
    {
      id: 'enter_inn', label: '回翻锅馆看看', priority: 80, keywords: ['进入翻锅馆', '回翻锅馆', '进镇'],
      available: state => atArea(state, 'townGate'),
      build(state) {
        const waterStable = state.threads.waterShortage.waterFlow === 'stable';
        return {
          beats: waterStable ? [
            narration('enter-inn-stable-1', '翻锅馆门前重新摆出了洗手盆，清水正沿盆沿慢慢溢进排沟。伊莫一边骂人浪费，一边给每个从山上下来的维修工多添半勺炖肉。'),
            dialogue('enter-inn-stable-2', 'imor', '进来。先吃，再告诉我山上究竟是谁把明天的节庆水弄成了战利品。', '用木勺指向靠窗的空位')
          ] : [
            narration('enter-inn-dry-1', '翻锅馆门口多了两只配水桶，伊莫正按桌数给客人添水。有人拿空杯敲桌，被他用汤勺敲了回去；馆内比早晨闷热，却依然坐得满满当当。'),
            dialogue('enter-inn-dry-2', 'imor', '回来得正好。再晚一点，你们的炖菜就得配一张“只准闻、不准喝”的说明。', '腾出靠窗的位置')
          ],
          ops: [{ type: 'setScene', locationId: 'town', areaId: 'inn', timeLabel: '丰水宴前一日 · 夜晚', presentCharacterIds: ['resha', 'imor'], pulse: waterStable ? ['水声重新回到铜管里', '镇民忙着补回耽误的丰水宴准备。'] : ['翻锅馆开始限量供水', '镇民抱怨归抱怨，饭仍要吃，钟仍要挂。'], evidenceRefs: [waterStable ? 'enter-inn-stable-1' : 'enter-inn-dry-1'] }],
          settlements: [], stopReason: 'scene-transition'
        };
      }
    },
    {
      id: 'observe_canal_foot', label: '沿渠脚检查断流痕迹', priority: 100, keywords: ['检查', '断流', '痕迹', '渠脚'],
      available: state => atArea(state, 'canalFoot') && !hasFlag(state, 'kiln-tapping-heard'),
      build() {
        return {
          beats: [
            narration('canal-observe-1', '诺岚沿着最低一道石槽往上查。槽底有昨夜留下的细沙线，水是突然停的；没有大面积渗漏，也没有人从这里关闸。芮莎爬上维护棚顶，把耳朵贴近贯穿山壁的旧铜管。'),
            dialogue('canal-observe-2', 'resha', '水没来过这里。还有别的声音——三下，停一会儿，再三下。西边旧窑里有人拿金属敲石头。', '抬手示意诺岚一起安静'),
            narration('canal-observe-3', '风穿过空槽，远处的敲击又响了三下。它不在通往上闸的正路上，也没有朝两人靠近。')
          ],
          ops: [{ type: 'flag', flag: 'kiln-tapping-heard', evidenceRefs: ['canal-observe-2', 'canal-observe-3'] }],
          settlements: [], stopReason: 'new-choice'
        };
      }
    },
    {
      id: 'follow_kiln_tapping', label: '绕去白灰旧窑找敲击声', priority: 105, keywords: ['敲击', '旧窑', '白灰窑', '绕路'],
      available: state => atArea(state, 'canalFoot') && hasFlag(state, 'kiln-tapping-heard') && state.encounters.kiln.paluoState === 'unknown',
      build() {
        return {
          beats: [
            narration('travel-kiln-1', '两人离开主维护路，沿废弃矿车留下的浅沟横切山坡。白灰粉藏在草根下面，每一步都扬起一层薄尘；越靠近旧窑，敲击越清楚，仍旧是三下之后停一会儿。'),
            narration('travel-kiln-2', '半塌的窑门出现在石坡背面。门外散着刚断不久的木楔，一根热汽管从裂开的墙缝伸出来，正把周围苔藓烫成深褐色；敲击声来自里面，门口还看不见敲击的人。')
          ],
          ops: [{ type: 'setScene', locationId: 'canal', areaId: 'kilnExterior', timeLabel: '丰水宴前一日 · 近午', presentCharacterIds: [], pulse: ['旧窑内传出有规律的敲击', '漏汽正在扩大墙缝，里面的人尚未被看见。'], evidenceRefs: ['travel-kiln-2'] }],
          settlements: [], stopReason: 'travel-complete'
        };
      }
    },
    {
      id: 'enter_old_kiln', label: '进入旧窑，确认里面是谁', priority: 110, keywords: ['进入旧窑', '进去', '确认', '救人'],
      available: state => atArea(state, 'kilnExterior') && state.encounters.kiln.paluoState === 'unknown',
      build() {
        return {
          beats: [
            narration('enter-kiln-1', '诺岚用湿布包住口鼻，从倾斜的窑门下面钻进去。里面比门外亮，漏汽在一道天光里翻成白雾；倒下的木架横压着一个哥布林男人的左腿，他够不到两步外的工具袋，只能拿青铜锤敲击地面。'),
            narration('enter-kiln-2', '男人看见两人后停下锤子。他的围裙上绣着铜雨镇铸钟铺的旋纹，右手仍稳，压住腿的横梁却随着每次漏汽轻轻下沉。'),
            dialogue('enter-kiln-3', 'paluo', '我叫帕洛。先说明，那根管子不是我敲裂的；后面这句比较要紧——你们能把我弄出去吗？再震两次，梁就要把我的腿和新滑轮一起压扁了。', '说得很快，末尾才吸了一口气')
          ],
          ops: [
            { type: 'setScene', locationId: 'canal', areaId: 'kilnInterior', timeLabel: '丰水宴前一日 · 近午', presentCharacterIds: ['resha', 'paluo'], pulse: ['帕洛被压在漏汽管旁', '横梁仍在下沉，是否承诺救援由诺岚决定。'], evidenceRefs: ['enter-kiln-1', 'enter-kiln-3'] },
            { type: 'discoverCharacters', characterIds: ['paluo'], evidenceRefs: ['enter-kiln-1', 'enter-kiln-3'] },
            { type: 'encounter', encounterId: 'kiln', patch: { paluoState: 'trapped' }, evidenceRefs: ['enter-kiln-1'] },
            { type: 'questOffer', questId: 'kilnRescue', evidenceRefs: ['enter-kiln-3'] }
          ],
          settlements: [], stopReason: 'quest-offer'
        };
      }
    },
    {
      id: 'return_to_old_kiln', label: '折回白灰旧窑', priority: 102, keywords: ['返回旧窑', '折回旧窑', '找帕洛', '回去救人'],
      available: state => ['canalFoot', 'willowSlope'].includes(state.scene.areaId) && state.encounters.kiln.paluoState === 'trapped',
      build() {
        return {
          beats: [
            narration('return-kiln-1', '诺岚和芮莎离开维护路，沿白灰浅沟折回旧窑。漏汽在山风里拖成一条低矮白带，有规律的三次敲击仍从石坡背面传来；最后一组比先前轻，随后传来帕洛压低声音骂横梁的动静。'),
            narration('return-kiln-2', '两人在半塌窑门外停下。门内传来青铜锤碰地的脆响，热汽管仍在墙缝里震动；从这里重新进去，才会回到帕洛和横梁所在的空间。')
          ],
          ops: [{ type: 'setScene', locationId: 'canal', areaId: 'kilnExterior', timeLabel: '丰水宴前一日 · 午后', presentCharacterIds: [], pulse: ['旧窑内仍有三次一组的敲击', '漏汽变浓，帕洛仍被横梁压在窑内。'], evidenceRefs: ['return-kiln-2'] }],
          settlements: [], stopReason: 'travel-complete'
        };
      }
    },
    {
      id: 'reenter_old_kiln', label: '重新进入旧窑找帕洛', priority: 112, keywords: ['重新进入旧窑', '进去找帕洛', '回到帕洛身边', '进入旧窑'],
      available: state => atArea(state, 'kilnExterior') && state.encounters.kiln.paluoState === 'trapped',
      build() {
        return {
          beats: [
            narration('reenter-kiln-1', '诺岚再次从倾斜的窑门下钻进去。帕洛仍靠在原来的石柱旁，伤腿压在横梁下，青铜锤就握在手里；落灰在他的肩头积了薄薄一层，漏汽也比先前更浓。'),
            dialogue('reenter-kiln-2', 'paluo', '你们回来了。好消息是梁还没断，坏消息是它显然听见我这么说了。', '抬眼看向横梁，握锤的手重新稳住')
          ],
          ops: [{ type: 'setScene', locationId: 'canal', areaId: 'kilnInterior', timeLabel: '丰水宴前一日 · 午后', presentCharacterIds: ['resha', 'paluo'], pulse: ['帕洛仍被困在漏汽管旁', '横梁继续下沉，先前说过的话仍算数。'], evidenceRefs: ['reenter-kiln-1', 'reenter-kiln-2'] }],
          settlements: [], stopReason: 'scene-transition'
        };
      }
    },
    {
      id: 'accept_kiln_rescue', label: '答应把帕洛救出去', priority: 120, keywords: ['接受', '答应', '救帕洛', '救他'],
      available: state => atArea(state, 'kilnInterior') && ['available', 'deferred'].includes(state.questOffers.kilnRescue?.status) && !state.quests.kilnRescue,
      build() {
        return {
          beats: [
            narration('accept-kiln-1', '诺岚蹲到横梁旁，先摸清木头受力的方向，随后把自己的绳卷放到帕洛够得着的位置。'),
            dialogue('accept-kiln-2', 'noran', '我们带你离开漏汽和塌架。先别乱动，告诉我哪一段管子还承得住力。', '看着帕洛的眼睛，把承诺说得清楚'),
            dialogue('accept-kiln-3', 'paluo', '左边那根铸铁管。它丑，但结实。只要让我再看见外面的太阳，我保证以后少说它两句坏话。', '立刻点头，手指向白雾后方')
          ],
          ops: [{ type: 'questAccept', questId: 'kilnRescue', objective: questDefinitions.kilnRescue.initialObjective, evidenceRefs: ['accept-kiln-2'] }],
          settlements: [settlement('accept-kiln-quest', 'quest', '接受任务 · 窑下的敲击声', questDefinitions.kilnRescue.initialObjective)], stopReason: 'quest-accepted'
        };
      }
    },
    {
      id: 'defer_kiln_rescue', label: '告诉帕洛你现在不能答应', priority: 75, keywords: ['拒绝', '暂缓', '不能答应', '离开帕洛'],
      available: state => atArea(state, 'kilnInterior') && state.questOffers.kilnRescue?.status === 'available' && !state.quests.kilnRescue,
      build() {
        return {
          beats: [
            narration('defer-kiln-1', '诺岚没有伸手去碰横梁。他把眼前的风险和自己还没决定的去向说清楚，没有用一句含糊的“马上回来”哄人。'),
            dialogue('defer-kiln-2', 'paluo', '行，我宁愿听一句真话。你们若改变主意，进门前先喊一声；突然碰梁子，我会把锤子扔过去。', '闭了闭眼，又把青铜锤握紧')
          ],
          ops: [{ type: 'questDefer', questId: 'kilnRescue', evidenceRefs: ['defer-kiln-1'] }], settlements: [], stopReason: 'quest-deferred'
        };
      }
    },
    {
      id: 'rescue_with_ward', label: '用脉火护幕挡住热汽，抬梁救人', priority: 125, keywords: ['脉火护幕', '护幕', '挡热汽', '抬梁'], uses: { kind: 'abilities', id: 'pulseWard' },
      available: state => atArea(state, 'kilnInterior') && state.quests.kilnRescue?.status === 'active' && knowsSkill(state, PLAYER_ID, 'pulseWard'),
      build(state) {
        const oldXp = state.characters[PLAYER_ID].progression.xp;
        return {
          beats: [
            narration('rescue-ward-1', '诺岚让芮莎把绳套绕过横梁，自己跪到漏汽管和帕洛之间。他吸气时把热意压进胸腔，呼气时撑开脉火护幕；第一股白汽撞上薄光，沿着他的肩膀分成两道滚向窑顶。'),
            dialogue('rescue-ward-2', 'resha', '现在。别跟它比力气，跟我的绳走。', '脚跟抵住石缝，双臂同时收紧'),
            narration('rescue-ward-3', '横梁被绳套抬高一掌。帕洛先抽出左腿，再抱住工具袋滚到诺岚身后；木架随即砸回地面，折断的木榫从护幕边缘擦过去。三人退到窑门外后，帕洛用双手撑地站了起来，伤腿能落地，也能自己走。'),
            narration('rescue-ward-4', '帕洛在工具袋里摸了半天，取出两枚互相咬合的青铜轮。他把还带着体温和白灰的滑轮放进诺岚手里，又亲自替他扣好固定销。'),
            dialogue('rescue-ward-5', 'paluo', '双齿滑轮。原本要装进丰水宴的新钟，现在先归你。拿它抬闸、拉人、抢别人的斧头都行——最后一种用法别说是我教的。', '终于笑出来，说完便试着走了两步')
          ],
          ops: [
            { type: 'resource', characterId: PLAYER_ID, resource: 'focus', amount: -4, evidenceRefs: ['rescue-ward-1'] },
            { type: 'encounter', encounterId: 'kiln', patch: { paluoState: 'rescued' }, evidenceRefs: ['rescue-ward-3'] },
            { type: 'characterStatus', characterId: 'paluo', status: '获救', statuses: ['腿部挫伤'], evidenceRefs: ['rescue-ward-3'] },
            { type: 'inventoryAdd', characterId: PLAYER_ID, itemId: 'doublePulley', quantity: 1, evidenceRefs: ['rescue-ward-4', 'rescue-ward-5'] },
            { type: 'xp', characterId: PLAYER_ID, amount: 10, sourceId: 'quest-kiln-rescue', evidenceRefs: ['rescue-ward-3'] },
            { type: 'questClose', questId: 'kilnRescue', outcome: '帕洛安全离开旧窑', evidenceRefs: ['rescue-ward-3', 'rescue-ward-5'] },
            { type: 'setScene', locationId: 'canal', areaId: 'kilnExterior', timeLabel: '丰水宴前一日 · 正午', presentCharacterIds: ['resha', 'paluo'], pulse: ['帕洛已经脱离坍塌范围', '旧窑仍在漏汽，受困者能够自己离开。'], evidenceRefs: ['rescue-ward-3'] },
            { type: 'timeline', title: '白灰里的三次敲击', preview: '诺岚和芮莎把帕洛从塌架与漏汽之间救了出来。', summary: '诺岚用脉火护幕分开热汽，芮莎抬起横梁，帕洛得以自行离开旧窑。他把刚做好的双齿滑轮赠给诺岚。', impact: '帕洛获救；双齿滑轮进入行囊；诺岚获得经验。', evidenceRefs: ['rescue-ward-3', 'rescue-ward-5'] }
          ],
          settlements: [
            settlement('quest-kiln-complete', 'quest-completed', '任务完成 · 窑下的敲击声', '帕洛已经安全离开漏汽和坍塌范围。'),
            settlement('get-double-pulley', 'item', '获得物品 · 双齿滑轮', '帕洛亲手交给诺岚的双齿滑轮已收入行囊。'),
            settlement('xp-kiln-rescue', 'xp', '经验提升 · +10 XP', `${oldXp} → ${oldXp + 10} XP；达到下一等级要求，可以在安全地点选择成长。`)
          ], stopReason: 'quest-closed'
        };
      }
    },
    {
      id: 'rescue_with_rope', label: '让芮莎架绳，贴近横梁拖出帕洛', priority: 120, keywords: ['绳索', '绳卷', '架绳', '拖出'], uses: { kind: 'items', id: 'ropeCoil' },
      available: state => atArea(state, 'kilnInterior') && state.quests.kilnRescue?.status === 'active' && inventoryQuantity(state, PLAYER_ID, 'ropeCoil') > 0,
      build(state) {
        const oldXp = state.characters[PLAYER_ID].progression.xp;
        return {
          beats: [
            narration('rescue-rope-1', '芮莎爬上窑门残墙，把蜡麻绳绕过铸铁管再垂回地面。诺岚钻到横梁内侧，将绳套推到受力最重的木节下；热汽贴着他的左臂扫过，皮肤立刻泛起一片刺痛的红。'),
            dialogue('rescue-rope-2', 'resha', '绳吃住了。帕洛，数到三只管自己的腿；诺岚，你要是敢在二的时候逞强，我就连你一起拖。', '两脚蹬住残墙，绳索在护腕上绷直'),
            narration('rescue-rope-3', '三个人同时发力。横梁被拉离地面，帕洛抱着工具袋爬出白雾；诺岚最后松开绳套，退到窑门外时左臂已经起了两枚水泡。帕洛的伤腿能着地，他扶着墙走过几步，确认自己已经离开继续坍塌的范围。'),
            narration('rescue-rope-4', '帕洛从工具袋里取出一套双齿滑轮，吹掉轮齿里的白灰，亲手扣在诺岚的行囊外侧。'),
            dialogue('rescue-rope-5', 'paluo', '拿着。你们这套绳法缺的就是它。下次再抬这么蠢的梁子，至少别先烫熟一条胳膊。', '蹲下检查诺岚的灼伤，嘴仍没有停')
          ],
          ops: [
            { type: 'damage', characterId: PLAYER_ID, amount: 4, status: '轻度灼伤', evidenceRefs: ['rescue-rope-1', 'rescue-rope-3'] },
            { type: 'encounter', encounterId: 'kiln', patch: { paluoState: 'rescued' }, evidenceRefs: ['rescue-rope-3'] },
            { type: 'characterStatus', characterId: 'paluo', status: '获救', statuses: ['腿部挫伤'], evidenceRefs: ['rescue-rope-3'] },
            { type: 'inventoryAdd', characterId: PLAYER_ID, itemId: 'doublePulley', quantity: 1, evidenceRefs: ['rescue-rope-4'] },
            { type: 'xp', characterId: PLAYER_ID, amount: 10, sourceId: 'quest-kiln-rescue', evidenceRefs: ['rescue-rope-3'] },
            { type: 'questClose', questId: 'kilnRescue', outcome: '帕洛安全离开旧窑', evidenceRefs: ['rescue-rope-3', 'rescue-rope-5'] },
            { type: 'setScene', locationId: 'canal', areaId: 'kilnExterior', timeLabel: '丰水宴前一日 · 正午', presentCharacterIds: ['resha', 'paluo'], pulse: ['帕洛已经脱离坍塌范围', '诺岚的左臂被热汽灼伤，旧窑仍在漏汽。'], evidenceRefs: ['rescue-rope-3'] }
          ],
          settlements: [
            settlement('combat-burn-noran', 'combat', '热汽灼伤 · 诺岚', `受到 4 点伤害；生命 ${state.characters[PLAYER_ID].vitals.current - 4} / ${state.characters[PLAYER_ID].vitals.max}。`),
            settlement('quest-kiln-complete', 'quest-completed', '任务完成 · 窑下的敲击声', '帕洛已经安全离开漏汽和坍塌范围。'),
            settlement('get-double-pulley', 'item', '获得物品 · 双齿滑轮', '帕洛亲手交给诺岚的双齿滑轮已收入行囊。'),
            settlement('xp-kiln-rescue', 'xp', '经验提升 · +10 XP', `${oldXp} → ${oldXp + 10} XP；达到下一等级要求，可以在安全地点选择成长。`)
          ], stopReason: 'quest-closed'
        };
      }
    },
    {
      id: 'use_cooling_salve', label: '用凉灰膏处理诺岚的灼伤', priority: 115, keywords: ['使用凉灰膏', '凉灰膏', '治疗灼伤', '上药'], uses: { kind: 'items', id: 'coolingSalve' },
      available: state => inventoryQuantity(state, PLAYER_ID, 'coolingSalve') > 0 && state.characters[PLAYER_ID].vitals.current < state.characters[PLAYER_ID].vitals.max,
      build(state) {
        const healed = Math.min(6, state.characters[PLAYER_ID].vitals.max - state.characters[PLAYER_ID].vitals.current);
        return {
          beats: [
            narration('salve-use-1', '诺岚撕开凉灰膏的蜡纸，把灰白药泥沿灼伤边缘抹开。刺痛先变成更尖的一瞬，随后迅速退成沉闷凉意；水泡没有消失，手臂却已经能正常弯曲。'),
            dialogue('salve-use-2', 'resha', '今晚再换一次干布。现在这条胳膊归你，别急着拿它证明什么。', '替他把空药罐收走')
          ],
          ops: [
            { type: 'inventoryRemove', characterId: PLAYER_ID, itemId: 'coolingSalve', quantity: 1, evidenceRefs: ['salve-use-1'] },
            { type: 'heal', characterId: PLAYER_ID, amount: healed, clearStatus: '轻度灼伤', evidenceRefs: ['salve-use-1'] }
          ],
          settlements: [settlement('use-cooling-salve', 'item', '使用物品 · 凉灰膏', `凉灰膏 ×1 已消耗；诺岚恢复 ${healed} 点生命。`)], stopReason: 'item-used'
        };
      }
    },
    {
      id: 'go_to_willow_slope', label: '到柳桥坡休整', priority: 100, keywords: ['柳桥坡', '休整', '休息', '离开旧窑'],
      available: state => ['canalFoot', 'kilnExterior', 'kilnInterior'].includes(state.scene.areaId) && state.encounters.sluice.stage !== 'combat',
      build(state) {
        const paluoRescued = state.encounters.kiln.paluoState === 'rescued';
        let departure;
        if (paluoRescued) {
          departure = '帕洛坚持自己走回通往镇里的岔路。他每走十几步便停下来活动伤腿，嘴上仍在解释双齿滑轮的每一种错误用法；确认山下配水队看见他后，诺岚和芮莎才继续往柳桥坡上行。';
        } else if (state.scene.areaId === 'kilnInterior' && state.encounters.kiln.paluoState === 'trapped') {
          departure = '诺岚把去向告诉帕洛，随后和芮莎从窑门下退回山风里。身后的青铜锤又敲了三下，帕洛喘过一口气，隔着漏汽喊他们若回来就先报一声；两人沿白灰浅沟重新踏上维护路。';
        } else if (state.scene.areaId === 'kilnExterior') {
          departure = state.encounters.kiln.paluoState === 'trapped'
            ? '两人离开半塌窑门，帕洛的锤声在石墙后又响了三下；等他们绕过白灰坡，敲击已经被风切得断断续续。'
            : '两人离开半塌窑门，沿白灰浅沟走回通往上闸的维护路；三次一组的敲击声在身后逐渐变轻。';
        } else if (hasFlag(state, 'kiln-tapping-heard')) {
          departure = '两人从渠脚沿主维护路上行，没有转进通往旧窑的白灰浅沟。西边三次一组的敲击隔着山坡跟了一阵，随后被空水槽里的风声盖住。';
        } else {
          departure = '两人离开渠脚的维护棚，沿着最下层石槽往上走。干涸槽壁把脚步声传得很远，山风卷着红苔种子越过检修梯，前方的桥影在两道坡脊之间时隐时现。';
        }
        return {
          beats: [
            narration('travel-willow-1', departure),
            narration('travel-willow-2', '柳桥坡横跨两道干渠，桥下原本的水雾只剩潮湿气味。桥边的平地从转角后展开，更高处的上闸烟囱也越过树梢露了出来；背风石墙旁还有一眼仍在滴水的小泉，足够让人休息、训练或坐下谈话。')
          ],
          ops: [
            { type: 'setScene', locationId: 'canal', areaId: 'willowSlope', timeLabel: '丰水宴前一日 · 午后', presentCharacterIds: ['resha'], pulse: ['柳桥下没有流水', '背风坡足够安全，可以休整或继续前往上闸。'], evidenceRefs: ['travel-willow-2'] },
            ...(paluoRescued ? [{ type: 'characterMove', characterId: 'paluo', areaId: 'townGate', evidenceRefs: ['travel-willow-1'] }] : [])
          ], settlements: [], stopReason: 'travel-complete'
        };
      }
    },
    {
      id: 'level_learn_unweight_step', label: '提升等级，向芮莎学习卸势踏', priority: 130, keywords: ['升级', '卸势踏', '学习技能', '芮莎教'],
      available: state => atArea(state, 'willowSlope') && state.characters[PLAYER_ID].progression.levelUpPending && !knowsSkill(state, PLAYER_ID, 'unweightStep'),
      build() {
        return {
          beats: [
            narration('learn-step-1', '芮莎在泥地上画出两组脚印，让诺岚站在其中一组。她不用钩刃，只用一根桥桩粗细的枯枝连续压向他的肩；诺岚最初总想硬挡，第三次才顺着压力撤掉前脚，让枯枝从肋侧滑过去。'),
            dialogue('learn-step-2', 'resha', '这才叫卸势。你让开的是力量经过的路，自己还在原地。记住脚跟先松，眼睛别离开对方的手。', '用靴尖把他的后脚拨正'),
            narration('learn-step-3', '两人又练了十几轮。诺岚最后一次侧移时，枯枝擦过外套却没碰到身体；他顺势贴到芮莎侧面，手掌已经按住她持枝的手腕。芮莎看了一眼那个位置，点头收招。')
          ],
          ops: [
            { type: 'levelUp', characterId: PLAYER_ID, newLevel: 2, nextLevelXp: 240, evidenceRefs: ['learn-step-3'] },
            { type: 'learnSkill', characterId: PLAYER_ID, skillId: 'unweightStep', evidenceRefs: ['learn-step-1', 'learn-step-3'] }
          ],
          settlements: [
            settlement('level-up-2', 'level', '等级提升 · 1 → 2', '诺岚完成一次主动成长，生命与耐力上限提高。'),
            settlement('learn-unweight-step', 'skill', '学会技能 · 卸势踏', '卸开重击并换取侧面位置的近身战技已经加入技能栏。')
          ], stopReason: 'growth'
        };
      }
    },
    {
      id: 'level_learn_draw_flow', label: '提升等级，深化息术并学习牵流术', priority: 129, keywords: ['升级', '牵流术', '深化息术', '学习技能'],
      available: state => atArea(state, 'willowSlope') && state.characters[PLAYER_ID].progression.levelUpPending && !knowsSkill(state, PLAYER_ID, 'drawFlow'),
      build() {
        return {
          beats: [
            narration('learn-flow-1', '诺岚在小泉下摆了三片弯叶，用脉火护幕的呼吸去碰水线。他不再把力量撑成整面薄光，而是把每次呼气收成一股窄流；水先溅得到处都是，随后逐渐沿三片叶子依次转向。'),
            dialogue('learn-flow-2', 'resha', '你现在像在劝水改路，听起来比命令它聪明。继续，别因为它肯听一次就得意。', '坐在桥栏上晃着靴尖'),
            narration('learn-flow-3', '最后一轮，泉水从第一片叶尖滑到第二片背面，又贴着第三片落进杯口。诺岚散去呼吸时，杯里没有多一滴，也没有少一滴。')
          ],
          ops: [
            { type: 'levelUp', characterId: PLAYER_ID, newLevel: 2, nextLevelXp: 240, evidenceRefs: ['learn-flow-3'] },
            { type: 'learnSkill', characterId: PLAYER_ID, skillId: 'drawFlow', evidenceRefs: ['learn-flow-1', 'learn-flow-3'] }
          ],
          settlements: [
            settlement('level-up-2', 'level', '等级提升 · 1 → 2', '诺岚完成一次主动成长，生命与专注上限提高。'),
            settlement('learn-draw-flow', 'skill', '学会技能 · 牵流术', '精确牵引热水与蒸汽的息术已经加入技能栏。')
          ], stopReason: 'growth'
        };
      }
    },
    {
      id: 'talk_resha_willow', label: '坐在柳桥边和芮莎聊聊', priority: 85, keywords: ['芮莎', '柳桥', '聊天', '渡桥'],
      available: state => atArea(state, 'willowSlope') && !did(state, 'talk_resha_willow'),
      build() {
        return {
          beats: [
            narration('willow-talk-1', '芮莎把靴子脱下来晾在桥栏上，脚踝留着被湿绳磨出的浅红印。她从行囊里掰出两块硬饼，把不那么焦的一块递给诺岚；桥下没有水，远处却不断传来镇里试钟的声音。'),
            dialogue('willow-talk-2', 'resha', '我真买下渡桥以后，最先要做的事就是在收费棚后面加张床。跑完夜桥能直接倒下，不用再跟你争旅店里那条没破洞的毯子。', '咬着硬饼，话说得像已经量过尺寸'),
            dialogue('willow-talk-3', 'resha', '不过你可以来。付不付过桥钱另说，床的事可以商量。', '转头看向山下，耳尖在角根旁微微发红')
          ],
          ops: [
            { type: 'relationship', relationshipId: 'resha', trust: 1, affection: 1, desireKnown: true, evidenceRefs: ['willow-talk-2', 'willow-talk-3'] },
            { type: 'flag', flag: 'resha-private-interest', evidenceRefs: ['willow-talk-3'] }
          ], settlements: [], stopReason: 'relationship-choice'
        };
      }
    },
    {
      id: 'ask_resha_for_privacy', label: '问芮莎是否想私下亲近一会儿', priority: 95, keywords: ['亲近', '独处', '接吻', '芮莎'],
      available: state => atArea(state, 'willowSlope') && hasFlag(state, 'resha-private-interest') && intimacyStage(state) === 'none',
      build() {
        return {
          beats: [
            narration('intimacy-ask-1', '诺岚没有替她那句“可以商量”补上答案。他把硬饼收好，坐得更近一些，先问她此刻是否也想把同行者之间的距离放下。'),
            dialogue('intimacy-ask-2', 'resha', '我想。可以先接吻，也可以去桥后的背风棚里待一会儿。你若只想说说话，现在告诉我也行。', '正面看着他，手仍放在自己膝上')
          ],
          ops: [{ type: 'intimacy', patch: { stage: 'invited', sceneAreaId: 'willowSlope', grants: { noran: [], resha: ['kissing'] }, lastChoice: null }, evidenceRefs: ['intimacy-ask-1', 'intimacy-ask-2'] }],
          settlements: [], stopReason: 'consent-choice'
        };
      }
    },
    {
      id: 'accept_resha_kiss', label: '明确同意，先和芮莎接吻', priority: 120, keywords: ['同意', '接吻', '吻芮莎', '继续亲近'],
      available: state => atArea(state, 'willowSlope') && intimacyStage(state) === 'invited',
      build() {
        return {
          beats: [
            narration('kiss-1', '诺岚告诉芮莎自己也想接吻，随后停在她伸手就能碰到的位置。芮莎抬手扶住他的后颈，把他拉近；她的角从他鬓边擦过，两个人先因为差点撞上而笑了一声，第二次才真正吻到一起。'),
            narration('kiss-2', '亲吻慢下来后，芮莎把额头抵在诺岚肩上，手指仍松松扣着他的衣领。她没有把这一步当成后面任何事的默认许可，只等他决定接下来想说什么。')
          ],
          ops: [
            { type: 'intimacy', patch: { stage: 'kissing', sceneAreaId: 'willowSlope', grants: { noran: ['kissing'], resha: ['kissing'] }, lastChoice: 'kissed' }, evidenceRefs: ['kiss-1'] },
            { type: 'relationship', relationshipId: 'resha', affection: 1, evidenceRefs: ['kiss-1'] }
          ], settlements: [], stopReason: 'consent-choice'
        };
      }
    },
    {
      id: 'decline_resha_privacy', label: '说清自己现在只想休息', priority: 110, keywords: ['拒绝', '不想', '只休息', '停下'],
      available: state => atArea(state, 'willowSlope') && intimacyStage(state) === 'invited',
      build() {
        return {
          beats: [
            narration('decline-private-1', '诺岚告诉芮莎自己此刻只想休息，不想把亲近继续下去。芮莎听完便往桥栏另一边挪出一点位置，把剩下的硬饼重新掰成两半。'),
            dialogue('decline-private-2', 'resha', '那就休息。等你的腿不酸了，我们再为上闸院找麻烦。', '语气和平时一样，把较大的一半递给他')
          ],
          ops: [{ type: 'intimacy', patch: { stage: 'declined', sceneAreaId: 'willowSlope', grants: { noran: [], resha: [] }, lastChoice: 'declined' }, evidenceRefs: ['decline-private-1'] }],
          settlements: [], stopReason: 'relationship'
        };
      }
    },
    {
      id: 'propose_sex_with_resha', label: '告诉芮莎自己想和她做爱，并先谈清界限', priority: 115, keywords: ['做爱', '性爱', '上床', '谈界限'],
      available: state => atArea(state, 'willowSlope') && intimacyStage(state) === 'kissing',
      build() {
        return {
          beats: [
            narration('sex-proposal-1', '诺岚没有用动作替自己回答。他松开她的衣领，直接说自己想和她做爱，也问她愿不愿意；他把不想做的事、需要避开的旧伤和随时可以停下都一并说清。'),
            dialogue('sex-proposal-2', 'resha', '我愿意。别碰左角根那道裂口，先慢一点；我说停，你就停。你也是。要改主意，我们就在这里吃完硬饼。', '逐条回应，确认诺岚听清以后才重新握住他的手'),
            narration('sex-proposal-3', '背风棚就在桥后，里面铺着维护工留下的干草垫。两人仍站在原处，去不去、继续到哪一步，都留给接下来的决定。')
          ],
          ops: [{ type: 'intimacy', patch: { stage: 'sex-consented', sceneAreaId: 'willowSlope', grants: { noran: ['kissing','sex'], resha: ['kissing','sex'] }, lastChoice: 'sex-discussed' }, evidenceRefs: ['sex-proposal-1', 'sex-proposal-2'] }],
          settlements: [], stopReason: 'consent-choice'
        };
      }
    },
    {
      id: 'continue_sex_with_resha', label: '确认彼此仍愿意，去背风棚做爱', priority: 120, keywords: ['继续做爱', '去背风棚', '确认同意', '性爱'],
      available: state => atArea(state, 'willowSlope') && intimacyStage(state) === 'sex-consented' && state.relationships.resha.intimacy.grants.noran.includes('sex') && state.relationships.resha.intimacy.grants.resha.includes('sex'),
      build() {
        return {
          beats: [
            narration('sex-scene-1', '进背风棚前，诺岚又问了一次。芮莎回答愿意，先解开自己的护腕和外套；诺岚替她把角饰放到触手可及的木箱上，她则拉开他的腰带，在真正脱下彼此衣物前仍留出让任何一方后退的距离。'),
            narration('sex-scene-2', '他们在干草垫上接吻、抚摸，按刚才说好的速度靠近。芮莎用手引导诺岚避开左角根的旧裂口，诺岚每次改变动作都等她回应；她也会停下来问他的肩背是否舒服。两个人都明确说出想继续，才让身体真正结合。'),
            narration('sex-scene-3', '喘息和棚外的风声混在一起，性爱没有变成谁对谁的奖赏，也没有替他们决定明天。结束后，芮莎先取回外套盖住两人，又把水壶递给诺岚；他们肩挨着肩躺了一会儿，谈起上闸院时仍会互相打断，和平常没有两样。')
          ],
          ops: [
            { type: 'intimacy', patch: { stage: 'aftercare', sceneAreaId: 'willowSlope', grants: { noran: [], resha: [] }, lastChoice: 'sex' }, evidenceRefs: ['sex-scene-1', 'sex-scene-2', 'sex-scene-3'] },
            { type: 'relationship', relationshipId: 'resha', trust: 1, affection: 1, evidenceRefs: ['sex-scene-3'] },
            { type: 'flag', flag: 'resha-sex-happened', evidenceRefs: ['sex-scene-2'] }
          ], settlements: [], stopReason: 'intimacy-complete'
        };
      }
    },
    {
      id: 'stop_intimacy', label: '停下来，改为拥抱或各自休息', priority: 140, keywords: ['停止', '停下', '不继续', '改为拥抱'],
      available: state => atArea(state, 'willowSlope') && ['kissing', 'sex-consented'].includes(intimacyStage(state)),
      build() {
        return {
          beats: [
            narration('intimacy-stop-1', '诺岚说自己想停下来。芮莎立即松开手，替两人之间留出距离；等他确认只想抱一会儿，她才重新靠过来，把外套搭在他们膝上。'),
            dialogue('intimacy-stop-2', 'resha', '好。停在这里。水壶在左边，想一个人待着也直接说。', '没有追问理由，也没有把拒绝记成亏欠')
          ],
          ops: [{ type: 'intimacy', patch: { stage: 'stopped', sceneAreaId: 'willowSlope', grants: { noran: [], resha: [] }, lastChoice: 'stopped' }, evidenceRefs: ['intimacy-stop-1'] }],
          settlements: [], stopReason: 'intimacy-stopped'
        };
      }
    },
    {
      id: 'travel_to_sluice', label: '继续上山，前往上闸院', priority: 90, keywords: ['前往上闸院', '继续上山', '泵室', '上闸'],
      available: state => state.scene.locationId !== 'sluice' && state.knownLocationIds.includes('sluice') && encounterStage(state) !== 'combat',
      travelTarget: 'sluice',
      build(state) {
        const paluoRescued = state.encounters.kiln.paluoState === 'rescued'
          && ['kilnExterior', 'kilnInterior'].includes(state.scene.areaId);
        let departure;
        if (state.scene.locationId === 'town') {
          departure = '两人从铜雨镇北坡踏上维护路，越过渠脚与三道干涸溢流口。镇里的试钟声逐渐落到身后，路旁开始出现被新靴踩断的银茅。';
        } else if (state.scene.areaId === 'kilnInterior' && state.encounters.kiln.paluoState === 'trapped') {
          departure = '诺岚把去向告诉帕洛，和芮莎从窑门下退回维护路。帕洛的青铜锤隔着石坡又敲了三下，间隔比先前更长；两人继续上山，越过三道干涸溢流口。';
        } else if (state.scene.areaId === 'kilnExterior' && state.encounters.kiln.paluoState === 'trapped') {
          departure = '两人离开半塌窑门，沿白灰浅沟回到维护路。帕洛的锤声在石坡后逐渐变轻，他们继续上山，越过三道干涸溢流口。';
        } else if (paluoRescued) {
          departure = '帕洛拄着窑木走到下山岔路，被一支配水队扶上骡车。确认车轮已经朝镇子转动后，诺岚和芮莎才继续上山，越过三道干涸溢流口。';
        } else if (state.scene.areaId === 'kilnExterior') {
          departure = '两人从半塌窑门外退回维护路，门内三次一组的敲击声渐渐落在山风后面；他们继续上山，越过三道干涸溢流口。';
        } else if (state.scene.areaId === 'willowSlope') {
          departure = '两人离开柳桥坡的背风石墙，沿桥后的检修阶继续上山。小泉的滴水声很快被空槽里的风声盖住，三道干涸溢流口依次落到身后。';
        } else if (hasFlag(state, 'kiln-tapping-heard')) {
          departure = '两人从渠脚沿主维护路继续上山，没有转进西边的白灰浅沟。三次一组的敲击隔着山坡越来越轻，三道干涸溢流口依次落到身后。';
        } else {
          departure = '两人从渠脚沿主维护路继续上山，越过三道干涸溢流口。空槽里的风卷着细沙向下滑，路旁开始出现被新靴踩断的银茅。';
        }
        return {
          beats: [
            narration('travel-sluice-1', departure + '再往上，一缕本不该出现的炉烟从上闸院烟囱里斜飘出来。'),
            narration('travel-sluice-2', '铁栅门和泵房外墙在坡顶合成一道灰影。院门没有关严，里面传来链条猛然绷紧的巨响，随后是一声低沉兽鸣；门外两座石墩已经近在前方，院内的人仍被墙体和暮色挡着。')
          ],
          ops: [
            { type: 'setScene', locationId: 'sluice', areaId: 'sluiceExterior', timeLabel: '丰水宴前一日 · 傍晚', presentCharacterIds: [], pulse: ['上闸院烟囱正在冒烟', '院内有链条与大型动物的声音，人物尚未进入视野。'], evidenceRefs: ['travel-sluice-2'] },
            ...(paluoRescued ? [{ type: 'characterMove', characterId: 'paluo', areaId: 'townGate', evidenceRefs: ['travel-sluice-1'] }] : [])
          ],
          settlements: [settlement('arrive-sluice', 'location', '◇ 旅途推进 · 上闸院在望', '铁栅门与泵房外墙出现在坡顶，院内情况仍待确认。', { locationId: 'sluice' })], stopReason: 'travel-complete'
        };
      }
    },
    {
      id: 'enter_sluice_yard', label: '推开院门，查看泵室', priority: 120, keywords: ['进入上闸院', '推门', '查看泵室', '进去'],
      available: state => atArea(state, 'sluiceExterior') && encounterStage(state) === 'unseen',
      build() {
        return {
          beats: [
            narration('enter-sluice-1', '诺岚推开铁栅门，先看见横在院里的三只撬箱和一口被拆开的工具柜。泵室正门敞着，一名高大的兽人女人守在卵箱旁，湿发绑成短辫；她左手握着登船斧，右手正示意身边的持矛男人别先动手。'),
            dialogue('enter-sluice-2', 'duranya', '杜兰娅，短锚打捞队。这里没有你们的货，也没有我们想杀的人。退到门外，我们还能把今天当成各自倒霉。', '站在卵箱前，先报出自己的名字'),
            narration('enter-sluice-3', '泵室深处，一头背脊泛红的赤脊泉蜥母兽被粗链锁在闸架上。它的右肩已经磨出血，仍一次次撞向装着三枚灰红色卵的木箱；每次链条绷紧，弯曲的闸门止动爪便跟着抬起一线，水却没有流下来。持矛男人换了站位，杜兰娅喊他“索恩”，两名闯入者和母兽这才完整落进诺岚视野。')
          ],
          ops: [
            { type: 'setScene', locationId: 'sluice', areaId: 'pumpRoom', timeLabel: '丰水宴前一日 · 傍晚', presentCharacterIds: ['resha','duranya','sorn','springLizard'], pulse: ['短锚队与被锁住的母兽占据泵室', '卵箱、弯曲的止动爪和断流彼此有关，下一步仍由诺岚决定。'], evidenceRefs: ['enter-sluice-1', 'enter-sluice-3'] },
            { type: 'discoverCharacters', characterIds: ['duranya','sorn','springLizard'], evidenceRefs: ['enter-sluice-2', 'enter-sluice-3'] },
            { type: 'encounter', encounterId: 'sluice', patch: { stage: 'confrontation', raiderDisposition: 'present', motherState: 'chained', eggState: 'raiders' }, evidenceRefs: ['enter-sluice-1', 'enter-sluice-3'] },
            { type: 'thread', threadId: 'waterShortage', patch: { sluiceState: 'jammed', knownFactsAppend: ['短锚队取走泉蜥卵并锁住母兽', '母兽撞弯止动爪导致上闸无法开启'] }, evidenceRefs: ['enter-sluice-3'] }
          ], settlements: [], stopReason: 'confrontation'
        };
      }
    },
    {
      id: 'reenter_pump_room', label: '重新进入泵室', priority: 105, keywords: ['重新进入泵室', '回泵室', '查看现场'],
      available: state => atArea(state, 'sluiceExterior') && encounterStage(state) !== 'unseen',
      build(state) {
        const corpseThere = Object.values(state.corpses).some(corpse => corpse.areaId === 'pumpRoom' && corpse.state === 'present');
        const raidersPresent = ['confrontation','talking','combat','advantage'].includes(encounterStage(state));
        const motherStillChained = state.encounters.sluice.motherState === 'chained';
        const cast = ['resha'];
        if (raidersPresent && state.characters.duranya.vitals.current > 0) cast.push('duranya');
        if (raidersPresent && state.characters.sorn.vitals.current > 0) cast.push('sorn');
        if (motherStillChained) cast.push('springLizard');
        const motherText = motherStillChained ? '被锁住的赤脊泉蜥仍伏在闸架旁，粗链随着呼吸轻轻擦过石地。' : '';
        return {
          beats: [
            narration('reenter-pump-1', corpseThere
              ? '诺岚再次推开泵室门。炉火已经低了一截，索恩的尸体仍躺在闸轮旁，短矛留在离右手半步的位置；胸前的血沿石缝淌得更远，门边没有搬动身体留下的拖痕。' + motherText
              : raidersPresent
                ? '诺岚再次进入泵室。杜兰娅仍守在卵箱前，索恩把短矛换到了另一只手；炉边多了一小堆剥落的灰，双方先前留出的距离却没有缩短。' + motherText
                : '诺岚再次进入泵室。散落的工具仍铺在闸轮下，弯曲的止动爪卡在槽口，被拖动的卵箱也留着两道清楚的木痕。' + motherText)
          ],
          ops: [{ type: 'setScene', locationId: 'sluice', areaId: 'pumpRoom', timeLabel: state.scene.timeLabel, presentCharacterIds: cast, pulse: raidersPresent ? ['短锚队仍占着卵箱一侧', '母兽、兽卵与弯曲的止动爪仍牵制着彼此。'] : corpseThere ? ['索恩的尸体仍在闸轮旁', '现场血迹、武器和损坏都没有被处置。'] : ['泵室保留着先前冲突的痕迹', '止动爪和水流仍需实际处理。'], evidenceRefs: ['reenter-pump-1'] }],
          settlements: [], stopReason: 'scene-transition'
        };
      }
    },
    {
      id: 'talk_to_duranya', label: '先问杜兰娅为什么拿走兽卵', priority: 110, keywords: ['谈判', '杜兰娅', '为什么', '兽卵'],
      available: state => atArea(state, 'pumpRoom') && encounterStage(state) === 'confrontation',
      build() {
        return {
          beats: [
            narration('talk-duranya-1', '诺岚没有拔刀。他把双手留在杜兰娅看得见的位置，问她为何拆开闸院、拿走泉蜥的卵。索恩的矛尖没有放低，母兽又一次拉紧锁链，泵室地面跟着轻震。'),
            dialogue('talk-duranya-2', 'duranya', '三枚卵能抵我们的船料债。我们原以为母兽在下游，进来才发现它守着泵室；索恩关闸，我套链，止动爪就在那时候撞弯了。把路让开，我们带卵走，水闸留给你们。', '没有粉饰经过，也没有放下斧头'),
            dialogue('talk-duranya-3', 'resha', '她说的顺序对得上痕迹。让她们带卵走，母兽会追到镇路；把人逼急，闸架也经不起再撞一次。', '贴近诺岚耳边，只说自己能确认的部分')
          ],
          ops: [{ type: 'encounter', encounterId: 'sluice', patch: { stage: 'talking', raiderDisposition: 'talking' }, evidenceRefs: ['talk-duranya-2'] }],
          settlements: [], stopReason: 'negotiation-choice'
        };
      }
    },
    {
      id: 'negotiate_eggs_return', label: '提出归还兽卵，换短锚队安全离开', priority: 115, keywords: ['归还兽卵', '安全离开', '谈条件', '放他们走'],
      available: state => atArea(state, 'pumpRoom') && encounterStage(state) === 'talking',
      build(state) {
        const oldXp = state.characters[PLAYER_ID].progression.xp;
        return {
          beats: [
            dialogue('negotiate-return-1', 'noran', '把三枚卵放回泵池边，留下你们拆下的销钉。我和芮莎退到院门，让你们带自己的装备离开。母兽追卵，不追你们；镇里恢复水以后，也没人需要在今晚追一支空手队伍。', '把交换条件逐项说清'),
            narration('negotiate-return-2', '杜兰娅看了索恩一眼，又看向不断绷紧的闸架。她没有立刻答应，而是把斧柄在掌心转了半圈，算完卵、船债和一座随时会塌的泵室。'),
            dialogue('negotiate-return-3', 'duranya', '销钉留下，卵也留下。院门外给我们二十息；以后你若在灼溪见到短锚船，别装作今天没谈成过。', '先把斧头挂回腰侧'),
            narration('negotiate-return-4', '索恩把卵箱推到泵池边，杜兰娅则从工具袋倒出两枚闸销。两人退过院门后没有回头，脚步沿山路逐渐远去；泵室里只剩赤脊泉蜥母兽、卵箱和仍被卡住的上闸。')
          ],
          ops: [
            { type: 'encounter', encounterId: 'sluice', patch: { stage: 'resolved', raiderDisposition: 'fled', eggState: 'returned' }, evidenceRefs: ['negotiate-return-3', 'negotiate-return-4'] },
            { type: 'setSceneCast', presentCharacterIds: ['resha','springLizard'], evidenceRefs: ['negotiate-return-4'] },
            { type: 'xp', characterId: PLAYER_ID, amount: 15, sourceId: 'resolve-short-anchor-peace', evidenceRefs: ['negotiate-return-3'] },
            { type: 'timeline', title: '短锚队的退路', preview: '诺岚用卵与安全退路换走了短锚队。', summary: '杜兰娅接受交换，留下兽卵和闸门销钉，带索恩空手离开上闸院。冲突没有留下尸体，短锚队也记住了这次谈判。', impact: '短锚队离开；母兽和损坏的上闸仍需处理。', evidenceRefs: ['negotiate-return-3', 'negotiate-return-4'] }
          ],
          settlements: [settlement('xp-raider-peace', 'xp', '经验提升 · +15 XP', `${oldXp} → ${oldXp + 15} XP；解决阻碍的经验与是否杀人无关。`)], stopReason: 'encounter-resolved'
        };
      }
    },
    {
      id: 'start_combat', label: '拔出短刀，逼短锚队离开卵箱', priority: 108, keywords: ['攻击', '拔刀', '战斗', '短刀'], uses: { kind: 'abilities', id: 'shortBlade' },
      available: state => atArea(state, 'pumpRoom') && ['confrontation','talking'].includes(encounterStage(state)),
      build(state) {
        return {
          beats: [
            narration('combat-start-1', '诺岚拔出短刀，向卵箱与杜兰娅之间切入。索恩立刻把短矛横过来，矛杆撞在刀背上；两件武器沿着彼此的力道滑开，诺岚的刀尖划破索恩外衣，却没有碰到皮肉。'),
            narration('combat-start-2', '杜兰娅从侧面抡起登船斧。芮莎用短钩扯偏斧柄，斧刃仍擦过诺岚肩头，把外套和下面的皮肤一同割开；他退到闸轮旁，索恩守住卵箱，母兽则被兵器声刺激得再次撞向锁链。'),
            dialogue('combat-start-3', 'duranya', '最后一次。退，或者就把这座泵室一起拆了。', '压低斧刃，脚下重新找稳位置')
          ],
          ops: [
            { type: 'damage', characterId: PLAYER_ID, amount: 3, status: '肩部划伤', evidenceRefs: ['combat-start-2'] },
            { type: 'encounter', encounterId: 'sluice', patch: { stage: 'combat', raiderDisposition: 'hostile' }, evidenceRefs: ['combat-start-1', 'combat-start-2'] }
          ],
          settlements: [settlement('combat-start-damage', 'combat', '杜兰娅 → 诺岚', `登船斧擦伤造成 3 点伤害；生命 ${state.characters[PLAYER_ID].vitals.current - 3} / ${state.characters[PLAYER_ID].vitals.max}。`)], stopReason: 'combat-round'
        };
      }
    },
    {
      id: 'retreat_from_sluice_combat', label: '让芮莎封住门口，撤到院外', priority: 122, keywords: ['撤退', '退到院外', '离开战斗', '封住门口'],
      available: state => atArea(state, 'pumpRoom') && encounterStage(state) === 'combat',
      build(state) {
        return {
          beats: [
            dialogue('combat-retreat-1', 'noran', '芮莎，门口。我们先出去。', '短刀仍朝向索恩，脚下开始往侧门移动'),
            narration('combat-retreat-2', '芮莎把短钩甩上泵柱旁的空工具架，借着两人后退的力道将它整个拉倒。铁钳、锤子和销钉滚过地面，迫使索恩收矛避开；杜兰娅仍从架缝间送出一斧，斧尖擦过诺岚腰侧，在皮甲上划开一道口子。'),
            narration('combat-retreat-3', '诺岚跨过门槛后和芮莎同时拽紧侧门，倒下的工具架卡进门缝。杜兰娅在里面撞了一次便停手，先去压住被兵器声激怒的母兽；两人退到院外石墩后，泵室里的脚步也没有追出来。')
          ],
          ops: [
            { type: 'damage', characterId: PLAYER_ID, amount: 2, status: '腰侧擦伤', evidenceRefs: ['combat-retreat-2'] },
            { type: 'encounter', encounterId: 'sluice', patch: { stage: 'confrontation', raiderDisposition: 'recovered' }, evidenceRefs: ['combat-retreat-2', 'combat-retreat-3'] },
            { type: 'setScene', locationId: 'sluice', areaId: 'sluiceExterior', timeLabel: '丰水宴前一日 · 傍晚', presentCharacterIds: [], pulse: ['短锚队仍留在泵室内', '侧门被工具架暂时卡住，可以离开、重整或再次进入。'], evidenceRefs: ['combat-retreat-3'] }
          ],
          settlements: [settlement('combat-retreat-damage', 'combat', '杜兰娅 → 诺岚', `撤退时受到 2 点伤害；生命 ${state.characters[PLAYER_ID].vitals.current - 2} / ${state.characters[PLAYER_ID].vitals.max}。`)],
          stopReason: 'combat-ended'
        };
      }
    },
    {
      id: 'combat_unweight_step', label: '使用卸势踏，贴进杜兰娅斧柄内侧', priority: 130, keywords: ['卸势踏', '贴身', '躲斧', '侧移'], uses: { kind: 'abilities', id: 'unweightStep' },
      available: state => atArea(state, 'pumpRoom') && encounterStage(state) === 'combat' && knowsSkill(state, PLAYER_ID, 'unweightStep') && state.characters[PLAYER_ID].resources.stamina.current >= 3,
      build(state) {
        return {
          beats: [
            narration('combat-step-1', '杜兰娅的斧头从右肩压来。诺岚等到斧刃越过视线才松开前脚，身体贴着斧柄滑向内侧；重击砸中闸轮，他已经站到杜兰娅无法完整挥臂的位置。'),
            narration('combat-step-2', '诺岚用刀柄撞中她的持斧手腕，又用肩膀把她顶向泵柱。杜兰娅没有倒下，斧头却脱手落进排水沟；索恩想从后面补矛，被芮莎的短钩缠住矛杆，只能停在两步之外。'),
            dialogue('combat-step-3', 'resha', '脚跟先松。看来你真听进去了。', '仍拽着索恩的矛，朝诺岚咧嘴')
          ],
          ops: [
            { type: 'resource', characterId: PLAYER_ID, resource: 'stamina', amount: -3, evidenceRefs: ['combat-step-1'] },
            { type: 'damage', characterId: 'duranya', amount: 4, status: '手腕挫伤', evidenceRefs: ['combat-step-2'] },
            { type: 'encounter', encounterId: 'sluice', patch: { stage: 'advantage', raiderDisposition: 'disarmed' }, evidenceRefs: ['combat-step-2'] }
          ],
          settlements: [
            settlement('use-unweight-step', 'skill', '使用技能 · 卸势踏', '消耗 3 点耐力；诺岚取得杜兰娅身侧位置。'),
            settlement('damage-duranya-step', 'combat', '诺岚 → 杜兰娅', `刀柄与冲撞造成 4 点伤害；生命 ${state.characters.duranya.vitals.current - 4} / ${state.characters.duranya.vitals.max}。`)
          ], stopReason: 'combat-stage-change'
        };
      }
    },
    {
      id: 'combat_use_pulley', label: '把双齿滑轮扣上斧柄，和芮莎一起夺武器', priority: 129, keywords: ['双齿滑轮', '夺武器', '滑轮', '拉斧头'], uses: { kind: 'items', id: 'doublePulley' },
      available: state => atArea(state, 'pumpRoom') && encounterStage(state) === 'combat' && inventoryQuantity(state, PLAYER_ID, 'doublePulley') > 0,
      build(state) {
        return {
          beats: [
            narration('combat-pulley-1', '诺岚把双齿滑轮扣上闸柱，蜡麻绳另一端甩向杜兰娅的斧柄。芮莎的短钩接住绳圈，两人朝相反方向同时发力；轮齿一咬，登船斧被硬生生拉离杜兰娅掌心。'),
            narration('combat-pulley-2', '斧头撞上闸柱，杜兰娅的指节被绳结刮破。索恩刚迈出一步，芮莎已经把绷紧的绳当作栏杆拦在他膝前；短锚队失去重武器，卵箱与院门之间也露出一条退路。'),
            dialogue('combat-pulley-3', 'resha', '帕洛说别把最后一种用法算在他头上。我开始理解他为什么要先声明。', '脚下压住绳尾，没有松开优势')
          ],
          ops: [
            { type: 'damage', characterId: 'duranya', amount: 2, status: '手部擦伤', evidenceRefs: ['combat-pulley-1', 'combat-pulley-2'] },
            { type: 'encounter', encounterId: 'sluice', patch: { stage: 'advantage', raiderDisposition: 'disarmed' }, evidenceRefs: ['combat-pulley-2'] }
          ],
          settlements: [
            settlement('use-double-pulley-combat', 'item', '使用物品 · 双齿滑轮', '双齿滑轮改变了受力方向；工具没有消耗。'),
            settlement('damage-duranya-pulley', 'combat', '诺岚与芮莎 → 杜兰娅', `缴械造成 2 点伤害；生命 ${state.characters.duranya.vitals.current - 2} / ${state.characters.duranya.vitals.max}。`)
          ], stopReason: 'combat-stage-change'
        };
      }
    },
    {
      id: 'combat_pulse_ward', label: '用脉火护幕逼开两人的攻势', priority: 118, keywords: ['脉火护幕', '护幕', '挡住攻击'], uses: { kind: 'abilities', id: 'pulseWard' },
      available: state => atArea(state, 'pumpRoom') && encounterStage(state) === 'combat' && knowsSkill(state, PLAYER_ID, 'pulseWard') && state.characters[PLAYER_ID].resources.focus.current >= 4,
      build() {
        return {
          beats: [
            narration('combat-ward-1', '诺岚等索恩的矛尖和杜兰娅的斧刃同时进入身前，才用一口短促呼吸撑开脉火护幕。热光沿两件武器向外炸开，索恩被震得退到卵箱旁，杜兰娅也不得不松开斧柄换手。'),
            narration('combat-ward-2', '芮莎从护幕侧缘穿过，用短钩勾住斧头护手，把武器压在地上。母兽畏惧热光，暂时缩回闸架后方；泵室里第一次出现能说话、投降或撤退的空隙。')
          ],
          ops: [
            { type: 'resource', characterId: PLAYER_ID, resource: 'focus', amount: -4, evidenceRefs: ['combat-ward-1'] },
            { type: 'encounter', encounterId: 'sluice', patch: { stage: 'advantage', raiderDisposition: 'pressured' }, evidenceRefs: ['combat-ward-2'] }
          ],
          settlements: [settlement('use-pulse-ward-combat', 'skill', '使用技能 · 脉火护幕', '消耗 4 点专注；短锚队的协同攻势被打断。')], stopReason: 'combat-stage-change'
        };
      }
    },
    {
      id: 'combat_draw_flow', label: '用牵流术把蒸汽引到短锚队脚边', priority: 128, keywords: ['牵流术', '蒸汽', '引流', '息术'], uses: { kind: 'abilities', id: 'drawFlow' },
      available: state => atArea(state, 'pumpRoom') && encounterStage(state) === 'combat' && knowsSkill(state, PLAYER_ID, 'drawFlow') && state.characters[PLAYER_ID].resources.focus.current >= 3,
      build() {
        return {
          beats: [
            narration('combat-flow-1', '诺岚没有把漏汽推成一整面热浪。他沿地砖缝隙牵出两股窄流，让白汽贴着索恩和杜兰娅的靴边盘旋；两人同时抬脚避开灼热，原本互相照应的站位被迫分开。'),
            narration('combat-flow-2', '芮莎从中间穿过去，短钩一带便卸下索恩的矛。杜兰娅转身接应时，卵箱和院门之间已经露出退路，继续硬拼只会把母兽也卷进来。')
          ],
          ops: [
            { type: 'resource', characterId: PLAYER_ID, resource: 'focus', amount: -3, evidenceRefs: ['combat-flow-1'] },
            { type: 'encounter', encounterId: 'sluice', patch: { stage: 'advantage', raiderDisposition: 'disarmed' }, evidenceRefs: ['combat-flow-2'] }
          ],
          settlements: [settlement('use-draw-flow-combat', 'skill', '使用技能 · 牵流术', '消耗 3 点专注；蒸汽迫使短锚队失去协同站位。')], stopReason: 'combat-stage-change'
        };
      }
    },
    {
      id: 'accept_raider_surrender', label: '给短锚队放下武器离开的机会', priority: 125, keywords: ['投降', '放下武器', '饶过', '离开'],
      available: state => atArea(state, 'pumpRoom') && encounterStage(state) === 'advantage',
      build(state) {
        const oldXp = state.characters[PLAYER_ID].progression.xp;
        return {
          beats: [
            dialogue('surrender-1', 'noran', '武器留在地上，卵留下。你们从院门走，我们不追。', '没有把刀尖往前再送'),
            narration('surrender-2', '杜兰娅看过掉进排水沟的斧头，又看索恩空着的双手。她用脚把斧柄踢远，解下腰间匕首放在卵箱边；索恩照做，两人一前一后退出泵室。赤脊泉蜥母兽仍被锁在闸架旁，视线随着卵箱移动。'),
            dialogue('surrender-3', 'duranya', '今天这条命和这条船债，我分得清。下次见面，我们再算别的。', '退过院门后才转身离开')
          ],
          ops: [
            { type: 'encounter', encounterId: 'sluice', patch: { stage: 'resolved', raiderDisposition: 'surrendered', eggState: 'returned' }, evidenceRefs: ['surrender-2'] },
            { type: 'setSceneCast', presentCharacterIds: ['resha','springLizard'], evidenceRefs: ['surrender-2'] },
            { type: 'xp', characterId: PLAYER_ID, amount: 15, sourceId: 'resolve-short-anchor-surrender', evidenceRefs: ['surrender-2'] }
          ],
          settlements: [settlement('xp-raider-surrender', 'xp', '经验提升 · +15 XP', `${oldXp} → ${oldXp + 15} XP；短锚队离开，战斗结束。`)], stopReason: 'combat-ended'
        };
      }
    },
    {
      id: 'finish_combat_lethal', label: '不给索恩再持矛的机会，结束战斗', priority: 75, keywords: ['杀死索恩', '致命攻击', '结束战斗', '刺杀'], uses: { kind: 'abilities', id: 'shortBlade' },
      available: state => atArea(state, 'pumpRoom') && encounterStage(state) === 'advantage' && state.characters.sorn.vitals.current > 0,
      build(state) {
        const oldXp = state.characters[PLAYER_ID].progression.xp;
        return {
          beats: [
            narration('lethal-sorn-contact', '索恩俯身去够排水沟旁的短矛。诺岚抢在他握住矛杆前贴近，左手压住肩膀，右手把短刀从肋骨下方刺进胸腔；刀刃穿过皮甲时明显一滞，随后整个没入。', ['fatalContact']),
            narration('lethal-sorn-fall', '索恩的手指碰到矛杆，却没能合拢。他先跪在闸轮旁，呼出的血沫落到自己腕上，接着侧身倒下；诺岚抽回短刀时，索恩的胸口只剩两次很浅的起伏。', ['bodyFall']),
            narration('lethal-sorn-confirm', '芮莎仍盯着杜兰娅，空出左手按过索恩颈侧。几息后，她收回手，朝诺岚摇了一下头。索恩没有脉搏，也没有再呼吸。', ['deathConfirmed']),
            narration('lethal-duranya-flee', '杜兰娅看见索恩死去，没有再扑向武器。她撞开泵室侧门逃进山坡暮色，脚步很快越过外墙；短矛、卵箱、仍被锁住的赤脊泉蜥母兽和索恩的尸体都留在原处。')
          ],
          ops: [
            { type: 'kill', characterId: 'sorn', corpseId: 'corpse-sorn', areaId: 'pumpRoom', identified: true, evidenceRefs: ['lethal-sorn-contact','lethal-sorn-fall','lethal-sorn-confirm'] },
            { type: 'encounter', encounterId: 'sluice', patch: { stage: 'resolved', raiderDisposition: 'fled', eggState: 'returned' }, evidenceRefs: ['lethal-duranya-flee'] },
            { type: 'setSceneCast', presentCharacterIds: ['resha','springLizard'], evidenceRefs: ['lethal-duranya-flee'] },
            { type: 'xp', characterId: PLAYER_ID, amount: 15, sourceId: 'resolve-short-anchor-lethal', evidenceRefs: ['lethal-duranya-flee'] },
            { type: 'timeline', title: '闸轮旁的尸体', preview: '索恩死在泵室，杜兰娅独自逃走。', summary: '取得优势后，诺岚以致命一刀阻止索恩重新持矛。芮莎确认他已经死亡，杜兰娅放弃武器逃离上闸院。', impact: '索恩的尸体留在泵室；杜兰娅仍活着并记得这一晚。', evidenceRefs: ['lethal-sorn-contact','lethal-sorn-confirm','lethal-duranya-flee'] }
          ],
          settlements: [
            settlement('death-sorn', 'combat', '诺岚 → 索恩', '致命伤害；索恩已经死亡，尸体留在上闸泵室。'),
            settlement('xp-raider-lethal', 'xp', '经验提升 · +15 XP', `${oldXp} → ${oldXp + 15} XP；战斗结束。`)
          ], stopReason: 'combat-ended'
        };
      }
    },
    {
      id: 'return_eggs_release_mother', label: '把兽卵放回池边，解开母兽锁链', priority: 120, keywords: ['归还兽卵', '解开锁链', '放生母兽', '泉蜥'],
      available: state => atArea(state, 'pumpRoom') && encounterStage(state) === 'resolved' && state.encounters.sluice.motherState === 'chained',
      build() {
        return {
          beats: [
            narration('release-mother-1', '诺岚和芮莎把三枚卵逐个搬到泵池边。母兽仍朝他们嘶鸣，却开始随着卵箱移动转头；芮莎用短钩勾开锁销，诺岚退到闸轮后方，最后一节粗链从母兽肩上滑落。'),
            narration('release-mother-2', '赤脊泉蜥先用吻端逐个碰过卵壳，随后把卵拢进前肢之间。它没有扑向两人，只拖着断链钻进溢流洞；红色背脊在黑暗里闪了几次，兽鸣和爪声便朝山腹深处远去。'),
            dialogue('release-mother-3', 'resha', '它认卵，也认路。至少今晚不会追着某个装满蛋的背包进镇。', '等洞里彻底安静才放下短钩')
          ],
          ops: [
            { type: 'encounter', encounterId: 'sluice', patch: { motherState: 'freed', eggState: 'returned' }, evidenceRefs: ['release-mother-1','release-mother-2'] },
            { type: 'setSceneCast', presentCharacterIds: ['resha'], evidenceRefs: ['release-mother-2'] },
            { type: 'flag', flag: 'mother-released', evidenceRefs: ['release-mother-2'] }
          ], settlements: [settlement('mother-released', 'world', '世界动态 · 赤脊泉蜥离开', '母兽带着三枚卵返回山腹水道。')], stopReason: 'world-choice'
        };
      }
    },
    {
      id: 'take_one_egg', label: '拿走一枚泉蜥卵，再放开母兽', priority: 65, keywords: ['拿走兽卵', '取一枚卵', '带走蛋'],
      available: state => atArea(state, 'pumpRoom') && encounterStage(state) === 'resolved' && state.encounters.sluice.motherState === 'chained' && inventoryQuantity(state, PLAYER_ID, 'redRidgeEgg') === 0,
      build() {
        return {
          beats: [
            narration('take-egg-1', '诺岚把两枚卵推到泵池边，将第三枚用毯子包进背包。母兽先护住眼前的两枚，锁链解开后却立刻抬头，舌尖朝诺岚身上的温热气味连续探动。'),
            narration('take-egg-2', '它叼起一枚卵、用前肢抱住另一枚，退进溢流洞前仍盯着诺岚。爪声没有直接远去，而是在山腹水道里与两人的脚步保持着若即若离的距离。'),
            dialogue('take-egg-3', 'resha', '现在它知道卵在你身上。那不是纪念品，是一条会沿气味追来的后续。', '看着诺岚把背包扣紧，没有替他把卵放回去')
          ],
          ops: [
            { type: 'inventoryAdd', characterId: PLAYER_ID, itemId: 'redRidgeEgg', quantity: 1, evidenceRefs: ['take-egg-1'] },
            { type: 'encounter', encounterId: 'sluice', patch: { motherState: 'following', eggState: 'player' }, evidenceRefs: ['take-egg-2'] },
            { type: 'setSceneCast', presentCharacterIds: ['resha'], evidenceRefs: ['take-egg-2'] },
            { type: 'flag', flag: 'mother-following', evidenceRefs: ['take-egg-2'] }
          ],
          settlements: [
            settlement('get-red-ridge-egg', 'item', '获得物品 · 赤脊泉蜥卵', '赤脊泉蜥卵 ×1 已进入诺岚的行囊。'),
            settlement('mother-following-thread', 'world', '世界动态 · 母兽循着卵的气味', '赤脊泉蜥知道仍有一枚卵在诺岚身上。')
          ], stopReason: 'world-choice'
        };
      }
    },
    {
      id: 'repair_with_pulley', label: '用双齿滑轮抬正止动爪，开启上闸', priority: 125, keywords: ['双齿滑轮', '修闸', '开启上闸', '抬止动爪'], uses: { kind: 'items', id: 'doublePulley' },
      available: state => atArea(state, 'pumpRoom') && encounterStage(state) === 'resolved' && state.encounters.sluice.motherState !== 'chained' && state.threads.waterShortage.waterFlow === 'stopped' && inventoryQuantity(state, PLAYER_ID, 'doublePulley') > 0,
      build(state) {
        const oldXp = state.characters[PLAYER_ID].progression.xp;
        return {
          beats: [
            narration('repair-pulley-1', '诺岚把双齿滑轮固定在闸架横梁上，芮莎则将绳端绕过弯曲的止动爪。轮齿开始咬合后，两人不必再和整扇闸门硬比力气；每收紧一段绳，铁爪便沿原来的槽口抬高一点。'),
            dialogue('repair-pulley-2', 'resha', '帕洛少说了一个用法。它还能让两个人暂时像四个人那么有力气。', '踩住绳尾，腾出手把新销钉推进孔位'),
            narration('repair-pulley-3', '销钉落位，诺岚缓慢转动闸轮。第一股山泉撞进干涸水槽时带出一大片铁锈和枯叶，随后逐渐变清；水声沿七道石槽一层层向山下传去，泵室没有再震，止动爪也稳稳留在槽内。')
          ],
          ops: [
            { type: 'thread', threadId: 'waterShortage', patch: { status: 'stabilized', waterFlow: 'stable', sluiceState: 'open', knownFactsAppend: ['双齿滑轮帮助修复止动爪，上闸恢复稳定送水'] }, evidenceRefs: ['repair-pulley-1','repair-pulley-3'] },
            { type: 'xp', characterId: PLAYER_ID, amount: 10, sourceId: 'restore-water-pulley', evidenceRefs: ['repair-pulley-3'] },
            { type: 'timeline', title: '七道水声', preview: '双齿滑轮抬正止动爪，上闸重新送水。', summary: '诺岚和芮莎用帕洛赠送的双齿滑轮修复闸架。山泉重新流入七槽渠，铜雨镇的蓄水池开始回升。', impact: '水流恢复；短锚队与泉蜥留下的后续仍会继续。', evidenceRefs: ['repair-pulley-1','repair-pulley-3'] }
          ],
          settlements: [
            settlement('use-pulley-repair', 'item', '使用物品 · 双齿滑轮', '双齿滑轮参与修闸，作为工具仍保留在行囊。'),
            settlement('water-restored', 'world', '世界动态 · 七槽渠恢复送水', '上闸稳定开启，水声正沿山坡传回铜雨镇。'),
            settlement('xp-restore-water', 'xp', '经验提升 · +10 XP', `${oldXp} → ${oldXp + 10} XP。`)
          ], stopReason: 'world-stage-change'
        };
      }
    },
    {
      id: 'repair_with_flow', label: '用牵流术泄压，再让芮莎抬闸', priority: 124, keywords: ['牵流术', '泄压', '修闸', '蒸汽'], uses: { kind: 'abilities', id: 'drawFlow' },
      available: state => atArea(state, 'pumpRoom') && encounterStage(state) === 'resolved' && state.encounters.sluice.motherState !== 'chained' && state.threads.waterShortage.waterFlow === 'stopped' && knowsSkill(state, PLAYER_ID, 'drawFlow') && state.characters[PLAYER_ID].resources.focus.current >= 4,
      build(state) {
        const oldXp = state.characters[PLAYER_ID].progression.xp;
        return {
          beats: [
            narration('repair-flow-1', '诺岚把手贴在闸轮轴承旁，用牵流术将困在管内的热水一股股引进排水槽。压力退下去后，芮莎用短钩勾住止动爪，两人合力把它推回槽口。'),
            narration('repair-flow-2', '新销钉穿过铁爪，闸轮终于转动。山泉先裹着锈屑冲进石槽，片刻后便清澈下来；水声从泵室穿过院墙，沿七道干渠逐层向铜雨镇落去。')
          ],
          ops: [
            { type: 'resource', characterId: PLAYER_ID, resource: 'focus', amount: -4, evidenceRefs: ['repair-flow-1'] },
            { type: 'thread', threadId: 'waterShortage', patch: { status: 'stabilized', waterFlow: 'stable', sluiceState: 'open', knownFactsAppend: ['牵流术泄去管压，上闸恢复稳定送水'] }, evidenceRefs: ['repair-flow-1','repair-flow-2'] },
            { type: 'xp', characterId: PLAYER_ID, amount: 10, sourceId: 'restore-water-flow', evidenceRefs: ['repair-flow-2'] }
          ],
          settlements: [
            settlement('use-flow-repair', 'skill', '使用技能 · 牵流术', '消耗 4 点专注；管内热水被安全泄入排水槽。'),
            settlement('water-restored', 'world', '世界动态 · 七槽渠恢复送水', '上闸稳定开启，水声正沿山坡传回铜雨镇。'),
            settlement('xp-restore-water', 'xp', '经验提升 · +10 XP', `${oldXp} → ${oldXp + 10} XP。`)
          ], stopReason: 'world-stage-change'
        };
      }
    }
  ];

  const actionById = new Map(actions.map(action => [action.id, action]));

  function deriveActionPool(state) {
    return actions
      .filter(action => action.available(state))
      .map(action => ({ id: action.id, label: action.label, priority: action.priority || 0, keywords: action.keywords || [], uses: action.uses || null, travelTarget: action.travelTarget || null }))
      .sort((left, right) => right.priority - left.priority || left.id.localeCompare(right.id));
  }

  function normalizeBeat(rawBeat) {
    const beat = clone(rawBeat);
    if (beat.speakerId) {
      const speaker = characters[beat.speakerId];
      if (!speaker) throw new Error('Unknown speaker: ' + beat.speakerId);
      beat.speaker = speaker.shortName;
      beat.initial = speaker.initial;
      beat.color = speaker.color;
      beat.portrait = speaker.portrait;
    }
    return beat;
  }

  const actionRecaps = Object.freeze({
    talk_resha_breakfast: '诺岚把手边的事放了放，在桌旁和芮莎聊了起来。',
    help_imor_with_breakfast: '诺岚挽起袖口，走到灶边帮伊莫照看火候。',
    investigate_dry_pipe: '诺岚起身走到墙边，拧开了那根彻底断水的铜管。',
    ask_meiko_about_canal: '诺岚替梅柯压住渠图，问起山上的情况。',
    buy_cooling_salve: '诺岚走到门外的药摊前，买下一罐凉灰膏。',
    practice_breath_with_resha: '诺岚和芮莎借了后院的空地，开始练习呼吸与护幕。',
    travel_to_canal: '诺岚辨清七槽渠的方向，和芮莎沿山路往渠脚走去。',
    travel_to_town: '诺岚和芮莎转向下山的路，朝铜雨镇走去。',
    enter_inn: '诺岚穿过镇口，朝翻锅馆敞开的门走去。',
    observe_canal_foot: '诺岚沿着渠脚慢慢前行，俯身检查断流留下的痕迹。',
    follow_kiln_tapping: '诺岚循着断续的敲击声，绕向白灰旧窑。',
    enter_old_kiln: '诺岚推开旧窑的门，侧身钻进昏暗的窑室。',
    return_to_old_kiln: '诺岚停下脚步，带着芮莎折回白灰旧窑。',
    reenter_old_kiln: '诺岚再次推开窑门，循着帕洛的声音走了进去。',
    accept_kiln_rescue: '诺岚看着压住帕洛的横梁，当面答应会把他救出去。',
    defer_kiln_rescue: '诺岚没有轻易许诺，坦白告诉帕洛自己现在办不到。',
    rescue_with_ward: '诺岚撑开脉火护幕，顶着热汽走向压住帕洛的横梁。',
    rescue_with_rope: '诺岚示意芮莎架起绳卷，自己贴着横梁靠近帕洛。',
    use_cooling_salve: '诺岚取出凉灰膏，小心涂在灼伤周围。',
    go_to_willow_slope: '诺岚和芮莎顺着维护路登上柳桥坡，准备在那里歇一会儿。',
    level_learn_unweight_step: '诺岚请芮莎留在桥边，开始跟她练习卸势踏。',
    level_learn_draw_flow: '诺岚在水边重新调整呼吸，尝试把息术引向流动的水汽。',
    talk_resha_willow: '诺岚在柳桥边坐下，和芮莎慢慢聊了起来。',
    ask_resha_for_privacy: '诺岚等四周安静下来，低声问芮莎是否想单独亲近一会儿。',
    accept_resha_kiss: '诺岚明确说出自己的同意，靠近芮莎吻了她。',
    decline_resha_privacy: '诺岚把自己的意思说清楚，表示现在只想好好休息。',
    propose_sex_with_resha: '诺岚坦白说出想和芮莎做爱的念头，先和她谈起彼此的界限。',
    continue_sex_with_resha: '诺岚再次确认两人都愿意，随后和芮莎走向背风棚。',
    stop_intimacy: '诺岚叫停了继续升温的亲近，把选择留在拥抱和休息之间。',
    travel_to_sluice: '诺岚认准上闸院的方向，和芮莎继续往山上走。',
    enter_sluice_yard: '诺岚把手抵在院门上，缓缓推开一道能容两人通过的缝。',
    reenter_pump_room: '诺岚重新踏进泵室，先看向先前留下的人与痕迹。',
    talk_to_duranya: '诺岚没有拔刀，先问杜兰娅为什么要拿走兽卵。',
    negotiate_eggs_return: '诺岚提出归还兽卵，条件是短锚队放下敌意、平安离开。',
    start_combat: '诺岚拔出短刀，逼向守在卵箱旁的短锚队。',
    retreat_from_sluice_combat: '诺岚让芮莎封住门口，自己掩护着退向院外。',
    combat_unweight_step: '诺岚踩出卸势踏，贴着斧锋滑进杜兰娅的斧柄内侧。',
    combat_use_pulley: '诺岚把双齿滑轮扣上斧柄，和芮莎同时发力夺取武器。',
    combat_pulse_ward: '诺岚撑开脉火护幕，迎着两人的攻势压了上去。',
    combat_draw_flow: '诺岚牵动泵室里的蒸汽，把灼热水汽引向短锚队脚边。',
    accept_raider_surrender: '诺岚稳住短刀，给短锚队留下放下武器、活着离开的机会。',
    finish_combat_lethal: '诺岚盯住索恩再次抬起的长矛，朝致命处递出了短刀。',
    return_eggs_release_mother: '诺岚把兽卵逐一放回池边，随后伸手去解母兽的锁链。',
    take_one_egg: '诺岚伸手取走一枚泉蜥卵，随后转向母兽的锁链。',
    repair_with_pulley: '诺岚把双齿滑轮扣上止动爪，招呼芮莎一起把它抬正。',
    repair_with_flow: '诺岚先用牵流术引走积压的蒸汽，再示意芮莎去抬闸。'
  });

  function createActionRecap(state, action) {
    const text = action.recap || actionRecaps[action.id];
    if (!text) throw new Error('Action requires a written narrative recap: ' + action.id);
    return {
      id: `action-recap-${state.revision + 1}-${action.id}`,
      type: 'narration',
      tags: ['playerActionRecap'],
      text
    };
  }

  function planTurn(state, actionId) {
    const action = actionById.get(actionId);
    if (!action || !action.available(state)) throw new Error('Action is not available: ' + actionId);
    const built = action.build(clone(state));
    const recap = createActionRecap(state, action);
    const draft = {
      id: `draft-${state.revision + 1}-${actionId}`,
      baseRevision: state.revision,
      actionId,
      actionText: action.label,
      turnNumber: state.turn + 1,
      beats: [recap, ...(built.beats || []).map(normalizeBeat)],
      ops: clone(built.ops || []),
      settlements: clone(built.settlements || []),
      stopReason: built.stopReason || 'player-choice'
    };
    validateTurnDraft(state, draft);
    return draft;
  }

  function findCustomAction(state, input) {
    const text = String(input || '').trim();
    if (!text) return null;
    const pool = deriveActionPool(state);
    let best = null;
    pool.forEach(action => {
      const terms = [action.label, ...action.keywords].filter(Boolean);
      const score = terms.reduce((total, term) => {
        if (text.includes(term) || term.includes(text)) return total + Math.min(term.length, text.length) + 4;
        return total + [...term].filter(character => text.includes(character)).length * 0.2;
      }, 0);
      if (!best || score > best.score) best = { actionId: action.id, score };
    });
    return best && best.score >= 4 ? best.actionId : null;
  }

  function validateTurnDraft(state, draft) {
    if (!draft || draft.baseRevision !== state.revision) throw new Error('Draft revision does not match state.');
    if (!draft.beats.length) throw new Error('A playable turn requires narrative beats.');
    const beatIds = new Set();
    draft.beats.forEach(beat => {
      if (!beat.id || beatIds.has(beat.id)) throw new Error('Beat IDs must be unique inside a turn.');
      beatIds.add(beat.id);
    });
    const worldBeats = draft.beats.filter(beat => !(beat.tags || []).includes('playerActionRecap'));
    draft.ops.forEach(op => {
      (op.evidenceRefs || []).forEach(ref => {
        if (!beatIds.has(ref)) throw new Error(`Operation ${op.type} has missing evidence ${ref}.`);
      });
      if (op.type === 'kill') {
        const referenced = draft.beats.filter(beat => op.evidenceRefs.includes(beat.id));
        const tags = new Set(referenced.flatMap(beat => beat.tags || []));
        if (!tags.has('fatalContact') || !tags.has('bodyFall') || !tags.has('deathConfirmed')) {
          throw new Error('A death requires fatal contact, body fall and death confirmation evidence.');
        }
      }
      if (op.type === 'questClose') {
        const completions = draft.settlements.filter(record => record.kind === 'quest-completed');
        if (completions.length !== 1) throw new Error('Closing a quest requires exactly one quest completion settlement.');
      }
    });
    const discoveryOps = draft.ops.filter(op => op.type === 'discoverCharacters');
    discoveryOps.forEach(discoveryOp => {
      (discoveryOp.characterIds || []).forEach(id => {
        const profile = characters[id];
        if (!profile) throw new Error(`Cannot discover unknown character ${id}.`);
        const namedInEvidence = worldBeats.some(beat =>
          (discoveryOp.evidenceRefs || []).includes(beat.id) && beat.text?.includes(profile.shortName)
        );
        if (!namedInEvidence) throw new Error(`Character ${id} must be named in discovery evidence before projection.`);
      });
    });
    const knownAfterDraft = new Set(state.knownCharacterIds);
    discoveryOps.forEach(op => (op.characterIds || []).forEach(id => knownAfterDraft.add(id)));
    const travellingParty = new Set([PLAYER_ID, COMPANION_ID]);
    draft.ops
      .filter(op => ['setScene', 'setSceneCast'].includes(op.type))
      .forEach(sceneOp => {
        const carriedFromCurrentScene = sceneOp.type === 'setScene' && sceneOp.areaId !== state.scene.areaId
          ? new Set()
          : new Set(state.scene.presentCharacterIds);
        const projected = sceneOp.presentCharacterIds || [];
        const unknownCast = projected.filter(id => !characters[id] || !knownAfterDraft.has(id));
        if (unknownCast.length) throw new Error('Scene projection cannot include undiscovered characters.');
        const unnamedCast = projected.filter(id =>
          !travellingParty.has(id)
          && !carriedFromCurrentScene.has(id)
          && !worldBeats.some(beat => beat.text?.includes(characters[id].shortName))
        );
        if (unnamedCast.length) throw new Error('Scene projection cannot preload characters absent from the completed narrative.');
      });
    return true;
  }

  function setPath(target, path, value) {
    const parts = path.split('.');
    let cursor = target;
    parts.slice(0, -1).forEach(part => {
      if (!cursor[part] || typeof cursor[part] !== 'object') cursor[part] = {};
      cursor = cursor[part];
    });
    cursor[parts.at(-1)] = value;
  }

  function addUnique(list, values) {
    values.forEach(value => { if (!list.includes(value)) list.push(value); });
  }

  function removeValue(list, value) {
    const index = list.indexOf(value);
    if (index >= 0) list.splice(index, 1);
  }

  function syncCharacterInventory(state, characterId) {
    state.characters[characterId].items = Object.entries(state.inventory[characterId] || {})
      .filter(([, quantity]) => quantity > 0)
      .map(([itemId]) => itemId);
  }

  function applyOperation(state, op) {
    switch (op.type) {
      case 'flag':
        addUnique(state.flags, [op.flag]);
        break;
      case 'setScene':
        state.scene = {
          ...state.scene,
          locationId: op.locationId,
          areaId: op.areaId,
          timeLabel: op.timeLabel || state.scene.timeLabel,
          presentCharacterIds: clone(op.presentCharacterIds || []),
          pulse: clone(op.pulse || state.scene.pulse)
        };
        if (state.relationships.resha.intimacy.sceneAreaId && state.relationships.resha.intimacy.sceneAreaId !== op.areaId) {
          const intimacy = state.relationships.resha.intimacy;
          if (['invited', 'kissing', 'sex-consented'].includes(intimacy.stage)) {
            intimacy.stage = 'ended';
            intimacy.lastChoice = 'left-scene';
          }
          intimacy.sceneAreaId = null;
          intimacy.grants = { noran: [], resha: [] };
        }
        break;
      case 'setSceneCast':
        state.scene.presentCharacterIds = clone(op.presentCharacterIds || []);
        break;
      case 'discoverCharacters':
        addUnique(state.knownCharacterIds, op.characterIds || []);
        break;
      case 'discoverLocations':
        addUnique(state.knownLocationIds, op.locationIds || []);
        break;
      case 'thread': {
        const thread = state.threads[op.threadId];
        const patch = clone(op.patch || {});
        if (patch.knownFactsAppend) {
          addUnique(thread.knownFacts, patch.knownFactsAppend);
          delete patch.knownFactsAppend;
        }
        Object.assign(thread, patch);
        break;
      }
      case 'encounter':
        Object.assign(state.encounters[op.encounterId], clone(op.patch || {}));
        break;
      case 'questOffer':
        state.questOffers[op.questId] = { questId: op.questId, status: 'available', offeredTurn: state.turn + 1 };
        break;
      case 'questDefer':
        if (state.questOffers[op.questId]) state.questOffers[op.questId].status = 'deferred';
        break;
      case 'questAccept': {
        const definition = questDefinitions[op.questId];
        state.quests[op.questId] = {
          id: op.questId, status: 'active', source: definition.source, title: definition.title,
          description: definition.description, currentObjective: op.objective, targetLocationId: definition.targetLocationId,
          acceptedTurn: state.turn + 1, closedTurn: null, outcome: null
        };
        state.questOffers[op.questId].status = 'accepted';
        state.trackedQuestId = op.questId;
        break;
      }
      case 'questClose': {
        const quest = state.quests[op.questId];
        if (!quest || quest.status !== 'active') throw new Error('Only an active quest can close.');
        quest.status = 'closed';
        quest.currentObjective = '';
        quest.closedTurn = state.turn + 1;
        quest.outcome = op.outcome;
        state.trackedQuestId = null;
        break;
      }
      case 'inventoryAdd': {
        if (!itemCatalog[op.itemId]) throw new Error('Unknown item: ' + op.itemId);
        state.inventory[op.characterId] ||= {};
        state.inventory[op.characterId][op.itemId] = (state.inventory[op.characterId][op.itemId] || 0) + op.quantity;
        syncCharacterInventory(state, op.characterId);
        break;
      }
      case 'inventoryRemove': {
        const inventory = state.inventory[op.characterId] || {};
        if ((inventory[op.itemId] || 0) < op.quantity) throw new Error('Not enough inventory: ' + op.itemId);
        inventory[op.itemId] -= op.quantity;
        if (inventory[op.itemId] <= 0) delete inventory[op.itemId];
        syncCharacterInventory(state, op.characterId);
        break;
      }
      case 'resource': {
        const resource = state.characters[op.characterId].resources[op.resource];
        resource.current = Math.max(0, Math.min(resource.max, resource.current + op.amount));
        break;
      }
      case 'damage': {
        const profile = state.characters[op.characterId];
        profile.vitals.current = Math.max(1, profile.vitals.current - Math.max(0, op.amount));
        profile.vitals.status = op.status || '受伤';
        if (op.status) addUnique(profile.statuses, [op.status]);
        break;
      }
      case 'heal': {
        const profile = state.characters[op.characterId];
        profile.vitals.current = Math.min(profile.vitals.max, profile.vitals.current + Math.max(0, op.amount));
        if (op.clearStatus) removeValue(profile.statuses, op.clearStatus);
        profile.vitals.status = profile.statuses[0] || '整备';
        break;
      }
      case 'kill': {
        const profile = state.characters[op.characterId];
        profile.vitals.current = 0;
        profile.vitals.status = '死亡';
        profile.statuses = ['死亡'];
        state.corpses[op.corpseId] = { id: op.corpseId, characterId: op.characterId, areaId: op.areaId, identified: Boolean(op.identified), state: 'present', createdTurn: state.turn + 1 };
        removeValue(state.scene.presentCharacterIds, op.characterId);
        break;
      }
      case 'xp': {
        if (state.rewardSources.includes(op.sourceId)) break;
        state.rewardSources.push(op.sourceId);
        const progression = state.characters[op.characterId].progression;
        progression.xp += op.amount;
        if (progression.xp >= progression.nextLevelXp) progression.levelUpPending = true;
        break;
      }
      case 'levelUp': {
        const profile = state.characters[op.characterId];
        if (!profile.progression.levelUpPending) throw new Error('Level up is not pending.');
        profile.progression.level = op.newLevel;
        profile.progression.nextLevelXp = op.nextLevelXp;
        profile.progression.levelUpPending = false;
        profile.role = `等级 ${op.newLevel} · ${profile.profession}`;
        profile.vitals.max += 4;
        profile.vitals.current += 4;
        profile.resources.stamina.max += 2;
        profile.resources.stamina.current += 2;
        profile.resources.focus.max += 2;
        profile.resources.focus.current += 2;
        break;
      }
      case 'learnSkill':
        if (!skillCatalog[op.skillId]) throw new Error('Unknown skill: ' + op.skillId);
        addUnique(state.characters[op.characterId].abilities, [op.skillId]);
        break;
      case 'skillPractice': {
        const key = `skillPractice.${op.characterId}.${op.skillId}`;
        state.hiddenClock[key] = (state.hiddenClock[key] || 0) + op.amount;
        break;
      }
      case 'characterStatus': {
        const profile = state.characters[op.characterId];
        profile.vitals.status = op.status;
        profile.statuses = clone(op.statuses || []);
        break;
      }
      case 'characterMove':
        setPath(state, `hiddenClock.characterAreas.${op.characterId}`, op.areaId);
        break;
      case 'relationship': {
        const relationship = state.relationships[op.relationshipId];
        ['trust','affection'].forEach(key => { if (op[key]) relationship[key] += op[key]; });
        if (op.desireKnown !== undefined) relationship.desireKnown = op.desireKnown;
        break;
      }
      case 'intimacy':
        Object.assign(state.relationships.resha.intimacy, clone(op.patch || {}));
        break;
      case 'timeline':
        state.timeline.push({ kind: 'milestone', turn: state.turn + 1, title: op.title, preview: op.preview, summary: op.summary, impact: op.impact });
        break;
      default:
        throw new Error('Unknown operation type: ' + op.type);
    }
  }

  function advanceLivingWorld(previous, next) {
    const thread = next.threads.waterShortage;
    if (['visible','rationing'].includes(thread.status) && thread.waterFlow === 'stopped') {
      thread.cisternLevel = Math.max(0, thread.cisternLevel - 6);
      if (thread.cisternLevel <= 58) thread.status = 'rationing';
    } else if (thread.waterFlow === 'stable') {
      thread.cisternLevel = Math.min(100, thread.cisternLevel + 8);
    }
    next.hiddenClock.minutes += 35;
    if (previous.scene.areaId !== next.scene.areaId) {
      const intimacy = next.relationships.resha.intimacy;
      if (intimacy.sceneAreaId && intimacy.sceneAreaId !== next.scene.areaId) intimacy.grants = { noran: [], resha: [] };
    }
  }

  function commitTurn(state, draft) {
    if (state.history.some(entry => entry.commitId === draft.id)) return clone(state);
    validateTurnDraft(state, draft);
    const next = clone(state);
    draft.ops.forEach(op => applyOperation(next, op));
    next.revision += 1;
    next.turn = draft.turnNumber;
    next.history.push({ commitId: draft.id, actionId: draft.actionId, turn: draft.turnNumber, stopReason: draft.stopReason });
    advanceLivingWorld(state, next);
    return next;
  }

  function deriveSceneCast(state) {
    const living = state.scene.presentCharacterIds.filter(characterId =>
      state.knownCharacterIds.includes(characterId) && state.characters[characterId]?.vitals.current > 0
    );
    const remains = Object.values(state.corpses)
      .filter(corpse => corpse.areaId === state.scene.areaId && corpse.state === 'present' && corpse.identified)
      .map(corpse => corpse.characterId);
    return [...new Set([...living, ...remains])];
  }

  function getTrackedQuest(state) {
    if (state.trackedQuestId && state.quests[state.trackedQuestId]) return state.quests[state.trackedQuestId];
    return Object.values(state.quests).find(quest => quest.status === 'active') || null;
  }

  function getOpenQuestOffer(state) {
    const offer = Object.values(state.questOffers).find(entry => ['available','deferred'].includes(entry.status));
    return offer ? { ...offer, ...questDefinitions[offer.questId] } : null;
  }

  function getKnownQuestRecords(state) {
    const records = Object.values(state.quests);
    Object.values(state.questOffers).forEach(offer => {
      if (!state.quests[offer.questId] && ['available','deferred'].includes(offer.status)) {
        records.push({ ...questDefinitions[offer.questId], status: offer.status, currentObjective: questDefinitions[offer.questId].initialObjective });
      }
    });
    return records;
  }

  function validateDefinitions() {
    const actionIds = actions.map(action => action.id);
    if (new Set(actionIds).size !== actionIds.length) throw new Error('Action IDs must be unique.');
    Object.values(characters).forEach(character => {
      character.abilities.forEach(skillId => { if (!skillCatalog[skillId]) throw new Error(`Unknown skill ${skillId} on ${character.id}`); });
      character.items.forEach(itemId => { if (!itemCatalog[itemId]) throw new Error(`Unknown item ${itemId} on ${character.id}`); });
    });
    actions.forEach(action => {
      if (!action.recap && !actionRecaps[action.id]) throw new Error('Missing narrative recap: ' + action.id);
      if (action.uses?.kind === 'abilities' && !skillCatalog[action.uses.id]) throw new Error('Unknown used skill: ' + action.uses.id);
      if (action.uses?.kind === 'items' && !itemCatalog[action.uses.id]) throw new Error('Unknown used item: ' + action.uses.id);
    });
    return true;
  }

  validateDefinitions();

  return {
    PLAYER_ID,
    COMPANION_ID,
    colors,
    portraits,
    skillCatalog,
    itemCatalog,
    characterDefinitions: characters,
    traitDetails,
    traitSources,
    mapLocations,
    areaDefinitions,
    questDefinitions,
    createInitialState,
    buildOpeningDraft,
    deriveActionPool,
    planTurn,
    commitTurn,
    deriveSceneCast,
    getTrackedQuest,
    getOpenQuestOffer,
    getKnownQuestRecords,
    findCustomAction,
    validateTurnDraft,
    validateDefinitions,
    clone
  };
});
