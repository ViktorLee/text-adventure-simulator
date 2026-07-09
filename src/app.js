(() => {
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

  const dialogueLayer = $('#dialogueLayer');
  const dialogueSpeaker = $('#dialogueSpeaker');
  const dialogueDelivery = $('#dialogueDelivery');
  const dialogueText = $('#dialogueText');
  const dialogueBox = $('.dialogue-box');
  const dialoguePortrait = $('#dialoguePortrait');
  const dialogueNext = $('#dialogueNext');
  const autoplaySetting = $('#autoplaySetting');
  const panelScrim = $('#panelScrim');
  const actionInput = $('#actionInput');
  const storyFeed = $('#storyFeed');
  const storyStage = $('.story-stage');
  const quickSheet = $('#quickSheet');
  const quickSheetTitle = $('#quickSheetTitle');
  const quickSheetKicker = $('#quickSheetKicker');
  const quickSheetBody = $('#quickSheetBody');
  const detailSheet = $('#detailSheet');
  const detailSheetTitle = $('#detailSheetTitle');
  const detailSheetKicker = $('#detailSheetKicker');
  const detailSheetBody = $('#detailSheetBody');
  const journalSummary = $('#journalSummary');
  const journalContent = $('#journalContent');
  const characterOverview = $('#characterOverview');
  const characterTabContent = $('#characterTabContent');
  const mapPanel = $('#mapPanel');
  const mapDetail = $('#mapDetail');
  const mapTravelSlot = $('#mapTravelSlot');
  const mapTravelConfirm = $('#mapTravelConfirm');
  const mapTravelTitle = $('#mapTravelTitle');
  const mapTravelText = $('#mapTravelText');
  const confirmTravelButton = $('#confirmTravel');
  const cancelTravelButton = $('#cancelTravel');
  const mapViewport = $('#mapViewport');
  const mapCanvas = $('#mapCanvas');
  const activeObjectiveIndex = $('#activeObjectiveIndex');
  const activeObjectiveTitle = $('#activeObjectiveTitle');
  const activeObjectiveText = $('#activeObjectiveText');
  const activeObjectiveProgress = $('#activeObjectiveProgress');
  const DRAWER_TRANSITION_MS = 600;
  let drawerTransitionTimer = 0;
  let drawerTransitioning = false;
  let queuedDrawerRequest = null;

  const dialogues = [
    {
      characterId: 'mira',
      speaker: '艾蕾娜',
      color: '#d7799e',
      delivery: '贴近耳侧，声音像湿热的祷文',
      text: '把手给我，维克托。今晚圣城只认疼痛、欲望和愿意付账的人。',
      initial: '艾',
      portrait: 'linear-gradient(145deg,#6b2c4a,#241a2d 62%,#0b0e12)',
      asset: 'assets/portraits/elena-dialogue.jpg'
    },
    {
      characterId: 'lorne',
      speaker: '卡斯帕',
      color: '#dfaa59',
      delivery: '圣鞭拖过甲板，金属声尖冷',
      text: '异端的吻结束了。跪下，把黑帆心脏交出来，我会让你的死看起来像一次体面的献祭。',
      initial: '卡',
      portrait: 'linear-gradient(145deg,#806234,#24262c 62%,#0b0e12)',
      asset: 'assets/portraits/kaspar-dialogue.jpg'
    },
    {
      characterId: 'seran',
      speaker: '瑟兰',
      color: '#65c7bd',
      delivery: '按住药箱，语气冷静得近乎残忍',
      text: '我能把你的心跳钉回身体里三分钟。三分钟后，你最好已经赢了，或者死得足够有用。',
      initial: '瑟',
      portrait: 'linear-gradient(145deg,#1f5e62,#1d252d 62%,#0b0e12)',
      asset: 'assets/portraits/seran-dialogue.jpg'
    },
    {
      characterId: 'mira',
      speaker: '艾蕾娜',
      color: '#d7799e',
      delivery: '唇角沾血，仍然带笑',
      text: '别急着醒来。死亡只是黑帆圣约最浅的一层门槛。',
      initial: '艾',
      portrait: 'linear-gradient(145deg,#6b2c4a,#241a2d 62%,#0b0e12)',
      asset: 'assets/portraits/elena-dialogue.jpg'
    }
  ];

  const openingBeats = [
    { type: 'narration', speaker: '航海日志', delivery: '赤潮圣城 · 甲板礼拜堂', text: '黑帆号搁浅在圣城的内海上，船腹下方传来潮水啃咬骨头的声音。赤色月光穿过破碎玫瑰窗，照在维克托胸口那枚正在裂开的黑帆心脏上。' },
    { type: 'dialogue', dialogueIndex: 0 },
    { type: 'narration', variant: 'sensual', speaker: '成人片段', delivery: '危险亲密', text: '艾蕾娜跪坐在维克托身前，湿透的白纱贴住大腿。她用拇指抹开他锁骨下的血，低头吻住伤口，舌尖把盐、铁锈和咒文一并卷走。' },
    { type: 'event', variant: 'sensual', icon: '◆', title: '亲密代价', text: '祭潮新娘以身体和血替维克托续约。黑帆心脏恢复一息跳动，艾蕾娜对他的占有欲提升。' },
    { type: 'dialogue', dialogueIndex: 1 },
    { type: 'event', variant: 'combat', icon: '⚔', title: '战斗爆发', text: '卡斯帕的圣鞭劈开甲板，银钉从鞭节里炸出。维克托被钉在祭坛边缘，艾蕾娜的祷文把血雾拧成一圈护盾。', lines: ['卡斯帕对维克托造成 22 点伤害，黑帆心脏裂缝扩大。', '艾蕾娜消耗 1 层祭潮誓约，为维克托抵消致命出血。', '瑟兰获得“缚锚针”介入窗口。'] },
    { type: 'narration', speaker: '航海日志', delivery: '死亡分支', text: '第七声圣钟落下时，维克托终于听见自己的名字被海水从骨头里念出来。他伸手去抓艾蕾娜，却只摸到一把湿冷的盐。' },
    { type: 'event', variant: 'death', icon: '†', title: '主角死亡事件', text: '维克托死于黑帆心脏反噬。这个演示把死亡作为可回看的剧情节点保留，后续真实游玩可从检查点、复活代价或亡者视角继续。', lines: ['维克托：死亡', '黑帆心脏：暂时离体', '艾蕾娜：执念 +2', '卡斯帕：获得黑帆残片'] },
    { type: 'dialogue', dialogueIndex: 3 }
  ];

  const actionResponseBeats = [
    { type: 'narration', speaker: '航海日志', delivery: '临时回应', text: '你的行动被写进原型回合。赤潮沿着甲板缝隙倒流，所有人的影子都向维克托脚边弯下去。' },
    { type: 'dialogue', dialogueIndex: 2 },
    { type: 'event', variant: 'system', icon: '✎', title: '行动校准', text: '这段回应用于展示 AI 将玩家简令整理成可执行行动，并继续推演局势后果的节奏。真实接入 Codex 后，这里会换成当前局势的实际结果。' }
  ];

  const characterProfiles = {
    cyrus: {
      name: '维克托·奈尔', shortName: '维克托', initial: '维', color: '#b987d7',
      role: '等级 9 · 契潮者', quote: '“我的命可以抵押，但利息必须由世界来付。”',
      portrait: 'linear-gradient(145deg,#6a3f75,#1b2028 62%,#0b0e12)',
      meters: [
        { label: '生命', value: '12 / 64', percent: 19, tone: '' },
        { label: '意志', value: '31 / 46', percent: 67, tone: 'teal' },
        { label: '黑帆心脏', value: '裂开', percent: 42, tone: 'violet' }
      ],
      facts: [['体魄','12'],['敏捷','15'],['意志','18'],['学识','14'],['魅力','16'],['感知','13']],
      tags: [{ label: '濒死', negative: true }, { label: '黑帆契约' }, { label: '欲望增幅' }],
      summary: '维克托曾是远航教团的处刑航海士，后来偷走黑帆心脏逃亡。它让他能命令潮水和亡者，也持续啃食他的真实心跳。'
    },
    mira: {
      name: '艾蕾娜·绯港', shortName: '艾蕾娜', initial: '艾', color: '#d7799e',
      role: '祭潮新娘 · 危险盟友', quote: '“我会救你。至于救完以后你还属不属于你，那要看今晚的潮。”',
      portrait: 'linear-gradient(145deg,#6b2c4a,#241a2d 62%,#0b0e12)',
      meters: [
        { label: '可见伤势', value: '轻微', percent: 83, tone: 'violet' },
        { label: '对你的执念', value: '灼热', percent: 88, tone: '' },
        { label: '祭潮誓约', value: '2 / 4', percent: 50, tone: 'teal' }
      ],
      facts: [['身份','祭潮新娘'],['出身','绯港'],['专长','血誓'],['武器','吻刃'],['立场','盟友'],['秘密','想占有你']],
      tags: [{ label: '危险亲密' }, { label: '愿意献祭' }, { label: '占有欲', negative: true }],
      summary: '艾蕾娜是赤潮圣城献给海的活誓约。她主动帮助维克托，并把救赎、欲望和控制混在同一只高脚杯里递给他。'
    },
    lorne: {
      name: '卡斯帕·沃恩', shortName: '卡斯帕', initial: '卡', color: '#dfaa59',
      role: '圣鞭审判官 · 敌对', quote: '“痛苦会替神明说实话。”',
      portrait: 'linear-gradient(145deg,#806234,#24262c 62%,#0b0e12)',
      meters: [
        { label: '生命', value: '52 / 76', percent: 68, tone: '' },
        { label: '狂热', value: '高涨', percent: 84, tone: 'violet' },
        { label: '破绽', value: '可诱导', percent: 36, tone: 'teal' }
      ],
      facts: [['身份','审判官'],['出身','圣城'],['专长','拷问'],['武器','圣鞭'],['立场','敌对'],['弱点','傲慢']],
      tags: [{ label: '敌意' }, { label: '圣鞭在手' }, { label: '可被挑衅', negative: true }],
      summary: '卡斯帕奉命追回黑帆心脏。他熟悉维克托过去的罪，也相信折磨能把每个人剥回最原始的欲望。'
    },
    seran: {
      name: '瑟兰', shortName: '瑟兰', initial: '瑟', color: '#65c7bd',
      role: '缚锚医师 · 临时盟友', quote: '“我救活过更坏的人，所以别让我失望。”',
      portrait: 'linear-gradient(145deg,#1f5e62,#1d252d 62%,#0b0e12)',
      meters: [
        { label: '生命', value: '39 / 66', percent: 59, tone: 'teal' },
        { label: '冷静', value: '稳定', percent: 78, tone: '' },
        { label: '缚锚针', value: '3 / 5', percent: 60, tone: 'violet' }
      ],
      facts: [['身份','船医'],['出身','锚湾'],['专长','急救'],['武器','骨锚针'],['立场','交易'],['底线','未知']],
      tags: [{ label: '临时盟友' }, { label: '擅长续命' }, { label: '代价明确' }],
      summary: '瑟兰为黑帆号处理活人和死人之间的麻烦。他愿意救维克托，前提是这笔交易最后能收回足够锋利的报酬。'
    }
  };

  const profileTabs = {
    cyrus: {
      abilities: [
        { name: '黑帆号令', meta: '控制 · 高风险', text: '命令附近海水、绳索和亡者影子短暂服从。' },
        { name: '抵押心跳', meta: '防御 · 濒死', text: '用未来的一次心跳抵消当前伤害，之后会触发反噬。' },
        { name: '罪潮回收', meta: '攻击 · 需要血迹', text: '把敌人留下的血迹化成潮刃，反向切回原主。' }
      ],
      relations: [
        { name: '艾蕾娜', text: '她想救你，也想把你留在她能触碰到的地方。', characterId: 'mira' },
        { name: '卡斯帕', text: '他熟悉你的旧罪，享受逼你承认它们。', characterId: 'lorne' },
        { name: '瑟兰', text: '他能让你多活几分钟，但每一分钟都有标价。', characterId: 'seran' }
      ],
      gear: [
        { name: '黑帆心脏', meta: '核心槽 · 已装备', text: '一枚仍会跳动的秘宝，嵌在维克托胸骨下方。' },
        { name: '处刑航海刀', meta: '主手槽 · 已装备', text: '刀背刻有旧教团的处刑祷文，适合切断誓约线。' },
        { name: '湿盐长衣', meta: '护甲槽 · 已装备', text: '被赤潮浸透的长衣，能暂缓诅咒侵入。' }
      ],
      quickItems: [
        { name: '黑帆残页', meta: '线索', text: '残页会在靠近契约漏洞时渗出黑色盐粒。' },
        { name: '止痛银针', meta: '消耗品', text: '让身体继续行动，也会模糊死亡临界。' },
        { name: '潮骨哨', meta: '工具', text: '吹响后能召来甲板下方的亡者回声。' }
      ]
    },
    mira: {
      abilities: [
        { name: '祭潮之吻', meta: '治疗 · 亲密代价', text: '以血与吻续接目标生命，提升双方契约牵连。' },
        { name: '绯纱束缚', meta: '控制 · 中距离', text: '用湿纱缠住敌人的武器、喉咙或誓约线。' }
      ],
      relations: [
        { name: '维克托', text: '她把你视作祭品、爱人和逃离圣城的钥匙。', characterId: 'cyrus' },
        { name: '卡斯帕', text: '他代表圣城对她的所有权，她渴望亲手撕碎这层权利。', characterId: 'lorne' },
        { name: '瑟兰', text: '两人曾在黑帆号上合作处理失控献祭。', characterId: 'seran' }
      ],
      gear: [
        { name: '绯潮婚纱', meta: '护甲槽 · 已装备', text: '被誓约染红的轻纱，能把疼痛转化成短暂力量。' },
        { name: '吻刃', meta: '副手槽 · 已装备', text: '藏在舌下的微型刀片，适合切开皮肤与誓言。' },
        { name: '赤珠脚链', meta: '饰品槽 · 可装备', text: '圣城新娘的束缚物，断裂时会引来潮声注视。' }
      ],
      quickItems: [
        { name: '绯纱带', meta: '工具', text: '可用于包扎、束缚或标记祭坛边界。' },
        { name: '血誓酒', meta: '消耗品', text: '饮下后短时间强化亲密誓约的效果。' }
      ]
    },
    lorne: {
      abilities: [
        { name: '圣鞭裁断', meta: '攻击 · 出血', text: '以银钉鞭节撕裂目标，使契约伤口无法自然闭合。' },
        { name: '锁喉祷文', meta: '压制 · 意志', text: '用审判祷词迫使目标说出一个真实欲望。' }
      ],
      relations: [
        { name: '维克托', text: '他认为维克托的逃亡亵渎了整座圣城。', characterId: 'cyrus' },
        { name: '艾蕾娜', text: '他曾负责看守祭潮新娘，对她的背叛怀有羞辱感。', characterId: 'mira' }
      ],
      gear: [
        { name: '银钉圣鞭', meta: '主手槽 · 已装备', text: '每一节都藏着细钉，能钩出血与供词。' },
        { name: '审判胸甲', meta: '护甲槽 · 已装备', text: '刻满潮神祷文的胸甲，边缘被血磨亮。' },
        { name: '忏悔面罩', meta: '头部槽 · 已装备', text: '遮住半张脸的金属面罩，让声音显得空洞。' }
      ],
      quickItems: [
        { name: '赦罪钉', meta: '工具', text: '能把目标钉在木板、誓约或一段痛苦回忆上。' }
      ]
    },
    seran: {
      abilities: [
        { name: '缚锚针', meta: '急救 · 限时', text: '把濒死者的心跳固定三分钟。时间结束后伤势一起结算。' },
        { name: '冷盐麻醉', meta: '支援 · 副作用', text: '压下痛觉和恐惧，让角色短时间承担更多风险。' }
      ],
      relations: [
        { name: '维克托', text: '他把维克托当作高风险投资。', characterId: 'cyrus' },
        { name: '艾蕾娜', text: '他清楚艾蕾娜的誓约能救人，也能毁人。', characterId: 'mira' },
        { name: '卡斯帕', text: '他和审判官有旧怨，彼此都保留着对方的把柄。', characterId: 'lorne' }
      ],
      gear: [
        { name: '骨锚针匣', meta: '副手槽 · 已装备', text: '装着不同长度的骨针，用来固定心跳、肌肉和灵魂。' },
        { name: '黑医长衣', meta: '护甲槽 · 已装备', text: '袖口缝有止血线，内衬藏着药包。' },
        { name: '锚湾手套', meta: '手部槽 · 可装备', text: '适合在摇晃甲板上进行精细缝合。' }
      ],
      quickItems: [
        { name: '冷盐药剂', meta: '消耗品', text: '能让痛觉远离身体十几息。' },
        { name: '缝魂线', meta: '工具', text: '可临时缝住裂开的誓约或伤口。' }
      ]
    }
  };

  const sheetData = {
    actions: {
      kicker: '行动模板',
      title: '更多行动',
      intro: '这些按钮只负责把临时行动写进输入框，最后仍由你决定要不要发送。',
      items: [
        { label: '主动反击', meta: '战斗', text: '抓住卡斯帕圣鞭收回前的空隙。', prompt: '趁卡斯帕收回圣鞭，贴近他的右侧死角，用处刑航海刀切断鞭节上的银钉线' },
        { label: '接受亲密代价', meta: '成人向', text: '让艾蕾娜继续以祭潮之吻替你续命。', prompt: '允许艾蕾娜继续完成祭潮之吻，同时要求她说清这份亲密代价会把我变成什么' },
        { label: '请求急救', meta: '队伍', text: '把行动窗口交给瑟兰处理濒死状态。', prompt: '请求瑟兰使用缚锚针，把我的心跳固定三分钟，然后让我继续战斗' },
        { label: '挑衅审判官', meta: '社交', text: '诱导卡斯帕暴露傲慢与旧怨。', prompt: '直视卡斯帕，嘲讽他只敢替圣城挥鞭，从不敢承认自己也渴望黑帆心脏' }
      ]
    },
    abilities: {
      kicker: '当前可用',
      title: '能力',
      intro: '能力清单来自场景中可见角色。点击只会写入“请求谁使用什么能力”，用途由你继续补充。',
      items: []
    },
    items: {
      kicker: '携带物',
      title: '物品',
      intro: '物品清单包含玩家与可见角色的玩家可知物品。点击只写入“请求/使用某物品”。',
      items: []
    },
    rolls: {
      kicker: '最近判定',
      title: '判定记录',
      intro: '判定卡展示原因、结果和代价。这里的按钮也能写入临时行动。',
      items: [
        { label: '求生', meta: '9 / 16 · 失败', text: '维克托的黑帆心脏反噬，死亡分支被记录。', prompt: '围绕刚才失败的求生判定，寻找复活、交易或亡者视角继续的办法' },
        { label: '诱导', meta: '18 / 15 · 成功', text: '卡斯帕被挑衅牵动，下一次攻击会更凶也更容易预判。', prompt: '利用卡斯帕被激怒的状态，布置一次让他过度出手的反击' },
        { label: '亲密誓约', meta: '14 / 14 · 代价成功', text: '艾蕾娜的救命仪式生效，同时加深占有牵连。', prompt: '追问艾蕾娜：亲密誓约加深后，她能对我做什么，我又能对她做什么' }
      ]
    },
    clue: {
      kicker: '线索链',
      title: '黑帆圣约',
      intro: '线索链把已确认、推测和等待验证的节点分开。',
      items: [
        { label: '已确认', meta: '黑帆心脏', text: '它能续命，也会在濒死时索取主人的名字。', prompt: '检查黑帆心脏裂缝，确认它刚才夺走了我名字的哪一部分' },
        { label: '已确认', meta: '祭潮新娘', text: '艾蕾娜能以身体与血续接生命，代价会加深双方归属。', prompt: '询问艾蕾娜：祭潮新娘的救命仪式是否可以逆转或转移' },
        { label: '推测', meta: '圣城审判', text: '卡斯帕追捕黑帆心脏也许还有私欲。', prompt: '逼问卡斯帕追捕黑帆心脏的真正目的' },
        { label: '待验证', meta: '亡者视角', text: '死亡后可能仍可从黑帆号底舱继续行动。', prompt: '尝试从死亡后的黑帆号底舱视角观察战场' }
      ]
    }
  };

  const journalViews = {
    quests: {
      summary: ['4', '进行中的圣约', '1', '死亡分支'],
      entries: [
        {
          id: 'red-tide-vow',
          index: '01',
          badge: '主线',
          tone: '',
          title: '完成祭潮圣约',
          text: '在赤潮完全涨起前，决定维克托、艾蕾娜与黑帆圣城的代价。',
          note: '2 / 4 阶段',
          detail: '艾蕾娜已经用祭潮之吻替维克托续命。黑帆心脏继续裂开，卡斯帕的圣鞭审判正在逼近，瑟兰只能争取短暂窗口。',
          stakes: '圣约完成后，维克托可能活下来，也可能以另一种身份属于艾蕾娜、黑帆号或赤潮圣城。',
          prompt: '围绕当前目标行动：决定是否继续完成祭潮圣约，并说明我愿意支付哪种代价',
          steps: ['接受艾蕾娜的救命誓约', '撑过卡斯帕的圣鞭审判', '确认黑帆心脏的真实索价', '选择活人、亡者或祭品的道路'],
          progressDone: 2,
          progressTotal: 4
        },
        {
          id: 'black-sail-heart',
          index: '02',
          badge: '支线',
          tone: 'side',
          title: '夺回黑帆心脏',
          text: '防止卡斯帕带走黑帆残片。',
          note: '战斗相关',
          detail: '主角死亡分支中，卡斯帕夺得黑帆残片。当前演示允许从死亡、复活或回滚分支继续扩写。',
          stakes: '黑帆残片落入圣城后，维克托的复活会带上审判官留下的烙印。',
          prompt: '围绕黑帆残片行动：阻止卡斯帕带走它，或在死亡后追踪它的去向',
          steps: ['标记黑帆残片位置', '扰乱卡斯帕撤离', '确定残片是否仍回应维克托'],
          progressDone: 1,
          progressTotal: 3
        },
        {
          id: 'seran-price',
          index: '03',
          badge: '交易',
          tone: 'rumor',
          title: '瑟兰的报价',
          text: '弄清缚锚医师愿意救你到什么程度。',
          note: '等待谈判',
          detail: '瑟兰的急救能把濒死者固定在三分钟内，但他会在结算时收取清晰的代价。',
          stakes: '接受瑟兰帮助也许能避免死亡，代价可能落在记忆、器官、誓约或未来行动自由上。',
          prompt: '询问瑟兰的报价：他愿意用缚锚针救我，具体要什么',
          steps: ['确认缚锚针效果', '谈判代价', '决定是否接受'],
          progressDone: 1,
          progressTotal: 3
        }
      ]
    },
    timeline: {
      summary: ['7', '当前回合', '4', '关键节点'],
      entries: [
        {
          badge: '第 02 回合',
          tone: 'side',
          title: '偷走黑帆心脏',
          text: '维克托背叛远航教团，带着秘宝逃入赤潮航线。',
          note: '自动摘要',
          summary: '黑帆心脏离开圣柜后仍在跳动。远航教团封锁港口，维克托选择驶向赤潮圣城。'
        },
        {
          badge: '第 05 回合',
          tone: '',
          title: '祭潮新娘登船',
          text: '艾蕾娜主动登上黑帆号，提出用禁忌誓约续命。',
          note: '自动摘要',
          summary: '艾蕾娜承认自己是圣城献给潮神的新娘。她愿意救维克托，也要求维克托承认这份救命关系会改变两人的归属。'
        },
        {
          badge: '第 07 回合',
          tone: 'rumor',
          title: '主角死亡分支',
          text: '卡斯帕重创维克托，黑帆心脏发生反噬。',
          note: '自动摘要',
          summary: '卡斯帕的圣鞭击碎甲板，维克托在第七声圣钟里死亡。艾蕾娜保住了他的一部分名字，卡斯帕带走黑帆残片。'
        }
      ]
    },
    people: {
      summary: ['4', '场景角色', '3', '可交互对象'],
      entries: [
        { badge: '主角', tone: '', title: '维克托', text: '契潮者。黑帆心脏的持有者，当前处于死亡分支边缘。', note: '点击打开角色面板', characterId: 'cyrus' },
        { badge: '盟友', tone: 'side', title: '艾蕾娜', text: '祭潮新娘。救命方式危险、亲密且带有占有代价。', note: '点击打开角色面板', characterId: 'mira' },
        { badge: '敌对', tone: 'rumor', title: '卡斯帕', text: '圣鞭审判官。追捕黑帆心脏，也追捕自己的羞辱。', note: '点击打开角色面板', characterId: 'lorne' },
        { badge: '交易', tone: 'side', title: '瑟兰', text: '缚锚医师。能救命，报价清晰。', note: '点击打开角色面板', characterId: 'seran' }
      ]
    },
    places: {
      summary: ['3', '地点节点', '1', '死亡入口'],
      entries: [
        { badge: '当前', tone: '', title: '甲板礼拜堂', text: '黑帆号破损甲板上的临时祭坛，赤潮正在上涨。', note: '可继续探索', locationId: 'archive' },
        { badge: '已探索', tone: 'side', title: '赤潮圣城', text: '围绕内海修建的圣城，所有钟声都指向献祭。', note: '可回访', locationId: 'saltbell' },
        { badge: '线索', tone: 'rumor', title: '船底亡者舱', text: '死亡后可能打开的路线，黑帆号把欠债者藏在那里。', note: '位置未知', locationId: 'seventh' }
      ]
    }
  };

  const mapLocations = {
    archive: {
      name: '甲板礼拜堂',
      status: '当前位置',
      text: '赤潮从甲板裂缝里倒灌。祭坛、圣鞭、黑帆心脏和艾蕾娜的誓约都在这里交汇。',
      prompt: '继续探索甲板礼拜堂，优先确认黑帆心脏、祭坛和卡斯帕的位置'
    },
    saltbell: {
      name: '赤潮圣城',
      status: '已探索',
      text: '圣城沿内海而建，钟楼、婚礼水道和处刑码头共享同一条潮汐。',
      prompt: '回到赤潮圣城的外围路线，寻找避开圣鞭审判官的撤离方法'
    },
    seventh: {
      name: '船底亡者舱',
      status: '死亡入口',
      text: '黑帆号底部传来亡者敲击船板的声音。维克托死亡后，也许能从那里继续行动。',
      prompt: '尝试从船底亡者舱继续行动，确认维克托死亡后还能看见什么'
    }
  };

  let activeQueue = [];
  let queueIndex = 0;
  let autoplay = false;
  let currentLocationId = 'archive';
  let pendingTravelLocationId = null;
  let protagonistDead = false;
  let autoplayTimer = null;
  let lastFocusedElement = null;
  let activeCharacterId = 'cyrus';
  let activeQuestId = 'red-tide-vow';
  let mapZoom = 1;
  let mapPanX = 0;
  let mapPanY = 0;
  let mapDragStart = null;
  let commitQueue = false;
  let sceneStarted = false;
  let nextTurnNumber = 7;
  let mapDetailHasRendered = false;

  function toast(message, accent = '') {
    const region = $('#toastRegion');
    const node = document.createElement('div');
    node.className = 'toast';
    if (accent) {
      const strong = document.createElement('b');
      strong.textContent = `${accent} `;
      node.append(strong);
    }
    node.append(document.createTextNode(message));
    region.append(node);
    window.setTimeout(() => node.remove(), 2600);
  }

  function buildUsePrompt(characterId, kind, name) {
    const actor = characterProfiles[characterId]?.shortName || '角色';
    const noun = kind === 'ability' ? '能力' : '物品';
    if (characterId === 'cyrus') return `使用${noun}：${name}。`;
    return `请求${actor}使用${noun}：${name}。`;
  }

  function collectSceneOptions(tab) {
    const kind = tab === 'abilities' ? 'ability' : 'item';
    return Object.entries(profileTabs).flatMap(([characterId, tabs]) => {
      const profile = characterProfiles[characterId];
      return (tabs[tab] || []).map(item => ({
        label: item.name,
        meta: `${profile.shortName} · ${item.meta}`,
        text: item.text,
        prompt: buildUsePrompt(characterId, kind, item.name)
      }));
    });
  }

  function setActionPrompt(prompt, announce = true) {
    actionInput.value = prompt;
    actionInput.dispatchEvent(new Event('input'));
    actionInput.focus();
    if (announce) toast('已放入行动栏', '草稿');
  }

  function makeOptionCard(item) {
    const button = document.createElement('button');
    button.className = 'option-card';
    if (item.characterId) button.dataset.characterId = item.characterId;
    if (item.locationId) button.dataset.locationId = item.locationId;

    const copy = document.createElement('span');
    const title = document.createElement('strong');
    const meta = document.createElement('small');
    const text = document.createElement('p');
    title.textContent = item.label || item.title || item.name;
    meta.textContent = item.meta || item.note || '';
    enhanceCharacterMentions(meta, { interactive: false });
    text.textContent = item.text;
    copy.append(title, meta, text);

    const action = document.createElement('b');
    action.textContent = item.prompt ? '写入行动' : item.characterId ? '查看角色' : item.locationId ? '查看地点' : '查看';
    button.append(copy, action);
    button.addEventListener('click', () => {
      if (item.prompt) {
        setActionPrompt(item.prompt);
        closeQuickSheet();
        closeDetailSheet();
        closePanels();
        return;
      }
      if (item.characterId) {
        openCharacterProfile(item.characterId);
        closeQuickSheet();
        return;
      }
      if (item.locationId) {
        openPanel('mapPanel');
        renderMapDetail(item.locationId);
        closeQuickSheet();
        return;
      }
      toast(item.meta || '已查看', item.label || item.title || item.name);
    });
    return button;
  }

  function openQuickSheet(kind) {
    const data = sheetData[kind];
    if (!data) return;
    quickSheetKicker.textContent = data.kicker;
    quickSheetTitle.textContent = data.title;
    quickSheetBody.replaceChildren();

    if (data.intro) {
      const intro = document.createElement('p');
      intro.className = 'sheet-intro';
      intro.textContent = data.intro;
      quickSheetBody.append(intro);
    }

    const items = kind === 'abilities'
      ? collectSceneOptions('abilities')
      : kind === 'items'
        ? collectSceneOptions('quickItems')
        : data.items;
    const list = document.createElement('div');
    list.className = 'option-list';
    list.replaceChildren(...items.map(makeOptionCard));
    quickSheetBody.append(list);

    quickSheet.hidden = false;
    document.body.classList.add('sheet-open');
    $('.close-sheet', quickSheet)?.focus({ preventScroll: true });
  }

  function closeQuickSheet() {
    quickSheet.hidden = true;
    document.body.classList.remove('sheet-open');
  }

  function closeDetailSheet() {
    detailSheet.hidden = true;
    document.body.classList.remove('detail-open');
  }

  function getQuestById(questId) {
    return journalViews.quests.entries.find(quest => quest.id === questId) || journalViews.quests.entries[0];
  }

  function renderActiveObjective() {
    const quest = getQuestById(activeQuestId);
    activeObjectiveIndex.textContent = quest.index;
    activeObjectiveTitle.textContent = quest.title;
    activeObjectiveText.textContent = quest.text;
    activeObjectiveProgress.replaceChildren(...Array.from({ length: quest.progressTotal }, (_, index) => {
      const dot = document.createElement('em');
      dot.classList.toggle('done', index < quest.progressDone);
      return dot;
    }));
  }

  function setActiveQuest(questId) {
    activeQuestId = questId;
    renderActiveObjective();
    renderJournalTab('quests');
    toast('当前目标已更新', getQuestById(questId).title);
  }

  function openQuestDetail(questId) {
    const quest = getQuestById(questId);
    detailSheetKicker.textContent = quest.badge;
    detailSheetTitle.textContent = quest.title;
    detailSheetBody.replaceChildren();

    const summary = document.createElement('section');
    summary.className = 'detail-summary';
    summary.innerHTML = `<p>${quest.detail}</p><p><b>风险：</b>${quest.stakes}</p>`;

    const steps = document.createElement('ol');
    steps.className = 'quest-steps';
    quest.steps.forEach((step, index) => {
      const item = document.createElement('li');
      item.classList.toggle('done', index < quest.progressDone);
      item.textContent = step;
      steps.append(item);
    });

    const actions = document.createElement('div');
    actions.className = 'detail-actions';
    if (quest.prompt) {
      const writeAction = document.createElement('button');
      writeAction.textContent = '写入目标行动';
      writeAction.addEventListener('click', () => {
        setActionPrompt(quest.prompt);
        closeDetailSheet();
      });
      actions.append(writeAction);
    }
    const setActive = document.createElement('button');
    setActive.textContent = quest.id === activeQuestId ? '当前激活目标' : '设为当前目标';
    setActive.disabled = quest.id === activeQuestId;
    setActive.addEventListener('click', () => {
      setActiveQuest(quest.id);
      closeDetailSheet();
    });
    actions.append(setActive);

    detailSheetBody.append(summary, steps, actions);
    detailSheet.hidden = false;
    document.body.classList.add('detail-open');
    $('.close-sheet', detailSheet)?.focus({ preventScroll: true });
  }

  function normalizeBeat(input) {
    if (typeof input === 'number') return { ...dialogues[input], type: 'dialogue', dialogueIndex: input };
    if (input.dialogueIndex !== undefined) return { ...dialogues[input.dialogueIndex], ...input, type: 'dialogue' };
    return {
      type: input.type || 'narration',
      speaker: input.speaker || '航海日志',
      color: input.color || '#d9a657',
      delivery: input.delivery || '叙事',
      text: input.text || '',
      initial: input.initial || '航',
      portrait: input.portrait || 'linear-gradient(145deg,#3a2d26,#171d24 62%,#0b0e12)',
      asset: input.asset || 'assets/scenes/dialogue-placeholder.jpg',
      ...input
    };
  }

  function scrollStoryTo(node) {
    node.scrollIntoView({
      behavior: document.body.classList.contains('reduced-motion') ? 'auto' : 'smooth',
      block: 'center'
    });
  }

  function formatTurnLabel(turnNumber) {
    return `第 ${String(turnNumber).padStart(2, '0')} 回合`;
  }

  function getCurrentTurnLabel() {
    return formatTurnLabel(Math.max(nextTurnNumber - 1, 1));
  }

  function buildTurnMarker() {
    const label = formatTurnLabel(nextTurnNumber);
    nextTurnNumber += 1;
    const marker = document.createElement('div');
    marker.className = 'turn-marker';
    marker.innerHTML = `<span>${label}</span><i></i>`;
    return marker;
  }

  function appendTurnMarker() {
    const marker = buildTurnMarker();
    storyFeed.append(marker);
    scrollStoryTo(marker);
  }

  function appendWaitingAction() {
    const existing = storyFeed.querySelector('.action-waiting');
    if (existing) existing.remove();
    const waiting = document.createElement('div');
    waiting.className = 'action-waiting';
    waiting.innerHTML = '<span>等待你的行动</span><i></i>';
    storyFeed.append(waiting);
    scrollStoryTo(waiting);
  }

  function appendStoryBeat(rawBeat) {
    const beat = normalizeBeat(rawBeat);
    if (beat.type === 'event' && beat.variant === 'death' && beat.text.includes('维克托')) {
      protagonistDead = true;
    }
    let node;

    if (beat.type === 'dialogue') {
      node = document.createElement('div');
      node.className = 'speech-cue';
      node.dataset.characterId = beat.characterId;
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
      quote.textContent = beat.text;
      copy.append(name, delivery, quote);
      node.append(avatar, copy);
    } else if (beat.type === 'event') {
      node = document.createElement('div');
      node.className = `event-card ${beat.variant || ''}`.trim();
      const icon = document.createElement('span');
      icon.className = 'event-icon';
      icon.textContent = beat.icon || '!';
      const copy = document.createElement('div');
      const title = document.createElement('strong');
      const text = document.createElement('p');
      title.textContent = beat.title || '局势变化';
      text.textContent = beat.text;
      copy.append(title, text);
      if (beat.lines?.length) {
        const list = document.createElement('ul');
        beat.lines.forEach(line => {
          const item = document.createElement('li');
          item.textContent = line;
          list.append(item);
        });
        copy.append(list);
      }
      node.append(icon, copy);
    } else {
      node = document.createElement('p');
      node.className = `narration ${beat.variant || ''}`.trim();
      node.textContent = beat.text;
    }

    storyFeed.append(node);
    enhanceCharacterMentions(node);
    scrollStoryTo(node);
  }

  function createPlayerActionCard(value) {
    const action = document.createElement('div');
    action.className = 'player-action';
    const icon = document.createElement('span');
    icon.className = 'player-action-icon';
    icon.textContent = '你';
    const copy = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = '玩家行动';
    const text = document.createElement('span');
    text.textContent = value;
    copy.append(title, text);
    action.append(icon, copy);
    return action;
  }

  function appendDirectActionResult(actionText, resultBeat) {
    const action = createPlayerActionCard(actionText);
    const turnMarker = buildTurnMarker();
    const waitingMarker = [...storyFeed.querySelectorAll('.action-waiting')].pop();
    if (waitingMarker) {
      waitingMarker.replaceWith(turnMarker, action);
    } else {
      storyFeed.append(turnMarker, action);
    }
    appendStoryBeat(resultBeat);
    appendWaitingAction();
  }

  function startDemoScene() {
    if (sceneStarted) return;
    sceneStarted = true;
    storyFeed.replaceChildren();
    nextTurnNumber = 7;
    appendTurnMarker();
    window.setTimeout(() => openBeatQueue(openingBeats, { commit: true }), 420);
  }

  function syncDialogueOverflowFade() {
    if (dialogueLayer.hidden) {
      dialogueBox.classList.remove('text-overflowing');
      return;
    }
    const hasOverflow = dialogueText.scrollHeight > dialogueText.clientHeight + 1;
    const atEnd = dialogueText.scrollTop + dialogueText.clientHeight >= dialogueText.scrollHeight - 2;
    dialogueBox.classList.toggle('text-overflowing', hasOverflow && !atEnd);
  }

  function setMentionText(element, text, options = {}) {
    element.textContent = text || '';
    enhanceCharacterMentions(element, options);
  }

  function updateDialogue() {
    const entry = normalizeBeat(activeQueue[queueIndex]);
    if (!entry.text) return closeDialogue();
    const eventMode = entry.type === 'event';
    const narratorMode = entry.type !== 'dialogue' && !eventMode;

    dialogueBox.classList.toggle('narrator-mode', narratorMode);
    dialogueBox.classList.toggle('event-mode', eventMode);
    dialogueBox.dataset.variant = eventMode ? (entry.variant || '') : '';
    dialogueBox.style.setProperty('--character-color', entry.color);
    dialogueText.parentElement.dataset.eventIcon = eventMode ? (entry.icon || '!') : '';
    dialogueSpeaker.textContent = eventMode ? (entry.title || '局势变化') : entry.speaker;
    dialogueSpeaker.style.color = entry.color;
    dialogueDelivery.textContent = eventMode ? '局势变化' : entry.delivery;
    dialogueText.textContent = eventMode && entry.lines?.length
      ? `${entry.text}\n\n${entry.lines.map(line => `• ${line}`).join('\n')}`
      : entry.text;
    const dialogueCopy = eventMode && entry.lines?.length
      ? `${entry.text}\n\n${entry.lines.map(line => `\u2022 ${line}`).join('\n')}`
      : entry.text;
    setMentionText(dialogueText, dialogueCopy, { interactive: false });
    dialogueText.scrollTop = 0;
    dialoguePortrait.style.backgroundImage = entry.portrait;
    dialoguePortrait.dataset.asset = entry.asset;
    $('span', dialoguePortrait).textContent = entry.initial;
    $('small', dialoguePortrait).textContent = entry.type === 'dialogue' ? '对话立绘待替换' : '叙事美术待替换';

    dialogueNext.setAttribute('aria-label', '快进并跳过本段弹窗');
    requestAnimationFrame(syncDialogueOverflowFade);
    resetAutoplay();
  }

  function openBeatQueue(beats, options = {}) {
    if (!beats.length) return;
    lastFocusedElement = document.activeElement;
    activeQueue = beats.map(normalizeBeat);
    queueIndex = 0;
    commitQueue = Boolean(options.commit);
    dialogueLayer.hidden = false;
    document.body.classList.add('dialogue-open');
    updateDialogue();
    dialogueNext.focus({ preventScroll: true });
  }

  function closeDialogue() {
    window.clearTimeout(autoplayTimer);
    dialogueLayer.hidden = true;
    document.body.classList.remove('dialogue-open');
    activeQueue = [];
    commitQueue = false;
    dialogueBox.classList.remove('narrator-mode');
    dialogueBox.classList.remove('event-mode');
    dialogueBox.classList.remove('text-overflowing');
    dialogueBox.dataset.variant = '';
    dialogueBox.style.removeProperty('--character-color');
    dialogueText.parentElement.dataset.eventIcon = '';
    if (lastFocusedElement?.focus) lastFocusedElement.focus({ preventScroll: true });
  }

  function advanceDialogue() {
    if (dialogueLayer.hidden) return;
    if (commitQueue) appendStoryBeat(activeQueue[queueIndex]);
    if (queueIndex < activeQueue.length - 1) {
      queueIndex += 1;
      updateDialogue();
    } else {
      const shouldMarkWaiting = commitQueue;
      closeDialogue();
      if (shouldMarkWaiting) appendWaitingAction();
    }
  }

  function resetAutoplay() {
    window.clearTimeout(autoplayTimer);
    if (autoplay && !dialogueLayer.hidden) autoplayTimer = window.setTimeout(advanceDialogue, 4800);
  }

  function setAutoplay(value) {
    autoplay = value;
    autoplaySetting.checked = value;
    resetAutoplay();
  }

  function skipDialogueQueue() {
    if (dialogueLayer.hidden) return;
    if (commitQueue) {
      for (let index = queueIndex; index < activeQueue.length; index += 1) {
        appendStoryBeat(activeQueue[index]);
      }
    }
    const shouldMarkWaiting = commitQueue;
    closeDialogue();
    if (shouldMarkWaiting) appendWaitingAction();
  }

  dialogueLayer.addEventListener('click', event => {
    if (event.target.closest('#dialogueNext')) return;
    advanceDialogue();
  });
  dialogueLayer.addEventListener('mousedown', event => {
    if (event.target.closest('#dialogueNext')) return;
    event.preventDefault();
  });
  dialogueLayer.addEventListener('selectstart', event => event.preventDefault());
  dialogueLayer.addEventListener('wheel', event => {
    if (dialogueLayer.hidden || event.target.closest('.dialogue-box') || !storyStage) return;
    storyStage.scrollBy({ left: event.deltaX, top: event.deltaY, behavior: 'auto' });
    event.preventDefault();
  }, { passive: false });
  dialogueNext.addEventListener('click', event => {
    event.stopPropagation();
    skipDialogueQueue();
  });
  dialogueText.addEventListener('scroll', syncDialogueOverflowFade);
  window.addEventListener('resize', syncDialogueOverflowFade);
  autoplaySetting.addEventListener('change', () => setAutoplay(autoplaySetting.checked));

  function getPanelSide(panel) {
    return panel.dataset.panelSide || (panel.classList.contains('right-panel') ? 'right' : 'left');
  }

  function isDrawerSide(side) {
    return side === 'left' || side === 'right';
  }

  function finishDrawerTransition() {
    drawerTransitioning = false;
    document.body.classList.remove('drawer-transitioning');
    const request = queuedDrawerRequest;
    queuedDrawerRequest = null;
    if (request) openPanel(request.id, { ...request.options, fromQueue: true });
  }

  function startDrawerTransition() {
    drawerTransitioning = true;
    document.body.classList.add('drawer-transitioning');
    window.clearTimeout(drawerTransitionTimer);
    drawerTransitionTimer = window.setTimeout(finishDrawerTransition, DRAWER_TRANSITION_MS);
  }

  function canUseDrawerViewTransition() {
    return typeof document.startViewTransition === 'function'
      && !document.body.classList.contains('reduced-motion')
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function canUseDrawerFlipTransition() {
    return typeof Element !== 'undefined'
      && typeof Element.prototype.animate === 'function'
      && !document.body.classList.contains('reduced-motion')
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function snapshotDrawerPart(element) {
    const rect = element.getBoundingClientRect();
    const clone = element.cloneNode(true);
    clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    clone.querySelectorAll('.ambient-panel, .side-panel').forEach((node, index) => {
      const source = element.querySelectorAll('.ambient-panel, .side-panel')[index];
      if (!source) return;
      const style = getComputedStyle(source);
      node.style.display = style.display;
      node.style.opacity = style.opacity;
      node.style.visibility = style.visibility;
      node.style.transform = style.transform;
      node.style.transition = 'none';
      node.style.pointerEvents = 'none';
    });
    clone.classList.add('drawer-transition-clone');
    clone.setAttribute('aria-hidden', 'true');
    Object.assign(clone.style, {
      position: 'fixed',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      margin: '0',
      transformOrigin: 'top left',
      viewTransitionName: 'none'
    });
    return { clone, rect };
  }

  function runDrawerFlipTransition(applyState) {
    const selectors = ['.layout-slot-left', '.story-stage', '.layout-slot-right'];
    const oldSnapshots = selectors
      .map(selector => document.querySelector(selector))
      .filter(Boolean)
      .map(snapshotDrawerPart);
    document.body.classList.add('drawer-flip-transition');
    applyState();
    const newSnapshots = selectors
      .map(selector => document.querySelector(selector))
      .filter(Boolean)
      .map(snapshotDrawerPart);
    const duration = DRAWER_TRANSITION_MS;
    const easing = 'cubic-bezier(.18,.72,.18,1)';
    const animations = [];
    oldSnapshots.forEach((snapshot, index) => {
      const next = newSnapshots[index];
      if (!next) return;
      const oldRect = snapshot.rect;
      const newRect = next.rect;
      document.body.append(snapshot.clone, next.clone);
      const oldScaleX = newRect.width / Math.max(oldRect.width, 1);
      const oldScaleY = newRect.height / Math.max(oldRect.height, 1);
      const newScaleX = oldRect.width / Math.max(newRect.width, 1);
      const newScaleY = oldRect.height / Math.max(newRect.height, 1);
      animations.push(
        snapshot.clone.animate([
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1, 1)' },
          { opacity: 0, transform: `translate3d(${newRect.left - oldRect.left}px, ${newRect.top - oldRect.top}px, 0) scale(${oldScaleX}, ${oldScaleY})` }
        ], { duration, easing, fill: 'forwards' }).finished,
        next.clone.animate([
          { opacity: 0, transform: `translate3d(${oldRect.left - newRect.left}px, ${oldRect.top - newRect.top}px, 0) scale(${newScaleX}, ${newScaleY})` },
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1, 1)' }
        ], { duration, easing, fill: 'forwards' }).finished
      );
    });
    Promise.allSettled(animations).then(() => {
      [...oldSnapshots, ...newSnapshots].forEach(snapshot => snapshot.clone.remove());
      document.body.classList.remove('drawer-flip-transition');
    });
  }

  function runDrawerStateTransition(applyState) {
    startDrawerTransition();
    if (!canUseDrawerViewTransition()) {
      if (canUseDrawerFlipTransition()) {
        runDrawerFlipTransition(applyState);
        return;
      }
      applyState();
      return;
    }
    document.body.classList.add('drawer-view-transition');
    const transition = document.startViewTransition(applyState);
    transition.finished.then(() => {
      document.body.classList.remove('drawer-view-transition');
    }, () => {
      document.body.classList.remove('drawer-view-transition');
    });
  }

  function syncPanelButtons() {
    $$('[data-panel]').forEach(button => {
      const panel = document.getElementById(button.dataset.panel);
      button.classList.toggle('is-active', Boolean(panel?.classList.contains('is-open')));
      button.setAttribute('aria-pressed', String(Boolean(panel?.classList.contains('is-open'))));
    });
  }

  function updatePanelState({ animateDrawer = false } = {}) {
    const openPanels = $$('.side-panel.is-open');
    const modalOpen = openPanels.some(panel => getPanelSide(panel) === 'modal');
    const leftOpen = openPanels.some(panel => getPanelSide(panel) === 'left');
    const rightOpen = openPanels.some(panel => getPanelSide(panel) === 'right');
    const drawerStateChanged = document.body.classList.contains('drawer-left-open') !== leftOpen
      || document.body.classList.contains('drawer-right-open') !== rightOpen;
    const applyState = () => {
      panelScrim.hidden = !modalOpen;
      document.body.classList.toggle('panel-open', openPanels.length > 0);
      document.body.classList.toggle('modal-open', modalOpen);
      document.body.classList.toggle('drawer-left-open', leftOpen);
      document.body.classList.toggle('drawer-right-open', rightOpen);
      syncPanelButtons();
    };
    if (animateDrawer && drawerStateChanged) {
      runDrawerStateTransition(applyState);
    } else {
      applyState();
    }
  }

  function closePanels(side = null, options = {}) {
    const { animateDrawer = true } = options;
    const closingDrawer = $$('.side-panel.is-open').some(panel => {
      const panelSide = getPanelSide(panel);
      return isDrawerSide(panelSide) && (!side || panelSide === side);
    });
    $$('.side-panel.is-open').forEach(panel => {
      if (side && getPanelSide(panel) !== side) return;
      panel.classList.remove('is-open');
      panel.setAttribute('aria-hidden', 'true');
    });
    if (!side || side === 'right') hideTravelConfirm();
    updatePanelState({ animateDrawer: animateDrawer && closingDrawer });
  }

  function openPanel(id, options = {}) {
    const panel = document.getElementById(id);
    if (!panel) return;
    const side = getPanelSide(panel);
    const drawerLocked = drawerTransitioning || document.body.classList.contains('drawer-transitioning');
    if (!options.fromQueue && isDrawerSide(side) && drawerLocked && !panel.classList.contains('is-open')) {
      queuedDrawerRequest = { id, options };
      return;
    }
    const sameSideDrawerOpen = isDrawerSide(side)
      && $$('.side-panel.is-open').some(openPanel => getPanelSide(openPanel) === side);
    if (panel.classList.contains('is-open')) {
      if (options.forceOpen) {
        updatePanelState();
        return;
      }
      closePanels(side);
      return;
    }
    if (side === 'modal') closePanels();
    else closePanels(side, { animateDrawer: !sameSideDrawerOpen });
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false');
    updatePanelState({ animateDrawer: isDrawerSide(side) && !sameSideDrawerOpen });
    $('.close-panel', panel)?.focus();
  }

  function renderCharacterProfile(characterId) {
    const profile = characterProfiles[characterId];
    if (!profile) return false;

    activeCharacterId = characterId;
    const panel = $('#characterPanel');
    panel.style.setProperty('--profile-color', profile.color);
    $('#profilePortrait').style.setProperty('--portrait', profile.portrait);
    $('#profileInitial').textContent = profile.initial;
    $('#profileRole').textContent = profile.role;
    $('#profileName').textContent = profile.name;
    $('#profileQuote').textContent = profile.quote;
    $('#profileSummary').textContent = profile.summary;

    const meters = $('#profileMeters');
    meters.replaceChildren(...profile.meters.map(meter => {
      const row = document.createElement('div');
      const labelRow = document.createElement('span');
      const label = document.createElement('span');
      const value = document.createElement('b');
      const track = document.createElement('i');
      const fill = document.createElement('em');
      label.textContent = meter.label;
      value.textContent = meter.value;
      track.className = meter.tone;
      fill.style.width = `${meter.percent}%`;
      track.append(fill);
      labelRow.append(label, value);
      row.append(labelRow, track);
      return row;
    }));

    const facts = $('#profileFacts');
    facts.replaceChildren(...profile.facts.map(([label, value]) => {
      const cell = document.createElement('div');
      const term = document.createElement('span');
      const detail = document.createElement('b');
      term.textContent = label;
      detail.textContent = value;
      cell.append(term, detail);
      return cell;
    }));

    const tags = $('#profileTags');
    tags.replaceChildren(...profile.tags.map(tag => {
      const node = document.createElement('span');
      node.textContent = tag.label;
      node.classList.toggle('negative-tag', Boolean(tag.negative));
      return node;
    }));
    return true;
  }

  function markTabs(group, activeTab) {
    $$(`[data-tabs="${group}"] button`).forEach(button => {
      button.classList.toggle('active', button.dataset.tab === activeTab);
    });
  }

  function renderCharacterTab(tab = 'overview') {
    markTabs('character', tab);
    if (tab === 'overview') {
      characterOverview.hidden = false;
      characterTabContent.hidden = true;
      return;
    }

    const items = profileTabs[activeCharacterId]?.[tab] || [];

    characterOverview.hidden = true;
    characterTabContent.hidden = false;
    characterTabContent.replaceChildren();

    const list = document.createElement('div');
    list.className = 'option-list';
    list.replaceChildren(...items.map(item => makeOptionCard({
      label: item.name,
      meta: item.meta,
      text: item.text,
      prompt: tab === 'abilities'
        ? buildUsePrompt(activeCharacterId, 'ability', item.name)
        : tab === 'gear'
          ? item.prompt
          : item.prompt,
      characterId: item.characterId
    })));

    characterTabContent.append(list);
  }

  function openCharacterProfile(characterId) {
    if (!renderCharacterProfile(characterId)) return;
    renderCharacterTab('overview');
    openPanel('characterPanel', { forceOpen: true });
  }

  function renderJournalTab(tab = 'quests') {
    const view = journalViews[tab] || journalViews.quests;
    markTabs('journal', tab);
    journalSummary.replaceChildren();
    for (let index = 0; index < view.summary.length; index += 2) {
      const strong = document.createElement('strong');
      const span = document.createElement('span');
      strong.textContent = view.summary[index];
      span.textContent = view.summary[index + 1];
      journalSummary.append(strong, span);
    }

    journalContent.className = tab === 'timeline' ? 'quest-list timeline-list' : 'quest-list';
    if (tab === 'timeline') {
      journalContent.replaceChildren(...view.entries.map((entry, index) => {
        const item = document.createElement('article');
        item.className = `timeline-entry${index === view.entries.length - 1 ? ' expanded' : ''}`;
        const button = document.createElement('button');
        button.className = 'timeline-toggle';
        const badge = document.createElement('span');
        badge.className = `quest-index ${entry.tone || ''}`.trim();
        badge.textContent = entry.badge;
        const copy = document.createElement('div');
        const title = document.createElement('strong');
        const text = document.createElement('p');
        const note = document.createElement('small');
        title.textContent = entry.title;
        text.textContent = entry.text;
        note.textContent = entry.note;
        copy.append(title, text, note);
        button.append(badge, copy);
        const detail = document.createElement('p');
        detail.className = 'timeline-summary';
        detail.textContent = entry.summary;
        const writeAction = document.createElement('button');
        writeAction.className = 'timeline-action';
        writeAction.textContent = '写入行动';
        writeAction.addEventListener('click', (event) => {
          event.stopPropagation();
          setActionPrompt(entry.prompt || `围绕时间线节点“${entry.title}”继续行动。`);
          closePanels();
        });
        button.addEventListener('click', () => item.classList.toggle('expanded'));
        item.append(button, detail, writeAction);
        return item;
      }));
      return;
    }

    journalContent.replaceChildren(...view.entries.map((entry, index) => {
      const button = document.createElement('button');
      button.className = `quest${entry.id === activeQuestId || (!entry.id && index === 0) ? ' active' : ''}`;
      const badge = document.createElement('span');
      badge.className = `quest-index ${entry.tone || ''}`.trim();
      badge.textContent = entry.badge;
      const copy = document.createElement('div');
      const title = document.createElement('strong');
      const text = document.createElement('p');
      const note = document.createElement('small');
      title.textContent = entry.title;
      text.textContent = entry.text;
      note.textContent = entry.note;
      copy.append(title, text, note);
      const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', '#i-chevron');
      chevron.append(use);
      button.append(badge, copy, chevron);
      button.addEventListener('click', () => {
        $$('.quest', journalContent).forEach(item => item.classList.remove('active'));
        button.classList.add('active');
        if (entry.id) {
          openQuestDetail(entry.id);
          return;
        }
        if (entry.characterId) {
          openCharacterProfile(entry.characterId);
          return;
        }
        if (entry.locationId) {
          openPanel('mapPanel');
          renderMapDetail(entry.locationId);
          return;
        }
        if (entry.prompt) setActionPrompt(entry.prompt);
        else toast(entry.note, entry.title);
      });
      return button;
    }));
  }

  function renderMapDetail(locationId = 'archive') {
    const location = mapLocations[locationId] || mapLocations.archive;
    const animateChange = mapDetailHasRendered && mapDetail.dataset.locationId !== locationId;
    $$('.map-node').forEach(node => node.classList.toggle('selected', node.dataset.location === locationId));
    mapDetail.dataset.locationId = locationId;
    if (animateChange) mapDetail.classList.add('is-updating');
    mapDetail.replaceChildren();
    mapTravelSlot.replaceChildren();
    mapDetail.classList.remove('can-travel');
    hideTravelConfirm();

    const kicker = document.createElement('span');
    kicker.className = 'section-kicker';
    kicker.textContent = location.status;
    const title = document.createElement('h3');
    title.textContent = location.name;
    const text = document.createElement('p');
    text.textContent = location.text;
    mapDetail.append(kicker, title, text);
    if (locationId !== currentLocationId) {
      const button = document.createElement('button');
      button.className = 'map-travel-button';
      button.textContent = '旅行';
      mapDetail.classList.add('can-travel');
      button.addEventListener('click', event => {
        event.stopPropagation();
        showTravelConfirm(locationId);
      });
      mapDetail.append(button);
    }
    mapDetail.onclick = () => openLocationDetail(locationId);
    mapDetailHasRendered = true;
    if (animateChange) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => mapDetail.classList.remove('is-updating'));
      });
    }
  }

  function syncCurrentMapNode() {
    $$('.map-node').forEach(node => {
      const isCurrent = node.dataset.location === currentLocationId;
      node.classList.toggle('current', isCurrent);
      const label = $('small', node);
      if (label) label.textContent = isCurrent ? '当前位置' : (mapLocations[node.dataset.location]?.status || label.textContent);
    });
  }

  function showTravelConfirm(locationId) {
    const location = mapLocations[locationId] || mapLocations.archive;
    pendingTravelLocationId = locationId;
    mapTravelTitle.textContent = `前往：${location.name}`;
    mapTravelText.textContent = protagonistDead
      ? '维克托已经死亡，确认后会把无法移动写入行动结果。'
      : `确认后小队会直接移动到${location.name}，无需再从输入框发送行动。`;
    mapTravelConfirm.hidden = false;
    mapPanel?.classList.add('has-travel-confirm');
    confirmTravelButton.focus({ preventScroll: true });
  }

  function hideTravelConfirm() {
    pendingTravelLocationId = null;
    if (mapTravelConfirm) mapTravelConfirm.hidden = true;
    mapPanel?.classList.remove('has-travel-confirm');
  }

  function executeTravel(locationId) {
    const location = mapLocations[locationId] || mapLocations.archive;
    hideTravelConfirm();
    closeDetailSheet();
    closePanels('right');

    if (protagonistDead) {
      appendDirectActionResult(`尝试前往${location.name}`, {
        type: 'event',
        variant: 'death',
        icon: '†',
        title: '无法移动',
        text: `维克托已经死亡，主控角色无法带领小队前往${location.name}。需要先处理死亡状态、切换视角或从检查点继续。`
      });
      toast('主控角色死亡，无法移动', '地图');
      return;
    }

    currentLocationId = locationId;
    syncCurrentMapNode();
    appendDirectActionResult(`前往${location.name}`, {
      type: 'event',
      variant: 'travel',
      icon: '↗',
      title: '小队移动',
      text: `小队离开当前地点，沿着赤潮边缘前往${location.name}。${location.text}`
    });
    toast(`已前往${location.name}`, '地图');
  }

  function openLocationDetail(locationId = 'archive') {
    const location = mapLocations[locationId] || mapLocations.archive;
    detailSheetKicker.textContent = location.status;
    detailSheetTitle.textContent = location.name;
    detailSheetBody.replaceChildren();

    const summary = document.createElement('section');
    summary.className = 'detail-summary';
    summary.innerHTML = `<p>${location.text}</p><p><b>行动提示：</b>${location.prompt}</p>`;

    const actions = document.createElement('div');
    actions.className = 'detail-actions';
    if (locationId !== currentLocationId) {
      const travel = document.createElement('button');
      travel.textContent = '旅行';
      travel.addEventListener('click', () => {
        showTravelConfirm(locationId);
        closeDetailSheet();
      });
      actions.append(travel);
    }

    detailSheetBody.append(summary, actions);
    detailSheet.hidden = false;
    document.body.classList.add('detail-open');
    $('.close-sheet', detailSheet)?.focus({ preventScroll: true });
  }

  function setMapZoom(nextZoom) {
    mapZoom = Math.max(0.82, Math.min(1.85, nextZoom));
    mapCanvas?.style.setProperty('--map-scale', mapZoom.toFixed(2));
  }

  function setMapPan(x, y) {
    mapPanX = Math.max(-260, Math.min(260, x));
    mapPanY = Math.max(-220, Math.min(220, y));
    mapCanvas?.style.setProperty('--map-pan-x', `${mapPanX}px`);
    mapCanvas?.style.setProperty('--map-pan-y', `${mapPanY}px`);
  }

  function handleMapWheel(event) {
    event.preventDefault();
    const direction = event.deltaY < 0 ? 1 : -1;
    setMapZoom(mapZoom + direction * 0.08);
  }

  function startMapDrag(event) {
    if (event.button !== 0 || event.target.closest('.map-node')) return;
    mapDragStart = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      panX: mapPanX,
      panY: mapPanY
    };
    mapViewport.classList.add('is-dragging');
    mapViewport.setPointerCapture(event.pointerId);
  }

  function moveMapDrag(event) {
    if (!mapDragStart || event.pointerId !== mapDragStart.pointerId) return;
    event.preventDefault();
    setMapPan(mapDragStart.panX + event.clientX - mapDragStart.x, mapDragStart.panY + event.clientY - mapDragStart.y);
  }

  function endMapDrag(event) {
    if (!mapDragStart || event.pointerId !== mapDragStart.pointerId) return;
    mapDragStart = null;
    mapViewport.classList.remove('is-dragging');
    if (mapViewport.hasPointerCapture(event.pointerId)) mapViewport.releasePointerCapture(event.pointerId);
  }

  function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function enhanceCharacterMentions(root, options = {}) {
    const interactive = options.interactive !== false;
    const npcIds = Object.keys(characterProfiles);
    const byName = new Map(npcIds.map(id => [characterProfiles[id].shortName, id]));
    const pattern = new RegExp(`(${[...byName.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp).join('|')})`, 'g');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const textNodes = [];

    while (walker.nextNode()) {
      const node = walker.currentNode;
      const blockedSelector = interactive
        ? '.character-link, .character-name, button, a, script, style'
        : '.character-link, .character-name, script, style';
      if (node.parentElement?.closest(blockedSelector)) continue;
      if (pattern.test(node.textContent)) textNodes.push(node);
      pattern.lastIndex = 0;
    }

    textNodes.forEach(node => {
      const fragment = document.createDocumentFragment();
      let cursor = 0;
      node.textContent.replace(pattern, (name, _match, offset) => {
        fragment.append(document.createTextNode(node.textContent.slice(cursor, offset)));
        const characterId = byName.get(name);
        const mark = document.createElement(interactive ? 'button' : 'span');
        mark.className = interactive ? 'character-link' : 'character-name';
        mark.style.setProperty('--character-color', characterProfiles[characterId].color);
        mark.textContent = name;
        if (interactive) {
          mark.type = 'button';
          mark.dataset.characterId = characterId;
          mark.title = name;
          mark.setAttribute('aria-label', name);
        }
        fragment.append(mark);
        cursor = offset + name.length;
        return name;
      });
      fragment.append(document.createTextNode(node.textContent.slice(cursor)));
      node.replaceWith(fragment);
      pattern.lastIndex = 0;
    });
  }

  $$('[data-panel]').forEach(button => button.addEventListener('click', () => openPanel(button.dataset.panel)));
  $$('.close-panel').forEach(button => button.addEventListener('click', () => {
    const panel = button.closest('.side-panel');
    closePanels(panel ? getPanelSide(panel) : null);
  }));
  panelScrim.addEventListener('click', () => closePanels());
  storyStage?.addEventListener('click', event => {
    const drawerOpen = document.body.classList.contains('drawer-left-open') || document.body.classList.contains('drawer-right-open');
    if (!drawerOpen) return;
    if (event.target.closest('.story-toolbar, .story-party, .floating-reader-controls')) return;
    closePanels();
  });

  $$('[data-tabs="character"] button').forEach(button => {
    button.addEventListener('click', () => renderCharacterTab(button.dataset.tab));
  });
  $$('[data-tabs="journal"] button').forEach(button => {
    button.addEventListener('click', () => renderJournalTab(button.dataset.tab));
  });

  $$('.party-card').forEach(card => card.addEventListener('click', () => {
    $$('.party-card').forEach(item => item.classList.remove('active'));
    card.classList.add('active');
    openCharacterProfile(card.dataset.characterId);
  }));

  $$('.relation-row').forEach(row => {
    row.addEventListener('click', () => openCharacterProfile(row.dataset.characterId));
  });

  storyFeed.addEventListener('click', event => {
    const link = event.target.closest('.character-link');
    if (link) {
      event.preventDefault();
      event.stopPropagation();
      openCharacterProfile(link.dataset.characterId);
    }
  });
  storyFeed.addEventListener('keydown', event => {
    const link = event.target.closest('.character-link');
    if (!link || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    openCharacterProfile(link.dataset.characterId);
  });
  $$('.map-node').forEach(node => {
    node.addEventListener('click', () => renderMapDetail(node.dataset.location));
  });
  confirmTravelButton?.addEventListener('click', () => {
    if (pendingTravelLocationId) executeTravel(pendingTravelLocationId);
  });
  cancelTravelButton?.addEventListener('click', hideTravelConfirm);
  mapViewport?.addEventListener('wheel', handleMapWheel, { passive: false });
  mapViewport?.addEventListener('pointerdown', startMapDrag);
  mapViewport?.addEventListener('pointermove', moveMapDrag);
  mapViewport?.addEventListener('pointerup', endMapDrag);
  mapViewport?.addEventListener('pointercancel', endMapDrag);

  const storySizePresets = { small: 16, medium: 18, large: 21 };

  function applyStoryTypography(size) {
    const nextSize = Math.max(15, Math.min(23, Number(size) || storySizePresets.medium));
    const nextMeasure = Math.round(760 + (nextSize - storySizePresets.medium) * 10);
    document.documentElement.style.setProperty('--story-size', `${nextSize}px`);
    document.documentElement.style.setProperty('--story-measure', `${nextMeasure}px`);
    $$('.segmented [data-size]').forEach(button => {
      button.classList.toggle('active', storySizePresets[button.dataset.size] === nextSize);
    });
  }

  function setStorySize(size) {
    applyStoryTypography(storySizePresets[size] || storySizePresets.medium);
  }

  $('#decreaseFont').addEventListener('click', () => {
    const current = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--story-size')) || 18;
    applyStoryTypography(current - 1);
  });
  $('#increaseFont').addEventListener('click', () => {
    const current = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--story-size')) || 18;
    applyStoryTypography(current + 1);
  });
  $$('.segmented [data-size]').forEach(button => button.addEventListener('click', () => setStorySize(button.dataset.size)));

  $('#toggleFocus').addEventListener('click', (event) => {
    const enabled = document.body.classList.toggle('focus-mode');
    event.currentTarget.setAttribute('aria-pressed', String(enabled));
    event.currentTarget.textContent = enabled ? '退出沉浸' : '沉浸阅读';
  });

  $('#motionSetting').addEventListener('change', event => document.body.classList.toggle('reduced-motion', event.target.checked));
  $('#contrastSetting').addEventListener('change', event => document.body.classList.toggle('high-contrast', event.target.checked));
  $('#quickSave').addEventListener('click', () => toast(`检查点已创建 · ${getCurrentTurnLabel()}`, '已保存'));
  $('#bookmarkScene')?.addEventListener('click', () => toast('此刻已加入时间线', '标记'));
  $('#openActiveQuest').addEventListener('click', () => openQuestDetail(activeQuestId));
  $('#openClueChain')?.addEventListener('click', () => openQuickSheet('clue'));
  $('#openRolls')?.addEventListener('click', () => openQuickSheet('rolls'));
  $$('[data-sheet]').forEach(button => {
    button.addEventListener('click', () => openQuickSheet(button.dataset.sheet));
  });
  $$('[data-close-sheet]').forEach(button => button.addEventListener('click', closeQuickSheet));
  $$('[data-close-detail]').forEach(button => button.addEventListener('click', closeDetailSheet));

  $$('.suggestions [data-prompt]').forEach(button => button.addEventListener('click', () => {
    setActionPrompt(button.dataset.prompt, false);
  }));

  actionInput.addEventListener('input', () => {
    actionInput.style.height = 'auto';
    actionInput.style.height = `${Math.min(actionInput.scrollHeight, 104)}px`;
  });

  function submitAction() {
    const value = actionInput.value.trim();
    if (!value) {
      toast('先描述一个行动');
      actionInput.focus();
      return;
    }

    const action = createPlayerActionCard(value);

    const turnMarker = buildTurnMarker();
    const waitingMarker = [...storyFeed.querySelectorAll('.action-waiting')].pop();
    if (waitingMarker) {
      waitingMarker.replaceWith(turnMarker, action);
    } else {
      storyFeed.append(turnMarker, action);
    }

    actionInput.value = '';
    actionInput.style.height = '';
    action.scrollIntoView({ behavior: document.body.classList.contains('reduced-motion') ? 'auto' : 'smooth', block: 'center' });
    toast('行动已写入演示回合', '原型');
    window.setTimeout(() => openBeatQueue(actionResponseBeats, { commit: true }), 650);
  }

  $('#sendAction').addEventListener('click', submitAction);
  actionInput.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submitAction();
    }
  });

  document.addEventListener('keydown', event => {
    const typing = ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (event.key === 'Escape') {
      if (!detailSheet.hidden) closeDetailSheet();
      else if (!quickSheet.hidden) closeQuickSheet();
      else if (!dialogueLayer.hidden) return;
      else closePanels();
    }
    if (!typing && event.code === 'Space' && !dialogueLayer.hidden) {
      event.preventDefault();
      advanceDialogue();
    }
    if (!typing && event.key.toLowerCase() === 'p' && !dialogueLayer.hidden) setAutoplay(!autoplay);
  });

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    $('#motionSetting').checked = true;
    document.body.classList.add('reduced-motion');
  }

  $$('.story-feed .narration').forEach(enhanceCharacterMentions);
  renderCharacterProfile(activeCharacterId);
  renderActiveObjective();
  renderJournalTab('quests');
  renderMapDetail('archive');
  startDemoScene();
})();
