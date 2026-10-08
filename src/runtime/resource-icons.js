(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TextAdventureResourceIcons = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const version = 1;
  const catalog = Object.freeze([
  {
    "id": "heart",
    "label": "生命",
    "purpose": "身体状态",
    "path": "M20.5 5.5a4.7 4.7 0 0 0-6.6 0L12 7.4l-1.9-1.9a4.7 4.7 0 0 0-6.6 6.6L12 20l8.5-7.9a4.7 4.7 0 0 0 0-6.6Z"
  },
  {
    "id": "lungs",
    "label": "耐力",
    "purpose": "呼吸与持续运动",
    "path": "M12 3v6m0-3L9 9m3-3 3 3M9 7C6 7 3 12 3 17c0 3 3 4 6 2V7Zm6 0c3 0 6 5 6 10 0 3-3 4-6 2V7Z"
  },
  {
    "id": "blood",
    "label": "血液",
    "purpose": "血量与生命精华",
    "path": "M12 3c-2.5 4-7 8-7 12a7 7 0 0 0 14 0c0-4-4.5-8-7-12ZM8 15a4 4 0 0 0 4 4"
  },
  {
    "id": "stomach",
    "label": "饥饿",
    "purpose": "进食与饱食度",
    "path": "M10 3v6c0 2-2 2-2 4s1 3 3 3m3-13v4c4-1 7 1 7 5 0 5-4 8-9 8H7c-2 0-3-2-3-4 0-3 2-4 4-4"
  },
  {
    "id": "bolt",
    "label": "能量",
    "purpose": "主动输出与供能",
    "path": "M13 2 4 14h7l-1 8 10-13h-7l0-7Z"
  },
  {
    "id": "flame",
    "label": "热量",
    "purpose": "燃烧与热能",
    "path": "M13 2c1 6-5 6-5 10-2-1-2-3-2-3-2 3-3 5-2 8a8 8 0 0 0 16-1c0-5-4-8-7-14ZM12 13c-2 2-3 3-3 5a3 3 0 0 0 6 0c0-2-2-3-3-5Z"
  },
  {
    "id": "spark",
    "label": "魔力",
    "purpose": "灵力与超自然储备",
    "path": "M12 2l2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8L12 2Z"
  },
  {
    "id": "sun",
    "label": "太阳",
    "purpose": "光照与太阳力量",
    "path": "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"
  },
  {
    "id": "moon",
    "label": "月相",
    "purpose": "夜晚与周期力量",
    "path": "M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z"
  },
  {
    "id": "atom",
    "label": "反应能",
    "purpose": "核能与科技力量",
    "path": "M20 12c0 2-3.6 4-8 4s-8-2-8-4 3.6-4 8-4 8 2 8 4ZM16 5c1.7 1-0.1 5.1-2.3 8.9s-5 6.9-6.7 5.9.1-5.1 2.3-8.9 5-6.9 6.7-5.9ZM8 5c-1.7 1 .1 5.1 2.3 8.9s5 6.9 6.7 5.9-.1-5.1-2.3-8.9S9.7 4 8 5ZM12 12h.01"
  },
  {
    "id": "focus",
    "label": "专注",
    "purpose": "注意力与精确控制",
    "path": "M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 12h.01"
  },
  {
    "id": "eye",
    "label": "感知",
    "purpose": "洞察与警觉",
    "path": "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
  },
  {
    "id": "brain",
    "label": "精神",
    "purpose": "理智与精神力量",
    "path": "M12 5c-2-4-7-2-6 2-4 0-5 5-2 7-2 4 3 8 6 5 1 2 2 2 2 1V5Zm0 0c2-4 7-2 6 2 4 0 5 5 2 7 2 4-3 8-6 5-1 2-2 2-2 1M6 7l2 2m-4 5 3-1m11-6-2 2m4 5-3-1"
  },
  {
    "id": "lotus",
    "label": "安定",
    "purpose": "冥想与内心平衡",
    "path": "M12 3c-4 4-5 9 0 14 5-5 4-10 0-14ZM8 10 3 7c-1 7 2 12 9 13 7-1 10-6 9-13l-5 3M3 17l-1 3c4 2 7 2 10 0 3 2 6 2 10 0l-1-3"
  },
  {
    "id": "shield",
    "label": "护盾",
    "purpose": "可消耗的防护",
    "path": "M12 2 21 6v6c0 5-4 8-9 10-5-2-9-5-9-10V6l9-4Z"
  },
  {
    "id": "armor",
    "label": "护甲",
    "purpose": "装备与结构防护",
    "path": "M8 3 3 6l2 5v10h14V11l2-5-5-3c0 3-8 3-8 0ZM8 11h8m-8 5h8"
  },
  {
    "id": "resilience",
    "label": "韧性",
    "purpose": "承受压力后恢复",
    "path": "M4 20c0-8 3-15 10-15h5m-3-3 3 3-3 3M4 20h16M8 17c0-4 1-7 4-9"
  },
  {
    "id": "money-bag",
    "label": "财富",
    "purpose": "金钱与交易",
    "path": "M8 3h8l-2 5h-4L8 3ZM9 8h6c2 3 6 6 6 10 0 3-4 4-9 4s-9-1-9-4c0-4 4-7 6-10ZM8 8h8M12 12v6m-2-4h4m-4 3h4"
  },
  {
    "id": "battery",
    "label": "电量",
    "purpose": "设备与储能",
    "path": "M4 6h14v12H4V6Zm14 4h3v4h-3M8 9v6m5-6v6"
  },
  {
    "id": "ammo",
    "label": "弹药",
    "purpose": "射击与补给",
    "path": "M5 9 8 3l3 6v11H5V9Zm0 7h6m4-7 3-6 3 6v11h-6V9Zm0 7h6"
  },
  {
    "id": "vial",
    "label": "药剂",
    "purpose": "治疗与消耗品",
    "path": "M9 3h6m-5 0v5L5 18c-1 2 0 3 2 3h10c2 0 3-1 2-3L14 8V3M8 14h8m-6 3h4"
  },
  {
    "id": "hourglass",
    "label": "时间",
    "purpose": "行动时限与剩余时间",
    "path": "M5 3h14M5 21h14M7 3v4c0 2 2 3 5 5-3 2-5 3-5 5v4m10-18v4c0 2-2 3-5 5 3 2 5 3 5 5v4M9 18l3-3 3 3"
  },
  {
    "id": "balance",
    "label": "平衡",
    "purpose": "秩序与立场",
    "path": "M12 3v18m-5 0h10M4 7l8-2 8 2M4 7l-3 7h6L4 7Zm16 0-3 7h6l-3-7ZM1 14c1 3 5 3 6 0m10 0c1 3 5 3 6 0"
  },
  {
    "id": "corruption",
    "label": "侵蚀",
    "purpose": "污染与失控积累",
    "path": "M15 3a9 9 0 1 0 6 11l-4 1 1-4-4 1 1-4-3 1 3-6ZM19 4h.01M21 8h.01M19 11h.01"
  }
].map(Object.freeze));
  const placeholder = Object.freeze({ id: 'unknown', path: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z' });
  function valid(id) { return catalog.some(icon => icon.id === id); }
  function svg(id) {
    const icon = catalog.find(icon => icon.id === id) || placeholder;
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + icon.path + '"/></svg>';
  }
  return Object.freeze({ version, catalog, valid, svg });
});
