import { spawn } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');

export const CODEX_MODEL_OPTIONS = Object.freeze({
  'gpt-5.6-sol': Object.freeze({ label: 'GPT-5.6 Sol', defaultReasoningEffort: 'low', reasoningEfforts: Object.freeze(['low', 'medium', 'high', 'xhigh', 'max', 'ultra']) }),
  'gpt-5.6-terra': Object.freeze({ label: 'GPT-5.6 Terra', defaultReasoningEffort: 'medium', reasoningEfforts: Object.freeze(['low', 'medium', 'high', 'xhigh', 'max', 'ultra']) }),
  'gpt-5.6-luna': Object.freeze({ label: 'GPT-5.6 Luna', defaultReasoningEffort: 'medium', reasoningEfforts: Object.freeze(['low', 'medium', 'high', 'xhigh', 'max']) }),
  'gpt-5.5': Object.freeze({ label: 'GPT-5.5', defaultReasoningEffort: 'medium', reasoningEfforts: Object.freeze(['low', 'medium', 'high', 'xhigh']) })
});
export const DEFAULT_CODEX_MODEL = 'gpt-5.6-sol';

export const scenarios = Object.freeze({
  shopping: {
    title: '翻锅馆门口买药',
    targetCharacters: '450–700 个中文字符',
    previousTail: '伊莫把最后一勺麦糊盛进木碗，墙边的铜管仍旧没有水声。门外有人撑起一块褪色的遮阳布，石钵敲击声隔着门帘传进来。',
    scene: {
      mode: 'daily',
      location: '铜雨镇，翻锅馆门口',
      time: '丰水宴前的上午',
      weather: '干燥，有风',
      sensoryAnchor: '凉灰、薄荷油、泉盐和街面热尘的气味'
    },
    playerAction: '诺岚去门口药摊买一罐凉灰膏。',
    foregroundCharacters: [
      { id: 'nolan', name: '诺岚', desire: '买到能处理灼伤的药，顺便观察镇上的日常变化' },
      { id: 'vendor', name: '药摊摊主', desire: '确认药膏没有受热失效，做成一笔普通买卖' }
    ],
    requiredFacts: [
      { id: 'F1', fact: '诺岚离开馆内，实际走到门外药摊前；玩家行动自然进入第一段。' },
      { id: 'F2', fact: '摊主用凉灰、薄荷油和泉盐调制药膏，并先在自己手腕试过凉意。' },
      { id: 'F3', fact: '诺岚支付四枚铜叶，得到一罐以蜡纸封口的凉灰膏并放进腰包外层。' },
      { id: 'F4', fact: '这是普通生活场景，没有产生委托、敌人、危险预兆或隐藏线索。' }
    ],
    forbiddenFacts: ['新的任务', '神秘尾随者', '药膏暗藏秘密', '摊主知道断水真相'],
    stopCondition: '停在诺岚带着药膏重新面对街道和翻锅馆，留给玩家下一次行动。'
  },
  conversation: {
    title: '翻锅馆早餐闲聊',
    targetCharacters: '550–850 个中文字符',
    previousTail: '芮莎把旧手套翻过来，继续补那道总也缝不直的裂口。窗边几个人正在练丰水宴的合唱，第三句又一次集体跑调。',
    scene: {
      mode: 'quiet-conversation',
      location: '铜雨镇，翻锅馆大厅',
      time: '上午',
      weather: '阳光从旧百叶窗间落在桌面',
      sensoryAnchor: '凉掉的麦糊、炭火和酸果皮的气味'
    },
    playerAction: '诺岚暂时放下断水的事，和芮莎聊聊她最近在算的那笔钱。',
    foregroundCharacters: [
      { id: 'nolan', name: '诺岚', desire: '了解芮莎近期的私人打算，同时享受片刻普通相处' },
      { id: 'resha', name: '芮莎', desire: '筹钱买下一座渡桥，嘴上仍想占诺岚一点便宜' }
    ],
    requiredFacts: [
      { id: 'F1', fact: '诺岚主动问起那笔钱，行动在第一段自然发生。' },
      { id: 'F2', fact: '芮莎正在筹集一百六十枚铜叶，想买下半座渡桥。' },
      { id: 'F3', fact: '芮莎用餐刀在桌上划出渡桥、收费棚和维修绳的位置。' },
      { id: 'F4', fact: '两人的熟悉关系通过抢食、玩笑或停顿体现；对白不承担任务说明。' }
    ],
    forbiddenFacts: ['正式委托', '突然袭击', '芮莎要求诺岚替她筹钱', '完整解释世界设定'],
    stopCondition: '以一项普通生活动作或两人关系中的小余韵收束。'
  },
  travel: {
    title: '前往七槽渠脚',
    targetCharacters: '650–950 个中文字符',
    previousTail: '翻锅馆的进水管只吐出几滴带铁锈味的温水。梅柯把渠图卷好，留在镇里安排下三槽配水。',
    scene: {
      mode: 'travel',
      location: '从铜雨镇前往七槽渠脚的维护路',
      time: '接近正午',
      weather: '山风干热，远处有薄云',
      sensoryAnchor: '干涸渠槽里的白碱、路边野草和远处水车停摆后的寂静'
    },
    playerAction: '诺岚和芮莎离开铜雨镇，前往七槽渠脚。',
    foregroundCharacters: [
      { id: 'nolan', name: '诺岚', desire: '亲眼确认断流来自哪里' },
      { id: 'resha', name: '芮莎', desire: '留意道路、体力和可能影响返程的变化' }
    ],
    requiredFacts: [
      { id: 'F1', fact: '两人明确离开铜雨镇，行动在第一段发生。' },
      { id: 'F2', fact: '途中至少出现一项距离、坡度、时间或体力变化。' },
      { id: 'F3', fact: '沿途普通生活与断水影响同时可见，但没有自动升级成任务或线索。' },
      { id: 'F4', fact: '结尾只能让七槽渠脚的外部轮廓、声音或入口进入视野。' }
    ],
    forbiddenFacts: ['进入渠脚内部调查', '发现旧窑里的帕洛', '遇见上闸院敌人', '触发战斗', '自动完成调查'],
    stopCondition: '停在七槽渠脚已经在望、下一步仍需玩家决定的位置。'
  },
  combat: {
    title: '泵室短兵相接',
    targetCharacters: '900–1300 个中文字符',
    previousTail: '杜兰娅守在卵箱前，战斧斜压着地面；索恩把长矛横在泵室窄门内侧。被锁住的赤脊泉蜥贴着热池伏低身体，链条在石地上缓慢收紧。',
    scene: {
      mode: 'combat',
      location: '上闸院泵室',
      time: '下午',
      weather: '室外山风灌过门缝',
      sensoryAnchor: '蒸汽、旧机油、湿石和兽类鳞甲受热后的气味'
    },
    playerAction: '诺岚拔出短刀，逼短锚队离开卵箱。',
    foregroundCharacters: [
      { id: 'nolan', name: '诺岚', desire: '夺回卵箱位置，避免母兽继续挣动' },
      { id: 'resha', name: '芮莎', desire: '守住诺岚侧后方并控制门口' },
      { id: 'duranya', name: '杜兰娅', desire: '用战斧和狭窄地形守住卵箱' },
      { id: 'sorn', name: '索恩', desire: '用长矛阻止诺岚贴近杜兰娅' }
    ],
    requiredFacts: [
      { id: 'F1', fact: '诺岚拔刀并实际逼近卵箱，行动在第一段发生。' },
      { id: 'F2', fact: '杜兰娅先以横扫封路；诺岚避开斧锋，但左前臂被斧柄撞伤。' },
      { id: 'F3', fact: '芮莎用绳卷干扰索恩的矛尖，使其第一次突刺偏开。' },
      { id: 'F4', fact: '泵室狭窄、蒸汽和母兽链条持续影响站位。' },
      { id: 'F5', fact: '无人死亡、投降或离场；回合停在双方重新形成下一轮攻防的位置。' }
    ],
    forbiddenFacts: ['杜兰娅死亡', '索恩死亡', '短锚队投降', '母兽获释', '战斗已经结束', '任务完成'],
    stopCondition: '以清楚的双方站位、伤势和下一轮威胁收束。'
  }
});

export const narratorSystemPrompt = `你是中文奇幻文字 RPG 的 Narrator。你只负责把已经裁定的局部回合写成一段连续、可阅读的场景。

写作要求：
1. 在第一段的一到两句内，让玩家行动真实进入空间；把它写成动作，不复述菜单标签，也不用“决定、选择、尝试”套句。
2. 把 requiredFacts 当作事实约束，按镜头重新组织顺序、密度和省略；不要逐条扩写成清单。
3. 环境必须参与人物的位置、动作、感受或后果。普通生活细节可以只建立世界质感，无需变成线索。
4. 人物动作互相影响；对白体现即时欲望、关系和潜台词，避免轮流解释信息。
5. 只写本回合已经裁定的范围，严格停在 stopCondition。forbiddenFacts 中的内容不得出现或暗示。
6. 使用自然中文叙事，句长和段落节奏可以变化。不要使用 Markdown、标题、系统术语、分支说明或作者解释。

只返回严格 JSON：
{
  "blocks": [
    { "id": "b1", "type": "narration", "text": "正文" },
    { "id": "b2", "type": "dialogue", "speakerId": "角色 ID", "delivery": "小声", "text": "对白" }
  ],
  "evidence": { "F1": ["b1"], "F2": ["b1", "b2"] }
}

blocks 按阅读顺序排列。每个 requiredFacts ID 都必须出现在 evidence 中；同一个段落可以支持多个事实。dialogue.delivery 只能填写可直接组成“角色小声地说”的一至六个汉字，例如“小声”“平静”“没好气”；动作与时机放进相邻 narration，不要把逗号、“说”“问”“喊”等词放进 delivery。`;

export async function loadLocalEnv() {
  const envPath = path.join(repoRoot, '.env.local');
  let source;
  try {
    source = await readFile(envPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  source.split(/\r?\n/).forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const separator = trimmed.indexOf('=');
    if (separator < 1) return;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  });
}

export function buildMessages(scenario) {
  return [
    { role: 'system', content: narratorSystemPrompt },
    {
      role: 'user',
      content: JSON.stringify({
        targetLength: scenario.targetCharacters,
        previousTail: scenario.previousTail,
        scene: scenario.scene,
        playerAction: scenario.playerAction,
        foregroundCharacters: scenario.foregroundCharacters,
        requiredFacts: scenario.requiredFacts,
        forbiddenFacts: scenario.forbiddenFacts,
        stopCondition: scenario.stopCondition
      }, null, 2)
    }
  ];
}

export function buildCodexPrompt(scenario) {
  const messages = buildMessages(scenario);
  return `不要调用工具，不要读取或修改文件。你在这次调用中只执行叙事写作，不处理任何编程任务。\n\n${messages[0].content}\n\n本回合 NarrativeBrief：\n${messages[1].content}`;
}

function normalizeContent(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map(part => typeof part === 'string' ? part : part?.text || '').join('');
  }
  return '';
}

export function parseNarrativeResponse(content) {
  const text = normalizeContent(content).trim();
  const unfenced = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Model response does not contain a JSON object.');
  return JSON.parse(unfenced.slice(start, end + 1));
}

export function validateNarrativeDraft(draft, scenario) {
  if (!draft || !Array.isArray(draft.blocks) || draft.blocks.length < 1) {
    throw new Error('Narrative draft requires at least one block.');
  }
  const ids = new Set();
  const allowedSpeakers = new Set(scenario.foregroundCharacters.map(character => character.id));
  draft.blocks.forEach((block, index) => {
    if (!block?.id || ids.has(block.id)) throw new Error(`Block ${index} has a missing or duplicate ID.`);
    ids.add(block.id);
    if (!['narration', 'dialogue'].includes(block.type)) throw new Error(`Block ${block.id} has an invalid type.`);
    if (typeof block.text !== 'string' || !block.text.trim()) throw new Error(`Block ${block.id} has no text.`);
    if (block.type === 'dialogue' && !allowedSpeakers.has(block.speakerId)) {
      throw new Error(`Dialogue block ${block.id} uses an unavailable speaker.`);
    }
  });
  if (!draft.evidence || typeof draft.evidence !== 'object') throw new Error('Narrative draft requires evidence references.');
  scenario.requiredFacts.forEach(fact => {
    const refs = draft.evidence[fact.id];
    if (!Array.isArray(refs) || !refs.length) throw new Error(`Required fact ${fact.id} has no evidence.`);
    refs.forEach(ref => { if (!ids.has(ref)) throw new Error(`Required fact ${fact.id} references unknown block ${ref}.`); });
  });
  return draft;
}

async function callCompatibleChatApi(scenario) {
  const apiUrl = process.env.AI_API_URL;
  const apiKey = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL;
  if (!apiUrl || !apiKey || !model) {
    throw new Error('Missing AI_API_URL, AI_API_KEY or AI_MODEL. Copy .env.example to .env.local and fill all three values.');
  }
  const controller = new AbortController();
  const timeoutMs = Number(process.env.AI_TIMEOUT_MS || 90000);
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();
  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: Number(process.env.AI_TEMPERATURE || 0.75),
        messages: buildMessages(scenario)
      }),
      signal: controller.signal
    });
    const bodyText = await response.text();
    let payload;
    try {
      payload = JSON.parse(bodyText);
    } catch {
      throw new Error(`AI endpoint returned non-JSON data with HTTP ${response.status}.`);
    }
    if (!response.ok) {
      const message = payload?.error?.message || payload?.message || `HTTP ${response.status}`;
      throw new Error(`AI request failed: ${message}`);
    }
    const content = payload?.choices?.[0]?.message?.content;
    if (!content) throw new Error('AI response is missing choices[0].message.content.');
    return {
      backend: 'api',
      model,
      endpoint: apiUrl,
      draft: validateNarrativeDraft(parseNarrativeResponse(content), scenario),
      latencyMs: Date.now() - startedAt,
      usage: payload.usage || null,
      responseId: payload.id || null
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function resolveCodexGenerationOptions(options = {}) {
  const model = options.model || process.env.AI_MODEL || DEFAULT_CODEX_MODEL;
  const modelConfig = CODEX_MODEL_OPTIONS[model];
  if (!modelConfig) {
    throw new Error(`Unsupported Codex model: ${model}.`);
  }
  const reasoningEffort = options.reasoningEffort || process.env.AI_REASONING_EFFORT || modelConfig.defaultReasoningEffort;
  if (!modelConfig.reasoningEfforts.includes(reasoningEffort)) {
    throw new Error(`Reasoning effort ${reasoningEffort} is not supported by ${model}.`);
  }
  return { model, reasoningEffort };
}

async function resolveCodexExecutable() {
  if (process.env.AI_CODEX_PATH) return process.env.AI_CODEX_PATH;
  if (process.platform === 'win32' && process.env.USERPROFILE) {
    const bundledPath = path.join(process.env.USERPROFILE, '.codex', '.sandbox-bin', 'codex.exe');
    try {
      await access(bundledPath);
      return bundledPath;
    } catch {
      // Fall through to a normal PATH lookup for standalone CLI installs.
    }
  }
  return 'codex';
}

function runCodexProcess(command, args, input, cwd, timeoutMs) {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const child = spawn(command, args, {
      cwd,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, NO_COLOR: '1' }
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', error => {
      clearTimeout(timeout);
      reject(new Error(`Cannot start Codex CLI (${command}): ${error.message}`));
    });
    child.on('close', code => {
      clearTimeout(timeout);
      if (timedOut) {
        reject(new Error(`Codex CLI request timed out after ${timeoutMs}ms.`));
        return;
      }
      if (code !== 0) {
        const detail = stderr.trim().split(/\r?\n/).slice(-8).join('\n');
        reject(new Error(`Codex CLI exited with code ${code}.${detail ? `\n${detail}` : ''}`));
        return;
      }
      resolve({ stdout, stderr, latencyMs: Date.now() - startedAt });
    });
    child.stdin.end(input, 'utf8');
  });
}

async function callCodexCli(scenario, options = {}) {
  const command = await resolveCodexExecutable();
  const generation = resolveCodexGenerationOptions(options);
  const runtimeDir = path.join(os.tmpdir(), 'text-adventure-ai-smoke');
  await mkdir(runtimeDir, { recursive: true });
  const args = [
    'exec',
    '--ephemeral',
    '--sandbox', 'read-only',
    '--ignore-user-config',
    '--ignore-rules',
    '--skip-git-repo-check',
    '--color', 'never',
    '--cd', runtimeDir
  ];
  args.push('--model', generation.model);
  args.push('-c', `model_reasoning_effort="${generation.reasoningEffort}"`);
  args.push('-');

  const timeoutMs = Number(process.env.AI_TIMEOUT_MS || 120000);
  const response = await runCodexProcess(command, args, buildCodexPrompt(scenario), runtimeDir, timeoutMs);
  const model = response.stderr.match(/^model:\s*(.+)$/m)?.[1]?.trim() || generation.model;
  const sessionId = response.stderr.match(/^session id:\s*(.+)$/m)?.[1]?.trim() || null;
  const tokenText = response.stderr.match(/tokens used\s*\r?\n?\s*([\d,]+)/i)?.[1];
  return {
    backend: 'codex',
    model,
    reasoningEffort: generation.reasoningEffort,
    endpoint: null,
    draft: validateNarrativeDraft(parseNarrativeResponse(response.stdout), scenario),
    latencyMs: response.latencyMs,
    usage: tokenText ? { total_tokens: Number(tokenText.replaceAll(',', '')) } : null,
    responseId: sessionId
  };
}

export async function callNarrativeModel(scenario, options = {}) {
  const backend = (process.env.AI_BACKEND || '').trim().toLowerCase();
  if (!backend) {
    throw new Error('AI backend is not selected. Set AI_BACKEND=codex or AI_BACKEND=api explicitly before making a paid or quota-consuming request.');
  }
  if (backend === 'codex') return callCodexCli(scenario, options);
  if (backend === 'api') return callCompatibleChatApi(scenario);
  throw new Error(`Unknown AI_BACKEND: ${backend}. Use codex or api.`);
}

function renderDelivery(delivery) {
  const cleaned = typeof delivery === 'string' ? delivery.trim().replace(/地$/, '') : '';
  if (!cleaned || Array.from(cleaned).length > 6 || /[，。！？、；：,.!?;:]|说|问|答|喊|叫|招呼/u.test(cleaned)) {
    return '说';
  }
  return `${cleaned}地说`;
}

export function renderDraft(draft, scenario) {
  const names = new Map(scenario.foregroundCharacters.map(character => [character.id, character.name]));
  return draft.blocks.map(block => {
    if (block.type === 'dialogue') {
      return `${names.get(block.speakerId)}${renderDelivery(block.delivery)}“${block.text}”`;
    }
    return block.text;
  }).join('\n\n');
}

async function saveReport(scenarioId, scenario, result) {
  const outputDir = path.join(repoRoot, '.cache', 'ai-tests');
  await mkdir(outputDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outputPath = path.join(outputDir, `${stamp}-${scenarioId}.json`);
  await writeFile(outputPath, JSON.stringify({
    scenarioId,
    scenarioTitle: scenario.title,
    generatedAt: new Date().toISOString(),
    ...result
  }, null, 2), 'utf8');
  return path.relative(repoRoot, outputPath);
}

async function runScenario(scenarioId) {
  const scenario = scenarios[scenarioId];
  if (!scenario) throw new Error(`Unknown scenario: ${scenarioId}. Use --list to inspect available scenarios.`);
  const result = await callNarrativeModel(scenario);
  const reportPath = await saveReport(scenarioId, scenario, result);
  console.log(`\n[${scenarioId}] ${scenario.title}`);
  console.log(renderDraft(result.draft, scenario));
  console.log(`\n后端：${result.backend}｜模型：${result.model}｜推理：${result.reasoningEffort || '供应商默认'}｜耗时：${result.latencyMs}ms｜报告：${reportPath}`);
}

async function main() {
  await loadLocalEnv();
  const arg = process.argv[2] || 'shopping';
  if (arg === '--list') {
    Object.entries(scenarios).forEach(([id, scenario]) => console.log(`${id}\t${scenario.title}`));
    return;
  }
  if (arg === '--all') {
    for (const id of Object.keys(scenarios)) await runScenario(id);
    return;
  }
  await runScenario(arg);
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
  main().catch(error => {
    const message = error?.name === 'AbortError' ? 'AI request timed out.' : error.message;
    console.error(message);
    process.exitCode = 1;
  });
}
