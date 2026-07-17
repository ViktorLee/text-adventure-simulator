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
    'settings.stageDirectionsHint': 'Show lightweight tone and expression cues beside character names', 'settings.characterColors': 'Show character colors',
    'settings.characterColorsHint': 'Use character colors for names in the main story text', 'settings.guidance': 'Show interaction hints',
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
      shortName: '篷车看守', name: '南门篷车看守', aliases: ['守卫', '车厢里的守卫'], initial: '甲', role: '屠宰场看守', partyRole: '敌对人物', color: colors.watcher, portrait: portraits.watcher, vitals: { current: 52, max: 52, status: '伏击' },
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
      shortName: '持斧打手', name: '冷库持斧打手', aliases: ['持斧守卫', '持斧的'], initial: '打', role: '绑匪打手', partyRole: '敌对人物', color: colors.watcher, portrait: portraits.watcher, vitals: { current: 44, max: 44, status: '持斧' },
      quote: '“别让他们出去。”', summary: '负责看守冷库出口的持斧打手。', meters: [['生命','44 / 44',100,'danger']], facts: [['体魄','14'],['敏捷','8'],['意志','9'],['学识','5'],['魅力','6'],['感知','9']], statuses: [], traits: ['敌对','战斧'], abilities: [], items: []
    },
    runner: {
      shortName: '跑腿男孩', name: '跑腿男孩', aliases: ['诺伊', '男孩', '孩子'], initial: '童', role: '人质', partyRole: '场景人物', color: colors.runner, portrait: portraits.runner, vitals: { current: 18, max: 24, status: '被挟持' },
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
    ['瑟兰', colors.seran], ['阿洛', colors.arlo], ['莱娜', colors.lena], ['篷车看守', colors.watcher],
    ['看守乙', colors.watcher], ['主事人', colors.mastermind], ['持斧打手', colors.watcher], ['跑腿男孩', colors.runner]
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

  function getNarrativelyPresentCharacterIds(data, candidateIds = []) {
    const narrativeText = (data.beats || [])
      .flatMap(beat => [beat.speaker, beat.text])
      .filter(Boolean)
      .join('\n');
    const combatCharacterIds = new Set((data.combat?.attacks || [])
      .flatMap(attack => [attack.attacker, attack.target]));
    return [...new Set([...candidateIds, ...combatCharacterIds])].filter(characterId => {
      const profile = characters[characterId];
      if (!profile || !['场景人物', '敌对人物'].includes(profile.partyRole)) return false;
      const mentions = [profile.shortName, profile.name, ...(profile.aliases || [])].filter(Boolean);
      return combatCharacterIds.has(characterId) || mentions.some(mention => narrativeText.includes(mention));
    });
  }

  const quest = {
    status: 'locked', accepted: false, completed: false, source: '艾蕾娜 · 赤灯浴场老板', title: '失踪的黑账册',
    description: '浴场信使阿洛带着记录欠款、抵押物和客人化名的黑账册失联。守夜队暂不立案，艾蕾娜雇你在雨夜封路前找到他，并尽可能把人和账册都带回来。',
    current: '在宵禁前抵达南门货栈', next: '追到旧屠宰场，在人命与证据之间作出选择',
    steps: ['在宵禁前抵达南门货栈', '抵达旧屠宰场', '返回赤灯浴场'],
    revealedSteps: ['在宵禁前抵达南门货栈'], completedSteps: []
  };

  const openingBeats = [
    { text: '灰港的宵禁钟敲过九下，雨仍沿着南城区的屋脊横扫；赤灯浴场送走最后一批客人，伙计们开始卷门口的旧毡垫，水顺着他们的袖口滴在石砖上，大厅里混着皂角、湿木头和热铜管的气味。' },
    { text: '维克托坐在靠墙的小桌旁，面前的炖豆凉透了。他今晚只打算结清酒钱，再问艾蕾娜借一间便宜客房。瑟兰坐在对面修补手套，针脚歪得厉害，却缝得很有耐心。' },
    { text: '柜台后的艾蕾娜又朝门口看了一眼，随即合上收支簿，吩咐伙计留一壶热水，又端着两只干净杯子走过来；她把杯子放在桌上，却仍站在桌边。' },
    { type: 'dialogue', speaker: '艾蕾娜', initial: '艾', color: colors.mira, portrait: portraits.mira, delivery: '眉头微蹙，声音放得很轻', text: '维克托，你今晚还有别的活吗？我有个伙计叫阿洛，负责送各处寄存柜的周账。他从来不会无故迟到，可现在已经晚了两个小时。' },
    { text: '守夜官卡斯帕靠在柜台旁，慢慢褪下浸湿的手套，又低头捋平皮革上的褶皱，神情显得颇为为难。阿洛是成年人，失联的时间又太短；按守夜队的规矩，他最多只能嘱咐南门附近的巡逻多留意货栈。' },
    { type: 'dialogue', speaker: '卡斯帕', initial: '卡', color: colors.lorne, portrait: portraits.lorne, delivery: '语气克制，话说得很慢', text: '我不是说他一定平安。只是现在封街搜人，明天得有人解释为什么。城门半夜关闭，在那之前，我可以让你们用守夜队的侧门。' },
    { text: '艾蕾娜听完，只从围裙口袋里取出一枚刻着红灯的银币，又把一把货栈夜门钥匙放在旁边。银币转了半圈，在桌面上轻轻碰到维克托的指节。' },
    { type: 'dialogue', speaker: '艾蕾娜', initial: '艾', color: colors.mira, portrait: portraits.mira, delivery: '目光没有躲闪，声音仍有些发紧', text: '阿洛带着我的黑账册。那里面记着欠款、抵押物和客人用过的化名。四十金币找人；账册完整带回来，我再加四十。我想要他活着回来，但我不会骗你说账册不重要。' },
    { text: '瑟兰咬断缝线，把手套戴回去，目光从桌上的钥匙移到窗外被雨水抹得模糊的街灯，双手始终放在自己的膝上。' },
    { type: 'dialogue', speaker: '瑟兰', initial: '瑟', color: colors.seran, portrait: portraits.seran, delivery: '语调平静，提醒说得直白', text: '南门不远。现在出发，雨还没把路上的痕迹全冲掉。要接就接，不接也该早点告诉她。' },
    { text: '银币在桌面上停住，钥匙则横在维克托手边；浴场外的雨声盖过了伙计收拾大厅的动静，留给他的只剩一个尚未作出的决定。' }
  ];

  const scriptedTurns = [
    [
      {
        id: 'reach-southgate', action: '接下艾蕾娜的委托，赶往南门货栈', button: '赶往南门货栈',
        beats: [
          { text: '维克托把银币和钥匙收进口袋，艾蕾娜便拉开椅子坐下，在旧菜单背面画出阿洛常走的路线，又圈住南门货栈的卸货棚。卡斯帕写好临时通行条，迎着纸面吹了口气，再把它递给维克托。' },
          { text: '街上的摊棚大多熄了灯，维克托和瑟兰贴着屋檐一路向南；染坊门缝里漫出一股蓝水，两人绕到街道另一侧，越靠近城墙，雨声越显空旷，远处的守城火盆也被风压得只剩一层矮火苗。' },
          { text: '南门货栈的轮廓从雨幕中显出来，正门已经落锁，临街的窗户也没有灯光；维克托和瑟兰停在卸货棚外的矮墙下，先听清周围的动静，再准备进入这片陌生的院落。' }
        ],
        current: '进入南门货栈，确认院内发生了什么', next: '查明阿洛和黑账册的去向', completed: '在宵禁前抵达南门货栈', questStep: '在宵禁前抵达南门货栈',
        sceneLocation: 'southgate', sceneCast: [],
        mapUpdates: { southgate: ['待调查', '靠近城门的货物中转区。正门已经落锁，卸货棚一带仍需进入调查。'] },
        scenePulse: ['南门货栈已经抵达', '雨水覆盖着院墙和棚顶，货栈里没有灯光。下一步将从进入现场开始。'],
        milestone: true, timeline: ['抵达南门', '维克托与瑟兰在宵禁前赶到南门货栈，并停在院外观察动静。', '小队已经抵达任务地点，尚未进入货栈现场。']
      }
    ],
    [
      {
        id: 'enter-southgate', action: '进入南门货栈，查看卸货棚与后巷', button: '进入货栈调查',
        beats: [
          { text: '侧门钥匙在锁芯里涩了两次才转动，锈屑顺着维克托的指节落下。门后没有脚步迎来，只有湿麻绳摩擦桅杆似的吱呀声；他和瑟兰贴着堆满空板车的院墙前进，鞋底压过泡软的木屑，盐、马尿和雨水冲淡的血腥味混在一起。' },
          { text: '卸货棚的门虚掩着，破顶漏下的雨把地面切成一块块晃动的灰光。风掀起门轴上的蓝布，盐箱后随之露出一只沾泥的旧靴和半截僵直的小腿；门槛旁的血已经很淡，仍在一缕一缕流向排水沟。维克托看不见那人的脸，也无法从制服下摆判断身份。' },
          { text: '后巷忽然响起急促的马蹄。维克托回头时，一辆没有点灯的篷车正从货栈阴影里拐出去；披油布的车夫伏在车辕上连抽两鞭，车厢尾帘后还有一道握着短弩的人影。帆布下面猛地鼓起一块，随即传来脚跟踢中车板的闷响。' },
          { type: 'dialogue', speaker: '瑟兰', initial: '瑟', color: colors.seran, portrait: portraits.seran, delivery: '呼吸放缓，语气干脆', text: '棚里的人不会自己走了，车里那个可能还活着。雨正在冲掉两边的痕迹，我们只能先顾一边。维克托，你来定。' },
          { text: '车夫再次扬鞭，篷车的后轮在泥水里横滑了一下，随后咬住石板向巷口加速；卸货棚的门则被穿堂风推得更开，旧靴旁的积水已经染成浅红。两处动静一远一近，把院子里的寂静同时撕开，选择必须在下一次车轮转过街角前作出。' }
        ],
        current: '决定先检查卸货棚，还是追赶可疑马车', next: '查明阿洛和黑账册的去向', completed: '进入货栈并发现两处同时发生的异常',
        sceneCast: ['arlo'],
        mapUpdates: { southgate: ['待调查', '卸货棚里有人倒地，一辆未点灯的篷车刚从后巷驶离。'] },
        scenePulse: ['雨正在抹掉货栈留下的痕迹', '卸货棚与可疑篷车同时出现异常。维克托必须先追查其中一边。'],
        milestone: true, timeline: ['货栈里的异常', '维克托与瑟兰进入南门货栈，同时发现卸货棚中的倒地者和一辆正在离开的可疑篷车。', '两条线索同时出现，维克托必须决定先查哪一边。']
      }
    ],
    [
      {
        id: 'inspect-scene', action: '先检查南门货栈，弄清阿洛遭遇了什么', button: '检查货栈现场', flags: ['evidence'],
        beats: [
          { text: '篷车的轮声被雨幕吞没后，货栈重新安静下来。维克托推开卸货棚，潮湿的冷气裹着盐末扑到脸上；盐箱后的人侧卧在一摊被冲开的血水里，手指蜷在胸前，像临死前还护着衣襟里的东西。' },
          { text: '维克托绕过木箱，看见死者围巾下熟悉的窄脸和耳后那块旧烫伤，又在湿透的制服内侧摸到赤灯浴场的铜牌。直到这时，盐箱后的尸体才有了名字：阿洛。雨水从他的发梢滴进睁着的眼睛，瞳孔已经没有任何反应。' },
          { text: '瑟兰在尸体旁蹲下，没有立刻碰伤口；她先看过阿洛僵硬的手指和袖口，才用两指托起下颌。喉间的切口窄而深，衣袖上没有格挡留下的破口，掌心也只有搬货磨出的旧茧——凶手从近处动手，阿洛甚至没来得及抬手。' },
          { text: '棚门外的雨仍在改写现场。篷车留下的两道车辙向西延伸，一串赤脚印在车辙旁断断续续；更靠墙的位置压着半枚新鲜鞋印，鞋跟沾有屠宰场常用的黑色炉灰。木箱和钱袋都没被翻过，来人只带走了账册与活口。' },
          { text: '维克托从阿洛的衣袋查到靴底。左脚鞋垫的针脚比另一只新，他割开夹层，半张染血账页便贴着皮革滑出来；纸上的三个化名被水晕开，角落里的旧屠宰场收货印却仍完整。' },
          { type: 'dialogue', speaker: '瑟兰', initial: '瑟', color: colors.seran, portrait: portraits.seran, delivery: '压低声音，判断没有迟疑', text: '他知道自己会被搜，所以先藏下这一页。车往西走，赤脚的人也被带去了那边。我们拿到了方向，但他们已经多出几分钟准备。' },
          { text: '维克托合上阿洛的眼睛，把账页折进油布；瑟兰起身时，膝盖在血水里留下一个很快又被雨填满的印子。棚外的车辙正逐寸变浅，远处旧屠宰场的烟囱则在低云下吐出一缕几乎看不见的黑烟。' }
        ],
        current: '抵达旧屠宰场', next: '让今晚留下足以承担后果的结局', completed: '查明阿洛遇害经过并取得半张账页',
        sceneLocation: 'southgate', sceneCast: ['arlo'],
        revealLocation: 'slaughterhouse', mapUpdates: { southgate: ['已调查'], slaughterhouse: ['可调查地点', '停业多年的肉类加工场。阿洛藏起的账页、车辙与赤脚痕迹都指向这里。'] },
        scenePulse: ['阿洛留下了最后一份证据', '南门货栈的雨水正在冲掉现场。你保住了半张账页，也让绑匪多出了几分钟。'],
        milestone: true, timeline: ['雨棚下的遗证', '维克托检查了阿洛的尸体与卸货棚，在靴底夹层中找到半张染血账页。绑匪前往旧屠宰场，并带走了另一名活人。', '你获得关键证据，但绑匪也因此取得了更多准备时间。']
      },
      {
        id: 'chase-cart', action: '放弃细查现场，立刻追赶驶离南门的可疑篷车', button: '追可疑马车', flags: ['ally'],
        beats: [
          { text: '维克托从棚门前转身追进后巷。篷车还没跑稳，披油布的车夫站在车辕上催马，隔几步便惊慌地回头；尾帘被颠簸掀起，车厢里那个蒙着灰巾的篷车看守已经把短弩抵上肩窝。瑟兰从另一条窄巷抄向前方，一路喝令收棚的伙计贴墙避让。' },
          { text: '维克托抓住车尾绳索，鞋底在湿石板上拖出两道水痕。篷车看守等他踩上踏板才扣动弩机，弩矢擦开左臂的皮甲，在上臂犁出一道灼热的血口；维克托肩膀一沉，仍借车身摇摆撞进帘内，让第二支箭卡在尚未拉满的弓槽里。' },
          { text: '狭窄的车厢容不下长兵器。篷车看守丢开短弩，拔刀朝维克托腹侧连刺，刀尖被剑格磕在木壁上，刮下一片湿木屑；维克托扭住他的手腕，用护手砸碎鼻梁，随即把剑锋从下颌送进颅底。男人的膝盖先撞上车板，手指又徒劳地抓了两下帘布，最后随着弩机一起瘫倒，再没有呼吸。' },
          { text: '尸体撞翻脚边的铁钩，声响传到车辕。车夫回头看见垂在尾帘外的血手，立刻丢掉缰绳跳向路边；他在泥水里滚了一圈，爬起来钻进两栋仓房之间。失去控制的马拖着篷车撞上路桩，车轮离地空转，整面帆布车厢侧翻进排水沟。' },
          { text: '瑟兰赶到时先按住受惊的马，随后俯身探过篷车看守的颈侧，摇头确认死亡。车厢深处传来被压住的喘息，她割开绷紧的帆布，从断裂的横木下拖出一个赤脚女人；女人手腕被麻绳磨烂，嘴角结着血痂，右手却仍死死攥着三把钥匙。' },
          { text: '女人叫莱娜，是赤灯浴场的账房。雨落到她脸上时，她本能地缩了一下，直到看清维克托和瑟兰才松开牙关；钥匙从发白的指节间露出来，碰在石板上发出细碎的响声，翻倒车厢里的另一个死人仍在她身后缓慢滴血。' },
          { type: 'dialogue', speaker: '莱娜', initial: '莱', color: '#c8b2e6', portrait: 'linear-gradient(145deg,#3c304d,#151a20 62%,#0b0e12)', delivery: '气息急促，声音仍在发颤', text: '阿洛已经死了，账册被送去了旧屠宰场。他们还抓了替我们跑腿的孩子。冷库有两道门，我知道钥匙，也知道里面的排水口通到哪儿。' },
          { text: '瑟兰撕下篷车帆布替莱娜裹住肩膀，维克托则用布带扎紧臂上的伤口。受惊的马在路桩旁喷着白气，空车轮越转越慢；车夫逃走的巷口已经没有人影，只有篷车原本朝向的西路一直通往旧屠宰场。' }
        ],
        current: '抵达旧屠宰场', next: '让今晚留下足以承担后果的结局', completed: '追停绑匪马车并救出莱娜',
        sceneLocation: 'southgate', sceneCast: ['lena', 'watcherOne'],
        combat: { attacks: [{ attacker: 'watcherOne', target: 'cyrus', damage: 4 }, { attacker: 'cyrus', target: 'watcherOne', damage: 52 }], statuses: { lena: '获救', cyrus: '擦伤' } },
        revealLocation: 'slaughterhouse', mapUpdates: { southgate: ['已调查'], slaughterhouse: ['可调查地点', '停业多年的肉类加工场。获救的莱娜确认黑账册和一名跑腿男孩都被带进冷库。'] },
        scenePulse: ['你从马车里抢回了一个活人', '莱娜获救并交出冷库钥匙。阿洛的现场没有得到检查，黑账册仍是唯一完整证据。'],
        milestone: true, timeline: ['雨中的追车', '维克托放弃检查货栈，追停了驶向旧屠宰场的篷车并救出账房莱娜。她带回一串冷库钥匙，也确认阿洛已经遇害。', '你救下一名知情人，但没有取得黑账册之外的书面证据。']
      }
    ],
    [
      {
        id: 'travel-with-evidence', requires: 'evidence', action: '带着染血账页赶往旧屠宰场', button: '赶往旧屠宰场',
        beats: [
          { text: '维克托用油布包好那半张账页。瑟兰在货栈门口留下守夜队能看懂的记号，提醒巡逻保护阿洛的尸体。两人重新踏进雨里，篷车留下的车辙正被积水一点点漫平。' },
          { text: '旧屠宰场离城墙不到一刻钟。它停业多年，烟囱却冒着一缕很淡的烟；正门内侧偶尔掠过人影，侧门也新换了锁。维克托和瑟兰伏在街对面的废料棚后，确认自己已经抵达目标所在的院墙外。' }
        ],
        current: '设法潜入旧屠宰场，确认人质与账册的位置', next: '在冷库中作出最终选择', completed: '循着车辙抵达旧屠宰场', questStep: '抵达旧屠宰场',
        sceneLocation: 'slaughterhouse', sceneCast: [],
        mapUpdates: { slaughterhouse: ['待调查', '停业多年的肉类加工场。烟囱仍在冒烟，院门内有人活动。'] },
        scenePulse: ['旧屠宰场已经抵达', '小队停在院墙外，尚未进入绑匪控制的建筑。下一步将从潜入开始。'],
        milestone: true, timeline: ['屠宰场外', '维克托与瑟兰带着阿洛留下的半张账页抵达旧屠宰场，并在院墙外观察守卫。', '小队已经抵达目标地点，冷库内的局势仍待确认。']
      },
      {
        id: 'travel-with-ally', requires: 'ally', action: '带着获救的莱娜赶往旧屠宰场', button: '赶往旧屠宰场',
        beats: [
          { text: '瑟兰劝莱娜留在货栈，等待守夜队接应。莱娜摇头拒绝，借来一件过大的旧斗篷，把磨破的手腕重新包紧，又从那串钥匙里挑出三把挂在腰带上。' },
          { type: 'dialogue', speaker: '莱娜', initial: '莱', color: '#c8b2e6', portrait: 'linear-gradient(145deg,#3c304d,#151a20 62%,#0b0e12)', delivery: '气息还乱着，话却说得清楚', text: '那个孩子叫诺伊，替我送过半年账。我没法坐在这里等消息。让我带路；到了冷库，我只管开门，把他带出来。' },
          { text: '莱娜领着两人穿过西边的窄巷，旧屠宰场很快出现在雨幕尽头；她在一排废弃猪圈后找到藏住侧门的矮墙，随后停下脚步，把可能对应外锁的三把钥匙逐一分开。' }
        ],
        current: '借助莱娜的钥匙潜入旧屠宰场', next: '在冷库中作出最终选择', completed: '跟随莱娜抵达旧屠宰场侧门', questStep: '抵达旧屠宰场',
        sceneLocation: 'slaughterhouse', sceneCast: ['lena'],
        mapUpdates: { slaughterhouse: ['待调查', '停业多年的肉类加工场。莱娜确认废弃猪圈后的侧门可以通向冷库。'] },
        scenePulse: ['旧屠宰场已经抵达', '莱娜带回的钥匙可能打开侧门。小队尚未进入建筑，也没有确认冷库内的人员分布。'],
        milestone: true, timeline: ['屠宰场侧门', '维克托、瑟兰与获救的莱娜抵达旧屠宰场，并在废弃猪圈后找到侧门。', '小队已经抵达目标地点，下一步将尝试用钥匙潜入。']
      }
    ],
    [
      {
        id: 'infiltrate-with-evidence', requires: 'evidence', action: '从牲口坡道潜入旧屠宰场，侦察冷库', button: '潜入旧屠宰场',
        beats: [
          { text: '绑匪利用维克托检查货栈的时间钉死了几扇侧窗，却没顾上牲口坡道上方的破口。维克托和瑟兰攀上二层，腐朽木板在掌下渗出冰凉的油水；楼下传来炉膛抽风的低鸣，铁链偶尔擦过柱脚，一个孩子压着哭声急促换气。' },
          { text: '维克托伏到旧账房的缺口边，冷库在脚下完整展开。莱娜和诺伊被锁在接血槽旁的铁柱上，莱娜侧身挡着孩子；焚尸炉前的主事人袖口沾着墨，正一页页翻检黑账册，持斧打手则守在人质身后，斧刃搭在肩上，靴尖随着锁链声不耐烦地敲击地砖。' },
          { text: '炉火把四个人的影子推到墙上。主事人听见屋顶落灰，立即合上账册，把手移向炉门插销；持斧打手也收回敲地的脚，转身检查二层栏杆。莱娜顺着他们的视线抬头，只看见缺口后极轻的一点反光，仍悄悄把诺伊往自己身后拉近。' },
          { type: 'dialogue', speaker: '瑟兰', initial: '瑟', color: colors.seran, portrait: portraits.seran, delivery: '压着嗓音，语气清楚', text: '我拦持斧打手。你一落地，主事人就会看你的方向：靠近人质，他有时间烧账；靠近炉边，打手会先碰到莱娜。阿洛留下的半页还能立案，但救不了柱子旁的人。' },
          { text: '缺口只能容一人跃下。炉膛里的火舔过半开的风门，诺伊的脚镣在铁柱边轻轻发抖；主事人已经用拇指顶住插销，持斧打手也把斧头从肩上放低，冷库里每个人都在等楼板上的第一声断裂。' }
        ],
        current: '决定优先救出人质，还是夺下完整黑账册', next: '承担选择造成的伤亡与证据后果', completed: '潜入旧屠宰场并确认冷库局势',
        sceneCast: ['lena', 'runner', 'mastermind', 'enforcer'],
        mapUpdates: { slaughterhouse: ['冲突地点', '人质与黑账册被分开放在冷库，绑匪已经做好毁掉账册的准备。'] },
        scenePulse: ['冷库里的两样目标无法同时靠近', '人质与黑账册相隔十来步。阿洛藏下的半页让维克托仍有退路，但不会替他作决定。'],
        milestone: true, timeline: ['冷库上方', '维克托与瑟兰潜入旧屠宰场，确认两名人质与黑账册被分开放置。绑匪已经准备随时焚毁账册。', '阿洛的遗证保留了退路，冷库中的优先选择仍将决定人员伤亡。']
      },
      {
        id: 'infiltrate-with-ally', requires: 'ally', action: '让莱娜打开侧门，从排水廊潜入冷库', button: '从侧门潜入',
        beats: [
          { text: '莱娜试到第二把钥匙时，侧门的锁舌在掌下轻轻一跳。门后是一条积着冷水的排水廊，砖缝里长满白霉；三个人只能侧身前进，肩膀不断擦过湿墙，远处炉膛的橙光则沿水面一明一暗地逼近。' },
          { text: '走到最后一个弯角，莱娜忽然停住，用手背捂住诺伊压抑的哭声传来的方向。她的呼吸乱了一瞬，很快又把钥匙按进掌心；瑟兰替她重新勒紧腕上的布条，维克托则伏低身体，从生锈的栅格间观察冷库。' },
          { text: '诺伊被锁在肉钩架下，主事人守着焚尸炉与黑账册，持斧打手来回巡视两者之间的空地。打手每转一次身，斧刃都会擦过挂钩，发出让男孩缩紧肩膀的金属声；排水门就在他身后，门洞窄得只够一个人弯腰钻过。' },
          { type: 'dialogue', speaker: '瑟兰', initial: '瑟', color: colors.seran, portrait: portraits.seran, delivery: '神情专注，语气平稳', text: '莱娜能开脚镣，也认得排水门。我们先护她过去，主事人会烧账；我们先压住炉边，持斧打手就会转向诺伊。门外没人接应，她一旦被堵住，三个人都会困在里面。' },
          { text: '莱娜把最短的钥匙扣进指缝，贴在排水槽后的阴影里；诺伊似乎听见了熟悉的呼吸，慢慢抬起头。主事人把账册放到炉门边缘，持斧打手恰在此时转身，下一次脚步落下便会进入他们藏身的光里。' }
        ],
        current: '决定优先救出诺伊，还是让莱娜开锁并先夺账册', next: '承担选择造成的伤亡与证据后果', completed: '借助莱娜的钥匙潜入旧屠宰场',
        sceneCast: ['lena', 'runner', 'mastermind', 'enforcer'],
        mapUpdates: { slaughterhouse: ['冲突地点', '莱娜已带领小队从排水廊潜入冷库附近。'] },
        scenePulse: ['莱娜让小队多出了一双手', '排水廊提供了未被发现的入口。莱娜能独立开锁，最终行动因此出现同时保住两项目标的可能。'],
        milestone: true, timeline: ['排水廊的钥匙', '获救的莱娜用冷库钥匙带领小队从排水廊潜入旧屠宰场。', '莱娜可以独立开锁，使最终冲突拥有兼顾人质与账册的可能。']
      }
    ],
    [
      {
        id: 'save-with-evidence', requires: 'evidence', action: '在旧屠宰场优先解开人质的锁链', button: '先救人', flags: ['outcome-save-evidence'], completesQuest: true,
        beats: [
          { text: '持斧打手转头查看炉门的一瞬，维克托从楼板缺口跃下，落地便挥剑砍断固定锁链的木柱。莱娜和诺伊随着松脱的铁环摔向接血槽；打手听见木裂声回身横扫，斧刃切进维克托左肩的甲片，冲击把他撞到柱上，温热的血很快沿护臂流进掌心。' },
          { text: '维克托没有退到斧头最有力的距离。他贴住长柄内侧，用剑格锁住打手手腕，膝盖撞向对方腹部；持斧打手弯腰喘气时仍想抽回武器，维克托的剑已经从肋骨下方刺进胸腔。那人靠着斧柄站了片刻，随后连人带斧倒进血槽，喉咙里最后一口气被积水堵成短促的咕噜声。' },
          { text: '尸体倒下后，炉边的主事人才真正动手。他把黑账册推进火里，用铁钩压住翘起的封皮，随后撞开后门逃进雨中；瑟兰追出两步，只看见那道身影越过矮墙，伤者与仍在燃烧的纸页迫使她回到冷库。' },
          { text: '瑟兰拖开锁链，莱娜立刻把诺伊抱到墙边，用身体挡住炉口喷出的热浪。维克托踩灭落在地上的火页，又用剑尖从炉膛边缘挑回几张焦黑残片；阿洛留下的半页拼在旁边时，几处收货印和化名仍能互相对应。' },
          { text: '冷库渐渐只剩炉火、孩子失控的哭声和雨从后门灌进来的响动。持斧打手的尸体横在血槽里，主事人逃走后留下的脚印正被门外泥水冲淡；莱娜与诺伊已经脱离锁链，残存证据也被收进油布，这场营救终于有了可以带离此处的结果。' }
        ],
        current: '返回赤灯浴场', next: '向艾蕾娜汇报任务结果', completed: '救出人质并保住部分证据',
        sceneCast: ['lena', 'runner'], departedCast: ['mastermind'],
        combat: { attacks: [{ attacker: 'enforcer', target: 'cyrus', damage: 9 }, { attacker: 'cyrus', target: 'enforcer', damage: 48 }], statuses: { lena: '获救', runner: '获救', cyrus: '轻伤' } },
        mapUpdates: { slaughterhouse: ['已调查'] }, scenePulse: ['人活了下来，真相只剩一半', '两名人质已经脱离冷库。焦黑残页与阿洛的遗证被收好，主谋仍在逃。'],
        milestone: true, timeline: ['冷库余烬', '维克托优先解救莱娜与跑腿男孩，黑账册大部被焚。阿洛藏下的半页使案件仍能成立，但主谋带着多数买家身份逃入城中。', '营救已经完成，小队仍需返回浴场汇报结果。']
      },
      {
        id: 'seize-with-evidence', requires: 'evidence', action: '在旧屠宰场越过人质，先夺下完整黑账册', button: '先夺账册', flags: ['outcome-seize-evidence'], completesQuest: true,
        beats: [
          { text: '主事人的手刚碰到炉门，维克托便跨过接血槽扑向铁台。那人拔出袖里的短刀迎面刺来，刀锋却被剑格带偏；维克托顺势撞进他怀里，把长剑从肋下送入胸腔。主事人还抓着账册退了半步，血便从嘴角涌出来，身体沿铁台滑坐到地上，短刀落地后再没有被捡起。' },
          { text: '黑账册从死者手中脱落，滑到瑟兰脚边。持斧打手看见炉边已经失守，立刻舍下维克托转向人质；莱娜把诺伊推到铁柱另一侧，自己的锁链却绷在原处，斧刃随即劈开胸前衣料，沉进肋骨。她被冲击钉回柱边，血沿锁环一股股淌下。' },
          { text: '维克托回身时，持斧打手正拔出沾血的斧头准备补第二下。他第一剑架开斧柄，第二剑从颈侧切进，直到刀锋撞上脊骨；打手跪倒在莱娜脚边，手掌在地砖上撑了一次便彻底松开，尸体和斧头一同滑进排水槽。' },
          { text: '瑟兰踢远短刀，先解开诺伊，再跪到莱娜身旁压住伤口。掌下的血很快浸透两层纱布，莱娜的呼吸一阵比一阵浅；维克托握住她冰冷的手腕，只摸到最后几次断续的搏动。' },
          { type: 'dialogue', speaker: '瑟兰', initial: '瑟', color: colors.seran, portrait: portraits.seran, delivery: '下颌绷紧，声音发硬', text: '诺伊还活着。莱娜……已经没了。账册没烧，一页也不少。' },
          { text: '维克托合上莱娜的眼睛，瑟兰则把完整账册和诺伊一起带离铁柱。主事人与持斧打手的尸体分卧在炉边和血槽，炉火仍把三名死者的影子投在墙上；兵器声停了，冷库里的代价却没有随之消失。' }
        ],
        current: '返回赤灯浴场', next: '向艾蕾娜汇报任务结果', completed: '夺回完整账册并承担人质死亡的后果',
        sceneCast: ['lena', 'runner'],
        combat: { attacks: [{ attacker: 'cyrus', target: 'mastermind', damage: 50 }, { attacker: 'enforcer', target: 'lena', damage: 80 }, { attacker: 'cyrus', target: 'enforcer', damage: 48 }], statuses: { runner: '获救' } },
        mapUpdates: { slaughterhouse: ['已调查'] }, scenePulse: ['莱娜死亡，账册完整取回', '诺伊已经获救，完整账册仍由小队保管。莱娜的死亡尚未向艾蕾娜报告。'],
        milestone: true, timeline: ['冷库里的代价', '维克托优先夺回黑账册，跑腿男孩获救，但莱娜被看守杀死。', '账册已经取回，小队仍需把死亡与结果带回浴场。']
      },
      {
        id: 'save-with-ally', requires: 'ally', action: '在旧屠宰场与莱娜配合，优先救下跑腿男孩', button: '先救人', flags: ['outcome-save-ally'], completesQuest: true,
        beats: [
          { text: '维克托推开冷库门，门板撞墙的闷响把所有目光拉向入口。主事人先从炉边扑来，短刀贴着肋甲缝隙划开一道口子；持斧打手紧随其后抡起长柄，逼得维克托横剑后退半步，也替贴着排水槽移动的莱娜挡住了视线。' },
          { text: '持斧打手想越过维克托追向肉钩架，斧柄却被剑格卡在排水槽上方。维克托顺着那股前冲的力道转身，让斧刃砸进石槽，再把剑锋贴着长柄送入胸口；打手两手仍扣在木柄上，身体却一点点失去支撑，最后跪倒在槽边，额头撞上石沿便再没抬起。' },
          { text: '脚镣在另一侧弹开，莱娜抱住诺伊，把孩子推向排水门。主事人见人质脱手，转身抓起黑账册塞进炉膛；封皮迅速卷曲，火舌沿纸页向上窜，冷库里飘起呛人的黑灰。' },
          { text: '瑟兰没有扑向已经烧透的账册。她截在后门前，用窄刃刺穿主事人的上臂，再顺势划开大腿；那人撞倒一排铁桶，拖着伤腿从门缝挤进雨里，沿途留下断续的血点。瑟兰追到屋檐下，看见他翻过矮墙，才退回去接应仍在撤离的人质。' },
          { text: '排水门外，莱娜跪在雨沟里解开诺伊腕上的绳结，孩子冻得牙齿发响，手却紧紧抓住她的斗篷。维克托和瑟兰随后退出冷库，四个人沿积水最浅的墙根撤离；身后的炉火映亮窗缝，持斧打手的尸体仍横在接血槽边。' },
          { text: '众人在院墙外停下时，没人立刻说话。雨把维克托肋侧的血冲成淡红，也把主事人逃走的血迹一点点抹掉；莱娜数过诺伊的手指和呼吸，才把他抱得更紧。黑账册已经化成灰，人质却都能自己离开，这场营救最终停在两条仍有温度的生命上。' }
        ],
        current: '返回赤灯浴场', next: '向艾蕾娜汇报任务结果', completed: '救出所有人质并放弃黑账册',
        sceneCast: ['lena', 'runner'], departedCast: ['mastermind'],
        combat: { attacks: [{ attacker: 'mastermind', target: 'cyrus', damage: 8 }, { attacker: 'cyrus', target: 'enforcer', damage: 48 }, { attacker: 'seran', target: 'mastermind', damage: 18 }], statuses: { lena: '获救', runner: '获救', cyrus: '轻伤' } },
        mapUpdates: { slaughterhouse: ['已调查'] }, scenePulse: ['所有人质都逃出了冷库', '莱娜与男孩已经离开屠宰场，黑账册化为灰烬。任务结果尚未向艾蕾娜报告。'],
        milestone: true, timeline: ['雨沟外的幸存者', '维克托与获救的莱娜配合救下跑腿男孩，放任黑账册被焚。', '所有人质生还，小队仍需返回浴场汇报结果。']
      },
      {
        id: 'seize-with-ally', requires: 'ally', action: '让莱娜负责开锁，自己先夺下完整黑账册', button: '先夺账册', flags: ['outcome-seize-ally'], completesQuest: true,
        beats: [
          { text: '莱娜把排水门钥匙塞进肉钩架底层的缝隙，诺伊只要蹲下就能摸到。她确认过撤退方向，才朝维克托点了一次头；炉火在两人之间明灭，主事人的手始终压在黑账册上，持斧打手则随着莱娜的移动慢慢转过肩膀。' },
          { type: 'dialogue', speaker: '莱娜', initial: '莱', color: '#c8b2e6', portrait: 'linear-gradient(145deg,#3c304d,#151a20 62%,#0b0e12)', delivery: '脸色苍白，语气坚决', text: '你去拿账。我知道哪把钥匙，也知道怎么从排水门带诺伊出去。守住他们的视线，别回头找我。' },
          { text: '维克托冲向铁台，主事人拔刀迎上，刀尖从肋甲边缘带走一条皮肉。维克托借贴身的距离扣住他持刀的手，把手腕撞在炉门上；主事人仍用另一只手去抓账册，维克托便将剑锋送进胸口，推着他撞上铁台。那人挣动几下便垂下头，血沿账册封皮滴到地面。' },
          { text: '持斧打手听见尸体撞台的声音，转身扑向正在开锁的莱娜。瑟兰从侧面撞开斧柄，肩膀几乎贴上对方胸口，随后把窄刃从腋下刺进肺部；打手踉跄着追出两步，吐出的血沫落在莱娜背上，最终倒在排水门槛，再也没有呼吸。' },
          { text: '莱娜从尸体手边拖开诺伊，钥匙连续试过两次才咬住锁舌。排水门开启后，男孩先钻进雨沟，她紧跟在后；维克托把完整账册裹进油布，瑟兰则后退着离开冷库，直到确认两具尸体都没有再次移动。' },
          { text: '四个人在院墙外重新会合。诺伊靠着莱娜发抖，维克托肋侧的伤口仍在渗血，瑟兰的袖口也沾着持斧打手咳出的血；雨声从屠宰场屋顶滚过，冷库里的炉火却渐渐暗下去。人质和账册都已带出，追兵没有再从那扇门后出现。' }
        ],
        current: '返回赤灯浴场', next: '向艾蕾娜汇报任务结果', completed: '与莱娜协作救人并夺回完整账册',
        sceneCast: ['lena', 'runner'],
        combat: { attacks: [{ attacker: 'mastermind', target: 'cyrus', damage: 7 }, { attacker: 'cyrus', target: 'mastermind', damage: 50 }, { attacker: 'seran', target: 'enforcer', damage: 48 }], statuses: { lena: '获救', runner: '获救', cyrus: '擦伤' } },
        mapUpdates: { slaughterhouse: ['已调查'] }, scenePulse: ['早先救下的人改变了结局', '莱娜与男孩生还，完整账册已经取回。人和证据仍需带回浴场。'],
        milestone: true, timeline: ['屠宰场外的两只手', '维克托夺取黑账册时，先前获救的莱娜独立救出跑腿男孩。', '人命与完整证据同时保全，小队仍需返回浴场汇报结果。']
      }
    ],
    [
      {
        id: 'return-save-evidence', requires: 'outcome-save-evidence', action: '带莱娜、诺伊与残存证据返回赤灯浴场', button: '返回赤灯浴场',
        beats: [
          { text: '瑟兰替维克托重新扣紧受损的肩甲，莱娜则把焦黑残页收进油布，牵着仍在发抖的诺伊离开屠宰场；四人沿着天色渐亮的街道向南城区返回，守夜人的巡逻哨声开始在远处接连响起。' },
          { text: '赤灯浴场的红色门灯出现在街角时，雨已经变细。维克托领着众人停在门前，先让莱娜和诺伊靠进屋檐下避雨；任务结果仍留在油布和伤口里，接下来的汇报将从这扇门后开始。' }
        ],
        current: '进入赤灯浴场，向艾蕾娜汇报结果', next: '交代人质、证据与主谋的下落', completed: '带幸存者与残存证据返回赤灯浴场', questStep: '返回赤灯浴场',
        sceneLocation: 'bathhouse', sceneTime: '清晨 · 案件余波', sceneCast: ['lena', 'runner'], relocatedCast: ['lena', 'runner'],
        scenePulse: ['幸存者已经回到浴场门前', '任务已经完成，艾蕾娜尚未听到结果，也尚未支付报酬。']
      },
      {
        id: 'return-seize-evidence', requires: 'outcome-seize-evidence', action: '带诺伊、莱娜的遗体与完整账册返回赤灯浴场', button: '返回赤灯浴场',
        beats: [
          { text: '维克托和瑟兰用屠宰场里找到的干净帆布裹住莱娜的遗体，诺伊抱着完整账册走在两人之间；三人穿过逐渐醒来的街道，谁也没有替即将出口的消息寻找更轻的说法。' },
          { text: '赤灯浴场的门灯仍亮着。维克托把担架停在屋檐下，瑟兰接过诺伊怀里的油布包；门后传来伙计搬动铜壶的声音，关于账册与死亡的汇报还没有开始。' }
        ],
        current: '进入赤灯浴场，向艾蕾娜汇报结果', next: '交代完整账册与莱娜的死亡', completed: '带诺伊、莱娜的遗体与账册返回赤灯浴场', questStep: '返回赤灯浴场',
        sceneLocation: 'bathhouse', sceneTime: '清晨 · 全城搜捕前', sceneCast: ['runner'], relocatedCast: ['lena', 'runner'],
        scenePulse: ['完整账册与死者一同归来', '任务已经完成，艾蕾娜尚未听到结果，也尚未支付报酬。']
      },
      {
        id: 'return-save-ally', requires: 'outcome-save-ally', action: '带莱娜和诺伊返回赤灯浴场', button: '返回赤灯浴场',
        beats: [
          { text: '莱娜把斗篷裹到诺伊肩上，和维克托、瑟兰一同离开屠宰场；男孩走得很慢，却始终没有再停下，四个人沿着雨沟汇入清晨的街道。' },
          { text: '赤灯浴场的门灯穿过薄雨照到众人脚边。莱娜扶着诺伊停在门前，维克托回头确认没有追兵；黑账册已经留在炉灰里，关于幸存者与失去之物的汇报将在门后开始。' }
        ],
        current: '进入赤灯浴场，向艾蕾娜汇报结果', next: '交代幸存者与焚毁的黑账册', completed: '带所有幸存者返回赤灯浴场', questStep: '返回赤灯浴场',
        sceneLocation: 'bathhouse', sceneTime: '清晨 · 幸存者归来', sceneCast: ['lena', 'runner'], relocatedCast: ['lena', 'runner'],
        scenePulse: ['所有幸存者已经回到浴场门前', '任务已经完成，艾蕾娜尚未听到结果，也尚未支付报酬。']
      },
      {
        id: 'return-seize-ally', requires: 'outcome-seize-ally', action: '带莱娜、诺伊与完整账册返回赤灯浴场', button: '返回赤灯浴场',
        beats: [
          { text: '维克托把完整账册裹进油布，莱娜则牵着诺伊离开屠宰场；瑟兰守在队伍最后，四个人穿过渐亮的街巷，雨声也终于从急促变得稀疏。' },
          { text: '赤灯浴场的红色门灯出现在街角。莱娜和诺伊停在屋檐下，维克托把油布包交到瑟兰手中；人和账都已带回，向艾蕾娜说明这一夜的过程仍要留到进门以后。' }
        ],
        current: '进入赤灯浴场，向艾蕾娜汇报结果', next: '交代幸存者与完整账册', completed: '带幸存者与完整账册返回赤灯浴场', questStep: '返回赤灯浴场',
        sceneLocation: 'bathhouse', sceneTime: '清晨 · 搜捕开始前', sceneCast: ['lena', 'runner'], relocatedCast: ['lena', 'runner'],
        scenePulse: ['人和账已经回到浴场门前', '任务已经完成，艾蕾娜尚未听到结果，也尚未支付报酬。']
      }
    ],
    [
      {
        id: 'report-save-evidence', requires: 'outcome-save-evidence', action: '进入赤灯浴场，向艾蕾娜汇报营救与证据结果', button: '汇报任务', ending: true,
        beats: [
          { text: '维克托推门进入浴场，艾蕾娜立刻让伙计带莱娜和诺伊去换干衣服。卡斯帕在柜台上摊开残页，确认这些证据足够立案，却不足以辨认全部买家；守夜人搜到屠宰场后门，只看见一串被雨水冲散的脚印。' },
          { type: 'dialogue', speaker: '艾蕾娜', initial: '艾', color: colors.mira, portrait: portraits.mira, delivery: '疲惫没有掩住宽慰，声音很轻', text: '账可以重做，人死了回不来。六十金币。账册没能完整回来，我扣二十；阿洛留下的那一页，我会让卡斯帕用到该用的地方。' },
          { text: '艾蕾娜把钱袋推过柜台，转身走向仍亮着灯的厨房；莱娜和诺伊裹着毯子坐在炉边，湿衣服挂在铜管旁，正往地砖上滴水。' }
        ],
        current: '', next: '', completed: '向艾蕾娜汇报并领取 60 金币报酬', sceneCast: ['mira', 'lena', 'runner', 'lorne'],
        scenePulse: ['人活了下来，真相只剩一半', '两名人质安全回到浴场。焦黑残页与阿洛的遗证足以立案，主谋仍在逃。'],
        milestone: true, timeline: ['余烬里的名字', '维克托向艾蕾娜交代了营救与残存证据。阿洛藏下的半页使案件仍能成立，但主谋带着多数买家身份逃入城中。', '汇报完成，人质全部获救，案件部分成立。']
      },
      {
        id: 'report-seize-evidence', requires: 'outcome-seize-evidence', action: '进入赤灯浴场，向艾蕾娜交还完整账册并报告莱娜的死亡', button: '汇报任务', ending: true,
        beats: [
          { text: '维克托推门后，伙计先把莱娜抬进客房。卡斯帕翻过账册前几页，立刻召集守夜人；他们抓走六名买家，另外十几户人家连夜逃城。艾蕾娜守在客房门外，直到伙计替莱娜盖上白布，才独自回到柜台。' },
          { type: 'dialogue', speaker: '艾蕾娜', initial: '艾', color: colors.mira, portrait: portraits.mira, delivery: '脸上没有表情，声音冷得平直', text: '八十金币，一枚不少。账上的名字全保住了，莱娜却死在了那里。拿走吧，维克托。' },
          { text: '钱袋落在柜台上，艾蕾娜没有再碰它，只把客房门轻轻合拢；白布遮住了床沿，浴场大厅里再听不见任何人说话。' }
        ],
        current: '', next: '', completed: '交还完整账册、报告莱娜死亡并领取 80 金币报酬', sceneCast: ['mira', 'runner', 'lorne'],
        scenePulse: ['莱娜死亡，账册完整提交', '账册中的名字引发全城搜捕，莱娜的床铺再也不会有人睡。'],
        milestone: true, timeline: ['完整的账', '维克托交还黑账册并报告莱娜的死亡。完整名单引发全城搜捕，艾蕾娜支付报酬后与维克托决裂。', '汇报完成，完整真相得以公开，莱娜为此付出了生命。']
      },
      {
        id: 'report-save-ally', requires: 'outcome-save-ally', action: '进入赤灯浴场，向艾蕾娜汇报所有人质生还与账册焚毁', button: '汇报任务', ending: true,
        beats: [
          { text: '艾蕾娜迎出柜台，先让伙计把莱娜和诺伊带进厨房。卡斯帕听完经过，在主事人沿途留下血迹的位置一一作了记号；冷库只剩持斧打手的尸体，黑账册也已焚毁，守夜队只能追查仍在逃的主事人。莱娜记得几笔欠款，却无法凭记忆还原全部化名，幕后买家暂时不会受到追查。' },
          { type: 'dialogue', speaker: '艾蕾娜', initial: '艾', color: colors.mira, portrait: portraits.mira, delivery: '声音很轻，疲惫里透着宽慰', text: '阿洛死了，账册也没了。但莱娜和孩子坐在我的厨房里喝热汤。四十金币是找人的钱——今晚你带回来的，比我敢指望的多。' },
          { text: '厨房门缝里漫出一线暖光，热汤的气味盖过了众人衣服上的雨腥味；诺伊捧着碗打起瞌睡，莱娜仍守在他身旁。' }
        ],
        current: '', next: '', completed: '报告人质生还与账册焚毁，并领取 40 金币报酬', sceneCast: ['mira', 'lena', 'runner', 'lorne'],
        scenePulse: ['所有人都回来了，秘密也留了下来', '莱娜与男孩安全归来，黑账册化为灰烬。持斧打手死亡，主事人带伤在逃，买家名单无人能够证明。'],
        milestone: true, timeline: ['比纸更重', '维克托向艾蕾娜报告所有人质生还与黑账册焚毁。持斧打手死在冷库，受伤的主事人仍被守夜队追捕，账册背后的买家则保住秘密。', '汇报完成，所有人质生还，黑账册与幕后名单永久消失。']
      },
      {
        id: 'report-seize-ally', requires: 'outcome-seize-ally', action: '进入赤灯浴场，向艾蕾娜交还完整账册并带回所有幸存者', button: '汇报任务', ending: true,
        beats: [
          { text: '维克托把完整账册交给卡斯帕，第一队守夜人随即出发。莱娜和诺伊裹着毯子坐在浴场厨房里；阿洛的位置仍然空着，但那张桌旁没有再添新的空椅子。' },
          { type: 'dialogue', speaker: '艾蕾娜', initial: '艾', color: colors.mira, portrait: portraits.mira, delivery: '眼眶发红，语气郑重', text: '八十金币。人和账都回来了。这不是运气——是因为莱娜先活下来，才有机会把诺伊也带回来。' },
          { text: '艾蕾娜数出最后一枚金币，把钱袋扎紧；窗外的雨逐渐变细，第一队守夜人踏过门前积水，朝名单上的地址分头离去。' }
        ],
        current: '', next: '', completed: '交还完整账册、带回所有幸存者并领取 80 金币报酬', sceneCast: ['mira', 'lena', 'runner', 'lorne'],
        scenePulse: ['早先救下的人改变了结局', '莱娜与男孩生还，完整账册交给守夜队。搜捕已经开始，阿洛留下的空位没有继续增加。'],
        milestone: true, timeline: ['两只手', '维克托交还完整账册，并把莱娜与诺伊一同带回浴场。完整名单交给卡斯帕，搜捕随即开始。', '汇报完成，早先救下莱娜的决定使人命与完整证据同时得以保全。']
      }
    ]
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
  const storyFlags = new Set();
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
    const playerCharacter = Object.values(characters).find(character => character.partyRole === '主控角色') || characters.cyrus;
    const action = document.createElement('div');
    action.className = 'player-action';
    action.innerHTML = '<div class="player-action-copy"><strong></strong><p class="player-action-text"></p></div>';
    $('.player-action-copy strong', action).textContent = `${playerCharacter.shortName}：`;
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
    const active = quest.status === 'active';
    const completed = quest.status === 'completed';
    objective.hidden = !active && !completed;
    if (objective.hidden) return;

    $('#activeObjectiveTitle').textContent = quest.title;
    $('#activeObjectiveCurrentStep').textContent = completed ? '任务完成' : quest.current;
    $('.objective-current', objective).hidden = false;
    objective.dataset.state = completed ? 'completed' : 'active';
    objective.disabled = false;
    objective.setAttribute('aria-disabled', 'false');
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

  function makeLocationSettlementRecord(locationId) {
    const location = mapLocations[locationId];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'turn-settlement-record travel location-settlement-record';
    button.innerHTML = '<b></b><p></p>';
    $('b', button).textContent = '◇ 抵达地点 · ' + location[0];
    $('p', button).textContent = location[2];
    button.addEventListener('click', () => {
      openPanel('mapPanel', true);
      renderMapDetail(locationId);
    });
    return button;
  }

  function collapseSettlements() {
    $$('.turn-settlement.is-open', storyFeed).forEach(section => {
      section.classList.remove('is-open');
      $('.turn-settlement-toggle', section)?.setAttribute('aria-expanded', 'false');
    });
  }

  function appendSettlement(turn, questStep, combat, locationId) {
    if (!questStep && !(combat?.attacks?.length) && !locationId) return;
    const section = document.createElement('section');
    section.className = 'turn-settlement is-open';
    section.innerHTML = '<button type="button" class="turn-settlement-toggle" aria-expanded="true"><span class="turn-settlement-label"></span></button><div class="turn-settlement-body"><div class="turn-settlement-panel"></div></div>';
    $('.turn-settlement-label', section).innerHTML = formatTurn(turn) + ' · ' + t('ui.settlement', '结算') + ' <svg><use href="#i-chevron"></use></svg>';
    const panel = $('.turn-settlement-panel', section);
    if (locationId) panel.append(makeLocationSettlementRecord(locationId));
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
    if (questStep) panel.append(makeSettlementRecord('system', '任务完成 · ' + quest.title, questStep));
    $('.turn-settlement-toggle', section).addEventListener('click', event => {
      const open = section.classList.toggle('is-open');
      event.currentTarget.setAttribute('aria-expanded', String(open));
    });
    storyFeed.append(section);
  }

  function updateSceneSurface(data) {
    if (data.scenePulse) {
      $('#ambientPulseTitle').textContent = data.scenePulse[0];
      $('#ambientPulseText').textContent = data.scenePulse[1];
    }
    if (data.revealLocation) {
      const node = $('.map-node[data-location="' + data.revealLocation + '"]');
      if (node) {
        node.hidden = false;
        $('small', node).textContent = '';
      }
    }
    Object.entries(data.mapUpdates || {}).forEach(([locationId, update]) => {
      if (!mapLocations[locationId]) return;
      if (update[0]) mapLocations[locationId][1] = update[0];
      if (update[1]) mapLocations[locationId][2] = update[1];
    });
    syncMapNodeStates();
    renderSceneCast();
    renderPartyVitals();
    if ($('#characterPanel').classList.contains('is-open')) renderCharacterProfile(activeProfileCharacterId);
    if ($('#mapPanel').classList.contains('is-open') && !$('#mapDetail').classList.contains('is-travel-confirm')) {
      renderMapDetail(currentLocationId);
    }
    if (data.sceneTime) $('#sceneTime').textContent = data.sceneTime;
  }

  function finishScriptedTurn(data, turn) {
    (data.flags || []).forEach(flag => storyFlags.add(flag));
    if (data.questStep && !quest.completedSteps.includes(data.questStep)) quest.completedSteps.push(data.questStep);
    if (data.questStep && !quest.revealedSteps.includes(data.questStep)) quest.revealedSteps.push(data.questStep);
    if (data.revealLocation === 'slaughterhouse' && !quest.revealedSteps.includes('抵达旧屠宰场')) quest.revealedSteps.push('抵达旧屠宰场');
    if (data.current?.includes('返回赤灯浴场') && !quest.revealedSteps.includes('返回赤灯浴场')) quest.revealedSteps.push('返回赤灯浴场');
    quest.current = data.current;
    quest.next = data.next;
    if (data.completesQuest || data.ending) {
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
    const previousLocationId = currentLocationId;
    const arrivalLocationId = data.sceneLocation && data.sceneLocation !== currentLocationId
      ? data.sceneLocation
      : null;
    const relocatedCastIds = data.relocatedCast || [];
    if (arrivalLocationId && relocatedCastIds.length) {
      sceneCastByLocation[previousLocationId] = (sceneCastByLocation[previousLocationId] || [])
        .filter(characterId => !relocatedCastIds.includes(characterId));
    }
    if (data.sceneLocation) currentLocationId = data.sceneLocation;
    if (data.sceneCast) {
      const departedCastIds = data.departedCast || [];
      const narrativelyPresentIds = getNarrativelyPresentCharacterIds(data, [...data.sceneCast, ...relocatedCastIds])
        .filter(characterId => !departedCastIds.includes(characterId));
      const persistentCorpseIds = (sceneCastByLocation[currentLocationId] || [])
        .filter(characterId => characters[characterId]?.vitals?.current === 0 && knownCharacterIds.has(characterId));
      const nextSceneCastIds = [...new Set([...narrativelyPresentIds, ...persistentCorpseIds])];
      sceneCastByLocation[currentLocationId] = nextSceneCastIds;
      activeSceneCastIds = nextSceneCastIds;
      discoverCharacters(activeSceneCastIds);
    }
    currentScriptIndex += 1;
    updateSceneSurface(data);
    $('#sceneName').textContent = mapLocations[currentLocationId][0];
    appendSettlement(turn, data.ending || data.completesQuest ? data.completed : null, data.combat, arrivalLocationId);
    renderActiveObjective();
    renderJournalTab(activeJournalTab);
    renderSuggestions();
    renderSessionTools();
    if (!data.ending) appendWaiting();
  }
  function getScriptedChoices() {
    return (scriptedTurns[currentScriptIndex] || []).filter(data => !data.requires || storyFlags.has(data.requires));
  }
  function playScriptedTurn(index, choiceId) {
    if (!quest.accepted || storyBusy || index !== currentScriptIndex) return;
    const data = getScriptedChoices().find(choice => choice.id === choiceId);
    if (!data) return;
    collapseSettlements();
    const turn = index + 1;
    $('.action-waiting', storyFeed)?.remove();
    const marker = appendTurnMarker(turn);
    storyFeed.append(createActionCard(data.action));
    scrollStoryTo(marker);
    storyBusy = true;
    renderSuggestions();
    window.setTimeout(() => openBeatQueue(data.beats, { commit: true, onComplete: () => finishScriptedTurn(data, turn) }), 320);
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

    const choices = getScriptedChoices();
    if (!choices.length) {
      const end = document.createElement('span');
      end.className = 'story-complete-label';
      end.textContent = '短篇体验已完成';
      suggestions.append(end);
      return;
    }

    choices.forEach(data => {
      const button = document.createElement('button');
      button.className = 'primary-story-action';
      button.textContent = data.button;
      button.disabled = storyBusy;
      button.addEventListener('click', () => playScriptedTurn(currentScriptIndex, data.id));
      suggestions.append(button);
    });
  }
  function startStory() {
    if (sceneStarted) return;
    sceneStarted = true;
    storyFeed.replaceChildren();
    appendTurnMarker(0);
    window.setTimeout(() => openBeatQueue(openingBeats, { commit: true, onComplete: () => {
      openingFinished = true;
      quest.status = 'offered';
      timelineRecords.push({
        kind: 'milestone',
        turn: 0,
        title: '赤灯浴场的委托',
        preview: '阿洛与黑账册在宵禁前失联，艾蕾娜请求维克托介入。',
        summary: '雨夜宵禁将近，信使阿洛与记录客人化名的黑账册一同失联。艾蕾娜请求维克托在城门关闭前前往南门货栈。',
        impact: '决定是否接受“失踪的黑账册”'
      });
      appendSettlement(0, null, null, currentLocationId);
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
    1: ['arlo', 'lena'],
    2: ['arlo', 'lena'],
    3: ['lena', 'runner', 'mastermind', 'enforcer'],
    4: ['mira', 'lena', 'runner', 'lorne']
  };
  const sceneCastByLocation = {
    bathhouse: sceneCastByStage[0],
    southgate: [],
    slaughterhouse: []
  };
  activeSceneCastIds = sceneCastByStage[0];

  function renderSceneCast() {
    const root = $('#sceneCast');
    if (!root) return;
    const ids = activeSceneCastIds || sceneCastByLocation[currentLocationId] || sceneCastByStage[0];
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
    const visibleSteps = quest.steps.filter(step => quest.revealedSteps.includes(step));
    const currentStep = quest.steps.find(step => !quest.completedSteps.includes(step));
    visibleSteps.forEach(step => {
      const li = document.createElement('li');
      const done = quest.completed || quest.completedSteps.includes(step);
      li.className = done ? 'done' : step === currentStep && quest.status === 'active' ? 'current' : 'next';
      li.textContent = step;
      root.append(li);
    });
    if (quest.status === 'active' && quest.current && !visibleSteps.includes(quest.current)) {
      const li = document.createElement('li');
      li.className = 'current';
      li.textContent = quest.current;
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
    else if (id === 'slaughterhouse' && currentScriptIndex < 2) status.textContent = '';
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

    const ids = currentScriptIndex >= 3 ? ['bathhouse','southgate','slaughterhouse'] : ['bathhouse','southgate'];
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
    return currentScriptIndex <= 2 ? 'southgate' : 'slaughterhouse';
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
    activeSceneCastIds = sceneCastByLocation[id] || [];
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
      characterColors: $('#characterColorsSetting')?.checked ?? true,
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
    $('#characterColorsSetting').checked = preferences.characterColors ?? true;
    $('#guidanceSetting').checked = preferences.guidance ?? true;
    $('#motionSetting').checked = preferences.reducedMotion ?? false;
    $('#contrastSetting').checked = preferences.highContrast ?? false;
    $('#fontSizeSetting').value = preferences.fontSize || '18';
    $('#lineHeightSetting').value = preferences.lineHeight || '1.75';
    $('#measureSetting').value = preferences.measure || '820';
    document.body.classList.toggle('hide-guidance', !$('#guidanceSetting').checked);
    document.body.classList.toggle('hide-stage-directions', !$('#stageDirectionsSetting').checked);
    document.body.classList.toggle('hide-story-character-colors', !$('#characterColorsSetting').checked);
    document.body.classList.toggle('reduced-motion', $('#motionSetting').checked);
    document.body.classList.toggle('high-contrast', $('#contrastSetting').checked);
    applyUiLanguage(uiLocale, { persist: false, refresh: false });
  }

  function checkpointLabel() {
    if (!lastCheckpointAt) return t('settings.notCreated', '尚未创建');
    return new Intl.DateTimeFormat(uiLocale === 'en' ? 'en' : 'zh-CN', { hour: '2-digit', minute: '2-digit' }).format(new Date(lastCheckpointAt));
  }

  function renderSessionTools() {
    $('#settingsSessionTurn').textContent = formatTurn(currentScriptIndex);
    $('#settingsSessionLocation').textContent = $('#sceneName').textContent;
    $('#settingsSessionObjective').textContent = quest.status === 'active' || quest.status === 'completed' ? quest.title : '无追踪目标';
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
      'Version: v0.6.0'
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
  $('#characterColorsSetting').addEventListener('change', event => { document.body.classList.toggle('hide-story-character-colors', !event.target.checked); savePreferences(); });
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
