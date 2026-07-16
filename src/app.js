(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const storyFeed = $('#storyFeed');
  const storyStage = $('#storyStage');
  const suggestions = $('#storySuggestions');
  const actionInput = $('#actionInput');
  const dialogueLayer = $('#dialogueLayer');
  const dialogueBox = $('#dialogueBox');
  const dialoguePortrait = $('#dialoguePortrait');
  const dialogueSpeaker = $('#dialogueSpeaker');
  const dialogueDelivery = $('#dialogueDelivery');
  const dialogueText = $('#dialogueText');
  const quickSheet = $('#quickSheet');
  const detailSheet = $('#detailSheet');
  const questLayer = $('#questAcquisitionLayer');
  const settingsLayer = $('#settingsLayer');
  const settingsPanel = $('#settingsPanel');
  const mapViewport = $('#mapViewport');
  const mapCanvas = $('#mapCanvas');
  const SETTINGS_STORAGE_KEY = 'text-adventure-simulator.preferences.v1';
  const uiEnglish = {
    'app.name': 'External Chronicle', 'app.title': 'External Chronicle · Text adventure interface prototype',
    'nav.info': 'Information panels', 'nav.main': 'Main actions',
    'nav.character': 'Character', 'nav.journal': 'Journal', 'nav.map': 'Map', 'nav.save': 'Save', 'nav.settings': 'Settings',
    'common.close': 'Close',
    'scene.pulse': 'Scene pulse', 'scene.people': 'Present characters', 'scene.current': 'Current scene', 'scene.exploring': 'Exploring',
    'panel.character': 'Character panel', 'panel.portraitPending': 'Character art pending', 'panel.status': 'Status', 'panel.knownInfo': 'Known information',
    'panel.journal': 'Journal panel', 'panel.map': 'Map panel',
    'tabs.overview': 'Overview', 'tabs.traits': 'Traits', 'tabs.abilities': 'Skills', 'tabs.items': 'Items',
    'journal.kicker': 'Traceable records', 'journal.title': 'Adventure journal', 'journal.quests': 'Quests', 'journal.timeline': 'Timeline',
    'journal.people': 'People', 'journal.places': 'Places', 'journal.empty': 'Accepted quests will be recorded here.',
    'story.label': 'Story', 'story.visualPending': 'Scene art pending', 'story.currentCast': 'Characters in the current scene',
    'party.members': 'Party members', 'party.label': 'Party',
    'map.title': 'Area map', 'map.current': 'Current location', 'map.quest': 'Quest location', 'map.inspect': 'Select a location for details',
    'actions.presets': 'Suggested story actions', 'actions.tools': 'Action tools', 'actions.abilities': 'Skills', 'actions.items': 'Items',
    'actions.input': 'Enter an action', 'actions.placeholder': 'Custom actions are not connected to the scripted story yet…',
    'actions.prototype': 'Use a suggested action in this prototype', 'actions.send': 'Send action', 'objective.current': 'Current objective',
    'quest.seal': 'Quest', 'quest.new': 'New quest', 'quest.source': 'Quest source', 'quest.later': 'Decide later', 'quest.accept': 'Accept quest',
    'dialogue.continue': 'Continue · click the empty area to advance', 'dialogue.skip': 'Skip this line',
    'sheet.available': 'Available now', 'sheet.details': 'Details', 'sheet.questDetails': 'Quest details',
    'settings.kicker': 'Preferences & session', 'settings.title': 'Settings',
    'settings.subtitle': 'Adjust the play experience and inspect the current session.', 'settings.categories': 'Settings categories',
    'settings.game': 'Game', 'settings.gameHint': 'Play & interaction', 'settings.display': 'Display', 'settings.displayHint': 'Language & reading',
    'settings.audio': 'Audio', 'settings.audioHint': 'Music & narration', 'settings.tools': 'Session tools', 'settings.toolsHint': 'Inspect & record',
    'settings.prototypeVersion': 'Prototype version', 'settings.leave': 'Leave game', 'settings.unavailable': 'Unavailable',
    'settings.gameKicker': 'Game experience', 'settings.gameTitle': 'Turns & interaction',
    'settings.gameCopy': 'Only options that affect the current prototype are shown.', 'settings.flow': 'Play flow',
    'settings.savedLocal': 'Saved in this browser', 'settings.sessionRules': 'Session rules', 'settings.nextSession': 'For future dynamic sessions',
    'settings.gameMode': 'Play focus', 'settings.gameModeHint': 'Sets the experience the narration prioritizes',
    'settings.gameModeBalanced': 'Balanced adventure', 'settings.gameModeCharacter': 'Character-driven', 'settings.gameModeHighStakes': 'High-stakes exploration',
    'settings.difficulty': 'Challenge intensity', 'settings.difficultyHint': 'Affects check pressure, resource costs and consequences',
    'settings.difficultyForgiving': 'Forgiving', 'settings.difficultyStandard': 'Standard', 'settings.difficultyHarsh': 'Harsh',
    'settings.rulingStyle': 'Ruling style', 'settings.rulingStyleHint': 'Balances dramatic plausibility against explicit rules',
    'settings.rulingImmersive': 'Immersion first', 'settings.rulingBalanced': 'Balanced rulings', 'settings.rulingStrict': 'Rules first',
    'settings.readingUnits': 'Reading units', 'settings.readingUnitsHint': 'Sets non-dialogue paragraphs per action; takes effect when AI narration is connected',
    'settings.reset': 'Reset', 'settings.resetReadingUnits': 'Reset reading units',
    'settings.resetFontSize': 'Reset story font size', 'settings.resetLineHeight': 'Reset story line spacing', 'settings.resetMeasure': 'Reset text width',
    'settings.turnFlow': 'Turn progression', 'settings.autoplay': 'Autoplay dialogue',
    'settings.autoplayHint': 'Play character lines in sequence without advancing each one', 'settings.stageDirections': 'Show dialogue stage directions',
    'settings.stageDirectionsHint': 'Show lightweight tone and expression cues beside character names', 'settings.guidance': 'Show interaction hints',
    'settings.guidanceHint': 'Keep helper text for input, map and dialogue controls',
    'settings.autoSettlement': 'Complete turn settlement automatically', 'settings.autoSettlementHint': 'Update state, objectives, time and location after an action',
    'settings.livingWorld': 'Allow the world to evolve', 'settings.livingWorldHint': 'Off-screen characters and events continue developing between turns',
    'settings.storyLanguageCopy': 'UI language does not translate narration, dialogue, quest prose or world names.',
    'settings.displayKicker': 'Display preferences', 'settings.displayTitle': 'Interface & reading',
    'settings.displayCopy': 'Interface language and story typography are independent.', 'settings.uiLanguage': 'Interface language',
    'settings.uiLanguageHint': 'Changes navigation, panels, buttons and status labels only', 'settings.reading': 'Story typography',
    'settings.previewLive': 'Live preview', 'settings.fontSize': 'Story font size', 'settings.fontSizeHint': 'Adjusts the main story text only',
    'settings.lineHeight': 'Story line spacing', 'settings.lineHeightHint': 'Controls the density of long passages',
    'settings.measure': 'Text column width', 'settings.measureHint': 'Adjusts the maximum width of centered story text',
    'settings.accessibility': 'Readability', 'settings.motion': 'Reduce motion', 'settings.motionHint': 'Disable movement and fade animations',
    'settings.contrast': 'High-contrast text', 'settings.contrastHint': 'Brighten secondary and subtle labels',
    'settings.audioKicker': 'Audio', 'settings.audioTitle': 'Audio system placeholder',
    'settings.audioCopy': 'Music, ambience, narration and character voices will be managed here when audio is connected.',
    'settings.audioUnavailable': 'Audio is not connected in this version',
    'settings.audioUnavailableHint': 'This page keeps a stable information hierarchy without showing controls that cannot work.',
    'settings.planned': 'Planned', 'settings.toolsKicker': 'Session tools', 'settings.toolsTitle': 'Inspect current session',
    'settings.toolsCopy': 'Confirm the current location, objective, turn and save status.', 'settings.turn': 'Current turn',
    'settings.location': 'Current location', 'settings.objective': 'Tracked objective', 'settings.checkpoint': 'Latest checkpoint',
    'settings.notCreated': 'Not created', 'settings.createCheckpoint': 'Create checkpoint',
    'settings.createCheckpointHint': 'Record the current prototype state', 'settings.copySummary': 'Copy session summary',
    'settings.copySummaryHint': 'For handoff or issue reports', 'settings.toolsBoundaryTitle': 'Lightweight session inspection',
    'settings.toolsBoundaryCopy': 'This page gathers current session information without arbitrary state editing.',
    'turn.format': 'Turn {turn}', 'toast.checkpoint': 'Checkpoint created', 'toast.saved': 'Saved',
    'toast.summaryCopied': 'Session summary copied', 'toast.sessionTools': 'Session tools',
    'toast.copyFailed': 'Unable to copy the summary', 'toast.prototype': 'Prototype',
    'toast.customAction': 'Custom actions are not connected yet. Use a suggested story action.',
    'ui.playerAction': 'Player action', 'ui.waiting': 'Waiting for your action', 'ui.turnEvent': 'Turn event',
    'ui.viewQuest': 'View quest', 'ui.use': 'Use', 'ui.source': 'Source', 'ui.currentSkills': 'Current skills',
    'ui.carriedItems': 'Carried items', 'ui.skills': 'Skills', 'ui.items': 'Items', 'ui.currentLocation': 'Current location',
    'ui.questLocation': 'Quest location', 'ui.travel': 'Travel', 'ui.travelConfirm': 'Confirm travel',
    'ui.cancel': 'Cancel', 'ui.confirmTravel': 'Confirm travel', 'ui.followup': 'Next', 'ui.health': 'Health', 'ui.dead': 'Dead',
    'ui.goTo': 'Go to {name}', 'ui.confirmLeave': 'Leave the current location and travel to {name}?', 'ui.arrived': 'Arrived at {name}',
    'ui.settlement': 'Settlement', 'ui.expandSummary': 'Expand milestone summary', 'ui.collapseSummary': 'Collapse milestone summary',
    'ui.skillSheetCopy': 'Names, categories, ranks and use actions are shown directly. Expand an entry for details and source.',
    'ui.itemSheetCopy': 'Names, categories, rarity colors and use actions are shown directly. Expand an entry for details and source.',
    'journal.milestones': 'Major milestones', 'journal.milestonesCopy': 'Only changes that affect quests, people or places are kept here. Expand an entry for its short summary.',
    'journal.questArchive': 'Quest archive', 'journal.questArchiveCopy': 'Accepted, deferred and completed quests remain here.',
    'journal.noQuest': 'No recordable quest has appeared yet.', 'journal.peopleArchive': 'People archive',
    'journal.peopleArchiveCopy': 'Select a person to open the full character card.', 'journal.placeRecords': 'Place records',
    'journal.placeRecordsCopy': 'Known places update as the investigation progresses. Select one to open it in the map panel.'
  };
  const originalUiValues = new WeakMap();
  let uiLocale = 'zh-CN';
  const rangeRefreshers = [];
  let lastCheckpointAt = '';

  function t(key, zhText) {
    return uiLocale === 'en' ? (uiEnglish[key] || zhText) : zhText;
  }

  function rememberUiValue(node, attribute) {
    const saved = originalUiValues.get(node) || {};
    if (!(attribute in saved)) saved[attribute] = attribute === 'textContent' ? node.textContent : node.getAttribute(attribute);
    originalUiValues.set(node, saved);
    return saved[attribute];
  }

  function applyUiLanguage(locale, { persist = true, refresh = true } = {}) {
    uiLocale = locale === 'en' ? 'en' : 'zh-CN';
    document.documentElement.lang = uiLocale;
    document.title = t('app.title', '远航纪事 · 文字冒险界面原型');
    $$('[data-i18n]').forEach(node => {
      const original = rememberUiValue(node, 'textContent');
      node.textContent = uiLocale === 'en' ? (uiEnglish[node.dataset.i18n] || original) : original;
    });
    [['data-i18n-aria', 'aria-label'], ['data-i18n-placeholder', 'placeholder']].forEach(([dataAttribute, attribute]) => {
      $$('[' + dataAttribute + ']').forEach(node => {
        const original = rememberUiValue(node, attribute);
        const key = node.getAttribute(dataAttribute);
        node.setAttribute(attribute, uiLocale === 'en' ? (uiEnglish[key] || original) : original);
      });
    });
    $$('[data-ui-language]').forEach(button => {
      const active = button.dataset.uiLanguage === uiLocale;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    rangeRefreshers.forEach(refreshRange => refreshRange({ persist: false }));
    if (refresh) {
      renderJournalTab(activeJournalTab);
      renderMapDetail(currentLocationId);
      renderSessionTools();
    }
    if (persist) savePreferences();
  }
  const colors = {
    cyrus: '#b88ad8', mira: '#d7799e', lorne: '#d9a657', seran: '#65c7bd',
    arlo: '#9bb5d0', lena: '#c8b2e6', watcher: '#d87868', mastermind: '#c78b70', runner: '#d4c37d'
  };
  const portraits = {
    cyrus: 'linear-gradient(145deg,#342234,#151a20 62%,#0b0e12)',
    mira: 'linear-gradient(145deg,#51243b,#151a20 62%,#0b0e12)',
    lorne: 'linear-gradient(145deg,#3a2e1f,#151a20 62%,#0b0e12)',
    seran: 'linear-gradient(145deg,#1f3538,#151a20 62%,#0b0e12)',
    arlo: 'linear-gradient(145deg,#253547,#151a20 62%,#0b0e12)',
    lena: 'linear-gradient(145deg,#3c304d,#151a20 62%,#0b0e12)',
    watcher: 'linear-gradient(145deg,#482b29,#151a20 62%,#0b0e12)',
    mastermind: 'linear-gradient(145deg,#493126,#151a20 62%,#0b0e12)',
    runner: 'linear-gradient(145deg,#443d28,#151a20 62%,#0b0e12)'
  };

  const skillCatalog = {
    vigilantStep: { icon: '步', name: '警戒步', rank: 'III', attribute: '敏捷', category: '通用战技', source: '佣兵与守夜人基础训练', text: '移动时保持武器与视线朝向威胁。遭遇伏击时，更容易抢到第一步的位置。' },
    fieldAid: { icon: '疗', name: '战地急救', rank: 'II', attribute: '学识', category: '通用技能', source: '旅行者与医师基础训练', text: '快速止血、固定骨折并判断伤者能否继续移动。' },
    heavyStrike: { icon: '斩', name: '破势重击', rank: 'IV', attribute: '体魄', category: '武器战技', source: '重武器职业训练', text: '用一次全力攻击破坏持械姿势、盾牌或门闩。' },
    trailReading: { icon: '迹', name: '痕迹追踪', rank: 'III', attribute: '感知', category: '探索技能', source: '斥候与猎人基础训练', text: '从脚印、血滴、纤维和泥土判断人数、方向与经过时间。' },
    stitchHealing: { icon: '缝', name: '缝合术', rank: 'IV', attribute: '学识', category: '医疗技能', source: '外科医师职业训练', text: '在恶劣环境中清创、缝合深伤并控制失血。' },
    calmVoice: { icon: '言', name: '安抚', rank: 'II', attribute: '意志', category: '交涉技能', source: '医师与神职人员常见训练', text: '用清楚的指令稳定恐慌者，让对方重新呼吸并配合治疗。' },
    streetContacts: { icon: '讯', name: '街巷消息', rank: 'III', attribute: '魅力', category: '社会技能', source: '商人与店主的生活经验', text: '通过熟客、伙计和邻里关系查找一个人的最后行踪。' },
    watchAuthority: { icon: '令', name: '守夜官令', rank: 'III', attribute: '意志', category: '职业能力', source: '灰港守夜队职权', text: '在灰港调动巡逻、封锁现场并要求平民配合调查。' }
  };
  const itemCatalog = {
    bandage: { icon: '绷', name: '干净绷带', rank: '普通', attribute: '医疗', category: '消耗品', source: '旅行补给', text: '一卷煮洗过的亚麻绷带，可用于压迫止血或固定敷料。' },
    tonic: { icon: '剂', name: '止痛酊', rank: '优良', attribute: '医疗', category: '消耗品', source: '药剂师配制', text: '减轻剧痛并帮助伤者保持清醒。过量会造成反应迟缓。' },
    greatsword: { icon: '剑', name: '宽刃长剑', rank: '稀有', attribute: '双手武器', category: '装备', source: '旧佣兵团', text: '剑身厚重，适合劈开厚衣、骨头和未经加固的木门。' },
    lockpicks: { icon: '钥', name: '开锁工具', rank: '普通', attribute: '工具', category: '工具', source: '灰港杂货铺', text: '细钩、张力片和一小瓶灯油，足够处理常见门锁。' },
    medicalKit: { icon: '箱', name: '外科包', rank: '稀有', attribute: '医疗', category: '工具', source: '瑟兰的行医装备', text: '装有针线、酒精、止血钳和小刀。可支持多次现场治疗。' },
    herbSalts: { icon: '盐', name: '醒神盐', rank: '普通', attribute: '药剂', category: '消耗品', source: '旅行补给', text: '让昏厥或神志涣散的人短暂恢复意识。' },
    ledgerKey: { icon: '匙', name: '账房钥匙', rank: '普通', attribute: '钥匙', category: '任务物品', source: '赤灯浴场', text: '能打开浴场账房与寄存柜。钥匙柄刻着一盏小红灯。' },
    watchWhistle: { icon: '哨', name: '铜哨', rank: '普通', attribute: '信号', category: '工具', source: '灰港守夜队', text: '尖锐的哨声可以呼叫附近巡逻，也会提醒所有敌人。' }
  };

  const characters = {
    cyrus: {
      shortName: '维克托', name: '维克托·奈尔', initial: '维', role: '等级 8 · 佣兵', partyRole: '主控角色', color: colors.cyrus, portrait: portraits.cyrus, vitals: { current: 72, max: 80, status: '整备' },
      quote: '“先把活人带出来，再算谁该偿命。”', summary: '三十四岁的前边境佣兵，擅长近身作战与追踪。他只接自己能问清价钱和后果的工作。',
      meters: [['生命','72 / 80',90,''],['耐力','44 / 55',80,'teal'],['专注','30 / 40',75,'violet']],
      facts: [['体魄','16'],['敏捷','13'],['意志','12'],['学识','9'],['魅力','10'],['感知','14']], statuses: [], traits: ['佣兵训练','旧伤','夜行经验'],
      abilities: ['vigilantStep','heavyStrike','trailReading','fieldAid'], items: ['greatsword','bandage','tonic','lockpicks']
    },
    seran: {
      shortName: '瑟兰', name: '瑟兰·伊维尔', initial: '瑟', role: '等级 7 · 外科医师', partyRole: '小队医师', color: colors.seran, portrait: portraits.seran, vitals: { current: 48, max: 56, status: '随队救治' },
      quote: '“先按住伤口。问题等你活下来再问。”', summary: '三十一岁的外科医师，曾在军队救护站工作。她习惯把危险说清楚，也习惯在别人犹豫时先止血。',
      meters: [['生命','48 / 56',86,''],['耐力','36 / 42',86,'teal'],['专注','46 / 50',92,'violet']],
      facts: [['体魄','9'],['敏捷','12'],['意志','15'],['学识','17'],['魅力','11'],['感知','14']], statuses: [], traits: ['军医训练','冷静','血腥耐受'],
      abilities: ['fieldAid','stitchHealing','calmVoice','vigilantStep'], items: ['medicalKit','bandage','tonic','herbSalts']
    },
    mira: {
      shortName: '艾蕾娜', name: '艾蕾娜·沃斯', initial: '艾', role: '等级 6 · 浴场老板', partyRole: '场景人物', color: colors.mira, portrait: portraits.mira, vitals: { current: 40, max: 44, status: '委托人' },
      quote: '“我付钱买结果，也会把我知道的都告诉你。”', summary: '三十六岁的赤灯浴场老板。她熟悉南城区的商人、伙计和灰色生意，失联的阿洛为她做了三年事。',
      meters: [['生命','40 / 44',91,''],['耐力','31 / 38',82,'teal'],['专注','37 / 45',82,'violet']],
      facts: [['体魄','8'],['敏捷','11'],['意志','14'],['学识','13'],['魅力','16'],['感知','12']], statuses: [], traits: ['商会人脉','精于算账','担心阿洛'],
      abilities: ['streetContacts','calmVoice','fieldAid'], items: ['ledgerKey','bandage','tonic']
    },
    lorne: {
      shortName: '卡斯帕', name: '卡斯帕·雷恩', initial: '卡', role: '等级 7 · 守夜官', partyRole: '场景人物', color: colors.lorne, portrait: portraits.lorne, vitals: { current: 58, max: 64, status: '守夜官' },
      quote: '“两小时的失联还不够我惊动整条街。”', summary: '四十岁的南城区守夜官。他熟悉程序和辖区，也清楚正式立案会触动哪些有钱人。',
      meters: [['生命','58 / 64',91,''],['耐力','40 / 48',83,'teal'],['专注','34 / 42',81,'violet']],
      facts: [['体魄','13'],['敏捷','10'],['意志','15'],['学识','12'],['魅力','11'],['感知','13']], statuses: [], traits: ['守夜队职权','谨慎','程序优先'],
      abilities: ['watchAuthority','vigilantStep','trailReading'], items: ['watchWhistle','bandage','lockpicks']
    },
    arlo: {
      shortName: '阿洛', name: '阿洛·费恩', initial: '阿', role: '赤灯浴场信使', partyRole: '场景人物', color: colors.arlo, portrait: portraits.arlo, vitals: { current: 0, max: 36, status: '死亡' },
      quote: '“账册得在打烊前送回去。”', summary: '替艾蕾娜跑账三年的信使，在南门货栈遭到割喉。', meters: [['生命','0 / 36',0,'danger']], facts: [['体魄','8'],['敏捷','11'],['意志','9'],['学识','8'],['魅力','10'],['感知','10']], statuses: ['死亡'], traits: ['线索'], abilities: [], items: []
    },
    lena: {
      shortName: '莱娜', name: '莱娜·格雷', initial: '莱', role: '账房', partyRole: '场景人物', color: colors.lena, portrait: portraits.lena, vitals: { current: 24, max: 40, status: '被绑架' },
      quote: '“账册里的化名，艾蕾娜看得懂。”', summary: '被绑在旧屠宰场账房的账房，掌握黑账册的去向。', meters: [['生命','24 / 40',60,'danger']], facts: [['体魄','7'],['敏捷','10'],['意志','12'],['学识','15'],['魅力','9'],['感知','11']], statuses: ['虚弱'], traits: ['人质','账房'], abilities: [], items: []
    },
    watcherOne: {
      shortName: '看守甲', name: '屠宰场看守甲', initial: '甲', role: '屠宰场看守', partyRole: '敌对人物', color: colors.watcher, portrait: portraits.watcher, vitals: { current: 52, max: 52, status: '伏击' },
      quote: '“这里没人该进来。”', summary: '受雇守在分割间的武装看守。', meters: [['生命','52 / 52',100,'danger']], facts: [['体魄','13'],['敏捷','9'],['意志','8'],['学识','6'],['魅力','7'],['感知','10']], statuses: [], traits: ['敌对','短弩'], abilities: [], items: []
    },
    watcherTwo: {
      shortName: '看守乙', name: '屠宰场看守乙', initial: '乙', role: '屠宰场看守', partyRole: '敌对人物', color: colors.watcher, portrait: portraits.watcher, vitals: { current: 46, max: 46, status: '伏击' },
      quote: '“把账册交出来。”', summary: '藏在挂钩后的第二名看守，持有短匕。', meters: [['生命','46 / 46',100,'danger']], facts: [['体魄','12'],['敏捷','11'],['意志','8'],['学识','6'],['魅力','6'],['感知','10']], statuses: [], traits: ['敌对','短匕'], abilities: [], items: []
    },
    mastermind: {
      shortName: '主事人', name: '冷库主事人', initial: '主', role: '绑匪主事', partyRole: '敌对人物', color: colors.mastermind, portrait: portraits.mastermind, vitals: { current: 50, max: 50, status: '挟持人质' },
      quote: '“账册里的人，值不少钱。”', summary: '策划绑架与夺取黑账册的主事人。', meters: [['生命','50 / 50',100,'danger']], facts: [['体魄','11'],['敏捷','12'],['意志','12'],['学识','10'],['魅力','13'],['感知','11']], statuses: [], traits: ['敌对','主事'], abilities: [], items: []
    },
    enforcer: {
      shortName: '打手', name: '冷库打手', initial: '打', role: '绑匪打手', partyRole: '敌对人物', color: colors.watcher, portrait: portraits.watcher, vitals: { current: 44, max: 44, status: '持斧' },
      quote: '“别让他们出去。”', summary: '负责看守冷库出口的持斧打手。', meters: [['生命','44 / 44',100,'danger']], facts: [['体魄','14'],['敏捷','8'],['意志','9'],['学识','5'],['魅力','6'],['感知','9']], statuses: [], traits: ['敌对','战斧'], abilities: [], items: []
    },
    runner: {
      shortName: '跑腿男孩', name: '跑腿男孩', initial: '童', role: '人质', partyRole: '场景人物', color: colors.runner, portrait: portraits.runner, vitals: { current: 18, max: 24, status: '被挟持' },
      quote: '“我不知道账册里写了什么。”', summary: '被绑匪用来阻挡小队的跑腿男孩。', meters: [['生命','18 / 24',75,'danger']], facts: [['体魄','5'],['敏捷','12'],['意志','10'],['学识','7'],['魅力','8'],['感知','11']], statuses: [], traits: ['人质'], abilities: [], items: []
    }
  };

  const traitDetails = {
    '佣兵训练': '受过系统的边境佣兵训练，熟悉队形、武器保养和危险环境中的临场判断。',
    '旧伤': '长期积累的伤势会在高强度行动后发作，影响持续作战与恢复。',
    '夜行经验': '习惯在昏暗环境中移动、观察和追踪，能更快适应夜间行动。',
    '军医训练': '接受过军队救护站训练，擅长战地分诊、止血和紧急处置。',
    '冷静': '面对危险和混乱时仍能维持清晰判断，不容易被恐慌左右。',
    '血腥耐受': '对开放性伤口、尸体和血腥现场具有很高耐受，不易因此分心。',
    '商会人脉': '与南城区商人和伙计保持长期联系，能够打听交易与人员往来。',
    '精于算账': '擅长核对账目、辨认异常款项，并从数字变化中发现隐情。',
    '担心阿洛': '阿洛的失联影响着她的判断，也促使她投入更多资源寻找线索。',
    '守夜队职权': '拥有南城区守夜队的执法身份，可调动巡逻人员并查阅辖区记录。',
    '谨慎': '习惯在行动前衡量证据和后果，较少因一时冲动承担风险。',
    '程序优先': '处理事件时优先遵循正式程序，需要足够依据才会扩大行动。',
    '线索': '此人或其随身信息与当前调查直接相关，可能揭示新的去向或动机。',
    '人质': '当前行动受到挟持或拘禁限制，营救方式会直接影响其安危。',
    '账房': '熟悉账册、化名和资金往来，能够解释记录中的隐含含义。',
    '敌对': '已明确将小队视为威胁，通常会阻拦、攻击或协助敌方行动。',
    '短弩': '携带适合近中距离伏击的短弩，具备远程威胁。',
    '短匕': '携带便于隐藏和近身突袭的短匕，贴身时尤其危险。',
    '主事': '负责现场指挥和决策，其他敌对人物可能听从其命令。',
    '战斧': '使用沉重战斧作战，近身攻击具有较强破坏力。'
  };

  const traitSources = {
    '佣兵训练': '边境佣兵经历',
    '旧伤': '长期征战',
    '夜行经验': '边境任务经历',
    '军医训练': '军队救护站经历',
    '冷静': '性格与处事',
    '血腥耐受': '军医经历',
    '商会人脉': '南城区经营经历',
    '精于算账': '职业经验',
    '担心阿洛': '当前剧情',
    '守夜队职权': '南城区守夜队',
    '谨慎': '性格与处事',
    '程序优先': '守夜官职责',
    '线索': '当前调查',
    '人质': '当前处境',
    '账房': '职业背景',
    '敌对': '当前立场',
    '短弩': '当前装备',
    '短匕': '当前装备',
    '主事': '当前身份',
    '战斧': '当前装备'
  };

  // Only actual character names receive their stable character colour. Pronouns
  // stay neutral so dialogue reads naturally and does not turn into visual noise.
  const narrativeTokens = [
    ['维克托', colors.cyrus], ['艾蕾娜', colors.mira], ['卡斯帕', colors.lorne],
    ['瑟兰', colors.seran], ['阿洛', colors.arlo], ['莱娜', colors.lena], ['看守甲', colors.watcher],
    ['看守乙', colors.watcher], ['主事人', colors.mastermind], ['打手', colors.watcher], ['跑腿男孩', colors.runner]
  ].sort((left, right) => right[0].length - left[0].length);
  const narrativeTokenColors = new Map(narrativeTokens);
  const narrativeTokenPattern = new RegExp(narrativeTokens.map(([token]) => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');

  function setNarrativeText(node, text, { expandPlayerName = false } = {}) {
    const content = expandPlayerName ? text.replaceAll('你', '维克托') : text;
    node.replaceChildren();
    let cursor = 0;
    for (const match of content.matchAll(narrativeTokenPattern)) {
      const index = match.index ?? 0;
      if (index > cursor) node.append(document.createTextNode(content.slice(cursor, index)));
      const character = document.createElement('span');
      character.className = 'narrative-character';
      character.style.setProperty('--character-color', narrativeTokenColors.get(match[0]));
      character.textContent = match[0];
      node.append(character);
      cursor = index + match[0].length;
    }
    if (cursor < content.length) node.append(document.createTextNode(content.slice(cursor)));
  }

  const knownCharacterIds = new Set(['cyrus', 'seran', 'mira', 'lorne']);
  function discoverCharacters(ids = []) {
    ids.forEach(id => knownCharacterIds.add(id));
  }

  const quest = {
    status: 'locked', accepted: false, completed: false, source: '艾蕾娜 · 赤灯浴场老板', title: '失踪的黑账册',
    description: '浴场信使阿洛负责把各处寄存柜的周账送回赤灯浴场。他已经迟到两个小时，守夜队暂时不肯立案。艾蕾娜雇你先找到阿洛，并把记录欠款、抵押物和客人化名的黑账册带回来。',
    current: '前往南门货栈，找到失联的信使阿洛', next: '取回黑账册并把它交给艾蕾娜', completedSteps: []
  };

  const openingBeats = [
    { text: '雨水顺着赤灯浴场的玻璃窗往下淌。最后一批客人已经离开，伙计们正在擦地，热水和皂角的气味还留在大厅里。你和瑟兰坐在熄了一半的壁炉旁，等外面的雨小一些。' },
    { text: '你看见柜台后的艾蕾娜第三次望向门口。她面前摊着一册收支簿，其中一格空着；南城区守夜官卡斯帕站在柜台另一侧，披风滴下来的水在脚边积成一小滩。' },
    { type: 'dialogue', speaker: '艾蕾娜', initial: '艾', color: colors.mira, portrait: portraits.mira, delivery: '忧心地', text: '送账的伙计叫阿洛。他每个第七天都在打烊前回来，三年里没有迟过一次。今晚他带着我的黑账册，已经晚了两个小时。' },
    { type: 'dialogue', speaker: '卡斯帕', initial: '卡', color: colors.lorne, portrait: portraits.lorne, delivery: '语气平直', text: '成年人失联两个小时，够不上正式立案。我会让下一班巡逻注意他，但现在不能为一册私人账本封街。' },
    { text: '艾蕾娜没有和他争。她从抽屉里取出一枚刻着红灯的银币，放到你面前。银币是南城区佣金的凭证，交差时可以换成四十枚金币。' },
    { type: 'dialogue', speaker: '艾蕾娜', initial: '艾', color: colors.mira, portrait: portraits.mira, delivery: '郑重地', text: '阿洛最后一次被看见是在南门货栈。他是我的伙计，我要他活着回来。要是有人拿了账册，你把账册也带回来。四十金币，消息和钥匙我全给你。接不接，由你。' },
    { type: 'dialogue', speaker: '瑟兰', initial: '瑟', color: colors.seran, portrait: portraits.seran, delivery: '冷静地', text: '南门离这里不远。现在去，还能在大雨冲掉脚印以前找到线索。' }
  ];

  const scriptedTurns = [
    {
      action: '前往南门货栈寻找阿洛', button: '去南门货栈',
      beats: [
        { text: '你和瑟兰离开浴场，沿着南城区的石路往城门走。雨势没有减弱，路边摊已经收完，只剩守城火盆在风里发出噼啪声。' },
        { text: '货栈正门上着锁。你绕到半掩着的卸货棚，门轴上挂着一缕新鲜的蓝布；那是赤灯浴场伙计制服的颜色。' },
        { text: '棚里有股铁锈和粪水混在一起的味道。你在两只木箱之间看见阿洛：他的喉咙从左到右割开，伤口深得露出白色气管。雨水从破屋顶滴下来，把他胸口的血冲成一片淡红。' },
        { type: 'dialogue', speaker: '瑟兰', initial: '瑟', color: colors.seran, portrait: portraits.seran, delivery: '低声判断', text: '死了不到一小时。凶手从背后按住他，一刀割喉。账册不在身上，右手里攥着东西。' },
        { text: '你掰开阿洛已经发硬的手指。掌心里是一枚沾血的黄铜肉票，正面冲着“旧屠宰场”四个字。棚外还有两行脚印：钉靴拖着一个赤脚的人，朝废弃屠宰场方向去了。' },
        { type: 'event', variant: 'travel', icon: '迹', title: '发现线索', text: '阿洛遭人割喉，黑账册被夺走。凶手还带走了一名赤脚的活人，去向是旧屠宰场。' }
      ],
      current: '沿脚印前往旧屠宰场，找到被带走的人', next: '取回黑账册并查清阿洛为何被杀', completed: '到达南门货栈并找到阿洛',
      sceneLocation: 'southgate',
      sceneCast: ['arlo'],
      settlement: { tone: 'travel', icon: '◇', title: '线索更新', text: '旧屠宰场成为新的可调查地点。' },
    milestone: true,
    timeline: ['南门货栈的尸体','维克托在卸货棚找到阿洛的尸体。黑账册已经失踪，凶手带着另一名活人前往旧屠宰场。','阿洛遇害，黄铜肉票和两行脚印把调查指向旧屠宰场。']
    },
    {
      action: '沿血迹进入旧屠宰场', button: '进入旧屠宰场',
      beats: [
        { text: '旧屠宰场停业了五年，门上的木牌只剩一半。你推开侧门时，门底刮过地面，带出一条发黑的血痕。里面没有点灯，只有雨水从破洞落进接血槽。' },
        { text: '第一名看守躲在分割台后面。他举起短弩时，你已经撞进射击死角。宽刃剑从下往上劈进他的下巴，牙齿和半截舌头一起落在台面上。' },
        { text: '第二个人从挂钩后冲出来。瑟兰抄起铁盘砸偏匕首；你反手一剑切开他的腹部。肠子从伤口里滑出来，那人跪在地上想把它们塞回去，很快便倒进旧血沟。' },
        { type: 'dialogue', speaker: '瑟兰', initial: '瑟', color: colors.seran, portrait: portraits.seran, delivery: '警觉地', text: '楼上有人在敲管道，三短一长。那是求救信号。冷库方向还有脚步，至少两个人。' },
        { text: '你在二楼账房里找到被绑着的莱娜。她赤着脚，手腕被麻绳磨破，嘴角全是血；瑟兰剪开绳子时，她立刻指向楼下冷库。' },
        { type: 'dialogue', speaker: '莱娜', initial: '莱', color: '#c8b2e6', portrait: 'linear-gradient(145deg,#3c304d,#151a20 62%,#0b0e12)', delivery: '忍着颤抖', text: '他们抢了账册，想知道里面那些化名对应谁。我只说艾蕾娜看得懂。他们把账册和主事的人都锁在冷库里了。' }
      ],
      current: '进入冷库，夺回黑账册', next: '把莱娜和黑账册安全带回赤灯浴场', completed: '进入旧屠宰场并救出莱娜',
      sceneLocation: 'slaughterhouse',
      sceneCast: ['lena', 'watcherOne', 'watcherTwo'],
      combat: {
        attacks: [
          { attacker: 'cyrus', target: 'watcherOne', damage: 52 },
          { attacker: 'watcherTwo', target: 'seran', damage: 6 },
          { attacker: 'cyrus', target: 'watcherTwo', damage: 46 }
        ],
        statuses: { lena: '获救', seran: '轻伤' }
      },
      settlement: null,
    milestone: true,
    timeline: ['屠宰间的伏击','两名看守在分割间伏击小队。维克托杀死二人，瑟兰在楼上救出被绑架的账房莱娜。','莱娜获救，并确认黑账册与至少两名敌人都在冷库里。']
    },
    {
      action: '闯进冷库夺回黑账册', button: '闯进冷库',
      beats: [
        { text: '冷库的铁门从里面插了门闩。你退后两步，用肩膀连续撞了三次。第三次撞击折断门框，冰冷的腐肉味迎面涌出。' },
        { text: '你看见主事人把黑账册夹在腋下，另一只手抓着一个十二三岁的跑腿男孩挡在身前。刀刃贴着男孩的脸，已经割出一条细口。' },
        { type: 'dialogue', speaker: '维克托', initial: '维', color: colors.cyrus, portrait: portraits.cyrus, delivery: '沉声', text: '把孩子推过来。账册你可以拿着走，我只要人。' },
        { text: '主事人的视线移向出口。就在他松开男孩肩膀的瞬间，瑟兰把一只玻璃药瓶砸在他脸上。酒精灌进眼睛，他惨叫着后退；你一步上前，剑尖从锁骨下刺入，穿透肺叶后从背后露出。' },
        { text: '最后一名打手举斧扑来。你拔剑横斩，先削断两根手指，再把剑刃送进颈侧。鲜血喷上冷库白墙，打手捂着脖子滑坐下去，几次抽搐后不再动了。' },
        { text: '瑟兰接住哭得喘不上气的男孩。莱娜从尸体旁捡起黑账册，确认封皮、页码和夹在里面的三张欠条都没有缺失。' },
        { type: 'event', variant: 'combat', icon: '✓', title: '人质获救', text: '莱娜与跑腿男孩都活了下来。黑账册已经取回，可以返回赤灯浴场交差。' }
      ],
      current: '带莱娜、男孩和黑账册返回赤灯浴场', next: '向艾蕾娜说明阿洛的死因与屠宰场发生的事', completed: '夺回黑账册并救出人质',
      sceneLocation: 'slaughterhouse',
      sceneCast: ['lena', 'runner', 'mastermind', 'enforcer'],
      combat: {
        attacks: [
          { attacker: 'mastermind', target: 'cyrus', damage: 8 },
          { attacker: 'seran', target: 'mastermind', damage: 12 },
          { attacker: 'cyrus', target: 'mastermind', damage: 38 },
          { attacker: 'cyrus', target: 'enforcer', damage: 44 }
        ],
        statuses: { lena: '获救', runner: '获救', cyrus: '轻伤' }
      },
      settlement: { tone: 'sensual', icon: '◇', title: '任务更新', text: '黑账册已经取回，当前任务进入交付阶段。' },
    milestone: true,
    timeline: ['冷库营救','维克托与瑟兰救下人质并杀死绑匪。莱娜确认黑账册完整无缺。','人质与黑账册均已救回，小队可以返回赤灯浴场交差。']
    },
    {
      action: '回到赤灯浴场交付黑账册', button: '回浴场交差',
      beats: [
        { text: '你回到赤灯浴场时，天边已经泛灰。艾蕾娜先让伙计把莱娜和男孩带去洗热水澡，又请瑟兰替他们处理伤口。她听完阿洛的死讯，沉默了很久，随后把八十枚金币推到你面前。' },
        { type: 'dialogue', speaker: '艾蕾娜', initial: '艾', color: colors.mira, portrait: portraits.mira, delivery: '声音疲惫而清楚', text: '四十是找人的钱，另外四十是你把另外两个人活着带回来的钱。阿洛的丧葬和家里人由我负责。你做完了我请你做的事。' },
        { text: '卡斯帕带着黑账册去抄写涉案姓名。瑟兰守在客房照看伤者。大厅里只剩你和艾蕾娜，雨声隔着门窗变得很远。' },
        { text: '艾蕾娜解开被雨水和血点弄脏的上衣，把湿透的薄衫从肩上褪下。她赤裸着上身站到你面前，没有遮掩胸口，也没有催你。' },
        { type: 'dialogue', speaker: '艾蕾娜', initial: '艾', color: colors.mira, portrait: portraits.mira, delivery: '坦率地', text: '我现在想吻你，也想让你今晚留在我的床上。你愿意，我就继续；你摇头，我就去给你找一间干净客房。' },
        { text: '你点头后，她才跨坐到你腿上。她的乳房贴着你沾有雨气的衬衣，嘴唇先轻轻碰了你一下，确认你没有退开，随后才把吻加深。' },
        { text: '她拉开你的腰带，把手伸进裤腰握住已经硬起的阴茎。你的手沿她赤裸的后背往下，停在臀部。两个人都没有再谈价钱；这一晚剩下的部分，只按当时说出口的愿望继续。' },
        { type: 'event', variant: 'sensual', icon: '✓', title: '任务完成', text: '失踪的黑账册已经交还。莱娜与跑腿男孩获救，阿洛的死讯也将送到家人手中。' }
      ],
      current: '', next: '', completed: '返回赤灯浴场并完成交付',
      sceneLocation: 'bathhouse',
      sceneCast: ['mira', 'lena', 'runner', 'lorne'],
      settlement: { tone: 'sensual', icon: '◆', title: '任务完成', text: '失踪的黑账册已结案。报酬：80 金币。' },
    milestone: true,
    timeline: ['赤灯浴场的清晨','黑账册被交给艾蕾娜。幸存者得到治疗，卡斯帕开始抄录涉案姓名，委托正式完成。','委托正式完成，艾蕾娜向小队支付八十金币并兑现私人邀约。']
    }
  ];

  const timelineRecords = [];
  const mapLocations = {
    bathhouse: ['赤灯浴场','已知地点','南城区经营多年的公共浴场。艾蕾娜在这里接待熟客、保管寄存物，也雇了不少本地伙计。'],
    southgate: ['南门货栈','任务地点','靠近城门的货物中转区。阿洛最后一次被看见时正在这里穿过雨棚。'],
    slaughterhouse: ['旧屠宰场','尚未发现','停业多年的肉类加工场。关于这里的进一步消息尚未发现。']
  };

  let activeProfileCharacterId = 'cyrus';
  let activeQueue = [];
  let queueIndex = 0;
  let queueCommit = false;
  let queueComplete = null;
  let autoplay = false;
  let autoplayTimer = null;
  let sceneStarted = false;
  let openingFinished = false;
  let currentScriptIndex = 0;
  let storyBusy = false;
  let activeJournalTab = 'quests';
  let drawerTransitionTimer = null;
  let characterReturnToJournal = false;
  let currentLocationId = 'bathhouse';
  let pendingTravelLocationId = null;
  let activeSceneCastIds = null;
  let selectedMapLocationId = 'bathhouse';
  let mapScale = 1;
  let mapPanX = 0;
  let mapPanY = 0;
  let mapDrag = null;

  function toast(message, accent) {
    const node = document.createElement('div');
    node.className = 'toast';
    if (accent) {
      const strong = document.createElement('b');
      strong.textContent = accent + ' ';
      node.append(strong);
    }
    node.append(document.createTextNode(message));
    $('#toastRegion').append(node);
    window.setTimeout(() => node.remove(), 2600);
  }

  function formatTurn(turn) {
    const value = String(turn).padStart(2, '0');
    return t('turn.format', '第 {turn} 回合').replace('{turn}', value);
  }
  function appendTurnMarker(turn) {
    const marker = document.createElement('div');
    marker.className = 'turn-marker';
    marker.innerHTML = '<span>' + formatTurn(turn) + '</span><i></i>';
    storyFeed.append(marker);
    return marker;
  }
  function scrollStoryTo(node) {
    node.scrollIntoView({ behavior: document.body.classList.contains('reduced-motion') ? 'auto' : 'smooth', block: 'center' });
  }
  function normalizeBeat(beat) {
    return { type: beat.type || 'narration', speaker: beat.speaker || '叙述', initial: beat.initial || '叙', color: beat.color || '#d9a657', portrait: beat.portrait || portraits.lorne, delivery: beat.delivery || '叙述', text: beat.text || '', variant: beat.variant || '', icon: beat.icon || '!', title: beat.title || '事件' };
  }

  function appendStoryBeat(rawBeat) {
    const beat = normalizeBeat(rawBeat);
    let node;
    if (beat.type === 'dialogue') {
      node = document.createElement('div');
      node.className = 'speech-cue';
      node.style.setProperty('--character-color', beat.color);
      const avatar = document.createElement('span');
      avatar.className = 'mini-avatar';
      avatar.style.setProperty('--portrait', beat.portrait);
      avatar.textContent = beat.initial;
      const copy = document.createElement('span');
      const name = document.createElement('b');
      const delivery = document.createElement('small');
      const quote = document.createElement('q');
      name.textContent = beat.speaker;
      delivery.textContent = beat.delivery;
      setNarrativeText(quote, beat.text);
      copy.append(name, delivery, quote);
      node.append(avatar, copy);
    } else if (beat.type === 'event') {
      node = document.createElement('div');
      node.className = 'event-card ' + beat.variant;
      node.innerHTML = '<span class="event-icon">' + beat.icon + '</span><div><strong></strong><p></p></div>';
      $('strong', node).textContent = beat.title;
      setNarrativeText($('p', node), beat.text, { expandPlayerName: true });
    } else {
      node = document.createElement('p');
      node.className = 'narration';
      setNarrativeText(node, beat.text, { expandPlayerName: true });
    }
    storyFeed.append(node);
    scrollStoryTo(node);
  }

  function createActionCard(text) {
    const action = document.createElement('div');
    action.className = 'player-action';
    action.innerHTML = '<span class="player-action-icon">维</span><div class="player-action-copy"><strong></strong><p class="player-action-text"></p></div>';
    $('.player-action-copy strong', action).textContent = t('ui.playerAction', '玩家行动');
    setNarrativeText($('.player-action-text', action), text);
    return action;
  }

  function appendWaiting() {
    $('.action-waiting', storyFeed)?.remove();
    const node = document.createElement('div');
    node.className = 'action-waiting';
    node.innerHTML = '<span></span><i></i>';
    $('span', node).textContent = t('ui.waiting', '等待你的行动');
    storyFeed.append(node);
    scrollStoryTo(node);
  }

  function updateDialogue() {
    const beat = normalizeBeat(activeQueue[queueIndex]);
    const eventMode = beat.type === 'event';
    const narratorMode = beat.type === 'narration';
    dialogueBox.classList.remove('narrator-mode','event-mode','is-dialogue-entering');
    dialogueBox.classList.toggle('narrator-mode', narratorMode);
    dialogueBox.classList.toggle('event-mode', eventMode);
    dialogueBox.dataset.variant = beat.variant;
    dialogueBox.style.setProperty('--character-color', beat.color);
    dialogueSpeaker.textContent = eventMode ? beat.title : beat.speaker;
    dialogueSpeaker.style.color = eventMode ? '' : beat.color;
    dialogueDelivery.textContent = eventMode ? t('ui.turnEvent', '回合事件') : beat.delivery;
    setNarrativeText(dialogueText, beat.text, { expandPlayerName: beat.type !== 'dialogue' });
    dialoguePortrait.style.backgroundImage = beat.portrait;
    $('span', dialoguePortrait).textContent = beat.initial;
    dialogueText.parentElement.dataset.eventIcon = eventMode ? beat.icon : '';
    if (beat.type === 'dialogue') {
      void dialogueBox.offsetWidth;
      dialogueBox.classList.add('is-dialogue-entering');
    }
    resetAutoplay();
  }

  function openBeatQueue(beats, options = {}) {
    if (!beats.length) return;
    activeQueue = beats.map(normalizeBeat);
    queueIndex = 0;
    queueCommit = Boolean(options.commit);
    queueComplete = options.onComplete || null;
    storyBusy = true;
    dialogueLayer.hidden = false;
    document.body.classList.add('dialogue-open');
    updateDialogue();
    $('#dialogueNext').focus({ preventScroll: true });
  }
  function closeDialogue() {
    window.clearTimeout(autoplayTimer);
    dialogueLayer.hidden = true;
    document.body.classList.remove('dialogue-open');
    dialogueBox.classList.remove('narrator-mode','event-mode','is-dialogue-entering');
  }
  function finishQueue() {
    const callback = queueComplete;
    activeQueue = [];
    queueIndex = 0;
    queueComplete = null;
    queueCommit = false;
    storyBusy = false;
    closeDialogue();
    callback?.();
  }
  function advanceDialogue() {
    if (dialogueLayer.hidden) return;
    if (queueCommit) appendStoryBeat(activeQueue[queueIndex]);
    if (queueIndex < activeQueue.length - 1) {
      queueIndex += 1;
      updateDialogue();
    } else finishQueue();
  }
  function skipDialogueQueue() {
    if (dialogueLayer.hidden) return;
    if (queueCommit) for (let index = queueIndex; index < activeQueue.length; index += 1) appendStoryBeat(activeQueue[index]);
    finishQueue();
  }
  function resetAutoplay() {
    window.clearTimeout(autoplayTimer);
    if (autoplay && !dialogueLayer.hidden) autoplayTimer = window.setTimeout(advanceDialogue, 5000);
  }

  function showQuestAcquisition() {
    $('#questAcquisitionSource').textContent = quest.source;
    $('#questAcquisitionDescription').textContent = quest.description;
    $('#questAcquisitionObjective').textContent = '先' + quest.current + '，随后' + quest.next + '。';
    questLayer.hidden = false;
    document.body.classList.add('quest-acquisition-open');
    $('#acceptQuest').focus({ preventScroll: true });
  }
  function hideQuestAcquisition() {
    questLayer.hidden = true;
    document.body.classList.remove('quest-acquisition-open');
  }
  function acceptQuest() {
    quest.status = 'active';
    quest.accepted = true;
    quest.completed = false;
    hideQuestAcquisition();
    renderActiveObjective();
    renderJournalTab(activeJournalTab);
    syncMapNodeStates();
    renderSceneCast();
    renderSuggestions();
    appendWaiting();
    toast('委托已加入日志', quest.title);
  }

  function deferQuest() {
    quest.status = 'deferred';
    quest.accepted = false;
    hideQuestAcquisition();
    renderActiveObjective();
    renderJournalTab(activeJournalTab);
    syncMapNodeStates();
    renderSuggestions();
    appendWaiting();
    toast('委托已保留在冒险日志的任务页', quest.title);
  }
  function renderActiveObjective() {
    const objective = $('#openActiveQuest');
    const current = $('.objective-current', objective);
    let state = 'idle';

    if (!openingFinished) {
      $('#activeObjectiveTitle').textContent = '等待委托';
      $('#activeObjectiveCurrentStep').textContent = '听完艾蕾娜的话';
      current.hidden = false;
    } else if (quest.status === 'active') {
      state = 'active';
      $('#activeObjectiveTitle').textContent = quest.title;
      $('#activeObjectiveCurrentStep').textContent = quest.current;
      current.hidden = false;
    } else if (quest.status === 'completed') {
      state = 'completed';
      $('#activeObjectiveTitle').textContent = quest.title;
      $('#activeObjectiveCurrentStep').textContent = '任务完成';
      current.hidden = false;
    } else {
      $('#activeObjectiveTitle').textContent = '暂无追踪任务';
      $('#activeObjectiveCurrentStep').textContent = '';
      current.hidden = true;
    }

    objective.dataset.state = state;
    objective.disabled = state === 'idle' && openingFinished;
    objective.setAttribute('aria-disabled', String(objective.disabled));
  }

  function applyCombatResolution(combat) {
    if (!combat) return;
    (combat.attacks || []).forEach(attack => {
      const target = characters[attack.target];
      if (!target?.vitals) {
        attack.actualDamage = 0;
        return;
      }
      const damage = Math.max(0, Number(attack.damage) || 0);
      attack.actualDamage = Math.min(damage, target.vitals.current);
      target.vitals.current = Math.max(0, target.vitals.current - damage);
      if (target.vitals.current === 0) target.vitals.status = '死亡';
    });
    Object.entries(combat.statuses || {}).forEach(([characterId, status]) => {
      const profile = characters[characterId];
      if (profile?.vitals && profile.vitals.current > 0) profile.vitals.status = status;
    });
  }

  function makeSettlementRecord(className, heading, text) {
    const article = document.createElement('article');
    article.className = 'turn-settlement-record ' + className;
    article.innerHTML = '<b></b><p></p>';
    $('b', article).textContent = heading;
    setNarrativeText($('p', article), text);
    return article;
  }

  function appendSettlement(turn, record, combat) {
    if (!record && !(combat?.attacks?.length)) return;
    const section = document.createElement('section');
    section.className = 'turn-settlement';
    section.innerHTML = '<button type="button" class="turn-settlement-toggle" aria-expanded="false"><span class="turn-settlement-label"></span></button><div class="turn-settlement-body"><div class="turn-settlement-panel"></div></div>';
    $('.turn-settlement-label', section).innerHTML = formatTurn(turn) + ' · ' + t('ui.settlement', '结算') + ' <svg><use href="#i-chevron"></use></svg>';
    const panel = $('.turn-settlement-panel', section);
    (combat?.attacks || []).forEach(attack => {
      const attacker = characters[attack.attacker];
      const target = characters[attack.target];
      if (!attacker || !target?.vitals) return;
      const result = target.vitals.current === 0
        ? target.shortName + '生命归零，已死亡。'
        : target.shortName + '生命 ' + target.vitals.current + ' / ' + target.vitals.max + '。';
      panel.append(makeSettlementRecord(
        'combat-log',
        '⚔ ' + attacker.shortName + ' → ' + target.shortName,
        '攻击造成 ' + attack.actualDamage + ' 点伤害；' + result
      ));
    });
    if (record) panel.append(makeSettlementRecord(record.tone, record.icon + ' ' + record.title, record.text));
    $('.turn-settlement-toggle', section).addEventListener('click', event => {
      const open = section.classList.toggle('is-open');
      event.currentTarget.setAttribute('aria-expanded', String(open));
    });
    storyFeed.append(section);
  }

  function updateSceneSurface(step) {
    const content = [
      ['南门货栈发生了命案','阿洛被割喉，黑账册失踪。现场留下旧屠宰场的肉票，还有拖拽另一名活人的脚印。'],
      ['莱娜已经获救','旧屠宰场的两名看守已经死亡。被绑架的账房莱娜确认黑账册就在楼下冷库。'],
      ['人质和账册都已找到','莱娜与跑腿男孩活了下来，黑账册完整无缺。现在只需把他们带回赤灯浴场。'],
      ['委托已经完成','黑账册交还，幸存者得到治疗。卡斯帕开始抄录涉案姓名，艾蕾娜支付了八十金币。']
    ][step - 1];
    if (!content) return;
    $('#ambientPulseTitle').textContent = content[0];
    $('#ambientPulseText').textContent = content[1];
    if (step === 1) {
      const node = $('.map-node[data-location="slaughterhouse"]');
      node.hidden = false;
      $('small', node).textContent = '';
      mapLocations.southgate[1] = '已调查';
      mapLocations.slaughterhouse[1] = '可调查地点';
      mapLocations.slaughterhouse[2] = '停业多年的肉类加工场。阿洛手里的肉票与离开货栈的脚印都指向这里。';
    }
    if (step >= 3) mapLocations.slaughterhouse[1] = '已调查';
    syncMapNodeStates();
    renderSceneCast();
    renderPartyVitals();
    if ($('#characterPanel').classList.contains('is-open')) renderCharacterProfile(activeProfileCharacterId);
    if ($('#mapPanel').classList.contains('is-open') && !$('#mapDetail').classList.contains('is-travel-confirm')) {
      renderMapDetail(currentLocationId);
    }
    if (step === 4) $('#sceneTime').textContent = '清晨 · 交付完成';
  }

  function finishScriptedTurn(index, turn) {
    const data = scriptedTurns[index];
    quest.completedSteps.push(data.completed);
    quest.current = data.current;
    quest.next = data.next;
    if (index === scriptedTurns.length - 1) {
      quest.completed = true;
      quest.status = 'completed';
    }

    if (data.milestone) {
      timelineRecords.push({
        kind: 'milestone',
        turn,
        title: data.timeline[0],
        preview: data.timeline[2],
        summary: data.timeline[1],
        impact: data.current || '任务完成'
      });
    }
    applyCombatResolution(data.combat);
    if (data.sceneLocation) currentLocationId = data.sceneLocation;
    currentScriptIndex = index + 1;
    updateSceneSurface(currentScriptIndex);
    $('#sceneName').textContent = mapLocations[currentLocationId][0];
    appendSettlement(turn, data.settlement, data.combat);
    renderActiveObjective();
    renderJournalTab(activeJournalTab);
    renderSuggestions();
    renderSessionTools();
    appendWaiting();
  }
  function playScriptedTurn(index) {
    if (!quest.accepted || storyBusy || index !== currentScriptIndex || !scriptedTurns[index]) return;
    const data = scriptedTurns[index];
    const turn = index + 2;
    if (data.sceneCast) {
      activeSceneCastIds = data.sceneCast;
      discoverCharacters(activeSceneCastIds);
      renderSceneCast();
    }
    $('.action-waiting', storyFeed)?.remove();
    const marker = appendTurnMarker(turn);
    storyFeed.append(createActionCard(data.action));
    scrollStoryTo(marker);
    storyBusy = true;
    renderSuggestions();
    window.setTimeout(() => openBeatQueue(data.beats, { commit: true, onComplete: () => finishScriptedTurn(index, turn) }), 320);
  }
  function renderSuggestions() {
    suggestions.replaceChildren();

    if (quest.status === 'locked') return;

    if (quest.status === 'offered' || quest.status === 'deferred') {
      const button = document.createElement('button');
      button.textContent = t('ui.viewQuest', '查看委托');
      button.addEventListener('click', showQuestAcquisition);
      suggestions.append(button);
      return;
    }

    const data = scriptedTurns[currentScriptIndex];
    if (!data) {
      const end = document.createElement('span');
      end.className = 'story-complete-label';
      end.textContent = '当前样板剧情已完成';
      suggestions.append(end);
      return;
    }

    const button = document.createElement('button');
    button.className = 'primary-story-action';
    button.textContent = data.button;
    button.disabled = storyBusy;
    button.addEventListener('click', () => playScriptedTurn(currentScriptIndex));
    suggestions.append(button);
  }
  function startStory() {
    if (sceneStarted) return;
    sceneStarted = true;
    storyFeed.replaceChildren();
    appendTurnMarker(1);
    window.setTimeout(() => openBeatQueue(openingBeats, { commit: true, onComplete: () => {
      openingFinished = true;
      quest.status = 'offered';
      timelineRecords.push({
        kind: 'milestone',
        turn: 1,
        title: '赤灯浴场的委托',
        preview: '阿洛与黑账册失联，艾蕾娜提出四十金币的寻人委托。',
        summary: '阿洛已经失联两个小时，黑账册也没有按时送达。艾蕾娜确认他最后一次出现在南门货栈，并提出四十金币的寻人委托。',
        impact: '决定是否接受“失踪的黑账册”'
      });
      renderActiveObjective();
      renderJournalTab(activeJournalTab);
      renderSuggestions();
      showQuestAcquisition();
    } }), 420);
  }

  function getVitalPercent(profile) {
    if (!profile?.vitals || profile.vitals.max <= 0) return 0;
    return Math.round((profile.vitals.current / profile.vitals.max) * 100);
  }

  function getVitalColor(percent) {
    const value = Math.max(0, Math.min(100, Number(percent) || 0));
    if (value <= 0) return '#240607';
    if (value <= 35) {
      const lightness = 16 + (value / 35) * 26;
      return `hsl(0 74% ${lightness.toFixed(1)}%)`;
    }
    const hue = ((value - 35) / 65) * 132;
    const lightness = 45 + ((value - 35) / 65) * 4;
    return `hsl(${hue.toFixed(1)} 68% ${lightness.toFixed(1)}%)`;
  }

  function getCharacterProfession(profile) {
    return profile?.role?.replace(/^等级\s*\d+\s*·\s*/, '').trim() || '身份未知';
  }

  function getProfileMeters(profile) {
    const meters = profile.meters.map(meter => [...meter]);
    if (profile.vitals) {
      meters[0] = [
        '生命',
        profile.vitals.current + ' / ' + profile.vitals.max,
        getVitalPercent(profile),
        profile.vitals.current === 0 ? 'danger' : ''
      ];
    }
    return meters;
  }

  function renderPartyVitals() {
    $$('.party-member[data-character-id]').forEach(member => {
      const profile = characters[member.dataset.characterId];
      const health = $('.party-health', member);
      const fill = $('b', health);
      if (!profile?.vitals || !health || !fill) return;
      const percent = getVitalPercent(profile);
      const dead = profile.vitals.current === 0;
      const profession = getCharacterProfession(profile);
      const healthColor = getVitalColor(percent);
      const name = $('.party-member-name', member);
      if (name) name.textContent = profile.shortName;
      member.style.setProperty('--character-color', profile.color);
      member.style.setProperty('--portrait', profile.portrait);
      member.style.setProperty('--health-color', healthColor);
      member.setAttribute('aria-label', profile.shortName + ' · ' + profession + ' · ' + (dead ? t('ui.dead', '死亡') : t('ui.health', '生命') + ' ' + profile.vitals.current + ' / ' + profile.vitals.max));
      health.setAttribute('aria-label', dead ? t('ui.dead', '死亡') : t('ui.health', '生命') + ' ' + profile.vitals.current + ' / ' + profile.vitals.max);
      fill.style.width = percent + '%';
      fill.style.backgroundColor = healthColor;
      member.classList.toggle('is-dead', dead);
    });
  }

  const sceneCastByStage = {
    0: ['mira', 'lorne'],
    1: ['arlo'],
    2: ['lena', 'watcherOne', 'watcherTwo'],
    3: ['lena', 'runner', 'mastermind', 'enforcer'],
    4: ['mira', 'lena', 'runner', 'lorne']
  };

  function renderSceneCast() {
    const root = $('#sceneCast');
    if (!root) return;
    const ids = activeSceneCastIds || sceneCastByStage[currentScriptIndex] || sceneCastByStage[4];
    root.replaceChildren(...ids.map(characterId => {
      const profile = characters[characterId];
      const card = document.createElement('button');
      const dead = profile.vitals?.current === 0;
      const percent = getVitalPercent(profile);
      const profession = getCharacterProfession(profile);
      card.type = 'button';
      card.className = 'party-member scene-npc-card' + (dead ? ' is-dead' : '');
      card.dataset.characterId = characterId;
      card.setAttribute('aria-pressed', String(activeProfileCharacterId === characterId && $('#characterPanel').classList.contains('is-open')));
      card.setAttribute('aria-label', profile.shortName + ' · ' + profession + ' · ' + (dead ? t('ui.dead', '死亡') : t('ui.health', '生命') + ' ' + profile.vitals.current + ' / ' + profile.vitals.max));
      card.title = profile.name + ' · ' + profession;
      const healthColor = getVitalColor(percent);
      card.style.setProperty('--character-color', profile.color);
      card.style.setProperty('--portrait', profile.portrait);
      card.style.setProperty('--health-color', healthColor);
      card.innerHTML = '<span><b class="party-initial"></b></span><small class="party-member-name"></small><em class="party-health" aria-label="生命"><b></b></em>';
      $('.party-initial', card).textContent = profile.initial;
      $('.party-member-name', card).textContent = profile.shortName;
      const health = $('.party-health', card);
      health.setAttribute('aria-label', dead ? t('ui.dead', '死亡') : t('ui.health', '生命') + ' ' + profile.vitals.current + ' / ' + profile.vitals.max);
      const fill = $('b', health);
      fill.style.width = percent + '%';
      fill.style.backgroundColor = healthColor;
      card.addEventListener('click', event => {
        event.stopPropagation();
        openCharacterProfile(characterId);
      });
      return card;
    }));
  }

  function getEntries(characterId, kind) {
    const profile = characters[characterId];
    const catalog = kind === 'abilities' ? skillCatalog : itemCatalog;
    return (kind === 'abilities' ? profile.abilities : profile.items).map(id => catalog[id]).filter(Boolean);
  }
  function createGameEntry(item, kind = 'abilities', characterId = activeProfileCharacterId) {
    const details = document.createElement('details');
    details.className = 'game-entry';
    details.innerHTML = '<summary><span class="game-entry-icon"></span><span class="game-entry-copy"><strong></strong><small></small></span><span class="game-entry-rank"><b></b></span><svg><use href="#i-chevron"></use></svg><button type="button" class="game-entry-use"></button></summary><div class="game-entry-detail"><p></p><small></small></div>';
    $('.game-entry-use', details).textContent = t('ui.use', '使用');
    $('.game-entry-icon', details).textContent = item.icon;
    $('.game-entry-copy strong', details).textContent = item.name;
    $('.game-entry-copy small', details).textContent = item.category;
    const rank = $('.game-entry-rank', details);
    $('b', rank).textContent = item.rank;
    if (kind === 'items') {
      const rarity = {
        '普通': 'common',
        '优良': 'uncommon',
        '稀有': 'rare',
        '史诗': 'epic',
        '传说': 'legendary',
        '神器': 'artifact'
      }[item.rank] || 'common';
      rank.classList.add('is-rarity', 'rarity-' + rarity);
    }
    $('.game-entry-detail p', details).textContent = item.text;
    $('.game-entry-detail > small', details).textContent = t('ui.source', '来源') + '：' + item.source;

    $('.game-entry-use', details).addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      const profile = characters[characterId];
      const noun = kind === 'abilities' ? '技能' : '物品';
      actionInput.value = characterId === 'cyrus'
        ? '使用' + noun + '：' + item.name + '。'
        : '请求' + profile.shortName + '使用' + noun + '：' + item.name + '。';
      actionInput.dispatchEvent(new Event('input'));
      closeQuickSheet();
      actionInput.focus();
      toast('已写入行动草稿', item.name);
    });

    return details;
  }
  function openQuickSheet(kind, characterId = 'cyrus') {
    const normalized = kind === 'items' || kind === 'gear' ? 'items' : 'abilities';
    const profile = characters[characterId];
    $('#quickSheetKicker').textContent = profile.shortName + ' · ' + (normalized === 'abilities' ? t('ui.currentSkills', '当前技能') : t('ui.carriedItems', '携带物'));
    $('#quickSheetTitle').textContent = normalized === 'abilities' ? t('ui.skills', '技能') : t('ui.items', '物品');
    const intro = normalized === 'abilities'
      ? t('ui.skillSheetCopy', '名称、类别、等级与使用操作直接显示；展开条目查看详细说明和来源。')
      : t('ui.itemSheetCopy', '名称、类别、品质颜色与使用操作直接显示；展开条目查看详细说明和来源。');
    $('#quickSheetBody').innerHTML = '<p class="sheet-intro">' + intro + '</p><div class="game-entry-list"></div>';
    $('.game-entry-list', quickSheet).replaceChildren(
      ...getEntries(characterId, normalized).map(item => createGameEntry(item, normalized, characterId))
    );
    quickSheet.hidden = false;
    document.body.classList.add('sheet-open');
  }
  function closeQuickSheet() { quickSheet.hidden = true; document.body.classList.remove('sheet-open'); }
  function closeDetailSheet() { detailSheet.hidden = true; document.body.classList.remove('detail-open'); }

  function isPartyCharacter(characterId) {
    return $$('.party-rail .party-member[data-character-id]').some(member => member.dataset.characterId === characterId);
  }

  function syncCharacterTabAvailability(characterId) {
    const restricted = !isPartyCharacter(characterId);
    $('#characterPanel').classList.toggle('is-limited-profile', restricted);
    $$('[data-tabs="character"] button').forEach(button => {
      const disabled = restricted && button.dataset.tab !== 'overview';
      button.disabled = disabled;
      button.setAttribute('aria-disabled', String(disabled));
    });
  }

  function renderCharacterProfile(characterId) {
    const profile = characters[characterId];
    activeProfileCharacterId = characterId;
    syncCharacterTabAvailability(characterId);
    $('#characterPanel').style.setProperty('--profile-color', profile.color);
    $('#profilePortrait').style.setProperty('--portrait', profile.portrait);
    $('#profileInitial').textContent = profile.initial;
    $('#profileRole').textContent = profile.role;
    $('#profileName').textContent = profile.name;
    $('#profileQuote').textContent = profile.quote;
    $('#profileSummary').textContent = profile.summary;
    $('#profileMeters').replaceChildren(...getProfileMeters(profile).map(meter => {
      const row = document.createElement('div');
      row.innerHTML = '<span><span></span><b></b></span><i><em></em></i>';
      $('span span', row).textContent = meter[0];
      $('b', row).textContent = meter[1];
      const isHealth = meter[0] === '生命';
      const fill = $('em', row);
      $('i', row).className = isHealth ? 'health' : meter[3];
      if (isHealth) {
        const healthColor = getVitalColor(meter[2]);
        row.style.setProperty('--health-color', healthColor);
        fill.style.backgroundColor = healthColor;
      }
      fill.style.width = meter[2] + '%';
      return row;
    }));
    $('#profileFacts').replaceChildren(...profile.facts.map(pair => {
      const cell = document.createElement('div');
      cell.innerHTML = '<span></span><b></b>';
      $('span', cell).textContent = pair[0];
      $('b', cell).textContent = pair[1];
      return cell;
    }));
    const statuses = profile.statuses || [];
    const visibleStatuses = statuses.length ? statuses : ['无异常状态'];
    $('#profileStatuses').replaceChildren(...visibleStatuses.map(status => {
      const node = document.createElement('span');
      node.textContent = status;
      node.classList.toggle('is-empty', !statuses.length);
      return node;
    }));
  }
  function renderCharacterTab(tab) {
    if (tab !== 'overview' && !isPartyCharacter(activeProfileCharacterId)) tab = 'overview';
    $$('[data-tabs="character"] button').forEach(button => button.classList.toggle('active', button.dataset.tab === tab));
    $('#characterOverview').hidden = tab !== 'overview';
    $('#characterTabContent').hidden = tab === 'overview';
    if (tab === 'overview') $('#characterTabContent').replaceChildren();
    if (tab !== 'overview') {
      $('#characterTabContent').replaceChildren();
      if (tab === 'traits') {
        const traits = characters[activeProfileCharacterId].traits || [];
        const list = document.createElement('div');
        list.className = 'character-trait-list';
        list.replaceChildren(...(traits.length ? traits : ['暂无特质']).map(trait => {
          const item = document.createElement('details');
          item.className = 'game-entry character-trait';
          item.innerHTML = '<summary><span class="game-entry-icon"></span><span class="game-entry-copy"><strong></strong></span><svg><use href="#i-chevron"></use></svg></summary><div class="game-entry-detail"><p></p><small></small></div>';
          $('.game-entry-icon', item).textContent = trait.slice(0, 1);
          $('.game-entry-copy strong', item).textContent = trait;
          $('.game-entry-detail p', item).textContent = traitDetails[trait] || '当前没有更多已知说明。';
          $('.game-entry-detail > small', item).textContent = t('ui.source', '来源') + '：' + (traitSources[trait] || '人物档案');
          return item;
        }));
        $('#characterTabContent').append(list);
        return;
      }
      const list = document.createElement('div');
      const kind = tab === 'gear' ? 'items' : 'abilities';
      list.className = 'game-entry-list';
      list.replaceChildren(
        ...getEntries(activeProfileCharacterId, kind).map(item => createGameEntry(item, kind, activeProfileCharacterId))
      );
      $('#characterTabContent').append(list);
    }
  }
  function closeCharacterProfile() {
    const shouldReturn = characterReturnToJournal;
    characterReturnToJournal = false;
    closePanels('left');
    if (shouldReturn) {
      renderJournalTab('people');
      openPanel('journalPanel', true);
    }
  }

  function openCharacterProfile(characterId, options = {}) {
    const panel = $('#characterPanel');
    if (panel.classList.contains('is-open') && activeProfileCharacterId === characterId) return;
    characterReturnToJournal = Boolean(options.returnToJournal);
    renderCharacterProfile(characterId);
    renderCharacterTab('overview');
    openPanel('characterPanel', true);
  }

  function renderJournalSummary(title, text) {
    const root = $('#journalSummary');
    root.innerHTML = '<span class="section-kicker"></span><p></p>';
    $('.section-kicker', root).textContent = title;
    $('p', root).textContent = text;
  }
  function appendQuestSteps(root) {
    quest.completedSteps.forEach(step => {
      const li = document.createElement('li');
      li.className = 'done';
      li.textContent = step;
      root.append(li);
    });
    if (quest.current) {
      const li = document.createElement('li');
      li.className = quest.completed ? 'done' : 'current';
      li.textContent = quest.current;
      root.append(li);
    }
    if (quest.next) {
      const li = document.createElement('li');
      li.className = 'next';
      li.textContent = quest.next;
      root.append(li);
    }
  }

  function createQuestJournalCard(pending = false) {
    const button = document.createElement('button');
    button.className = 'journal-task-card' + (pending ? ' pending' : '');
    button.innerHTML = '<strong class="journal-task-title"></strong><ol class="quest-steps"></ol>';
    $('.journal-task-title', button).textContent = quest.title;
    appendQuestSteps($('.quest-steps', button));
    return button;
  }

  function createPersonJournalCard(id) {
    const profile = characters[id];
    const button = document.createElement('button');
    button.className = 'journal-person-card';
    button.dataset.characterId = id;
    button.style.setProperty('--portrait', profile.portrait);
    button.style.setProperty('--character-color', profile.color);
    button.innerHTML = '<span class="journal-avatar" aria-hidden="true"></span><span class="journal-person-copy"><strong></strong><small></small></span>';
    $('.journal-person-copy strong', button).textContent = profile.name;
    $('.journal-person-copy small', button).textContent = profile.role;
    button.addEventListener('click', () => openCharacterProfile(id, { returnToJournal: true }));
    return button;
  }

  function syncLocationPresentation(node, id, activeQuestLocationId = getActiveQuestLocationId()) {
    const isCurrent = id === currentLocationId;
    const isTask = id === activeQuestLocationId;
    node.classList.toggle('current', isCurrent);
    node.classList.toggle('task-active', isTask);
    const status = $('small', node);
    if (isCurrent) status.textContent = t('ui.currentLocation', '当前位置');
    else if (isTask) status.textContent = t('ui.questLocation', '任务地点');
    else if (id === 'slaughterhouse' && currentScriptIndex < 1) status.textContent = '';
    else status.textContent = mapLocations[id]?.[1] || '';
  }

  function createPlaceJournalCard(id) {
    const location = mapLocations[id];
    const button = document.createElement('button');
    button.className = 'journal-place-card';
    button.dataset.location = id;
    button.innerHTML = '<span class="journal-place-marker" aria-hidden="true"></span><span><strong></strong><small></small></span>';
    $('strong', button).textContent = location[0];
    syncLocationPresentation(button, id);
    button.addEventListener('click', () => { openPanel('mapPanel', true); renderMapDetail(id); });
    return button;
  }
  function renderTimeline() {
    const root = $('#journalContent');
    const milestones = timelineRecords.filter(entry => entry.kind === 'milestone');
    root.replaceChildren(...milestones.map(entry => {
      const article = document.createElement('article');
      article.className = 'timeline-entry';
      article.innerHTML = '<button type="button" class="timeline-overview"><span class="timeline-turn"></span><span class="timeline-copy"><strong></strong><p></p></span></button><div class="timeline-detail" hidden><p data-field="summary"></p><p class="timeline-impact"><span></span><span data-field="impact"></span></p></div><button type="button" class="timeline-disclosure" aria-expanded="false"><svg><use href="#i-chevron"></use></svg></button>';
      $('.timeline-impact > span:first-child', article).textContent = t('ui.followup', '后续');
      $('.timeline-disclosure', article).setAttribute('aria-label', t('ui.expandSummary', '展开节点摘要'));

      $('.timeline-turn', article).textContent = formatTurn(entry.turn);
      $('.timeline-copy strong', article).textContent = entry.title;
      setNarrativeText($('.timeline-copy p', article), entry.preview);
      setNarrativeText($('[data-field="summary"]', article), entry.summary);
      setNarrativeText($('[data-field="impact"]', article), entry.impact);

      const detail = $('.timeline-detail', article);
      const disclosure = $('.timeline-disclosure', article);
      const toggle = () => {
        const open = article.classList.toggle('is-open');
        detail.hidden = !open;
        disclosure.setAttribute('aria-expanded', String(open));
        disclosure.setAttribute('aria-label', open ? t('ui.collapseSummary', '收起节点摘要') : t('ui.expandSummary', '展开节点摘要'));
      };
      $('.timeline-overview', article).addEventListener('click', toggle);
      disclosure.addEventListener('click', toggle);
      return article;
    }));
  }
  function renderQuestDetail() {
    if (!quest.accepted) return showQuestAcquisition();
    $('#detailSheetKicker').textContent = quest.source;
    $('#detailSheetTitle').textContent = quest.title;
    $('#detailSheetBody').innerHTML = '<section class="detail-summary"><p></p></section><ol class="quest-steps"></ol>';
    $('.detail-summary p', detailSheet).textContent = quest.description;
    appendQuestSteps($('.quest-steps', detailSheet));
    detailSheet.hidden = false;
    document.body.classList.add('detail-open');
  }
  function renderJournalTab(tab = 'quests') {
    activeJournalTab = tab;
    $$('[data-tabs="journal"] button').forEach(button => button.classList.toggle('active', button.dataset.tab === tab));
    const root = $('#journalContent');
    root.className = tab === 'timeline' ? 'quest-list timeline-list' : 'quest-list';

    if (tab === 'timeline') {
      renderJournalSummary(t('journal.milestones', '重大节点'), t('journal.milestonesCopy', '仅记录影响任务、人物或地点的重大变化；收起时是一句话，展开后是几句话摘要。'));
      return renderTimeline();
    }

    if (tab === 'quests') {
      renderJournalSummary(t('journal.questArchive', '任务档案'), t('journal.questArchiveCopy', '接受、暂缓和完成的委托都会保留在这里。'));
      if (quest.status === 'locked') {
        root.innerHTML = '<div class="empty-state"></div>';
        $('.empty-state', root).textContent = t('journal.noQuest', '当前还没有出现可记录的委托。');
      } else if (quest.status === 'offered' || quest.status === 'deferred') {
        const card = createQuestJournalCard(true);
        card.addEventListener('click', showQuestAcquisition);
        root.replaceChildren(card);
      } else {
        const card = createQuestJournalCard();
        card.addEventListener('click', renderQuestDetail);
        root.replaceChildren(card);
      }
      return;
    }

    if (tab === 'people') {
      renderJournalSummary(t('journal.peopleArchive', '人物档案'), t('journal.peopleArchiveCopy', '选择人物查看完整角色卡。'));
      root.replaceChildren(...Object.keys(characters).filter(id => knownCharacterIds.has(id)).map(createPersonJournalCard));
      return;
    }

    const ids = currentScriptIndex >= 1 ? ['bathhouse','southgate','slaughterhouse'] : ['bathhouse','southgate'];
    renderJournalSummary(t('journal.placeRecords', '地点记录'), t('journal.placeRecordsCopy', '已知地点会随调查推进更新，点击后在地图抽屉中查看。'));
    root.replaceChildren(...ids.map(createPlaceJournalCard));
  }

  function renderMapDetail(id = currentLocationId) {
    const location = mapLocations[id] || mapLocations.bathhouse;
    const mapDetail = $('#mapDetail');
    selectedMapLocationId = id;
    mapDetail.className = 'map-detail';
    mapDetail.innerHTML = '<span class="section-kicker"></span><h3></h3><p></p>';
    $('.section-kicker', mapDetail).textContent = id === currentLocationId ? t('ui.currentLocation', '当前位置') : location[1];
    $('h3', mapDetail).textContent = location[0];
    $('p', mapDetail).textContent = location[2];
    mapDetail.onclick = () => openLocationDetail(id);
    if (id !== currentLocationId) {
      const button = document.createElement('button');
      button.className = 'map-travel-button';
      button.textContent = t('ui.travel', '旅行');
      button.addEventListener('click', event => {
        event.stopPropagation();
        showTravelConfirm(id);
      });
      mapDetail.classList.add('can-travel');
      mapDetail.append(button);
    }
    $$('.map-node').forEach(node => node.classList.toggle('selected', node.dataset.location === id));
  }

  function openLocationDetail(id) {
    const location = mapLocations[id] || mapLocations.bathhouse;
    $('#detailSheetKicker').textContent = id === currentLocationId ? t('ui.currentLocation', '当前位置') : location[1];
    $('#detailSheetTitle').textContent = location[0];
    $('#detailSheetBody').innerHTML = '<section class="detail-summary map-location-summary"><p></p></section><div class="detail-sheet-actions"></div>';
    $('.detail-summary p', detailSheet).textContent = location[2];
    if (id !== currentLocationId) {
      const button = document.createElement('button');
      button.className = 'detail-primary-action';
      button.textContent = t('ui.goTo', '前往{name}').replace('{name}', location[0]);
      button.addEventListener('click', () => {
        closeDetailSheet();
        showTravelConfirm(id);
      });
      $('.detail-sheet-actions', detailSheet).append(button);
    }
    detailSheet.hidden = false;
    document.body.classList.add('detail-open');
  }

  function getActiveQuestLocationId() {
    if (quest.status !== 'active') return null;
    return currentScriptIndex === 0 ? 'southgate' : 'slaughterhouse';
  }

  function syncMapNodeStates() {
    const activeQuestLocationId = getActiveQuestLocationId();
    $$('.map-node, .journal-place-card').forEach(node => {
      syncLocationPresentation(node, node.dataset.location, activeQuestLocationId);
    });
  }

  function showTravelConfirm(id) {
    const location = mapLocations[id];
    pendingTravelLocationId = id;
    const mapDetail = $('#mapDetail');
    mapDetail.className = 'map-detail is-travel-confirm';
    mapDetail.onclick = null;
    mapDetail.innerHTML = '<span class="section-kicker"></span><div class="map-confirm-copy"><h3></h3><p></p></div><div class="map-confirm-actions"><button type="button" data-map-cancel></button><button type="button" data-map-confirm></button></div>';
    $('.section-kicker', mapDetail).textContent = t('ui.travelConfirm', '旅行确认');
    $('[data-map-cancel]', mapDetail).textContent = t('ui.cancel', '取消');
    $('[data-map-confirm]', mapDetail).textContent = t('ui.confirmTravel', '确认旅行');
    $('h3', mapDetail).textContent = t('ui.goTo', '前往{name}').replace('{name}', location[0]);
    $('p', mapDetail).textContent = t('ui.confirmLeave', '确认离开当前位置并前往{name}？').replace('{name}', location[0]);
    $('[data-map-cancel]', mapDetail).addEventListener('click', event => {
      event.stopPropagation();
      hideTravelConfirm();
    });
    $('[data-map-confirm]', mapDetail).addEventListener('click', event => {
      event.stopPropagation();
      confirmTravel();
    });
  }

  function hideTravelConfirm() {
    const selected = selectedMapLocationId;
    pendingTravelLocationId = null;
    if ($('#mapDetail').classList.contains('is-travel-confirm')) renderMapDetail(selected);
  }

  function confirmTravel() {
    if (!pendingTravelLocationId) return;
    const id = pendingTravelLocationId;
    currentLocationId = id;
    pendingTravelLocationId = null;
    if (id === 'southgate') activeSceneCastIds = scriptedTurns[0].sceneCast;
    else if (id === 'slaughterhouse') activeSceneCastIds = currentScriptIndex >= 2
      ? scriptedTurns[2].sceneCast
      : scriptedTurns[1].sceneCast;
    else if (id === 'bathhouse') activeSceneCastIds = currentScriptIndex >= 4
      ? scriptedTurns[3].sceneCast
      : sceneCastByStage[0];
    discoverCharacters(activeSceneCastIds);
    closeDetailSheet();
    syncMapNodeStates();
    renderSceneCast();
    renderMapDetail(id);
    $('#sceneName').textContent = mapLocations[id][0];
    toast(t('ui.arrived', '已抵达{name}').replace('{name}', mapLocations[id][0]), t('ui.travel', '旅行'));
  }

  function updateMapTransform() {
    mapCanvas.style.setProperty('--map-scale', mapScale);
    mapCanvas.style.setProperty('--map-pan-x', mapPanX + 'px');
    mapCanvas.style.setProperty('--map-pan-y', mapPanY + 'px');
  }

  function setMapScale(nextScale) {
    mapScale = Math.min(1.9, Math.max(.82, Number(nextScale.toFixed(2))));
    updateMapTransform();
  }

  function handleMapWheel(event) {
    event.preventDefault();
    setMapScale(mapScale + (event.deltaY < 0 ? .11 : -.11));
  }

  function beginMapDrag(event) {
    if (event.button !== 0 || event.target.closest('.map-node, .map-zoom-hint')) return;
    mapDrag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, panX: mapPanX, panY: mapPanY };
    mapViewport.classList.add('is-dragging');
    mapViewport.setPointerCapture?.(event.pointerId);
  }

  function moveMapDrag(event) {
    if (!mapDrag || event.pointerId !== mapDrag.pointerId) return;
    mapPanX = Math.max(-300, Math.min(300, mapDrag.panX + event.clientX - mapDrag.startX));
    mapPanY = Math.max(-240, Math.min(240, mapDrag.panY + event.clientY - mapDrag.startY));
    updateMapTransform();
  }

  function endMapDrag(event) {
    if (!mapDrag || event.pointerId !== mapDrag.pointerId) return;
    mapViewport.releasePointerCapture?.(event.pointerId);
    mapDrag = null;
    mapViewport.classList.remove('is-dragging');
  }

  function getPanelSide(panel) { return panel?.dataset.panelSide || 'left'; }
  function lockDrawerTransition(side) {
    window.clearTimeout(drawerTransitionTimer);
    document.body.classList.add('drawer-transitioning');
    document.body.dataset.drawerTransitionSide = side;
    drawerTransitionTimer = window.setTimeout(() => {
      document.body.classList.remove('drawer-transitioning');
      delete document.body.dataset.drawerTransitionSide;
    }, side === 'right' ? 520 : 420);
  }

  function updateCharacterTriggers() {
    const profileOpen = $('#characterPanel').classList.contains('is-open');
    $$('.party-member, .scene-npc-card, .journal-person-card[data-character-id]').forEach(card => {
      const active = profileOpen && card.dataset.characterId === activeProfileCharacterId;
      card.classList.toggle('active', active);
      card.setAttribute('aria-pressed', String(active));
    });
  }

  function updatePanelState() {
    const panels = $$('.side-panel.is-open');
    $('#panelScrim').hidden = true;
    document.body.classList.toggle('panel-open', panels.length > 0);
    document.body.classList.remove('modal-open');
    document.body.classList.toggle('drawer-left-open', panels.some(panel => getPanelSide(panel) === 'left'));
    document.body.classList.toggle('drawer-right-open', panels.some(panel => getPanelSide(panel) === 'right'));
    updateCharacterTriggers();
  }
  function closePanels(side) {
    let changedSide = side;
    $$('.side-panel.is-open').forEach(panel => {
      if (!side || getPanelSide(panel) === side) {
        changedSide ||= getPanelSide(panel);
        panel.classList.remove('is-open');
        panel.setAttribute('aria-hidden','true');
      }
    });
    updatePanelState();
    if (!$('#characterPanel').classList.contains('is-open')) characterReturnToJournal = false;
    if (!$('#mapPanel').classList.contains('is-open')) hideTravelConfirm();
    if (changedSide) lockDrawerTransition(changedSide);
  }
  function openPanel(id, force) {
    const panel = document.getElementById(id);
    const side = getPanelSide(panel);
    if (panel.classList.contains('is-open') && !force) return closePanels(side);
    $$('.side-panel.is-open').forEach(open => {
      if (getPanelSide(open) === side && open !== panel) {
        open.classList.remove('is-open');
        open.setAttribute('aria-hidden','true');
      }
    });
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden','false');
    updatePanelState();
    lockDrawerTransition(side);
  }

  function renderSettingsTab(tab) {
    $$('[data-settings-tab]').forEach(button => {
      const active = button.dataset.settingsTab === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    $$('[data-settings-page]').forEach(page => {
      const active = page.dataset.settingsPage === tab;
      page.classList.toggle('active', active);
      page.hidden = !active;
    });
    if (tab === 'tools') renderSessionTools();
  }

  function openSettings() {
    settingsLayer.hidden = false;
    settingsPanel.setAttribute('aria-hidden', 'false');
    $('#openSettings').setAttribute('aria-expanded', 'true');
    document.body.classList.add('settings-open');
    renderSettingsTab('game');
    renderSessionTools();
    $('#settingsTabGame').focus();
  }

  function closeSettings() {
    settingsLayer.hidden = true;
    settingsPanel.setAttribute('aria-hidden', 'true');
    $('#openSettings').setAttribute('aria-expanded', 'false');
    document.body.classList.remove('settings-open');
    $('#openSettings').focus();
  }

  function readPreferences() {
    try { return JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || '{}'); }
    catch { return {}; }
  }

  function savePreferences() {
    const preferences = {
      uiLocale,
      autoplay,
      gameMode: $('#gameModeSetting')?.value || 'balanced',
      difficulty: $('#difficultySetting')?.value || 'standard',
      rulingStyle: $('#rulingStyleSetting')?.value || 'balanced',
      readingUnitsOffset: $('#readingUnitsSetting')?.value || '0',
      autoSettlement: $('#autoSettlementSetting')?.checked ?? true,
      livingWorld: $('#livingWorldSetting')?.checked ?? true,
      stageDirections: $('#stageDirectionsSetting')?.checked ?? false,
      guidance: $('#guidanceSetting')?.checked ?? true,
      reducedMotion: $('#motionSetting')?.checked ?? false,
      highContrast: $('#contrastSetting')?.checked ?? false,
      fontSize: $('#fontSizeSetting')?.value || '18',
      lineHeight: $('#lineHeightSetting')?.value || '1.75',
      measure: $('#measureSetting')?.value || '820',
      lastCheckpointAt
    };
    try { localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(preferences)); }
    catch { /* Local storage can be unavailable in private or embedded contexts. */ }
  }

  function restorePreferences() {
    const preferences = readPreferences();
    uiLocale = preferences.uiLocale === 'en' ? 'en' : 'zh-CN';
    autoplay = preferences.autoplay ?? false;
    lastCheckpointAt = preferences.lastCheckpointAt || '';
    $('#autoplaySetting').checked = autoplay;
    $('#gameModeSetting').value = preferences.gameMode || 'balanced';
    $('#difficultySetting').value = preferences.difficulty || 'standard';
    $('#rulingStyleSetting').value = preferences.rulingStyle || 'balanced';
    const legacyReadingUnitOffsets = { concise: '-2', standard: '0', detailed: '2' };
    $('#readingUnitsSetting').value = preferences.readingUnitsOffset ?? legacyReadingUnitOffsets[preferences.narrativeLength] ?? '0';
    $('#autoSettlementSetting').checked = preferences.autoSettlement ?? true;
    $('#livingWorldSetting').checked = preferences.livingWorld ?? true;
    $('#stageDirectionsSetting').checked = preferences.stageDirections ?? false;
    $('#guidanceSetting').checked = preferences.guidance ?? true;
    $('#motionSetting').checked = preferences.reducedMotion ?? false;
    $('#contrastSetting').checked = preferences.highContrast ?? false;
    $('#fontSizeSetting').value = preferences.fontSize || '18';
    $('#lineHeightSetting').value = preferences.lineHeight || '1.75';
    $('#measureSetting').value = preferences.measure || '820';
    document.body.classList.toggle('hide-guidance', !$('#guidanceSetting').checked);
    document.body.classList.toggle('hide-stage-directions', !$('#stageDirectionsSetting').checked);
    document.body.classList.toggle('reduced-motion', $('#motionSetting').checked);
    document.body.classList.toggle('high-contrast', $('#contrastSetting').checked);
    applyUiLanguage(uiLocale, { persist: false, refresh: false });
  }

  function checkpointLabel() {
    if (!lastCheckpointAt) return t('settings.notCreated', '尚未创建');
    return new Intl.DateTimeFormat(uiLocale === 'en' ? 'en' : 'zh-CN', { hour: '2-digit', minute: '2-digit' }).format(new Date(lastCheckpointAt));
  }

  function renderSessionTools() {
    $('#settingsSessionTurn').textContent = formatTurn(currentScriptIndex + 1);
    $('#settingsSessionLocation').textContent = $('#sceneName').textContent;
    $('#settingsSessionObjective').textContent = $('#activeObjectiveTitle').textContent;
    $('#settingsSessionCheckpoint').textContent = checkpointLabel();
  }

  function createCheckpoint() {
    lastCheckpointAt = new Date().toISOString();
    savePreferences();
    renderSessionTools();
    toast(t('toast.checkpoint', '检查点已创建'), t('toast.saved', '已保存'));
  }

  async function copySessionSummary() {
    const summary = [
      t('settings.turn', '当前回合') + '：' + $('#settingsSessionTurn').textContent,
      t('settings.location', '当前位置') + '：' + $('#settingsSessionLocation').textContent,
      t('settings.objective', '追踪目标') + '：' + $('#settingsSessionObjective').textContent,
      t('settings.checkpoint', '最近检查点') + '：' + $('#settingsSessionCheckpoint').textContent,
      'Version: v0.5.0'
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      toast(t('toast.summaryCopied', '会话摘要已复制'), t('toast.sessionTools', '会话工具'));
    } catch {
      toast(t('toast.copyFailed', '无法复制会话摘要'), t('toast.sessionTools', '会话工具'));
    }
  }

  function bindRange(inputId, outputId, property, format) {
    const input = $('#' + inputId);
    const output = $('#' + outputId);
    const reset = $('[data-range-reset="' + inputId + '"]');
    const update = ({ persist = true } = {}) => {
      const rendered = format(input.value);
      if (property && rendered.css !== undefined) document.documentElement.style.setProperty(property, rendered.css);
      output.value = rendered.label;
      output.textContent = rendered.label;
      if (persist) savePreferences();
    };
    input.addEventListener('input', () => update());
    reset?.addEventListener('click', () => {
      input.value = input.dataset.defaultValue || input.defaultValue;
      update();
      input.focus();
    });
    rangeRefreshers.push(update);
    update({ persist: false });
  }

  dialogueLayer.addEventListener('click', event => { if (!event.target.closest('#dialogueNext')) advanceDialogue(); });
  $('#dialogueNext').addEventListener('click', event => { event.stopPropagation(); skipDialogueQueue(); });
  $('#acceptQuest').addEventListener('click', acceptQuest);
  $('#declineQuest').addEventListener('click', deferQuest);
  $$('[data-panel]').forEach(button => button.addEventListener('click', () => openPanel(button.dataset.panel)));
  $$('.side-panel .close-panel').forEach(button => button.addEventListener('click', () => {
    const panel = button.closest('.side-panel');
    if (panel.id === 'characterPanel') closeCharacterProfile();
    else closePanels(getPanelSide(panel));
  }));
  $('#panelScrim').addEventListener('click', () => closePanels());
  $$('[data-tabs="character"] button').forEach(button => button.addEventListener('click', () => renderCharacterTab(button.dataset.tab)));
  $$('[data-tabs="journal"] button').forEach(button => button.addEventListener('click', () => renderJournalTab(button.dataset.tab)));
  $$('.party-member').forEach(card => card.addEventListener('click', event => {
    event.stopPropagation();
    openCharacterProfile(card.dataset.characterId);
  }));
  storyStage.addEventListener('click', event => {
    if (!settingsLayer.hidden) return;
    const drawerOpen = document.body.classList.contains('drawer-left-open')
      || document.body.classList.contains('drawer-right-open');
    const interactiveTarget = event.target.closest('button, a, input, textarea, summary, details, [role="button"]');
    if (drawerOpen && !interactiveTarget) closePanels();
  });
  $$('[data-sheet]').forEach(button => button.addEventListener('click', () => openQuickSheet(button.dataset.sheet, 'cyrus')));
  $$('[data-close-sheet]').forEach(button => button.addEventListener('click', closeQuickSheet));
  $$('[data-close-detail]').forEach(button => button.addEventListener('click', closeDetailSheet));
  $('#openActiveQuest').addEventListener('click', () => {
    if (quest.status === 'active' || quest.status === 'completed') renderQuestDetail();
  });
  $$('.map-node').forEach(node => node.addEventListener('click', () => renderMapDetail(node.dataset.location)));
  mapViewport.addEventListener('wheel', handleMapWheel, { passive: false });
  mapViewport.addEventListener('pointerdown', beginMapDrag);
  mapViewport.addEventListener('pointermove', moveMapDrag);
  mapViewport.addEventListener('pointerup', endMapDrag);
  mapViewport.addEventListener('pointercancel', endMapDrag);
  $('#quickSave').addEventListener('click', createCheckpoint);
  $('#openSettings').addEventListener('click', event => {
    event.stopPropagation();
    if (settingsLayer.hidden) openSettings();
    else closeSettings();
  });
  $$('[data-close-settings]').forEach(node => node.addEventListener('click', event => {
    event.stopPropagation();
    closeSettings();
  }));
  $$('[data-settings-tab]').forEach(button => {
    button.addEventListener('click', () => renderSettingsTab(button.dataset.settingsTab));
    button.addEventListener('keydown', event => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const tabs = $$('[data-settings-tab]');
      const current = tabs.indexOf(button);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[next].focus();
      renderSettingsTab(tabs[next].dataset.settingsTab);
    });
  });
  $$('[data-ui-language]').forEach(button => button.addEventListener('click', () => applyUiLanguage(button.dataset.uiLanguage)));
  $$('#gameModeSetting, #difficultySetting, #rulingStyleSetting, #autoSettlementSetting, #livingWorldSetting').forEach(control => control.addEventListener('change', savePreferences));
  $('#autoplaySetting').addEventListener('change', event => { autoplay = event.target.checked; resetAutoplay(); savePreferences(); });
  $('#stageDirectionsSetting').addEventListener('change', event => { document.body.classList.toggle('hide-stage-directions', !event.target.checked); savePreferences(); });
  $('#guidanceSetting').addEventListener('change', event => { document.body.classList.toggle('hide-guidance', !event.target.checked); savePreferences(); });
  $('#motionSetting').addEventListener('change', event => { document.body.classList.toggle('reduced-motion', event.target.checked); savePreferences(); });
  $('#contrastSetting').addEventListener('change', event => { document.body.classList.toggle('high-contrast', event.target.checked); savePreferences(); });
  $('#createCheckpointSetting').addEventListener('click', createCheckpoint);
  $('#copySessionSummary').addEventListener('click', copySessionSummary);
  restorePreferences();
  bindRange('readingUnitsSetting', 'readingUnitsValue', null, value => {
    const offset = Number(value);
    const paragraphs = 6 + offset;
    const signedOffset = offset > 0 ? '+' + offset : String(offset);
    return { label: uiLocale === 'en' ? `${signedOffset} · ${paragraphs} paragraphs` : `${signedOffset} · ${paragraphs} 段` };
  });
  bindRange('fontSizeSetting', 'fontSizeValue', '--story-size', value => ({ css: value + 'px', label: value + 'px' }));
  bindRange('lineHeightSetting', 'lineHeightValue', '--story-line-height', value => ({ css: value, label: Number(value).toFixed(2) }));
  bindRange('measureSetting', 'measureValue', '--story-measure', value => ({ css: value + 'px', label: value + 'px' }));
  $('#sendAction').addEventListener('click', () => toast(t('toast.customAction', '自定义动作将在后续版本接入，请使用预设剧情行动'), t('toast.prototype', '原型')));
  $('#actionInput').addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      toast(t('toast.customAction', '自定义动作将在后续版本接入，请使用预设剧情行动'), t('toast.prototype', '原型'));
    }
  });
  document.addEventListener('keydown', event => {
    const typing = ['INPUT','TEXTAREA'].includes(document.activeElement?.tagName);
    if (event.key === 'Escape') {
      if (!questLayer.hidden) hideQuestAcquisition();
      else if (!detailSheet.hidden) closeDetailSheet();
      else if (!quickSheet.hidden) closeQuickSheet();
      else if (!settingsLayer.hidden) closeSettings();
      else if (dialogueLayer.hidden) closePanels();
    }
    if (!typing && event.code === 'Space' && !dialogueLayer.hidden) {
      event.preventDefault();
      advanceDialogue();
    }
  });

  $('.map-node[data-location="slaughterhouse"]').hidden = true;
  syncMapNodeStates();
  renderSceneCast();
  renderPartyVitals();
  updateMapTransform();
  renderCharacterProfile('cyrus');
  renderCharacterTab('overview');
  renderActiveObjective();
  renderJournalTab('quests');
  renderMapDetail('bathhouse');
  renderSuggestions();
  startStory();
})();
