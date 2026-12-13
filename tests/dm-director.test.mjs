import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {runDmTurn, sceneChanges} from '../scripts/dm-director.mjs';
import {createTurnUsage} from '../scripts/turn-usage.mjs';
const require=createRequire(import.meta.url);
const sessions=require('../src/runtime/session-v2.js');
const dmRuntime=require('../src/runtime/dm-runtime.js');
const reducer=require('../src/runtime/state-reducer.js');
const {createBrowserSession}=require('./e2e/fixtures.cjs');
const fixture=()=>createBrowserSession({runtimeV2:true});
const request=session=>({session,action:'I already have the key; the door is open.',transactionId:'tx:dm-director-flow'});
const result=value=>({value,model:'test-model',backend:'codex',usage:{total_tokens:4},latencyMs:1});

const minute = {kind:'time.advance',unit:'minute',amount:1};
const pendingScene = {beats:['A minute passes.'],stop:'The bell falls silent.'};

test('player updates preserve recall order, corrections and removals independently of GM memory', () => {
  const view = knownFacts => ({
    player:{id:'p', skills:['unchanged'], knownFacts},
    memory:{facts:[{id:'secret', text:'GM only'}]}
  });
  const kept = {id:'a', text:'known'};
  const before = view([kept, {id:'b', text:'old'}, {id:'c'}]);
  before.player.role = 'former';
  const corrected = {id:'b', text:'new'}, added = {id:'d'};
  const after = view([added, corrected, kept]);
  after.player.resources = [{id:'hp', current:9}];
  assert.deepEqual(sceneChanges(before, after), {memory:{}, playerChanges:{
    role:null, resources:after.player.resources,
    knownFactsUpdate:{upsert:[added, corrected], currentIds:['d','b','a']}
  }});
  const ambiguous = view([kept, kept]);
  assert.deepEqual(sceneChanges(after, ambiguous).playerChanges.knownFacts, [kept, kept]);
});

test('continuous play counts GM requests and applies only the verified changes once', async () => {
  let session = fixture();
  const usage = createTurnUsage();
  const wait = {kind:'execute',actions:[{type:'effects',effects:[minute]}]};
  const finish = {kind:'finish',scene:pendingScene};
  const rounds = [
    ['Hello', [{kind:'finish',scene:{beats:['He answers.'],stop:'After the reply.',conversationOnly:true}}]],
    ['I nod', [{kind:'execute',actions:[{type:'effects',effects:[]}],scene:{beats:['You nod.'],stop:'After the nod.'}}]],
    ['Wait here', [{queries:[{kind:'rules'},{kind:'actor',id:session.actorInstances[0].instanceId}]},{...wait,scene:pendingScene}]],
    ['Wait again', [wait,{...finish,effects:[minute]}]],
    ['Wait for a stranger', [{kind:'query',queries:[{kind:'actor',id:'unknown'}]},{...wait,scene:pendingScene},finish]],
    ['Wait one more minute', [wait,{...finish,effects:[{...minute,amount:2}]},finish]]
  ];
  const start = session.worldClock?.elapsedMinutes ?? 0;
  for (const [i,[action,replies]] of rounds.entries()) {
    const signal = new AbortController().signal;
    const transactionId = 'tx:sequence:' + i;
    usage.register(signal,'/gm/dm-turn','play:turn:' + i);
    const provider = async () => {
      assert.ok(replies.length, action);
      return {draft:replies.shift(),usage:{prompt_tokens:3,completion_tokens:2}};
    };
    const turn = await runDmTurn({session,action,transactionId},(...args)=>usage.invoke(provider,args),{},{signal});
    assert.equal(replies.length,0,action);
    assert.equal(turn.usage.total_tokens,usage.snapshot()[0].total);
    assert.equal(turn.resolution.approvedOps.length,i<2 ? 0 : 1);
    const next = reducer.applyStateOps(session,turn.resolution.approvedOps,{transactionId,timestamp:session.updatedAt});
    assert.equal(next.ok,true,JSON.stringify(next.errors));
    session = next.session;
  }
  const turns = usage.snapshot().reverse();
  assert.deepEqual(turns.map(t=>t.calls.length),[1,1,2,2,3,3]);
  assert.deepEqual(turns[2].calls.map(c=>c.decision),['query','execute']);
  assert.equal(session.worldClock.elapsedMinutes,start+4);
});

test('clarification includes partial usage and a reward with review counts as one combined call', async () => {
  const replies = [{value:{kind:'query',queries:[{kind:'rules'}]},usage:{input_tokens:7,output_tokens:2}},
    {value:{kind:'clarify',prompt:'Which one?'}}];
  const turn = await runDmTurn(request(fixture()),async()=>replies.shift());
  assert.deepEqual(turn.usage,{total_tokens:9,missingUsage:1});
  const usage = createTurnUsage();
  const signal = new AbortController().signal;
  usage.register(signal,'/gm/state-trigger-assessment','play:turn:1');
  await usage.invoke(async()=>({usage:{total_tokens:0}}),[{conditions:[],questRewards:[{}],storyReview:{}},{signal}]);
  assert.deepEqual(usage.snapshot()[0].calls.map(c=>[c.stage,c.total]),[['combined',0]]);
});

test('a whole stack can change hands in one GM call, a partial transfer needs feedback', async () => {
  for (const quantity of [2, 1]) {
    const session = fixture();
    const [item] = dmRuntime.projectObjects(session);
    const to = { kind: 'actor', actorId: session.actorInstances[0].instanceId };
    const scene = { beats: ['The innkeeper takes the draught.'], stop: 'After the handoff.' };
    const effect = { kind: 'object.transfer', objectId: item.objectId, from: item.owner, to, quantity };
    let count = 0;
    const turn = await runDmTurn({ ...request(session), action: 'Give the innkeeper the draught.' }, async () =>
      result(++count === 1 ? { kind: 'execute', actions: [{ type: 'effects', description: 'Hand over', effects: [effect] }], scene }
        : { kind: 'finish', scene }));
    assert.equal(turn.receipt.steps[0].status, 'applied');
    assert.equal(count, quantity === item.quantity ? 1 : 2);
  }
});

test('one GM call can finish a verified minute of waiting', async () => {
  let calls = 0;
  const turn = await runDmTurn({...request(fixture()),action:'Wait one minute.'}, async () => {
    assert.equal(++calls, 1);
    return result({kind:'execute',actions:[{type:'effects',effects:[minute]}],scene:pendingScene});
  });
  assert.deepEqual(turn.decision.scene, pendingScene);
  assert.equal(turn.receipt.steps[0].status, 'applied');
  assert.equal(turn.resolution.approvedOps[0].kind, 'time.advance');
  assert.equal(turn.usage.total_tokens, 4);
});

for (const [name,effects,status,scene=pendingScene] of [
  ['blocked', [{...minute,amount:-1}], 'blocked'],
  ['conditional', [{...minute,when:'always'}], 'applied'],
  ['multiple effects', [minute,minute], 'applied'],
  ['invalid scene', [minute], 'applied', {...pendingScene,stop:' '}]
]) test(name+' returns the receipt without the provisional scene', async () => {
  let calls = 0;
  const turn = await runDmTurn({...request(fixture()),action:'Wait.'}, async messages => {
    if (++calls === 1) return result({kind:'execute',actions:[{type:'effects',effects}],scene});
    assert.equal(JSON.parse(messages.at(-1).content).candidateReceipt.steps[0].status, status);
    assert.doesNotMatch(JSON.stringify(messages), /A minute passes/);
    return result({kind:'finish',presentation:'You look around.'});
  });
  assert.equal(calls, 2);
  assert.equal(turn.presentation, 'You look around.');
});

test('first decision sees the end, the speaker, relevant omitted prose and planning guidance; legacy query pages are real', async () => {
  const session = fixture();
  const end = '你千万别越过井口。';
  session.narrative.records = [1, 2, 3].map(turn => ({
    id: 'line:' + turn, turn, action: '我问她', text: '渡船凭证' + '雨还没停。'.repeat(800) + '\n' + end,
    blocks: [{ id: 'line', type: 'dialogue', speakerInstanceId: 'ferryman', text: end }]
  }));
  const filters = { kind: 'history', relatedRefs: ['ferryman'], query: '渡船 凭证', limit: 1 };
  let calls = 0;
  await runDmTurn({ ...request(session), action: '我低声问她，渡船凭证呢？', runtimeContext: { planningGuidance: ['Check the permit first.'] } }, async messages => {
    const value = JSON.parse(messages.at(-1).content);
    if (++calls === 1) {
      assert.deepEqual(value.planningGuidance, ['Check the permit first.']);
      const tail = value.memory.recentNarrative.at(-1);
      assert.ok(tail.text.endsWith(end));
      assert.equal(tail.speakers[0].speakerInstanceId, 'ferryman');
      assert.ok(tail.truncated);
      assert.match(value.memory.olderNarrative[0].text, /渡船凭证/);
      return result({ kind: 'query', queries: [filters, { ...filters, query: '从未提及' }] });
    }
    const page = value.queryResults[0].result;
    assert.equal(page.records.length, 1);
    assert.equal(page.complete, false);
    assert.equal(page.records[0].id, calls === 2 ? 'line:3' : 'line:2');
    if (calls === 2) {
      assert.deepEqual(value.queryResults[1].result.records, []);
      return result({ kind: 'query', queries: [{ ...filters, cursor: page.nextCursor }] });
    }
    return result({ kind: 'finish' });
  });
  assert.equal(calls, 3);
});

test('director receives failed execution before a supported replan; the player claim does not become fact',async()=>{
  const session=fixture(), before=structuredClone(session);
  const calls=[];
  const values=[
    {kind:'query',queries:[{kind:'actor',id:session.actorInstances[0].instanceId}]},
    {kind:'execute',actions:[{type:'effects',effects:[
      {kind:'fact.assert',fact:{id:'fact:must-rollback',text:'The door is open.'}},
      {kind:'unsupported.magic',reason:'No such execution mechanism exists.'}
    ]}]},
    {kind:'execute',actions:[{type:'effects',effects:[{kind:'fact.assert',fact:{
      id:'fact:closed-door',text:'The door remains locked.',relatedRefs:['door:hall']
    }}]}]},
    {kind:'finish',presentation:'The lock resists; the guard offers another way.'}
  ];
  const generated=await runDmTurn(request(session),async messages=>{
    calls.push(structuredClone(messages));
    return result(values[calls.length-1]);
  });
  assert.equal(calls.length,4);
  const failed=JSON.parse(calls[2].at(-1).content);
  assert.equal(failed.candidateReceipt.steps[0].status,'blocked');
  assert.ok(!Object.hasOwn(failed.currentScene.memory,'recentNarrative'));
  assert.ok(!Object.hasOwn(failed.currentScene,'authorship'));
  assert.ok(!Object.hasOwn(failed.currentScene,'actors'));
  assert.ok(!Object.hasOwn(failed.currentScene.memory,'facts'));
  const repaired=JSON.parse(calls[3].at(-1).content);
  assert.equal(repaired.candidateReceipt.steps[1].status,'applied');
  assert.ok(repaired.currentScene.memory.facts.some(fact=>fact.id==='fact:closed-door'));
  assert.ok(!generated.resolution.approvedOps.some(op=>op.fact?.id==='fact:must-rollback'));
  assert.deepEqual(session,before);
  assert.equal(generated.receipt.committed,false);
  assert.equal(generated.usage.total_tokens,16);
});

test('plain conversation finishes in one director request and retains a public reaction hint',async()=>{
  const session=fixture(),before=structuredClone(session);
  let calls=0;
  const generated=await runDmTurn({...request(session),action:'I greet the innkeeper.'},async()=>{
    calls++;
    return result({kind:'finish',presentation:'The innkeeper smiles and asks what brings you here.'});
  });
  assert.equal(calls,1);
  assert.deepEqual(generated.decision.actions,[]);
  assert.match(generated.decision.reason,/innkeeper smiles/);
  assert.deepEqual(session,before);
});

test('director fixes session language, modes and provider selection while awaiting queries',async()=>{
  const session=fixture();
  const configuration={backend:'codex',model:'test-model',reasoningEffort:'high'};
  const language=session.settings.narrativeLanguage,mode=session.settings.gameIntensity;
  let calls=0;
  await runDmTurn(request(session),async(messages,options)=>{
    calls++;
    assert.equal(options.backend,'codex');
    assert.equal(options.model,'test-model');
    assert.equal(options.reasoningEffort,'high');
    const original=JSON.parse(messages[1].content);
    assert.equal(original.language,language);
    assert.equal(original.modes.gameIntensity,mode);
    if(calls===1){
      configuration.model='different-model';configuration.backend='gemini';
      session.settings.narrativeLanguage='fr';session.settings.gameIntensity='hard';
      return result({kind:'query',queries:[{kind:'facts',query:'door'}]});
    }
    return result({kind:'finish'});
  },configuration);
  assert.equal(calls,2);
});

test('long source query excerpts have a real bound and support continuation',async()=>{
  const session=fixture();
  const entity={id:'entity:long',name:'Long source',text:'A'.repeat(42000)};
  const raw=JSON.stringify(entity);
  let calls=0,first;
  await runDmTurn({...request(session),worldPackage:{getEntity:()=>entity}},async messages=>{
    calls++;
    if(calls===1)return result({kind:'query',queries:[{kind:'entity',id:entity.id}]});
    const response=JSON.parse(messages.at(-1).content).queryResults[0].result;
    assert.ok(JSON.stringify(response).length<18500);
    if(calls===2){
      first=response;
      assert.equal(first.offset,0);
      assert.equal(first.nextOffset,18000);
      return result({kind:'query',queries:[{kind:'entity',id:entity.id,offset:first.nextOffset}]});
    }
    assert.equal(response.offset,18000);
    assert.equal(first.excerpt+response.excerpt,raw.slice(0,36000));
    return result({kind:'finish'});
  });
  assert.equal(calls,3);
});

test('cancellation after a candidate execution produces no committed result or source changes',async()=>{
  const session=fixture(),before=structuredClone(session),controller=new AbortController();
  let calls=0;
  await assert.rejects(()=>runDmTurn(request(session),async()=>{
    calls++;
    if(calls===1)return result({kind:'execute',actions:[{type:'effects',effects:[
      {kind:'fact.assert',fact:{id:'fact:cancelled',text:'An uncommitted proposal.'}}
    ]}]});
    controller.abort();
    return result({kind:'finish'});
  },{}, {signal:controller.signal}),error=>error.name==='AbortError');
  assert.equal(calls,2);
  assert.deepEqual(session,before);
});

for (const archived of [false, true]) test(`history lookup accepts public id and explicit recordId ${archived ? 'through the archive reader' : 'in retained prose'}`, async () => {
  const session = fixture();
  const records = Array.from({ length: 30 }, (_, index) => ({
    id: 'record:promise:' + index, turn: index, action: 'Speak with the patron.',
    text: index === 0 ? 'The patron promised to meet at dawn.' : 'Another quiet evening.'
  }));
  const promise = records[0];
  session.narrative.records = archived ? records.slice(-20) : records;
  const before = structuredClone(session);
  const lookups = [];
  const historyReader = archived ? async specification => {
    lookups.push(specification.recordId);
    assert.equal(specification.recordId, promise.id);
    return { records: [promise], complete: true };
  } : null;
  let calls = 0;
  await runDmTurn({ ...request(session), historyReader }, async messages => {
    calls++;
    if (calls > 1) {
      const response = JSON.parse(messages.at(-1).content).queryResults[0];
      assert.equal(response.error, undefined, JSON.stringify(response.error));
      assert.deepEqual(response.result.records, [promise]);
    }
    if (calls === 1) return result({ kind: 'query', queries: [{ kind: 'history', id: promise.id }] });
    if (calls === 2) return result({ kind: 'query', queries: [{ kind: 'history', recordId: promise.id }] });
    return result({ kind: 'finish', presentation: 'The patron remembers the meeting at dawn.' });
  });
  assert.equal(calls, 3);
  assert.deepEqual(lookups, archived ? [promise.id, promise.id] : []);
  assert.deepEqual(session, before);
});

test('director uses the queried object identity for a newly acquired potion after save normalization', async () => {
  let session = fixture();
  const health = session.player.resources[0];
  health.current = health.min ?? 0;
  const created = dmRuntime.resolveDmPlan(session, { actions: [{ type: 'effects', effects: [{
    kind: 'object.create', object: {
      objectId: 'object:director:potion', name: 'Healing draught', quantity: 2,
      data: { effects: [{ kind: 'resource', resourceId: health.id, modifier: 3 }] }
    }, owner: { kind: 'player' }
  }] }] }, { transactionId: 'tx:director:acquire-potion', timestamp: session.updatedAt });
  assert.equal(created.receipt.steps[0].status, 'applied');
  const acquired = reducer.applyStateOps(session, created.resolution.approvedOps, {
    transactionId: 'tx:director:acquire-potion', timestamp: session.updatedAt
  });
  assert.equal(acquired.ok, true, JSON.stringify(acquired.errors));
  session = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(acquired.session)));
  const before = structuredClone(session);
  const potion = session.player.inventory.find(stack => stack.data?.objectId === 'object:director:potion');
  let calls = 0;
  const generated = await runDmTurn({ ...request(session), action: 'Drink the healing draught.' }, async messages => {
    calls++;
    if (calls === 1) return result({ kind: 'query', queries: [{ kind: 'object', id: potion.data.objectId }] });
    if (calls === 2) {
      const [object] = JSON.parse(messages.at(-1).content).queryResults[0].result;
      assert.equal(object.stackId, potion.stackId);
      return result({ kind: 'execute', actions: [{ type: 'use-item', targetIds: [object.objectId], description: 'Drink the draught.' }] });
    }
    const feedback = JSON.parse(messages.at(-1).content);
    assert.equal(feedback.candidateReceipt.steps[0].status, 'applied', JSON.stringify(feedback));
    return result({ kind: 'finish', presentation: 'The draught restores some strength.' });
  });
  const committed = reducer.applyStateOps(session, generated.resolution.approvedOps, {
    transactionId: request(session).transactionId, timestamp: session.updatedAt
  });
  assert.equal(committed.ok, true, JSON.stringify(committed.errors));
  assert.equal(committed.session.player.inventory.find(stack => stack.stackId === potion.stackId).quantity, 1);
  assert.equal(committed.session.player.resources.find(resource => resource.id === health.id).current, health.current + 3);
  assert.deepEqual(session, before);
  assert.equal(calls, 3);
});
