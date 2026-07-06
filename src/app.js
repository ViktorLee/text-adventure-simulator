(() => {
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

  const dialogueLayer = $('#dialogueLayer');
  const dialogueSpeaker = $('#dialogueSpeaker');
  const dialogueDelivery = $('#dialogueDelivery');
  const dialogueText = $('#dialogueText');
  const dialoguePortrait = $('#dialoguePortrait');
  const dialogueProgress = $('#dialogueProgress');
  const dialogueNext = $('#dialogueNext');
  const dialogueAutoplay = $('#dialogueAutoplay');
  const autoplaySetting = $('#autoplaySetting');
  const panelScrim = $('#panelScrim');
  const actionInput = $('#actionInput');
  const storyFeed = $('#storyFeed');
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
  const mapDetail = $('#mapDetail');
  const activeObjectiveIndex = $('#activeObjectiveIndex');
  const activeObjectiveTitle = $('#activeObjectiveTitle');
  const activeObjectiveText = $('#activeObjectiveText');
  const activeObjectiveProgress = $('#activeObjectiveProgress');

  const dialogues = [
    {
      characterId: 'mira',
      speaker: '弥拉',
      color: '#68c9bf',
      delivery: '压低声音，屏息聆听',
      text: '这里有人在念我们的名字。',
      initial: '弥',
      portrait: 'linear-gradient(145deg,#26656c,#292031 62%,#0b0e12)',
      asset: 'assets/portraits/mira-dialogue.jpg'
    },
    {
      characterId: 'lorne',
      speaker: '洛恩',
      color: '#dfaa59',
      delivery: '咬着牙，语速很快',
      text: '给我两分钟。我能把那道闸门卡死——前提是你别再碰会说话的书。',
      initial: '洛',
      portrait: 'linear-gradient(145deg,#8c6a32,#30343a 62%,#0b0e12)',
      asset: 'assets/portraits/lorne-dialogue.jpg'
    },
    {
      characterId: 'mira',
      speaker: '弥拉',
      color: '#68c9bf',
      delivery: '视线仍停在水面上',
      text: '它在等你先承认自己看见了它。慢一点，塞勒斯。这里的东西会利用急切。',
      initial: '弥',
      portrait: 'linear-gradient(145deg,#26656c,#292031 62%,#0b0e12)',
      asset: 'assets/portraits/mira-dialogue.jpg'
    }
  ];

  const characterProfiles = {
    cyrus: {
      name: '塞勒斯·维恩', shortName: '塞勒斯', initial: '塞', color: '#b792dc',
      role: '等级 7 · 潮契者', quote: '“海会记得每一个欠债的人。”',
      portrait: 'linear-gradient(145deg,#7d3c2b,#1b2028 62%,#0b0e12)',
      meters: [
        { label: '生命', value: '41 / 58', percent: 71, tone: '' },
        { label: '意志', value: '26 / 34', percent: 76, tone: 'teal' },
        { label: '潮契', value: '3 / 5', percent: 60, tone: 'violet' }
      ],
      facts: [['体魄','11'],['敏捷','14'],['意志','16'],['学识','13'],['魅力','12'],['感知','15']],
      tags: [{ label: '潮声回响' }, { label: '负伤', negative: true }, { label: '夜视' }],
      summary: '塞勒斯曾替灰港议会打捞沉没的秘密。一次失败的契约夺走了他的姓氏，也让他能听见每一片水面之下的低语。'
    },
    mira: {
      name: '弥拉·埃文汀', shortName: '弥拉', initial: '弥', color: '#68c9bf',
      role: '同行盟友 · 雾语者', quote: '“雾从不撒谎，它只是不把一切都说出来。”',
      portrait: 'linear-gradient(145deg,#26656c,#292031 62%,#0b0e12)',
      meters: [
        { label: '可见伤势', value: '轻微', percent: 91, tone: 'teal' },
        { label: '对你的信任', value: '深厚', percent: 82, tone: 'violet' },
        { label: '当前压力', value: '警觉', percent: 64, tone: '' }
      ],
      facts: [['身份','雾语者'],['出身','北堤'],['专长','灵听'],['武器','雾针'],['立场','盟友'],['秘密','未知']],
      tags: [{ label: '屏息聆听' }, { label: '与你互信' }, { label: '有所隐瞒', negative: true }],
      summary: '你知道弥拉曾为北堤的引雾塔服务，能从回声里辨认谎言。她主动加入了这次航程，却始终回避谈论自己与“白鸥号”的关系。'
    },
    lorne: {
      name: '洛恩·卡斯', shortName: '洛恩', initial: '洛', color: '#dfaa59',
      role: '临时盟友 · 灰港前哨', quote: '“门总会打开。区别只在钥匙、肩膀，还是火药。”',
      portrait: 'linear-gradient(145deg,#8c6a32,#30343a 62%,#0b0e12)',
      meters: [
        { label: '可见伤势', value: '较重', percent: 38, tone: '' },
        { label: '对你的信任', value: '可靠', percent: 68, tone: 'teal' },
        { label: '行动能力', value: '受限', percent: 52, tone: 'violet' }
      ],
      facts: [['身份','前哨'],['出身','灰港'],['专长','机关'],['武器','短刀'],['立场','盟友'],['旧职','守夜人']],
      tags: [{ label: '肋下负伤', negative: true }, { label: '熟悉档案馆' }, { label: '厌恶冒险' }],
      summary: '洛恩曾是灰港守夜人，熟悉旧城区的门锁和巡逻暗号。他声称只想偿还弥拉的人情；你亲眼见过他在危险来临时选择留下。'
    }
  };

  const profileTabs = {
    cyrus: {
      abilities: [
        { name: '潮声聆听', meta: '感知 · 低风险', text: '从水面、管道或雾气里捕捉最近的低语。适合侦查、追踪、识破埋伏。' },
        { name: '盐纹护身', meta: '防御 · 消耗潮契', text: '把盐纹压进掌心，短时间抵御恐惧、幻听和轻微诅咒。' },
        { name: '债潮牵引', meta: '控制 · 需要水面', text: '借潮契拖拽一个小型目标，或让某件浸水物品滑向你。' }
      ],
      relations: [
        { name: '弥拉', text: '她信任你的判断，也在观察你会怎样处理危险的真相。', characterId: 'mira' },
        { name: '洛恩', text: '他认可你的胆量，对贸然触碰未知物保持戒心。', characterId: 'lorne' }
      ],
      gear: [
        { name: '潮盐长衣', meta: '护甲槽 · 已装备', text: '浸过潮盐的深色长衣，能减轻寒湿与轻微诅咒带来的迟滞。' },
        { name: '骨柄短杖', meta: '主手槽 · 已装备', text: '用于稳定潮契施法的短杖，柄端缠着褪色的打捞绳。' },
        { name: '旧银戒指', meta: '饰品槽 · 可装备', text: '戒面刻着磨损的航标，靠近海图时会轻微发凉。' }
      ],
      quickItems: [
        { name: '铜骨灯', meta: '工具', text: '灯芯浸过潮盐，可照出潮湿表面上残留的脚印。' },
        { name: '缺页航海志', meta: '线索', text: '空白页在靠近“白鸥号”相关物时会渗出墨点。' },
        { name: '止血布', meta: '消耗品', text: '干净、压得很紧的布条，可用于临时处理伤口。' },
        { name: '盐钉', meta: '工具 · 固定', text: '刻着浅盐纹的小钉，可固定绳索、门缝或异常痕迹。' }
      ]
    },
    mira: {
      abilities: [
        { name: '雾针', meta: '精准 · 非致命', text: '凝出一枚极细的雾针，打断施法、机关或注意力。' },
        { name: '灵听', meta: '侦查 · 需要安静', text: '辨认一句话里藏着的情绪和来源。' }
      ],
      relations: [
        { name: '塞勒斯', text: '她愿意提醒你风险，也希望你尊重她保留的旧事。', characterId: 'cyrus' },
        { name: '洛恩', text: '两人有旧交，洛恩欠她一个明说过的人情。', characterId: 'lorne' }
      ],
      gear: [
        { name: '引雾披肩', meta: '护肩槽 · 已装备', text: '薄得近乎透明的披肩，边缘会在谎言附近起雾。' },
        { name: '雾针匣', meta: '副手槽 · 已装备', text: '几枚预先凝好的雾针，适合迅速出手。' },
        { name: '北堤耳坠', meta: '饰品槽 · 可装备', text: '引雾塔旧物，能帮助佩戴者辨认回声方向。' }
      ],
      quickItems: [
        { name: '引雾线轴', meta: '工具', text: '可把一小片雾固定在门缝、锁孔或脚印上。' },
        { name: '雾针匣', meta: '装备物品', text: '弥拉随身携带的针匣，也可作为快速出手的物品来源。' }
      ]
    },
    lorne: {
      abilities: [
        { name: '卡簧手', meta: '机关 · 快速', text: '用刀尖和楔片临时卡住门闸、吊桥或警铃机关。' },
        { name: '旧岗暗号', meta: '社交 · 灰港', text: '模仿守夜人的巡逻暗号，争取几息时间。' }
      ],
      relations: [
        { name: '塞勒斯', text: '他觉得你有用，也觉得你危险。伤势让他的耐心更薄。', characterId: 'cyrus' },
        { name: '弥拉', text: '他欠弥拉旧账，因此会在关键时刻替她挡风险。', characterId: 'mira' }
      ],
      gear: [
        { name: '灰港短刀', meta: '主手槽 · 已装备', text: '守夜人制式短刀，刀脊被磨出细小缺口。' },
        { name: '楔片带', meta: '工具槽 · 已装备', text: '挂满门楔、细钉和短锉的皮带，适合处理机关。' },
        { name: '旧岗皮甲', meta: '护甲槽 · 已装备', text: '灰港旧岗哨留下的轻甲，肋侧已经被血浸湿。' }
      ],
      quickItems: [
        { name: '短刀与楔片', meta: '工具', text: '适合撬锁、卡门、割绳，也能在近身混乱中自保。' }
      ]
    }
  };

  const sheetData = {
    actions: {
      kicker: '行动模板',
      title: '更多行动',
      intro: '这些按钮只负责把清晰行动写进输入框，最后仍由你决定要不要发送。',
      items: [
        { label: '谨慎侦查', meta: '低风险', text: '先确认信息来源，再靠近目标。', prompt: '先停下脚步，观察水面、书架和巡逻灯的变化，再决定靠近哪一个异常' },
        { label: '直接推进', meta: '高收益', text: '抓住时机抢先行动，可能暴露位置。', prompt: '趁巡逻灯还没有照到下层，直接冲向倾斜书架寻找沉船名册' },
        { label: '分工协作', meta: '队伍', text: '把同伴能力纳入行动，适合复杂局面。', prompt: '让弥拉追踪声音来源，同时协助洛恩封住闸门，我去检查黑手留下的湿痕' },
        { label: '交涉试探', meta: '社交', text: '向未知存在发问，换取线索或拖延。', prompt: '对水面下的东西开口，要求它说出自己的名字和想要的代价' }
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
      intro: '物品清单包含玩家与可见同行者的玩家可知物品。点击只写入“请求/使用某物品”。',
      items: []
    },
    rolls: {
      kicker: '最近判定',
      title: '判定记录',
      intro: '判定卡展示原因、结果和代价，方便回看“为什么局势变成现在这样”。',
      items: [
        { label: '洞察', meta: '17 / 14 · 成功', text: '你确认声音来自档案馆深处，与任何同行者的嗓音都不同。' },
        { label: '潜行', meta: '12 / 12 · 代价成功', text: '你避开了巡逻视线，水声暴露了下层有人活动。' },
        { label: '意志', meta: '待触发', text: '如果继续回应水下声音，可能需要抵抗它对姓名的牵引。' }
      ]
    },
    clue: {
      kicker: '线索链',
      title: '消失的第七码头',
      intro: '线索链把已确认、推测和等待验证的节点分开，避免日志变成一锅粥。',
      items: [
        { label: '已确认', meta: '名册页脚', text: '潮汐印记与灰港旧地图边缘的空白区域一致。' },
        { label: '已确认', meta: '巡逻路线', text: '守夜人的灯避开了档案馆下层最潮湿的走廊。' },
        { label: '推测', meta: '第七码头', text: '白鸥号最后停靠点可能被从公开地图里抹除。' },
        { label: '待验证', meta: '黑手', text: '水面下的东西可能知道最后七名乘客的姓名。' }
      ]
    },
    chapters: {
      kicker: '章节导航',
      title: '第三幕 · 水下的名字',
      intro: '章节跳转在原型里只用于定位阅读；真实存档接入后可以绑定回合和检查点。',
      items: [
        { label: '第一幕', meta: '灰港来信', text: '抵达灰港，收到被雾水浸透的无署名信。' },
        { label: '第二幕', meta: '盐钟广场', text: '追踪潮汐印记，确认守夜人正在封锁旧档案。' },
        { label: '第三幕', meta: '水下的名字 · 当前', text: '潜入淤灯档案馆，寻找白鸥号名册。' }
      ]
    }
  };

  const journalViews = {
    quests: {
      summary: ['5', '进行中的线索', '2', '等待裁定'],
      entries: [
        {
          id: 'sunken-names',
          index: '01',
          badge: '主线',
          tone: '',
          title: '找到沉船名册',
          text: '在守夜人封锁档案馆前，确认“白鸥号”最后一批乘客的去向。',
          note: '2 / 3 阶段',
          detail: '白鸥号的旧名册被拆成几份藏在淤灯档案馆。页脚反复出现同一枚潮汐印记，指向灰港地图上被抹去的渡口。',
          stakes: '如果守夜人先一步封馆，名单会被转移，弥拉隐瞒的旧事也会更难追问。',
          steps: ['进入淤灯档案馆下层', '确认名册页脚潮汐印记', '找到最后七名乘客的完整名单'],
          progressDone: 2,
          progressTotal: 3
        },
        {
          id: 'fog-letter',
          index: '02',
          badge: '支线',
          tone: 'side',
          title: '雾中的来信',
          text: '查明是谁把弥拉的旧信放进你的行囊。',
          note: '新线索',
          detail: '那封信被雾水浸透，墨迹却没有散开。弥拉认出了纸张来源，却避开了署名。',
          stakes: '这条线索可能解释弥拉与白鸥号的关系，也可能引出另一个旁观者。',
          steps: ['保留旧信', '确认纸张来源', '让弥拉解释署名缺失的原因'],
          progressDone: 1,
          progressTotal: 3
        },
        {
          id: 'seventh-pier',
          index: '03',
          badge: '传闻',
          tone: 'rumor',
          title: '第七码头',
          text: '灰港地图上存在一处被人为抹去的渡口。',
          note: '尚未证实',
          detail: '旧地图边缘的空白区域与名册页脚的潮汐印记吻合。它可能是白鸥号最后停靠点。',
          stakes: '找到入口前，所有关于第七码头的说法都只能算作推测。',
          steps: ['确认地图空白区域', '找到可进入第七码头的路线', '验证白鸥号最后航线'],
          progressDone: 1,
          progressTotal: 3
        }
      ]
    },
    timeline: {
      summary: ['18', '当前回合', '3', '关键节点'],
      entries: [
        {
          badge: '回合 12',
          tone: 'side',
          title: '盐钟广场的潮汐印',
          text: '你第一次看到与白鸥号名册一致的印记。',
          note: '自动摘要',
          summary: '盐钟广场的旧石阶上残留着潮汐印。弥拉认出它属于一条已经从公开记录中消失的航线。守夜人随后开始驱散人群。'
        },
        {
          badge: '回合 16',
          tone: '',
          title: '进入淤灯档案馆',
          text: '守夜人开始封锁上层回廊，洛恩带路进入下层。',
          note: '自动摘要',
          summary: '洛恩利用旧岗暗号带路，三人进入档案馆下层。水位比预想更高，旧书架向水道倾斜，空气里有潮盐和霉纸的味道。'
        },
        {
          badge: '回合 18',
          tone: 'rumor',
          title: '水面下的名字',
          text: '未知声音开始念出同行者的名字。',
          note: '自动摘要',
          summary: '弥拉听见有人在念同行者的名字。洛恩准备封住闸门，水面下出现一只没有涟漪的黑手，守夜人的巡逻灯正在上层靠近。'
        }
      ]
    },
    people: {
      summary: ['3', '场景角色', '2', '可询问对象'],
      entries: [
        { badge: '盟友', tone: 'side', title: '弥拉', text: '雾语者。能听见谎言里的回声，对白鸥号有所隐瞒。', note: '点击打开角色面板', characterId: 'mira' },
        { badge: '盟友', tone: '', title: '洛恩', text: '前守夜人。熟悉档案馆门锁，肋下伤口正在恶化。', note: '点击打开角色面板', characterId: 'lorne' },
        { badge: '未知', tone: 'rumor', title: '水面下的黑手', text: '无法确认它是幽灵、诅咒，还是某种被封存的档案守卫。', note: '缺少信息' }
      ]
    },
    places: {
      summary: ['3', '地点节点', '1', '位置未知'],
      entries: [
        { badge: '当前', tone: '', title: '淤灯档案馆', text: '下层积水及膝，旧书架向水道方向倾斜。', note: '可继续探索', locationId: 'archive' },
        { badge: '已探索', tone: 'side', title: '盐钟广场', text: '灰港南岸的交通节点，守夜人巡逻密集。', note: '可回访', locationId: 'saltbell' },
        { badge: '线索', tone: 'rumor', title: '第七码头', text: '地图上的空白区域，可能与白鸥号最后航线有关。', note: '位置未知', locationId: 'seventh' }
      ]
    }
  };

  const mapLocations = {
    archive: {
      name: '淤灯档案馆',
      status: '当前位置',
      text: '旧档案被潮水泡胀，巡逻灯正在上层回廊移动。适合继续搜索名册或封锁追兵路线。',
      prompt: '继续探索淤灯档案馆下层，优先寻找白鸥号名册'
    },
    saltbell: {
      name: '盐钟广场',
      status: '已探索',
      text: '灰港南岸的开阔广场，盐钟塔能俯瞰港口与守夜人巡线。',
      prompt: '返回盐钟广场，重新核对潮汐印记和守夜人巡逻路线'
    },
    seventh: {
      name: '第七码头',
      status: '线索地点',
      text: '旧地图上被抹去的渡口。你还缺少准确入口，贸然前往只会在灰港水道里迷路。',
      prompt: '围绕第七码头寻找更多入口线索'
    }
  };

  let activeQueue = [];
  let queueIndex = 0;
  let autoplay = false;
  let autoplayTimer = null;
  let lastFocusedElement = null;
  let activeCharacterId = 'cyrus';
  let activeQuestId = 'sunken-names';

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

  function updateDialogue() {
    const entry = dialogues[activeQueue[queueIndex]];
    if (!entry) return closeDialogue();

    dialogueSpeaker.textContent = entry.speaker;
    dialogueSpeaker.style.color = entry.color;
    dialogueDelivery.textContent = entry.delivery;
    dialogueText.textContent = entry.text;
    dialoguePortrait.style.backgroundImage = entry.portrait;
    dialoguePortrait.dataset.asset = entry.asset;
    $('span', dialoguePortrait).textContent = entry.initial;
    $('small', dialoguePortrait).textContent = '对话立绘待替换';

    dialogueProgress.replaceChildren(...activeQueue.map((_, index) => {
      const dot = document.createElement('i');
      dot.classList.toggle('active', index === queueIndex);
      return dot;
    }));

    dialogueNext.setAttribute('aria-label', queueIndex === activeQueue.length - 1 ? '结束对话' : '下一句');
    resetAutoplay();
  }

  function openDialogue(indices) {
    if (!indices.length) return;
    lastFocusedElement = document.activeElement;
    activeQueue = indices;
    queueIndex = 0;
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
    if (lastFocusedElement?.focus) lastFocusedElement.focus({ preventScroll: true });
  }

  function advanceDialogue() {
    if (dialogueLayer.hidden) return;
    if (queueIndex < activeQueue.length - 1) {
      queueIndex += 1;
      updateDialogue();
    } else {
      closeDialogue();
    }
  }

  function resetAutoplay() {
    window.clearTimeout(autoplayTimer);
    if (autoplay && !dialogueLayer.hidden) autoplayTimer = window.setTimeout(advanceDialogue, 4800);
  }

  function setAutoplay(value) {
    autoplay = value;
    autoplaySetting.checked = value;
    dialogueAutoplay.classList.toggle('is-active', value);
    dialogueAutoplay.innerHTML = `<svg><use href="#i-${value ? 'pause' : 'play'}"/></svg><span>${value ? '暂停' : '自动'}</span>`;
    resetAutoplay();
  }

  dialogueNext.addEventListener('click', advanceDialogue);
  dialogueAutoplay.addEventListener('click', () => setAutoplay(!autoplay));
  autoplaySetting.addEventListener('change', () => setAutoplay(autoplaySetting.checked));

  $$('.speech-cue').forEach((cue) => {
    cue.addEventListener('click', () => openDialogue([Number(cue.dataset.dialog)]));
  });

  function closePanels() {
    $$('.side-panel.is-open').forEach(panel => {
      panel.classList.remove('is-open');
      panel.setAttribute('aria-hidden', 'true');
    });
    panelScrim.hidden = true;
    document.body.classList.remove('panel-open');
  }

  function openPanel(id) {
    closePanels();
    const panel = document.getElementById(id);
    if (!panel) return;
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false');
    panelScrim.hidden = false;
    document.body.classList.add('panel-open');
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

    const profile = characterProfiles[activeCharacterId];
    const labels = { abilities: '可用能力', relations: '关系线索', gear: '装备' };
    const intro = {
      abilities: `${profile.shortName}当前能主动用于场景的能力。点击后会写入行动栏。`,
      relations: '这里只展示玩家已经知道的关系，不展示隐藏动机。',
      gear: '这里只展示真正可穿戴、持握或装配到角色身上的物品；临时工具和消耗品放在行动栏的物品面板里。'
    };
    const items = profileTabs[activeCharacterId]?.[tab] || [];

    characterOverview.hidden = true;
    characterTabContent.hidden = false;
    characterTabContent.replaceChildren();

    const title = document.createElement('section');
    title.className = 'tab-summary';
    title.innerHTML = `<span class="section-kicker">${labels[tab] || '角色信息'}</span><h3>${profile.shortName}</h3><p>${intro[tab] || ''}</p>`;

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

    characterTabContent.append(title, list);
  }

  function openCharacterProfile(characterId) {
    if (!renderCharacterProfile(characterId)) return;
    renderCharacterTab('overview');
    openPanel('characterPanel');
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
        button.addEventListener('click', () => item.classList.toggle('expanded'));
        item.append(button, detail);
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
    $$('.map-node').forEach(node => node.classList.toggle('selected', node.dataset.location === locationId));
    mapDetail.replaceChildren();

    const kicker = document.createElement('span');
    kicker.className = 'section-kicker';
    kicker.textContent = location.status;
    const title = document.createElement('h3');
    title.textContent = location.name;
    const text = document.createElement('p');
    text.textContent = location.text;
    const button = document.createElement('button');
    button.textContent = locationId === 'seventh' ? '写入调查行动' : '写入前往行动';
    button.addEventListener('click', () => {
      setActionPrompt(location.prompt);
      closePanels();
    });
    mapDetail.append(kicker, title, text, button);
  }

  function enhanceCharacterMentions(root) {
    const npcIds = ['mira', 'lorne'];
    const byName = new Map(npcIds.map(id => [characterProfiles[id].shortName, id]));
    const pattern = new RegExp(`(${[...byName.keys()].join('|')})`, 'g');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const textNodes = [];

    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.parentElement?.closest('.character-link, button, a, script, style')) continue;
      if (pattern.test(node.textContent)) textNodes.push(node);
      pattern.lastIndex = 0;
    }

    textNodes.forEach(node => {
      const fragment = document.createDocumentFragment();
      let cursor = 0;
      node.textContent.replace(pattern, (name, _match, offset) => {
        fragment.append(document.createTextNode(node.textContent.slice(cursor, offset)));
        const characterId = byName.get(name);
        const link = document.createElement('button');
        link.type = 'button';
        link.className = 'character-link';
        link.dataset.characterId = characterId;
        link.style.setProperty('--character-color', characterProfiles[characterId].color);
        link.textContent = name;
        link.title = `查看${name}的玩家可见信息`;
        link.setAttribute('aria-label', `查看${name}的玩家可见信息`);
        fragment.append(link);
        cursor = offset + name.length;
        return name;
      });
      fragment.append(document.createTextNode(node.textContent.slice(cursor)));
      node.replaceWith(fragment);
      pattern.lastIndex = 0;
    });
  }

  $$('[data-panel]').forEach(button => button.addEventListener('click', () => openPanel(button.dataset.panel)));
  $$('.close-panel').forEach(button => button.addEventListener('click', closePanels));
  panelScrim.addEventListener('click', closePanels);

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
    if (link) openCharacterProfile(link.dataset.characterId);
  });

  $$('.map-node').forEach(node => {
    node.addEventListener('click', () => renderMapDetail(node.dataset.location));
  });

  function setStorySize(size) {
    const sizes = { small: '16px', medium: '18px', large: '21px' };
    document.documentElement.style.setProperty('--story-size', sizes[size] || sizes.medium);
    $$('.segmented [data-size]').forEach(button => button.classList.toggle('active', button.dataset.size === size));
  }

  $('#decreaseFont').addEventListener('click', () => {
    const current = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--story-size')) || 18;
    document.documentElement.style.setProperty('--story-size', `${Math.max(15, current - 1)}px`);
  });
  $('#increaseFont').addEventListener('click', () => {
    const current = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--story-size')) || 18;
    document.documentElement.style.setProperty('--story-size', `${Math.min(23, current + 1)}px`);
  });
  $$('.segmented [data-size]').forEach(button => button.addEventListener('click', () => setStorySize(button.dataset.size)));

  $('#toggleFocus').addEventListener('click', (event) => {
    const enabled = document.body.classList.toggle('focus-mode');
    event.currentTarget.setAttribute('aria-pressed', String(enabled));
    event.currentTarget.textContent = enabled ? '退出沉浸' : '沉浸阅读';
  });

  $('#motionSetting').addEventListener('change', event => document.body.classList.toggle('reduced-motion', event.target.checked));
  $('#contrastSetting').addEventListener('change', event => document.body.classList.toggle('high-contrast', event.target.checked));
  $('#quickSave').addEventListener('click', () => toast('检查点已创建 · 回合 18', '已保存'));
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

    const marker = document.createElement('div');
    marker.className = 'turn-marker';
    marker.innerHTML = '<span>你的行动 · 原型演示</span><i></i>';

    const action = document.createElement('div');
    action.className = 'event-card';
    const icon = document.createElement('span');
    icon.className = 'event-icon';
    icon.textContent = '›';
    const copy = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = '塞勒斯';
    const text = document.createElement('p');
    text.textContent = value;
    copy.append(title, text);
    action.append(icon, copy);

    storyFeed.append(marker, action);
    enhanceCharacterMentions(action);
    actionInput.value = '';
    actionInput.style.height = '';
    action.scrollIntoView({ behavior: document.body.classList.contains('reduced-motion') ? 'auto' : 'smooth', block: 'center' });
    toast('行动已写入演示回合', '原型');
    window.setTimeout(() => openDialogue([2]), 650);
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
      else if (!dialogueLayer.hidden) closeDialogue();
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
  renderActiveObjective();
  renderJournalTab('quests');
  renderMapDetail('archive');

  window.setTimeout(() => openDialogue([0, 1]), 520);
})();
