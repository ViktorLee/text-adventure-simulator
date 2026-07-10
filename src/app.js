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
  const activeObjectiveTitle = $('#activeObjectiveTitle');
  const activeObjectiveText = $('#activeObjectiveText');
  const activeObjectiveCurrentStep = $('#activeObjectiveCurrentStep');
  const DRAWER_TRANSITION_MS = 420;
  const DRAWER_RIGHT_TRANSITION_MS = 520;
  let drawerTransitionTimer = 0;
  let drawerTransitioning = false;
  let queuedDrawerRequest = null;

  const dialogues = [
    {
      characterId: 'mira',
      speaker: '艾蕾娜',
      color: '#d7799e',
      delivery: '把绯纱放在银托盘上，先把线尾留给你',
      text: '条件先说清。绯纱今晚能替你挡下一次强制命令；你说“止”，它立刻松开。你没有亲口确认的命令，对你无效。',
      initial: '艾',
      portrait: 'linear-gradient(145deg,#6b2c4a,#241a2d 62%,#0b0e12)',
      asset: 'assets/portraits/mira-dialogue.jpg'
    },
    {
      characterId: 'lorne',
      speaker: '卡斯帕',
      color: '#dfaa59',
      delivery: '把封蜡判词摊在内门钥匙旁',
      text: '圣庭要你交回禁印。按这份判词，交还以后你得回去完成一年审讯服役。你可以拒绝，但今晚离开镜宫的路会由我决定。',
      initial: '卡',
      portrait: 'linear-gradient(145deg,#806234,#24262c 62%,#0b0e12)',
      asset: 'assets/portraits/lorne-dialogue.jpg'
    },
    {
      characterId: 'seran',
      speaker: '瑟兰',
      color: '#65c7bd',
      delivery: '把空白誓纸、针线和终止词卡摆成一列',
      text: '我会把三件事写在纸上：谁能发令、怎么撤回、违约谁承担。没有写进去的话，绯纱不会替任何人执行。',
      initial: '瑟',
      portrait: 'linear-gradient(145deg,#1f5e62,#1d252d 62%,#0b0e12)',
      asset: 'assets/portraits/seran-dialogue.jpg'
    },
    {
      characterId: 'mira',
      speaker: '艾蕾娜',
      color: '#d7799e',
      delivery: '等瑟兰写完第一条终止规则后，抬眼看你',
      text: '第一条已经写好：维克托说“止”，绯纱和任何由它传出的命令都会立即失效。第二条留给你决定：谁可以在危险时对你下保护命令？',
      initial: '艾',
      portrait: 'linear-gradient(145deg,#6b2c4a,#241a2d 62%,#0b0e12)',
      asset: 'assets/portraits/mira-dialogue.jpg'
    },
    {
      characterId: 'lorne',
      speaker: '卡斯帕',
      color: '#dfaa59',
      delivery: '指节压住判词，却没有再碰内门钥匙',
      text: '你们把这场交易说得太干净了。可禁印一旦离开镜宫，圣庭仍会追你。把它交给我，我可以把判词里的服役期限减半。',
      initial: '卡',
      portrait: 'linear-gradient(145deg,#806234,#24262c 62%,#0b0e12)',
      asset: 'assets/portraits/lorne-dialogue.jpg'
    },
    {
      characterId: 'seran',
      speaker: '瑟兰',
      color: '#65c7bd',
      delivery: '用银针挑开判词第二页新添的墨线',
      text: '判词第二页有一行被后加的墨水。它把“协助追缴”改成了“永久服役”。卡斯帕知道这一行存在，所以才不肯让你把封蜡拆开。',
      initial: '瑟',
      portrait: 'linear-gradient(145deg,#1f5e62,#1d252d 62%,#0b0e12)',
      asset: 'assets/portraits/seran-dialogue.jpg'
    },
    {
      characterId: 'lorne',
      speaker: '卡斯帕',
      color: '#dfaa59',
      delivery: '沉默很久后，把钥匙推到桌子中央',
      text: '好，我承认那行字是我添的。它给我一个能把你带回圣庭的理由。钥匙在这里；你想看禁印，就自己进去看清楚。',
      initial: '卡',
      portrait: 'linear-gradient(145deg,#806234,#24262c 62%,#0b0e12)',
      asset: 'assets/portraits/lorne-dialogue.jpg'
    },
    {
      characterId: 'mira',
      speaker: '艾蕾娜',
      color: '#d7799e',
      delivery: '在内门前拦住你一瞬，又把手收回去',
      text: '进去以前听我一句：我想握住你的线尾，是因为我愿意替你挡人，不是因为我想替你活。你可以把这个位置给我，也可以一个人走进去。',
      initial: '艾',
      portrait: 'linear-gradient(145deg,#6b2c4a,#241a2d 62%,#0b0e12)',
      asset: 'assets/portraits/mira-dialogue.jpg'
    },
    {
      characterId: 'seran',
      speaker: '瑟兰',
      color: '#65c7bd',
      delivery: '让禁印的黑色纹路在银托盘上逐一显形',
      text: '禁印只记录一件事：最后是谁自愿承担后果。它不会替你选人，也不会替你原谅谁。你带走它、毁掉它、交给别人，都得由你自己签字。',
      initial: '瑟',
      portrait: 'linear-gradient(145deg,#1f5e62,#1d252d 62%,#0b0e12)',
      asset: 'assets/portraits/seran-dialogue.jpg'
    }
  ];

  const openingBeats = [
    { type: 'narration', speaker: '镜宫记录', delivery: '赤烛城 · 镜宫会馆', text: '赤烛城的镜宫会馆把所有窗都钉死了。维克托带着从圣庭逃出来的未完成禁印来到这里：它能改写一条契约，也能把使用它的代价记在某个人身上。午夜以前，他必须决定禁印交给谁，或者是否带着它离开。' },
    { type: 'dialogue', dialogueIndex: 0 },
    { type: 'narration', speaker: '镜宫记录', delivery: '规则摆上桌面', text: '绯纱的另一端、圣庭的封蜡判词和内门钥匙都在同一张桌上。艾蕾娜提供保护，瑟兰负责把规则写成有效契约，卡斯帕则要维克托交回禁印并回圣庭服役。' },
    { type: 'dialogue', dialogueIndex: 2 },
    { type: 'narration', speaker: '镜宫记录', delivery: '明确的第一步', text: '内门后放着禁印本体。先谈清绯纱的终止条件，再拆开判词确认圣庭真正的要求，维克托就能拿到进入内门的理由。' },
    { type: 'dialogue', dialogueIndex: 1 }
  ];

  const actionResponseBeats = [
    [
      { type: 'narration', speaker: '镜宫记录', delivery: '第一轮行动', text: '维克托的第一轮行动把谈判从试探拉回了规则。瑟兰要求每个人把想要的东西说清楚：艾蕾娜想得到一次被主动确认的信任，卡斯帕想拿回禁印，维克托则要保留随时退出的权利。' },
      { type: 'dialogue', dialogueIndex: 3 },
      { type: 'narration', speaker: '镜宫记录', delivery: '写入的条款', text: '瑟兰在誓纸上写下第一条有效条款：维克托说出终止词后，绯纱立刻松开，任何人都不能把拒绝算作违约或惩罚。红线因此从一件暧昧的承诺，变成了一件边界明确的工具。' },
      { type: 'dialogue', dialogueIndex: 4 },
      { type: 'narration', speaker: '镜宫记录', delivery: '下一步很清楚', text: '卡斯帕仍握着判词，但他已经不能把“保护”包装成逼迫。下一轮可以直接拆开判词，追问他想用禁印换走什么，或者要求瑟兰补完第二条保护命令。' }
    ],
    [
      { type: 'narration', speaker: '镜宫记录', delivery: '第二轮行动', text: '第二轮行动把所有人的注意力压到封蜡判词上。封蜡被拆开后，纸上写得很直接：圣庭要求维克托交回禁印，并以“协助追缴”为名把他带回去。' },
      { type: 'dialogue', dialogueIndex: 5 },
      { type: 'narration', speaker: '镜宫记录', delivery: '判词露出破绽', text: '新添的墨线还没有完全干透。它把原本一年期的协助义务改成永久服役，也意味着卡斯帕想利用禁印，把维克托重新变成可以被长期命令的人。艾蕾娜和瑟兰都看见了这份伪造。' },
      { type: 'dialogue', dialogueIndex: 6 },
      { type: 'narration', speaker: '镜宫记录', delivery: '内门已经打开', text: '钥匙现在放在维克托能碰到的位置。下一轮的重点也变得明确：进入内门确认禁印的真实规则，再决定是否让任何人获得那条保护命令。' }
    ],
    [
      { type: 'narration', speaker: '镜宫记录', delivery: '第三轮行动', text: '第三轮行动让维克托来到内门后的银台前。禁印没有攻击任何人，也没有替谁表态；它只是把一行行旧契约投到镜面上，等维克托确认哪一份还算数。' },
      { type: 'dialogue', dialogueIndex: 7 },
      { type: 'narration', speaker: '镜宫记录', delivery: '禁印的真实代价', text: '瑟兰确认了禁印的用法：它可以让一条被清醒同意的规则生效到午夜，但会把由此造成的后果记在最后签字的人身上。谁拿到红线，谁也得准备承担那份保护带来的责任。' },
      { type: 'dialogue', dialogueIndex: 8 },
      { type: 'narration', speaker: '镜宫记录', delivery: '把决定留在你手里', text: '现在的选择很具体：带着禁印离开、当场毁掉它、把它交给艾蕾娜保管，或者逼卡斯帕用撤销判词来交换。场景会继续回应维克托的行动，不会替他决定该相信谁。' }
    ]
  ];

  const characterProfiles = {
    cyrus: {
      name: '维克托·奈尔', shortName: '维克托', initial: '维', color: '#b987d7',
      role: '契印逃亡者 · 受审者', quote: '“我能把手交出去，但由我决定交给谁。”',
      portrait: 'linear-gradient(145deg,#6a3f75,#1b2028 62%,#0b0e12)',
      meters: [
        { label: '生命', value: '31 / 64', percent: 48, tone: '' },
        { label: '意志', value: '34 / 46', percent: 74, tone: 'teal' },
        { label: '禁印', value: '未归还', percent: 58, tone: 'violet' }
      ],
      facts: [['身份','契印逃亡者'],['出身','赤烛城'],['专长','旧誓反制'],['持有','未完成禁印'],['立场','待定'],['秘密','仍想回到镜宫']],
      tags: [{ label: '旧审讯印', negative: true }, { label: '权力交换' }, { label: '拒绝权在手' }],
      summary: '维克托从圣庭带走了一枚未完成的禁印，也带走了自己的一段命令权。镜宫的私宴给了他一次重谈规则的机会。'
    },
    mira: {
      name: '艾蕾娜·绯港', shortName: '艾蕾娜', initial: '艾', color: '#d7799e',
      role: '镜宫主人 · 危险盟友', quote: '“我不替你做决定。我只想成为你每次决定之前，最难忽略的人。”',
      portrait: 'linear-gradient(145deg,#6b2c4a,#241a2d 62%,#0b0e12)',
      meters: [
        { label: '可见伤势', value: '无', percent: 100, tone: 'violet' },
        { label: '对你的索取', value: '克制', percent: 72, tone: '' },
        { label: '绯纱契约', value: '1 / 4', percent: 25, tone: 'teal' }
      ],
      facts: [['身份','镜宫主人'],['出身','绯港'],['专长','契约诱导'],['道具','绯纱'],['立场','盟友'],['秘密','想得到允许']],
      tags: [{ label: '危险亲密' }, { label: '命令权可撤回' }, { label: '占有欲', negative: true }],
      summary: '艾蕾娜经营镜宫，也经营每个人不愿说出口的交换。她递出绯纱前会先问允许，代价则从不替任何人隐瞒。'
    },
    lorne: {
      name: '卡斯帕·沃恩', shortName: '卡斯帕', initial: '卡', color: '#dfaa59',
      role: '圣庭审判官 · 敌对', quote: '“供词最诚实的时候，往往是在某人终于承认自己想被命令。”',
      portrait: 'linear-gradient(145deg,#806234,#24262c 62%,#0b0e12)',
      meters: [
        { label: '生命', value: '58 / 76', percent: 76, tone: '' },
        { label: '控制欲', value: '高涨', percent: 86, tone: 'violet' },
        { label: '破绽', value: '判词在手', percent: 38, tone: 'teal' }
      ],
      facts: [['身份','圣庭审判官'],['出身','赤烛城'],['专长','诱导审讯'],['武器','银钉圣鞭'],['立场','敌对'],['弱点','自负']],
      tags: [{ label: '敌意' }, { label: '擅长施压' }, { label: '可被挑衅', negative: true }],
      summary: '卡斯帕奉命追回禁印，却把公事带进了镜宫私宴。他熟悉维克托的旧伤，也相信羞辱能比判词更快得到答案。'
    },
    seran: {
      name: '瑟兰', shortName: '瑟兰', initial: '瑟', color: '#65c7bd',
      role: '缝誓医师 · 交易中', quote: '“我只治疗说清楚的代价，含糊的愿望留给你们自己流血。”',
      portrait: 'linear-gradient(145deg,#1f5e62,#1d252d 62%,#0b0e12)',
      meters: [
        { label: '生命', value: '44 / 66', percent: 67, tone: 'teal' },
        { label: '冷静', value: '稳定', percent: 82, tone: '' },
        { label: '缝誓线', value: '4 / 5', percent: 80, tone: 'violet' }
      ],
      facts: [['身份','缝誓医师'],['出身','内廷区'],['专长','契约修复'],['工具','缝誓线'],['立场','交易'],['底线','明确同意']],
      tags: [{ label: '中立' }, { label: '写规则的人' }, { label: '报酬明确' }],
      summary: '瑟兰替镜宫和圣庭收拾过无数失控的契约。他不会替任何人选择，却会让每一句选择留下足够清晰的后果。'
    }
  };

  const profileTabs = {
    cyrus: {
      abilities: [
        { name: '禁印反制', meta: '控制 · 高风险', text: '把一条被强加的命令折回来源，代价是暴露自己仍在乎什么。' },
        { name: '旧誓回声', meta: '洞察 · 私密', text: '从触碰过的契约里听见曾被承认的欲望与拒绝。' }
      ],
      relations: [
        { name: '艾蕾娜', text: '她愿意给你命令权，也要求你亲口划出边界。', characterId: 'mira' },
        { name: '卡斯帕', text: '他把你当成一份尚未盖章的旧案。', characterId: 'lorne' },
        { name: '瑟兰', text: '他会让每一条规则都能被追溯。', characterId: 'seran' }
      ],
      gear: [
        { name: '断裂腕扣', meta: '手部槽 · 已佩戴', text: '圣庭留下的旧物，会在命令靠近时发热。' },
        { name: '未完成禁印', meta: '核心槽 · 已携带', text: '能放大约束与保护，主人归属尚未写定。' },
        { name: '镜宫钥匙', meta: '工具槽 · 可用', text: '打开候客厅侧门，也能开启某些不该见光的抽屉。' }
      ],
      quickItems: [
        { name: '空白誓纸', meta: '工具', text: '可把口头条件写成可撤回的条款。' },
        { name: '止痛盐片', meta: '消耗品', text: '让身体不替你抢先做决定。' }
      ]
    },
    mira: {
      abilities: [
        { name: '绯纱命令', meta: '亲密契约 · 可撤回', text: '在明确许可下，将一条短暂命令缝进双方掌心。' },
        { name: '镜面诱导', meta: '社交 · 洞察', text: '让对方看见自己最想否认的冲动，并有机会重新命名它。' }
      ],
      relations: [
        { name: '维克托', text: '她想得到他的允许，也享受他把条件逐条谈清。', characterId: 'cyrus' },
        { name: '卡斯帕', text: '她厌恶审判官把强迫伪装成神意。', characterId: 'lorne' },
        { name: '瑟兰', text: '她信任他写下规则，也防着他把规则写得太漂亮。', characterId: 'seran' }
      ],
      gear: [
        { name: '绯纱', meta: '契约槽 · 已持有', text: '柔软、结实，能记录每一次被确认的命令与终止词。' },
        { name: '镜宫印戒', meta: '饰品槽 · 已装备', text: '让她在会馆内的每一面镜子里听见低声谈话。' },
        { name: '红灯火种', meta: '工具槽 · 可用', text: '点亮后能揭穿被契约遮住的墨迹。' }
      ],
      quickItems: [
        { name: '缎带剪', meta: '工具', text: '专门用来结束一条不该继续的约束。' },
        { name: '甜苦酒', meta: '消耗品', text: '让人放松，却不会替人答应任何条件。' }
      ]
    },
    lorne: {
      abilities: [
        { name: '银钉圣鞭', meta: '压制 · 出血', text: '用银钉撕开表面的从容，迫使目标正视身体给出的反应。' },
        { name: '锁喉祷文', meta: '审讯 · 意志', text: '以圣庭祷词逼近一个被藏起来的真实欲望。' }
      ],
      relations: [
        { name: '维克托', text: '他认为维克托的逃亡羞辱了圣庭的秩序。', characterId: 'cyrus' },
        { name: '艾蕾娜', text: '他曾试图关闭镜宫，却被她留下一份无法销毁的把柄。', characterId: 'mira' }
      ],
      gear: [
        { name: '银钉圣鞭', meta: '主手槽 · 已装备', text: '鞭节刻着审讯祷文，每一节都能记住一段供词。' },
        { name: '封蜡判词', meta: '文书槽 · 已携带', text: '尚未宣读，里面写着维克托过去交出去的秘密。' },
        { name: '忏悔面罩', meta: '头部槽 · 已装备', text: '遮住半张脸，让他的声音显得比人更像制度。' }
      ],
      quickItems: [
        { name: '赦罪钉', meta: '工具', text: '能把一份口供固定在纸、木板或一段记忆上。' }
      ]
    },
    seran: {
      abilities: [
        { name: '缝誓线', meta: '急救 · 契约', text: '把濒临失效的承诺缝住，直到当事人重新说清终止条件。' },
        { name: '冷盐麻醉', meta: '支援 · 副作用', text: '压下痛觉与恐慌，让人有时间在清醒时做选择。' }
      ],
      relations: [
        { name: '维克托', text: '他把维克托当作一份需要写清免责条款的高风险委托。', characterId: 'cyrus' },
        { name: '艾蕾娜', text: '他知道艾蕾娜会遵守明文规则，也知道她很会让规则看起来诱人。', characterId: 'mira' },
        { name: '卡斯帕', text: '他和卡斯帕有旧怨，彼此都留着对方不想公开的记录。', characterId: 'lorne' }
      ],
      gear: [
        { name: '缝誓针匣', meta: '副手槽 · 已装备', text: '装着不同长度的针，用来固定语言、肌肉和短期命令。' },
        { name: '黑医长衣', meta: '护甲槽 · 已装备', text: '袖口缝有止血线，内衬藏着撤销契约的剪刀。' },
        { name: '内廷手套', meta: '手部槽 · 可装备', text: '适合在仪式桌前做精细缝合。' }
      ],
      quickItems: [
        { name: '冷盐药剂', meta: '消耗品', text: '能让痛觉暂时退远几息，方便重谈条件。' },
        { name: '终止词卡', meta: '工具', text: '写下后可作为任何绯纱契约的明确停止信号。' }
      ]
    }
  };

  const sheetData = {
    actions: {
      kicker: '行动模板',
      title: '更多行动',
      intro: '这些按钮只负责把临时行动写进输入框，条件、语气与后果仍由你决定。',
      items: [
        { label: '接过绯纱', meta: '契约', text: '要求艾蕾娜先写清命令范围、终止词和她的索取。', prompt: '接过艾蕾娜递来的绯纱，但要求瑟兰当场写下命令范围、终止词和双方能随时撤回的条件' },
        { label: '追问代价', meta: '社交', text: '让每个人说明他们想从禁印里得到什么。', prompt: '要求艾蕾娜、卡斯帕和瑟兰分别说清：他们希望我用禁印换来什么，又愿意付出什么' },
        { label: '拆判词', meta: '对抗', text: '逼卡斯帕打开封蜡，让私欲先于审讯现形。', prompt: '逼卡斯帕在镜宫候客厅打开封蜡判词，并逐条解释哪一句是圣庭命令，哪一句只是他自己的欲望' },
        { label: '重写规则', meta: '主动', text: '将红线的终止与保护条款改成由维克托掌控。', prompt: '请瑟兰起草一份新规则：红线可以保护我，但任何命令都必须由我确认，并允许我用终止词随时解除' }
      ]
    },
    abilities: {
      kicker: '当前可用',
      title: '能力',
      intro: '能力清单来自当前可见角色。点击只会写入行动草稿，用法仍由你补充。',
      items: []
    },
    items: {
      kicker: '携带物',
      title: '物品',
      intro: '物品清单展示当前玩家可知的物品。点击只写入请求或使用意图。',
      items: []
    },
    rolls: {
      kicker: '最近判定',
      title: '判定记录',
      intro: '判定卡保留原因、结果与代价。它们也可以转成一条临时行动。',
      items: [
        { label: '意志', meta: '14 / 14 · 维持清醒', text: '维克托在红线贴近掌心时没有让本能替自己回答。', prompt: '利用刚才维持清醒的空隙，提出一条只有我能触发的终止条件' },
        { label: '洞察', meta: '18 / 15 · 成功', text: '卡斯帕读判词时停顿了一次，像在等维克托主动承认某件事。', prompt: '抓住卡斯帕停顿的地方，反问他最怕判词里哪一条被公开' },
        { label: '契约', meta: '12 / 12 · 条件成立', text: '艾蕾娜愿意接受明文边界，绯纱可以开始记录双方许可。', prompt: '要求艾蕾娜先展示绯纱如何记录许可与撤回，再决定是否让它贴上掌心' }
      ]
    },
    clue: {
      kicker: '线索链',
      title: '镜宫密约',
      intro: '线索链把已确认、推测与等待验证的节点分开。',
      items: [
        { label: '已确认', meta: '绯纱', text: '它能记录短暂命令，也能通过终止词被解除。', prompt: '检查绯纱的纹路，确认它会不会私自保留已经撤回的命令' },
        { label: '已确认', meta: '禁印', text: '它会放大一份被承认的契约，并追溯最后承担后果的人。', prompt: '检查镜面下露出的禁印，确认它需要谁来承担后果才能启动' },
        { label: '推测', meta: '封蜡判词', text: '卡斯帕把判词带进私宴，目标也许不只是一场逮捕。', prompt: '逼问卡斯帕：他为什么不在圣庭宣读判词，而要把它带进镜宫' },
        { label: '待验证', meta: '档案库', text: '下层档案保存着曾被人改写过的命令权。', prompt: '寻找前往禁印档案库的方法，追查谁曾经改写绯纱的规则' }
      ]
    }
  };

  const journalViews = {
    quests: {
      summary: ['3', '可见契约', '1', '私宴窗口'],
      entries: [
        {
          id: 'living-anchor-bell',
          discovered: false,
          badge: '密约',
          tone: '',
          title: '绯纱密约',
          text: '在私宴开始前取回禁印，并决定谁有资格握住命令你的红线。',
          note: '绯纱尚未递来',
          detail: '艾蕾娜愿意让维克托借用镜宫的权力，代价是将一段可撤回的命令权缝进掌心。卡斯帕带着圣庭判词守在内门，瑟兰只负责让规则真的生效。',
          stakes: '禁印落入圣庭会让维克托重新成为被处置的对象；把线交出去则会让一段亲密关系获得真实的约束力。',
          prompt: '围绕绯纱密约行动：接受、拒绝或重新谈判艾蕾娜递来的红线，同时设法取得禁印。',
          completedSteps: ['进入镜宫会馆'],
          currentStep: '接受或拒绝艾蕾娜递来的绯纱'
        },
        {
          id: 'red-thread-holder',
          discovered: false,
          badge: '规则',
          tone: 'side',
          title: '谁能握住线尾',
          text: '弄清绯纱会交出多少命令权，以及它能否被撤回。',
          note: '规则未写',
          detail: '红线可以把命令、保护与索取缝成同一条契约。瑟兰坚持每一句规则都必须由当事人亲口确认。',
          stakes: '模糊的规则会把任何亲密都变成可被他人利用的把柄。',
          prompt: '要求瑟兰逐条说明绯纱的命令范围、终止条件和违约代价。',
          completedSteps: [],
          currentStep: '向瑟兰索取完整规则'
        },
        {
          id: 'kaspar-verdict',
          discovered: false,
          badge: '审讯',
          tone: 'rumor',
          title: '撕开卡斯帕的判词',
          text: '让审判官承认他真正想从禁印里得到什么。',
          note: '判词封蜡未破',
          detail: '卡斯帕声称自己只为圣庭办事，却把判词带进了镜宫私宴。他对维克托的熟悉超出了普通追捕。',
          stakes: '判词一旦公开，维克托过去交出去的秘密可能会变成今晚的筹码。',
          prompt: '逼问卡斯帕：他为什么把判词带进私宴，又真正想逼维克托承认什么。',
          completedSteps: [],
          currentStep: '让判词失去主动权'
        }
      ]
    },
    timeline: {
      summary: ['4', '已确认节点', '1', '私宴开场'],
      entries: [
        { badge: '从前', tone: 'side', title: '逃离圣庭', text: '维克托带着未完成的禁印离开圣庭，把自己的名字和一部分命令权一起留在了那里。', note: '正史', summary: '禁印能放大契约，也会保存每一次被承认或被夺走的命令。' },
        { badge: '开场', tone: '', title: '镜宫会馆的私宴', text: '艾蕾娜递出绯纱，卡斯帕带来判词，瑟兰把一切代价写在银托盘旁。', note: '当前局势', summary: '候客厅是一场私下谈判；内门后才是圣庭与镜宫都不愿公开的审讯。' },
        { badge: '契约', tone: 'rumor', title: '绯纱密约', text: '玩家可以决定是否接受红线、如何改写规则，以及谁能接近禁印。', note: '可追溯', summary: '任务详情保留已确认事实与可行动目标；真正的后续由玩家输入决定。' }
      ]
    },
    people: {
      summary: ['4', '场景角色', '4', '可交互立场'],
      entries: [
        { badge: '主角', tone: '', title: '维克托', text: '契印逃亡者。旧审讯印仍在腕上，决定权还没有交出去。', note: '点击打开角色面板', characterId: 'cyrus' },
        { badge: '盟友', tone: 'side', title: '艾蕾娜', text: '镜宫主人。她递出绯纱，也允许维克托重写每一条规则。', note: '点击打开角色面板', characterId: 'mira' },
        { badge: '敌对', tone: 'rumor', title: '卡斯帕', text: '圣庭审判官。带着判词而来，擅长把秘密变成顺从。', note: '点击打开角色面板', characterId: 'lorne' },
        { badge: '交易', tone: 'side', title: '瑟兰', text: '缝誓医师。只承认明确说出口的条件，并会收取写进契约的报酬。', note: '点击打开角色面板', characterId: 'seran' }
      ]
    },
    places: {
      summary: ['3', '地点节点', '1', '可进入'],
      entries: [
        { badge: '当前', tone: '', title: '镜宫候客厅', text: '红灯、镜面与银托盘把每一个选择都照得无处躲藏。', note: '可继续谈判', locationId: 'archive' },
        { badge: '内门', tone: 'side', title: '赤烛审讯室', text: '卡斯帕守着内门。判词真正要念给谁听，还没有答案。', note: '待进入', locationId: 'saltbell' },
        { badge: '隐秘', tone: 'rumor', title: '禁印档案库', text: '会馆下层保存着历任主人交出去又试图夺回的命令权。', note: '线索地点', locationId: 'seventh' }
      ]
    }
  };

  const mapLocations = {
    archive: {
      name: '镜宫候客厅',
      status: '当前位置',
      text: '红灯、镜面与银托盘围住候客厅。这里适合谈条件、观察每个人想从绯纱里得到什么，也能决定是否先把手递出去。',
      prompt: '留在镜宫候客厅，围绕绯纱、判词与禁印重新谈判今晚的规则。'
    },
    saltbell: {
      name: '赤烛审讯室',
      status: '内门之后',
      text: '卡斯帕把判词带进了审讯室。门后保留着维克托曾经逃开的仪式和一把能打开档案库的钥匙。',
      prompt: '进入赤烛审讯室，设法让卡斯帕公开判词的真正目的。'
    },
    seventh: {
      name: '禁印档案库',
      status: '线索地点',
      text: '下层档案保存着禁印的旧主人、失效誓约与被人悄悄改写过的命令。艾蕾娜似乎很熟悉这里。',
      prompt: '前往禁印档案库，追查绯纱与禁印曾经绑定过谁。'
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
  let activeQuestId = null;
  let mapZoom = 1;
  let mapPanX = 0;
  let mapPanY = 0;
  let mapDragStart = null;
  let commitQueue = false;
  let sceneStarted = false;
  let nextTurnNumber = 2;
  let submittedActionCount = 0;
  let pendingRoundQuestEvent = null;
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
    return journalViews.quests.entries.find(quest => quest.id === questId) || null;
  }

  function getVisibleQuestSteps(quest) {
    const completed = (quest.completedSteps || []).map(text => ({ text, state: 'done' }));
    return quest.currentStep ? [...completed, { text: quest.currentStep, state: 'current' }] : completed;
  }

  function renderActiveObjective() {
    const renderedSmallFont = parseFloat(getComputedStyle(activeObjectiveText).fontSize);
    document.body.classList.toggle('ui-font-clamped', renderedSmallFont > 11.5);

    const quest = getQuestById(activeQuestId);
    if (!quest || !quest.discovered) {
      activeObjectiveTitle.textContent = '等待新目标';
      activeObjectiveText.textContent = '剧情推进后，新的约定会留在这里。';
      activeObjectiveCurrentStep.textContent = '先看清眼前的人和局势。';
      return;
    }

    activeObjectiveTitle.textContent = quest.title;
    activeObjectiveText.textContent = quest.text;
    activeObjectiveCurrentStep.textContent = quest.currentStep || '等待下一步';
  }

  function setActiveQuest(questId) {
    const quest = getQuestById(questId);
    if (!quest || !quest.discovered) {
      toast('目标尚未记录');
      return;
    }
    activeQuestId = questId;
    renderActiveObjective();
    renderJournalTab('quests');
    toast('当前目标已更新', quest.title);
  }

  function openQuestDetail(questId) {
    const quest = getQuestById(questId);
    if (!quest || !quest.discovered) {
      toast('当前回合结束后记录新目标');
      return;
    }
    detailSheetKicker.textContent = quest.badge;
    detailSheetTitle.textContent = quest.title;
    detailSheetBody.replaceChildren();

    const summary = document.createElement('section');
    summary.className = 'detail-summary';
    const description = document.createElement('p');
    description.textContent = quest.text;
    const situation = document.createElement('p');
    situation.innerHTML = `<b>已知局势：</b>${quest.detail}`;
    const stakes = document.createElement('p');
    stakes.innerHTML = `<b>风险：</b>${quest.stakes}`;
    summary.append(description, situation, stakes);

    const steps = document.createElement('ol');
    steps.className = 'quest-steps';
    getVisibleQuestSteps(quest).forEach(step => {
      const item = document.createElement('li');
      item.classList.add(step.state);
      item.textContent = step.text;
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

  function refreshQuestSurfaces(message = '') {
    renderActiveObjective();
    renderJournalTab('quests');
    if (message) {
      const quest = getQuestById(activeQuestId);
      toast(message, quest?.title || '任务');
    }
  }

  function updateQuestProgress(questId, patch) {
    const quest = getQuestById(questId);
    if (!quest) return null;
    Object.assign(quest, patch);
    quest.note = quest.currentStep ? `正在：${quest.currentStep}` : '阶段完成';
    return quest;
  }

  function getActionResponseBeats() {
    return actionResponseBeats[Math.min(submittedActionCount, actionResponseBeats.length - 1)];
  }

  function advanceDemoQuestAfterAction() {
    submittedActionCount += 1;

    if (submittedActionCount === 1) {
      updateQuestProgress('living-anchor-bell', {
        completedSteps: ['进入镜宫会馆', '确认绯纱可以被终止'],
        currentStep: '决定把红线交给谁保管',
        detail: '第一轮行动让绯纱露出了明确的终止规则。艾蕾娜愿意让维克托保留撤回权，卡斯帕也第一次意识到私宴不会按圣庭的节奏进行。'
      });
    } else if (submittedActionCount === 2) {
      updateQuestProgress('living-anchor-bell', {
        completedSteps: ['进入镜宫会馆', '确认绯纱可以被终止', '逼卡斯帕松开了内门的主动权'],
        currentStep: '在午夜钟响前取回禁印',
        detail: '第二轮行动让判词失去了唯一解释权。赤烛审讯室的门仍然关着，但钥匙与禁印的线索已经浮到镜面上。'
      });
    } else {
      updateQuestProgress('living-anchor-bell', {
        completedSteps: ['进入镜宫会馆', '确认绯纱可以被终止', '逼卡斯帕松开了内门的主动权', '确认禁印会追溯最后承担后果的人'],
        currentStep: '选择带着禁印离开，或留下重谈誓约',
        detail: '第三轮行动让禁印显露规则：它会放大最后一份被清醒确认的契约。私宴尚未结束，真正的决定仍在维克托手里。'
      });
    }

    refreshQuestSurfaces();
  }

  function queueQuestEvent(kind, questId = activeQuestId) {
    if (pendingRoundQuestEvent) return;
    pendingRoundQuestEvent = { kind, questId };
  }

  function settleRoundQuestEvent() {
    if (!pendingRoundQuestEvent) return;
    const event = pendingRoundQuestEvent;
    pendingRoundQuestEvent = null;
    if (event.kind === 'trigger') {
      simulateQuestAcquisition(event.questId);
      return;
    }
    if (event.kind === 'update') advanceDemoQuestAfterAction();
  }

  function finishCommittedRound() {
    const settledEvent = pendingRoundQuestEvent;
    settleRoundQuestEvent();
    appendTurnSettlement(settledEvent);
    appendWaitingAction();
  }

  function simulateQuestAcquisition(questId = 'living-anchor-bell') {
    const quest = getQuestById(questId);
    if (!quest) return;
    quest.discovered = true;
    activeQuestId = quest.id;
    refreshQuestSurfaces();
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

  function appendTurnSettlement(event) {
    if (!event || event.kind !== 'update') return;

    const records = {
      1: [
        {
          tone: 'sensual',
          icon: '◈',
          title: '关系变化',
          text: '艾蕾娜取得了一次可撤回的索取权；它只在维克托主动确认时生效。'
        }
      ],
      3: [
        {
          tone: 'travel',
          icon: '✦',
          title: '线索确认',
          text: '禁印会追溯最后承担后果的人。离开镜宫以前，维克托仍能重写这一条。'
        }
      ]
    };
    const roundRecords = records[submittedActionCount];
    if (!roundRecords?.length) return;

    const turnNumber = Math.max(nextTurnNumber - 1, 1);
    const turnLabel = '第 ' + String(turnNumber).padStart(2, '0') + ' 回合 · 结算';
    const section = document.createElement('section');
    section.className = 'turn-settlement';

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'turn-settlement-toggle';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', '查看' + turnLabel);

    const label = document.createElement('span');
    label.className = 'turn-settlement-label';
    label.textContent = turnLabel;

    const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#i-chevron');
    chevron.append(use);
    label.append(chevron);
    toggle.append(label);

    const body = document.createElement('div');
    body.className = 'turn-settlement-body';
    body.id = 'turn-settlement-' + String(turnNumber);
    toggle.setAttribute('aria-controls', body.id);

    const bodyInner = document.createElement('div');
    bodyInner.className = 'turn-settlement-panel';
    roundRecords.forEach(record => {
      const item = document.createElement('article');
      item.className = 'turn-settlement-record ' + record.tone;
      const heading = document.createElement('b');
      heading.textContent = record.icon + ' ' + record.title;
      const text = document.createElement('p');
      text.textContent = record.text;
      item.append(heading, text);
      bodyInner.append(item);
    });
    body.append(bodyInner);

    toggle.addEventListener('click', () => {
      const isOpen = section.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(isOpen));
    });

    section.append(toggle, body);
    storyFeed.append(section);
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
    enhanceCharacterMentions(node, { interactive: false });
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
    nextTurnNumber = 1;
    appendTurnMarker();
    window.setTimeout(() => {
      queueQuestEvent('trigger', 'living-anchor-bell');
      openBeatQueue(openingBeats, { commit: true });
    }, 420);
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
    dialogueBox.classList.remove('character-dialogue', 'is-animating', 'is-dialogue-entering');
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

    if (!narratorMode && !eventMode) {
      void dialogueBox.offsetWidth;
      dialogueBox.classList.add('is-dialogue-entering');
    }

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
      if (shouldMarkWaiting) finishCommittedRound();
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
    if (shouldMarkWaiting) finishCommittedRound();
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

  function getDrawerTransitionMs(side) {
    return side === 'right' ? DRAWER_RIGHT_TRANSITION_MS : DRAWER_TRANSITION_MS;
  }

  function finishDrawerTransition() {
    drawerTransitioning = false;
    document.body.classList.remove('drawer-transitioning');
    document.body.classList.remove('drawer-right-transition');
    const request = queuedDrawerRequest;
    queuedDrawerRequest = null;
    if (request) openPanel(request.id, { ...request.options, fromQueue: true });
  }

  function startDrawerTransition(side = null) {
    drawerTransitioning = true;
    document.body.classList.add('drawer-transitioning');
    document.body.classList.toggle('drawer-right-transition', side === 'right');
    window.clearTimeout(drawerTransitionTimer);
    drawerTransitionTimer = window.setTimeout(finishDrawerTransition, getDrawerTransitionMs(side));
  }

  function syncPanelButtons() {
    $$('[data-panel]').forEach(button => {
      const panel = document.getElementById(button.dataset.panel);
      button.classList.toggle('is-active', Boolean(panel?.classList.contains('is-open')));
      button.setAttribute('aria-pressed', String(Boolean(panel?.classList.contains('is-open'))));
    });
  }

  function updatePanelState() {
    const openPanels = $$('.side-panel.is-open');
    const modalOpen = openPanels.some(panel => getPanelSide(panel) === 'modal');
    const leftOpen = openPanels.some(panel => getPanelSide(panel) === 'left');
    const rightOpen = openPanels.some(panel => getPanelSide(panel) === 'right');
    panelScrim.hidden = !modalOpen;
    document.body.classList.toggle('panel-open', openPanels.length > 0);
    document.body.classList.toggle('modal-open', modalOpen);
    document.body.classList.toggle('drawer-left-open', leftOpen);
    document.body.classList.toggle('drawer-right-open', rightOpen);
    syncPanelButtons();
  }

  function closePanels(side = null, options = {}) {
    const { animateDrawer = true } = options;
    const closingDrawerSides = $$('.side-panel.is-open').map(panel => {
      const panelSide = getPanelSide(panel);
      return isDrawerSide(panelSide) && (!side || panelSide === side) ? panelSide : null;
    }).filter(Boolean);
    $$('.side-panel.is-open').forEach(panel => {
      if (side && getPanelSide(panel) !== side) return;
      panel.classList.remove('is-open');
      panel.setAttribute('aria-hidden', 'true');
    });
    if (!side || side === 'right') hideTravelConfirm();
    updatePanelState();
    if (animateDrawer && closingDrawerSides.length > 0) {
      startDrawerTransition(closingDrawerSides.includes('right') ? 'right' : closingDrawerSides[0]);
    }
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
    updatePanelState();
    if (isDrawerSide(side) && !sameSideDrawerOpen) startDrawerTransition(side);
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
    const visibleEntries = tab === 'quests' ? view.entries.filter(entry => entry.discovered) : view.entries;
    const summary = tab === 'quests'
      ? [String(visibleEntries.length), '已记录契约', String(Math.min(submittedActionCount, 3)), '已推进回合']
      : view.summary;
    markTabs('journal', tab);
    journalSummary.replaceChildren();
    for (let index = 0; index < summary.length; index += 2) {
      const strong = document.createElement('strong');
      const span = document.createElement('span');
      strong.textContent = summary[index];
      span.textContent = summary[index + 1];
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

    journalContent.replaceChildren(...visibleEntries.map((entry, index) => {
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

    const responseBeats = getActionResponseBeats();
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
    queueQuestEvent('update', activeQuestId);
    toast('行动已写入演示回合', '原型');
    window.setTimeout(() => openBeatQueue(responseBeats, { commit: true }), 650);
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
