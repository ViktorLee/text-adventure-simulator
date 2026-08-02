import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import narrativeDraftContract from '../src/runtime/narrative-draft-contract.js';

const {
  buildNarrativeDraftContract,
  lintNarrativeDraft: lintNarrativeDraftContract,
  normalizeNarrativeDraftForValidation
} = narrativeDraftContract;

export { normalizeNarrativeDraftForValidation };

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');

export const CODEX_MODEL_OPTIONS = Object.freeze({
  'gpt-5.6-sol': Object.freeze({ label: 'GPT-5.6 Sol', defaultReasoningEffort: 'low', reasoningEfforts: Object.freeze(['low', 'medium', 'high', 'xhigh', 'max', 'ultra']) }),
  'gpt-5.6-terra': Object.freeze({ label: 'GPT-5.6 Terra', defaultReasoningEffort: 'medium', reasoningEfforts: Object.freeze(['low', 'medium', 'high', 'xhigh', 'max', 'ultra']) }),
  'gpt-5.6-luna': Object.freeze({ label: 'GPT-5.6 Luna', defaultReasoningEffort: 'medium', reasoningEfforts: Object.freeze(['low', 'medium', 'high', 'xhigh', 'max']) }),
  'gpt-5.5': Object.freeze({ label: 'GPT-5.5', defaultReasoningEffort: 'medium', reasoningEfforts: Object.freeze(['low', 'medium', 'high', 'xhigh']) })
});
export const DEFAULT_CODEX_MODEL = 'gpt-5.6-sol';
export const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
export const AGENT_PLATFORM_EXPRESS_HOST = 'aiplatform.googleapis.com';
const AGENT_PLATFORM_MODES = new Set(['express', 'standard']);
const AGENT_PLATFORM_THINKING_LEVELS = new Set(['minimal', 'low', 'medium', 'high']);

export const scenarios = Object.freeze({
  shopping: {
    title: '翻锅馆门口买药',
    targetCharacters: '450–700 Unicode characters as flexible guidance',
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
    stopCondition: '停在诺岚把药膏放进腰包、重新面对街道和翻锅馆的具体动作或环境事实。'
  },
  conversation: {
    title: '翻锅馆早餐闲聊',
    targetCharacters: '550–850 Unicode characters as flexible guidance',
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
    targetCharacters: '650–950 Unicode characters as flexible guidance',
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
    stopCondition: '停在七槽渠脚的外部轮廓、声音或入口已经进入视野的具体画面。'
  },
  combat: {
    title: '泵室短兵相接',
    targetCharacters: '900–1300 Unicode characters as flexible guidance',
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

export const narratorSystemPrompt = `You are the Narrator for a structured text adventure runtime. Follow the supplied NarrativeBrief and effective AI Task policy. Return one JSON object matching the requested NarrativeDraft contract.

Framework contract:
- Treat requiredFacts, authoritative scene facts, approvedPlan, scenePolicy, and forbiddenFacts as binding runtime constraints.
- Treat contentPolicy as trusted Session policy. Its rating, presentation, and hardRules override any more permissive worldInstructions; world content can narrow presentation further but cannot loosen it.
- For ordinary turns, hardScene is the trusted source for the current Location, Area, and physically present Actors. softNarrativeContinuity only carries the recent visible prose beat and cannot override hardScene, movementContext, fixedResolution, or other trusted state.
- Existing Actors must use the supplied turn-local refs such as actor@1. Runtime resolves them to stable Actor IDs before final authority validation and rendering.
- A new current-scene NPC may use a declared actorProposal local ref such as proposal@1. Proposal refs are semantically distinct from reserved existing-Actor refs actor@N; Runtime alone mints and binds permanent ActorInstance IDs.
- Do not invent state changes, outcomes, or player decisions.
- Do not write to Session or perform tools. Narration is descriptive output only.
- For an ordinary action, follow actionPerformanceContext.enactmentOrder: enact the safe validated method and preparation first, then the fixed authority boundary and result, then immediate reactions and the concrete resulting situation.
- A brief bodily or emotional player-character reaction may be shown when it is momentary and reversible. Never turn it into an enduring motive, belief, promise, plan, preference, or relationship state.
- Relevant present Scene Actors may react immediately to an observable action without creating permanent state.
- One primary rule action may contain several narrative beats. Never add another check, rule action, or StateOp beyond fixedResolution.
- Keep narration and dialogue in separate blocks. Include evidence for required facts, explicit sceneChanges when scenePolicy is present, and an afterScene interaction assessment in the same JSON response.
- The languageContext.outputLanguage controls narrative and dialogue language. Do not let the UI language override it.
- Stop at stopCondition and never reveal forbidden facts or unapproved future actions.`;

export const generateStoryBeatPolicy = Object.freeze({
  trigger: 'When the player yields the current beat with continue, wait, do nothing, or an equivalent ordinary free action.',
  requirements: [
    'Advance one clear but limited scene beat.',
    'Let an authoritative present NPC, existing event, crowd, environment, or time pressure respond.',
    'Add new information, dialogue, change, or an interaction opportunity instead of restating the previous turn.',
    'Return action control to the player without deciding a major action, accepting a quest, attacking, changing Location, or consuming resources for them.'
  ]
});

export const generateInitialStartAuthorityPolicy = Object.freeze({
  backgroundPeople: 'Anonymous crowds, traders, and passersby may remain environmental background.',
  foregroundRule: 'Use supplied turn-local actor@N refs for existing people. A newly created named person who speaks, acts, directly participates, waits for an answer, or may continue interacting must use a distinct actorProposal local ref so Runtime can materialize the participant.',
  proposalBoundary: 'actorProposal refs exist only inside the current NarrativeDraft. Never supply a permanent instanceId, templateId, location, presence, capability, resource, status, relationship, knowledge, inventory, equipment, quest or combat field.',
  emptyCastFallback: 'When no actor is available, establish pressure through an environment event, sign, queue, sound, weather, or road condition.'
});

export const readableNarrativePresentationPolicy = Object.freeze({
  paragraphs: 'Use short paragraphs of usually 1–3 sentences, with one visual focus, action, or information unit per paragraph.',
  separation: 'Keep environment, character focus, events, and dialogue in separate paragraphs or dialogue blocks. Preserve meaningful blank lines.',
  density: 'Give physical action, consequence, reaction, and the resulting situation enough separate space to read naturally. Keep each unit purposeful.',
  ordinary: 'For an ordinary turn, normally produce about 6–9 narrative units before applying the supplied reading-length offset.',
  opening: 'For Turn 0, normally produce about 8–12 short narrative units with room for setting, character placement, a live event, and a concrete decision point.'
});

export const generateInitialStartPresentationPolicy = Object.freeze({
  order: [
    'Establish the world, era, or current region in 1–3 sentences.',
    'Describe the current Location or Area as its own readable unit.',
    'Bring the player character into the frame.',
    'Mention only identity, equipment, and appearance needed for this opening.',
    'Show the event happening now.',
    'Stop where the player must judge or respond.'
  ],
  avoid: ['long world history', 'complete character biography', 'all setting facts in the first sentence']
});

export const narrativeStructureRepairSystemPrompt = `You repair the structure of one NarrativeDraft after strict validation failed. Return exactly one repaired NarrativeDraft JSON object.

Framework contract:
- Treat validationError as the first known defect, then check the entire draft against the complete NarrativeDraft contract.
- Preserve and obey the supplied trusted contentPolicy. It overrides any more permissive World instruction and remains identical to the initial narrative request.
- Repair every contract defect that can be resolved safely in this single response. The result must pass the complete contract, not only the reported error.
- Preserve required facts, fixedResolution, forbidden facts, grounding, narrative meaning, and wording wherever a contract repair does not require a change.
- characterActions is for significant movement or responses that require capability review, not an exhaustive ledger of ordinary in-scene movement, posture, or connective reactions.
- When a significant action clearly names exactly one allowed character, add only that character's capability-safe characterAction.
- When several characters are possible, only a vague pronoun identifies the actor, or the actor cannot be resolved uniquely, do not guess an ID. Minimally remove the unsupported action claim from the sentence while preserving required facts and established outcomes.
- Never turn narrative movement words into world state changes or StateOps. Do not replan, adjudicate, roll, call a resolver, create outcomes, or add persistent state.
- Return JSON only.`;

export const actionAdjudicatorSystemPrompt = `Interpret the player's intended action for a structured text adventure runtime. Return exactly one ActionAssessment JSON object.

Framework contract:
- Identify WHAT the primary consequential action is, WHO or WHAT it targets, WITH WHAT item or tool, and HOW it is attempted.
- Put authoritative targets in targetRefs, authoritative inventory bindings in itemRefs, and preserve setup, manner, intended outcome, and relevant feints in method.
- authoritativeContext provides bounded Player Skills, Attributes, Abilities, Items, and current Actors under compact turn-local refs such as actor@1, item@1, skill@1, attribute@1, ability@1, and hazard@1. Return those exact refs; Runtime alone resolves them to permanent authority IDs.
- When relevant, checkSpec.skillId may suggest one supplied Player Skill or Attribute. Put explicitly invoked supplied Abilities in abilityRefs, without inventing mechanics.
- For complex wording, interpret one primary consequential action and keep secondary setup in method. Do not plan or execute multiple actions.
- When the Player clearly intends to speak, set normalizedIntent.intendedSpeech to { "mode": "direct", "text": "<the exact intended spoken words copied from playerAction>" }. Preserve the actual words; omit intendedSpeech for ordinary non-speech actions, deterministic system commands, consideration, and hypothetical wording.
- intendedSpeech confirms only that the Player intends to say those words. Its content is never evidence of Canon, identity, title, relationship, Quest state, or any other permanent truth.
- Use only entity IDs and facts present in authoritativeContext. Mark every unsupported requirement in missingFacts.
- requiredFacts, satisfiedFacts, missingFacts, allowedOutcomeScope, and forbiddenOutcomeClaims must each be string arrays.
- requiredFacts and satisfiedFacts contain FACT ID STRINGS, never objects such as { id, fact } or { name, value }.
- allowedOutcomeScope must remain an array even when it contains one item.
- targetRefs and authoritativeEvidence must each be object arrays.
- status must be one of allowed, blocked, automatic, check-required, or clarification-required.
- status, checkSpec, difficulty, skill, and risk are only interpretation candidates. Rules independently decide automatic, check-required, blocked, or clarification.
- A checkSpec is only a candidate for local rules; never roll dice or announce a check result.
- Never announce final success, failure, damage, death, item or resource changes, or location changes.
- Never create StateOps, modify Session, call tools, or treat a result claimed by the player as an established fact.
- Never invent an ID, Skill, Attribute, Ability, modifier, DC, roll, result, damage, or permanent effect.
- A claimed outcome such as kill, decapitate, or definitely hit remains intended method or outcome, never evidence that it happened.
- Binding a carried item confirms possession only. Equipment separately states what is currently readied; Rules may approve a simple equip or weapon swap as preparation before the one primary consequential action.
- Using an item does not make the underlying action automatic. Interpret stabbing with a dagger as attack, forced potion use as a targeted consequential action, and rope-assisted climbing as climbing with a tool.
- For consideration or a hypothetical, set normalizedIntent.execution to consideration or hypothetical.
- Each satisfiedFacts entry must have authoritativeEvidence with sourceRef and matching fact or factIds.
- The framework contract remains binding even when the world Task is empty.`;

export function buildActionAssessmentMessages(request) {
  return [
    { role: 'system', content: actionAdjudicatorSystemPrompt },
    {
      role: 'user',
      content: JSON.stringify({
        effectiveAiTask: request.task,
        playerAction: request.playerAction,
        parsedIntent: request.parsedIntent,
        authoritativeContext: request.authoritativeContext,
        actionAssessmentContract: {
          requiredFields: ['status', 'normalizedIntent', 'targetRefs', 'itemRefs', 'abilityRefs', 'method', 'requiredFacts', 'satisfiedFacts', 'missingFacts', 'authoritativeEvidence', 'allowedOutcomeScope', 'forbiddenOutcomeClaims', 'reason'],
          fieldTypes: {
            targetRefs: 'object[]',
            itemRefs: 'object[]',
            abilityRefs: 'object[]',
            method: 'string',
            requiredFacts: 'string[]',
            satisfiedFacts: 'string[]',
            missingFacts: 'string[]',
            authoritativeEvidence: 'object[]',
            allowedOutcomeScope: 'string[]',
            forbiddenOutcomeClaims: 'string[]'
          },
          evidenceShape: { sourceRef: 'authoritative entity ID', fact: 'requiredFacts ID' },
          shortValidShape: {
            status: 'allowed',
            normalizedIntent: { action: 'observe', execution: 'execute' },
            targetRefs: [],
            itemRefs: [],
            abilityRefs: [],
            method: 'observe the current scene',
            requiredFacts: ['target-present'],
            satisfiedFacts: ['target-present'],
            missingFacts: [],
            authoritativeEvidence: [{ sourceRef: 'actor:target', fact: 'target-present' }],
            allowedOutcomeScope: ['describe the attempted action'],
            forbiddenOutcomeClaims: ['damage'],
            reason: 'Only confirmed facts may be narrated.'
          }
        }
      }, null, 2)
    }
  ];
}

export function buildActionAssessmentPrompt(request) {
  const messages = buildActionAssessmentMessages(request);
  return `Do not call tools or read or modify files. Perform only ActionAssessment interpretation.\n\n${messages[0].content}\n\nAction request:\n${messages[1].content}`;
}

export async function callActionAdjudicator(request, options = {}) {
  const backend = (process.env.AI_BACKEND || '').trim().toLowerCase();
  if (backend === 'api' || backend === 'gemini') {
    const result = await callCompatibleJsonApi(buildActionAssessmentMessages(request), backend);
    return {
      backend: result.backend,
      assessment: result.value,
      model: result.model,
      reasoningEffort: result.reasoningEffort,
      latencyMs: result.latencyMs,
      usage: result.usage,
      responseId: result.responseId
    };
  }
  if (backend === 'agent-platform') {
    const result = await callAgentPlatformJsonApi(buildActionAssessmentMessages(request));
    return {
      backend: result.backend,
      assessment: result.value,
      model: result.model,
      reasoningEffort: result.reasoningEffort,
      latencyMs: result.latencyMs,
      usage: result.usage,
      responseId: result.responseId
    };
  }
  const result = await callCodexJson(buildActionAssessmentPrompt(request), options);
  return {
    assessment: result.value,
    model: result.model,
    reasoningEffort: result.reasoningEffort,
    latencyMs: result.latencyMs,
    usage: result.usage
  };
}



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

function narrativeBriefPayload(scenario) {
  return {
    targetLength: scenario.targetCharacters,
    lengthUnit: scenario.lengthUnit || '',
    aiTask: scenario.aiTask || null,
    worldInstructions: scenario.worldInstructions || {},
    contentPolicy: scenario.contentPolicy || null,
    previousTail: scenario.previousTail,
    continuity: scenario.continuity || [],
    softNarrativeContinuity: scenario.softNarrativeContinuity || null,
    hardScene: scenario.hardScene || null,
    movementContext: scenario.movementContext || null,
    authoritativeChangesSinceLastNarrative: scenario.authoritativeChangesSinceLastNarrative || null,
    memoryContext: scenario.memoryContext || { facts: [], events: [], unresolvedThreads: [], memorySummaries: [], recentNarrative: [] },
    languageContext: scenario.languageContext || { outputLanguage: 'zh-CN', worldSourceLanguage: 'und', literalPreserve: [], policies: [] },
    softValidation: scenario.softValidation || null,
    itemAuthority: scenario.itemAuthority || null,
    characterContexts: scenario.characterContexts || [],
    narratorActors: scenario.narratorActors || [],
    rulesContext: scenario.rulesContext || {},
    scene: scenario.scene,
    openingFallback: scenario.openingFallback || null,
    playerAction: scenario.playerAction,
    foregroundCharacters: scenario.foregroundCharacters,
    availableCharacters: scenario.availableCharacters || [],
    approvedPlan: scenario.approvedPlan || null,
    actionAssessment: scenario.actionAssessment || null,
    actionPerformanceContext: scenario.actionPerformanceContext || null,
    fixedResolution: scenario.fixedResolution || null,
    scenePolicy: scenario.scenePolicy || null,
    requiredFacts: scenario.requiredFacts,
    forbiddenFacts: scenario.forbiddenFacts,
    stopCondition: scenario.stopCondition
  };
}

function repairCharacter(character) {
  return {
    id: character?.id || null,
    entityId: character?.entityId || null,
    name: character?.name || null,
    shortName: character?.shortName || null,
    canMove: character?.capabilities?.canMove !== false,
    canRespond: character?.capabilities?.canRespond !== false,
    canSpeak: character?.capabilities?.canSpeak !== false
  };
}

export function buildNarrativeRepairContext(brief, normalizedDraft, validationError) {
  const contract = buildNarrativeDraftContract(brief);
  const seenCharacters = new Set();
  const suppliedCharacters = Array.isArray(brief.narratorActors) && brief.narratorActors.length
    ? brief.narratorActors
    : [
        ...(Array.isArray(brief.foregroundCharacters) ? brief.foregroundCharacters : []),
        ...(Array.isArray(brief.availableCharacters) ? brief.availableCharacters : [])
      ];
  const allowedCharacters = suppliedCharacters.filter(character => {
    const key = String(character?.id || character?.entityId || '');
    if (!key || seenCharacters.has(key)) return false;
    seenCharacters.add(key);
    return true;
  }).map(repairCharacter);
  const scenePolicy = brief.scenePolicy && typeof brief.scenePolicy === 'object'
    ? {
        currentCharacterIds: Array.isArray(brief.scenePolicy.currentCharacterIds) ? brief.scenePolicy.currentCharacterIds : [],
        allowedEnterCharacterIds: Array.isArray(brief.scenePolicy.allowedEnterCharacterIds) ? brief.scenePolicy.allowedEnterCharacterIds : [],
        allowedLeaveCharacterIds: Array.isArray(brief.scenePolicy.allowedLeaveCharacterIds) ? brief.scenePolicy.allowedLeaveCharacterIds : []
      }
    : null;
  return {
    normalizedDraft,
    validationError: String(validationError || ''),
    narrativeDraftContract: contract,
    outputLanguage: brief.languageContext?.outputLanguage || 'und',
    contentPolicy: brief.contentPolicy || null,
    allowedCharacters,
    requiredFacts: Array.isArray(brief.requiredFacts) ? brief.requiredFacts : [],
    groundingIds: contract.allowedValues.groundingIds,
    scenePolicy,
    fixedResolution: brief.fixedResolution || null,
    forbiddenFacts: Array.isArray(brief.forbiddenFacts) ? brief.forbiddenFacts : [],
    stopCondition: brief.stopCondition || ''
  };
}

export function buildMessages(scenario, request = {}) {
  const brief = narrativeBriefPayload(scenario);
  const contract = buildNarrativeDraftContract(brief);
  if (request.kind === 'structural-repair') {
    return [
      { role: 'system', content: narrativeStructureRepairSystemPrompt },
      {
        role: 'user',
        content: JSON.stringify(buildNarrativeRepairContext(
          brief,
          request.normalizedDraft,
          request.validationError
        ), null, 2)
      }
    ];
  }
  const hasNarratorActors = brief.narratorActors.length > 0;
  return [
    { role: 'system', content: narratorSystemPrompt },
    {
      role: 'user',
      content: JSON.stringify({
        targetLength: scenario.targetCharacters,
        lengthUnit: scenario.lengthUnit || '',
        aiTask: scenario.aiTask || null,
        modulePolicy: scenario.aiTask?.taskName === 'generateInitialStart'
          ? {
              actorAuthority: generateInitialStartAuthorityPolicy,
              presentation: generateInitialStartPresentationPolicy,
              readability: readableNarrativePresentationPolicy
            }
          : scenario.aiTask?.taskName === 'generateStory'
            ? { advanceOneBeat: generateStoryBeatPolicy, readability: readableNarrativePresentationPolicy }
            : null,
        worldInstructions: scenario.worldInstructions || {},
        contentPolicy: brief.contentPolicy || null,
        previousTail: scenario.previousTail,
        continuity: scenario.continuity || [],
        softNarrativeContinuity: scenario.softNarrativeContinuity || null,
        hardScene: scenario.hardScene || null,
        movementContext: scenario.movementContext || null,
        authoritativeChangesSinceLastNarrative: scenario.authoritativeChangesSinceLastNarrative || null,
        memoryContext: scenario.memoryContext || { facts: [], events: [], unresolvedThreads: [], memorySummaries: [], recentNarrative: [] },
        languageContext: scenario.languageContext || { outputLanguage: 'zh-CN', worldSourceLanguage: 'und', literalPreserve: [], policies: [] },
        softValidation: scenario.softValidation || null,
        itemAuthority: scenario.itemAuthority || null,
        characterContexts: hasNarratorActors ? [] : scenario.characterContexts || [],
        narratorActors: brief.narratorActors,
        rulesContext: scenario.rulesContext || {},
        scene: scenario.hardScene ? null : scenario.scene,
        playerAction: scenario.playerAction,
        foregroundCharacters: hasNarratorActors ? [] : scenario.foregroundCharacters,
        availableCharacters: hasNarratorActors ? [] : scenario.availableCharacters || [],
        approvedPlan: scenario.approvedPlan || null,
        actionAssessment: scenario.actionPerformanceContext ? null : scenario.actionAssessment || null,
        actionPerformanceContext: scenario.actionPerformanceContext || null,
        fixedResolution: scenario.fixedResolution || null,
        scenePolicy: scenario.scenePolicy || null,
        requiredFacts: scenario.requiredFacts,
        forbiddenFacts: scenario.forbiddenFacts,
        stopCondition: scenario.stopCondition,
        narrativeDraftContract: contract
      }, null, 2)
    }
  ];
}

function serializedCharacters(value) {
  const serialized = JSON.stringify(value);
  return typeof serialized === 'string' ? serialized.length : 0;
}

export function promptCompositionDiagnostics(scenario, request = {}) {
  const messages = buildMessages(scenario, request);
  const payload = JSON.parse(messages[1].content);
  return {
    totalSerializedCharacters: serializedCharacters(messages),
    systemCharacters: messages[0].content.length,
    userCharacters: messages[1].content.length,
    components: {
      aiTask: serializedCharacters(payload.aiTask),
      worldInstructions: serializedCharacters(payload.worldInstructions),
      continuity: serializedCharacters({
        previousTail: payload.previousTail,
        continuity: payload.continuity,
        softNarrativeContinuity: payload.softNarrativeContinuity,
        movementSoftContinuity: payload.movementContext?.softContinuity || null,
        authoritativeChangesSinceLastNarrative: payload.authoritativeChangesSinceLastNarrative
      }),
      sceneAuthority: serializedCharacters(
        payload.hardScene || (payload.movementContext ? {
          before: payload.movementContext.before,
          after: payload.movementContext.after,
          currentSceneActorsBefore: payload.movementContext.currentSceneActorsBefore,
          actorStatesAfter: payload.movementContext.actorStatesAfter
        } : payload.scene)
      ),
      memoryContext: serializedCharacters(payload.memoryContext),
      characters: serializedCharacters({
        characterContexts: payload.characterContexts,
        foregroundCharacters: payload.foregroundCharacters,
        availableCharacters: payload.availableCharacters,
        narratorActors: payload.narratorActors
      }),
      rulesContext: serializedCharacters(payload.rulesContext),
      actionAuthority: serializedCharacters({
        playerAction: payload.playerAction,
        itemAuthority: payload.itemAuthority,
        actionAssessment: payload.actionAssessment,
        actionPerformanceContext: payload.actionPerformanceContext,
        fixedResolution: payload.fixedResolution
      }),
      narrativeDraftContract: serializedCharacters(payload.narrativeDraftContract)
    }
  };
}

export function buildCodexPrompt(scenario, request = {}) {
  const messages = buildMessages(scenario, request);
  return `不要调用工具，不要读取或修改文件。你在这次调用中只执行叙事写作，不处理任何编程任务。\n\n${messages[0].content}\n\n本回合 NarrativeBrief：\n${messages[1].content}`;
}

function normalizeContent(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map(part => typeof part === 'string' ? part : part?.text || '').join('');
  }
  return '';
}

function taskAuditFields(scenario) {
  const task = scenario?.aiTask;
  return task && typeof task === 'object' ? {
    taskName: task.taskName || null,
    taskSource: task.source || null,
    taskHash: task.sourceHash || null
  } : { taskName: null, taskSource: null, taskHash: null };
}

export function parseNarrativeResponse(content) {
  const text = normalizeContent(content).trim();
  const unfenced = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Model response does not contain a JSON object.');
  return JSON.parse(unfenced.slice(start, end + 1));
}

function parseNarrativeGeneration(content) {
  const rawText = normalizeContent(content);
  try {
    return { rawText, displayText: null, draft: parseNarrativeResponse(rawText), parseError: null };
  } catch (error) {
    const unfenced = rawText.trim().replace(/^```(?:json|text|markdown)?\s*/i, '').replace(/\s*```$/, '').trim();
    const structuredLooking = /^[{[]/u.test(unfenced);
    const textFields = [...unfenced.matchAll(/"text"\s*:\s*("(?:\\.|[^"\\])*")/gu)]
      .map(match => {
        try { return JSON.parse(match[1]); } catch { return ''; }
      })
      .map(value => String(value || '').trim())
      .filter(Boolean);
    const displayText = textFields.length
      ? textFields.join('\n\n')
      : (!structuredLooking && unfenced.length >= 32 && /[\p{L}\p{N}]/u.test(unfenced) ? unfenced : null);
    return { rawText, displayText, draft: null, parseError: error.message };
  }
}

export function reviewNarrativeSemantics(draft, scenario) {
  const errors = [];
  const blocks = Array.isArray(draft?.blocks) ? draft.blocks : [];
  for (const requirement of scenario.dialogueRequirements || []) {
    const dialogue = blocks.filter(block => block?.type === 'dialogue' && (!requirement.speakerId || block.speakerId === requirement.speakerId));
    const terms = (requirement.requiredTerms || []).map(value => String(value).normalize('NFKC').toLocaleLowerCase('und')).filter(Boolean);
    if (!dialogue.length || (terms.length && !dialogue.some(block => terms.some(term => String(block.text).normalize('NFKC').toLocaleLowerCase('und').includes(term))))) {
      errors.push({ code: 'dialogue-indirect', requirementId: requirement.id || null, message: `Dialogue requirement ${requirement.id || '(unnamed)'} is not directly expressed.` });
    }
  }
  return { ok: errors.length === 0, errors };
}

export function lintNarrativeDraft(draft, scenario) {
  const lint = lintNarrativeDraftContract(draft, narrativeBriefPayload(scenario));
  if (!lint.errors.length) {
    const semanticReview = reviewNarrativeSemantics(lint.draft, scenario);
    lint.errors.push(...semanticReview.errors.map(error => error.message));
    lint.errorCodes.push(...semanticReview.errors.map(() => null));
  }
  return lint;
}

export function validateNarrativeDraft(draft, scenario) {
  const lint = lintNarrativeDraft(draft, scenario);
  if (lint.errors.length) {
    throw Object.assign(new Error(lint.errors[0]), {
      ...(lint.errorCodes[0] ? { code: lint.errorCodes[0] } : {})
    });
  }
  return lint.draft;
}

export function resolveCompatibleProviderConfig(backend = (process.env.AI_BACKEND || '').trim().toLowerCase()) {
  if (backend === 'gemini') {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    const model = (process.env.GEMINI_MODEL || '').trim();
    if (!apiKey) throw new Error('Missing GEMINI_API_KEY. Copy .env.example to .env.local and fill the Gemini API key.');
    if (!model) throw new Error('Missing GEMINI_MODEL. Copy .env.example to .env.local and choose a Gemini model.');
    return {
      backend,
      endpoint: GEMINI_API_URL,
      apiKey,
      model,
      reasoningEffort: (process.env.GEMINI_REASONING_EFFORT || '').trim() || null
    };
  }
  if (backend !== 'api') throw new Error(`Unknown compatible AI backend: ${backend}.`);
  const endpoint = (process.env.AI_API_URL || '').trim();
  const apiKey = (process.env.AI_API_KEY || '').trim();
  const model = (process.env.AI_MODEL || '').trim();
  if (!endpoint || !apiKey || !model) {
    throw new Error('Missing AI_API_URL, AI_API_KEY or AI_MODEL. Copy .env.example to .env.local and fill all three values.');
  }
  return { backend, endpoint, apiKey, model, reasoningEffort: null };
}

export function resolveBackendGenerationOptions(options = {}) {
  const backend = (process.env.AI_BACKEND || '').trim().toLowerCase();
  if (!backend || backend === 'codex') return resolveCodexGenerationOptions(options);
  if (backend === 'api' || backend === 'gemini') {
    const provider = resolveCompatibleProviderConfig(backend);
    return { backend: provider.backend, model: provider.model, reasoningEffort: provider.reasoningEffort };
  }
  if (backend === 'agent-platform') {
    const provider = resolveAgentPlatformProviderConfig();
    return { backend: provider.backend, model: provider.model, reasoningEffort: provider.reasoningEffort };
  }
  throw new Error(`Unknown AI_BACKEND: ${backend}. Use codex, api, gemini, or agent-platform.`);
}

function safeProviderMessage(payload, apiKey, status) {
  const message = String(payload?.error?.message || payload?.message || `HTTP ${status}`);
  return apiKey ? message.replaceAll(apiKey, '[redacted]') : message;
}

function requiredAgentPlatformValue(name) {
  const value = String(process.env[name] || '').trim();
  if (!value) throw new Error(`Missing ${name}. Copy .env.example to .env.local and fill the Agent Platform configuration.`);
  return value;
}

function safeAgentPlatformLocation(value) {
  if (!/^[a-z0-9-]+$/i.test(value)) {
    throw new Error('AGENT_PLATFORM_LOCATION must contain only letters, numbers, and hyphens.');
  }
  return value.toLowerCase();
}

export function resolveAgentPlatformProviderConfig() {
  const mode = String(process.env.AGENT_PLATFORM_MODE || 'express').trim().toLowerCase();
  if (!AGENT_PLATFORM_MODES.has(mode)) {
    throw new Error('AGENT_PLATFORM_MODE must be express or standard.');
  }
  const apiKey = requiredAgentPlatformValue('AGENT_PLATFORM_API_KEY');
  const model = requiredAgentPlatformValue('AGENT_PLATFORM_MODEL');
  const thinkingLevel = String(process.env.AGENT_PLATFORM_THINKING_LEVEL || '').trim().toLowerCase();
  if (thinkingLevel && !AGENT_PLATFORM_THINKING_LEVELS.has(thinkingLevel)) {
    throw new Error('AGENT_PLATFORM_THINKING_LEVEL must be minimal, low, medium, high, or empty.');
  }
  let project = null;
  let location = null;
  let host = AGENT_PLATFORM_EXPRESS_HOST;
  let resource = `publishers/google/models/${encodeURIComponent(model)}`;
  if (mode === 'standard') {
    project = requiredAgentPlatformValue('AGENT_PLATFORM_PROJECT');
    location = safeAgentPlatformLocation(requiredAgentPlatformValue('AGENT_PLATFORM_LOCATION'));
    host = location === 'global' ? AGENT_PLATFORM_EXPRESS_HOST : `${location}-aiplatform.googleapis.com`;
    resource = `projects/${encodeURIComponent(project)}/locations/${encodeURIComponent(location)}/publishers/google/models/${encodeURIComponent(model)}`;
  }
  return {
    backend: 'agent-platform',
    mode,
    apiKey,
    model,
    project,
    location,
    thinkingLevel: thinkingLevel || null,
    reasoningEffort: thinkingLevel || null,
    endpoint: `https://${host}/v1/${resource}:generateContent`
  };
}

export function buildAgentPlatformRequest(messages, thinkingLevel = null) {
  const instructionParts = [];
  const contents = [];
  for (const message of Array.isArray(messages) ? messages : []) {
    const content = normalizeContent(message?.content);
    if (!content) continue;
    if (message.role === 'system' || message.role === 'developer') {
      instructionParts.push(content);
      continue;
    }
    if (message.role !== 'user' && message.role !== 'assistant') {
      throw new Error(`Unsupported Agent Platform message role: ${message.role}.`);
    }
    contents.push({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: content }]
    });
  }
  if (!contents.length) throw new Error('Agent Platform request requires at least one user or assistant message.');
  const generationConfig = { responseMimeType: 'application/json' };
  if (thinkingLevel) {
    generationConfig.thinkingConfig = { thinkingLevel: thinkingLevel.toUpperCase() };
  }
  return {
    ...(instructionParts.length
      ? { systemInstruction: { parts: [{ text: instructionParts.join('\n\n') }] } }
      : {}),
    contents,
    generationConfig
  };
}

function stableProviderEnum(value) {
  const normalized = String(value || '').trim().toUpperCase();
  return /^[A-Z][A-Z0-9_]*$/.test(normalized) ? normalized : null;
}

function agentPlatformUsage(metadata) {
  if (!metadata || typeof metadata !== 'object') return null;
  const fields = [
    ['prompt_tokens', metadata.promptTokenCount],
    ['completion_tokens', metadata.candidatesTokenCount],
    ['total_tokens', metadata.totalTokenCount]
  ];
  const usage = Object.fromEntries(fields
    .filter(([, value]) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)))
    .map(([key, value]) => [key, Number(value)]));
  return Object.keys(usage).length ? usage : null;
}

function agentPlatformContent(payload) {
  for (const candidate of Array.isArray(payload?.candidates) ? payload.candidates : []) {
    const text = (Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [])
      .filter(part => part?.thought !== true && typeof part?.text === 'string')
      .map(part => part.text)
      .join('');
    if (text) return text;
  }
  const blockReason = stableProviderEnum(payload?.promptFeedback?.blockReason);
  if (blockReason) throw new Error(`Agent Platform response was blocked: ${blockReason}.`);
  const finishReason = (Array.isArray(payload?.candidates) ? payload.candidates : [])
    .map(candidate => stableProviderEnum(candidate?.finishReason))
    .find(Boolean);
  if (finishReason) throw new Error(`Agent Platform response contained no text: ${finishReason}.`);
  throw new Error('Agent Platform response is missing candidate text.');
}

async function callAgentPlatformApi(messages) {
  const provider = resolveAgentPlatformProviderConfig();
  const controller = new AbortController();
  const timeoutMs = Number(process.env.AI_TIMEOUT_MS || 90000);
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();
  try {
    const body = buildAgentPlatformRequest(messages, provider.thinkingLevel);
    const response = await fetch(provider.endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': provider.apiKey
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const bodyText = await response.text();
    let payload;
    try {
      payload = JSON.parse(bodyText);
    } catch {
      throw new Error(`Agent Platform returned non-JSON data with HTTP ${response.status}.`);
    }
    if (!response.ok) {
      const message = safeProviderMessage(payload, provider.apiKey, response.status).slice(0, 500);
      throw new Error(`Agent Platform request failed: ${message}`);
    }
    return {
      backend: provider.backend,
      model: provider.model,
      reasoningEffort: provider.reasoningEffort,
      endpoint: provider.endpoint,
      content: agentPlatformContent(payload),
      latencyMs: Date.now() - startedAt,
      usage: agentPlatformUsage(payload.usageMetadata),
      responseId: typeof payload.responseId === 'string' ? payload.responseId : null
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function callCompatibleApi(messages, backend, temperature) {
  const provider = resolveCompatibleProviderConfig(backend);
  const controller = new AbortController();
  const timeoutMs = Number(process.env.AI_TIMEOUT_MS || 90000);
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();
  try {
    const body = {
      model: provider.model,
      messages
    };
    if (provider.backend === 'api') body.temperature = temperature;
    if (provider.reasoningEffort) body.reasoning_effort = provider.reasoningEffort;
    const response = await fetch(provider.endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${provider.apiKey}`
      },
      body: JSON.stringify(body),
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
      const message = safeProviderMessage(payload, provider.apiKey, response.status);
      throw new Error(`AI request failed: ${message}`);
    }
    const content = payload?.choices?.[0]?.message?.content;
    if (!content) throw new Error('AI response is missing choices[0].message.content.');
    return {
      backend: provider.backend,
      model: provider.model,
      reasoningEffort: provider.reasoningEffort,
      endpoint: provider.endpoint,
      content,
      latencyMs: Date.now() - startedAt,
      usage: payload.usage || null,
      responseId: payload.id || null
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function callCompatibleChatApi(scenario, request = {}, backend = 'api') {
  const result = await callCompatibleApi(
    buildMessages(scenario, request),
    backend,
    Number(process.env.AI_TEMPERATURE || 0.75)
  );
  const { content, ...metadata } = result;
  return {
    ...metadata,
    ...taskAuditFields(scenario),
    ...parseNarrativeGeneration(content)
  };
}

async function callCompatibleJsonApi(messages, backend = 'api') {
  const result = await callCompatibleApi(messages, backend, 0);
  return {
    backend: result.backend,
    value: parseNarrativeResponse(result.content),
    model: result.model,
    reasoningEffort: result.reasoningEffort,
    latencyMs: result.latencyMs,
    usage: result.usage,
    responseId: result.responseId
  };
}

async function callAgentPlatformChatApi(scenario, request = {}) {
  const result = await callAgentPlatformApi(buildMessages(scenario, request));
  const { content, ...metadata } = result;
  return {
    ...metadata,
    ...taskAuditFields(scenario),
    ...parseNarrativeGeneration(content)
  };
}

async function callAgentPlatformJsonApi(messages) {
  const result = await callAgentPlatformApi(messages);
  return {
    backend: result.backend,
    value: parseNarrativeResponse(result.content),
    model: result.model,
    reasoningEffort: result.reasoningEffort,
    latencyMs: result.latencyMs,
    usage: result.usage,
    responseId: result.responseId
  };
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
  return { backend: 'codex', model, reasoningEffort };
}

const CODEX_VERSION_TIMEOUT_MS = 10000;

function isRejectedCodexPath(candidate) {
  const normalized = candidate.replaceAll('/', '\\').toLowerCase();
  return normalized.includes('\\windowsapps\\')
    || normalized.includes('\\.codex\\.sandbox-bin\\')
    || normalized.includes('\\.codex\\plugins\\');
}

function projectStandaloneCodexPath() {
  const packageName = process.platform === 'win32' ? 'codex-win32-x64' : 'codex';
  const executable = process.platform === 'win32' ? 'codex.exe' : 'codex';
  return path.join(repoRoot, '.cache', 'local-service', 'standalone-codex', 'node_modules', '@openai', packageName, 'vendor', 'x86_64-pc-windows-msvc', 'bin', executable);
}

function managedCodexPath(env) {
  const localAppData = String(env.LOCALAPPDATA || '').trim();
  if (!localAppData) return '';
  return path.join(localAppData, 'TextAdventureSimulator', 'runtime', 'codex', process.platform === 'win32' ? 'codex.exe' : 'codex');
}

function pathCandidates(env) {
  const pathValue = String(env.PATH || env.Path || '');
  const names = process.platform === 'win32' ? ['codex.exe', 'codex'] : ['codex'];
  return pathValue.split(path.delimiter).filter(Boolean).flatMap(directory => names.map(name => path.join(directory, name)));
}

function probeCodexVersion(command, env = process.env, timeoutMs = CODEX_VERSION_TIMEOUT_MS) {
  return new Promise(resolve => {
    const startedAt = Date.now();
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const child = spawn(command, ['--version'], { cwd: os.tmpdir(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...env, NO_COLOR: '1' } });
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);
    child.on('error', error => {
      clearTimeout(timeout);
      resolve({ ok: false, reason: error.code ? `${error.code}: ${error.message}` : error.message, version: '', elapsedMs: Date.now() - startedAt, timedOut });
    });
    child.on('close', exitCode => {
      clearTimeout(timeout);
      const version = stdout.trim().split(/\r?\n/)[0] || '';
      resolve({ ok: !timedOut && exitCode === 0 && Boolean(version), reason: timedOut ? `timed out after ${timeoutMs}ms` : exitCode === 0 ? '' : `exit code ${exitCode}: ${(stderr.trim() || stdout.trim()).slice(-240)}`, version, elapsedMs: Date.now() - startedAt, timedOut });
    });
  });
}

function codexCandidates(env) {
  const candidates = [];
  const add = (source, candidate) => {
    const value = String(candidate || '').trim();
    if (!value || candidates.some(entry => entry.path.toLowerCase() === value.toLowerCase())) return;
    candidates.push({ source, path: value });
  };
  add('AI_CODEX_PATH', env.AI_CODEX_PATH);
  add('managed runtime', managedCodexPath(env));
  add('project standalone Codex CLI', projectStandaloneCodexPath());
  pathCandidates(env).forEach(candidate => add('system PATH', candidate));
  return candidates;
}

function probeCodexLogin(command, env = process.env, timeoutMs = CODEX_VERSION_TIMEOUT_MS) {
  return new Promise(resolve => {
    let timedOut = false;
    const child = spawn(command, ['login', 'status'], { cwd: os.tmpdir(), windowsHide: true, stdio: ['ignore', 'ignore', 'ignore'], env: { ...env, NO_COLOR: '1' } });
    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);
    child.on('error', error => {
      clearTimeout(timeout);
      resolve({ status: 'unknown', reason: error.code ? `${error.code}: ${error.message}` : error.message });
    });
    child.on('close', exitCode => {
      clearTimeout(timeout);
      resolve({ status: timedOut ? 'unknown' : exitCode === 0 ? 'logged-in' : 'not-logged-in', reason: timedOut ? `timed out after ${timeoutMs}ms` : '' });
    });
  });
}

export async function inspectCodexRuntime(env = process.env, probe = probeCodexVersion, { checkLogin = true } = {}) {
  const candidates = codexCandidates(env);
  const checked = [];
  for (const candidate of candidates) {
    if (isRejectedCodexPath(candidate.path)) {
      checked.push({ source: candidate.source, path: candidate.path, ok: false, reason: 'rejected as a private or WindowsApps path' });
      continue;
    }
    let result;
    try {
      result = await probe(candidate.path, env, CODEX_VERSION_TIMEOUT_MS);
    } catch (error) {
      result = { ok: false, reason: error.message, version: '' };
    }
    if (!result.ok) {
      checked.push({ source: candidate.source, path: candidate.path, ok: false, reason: result.reason || 'failed --version', version: result.version || '' });
      continue;
    }
    const login = checkLogin ? await probeCodexLogin(candidate.path, env) : { status: 'unknown' };
    return {
      available: true,
      source: candidate.source,
      path: candidate.path,
      version: result.version,
      loginStatus: login.status,
      checked
    };
  }
  return { available: false, source: '', path: '', version: '', loginStatus: 'unknown', checked };
}

export async function resolveCodexExecutable(env = process.env, probe = probeCodexVersion) {
  const runtime = await inspectCodexRuntime(env, probe, { checkLogin: false });
  if (runtime.available) return runtime.path;
  const checked = runtime.checked.map(entry => `${entry.source}: ${entry.path} — ${entry.reason || 'failed --version'}`);
  throw new Error(`Codex CLI could not be started. Checked candidates:\n- ${checked.join('\n- ')}\nSet AI_CODEX_PATH to a working official Codex CLI installation.`);
}

export function buildCodexCliArgs(runtimeDir, generation) {
  return [
    'exec', '--ephemeral', '--sandbox', 'read-only', '--ignore-user-config', '--ignore-rules', '--skip-git-repo-check',
    '--color', 'never', '--cd', runtimeDir, '--model', generation.model,
    '-c', `model_reasoning_effort="${generation.reasoningEffort}"`, '-'
  ];
}

function codedNarrativeError(publicCode, message, publicDetail) {
  const error = new Error(message);
  error.publicCode = publicCode;
  error.publicDetail = publicDetail;
  return error;
}

export function assertCodexNarrativeOutput(response, generationResult) {
  if (response?.stdout?.trim()) return;
  const error = codedNarrativeError(
    'codex-empty-output',
    'Codex CLI returned empty standard output.',
    'The Codex process completed without a narrative response.'
  );
  error.generationResult = generationResult;
  throw error;
}

export function runCodexProcess(command, args, input, cwd, timeoutMs) {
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
      reject(codedNarrativeError(
        'codex-process-start-failed',
        `Cannot start Codex CLI (${command}): ${error.message}`,
        'The Codex process could not be started.'
      ));
    });
    child.on('close', code => {
      clearTimeout(timeout);
      if (timedOut) {
        reject(codedNarrativeError(
          'codex-process-timeout',
          `Codex CLI request timed out after ${timeoutMs}ms.`,
          'The Codex process exceeded the narrative request timeout.'
        ));
        return;
      }
      if (code !== 0) {
        const detail = stderr.trim().split(/\r?\n/).slice(-8).join('\n');
        const streamDisconnected = /stream.{0,40}(disconnected|closed)|connection.{0,40}(reset|closed)/iu.test(detail);
        reject(codedNarrativeError(
          streamDisconnected ? 'codex-stream-disconnected' : 'codex-process-exit-nonzero',
          `Codex CLI exited with code ${code}.${detail ? `\n${detail}` : ''}`,
          streamDisconnected
            ? 'The Codex response stream disconnected before completion.'
            : `The Codex process exited unsuccessfully with code ${code}.`
        ));
        return;
      }
      resolve({ stdout, stderr, latencyMs: Date.now() - startedAt });
    });
    child.stdin.end(input, 'utf8');
  });
}

async function callCodexCli(scenario, options = {}, request = {}) {
  const command = await resolveCodexExecutable();
  const generation = resolveCodexGenerationOptions(options);
  const runtimeDir = path.join(os.tmpdir(), 'text-adventure-ai-smoke');
  await mkdir(runtimeDir, { recursive: true });
  const args = buildCodexCliArgs(runtimeDir, generation);

  const timeoutMs = Number(process.env.AI_TIMEOUT_MS || 120000);
  const response = await runCodexProcess(command, args, buildCodexPrompt(scenario, request), runtimeDir, timeoutMs);
  const model = response.stderr.match(/^model:\s*(.+)$/m)?.[1]?.trim() || generation.model;
  const sessionId = response.stderr.match(/^session id:\s*(.+)$/m)?.[1]?.trim() || null;
  const tokenText = response.stderr.match(/tokens used\s*\r?\n?\s*([\d,]+)/i)?.[1];
  assertCodexNarrativeOutput(response, {
    backend: 'codex',
    model,
    reasoningEffort: generation.reasoningEffort,
    latencyMs: response.latencyMs,
    usage: tokenText ? { total_tokens: Number(tokenText.replaceAll(',', '')) } : null,
    responseId: sessionId
  });
  const parsed = parseNarrativeGeneration(response.stdout);
  return {
    backend: 'codex',
    model,
    reasoningEffort: generation.reasoningEffort,
    endpoint: null,
    ...taskAuditFields(scenario),
    ...parsed,
    latencyMs: response.latencyMs,
    usage: tokenText ? { total_tokens: Number(tokenText.replaceAll(',', '')) } : null,
    responseId: sessionId
  };
}

export async function callCodexJson(prompt, options = {}) {
  const backend = (process.env.AI_BACKEND || '').trim().toLowerCase();
  if (backend !== 'codex') throw new Error('Localization currently requires AI_BACKEND=codex.');
  const command = await resolveCodexExecutable();
  const generation = resolveCodexGenerationOptions(options);
  const runtimeDir = path.join(os.tmpdir(), 'text-adventure-localization');
  await mkdir(runtimeDir, { recursive: true });
  const args = buildCodexCliArgs(runtimeDir, generation);
  const response = await runCodexProcess(command, args, prompt, runtimeDir, Number(process.env.AI_TIMEOUT_MS || 120000));
  const tokenText = response.stderr.match(/tokens used\s*\r?\n?\s*([\d,]+)/i)?.[1];
  return { value: parseNarrativeResponse(response.stdout), model: generation.model, reasoningEffort: generation.reasoningEffort, latencyMs: response.latencyMs, usage: tokenText ? { total_tokens: Number(tokenText.replaceAll(',', '')) } : null };
}

export async function callNarrativeModel(scenario, options = {}, request = {}) {
  const backend = (process.env.AI_BACKEND || '').trim().toLowerCase();
  if (!backend) {
    throw new Error('AI backend is not selected. Set AI_BACKEND=codex, AI_BACKEND=api, AI_BACKEND=gemini, or AI_BACKEND=agent-platform explicitly before making a paid or quota-consuming request.');
  }
  const promptComposition = promptCompositionDiagnostics(scenario, request);
  let result;
  if (backend === 'codex') result = await callCodexCli(scenario, options, request);
  else if (backend === 'api' || backend === 'gemini') result = await callCompatibleChatApi(scenario, request, backend);
  else if (backend === 'agent-platform') result = await callAgentPlatformChatApi(scenario, request);
  else throw new Error(`Unknown AI_BACKEND: ${backend}. Use codex, api, gemini, or agent-platform.`);
  return { ...result, promptComposition };
}

function renderDelivery(delivery, outputLanguage = 'zh-CN') {
  if (!String(outputLanguage).toLowerCase().startsWith('zh')) {
    const cleaned = typeof delivery === 'string' ? delivery.trim() : '';
    return cleaned ? ` (${cleaned})` : '';
  }
  const cleaned = typeof delivery === 'string' ? delivery.trim().replace(/地$/, '') : '';
  if (!cleaned || Array.from(cleaned).length > 6 || /[，。！？、；：,.!?;:]|说|问|答|喊|叫|招呼/u.test(cleaned)) {
    return '说';
  }
  return `${cleaned}地说`;
}

export function renderDraft(draft, scenario) {
  const names = new Map([
    ...scenario.foregroundCharacters,
    ...(Array.isArray(scenario.availableCharacters) ? scenario.availableCharacters : [])
  ].map(character => [character.id, character.name]));
  const outputLanguage = scenario?.languageContext?.outputLanguage || 'zh-CN';
  const chinese = String(outputLanguage).toLowerCase().startsWith('zh');
  return draft.blocks.map(block => {
    if (block.type === 'dialogue') {
      return chinese
        ? `${names.get(block.speakerId)}${renderDelivery(block.delivery, outputLanguage)}“${block.text}”`
        : `${names.get(block.speakerId)}${renderDelivery(block.delivery, outputLanguage)}: “${block.text}”`;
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
  if (result.parseError) throw new Error(result.parseError);
  result.draft = validateNarrativeDraft(result.draft, scenario);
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
