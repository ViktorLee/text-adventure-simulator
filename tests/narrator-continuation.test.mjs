import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/runtime/history-runtime.js';
import gm from '../src/gm-runtime.js';
import dm from '../src/runtime/dm-runtime.js';
import rt from '../src/session-runtime.js';
import sessions from '../src/runtime/session-v2.js';
import { createBrowserSession } from './e2e/fixtures.cjs';
import { runDmTurn } from '../scripts/dm-director.mjs';
import { buildMessages, buildCodexPrompt, promptCompositionDiagnostics, renderDraft, validateNarrativeDraft } from '../scripts/ai-narrative-smoke.mjs';
import { validateGmTurnPlan } from '../scripts/ai-bridge.mjs';
import { parseNarrativeGeneration, buildAgentPlatformRequest } from '../scripts/ai-narrative-smoke.mjs';

const { continuationWindow: windowOf } = globalThis.TextAdventureHistoryRuntime;
const line = (id, text) => ({ type: 'dialogue', id, speakerId: id, text });

test('行内署名仅使用本轮唯一姓名，历史检索和截断使用实际台词', () => {
  const history = globalThis.TextAdventureHistoryRuntime;
  const brief = { writerScene: {}, narratorActors: [{ id:'actor@2', name:'薇拉' }, { id:'actor@3', name:'Vera' }] };
  const bindings = new Map([['actor@2','npc-2'], ['actor@3','npc-3']]);
  const recordOf = text => ({ text, blocks: history.historyBlocks([
    { id:'b', type:'narration', text, speakerId:'actor@2', speakerInstanceId:'fake' }
  ], brief, bindings) });
  const record = recordOf('“South Bridge,” Vera said.');
  assert.deepEqual(history.narrativeWindow(record).speakers,
    [{ blockId:'b', speakerInstanceId:'npc-3', cue:'South Bridge,' }]);
  assert.equal(history.matchesRecord(record, {relatedRefs:['npc-3']}), true);
  assert.equal(history.matchesRecord(record, {relatedRefs:['fake']}), false);
  assert.equal(windowOf([record], 20).speakers[0].cue, 'Bridge,');
  assert.deepEqual(windowOf([record], 12).speakers, []);
  assert.equal(windowOf([recordOf('薇拉说：“薇拉”')], 4).speakers[0].cue, '薇拉');
  for (const prose of ['她对薇拉说：“南桥。”', '薇拉和另一人说：“南桥。”', '“薇拉。”她说。',
    '“Vera,” she said.', 'actor@2说：“南桥。”', '薇拉说：“南桥。”她说：“北桥。”']) {
    assert.deepEqual(windowOf([recordOf(prose)]).speakers, [], prose);
  }
  brief.narratorActors.push({ id:'actor@4', name:'薇拉' });
  assert.deepEqual(windowOf([recordOf('薇拉说：“南桥。”')]).speakers, []);
});

test('正文优先级、空轮和元数据过滤', () => {
  const records = Object.freeze([
    { primaryText: '雨停了。', text: '旧稿', blocks: [line('x', '旧稿')] },
    null, { action: '走', state: '秘密', memoryNote: { summary: '摘要' } },
    { primaryText: ' ', text: '门开了。' },
    { blocks: [{ type: 'subtitle', text: '字幕' }, { type: 'narration', text: '风起。' },
      { ...line('b', '快走！'), speakerInstanceId: '甲', mood: '急' }] }
  ]);
  assert.deepEqual(windowOf(records), {
    text: '雨停了。\n\n门开了。\n\n风起。\n快走！', truncated: false,
    speakers: [{ blockId: 'b', speakerInstanceId: '甲', cue: '快走！' }]
  });
});

test('跨轮不跳过长段，按码点计入分隔符和省略号', () => {
  const records = [{ text: '旧' }, { text: '长段🌙落' }, { text: '终。' }];
  assert.equal(windowOf(records, 11).truncated, false);
  assert.equal(windowOf(records, 7).text, '…🌙落\n\n终。');
  assert.equal(windowOf(records, 4).text, '…终。');
  assert.equal(windowOf([{ text: '🌙'.repeat(3600) + '。' }]).text, '…' + '🌙'.repeat(3598) + '。');
});

test('空输入和极小预算', () => {
  assert.deepEqual(windowOf([{}, null], 0), { text: '', speakers: [], truncated: false });
  for (const limit of [0, 1]) {
    assert.deepEqual(windowOf([{ blocks: [line('a', '你好')] }], limit),
      { text: limit ? '…' : '', speakers: [], truncated: true });
  }
});

test('重复台词按原顺序定位，截断的引用只保留可见字词', () => {
  const records = [{ primaryText: '甲“等我”乙“等我”', blocks: [line('a', '等我'), line('b', '等我')] },
    { blocks: [line('c', '好')] }];
  assert.deepEqual(windowOf(records, 6), { text: '…我”\n\n好', truncated: true,
    speakers: [{ blockId: 'b', speakerInstanceId: 'b', cue: '我' },
      { blockId: 'c', speakerInstanceId: 'c', cue: '好' }] });
});

test('同文旁白不继承已截去的说话人', () => {
  const blocks = [line('a', '回声'), { type: 'narration', text: '回声' }];
  assert.deepEqual(windowOf([{ blocks }], 3).speakers, []);
});

const scene = { beats: ['客人把报纸挪开。', '掌柜放下盘子，问客人是否要添饭。'], stop: '等客人作答。' };
const now = '2026-12-13T10:00:00.000Z';
const start = (session, decision, options = {}) => gm.beginDmTurnV2(session, {
  now, action:'我把报纸挪开。', transactionId:'tx:writer', dmDecision:decision, ...options
}, rt, {});

test('breakfast conversation separates known terms, present activity and new words on both writer transports', async () => {
  const session = createBrowserSession({runtimeV2:true});
  const actor = session.actorInstances[0];
  actor.name = '玛妲';
  actor.currentDesire = 'PRIVATE_MOTIVE';
  const last = session.narrative.records.at(-1);
  const tail = '玛妲两手各端一碗粥，正往窗边那桌走。\n\n“你先吃吗？”';
  Object.assign(last, {text:tail, blocks:[{...line('question', '你先吃吗？'), speakerInstanceId:actor.instanceId}]});
  session.narrative.records.push({ ...last, id:'record:hidden', visibility:'private', blocks:[], text:'PRIVATE_PROSE' },
    { ...last, id:'record:aside', knownToActorIds:[actor.instanceId], blocks:[], text:'PRIVATE_ASIDE' });
  session.canon.facts.push({id:'fact:secret',text:'PRIVATE_FACT',visibility:'private',relatedRefs:[actor.instanceId]});
  const action = '我摇摇头，说：“先忙你的。”';
  const context = '两人昨晚已说好这顿饭算工钱。';
  const scene = { context, conversationOnly:true, beats:['你摇头说“先忙你的。”','玛妲应声，继续给客人送粥。'], stop:'她应声后' };
  const options = {action,transactionId:'tx:breakfast'};
  let calls = 0;
  const {decision} = await runDmTurn({session,...options}, async ([system, user]) => {
    calls++;
    const input = JSON.parse(user.content);
    assert.match(system.content,/occupied hands/);
    assert.match(system.content,/scene.context/);
    assert.equal(input.memory.recentNarrative.at(-1).text,tail);
    assert.ok(input.memory.facts.some(f => f.text === 'PRIVATE_FACT'));
    assert.equal(input.currentLocation.area.name,'炉边屋');
    assert.equal(input.actors[0].currentDesire,'PRIVATE_MOTIVE');
    return {value:{kind:'finish',scene}};
  });
  assert.equal(calls,1);
  const tx = start(session,decision,options);
  const brief = validateGmTurnPlan(JSON.parse(JSON.stringify(tx.plan))).narrativeBrief;
  const messages = buildMessages(brief);
  const platform = buildAgentPlatformRequest(messages, null, true);
  for (const wire of [platform.contents[0].parts[0].text, buildCodexPrompt(brief)]) {
    assert.match(wire,/港镇 · 炉边屋/);
    assert.match(wire,/圆窗旁燃着一炉安静的火。/);
    assert.match(wire,/Earlier speakers.*玛妲/);
    assert.ok(wire.includes(action));
    assert.equal(wire.split(context).length,2);
    assert.ok(wire.indexOf(context) < wire.indexOf(scene.beats[0]));
    assert.ok(wire.endsWith(tail));
    assert.equal(wire.split('你先吃吗？').length,2);
    assert.doesNotMatch(wire,/PRIVATE_|actor@|actor:|tx:breakfast/);
  }
  const ambiguous = structuredClone(brief);
  ambiguous.softNarrativeContinuity.tail += '\n“你先吃吗？”';
  assert.doesNotMatch(buildCodexPrompt(ambiguous),/Earlier speakers/);
});

test('the same agreement can stay implicit or be requested in full, without giving it to a bystander', async () => {
  const session = createBrowserSession({runtimeV2:true});
  const [tailor] = session.actorInstances;
  tailor.name = '罗姨';
  const visitor = {...tailor,instanceId:'actor:visitor',name:'陈伯'};
  session.actorInstances.push(visitor);
  session.scene.actorInstanceIds.push(visitor.instanceId);
  const terms = '每周三来取衣，每次两件。';
  session.canon.facts.push({id:'fact:terms',text:terms,visibility:'private',status:'active',
    knownToActorIds:[session.player.id,tailor.instanceId],relatedRefs:[tailor.instanceId]});
  Object.assign(session.narrative.records.at(-1),{text:'罗姨在柜台里翻着账本。陈伯刚进门。',blocks:[]});
  for (const repeat of [false,true]) {
    const action = repeat ? '我小声问罗姨：“上回定的时间和件数，您再说一遍？”' : '我问罗姨：“还照旧？”';
    const scene = {context:'只有罗姨和你知道取衣的约定。',conversationOnly:true,
      beats:[repeat ? '你小声问起取衣约定。罗姨低声答你：' + terms : '你问是否照旧，罗姨应下。'],stop:'她答完时'};
    const options = {action,transactionId:'tx:terms'};
    const {decision} = await runDmTurn({session,...options},async ([,user]) => {
      const view = JSON.parse(user.content);
      const knows = actor => actor.knownFacts.some(f => f.text === terms);
      assert.equal(knows(view.player),true);
      assert.equal(knows(view.actors.find(a=>a.id===tailor.instanceId)),true);
      assert.equal(knows(view.actors.find(a=>a.id===visitor.instanceId)),false);
      return {value:{kind:'finish',scene}};
    });
    const wire = buildCodexPrompt(start(session,decision,options).plan.narrativeBrief);
    assert.equal(wire.includes(terms),repeat);
    assert.ok(wire.includes(action));
    assert.ok(wire.includes(scene.context));
  }
});

test('a quiet shop exchange keeps the bound speaker in a crowded GM view and a distant voice off the premises', () => {
  const session = createBrowserSession({runtimeV2:true});
  const tailor = session.actorInstances[0];
  tailor.name = '裁缝';
  const word = '袖口呢？';
  Object.assign(session.narrative.records.at(-1),{text:'“' + word + '”',
    blocks:[{...line('question',word),speakerInstanceId:tailor.instanceId}]});
  const crowded = structuredClone(session);
  for (let i=0; i<16; i++) {
    const actor = {...tailor,instanceId:'visitor:'+i,name:'顾客'+i};
    crowded.actorInstances.push(actor);
    crowded.scene.actorInstanceIds.push(actor.instanceId);
  }
  const action = '我说，照旧。';
  const view = dm.buildDmRequest(crowded,{action});
  assert.equal(view.actors.length,12);
  assert.equal(view.actors[0].id,tailor.instanceId);
  session.scene.actorInteractionModes[tailor.instanceId] = 'reachable';
  const brief = start(session,{actions:[],scene:{beats:['你答复裁缝照旧。'],stop:'答完后',conversationOnly:true}}, {action}).plan.narrativeBrief;
  assert.match(buildCodexPrompt(brief),/裁缝 \(remote\)/);
  assert.doesNotMatch(buildCodexPrompt(brief),/Background only/);
});

test('delivery carries the item and direction once through the actual writer request, save and rewrite', async () => {
  const session = createBrowserSession({runtimeV2:true});
  session.player.name = '小叶';
  const clerk = session.actorInstances[0];
  clerk.name = '店员';
  session.player.inventory[0].name = '红茶';
  const [item] = dm.projectObjects(session);
  const effect = {kind:'object.transfer',objectId:item.objectId,quantity:item.quantity,
    from:item.owner,to:{kind:'actor',actorId:clerk.instanceId}};
  const options = {action:'我把两包都递给店员。',transactionId:'tx:delivery'};
  const scene = {beats:['店员接过两包茶。'],stop:'交接完毕'};
  let calls = 0;
  const {decision} = await runDmTurn({session,...options},async () => {
    calls++;
    return {value:{kind:'execute',actions:[{type:'effects',description:'交茶',effects:[effect]}],scene}};
  });
  assert.equal(calls,1);
  const tx = start(session,decision,options);
  const brief = tx.plan.narrativeBrief;
  const result = {draft:validateNarrativeDraft(parseNarrativeGeneration('店员接过你递来的两包茶。',brief).draft, brief),turnPlan:{id:tx.id}};
  const next = gm.stageTurnV2(tx,result,rt,session).nextSession;
  const saved = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(next)));
  const retry = gm.buildCommittedNarrativeRetryV2(saved);
  for (const plan of [tx.plan,retry.plan]) {
    const wire = buildCodexPrompt(validateGmTurnPlan(plan).narrativeBrief);
    assert.match(wire,/红茶 · 2 · from 小叶 · to 店员/);
    assert.equal(wire.split('红茶').length,2);
    assert.doesNotMatch(wire,/object:player|actor:|tx:delivery/);
  }
  assert.equal(dm.projectObjects(session)[0].owner.kind,'player');
  assert.deepEqual(dm.projectObjects(saved).find(o=>o.objectId===item.objectId).owner,effect.to);
  assert.deepEqual(sessions.validateSessionV2(saved).errors,[]);
});

test('arrival with a new kettle is distinct from opening positions and a blocked return', () => {
  const session = createBrowserSession({runtimeV2:true});
  const actor = {instanceId:'actor:guest',name:'贝妲',summary:'PRIVATE_PROFILE'};
  const owner = {kind:'actor',actorId:actor.instanceId};
  const object = {objectId:'object:kettle',name:'铜壶',quantity:1};
  const scene = {beats:['贝妲带着壶进来。'],stop:'她进门后'};
  const tx = start(session,{scene,actions:[
    {type:'effects',effects:[{kind:'actor.create',actor},{kind:'object.create',object,owner}]},
    {type:'effects',effects:[{kind:'object.transfer',objectId:object.objectId,from:owner,to:{kind:'player'},quantity:2}]}
  ]},{action:'我抬头看是谁来了。'});
  const wire = buildCodexPrompt(tx.plan.narrativeBrief);
  assert.match(wire,/Cast at start: .*贝妲 \(off scene\)/);
  assert.match(wire,/Arrival: 贝妲.*铜壶 · 1 · to 贝妲/);
  assert.match(wire,/blocked/);
  assert.doesNotMatch(wire,/PRIVATE_PROFILE|actor:guest|object:kettle|from 贝妲/);
});

test('plain continuation respects world voice, preserves uncertain quotes and round-trips without metadata', () => {
  const session = createBrowserSession({runtimeV2:true});
  const tx = gm.beginDmTurnV2(session, { now, action:'我把报纸挪开。', transactionId:'tx:writer',
    dmDecision:{actions:[],scene:{...scene,conversationOnly:true}} }, rt,
    {world:{narrativePrompts:{narratorStyle:'让街坊用本地方言闲聊。'}}});
  const brief = tx.plan.narrativeBrief;
  const messages = buildMessages(brief);
  assert.match(messages[1].content, /让街坊用本地方言闲聊。/);
  assert.equal(buildAgentPlatformRequest(messages, null, true).generationConfig.responseMimeType, 'text/plain');
  const name = brief.narratorActors.find(a=>a.id === 'actor@2').name;
  const prose = name + '低声问道：\n\n“还要添饭吗？”\n\n“不了。”';
  const result = parseNarrativeGeneration(prose, brief);
  const draft = validateNarrativeDraft(result.draft, brief);
  assert.deepEqual(draft.reviewBlocks, []);
  assert.equal(draft.blocks[1].speakerId, 'actor@2');
  assert.equal(draft.blocks[2].type, 'narration');
  assert.equal(renderDraft(draft, brief), prose);
  const staged = gm.stageTurnV2(tx,{draft,turnPlan:{id:tx.id}},rt,session);
  const saved = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(staged.nextSession)));
  assert.equal(saved.narrative.records.at(-1).text, prose);
  assert.ok(buildMessages(start(saved,{actions:[],scene},{transactionId:'tx:after'}).plan.narrativeBrief)[1].content.endsWith(prose));
  assert.equal(parseNarrativeGeneration('嗯。',brief).draft.blocks[0].text,'嗯。');
  assert.ok(parseNarrativeGeneration('{"blocks":[]}',brief).parseError);
  delete brief.writerScene.conversationOnly;
  assert.equal(parseNarrativeGeneration(prose,brief).draft.reviewBlocks,undefined);
});

test('同一行的署名保留原文、段距和存档人物，下一轮只映射真实发言人', () => {
  const session = createBrowserSession({runtimeV2:true});
  const tx = start(session, { actions:[], scene });
  const brief = tx.plan.narrativeBrief;
  const name = brief.narratorActors.find(a => a.id === 'actor@2').name;
  const id = tx.narratorActorBindings.actorIdsByRef.get('actor@2');
  const prose = name + '说：“南桥。”\n风停了。\n\n\n“南桥。”' + name + '轻声说道。';
  const draft = validateNarrativeDraft(parseNarrativeGeneration(prose, brief).draft, brief);
  assert.equal(renderDraft(draft, brief), prose);
  const staged = gm.stageTurnV2(tx, { draft, turnPlan:{id:tx.id} }, rt, session);
  const saved = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(staged.nextSession)));
  const record = saved.narrative.records.at(-1);
  assert.equal(record.text, prose);
  assert.ok(record.relatedRefs.includes(id));
  assert.deepEqual(windowOf([record]).speakers.map(s => s.speakerInstanceId), [id, id]);
  const next = start(saved, { actions:[], scene }, {transactionId:'tx:next'});
  const after = next.plan.narrativeBrief;
  assert.ok(buildMessages(after)[1].content.endsWith(prose));
  assert.deepEqual(after.softNarrativeContinuity.speakers.slice(-2).map(s => next.narratorActorBindings.actorIdsByRef.get(s.ref)), [id, id]);
  const rewrite = (session, passage) => {
    const retry = gm.buildCommittedNarrativeRetryV2(session);
    const brief = retry.plan.narrativeBrief;
    const draft = validateNarrativeDraft(parseNarrativeGeneration(passage, brief).draft, brief);
    return gm.stageCommittedNarrativeRetryV2(session, retry, {draft,turnPlan:{id:retry.id}}).nextSession;
  };
  const quiet = rewrite(saved, '柜台上放着一盏油灯。');
  assert.ok(!quiet.narrative.records.at(-1).relatedRefs.includes(id));
  assert.ok(quiet.narrative.records.at(-1).relatedRefs.includes(session.player.id));
  const again = rewrite(quiet, prose);
  assert.deepEqual(windowOf([again.narrative.records.at(-1)]).speakers.map(s=>s.speakerInstanceId),[id,id]);
  assert.deepEqual(sessions.validateSessionV2(again).errors,[]);
});

test('returning to the inn after archival and reopening recalls old events but uses the settled balance', async () => {
  const s = createBrowserSession({ runtimeV2: true });
  const actor = s.actorInstances[0];
  actor.name = '沈婶';
  const refs = [s.locationState.currentLocationId, s.locationState.currentAreaId, actor.instanceId];
  s.turn = s.revision = 106;
  const old = Array.from({ length:106 }, (_, i) => {
    const turn = i + 1;
    const line = ({12:'沈婶向你借了三两银子。',38:'你和沈婶争吵，摔了蓝边茶杯。',106:'你站在客栈门外。'})[turn];
    return { id:'record:'+turn, turn, stateRevision:turn, kind:'turn', action:'', createdAt:s.updatedAt,
      text:line || '你在码头搬运木料。', relatedRefs:line ? refs : ['dock'], blocks:[] };
  });
  s.narrative.records = old.slice(-12);
  globalThis.TextAdventureHistoryRuntime.updateMemories(s, old.slice(0,-1));
  const debt = { id:'fact:debt', text:'还欠三两。', createdTurn:12, status:'retracted', replacedBy:'fact:paid', relatedRefs:refs, sourceRefs:['record:12'] };
  s.canon.facts = [debt, { id:'fact:paid', text:'已经还清。', createdTurn:47, status:'active', relatedRefs:refs, sourceRefs:['record:47'] },
    { id:'fact:private', text:'要去南山。', createdTurn:99, visibility:'private', knownToActorIds:[s.player.id], status:'active', sourceRefs:['record:99'] }];
  const session = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(sessions.validateSessionV2(session).errors, []);
  const options = { action:'我推门进去。', transactionId:'tx:return' };
  const { decision } = await runDmTurn({session, ...options}, async messages => {
    const view = JSON.parse(messages[1].content);
    const recalled = view.memory.memorySummaries.map(row => row.turn);
    assert.ok(recalled.includes(12) && recalled.includes(38));
    assert.deepEqual(view.actors[0].knownFacts.map(row => row.id), ['fact:paid']);
    assert.ok(!view.memory.facts.some(row => row.id === debt.id));
    return { value:{ kind:'finish', scene:{ beats:['你问沈婶还记不记得蓝边茶杯。'], stop:'等她回答。' } } };
  });
  const tx = gm.beginDmTurnV2(session,{...options, now, dmDecision:decision},rt,{});
  const brief = tx.plan.narrativeBrief;
  assert.doesNotMatch(JSON.stringify(buildMessages(brief)), /南山|还欠三两/);
  const draft = validateNarrativeDraft({blocks:[
    {id:'a',type:'narration',text:'你抬起头来，问沈婶道：'},
    {id:'b',type:'dialogue',speakerId:brief.scenePolicy.playerId,text:'沈婶，还记得那只蓝边茶杯吗？'},
    {id:'c',type:'dialogue',speakerId:'actor@2',text:'记得。'}
  ],reviewBlocks:[]},brief);
  const next = gm.stageTurnV2(tx,{draft,turnPlan:{id:tx.id}},rt,session).nextSession;
  const record = next.narrative.records.at(-1);
  assert.match(record.text,/问沈婶道：\n\n“沈婶/);
  assert.equal(record.text,renderDraft(draft,brief));
  assert.ok(refs.every(ref => record.relatedRefs.includes(ref)));
});

test('ordinary GM hands only visible decisions to the writer, with the original prose last even on repair', async () => {
  const session = createBrowserSession({ runtimeV2: true });
  const actor = session.actorInstances[0];
  actor.summary = 'SECRET_PROFILE';
  actor.currentDesire = 'SECRET_MOTIVE';
  actor.speechGuidance = 'SECRET_VOICE_NOTES';
  session.quests[0].title = 'UNRELATED_QUEST';
  const last = session.narrative.records.at(-1);
  session.narrative.records.unshift({ ...last, id:'record:earlier', action:'OLD_ACTION', text:'旧报纸还在桌上。', blocks:[] });
  session.triggerState.pendingStoryInstructions = [{id:'guide:one',triggerId:'trigger:one',instruction:'SECRET_DIRECTION',createdTurn:0,sourceRefs:[]}];
  const { decision } = await runDmTurn({session,action:'我把报纸挪开。',transactionId:'tx:writer'}, async messages => {
    const received = JSON.parse(messages[1].content);
    assert.match(messages[0].content, /unchanged background.*unless it matters/i);
    assert.match(messages[0].content, /speech intent and gist.*Narrator/i);
    assert.match(messages[0].content, /player quotes.*required wording verbatim/i);
    assert.match(messages[0].content, /stop,.*control returns.*without recap/i);
    assert.ok(received.planningGuidance.includes('SECRET_DIRECTION'));
    assert.ok(messages[1].content.includes('SECRET_PROFILE'));
    return { value: {kind:'finish',scene:{...scene,private:'SECRET_PLAN'}} };
  });
  const tx = start(session, decision);
  const brief = validateGmTurnPlan(tx.plan).narrativeBrief;
  const tail = '旧报纸还在桌上。\n\n' + last.text;
  for (const req of [{}, {kind:'narrative-regeneration'}]) {
    const messages = buildMessages(brief, req);
    const prompt = messages[0].content;
    assert.match(prompt, /only the new prose/i);
    assert.ok(messages[1].content.includes(scene.beats.join('\n')));
    assert.ok(messages[1].content.includes(scene.stop));
    assert.doesNotMatch(messages.map(m=>m.content).join(' '), /JSON|actor@|outputSpec|memoryNote|reviewBlocks|NarrativeDraft/);
    const wire = buildCodexPrompt(brief, req);
    assert.ok(wire.endsWith(tail));
    assert.equal(wire.split(tail).length, 2);
    assert.doesNotMatch(wire,/SECRET_|UNRELATED_QUEST|OLD_ACTION|turn-local Actor refs|transactionId/);
    const stats = promptCompositionDiagnostics(brief, req);
    assert.equal(stats.totalSerializedCharacters, messages.reduce((n, m) => n + Array.from(m.content).length, 0));
    assert.equal(stats.proseCharacters, Array.from(tail).length);
  }
});

test('witnessed facts survive, hidden ones and receipt reasons stay with GM, and a blocked step stays distinct', () => {
  const session = createBrowserSession({ runtimeV2: true });
  const facts = ['public','witnessed','hidden'].map((name,i) => ({
    kind:'fact.assert', reason:'SECRET_REASON',
    fact:{id:'fact:'+name,text:'MARK_'+name,assertionType:'fact', visibility:i ? 'private' : 'public',
      ...(i ? {knownToActorIds:[i===1 ? session.player.id : session.actorInstances[0].instanceId]} : {})}
  }));
  const tx = start(session,{scene,actions:[
    {type:'effects',effects:facts},
    {type:'effects',effects:[{kind:'object.consume',objectId:'object:missing',quantity:1}]}
  ]});
  const messages = buildMessages(tx.plan.narrativeBrief);
  assert.match(messages[1].content,/MARK_public/);
  assert.match(messages[1].content,/MARK_witnessed/);
  assert.doesNotMatch(messages[1].content,/MARK_hidden|SECRET_REASON|object:missing/);
  assert.match(messages[1].content,/applied[\s\S]*blocked/);
  assert.equal(messages[1].content.split('MARK_public').length, 2);
});

test('the previous scene survives save and rewrite, a named lead-in is spoken only once', () => {
  const session = createBrowserSession({ runtimeV2: true });
  const gmGenerationConfiguration = { backend: 'codex', model: 'gm', reasoningEffort: 'high' };
  const generationConfiguration = { backend: 'codex', model: 'writer', reasoningEffort: 'low' };
  const options = { gmGenerationConfiguration, generationConfiguration };
  const legacy = start(session, { actions:[], reason:'The innkeeper asks about rice.' }, options);
  assert.deepEqual(legacy.generationConfiguration, gmGenerationConfiguration);
  const tx = start(session, {scene,actions:[]}, options);
  const brief = tx.plan.narrativeBrief;
  const speaker = brief.narratorActors.find(actor => actor.id === 'actor@2');
  const blocks = [
    {id:'a',type:'narration',text:speaker.name+'放下盘子，笑着问道：'},
    {id:'b',type:'dialogue',speakerId:speaker.id,text:'还要添饭吗？'}
  ];
  const draft = validateNarrativeDraft({blocks,reviewBlocks:[],memoryNote:{summary:'询问是否添饭。',blockIds:['b']}},brief);
  const rendered = renderDraft(draft, brief);
  assert.ok(rendered.endsWith('问道：\n\n“还要添饭吗？”'));
  const reply = structuredClone(draft);
  reply.blocks[0].text = '她把盘子放在桌上。';
  reply.blocks[1].delivery = '小声笑道';
  assert.ok(renderDraft(reply, brief).endsWith('小声笑道“还要添饭吗？”'));
  reply.blocks[0].text = speaker.name + '放下盘子，笑着问道。';
  assert.equal(renderDraft(reply, brief), rendered);
  const staged = gm.stageTurnV2(tx,{draft,turnPlan:{id:tx.id}},rt,session);
  const saved = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(staged.nextSession)));
  assert.ok(sessions.validateSessionV2(saved).ok);
  assert.equal(saved.narrative.records.at(-1).text,rendered);
  const retry = gm.buildCommittedNarrativeRetryV2(saved);
  assert.deepEqual(retry.plan.gmGenerationConfiguration, gmGenerationConfiguration);
  assert.deepEqual(retry.plan.generationConfiguration, generationConfiguration);
  assert.deepEqual(saved.transactions.auditRecords.find(entry => entry.transactionId === tx.id).dmExecution.configuration, gmGenerationConfiguration);
  const message = buildMessages(retry.plan.narrativeBrief);
  assert.ok(message[1].content.endsWith(session.narrative.records.at(-1).text));
  assert.doesNotMatch(message[1].content,/还要添饭吗/);
  assert.doesNotMatch(message[1].content,/outputSpec|reviewBlocks/);
  assert.ok(buildMessages(start(saved,{scene,actions:[]}).plan.narrativeBrief)[1].content.endsWith(rendered));
});
