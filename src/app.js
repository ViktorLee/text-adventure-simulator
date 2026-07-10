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
  const colors = { cyrus: '#b88ad8', mira: '#d7799e', lorne: '#d9a657', seran: '#65c7bd' };
  const portraits = {
    cyrus: 'linear-gradient(145deg,#342234,#151a20 62%,#0b0e12)',
    mira: 'linear-gradient(145deg,#51243b,#151a20 62%,#0b0e12)',
    lorne: 'linear-gradient(145deg,#3a2e1f,#151a20 62%,#0b0e12)',
    seran: 'linear-gradient(145deg,#1f3538,#151a20 62%,#0b0e12)'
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
    greatsword: { icon: '剑', name: '宽刃长剑', rank: '精良', attribute: '双手武器', category: '装备', source: '旧佣兵团', text: '剑身厚重，适合劈开厚衣、骨头和未经加固的木门。' },
    lockpicks: { icon: '钥', name: '开锁工具', rank: '普通', attribute: '工具', category: '工具', source: '灰港杂货铺', text: '细钩、张力片和一小瓶灯油，足够处理常见门锁。' },
    medicalKit: { icon: '箱', name: '外科包', rank: '精良', attribute: '医疗', category: '工具', source: '瑟兰的行医装备', text: '装有针线、酒精、止血钳和小刀。可支持多次现场治疗。' },
    herbSalts: { icon: '盐', name: '醒神盐', rank: '普通', attribute: '药剂', category: '消耗品', source: '旅行补给', text: '让昏厥或神志涣散的人短暂恢复意识。' },
    ledgerKey: { icon: '匙', name: '账房钥匙', rank: '普通', attribute: '钥匙', category: '任务物品', source: '赤灯浴场', text: '能打开浴场账房与寄存柜。钥匙柄刻着一盏小红灯。' },
    watchWhistle: { icon: '哨', name: '铜哨', rank: '普通', attribute: '信号', category: '工具', source: '灰港守夜队', text: '尖锐的哨声可以呼叫附近巡逻，也会提醒所有敌人。' }
  };

  const characters = {
    cyrus: {
      shortName: '维克托', name: '维克托·奈尔', initial: '维', role: '等级 8 · 佣兵', partyRole: '主控角色', color: colors.cyrus, portrait: portraits.cyrus,
      quote: '“先把活人带出来，再算谁该偿命。”', summary: '三十四岁的前边境佣兵，擅长近身作战与追踪。他只接自己能问清价钱和后果的工作。',
      meters: [['生命','72 / 80',90,''],['耐力','44 / 55',80,'teal'],['专注','30 / 40',75,'violet']],
      facts: [['体魄','16'],['敏捷','13'],['意志','12'],['学识','9'],['魅力','10'],['感知','14']], tags: ['佣兵训练','旧伤','夜行经验'],
      abilities: ['vigilantStep','heavyStrike','trailReading','fieldAid'], items: ['greatsword','bandage','tonic','lockpicks']
    },
    seran: {
      shortName: '瑟兰', name: '瑟兰·伊维尔', initial: '瑟', role: '等级 7 · 外科医师', partyRole: '小队医师', color: colors.seran, portrait: portraits.seran,
      quote: '“先按住伤口。问题等你活下来再问。”', summary: '三十一岁的外科医师，曾在军队救护站工作。她习惯把危险说清楚，也习惯在别人犹豫时先止血。',
      meters: [['生命','48 / 56',86,''],['耐力','36 / 42',86,'teal'],['专注','46 / 50',92,'violet']],
      facts: [['体魄','9'],['敏捷','12'],['意志','15'],['学识','17'],['魅力','11'],['感知','14']], tags: ['军医训练','冷静','血腥耐受'],
      abilities: ['fieldAid','stitchHealing','calmVoice','vigilantStep'], items: ['medicalKit','bandage','tonic','herbSalts']
    },
    mira: {
      shortName: '艾蕾娜', name: '艾蕾娜·沃斯', initial: '艾', role: '等级 6 · 浴场老板', partyRole: '场景人物', color: colors.mira, portrait: portraits.mira,
      quote: '“我付钱买结果，也会把我知道的都告诉你。”', summary: '三十六岁的赤灯浴场老板。她熟悉南城区的商人、伙计和灰色生意，失联的阿洛为她做了三年事。',
      meters: [['生命','40 / 44',91,''],['耐力','31 / 38',82,'teal'],['专注','37 / 45',82,'violet']],
      facts: [['体魄','8'],['敏捷','11'],['意志','14'],['学识','13'],['魅力','16'],['感知','12']], tags: ['商会人脉','精于算账','担心阿洛'],
      abilities: ['streetContacts','calmVoice','fieldAid'], items: ['ledgerKey','bandage','tonic']
    },
    lorne: {
      shortName: '卡斯帕', name: '卡斯帕·雷恩', initial: '卡', role: '等级 7 · 守夜官', partyRole: '场景人物', color: colors.lorne, portrait: portraits.lorne,
      quote: '“两小时的失联还不够我惊动整条街。”', summary: '四十岁的南城区守夜官。他熟悉程序和辖区，也清楚正式立案会触动哪些有钱人。',
      meters: [['生命','58 / 64',91,''],['耐力','40 / 48',83,'teal'],['专注','34 / 42',81,'violet']],
      facts: [['体魄','13'],['敏捷','10'],['意志','15'],['学识','12'],['魅力','11'],['感知','13']], tags: ['守夜队职权','谨慎','程序优先'],
      abilities: ['watchAuthority','vigilantStep','trailReading'], items: ['watchWhistle','bandage','lockpicks']
    }
  };

  const quest = {
    status: 'locked', accepted: false, completed: false, source: '艾蕾娜 · 赤灯浴场老板', title: '失踪的黑账册',
    description: '浴场信使阿洛负责把各处寄存柜的周账送回赤灯浴场。他已经迟到两个小时，守夜队暂时不肯立案。艾蕾娜雇你先找到阿洛，并把记录欠款、抵押物和客人化名的黑账册带回来。',
    current: '前往南门货栈，找到失联的信使阿洛', next: '取回黑账册并把它交给艾蕾娜', completedSteps: []
  };

  const openingBeats = [
    { text: '雨水顺着赤灯浴场的玻璃窗往下淌。最后一批客人已经离开，伙计们正在擦地，热水和皂角的气味还留在大厅里。维克托与瑟兰坐在熄了一半的壁炉旁，等外面的雨小一些。' },
    { text: '柜台后的艾蕾娜第三次看向门口。她面前摊着一册收支簿，其中一格空着。南城区守夜官卡斯帕站在柜台另一侧，披风滴下来的水在脚边积成一小滩。' },
    { type: 'dialogue', speaker: '艾蕾娜', initial: '艾', color: colors.mira, portrait: portraits.mira, delivery: '把空白账页转给你看', text: '送账的伙计叫阿洛。他每个第七天都在打烊前回来，三年里没有迟过一次。今晚他带着我的黑账册，已经晚了两个小时。' },
    { type: 'dialogue', speaker: '卡斯帕', initial: '卡', color: colors.lorne, portrait: portraits.lorne, delivery: '语气平直', text: '成年人失联两个小时，够不上正式立案。我会让下一班巡逻注意他，但现在不能为一册私人账本封街。' },
    { text: '艾蕾娜没有和他争。她从抽屉里取出一枚刻着红灯的银币，放到维克托面前。银币是南城区佣金的凭证，交差时可以换成四十枚金币。' },
    { type: 'dialogue', speaker: '艾蕾娜', initial: '艾', color: colors.mira, portrait: portraits.mira, delivery: '直视维克托', text: '阿洛最后一次被看见是在南门货栈。他是我的伙计，我要他活着回来。要是有人拿了账册，你把账册也带回来。四十金币，消息和钥匙我全给你。接不接，由你。' },
    { type: 'dialogue', speaker: '瑟兰', initial: '瑟', color: colors.seran, portrait: portraits.seran, delivery: '合上医疗包', text: '南门离这里不远。现在去，还能在大雨冲掉脚印以前找到线索。' }
  ];

  const scriptedTurns = [
    {
      action: '前往南门货栈寻找阿洛', button: '去南门货栈',
      beats: [
        { text: '维克托和瑟兰离开浴场，沿着南城区的石路往城门走。雨势没有减弱，路边摊已经收完，只剩守城火盆在风里发出噼啪声。' },
        { text: '货栈正门上着锁。侧面的卸货棚半掩着，门轴上挂着一缕新鲜的蓝布。维克托认出那是赤灯浴场伙计制服的颜色。' },
        { text: '棚里有股铁锈和粪水混在一起的味道。阿洛被塞在两只木箱之间，喉咙从左到右割开，伤口深得露出白色气管。雨水从破屋顶滴下来，把他胸口的血冲成一片淡红。' },
        { type: 'dialogue', speaker: '瑟兰', initial: '瑟', color: colors.seran, portrait: portraits.seran, delivery: '蹲下检查尸体', text: '死了不到一小时。凶手从背后按住他，一刀割喉。账册不在身上，右手里攥着东西。' },
        { text: '维克托掰开阿洛已经发硬的手指。掌心里是一枚沾血的黄铜肉票，正面冲着“旧屠宰场”四个字。棚外还有两行脚印：钉靴拖着一个赤脚的人，朝废弃屠宰场方向去了。' },
        { type: 'event', variant: 'travel', icon: '迹', title: '发现线索', text: '阿洛遭人割喉，黑账册被夺走。凶手还带走了一名赤脚的活人，去向是旧屠宰场。' }
      ],
      current: '沿脚印前往旧屠宰场，找到被带走的人', next: '取回黑账册并查清阿洛为何被杀', completed: '到达南门货栈并找到阿洛',
      settlement: { tone: 'travel', icon: '◇', title: '线索更新', text: '旧屠宰场成为新的可调查地点。' },
      timeline: ['南门货栈的尸体','维克托在卸货棚找到阿洛的尸体。黑账册已经失踪，凶手带着另一名活人前往旧屠宰场。','阿洛死于割喉。黄铜肉票和两行脚印把调查指向旧屠宰场。']
    },
    {
      action: '沿血迹进入旧屠宰场', button: '进入旧屠宰场',
      beats: [
        { text: '旧屠宰场停业了五年，门上的木牌只剩一半。维克托推开侧门时，门底刮过地面，带出一条发黑的血痕。里面没有点灯，只有雨水从破洞落进接血槽。' },
        { text: '第一名看守躲在分割台后面。他举起短弩时，维克托已经撞进射击死角。宽刃剑从下往上劈进他的下巴，牙齿和半截舌头一起落在台面上。' },
        { text: '第二个人从挂钩后冲出来。瑟兰抄起铁盘砸偏匕首，维克托反手一剑切开他的腹部。肠子从伤口里滑出来，那人跪在地上想把它们塞回去，很快便倒进旧血沟。' },
        { type: 'dialogue', speaker: '瑟兰', initial: '瑟', color: colors.seran, portrait: portraits.seran, delivery: '擦掉脸上的血点', text: '楼上有人在敲管道，三短一长。那是求救信号。冷库方向还有脚步，至少两个人。' },
        { text: '二楼账房里绑着一名叫莱娜的女人。她赤着脚，手腕被麻绳磨破，嘴角全是血。瑟兰剪开绳子时，她立刻指向楼下冷库。' },
        { type: 'dialogue', speaker: '莱娜', initial: '莱', color: '#c8b2e6', portrait: 'linear-gradient(145deg,#3c304d,#151a20 62%,#0b0e12)', delivery: '忍着颤抖', text: '他们抢了账册，想知道里面那些化名对应谁。我只说艾蕾娜看得懂。他们把账册和主事的人都锁在冷库里了。' }
      ],
      current: '进入冷库，夺回黑账册', next: '把莱娜和黑账册安全带回赤灯浴场', completed: '进入旧屠宰场并救出莱娜', settlement: null,
      timeline: ['屠宰间的伏击','两名看守在分割间伏击小队。维克托杀死二人，瑟兰在楼上救出被绑架的账房莱娜。','莱娜确认黑账册在冷库里，里面还有至少两名敌人。']
    },
    {
      action: '闯进冷库夺回黑账册', button: '闯进冷库',
      beats: [
        { text: '冷库的铁门从里面插了门闩。维克托退后两步，用肩膀连续撞了三次。第三次撞击折断门框，冰冷的腐肉味迎面涌出。' },
        { text: '主事人把黑账册夹在腋下，另一只手抓着一个十二三岁的跑腿男孩挡在身前。刀刃贴着男孩的脸，已经割出一条细口。' },
        { type: 'dialogue', speaker: '维克托', initial: '维', color: colors.cyrus, portrait: portraits.cyrus, delivery: '放低剑尖', text: '把孩子推过来。账册你可以拿着走，我只要人。' },
        { text: '主事人的视线移向出口。就在他松开男孩肩膀的瞬间，瑟兰把一只玻璃药瓶砸在他脸上。酒精灌进眼睛，他惨叫着后退。维克托一步上前，剑尖从锁骨下刺入，穿透肺叶后从背后露出。' },
        { text: '最后一名打手举斧扑来。维克托拔剑横斩，先削断两根手指，再把剑刃送进颈侧。鲜血喷上冷库白墙，打手捂着脖子滑坐下去，几次抽搐后不再动了。' },
        { text: '瑟兰接住哭得喘不上气的男孩。莱娜从尸体旁捡起黑账册，确认封皮、页码和夹在里面的三张欠条都没有缺失。' },
        { type: 'event', variant: 'combat', icon: '✓', title: '人质获救', text: '莱娜与跑腿男孩都活了下来。黑账册已经取回，可以返回赤灯浴场交差。' }
      ],
      current: '带莱娜、男孩和黑账册返回赤灯浴场', next: '向艾蕾娜说明阿洛的死因与屠宰场发生的事', completed: '夺回黑账册并救出人质',
      settlement: { tone: 'sensual', icon: '◇', title: '任务更新', text: '黑账册已经取回，当前任务进入交付阶段。' },
      timeline: ['冷库营救','维克托与瑟兰救下人质并杀死绑匪。莱娜确认黑账册完整无缺。','人质获救，账册取回。小队可以返回赤灯浴场交差。']
    },
    {
      action: '回到赤灯浴场交付黑账册', button: '回浴场交差',
      beats: [
        { text: '回到赤灯浴场时，天边已经泛灰。艾蕾娜先让伙计把莱娜和男孩带去洗热水澡，又请瑟兰替他们处理伤口。她听完阿洛的死讯，沉默了很久，随后把八十枚金币推到维克托面前。' },
        { type: 'dialogue', speaker: '艾蕾娜', initial: '艾', color: colors.mira, portrait: portraits.mira, delivery: '声音疲惫而清楚', text: '四十是找人的钱，另外四十是你把另外两个人活着带回来的钱。阿洛的丧葬和家里人由我负责。你做完了我请你做的事。' },
        { text: '卡斯帕带着黑账册去抄写涉案姓名。瑟兰守在客房照看伤者。大厅里只剩艾蕾娜和维克托，雨声隔着门窗变得很远。' },
        { text: '艾蕾娜解开被雨水和血点弄脏的上衣，把湿透的薄衫从肩上褪下。她赤裸着上身站到维克托面前，没有遮掩胸口，也没有催他。' },
        { type: 'dialogue', speaker: '艾蕾娜', initial: '艾', color: colors.mira, portrait: portraits.mira, delivery: '手掌按在维克托胸口', text: '我现在想吻你，也想让你今晚留在我的床上。你愿意，我就继续；你摇头，我就去给你找一间干净客房。' },
        { text: '维克托点头后，她才跨坐到他腿上。她的乳房贴着他沾有雨气的衬衣，嘴唇先轻轻碰了他一下，确认他没有退开，随后才把吻加深。' },
        { text: '她拉开他的腰带，把手伸进裤腰握住已经硬起的阴茎。维克托的手沿她赤裸的后背往下，停在臀部。两个人都没有再谈价钱；这一晚剩下的部分，只按他们当时说出口的愿望继续。' },
        { type: 'event', variant: 'sensual', icon: '✓', title: '任务完成', text: '失踪的黑账册已经交还。莱娜与跑腿男孩获救，阿洛的死讯也将送到家人手中。' }
      ],
      current: '', next: '', completed: '返回赤灯浴场并完成交付',
      settlement: { tone: 'sensual', icon: '◆', title: '任务完成', text: '失踪的黑账册已结案。报酬：80 金币。' },
      timeline: ['赤灯浴场的清晨','黑账册被交给艾蕾娜。幸存者得到治疗，卡斯帕开始抄录涉案姓名，委托正式完成。','小队获得八十金币。艾蕾娜在明确询问并得到维克托同意后，邀请他留下过夜。']
    }
  ];

  const timelineRecords = [];
  const mapLocations = {
    bathhouse: ['赤灯浴场','当前位置','南城区经营多年的公共浴场。艾蕾娜在这里接待熟客、保管寄存物，也雇了不少本地伙计。'],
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

  function formatTurn(turn) { return '第 ' + String(turn).padStart(2, '0') + ' 回合'; }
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
      quote.textContent = beat.text;
      copy.append(name, delivery, quote);
      node.append(avatar, copy);
    } else if (beat.type === 'event') {
      node = document.createElement('div');
      node.className = 'event-card ' + beat.variant;
      node.innerHTML = '<span class="event-icon">' + beat.icon + '</span><div><strong></strong><p></p></div>';
      $('strong', node).textContent = beat.title;
      $('p', node).textContent = beat.text;
    } else {
      node = document.createElement('p');
      node.className = 'narration';
      node.textContent = beat.text;
    }
    storyFeed.append(node);
    scrollStoryTo(node);
  }

  function createActionCard(text) {
    const action = document.createElement('div');
    action.className = 'player-action';
    action.innerHTML = '<span class="player-action-icon">你</span><div class="player-action-copy"><strong>玩家行动</strong><p class="player-action-text"></p></div>';
    $('.player-action-text', action).textContent = text;
    return action;
  }

  function appendWaiting() {
    $('.action-waiting', storyFeed)?.remove();
    const node = document.createElement('div');
    node.className = 'action-waiting';
    node.innerHTML = '<span>等待你的行动</span><i></i>';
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
    dialogueDelivery.textContent = eventMode ? '回合事件' : beat.delivery;
    dialogueText.textContent = beat.text;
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
    $('#questAcquisitionCurrent').textContent = quest.current;
    $('#questAcquisitionNext').textContent = quest.next;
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

  function appendSettlement(turn, record) {
    if (!record) return;
    const section = document.createElement('section');
    section.className = 'turn-settlement';
    section.innerHTML = '<button type="button" class="turn-settlement-toggle" aria-expanded="false"><span class="turn-settlement-label"></span></button><div class="turn-settlement-body"><div class="turn-settlement-panel"><article class="turn-settlement-record"><b></b><p></p></article></div></div>';
    $('.turn-settlement-label', section).innerHTML = formatTurn(turn) + ' · 结算 <svg><use href="#i-chevron"></use></svg>';
    const article = $('article', section);
    article.classList.add(record.tone);
    $('b', article).textContent = record.icon + ' ' + record.title;
    $('p', article).textContent = record.text;
    $('.turn-settlement-toggle', section).addEventListener('click', event => {
      const open = section.classList.toggle('is-open');
      event.currentTarget.setAttribute('aria-expanded', String(open));
    });
    storyFeed.append(section);
  }

  function updateSceneSurface(step) {
    const content = [
      ['南门货栈发生了命案','阿洛被割喉，黑账册失踪。现场留下旧屠宰场的肉票，还有拖拽另一名活人的脚印。','线索指向旧屠宰场','两行脚印离开货栈：一人穿钉靴，另一人赤脚并被拖行。'],
      ['莱娜已经获救','旧屠宰场的两名看守已经死亡。被绑架的账房莱娜确认黑账册就在楼下冷库。','冷库里还有敌人','至少两个人守着黑账册，其中一人可能还有人质。'],
      ['人质和账册都已找到','莱娜与跑腿男孩活了下来，黑账册完整无缺。现在只需把他们带回赤灯浴场。','可以回去交差了','瑟兰已经控制住两名幸存者的伤势，小队随时可以离开。'],
      ['委托已经完成','黑账册交还，幸存者得到治疗。卡斯帕开始抄录涉案姓名，艾蕾娜支付了八十金币。','赤灯浴场恢复营业','阿洛的丧葬会由艾蕾娜负责，这条支线目前已经结案。']
    ][step - 1];
    if (!content) return;
    $('#ambientPulseTitle').textContent = content[0];
    $('#ambientPulseText').textContent = content[1];
    $('#recentFindingTitle').textContent = content[2];
    $('#recentFindingText').textContent = content[3];
    if (step === 1) {
      const node = $('.map-node[data-location="slaughterhouse"]');
      node.hidden = false;
      $('small', node).textContent = '已发现';
      mapLocations.slaughterhouse[1] = '已发现';
      mapLocations.slaughterhouse[2] = '停业多年的肉类加工场。阿洛手里的肉票与离开货栈的脚印都指向这里。';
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

    const details = data.beats.map(beat => {
      if (beat.type === 'dialogue') return beat.speaker + '（' + beat.delivery + '）：' + beat.text;
      if (beat.type === 'event') return beat.title + '：' + beat.text;
      return beat.text;
    }).join('\n\n');

    timelineRecords.push({
      kind: 'quest-progress',
      turn,
      title: data.timeline[0],
      preview: data.timeline[2],
      action: data.action,
      details,
      outcome: data.timeline[1],
      objective: data.current || '任务完成'
    });
    currentScriptIndex = index + 1;
    updateSceneSurface(currentScriptIndex);
    appendSettlement(turn, data.settlement);
    renderActiveObjective();
    renderJournalTab(activeJournalTab);
    renderSuggestions();
    appendWaiting();
  }
  function playScriptedTurn(index) {
    if (!quest.accepted || storyBusy || index !== currentScriptIndex || !scriptedTurns[index]) return;
    const data = scriptedTurns[index];
    const turn = index + 2;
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
      button.textContent = '查看委托';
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
        kind: 'quest-offer',
        turn: 1,
        title: '赤灯浴场的委托',
        preview: '阿洛与黑账册失联，艾蕾娜提出四十金币的寻人委托。',
        action: '听取艾蕾娜说明失联经过与委托条件',
        details: openingBeats.map(beat => {
          if (beat.type === 'dialogue') return beat.speaker + '（' + beat.delivery + '）：' + beat.text;
          return beat.text;
        }).join('\n\n'),
        outcome: '已确认阿洛失联、黑账册未送达，以及他最后一次出现在南门货栈。',
        objective: '决定是否接受“失踪的黑账册”'
      });
      renderActiveObjective();
      renderJournalTab(activeJournalTab);
      renderSuggestions();
      showQuestAcquisition();
    } }), 420);
  }

  function getEntries(characterId, kind) {
    const profile = characters[characterId];
    const catalog = kind === 'abilities' ? skillCatalog : itemCatalog;
    return (kind === 'abilities' ? profile.abilities : profile.items).map(id => catalog[id]).filter(Boolean);
  }
  function createGameEntry(item, kind = 'abilities', characterId = activeProfileCharacterId) {
    const details = document.createElement('details');
    details.className = 'game-entry';
    details.innerHTML = '<summary><span class="game-entry-icon"></span><span class="game-entry-copy"><strong></strong><small></small></span><span class="game-entry-rank"><small>强度</small><b></b></span><span class="game-entry-attribute"><small>属性</small><b></b></span><svg><use href="#i-chevron"></use></svg></summary><div class="game-entry-detail"><p></p><small></small><div class="game-entry-actions"><button type="button" class="game-entry-use">使用</button></div></div>';
    $('.game-entry-icon', details).textContent = item.icon;
    $('.game-entry-copy strong', details).textContent = item.name;
    $('.game-entry-copy small', details).textContent = item.category;
    $('.game-entry-rank b', details).textContent = item.rank;
    $('.game-entry-attribute b', details).textContent = item.attribute;
    $('.game-entry-detail p', details).textContent = item.text;
    $('.game-entry-detail > small', details).textContent = '来源：' + item.source;

    $('.game-entry-use', details).addEventListener('click', event => {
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
    $('#quickSheetKicker').textContent = profile.shortName + ' · ' + (normalized === 'abilities' ? '当前技能' : '携带物');
    $('#quickSheetTitle').textContent = normalized === 'abilities' ? '技能' : '物品';
    $('#quickSheetBody').innerHTML = '<p class="sheet-intro">默认显示名称、固定强度和属性。展开条目可查看详细说明、来源并直接使用。</p><div class="game-entry-list"></div>';
    $('.game-entry-list', quickSheet).replaceChildren(
      ...getEntries(characterId, normalized).map(item => createGameEntry(item, normalized, characterId))
    );
    quickSheet.hidden = false;
    document.body.classList.add('sheet-open');
  }
  function closeQuickSheet() { quickSheet.hidden = true; document.body.classList.remove('sheet-open'); }
  function closeDetailSheet() { detailSheet.hidden = true; document.body.classList.remove('detail-open'); }

  function renderCharacterProfile(characterId) {
    const profile = characters[characterId];
    activeProfileCharacterId = characterId;
    $('#characterPanel').style.setProperty('--profile-color', profile.color);
    $('#profilePortrait').style.setProperty('--portrait', profile.portrait);
    $('#profileInitial').textContent = profile.initial;
    $('#profileRole').textContent = profile.role;
    $('#profileName').textContent = profile.name;
    $('#profileQuote').textContent = profile.quote;
    $('#profileSummary').textContent = profile.summary;
    $('#profileMeters').replaceChildren(...profile.meters.map(meter => {
      const row = document.createElement('div');
      row.innerHTML = '<span><span></span><b></b></span><i><em></em></i>';
      $('span span', row).textContent = meter[0];
      $('b', row).textContent = meter[1];
      $('i', row).className = meter[3];
      $('em', row).style.width = meter[2] + '%';
      return row;
    }));
    $('#profileFacts').replaceChildren(...profile.facts.map(pair => {
      const cell = document.createElement('div');
      cell.innerHTML = '<span></span><b></b>';
      $('span', cell).textContent = pair[0];
      $('b', cell).textContent = pair[1];
      return cell;
    }));
    $('#profileTags').replaceChildren(...profile.tags.map(tag => {
      const node = document.createElement('span');
      node.textContent = tag;
      return node;
    }));
  }
  function renderCharacterTab(tab) {
    $$('[data-tabs="character"] button').forEach(button => button.classList.toggle('active', button.dataset.tab === tab));
    $('#characterOverview').hidden = tab !== 'overview';
    $('#characterTabContent').hidden = tab === 'overview';
    if (tab !== 'overview') {
      $('#characterTabContent').replaceChildren();
      const list = document.createElement('div');
      const kind = tab === 'gear' ? 'items' : 'abilities';
      list.className = 'game-entry-list';
      list.replaceChildren(
        ...getEntries(activeProfileCharacterId, kind).map(item => createGameEntry(item, kind, activeProfileCharacterId))
      );
      $('#characterTabContent').append(list);
    }
  }
  function openCharacterProfile(characterId) {
    const panel = $('#characterPanel');
    if (panel.classList.contains('is-open') && activeProfileCharacterId === characterId) {
      closePanels('left');
      return;
    }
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
  function createJournalCard(title, text, note, badge) {
    const button = document.createElement('button');
    button.className = 'quest';
    button.innerHTML = '<span class="quest-index"></span><div><strong></strong><p></p><small></small></div><svg><use href="#i-chevron"></use></svg>';
    $('.quest-index', button).textContent = badge;
    $('strong', button).textContent = title;
    $('p', button).textContent = text;
    $('small', button).textContent = note;
    return button;
  }
  function renderTimeline() {
    const root = $('#journalContent');
    root.replaceChildren(...timelineRecords.map(entry => {
      const article = document.createElement('article');
      article.className = 'timeline-entry';
      article.innerHTML = '<button type="button" class="timeline-overview"><span class="quest-index"></span><span class="timeline-copy"><strong></strong><p></p></span></button><div class="timeline-detail" hidden><section><span>玩家行动</span><p data-field="action"></p></section><section><span>完整经过</span><p data-field="details"></p></section><section><span>结果</span><p data-field="outcome"></p></section><section><span>目标变化</span><p data-field="objective"></p></section></div><button type="button" class="timeline-disclosure" aria-expanded="false" aria-label="展开回合详情"><svg><use href="#i-chevron"></use></svg></button>';

      $('.quest-index', article).textContent = formatTurn(entry.turn);
      $('.timeline-copy strong', article).textContent = entry.title;
      $('.timeline-copy p', article).textContent = entry.preview;
      $('[data-field="action"]', article).textContent = entry.action;
      $('[data-field="details"]', article).textContent = entry.details;
      $('[data-field="outcome"]', article).textContent = entry.outcome;
      $('[data-field="objective"]', article).textContent = entry.objective;

      const detail = $('.timeline-detail', article);
      const disclosure = $('.timeline-disclosure', article);
      const toggle = () => {
        const open = article.classList.toggle('is-open');
        detail.hidden = !open;
        disclosure.setAttribute('aria-expanded', String(open));
        disclosure.setAttribute('aria-label', open ? '收起回合详情' : '展开回合详情');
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
    const steps = $('.quest-steps', detailSheet);
    quest.completedSteps.forEach(step => {
      const li = document.createElement('li');
      li.className = 'done';
      li.textContent = step;
      steps.append(li);
    });
    if (quest.current) {
      const li = document.createElement('li');
      li.className = 'current';
      li.textContent = quest.current;
      steps.append(li);
    }
    if (quest.next) {
      const li = document.createElement('li');
      li.className = 'next';
      li.textContent = '后续：' + quest.next;
      steps.append(li);
    }
    detailSheet.hidden = false;
    document.body.classList.add('detail-open');
  }
  function renderJournalTab(tab = 'quests') {
    activeJournalTab = tab;
    $$('[data-tabs="journal"] button').forEach(button => button.classList.toggle('active', button.dataset.tab === tab));
    const root = $('#journalContent');
    root.className = tab === 'timeline' ? 'quest-list timeline-list' : 'quest-list';

    if (tab === 'timeline') {
      renderJournalSummary('逐回合记录', '收起时快速扫读，展开后查看玩家行动、完整经过、结果与目标变化。');
      return renderTimeline();
    }

    if (tab === 'quests') {
      renderJournalSummary('任务档案', '接受、暂缓和完成的委托都会保留在这里。');
      if (quest.status === 'locked') {
        root.innerHTML = '<div class="empty-state">当前还没有出现可记录的委托。</div>';
      } else if (quest.status === 'offered' || quest.status === 'deferred') {
        const card = createJournalCard(quest.title, quest.description, '待决定 · 点击重新查看委托', '待');
        card.classList.add('pending');
        card.addEventListener('click', showQuestAcquisition);
        root.replaceChildren(card);
      } else {
        const card = createJournalCard(quest.title, quest.description, quest.completed ? '已完成' : '当前目标：' + quest.current, quest.completed ? '完成' : '进行');
        card.addEventListener('click', renderQuestDetail);
        root.replaceChildren(card);
      }
      return;
    }

    if (tab === 'people') {
      renderJournalSummary('人物档案', '点击人物可打开角色卡；再次点击同一人物会关闭角色卡抽屉。');
      root.replaceChildren(...Object.keys(characters).map(id => {
        const profile = characters[id];
        const card = createJournalCard(profile.name, profile.summary, profile.partyRole, profile.initial);
        card.dataset.characterId = id;
        card.addEventListener('click', () => openCharacterProfile(id));
        return card;
      }));
      return;
    }

    const ids = currentScriptIndex >= 1 ? ['bathhouse','southgate','slaughterhouse'] : ['bathhouse','southgate'];
    renderJournalSummary('地点记录', '已知地点会随调查推进更新，点击后在地图抽屉中查看。');
    root.replaceChildren(...ids.map(id => {
      const location = mapLocations[id];
      const card = createJournalCard(location[0], location[2], location[1], '地');
      card.addEventListener('click', () => { openPanel('mapPanel', true); renderMapDetail(id); });
      return card;
    }));
  }

  function renderMapDetail(id = 'bathhouse') {
    const location = mapLocations[id] || mapLocations.bathhouse;
    $('#mapDetail').innerHTML = '<span class="section-kicker"></span><h3></h3><p></p>';
    $('.section-kicker', $('#mapDetail')).textContent = location[1];
    $('h3', $('#mapDetail')).textContent = location[0];
    $('p', $('#mapDetail')).textContent = location[2];
    $$('.map-node').forEach(node => node.classList.toggle('selected', node.dataset.location === id));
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
    $$('.party-member, .scene-npc-card, .quest[data-character-id]').forEach(card => {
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
    $$('[data-settings-tab]').forEach(button => button.classList.toggle('active', button.dataset.settingsTab === tab));
    $$('[data-settings-page]').forEach(page => {
      const active = page.dataset.settingsPage === tab;
      page.classList.toggle('active', active);
      page.hidden = !active;
    });
  }

  function openSettings() {
    settingsLayer.hidden = false;
    settingsPanel.setAttribute('aria-hidden', 'false');
    $('#openSettings').setAttribute('aria-expanded', 'true');
    document.body.classList.add('settings-open');
    renderSettingsTab('reading');
  }

  function closeSettings() {
    settingsLayer.hidden = true;
    settingsPanel.setAttribute('aria-hidden', 'true');
    $('#openSettings').setAttribute('aria-expanded', 'false');
    document.body.classList.remove('settings-open');
  }

  function bindRange(inputId, outputId, property, format) {
    const input = $('#' + inputId);
    const output = $('#' + outputId);
    const update = () => {
      const rendered = format(input.value);
      document.documentElement.style.setProperty(property, rendered.css);
      output.value = rendered.label;
      output.textContent = rendered.label;
    };
    input.addEventListener('input', update);
    update();
  }

  dialogueLayer.addEventListener('click', event => { if (!event.target.closest('#dialogueNext')) advanceDialogue(); });
  $('#dialogueNext').addEventListener('click', event => { event.stopPropagation(); skipDialogueQueue(); });
  $('#acceptQuest').addEventListener('click', acceptQuest);
  $('#declineQuest').addEventListener('click', deferQuest);
  $$('[data-panel]').forEach(button => button.addEventListener('click', () => openPanel(button.dataset.panel)));
  $$('.side-panel .close-panel').forEach(button => button.addEventListener('click', () => closePanels(getPanelSide(button.closest('.side-panel')))));
  $('#panelScrim').addEventListener('click', () => closePanels());
  $$('[data-tabs="character"] button').forEach(button => button.addEventListener('click', () => renderCharacterTab(button.dataset.tab)));
  $$('[data-tabs="journal"] button').forEach(button => button.addEventListener('click', () => renderJournalTab(button.dataset.tab)));
  $$('.scene-npc-card, .party-member').forEach(card => card.addEventListener('click', event => {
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
  $('#quickSave').addEventListener('click', () => toast('检查点已创建','已保存'));
  $('#openSettings').addEventListener('click', event => {
    event.stopPropagation();
    if (settingsLayer.hidden) openSettings();
    else closeSettings();
  });
  $$('[data-close-settings]').forEach(node => node.addEventListener('click', event => {
    event.stopPropagation();
    closeSettings();
  }));
  $$('[data-settings-tab]').forEach(button => button.addEventListener('click', () => renderSettingsTab(button.dataset.settingsTab)));
  $('#autoplaySetting').addEventListener('change', event => { autoplay = event.target.checked; resetAutoplay(); });
  $('#motionSetting').addEventListener('change', event => document.body.classList.toggle('reduced-motion', event.target.checked));
  $('#contrastSetting').addEventListener('change', event => document.body.classList.toggle('high-contrast', event.target.checked));
  bindRange('fontSizeSetting', 'fontSizeValue', '--story-size', value => ({ css: value + 'px', label: value + 'px' }));
  bindRange('lineHeightSetting', 'lineHeightValue', '--story-line-height', value => ({ css: value, label: Number(value).toFixed(2) }));
  bindRange('measureSetting', 'measureValue', '--story-measure', value => ({ css: value + 'px', label: value + 'px' }));
  $('#sendAction').addEventListener('click', () => toast('自定义动作将在后续版本接入，请使用预设剧情行动','原型'));
  $('#actionInput').addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      toast('自定义动作将在后续版本接入，请使用预设剧情行动','原型');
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
  renderCharacterProfile('cyrus');
  renderCharacterTab('overview');
  renderActiveObjective();
  renderJournalTab('quests');
  renderMapDetail('bathhouse');
  renderSuggestions();
  startStory();
})();
