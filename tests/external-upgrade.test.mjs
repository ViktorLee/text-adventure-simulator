import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {adaptWorld} from '../scripts/external/definition.mjs';
import {literalStorageWrites,mapScript} from '../scripts/external/rules.mjs';
import {importExternalWorld,getWorldDetails,writeSaveSnapshot,readSaveSnapshot,listWorlds,worldKeyForSave,upgradeWorldSave} from '../scripts/library-manager.mjs';
import {openDmWorldPackage} from '../scripts/ai-bridge.mjs';
import {assessWorldUpgrade} from '../scripts/world-versions.mjs';
import {compileExternalWorldIR,questTemplates} from '../scripts/external/world-ir-compiler.mjs';
import sess from '../src/runtime/session-v2.js';
import reducer from '../src/runtime/state-reducer.js';
import rt from '../src/runtime/trigger-runtime.js';
const stamp='2026-12-13T08:00:00Z';
const makeSession=()=>sess.createSessionV2({sessionId:'bridge',timestamp:stamp,worldRef:{id:'demo',title:'test',version:'1',hash:'demo',sourceLanguage:'en',narrativeLanguage:'en'},settings:{uiLanguage:'en',narrativeLanguage:'en',experienceFocus:'balanced',gameIntensity:'standard'},player:{id:'player',name:'Player',traits:[{id:'trait:Hammerdwarf',name:'Hammerdwarf'}],attributes:[{id:'attribute:strength',name:'strength',value:10,modifier:0}],resources:[{id:'resource:stamina',name:'stamina',current:10,max:10}]},locationState:{currentLocationId:'location:Ridge',currentAreaId:'area:Ridge::Beacon',visitedAreaIds:['area:Ridge::Beacon'],discoveredLocationIds:['location:ridge'],sessionAreaOverlays:{}},scene:{areaId:'area:Ridge::Beacon',actorInstanceIds:[],unresolvedEventIds:[]},quests:[]});
const run=(session,ops,id)=>reducer.applyStateOps(session,ops,{transactionId:id,expectedRevision:session.revision,timestamp:stamp});

const world=()=>({
  heroesVersion:39,locations:{Ridge:{name:'Ridge',areas:{Beacon:{description:'Here'}}}},
  storyStarts:{Dawn:{name:'Dawn',storyStart:'A new day',locations:['Ridge'],locationAreas:['Beacon'],isDefault:true}},
  resourceSettings:{stamina:{name:'stamina',initialValue:10,maxValue:10}},
  traits:{Hammerdwarf:{name:'Hammerdwarf'},Path:{name:'Path',attributes:[{attribute:'strength',modifier:1}],skills:[{skill:'athletics',modifier:2}]}},
  triggers:{
    grant:{name:'grant',recurring:true,scope:'player',conditions:[{type:'player-traits',operator:'contains',value:'Hammerdwarf'}],
      effects:[{type:'player-traits',operator:'add',target:'satisfyingPlayers',value:'Path'}]},
    cost:{name:'cost',conditions:[{type:'player-resource',resource:'stamina',operator:'greaterThan',value:5}],
      effects:[{type:'player-resource',resource:'stamina',operator:'subtract',value:2}]},
    reset:{name:'reset',script:"storage.busy = false\nstorage.rank = 'none'"},
    arbitrary:{name:'arbitrary',script:"storage.busy = false\nother()"},
  },
  quests:{Proof:{name:'Proof',mainObjective:'Prove it',onCompleteEffects:[
    {type:'write-array',operator:'add',key:'done',value:'proof'},{type:'story',instruction:'Remember.'}]}},
  questTriggers:{end:{name:'end',conditions:[{type:'story',query:'Did they see it?'}],effects:[{type:'quest-progress',questId:'Proof'}]}},
  narrativeEvents:{rain:{title:'Summer Rain',beats:'It rains.'}}
});
function compile(source=world()){
  const normalizedEntities=[{id:'quest-template:Proof',kind:'quest-template',name:'Proof',content:{},data:source.quests.Proof,references:[],source:{section:'quests',sourceId:'Proof'}}];
  return compileExternalWorldIR({source,normalizedEntities,metadata:{id:'demo',title:'Test',worldVersion:'1',language:'en'},
    canonicalHash:'demo',losslessReassembly:true,unaccountedSections:[],compatibilitySections:[]}).worldIR;
}

test('component source excludes play data, preserves future definitions and distinguishes prose from references',()=>{
  const raw={heroesVersion:39,gameConfig:{private:true},chatLog:['private'],entities:{
    p:{id:'p',components:{Party:{}}},
    a:{id:'a',components:{Location:{},Transform:{position:{x:1,y:2}},Name:{name:'Bay'},Weather:{rain:true}}},
    b:{id:'b',components:{StoryStart:{name:'Port',locations:['a'],description:'a'}}},
    c:{id:'c',components:{Future:{foo:'bar'}}}
  }};
  const {source,definition,registry,unknown}=adaptWorld(raw,{shortId:'x',publishedVersion:1});
  assert.equal(source.storyStarts.Port.description,'a');
  assert.deepEqual(source.storyStarts.Port.locations,['Bay']);
  assert.equal(registry.find(row=>row.key==='Bay').id,'a');
  assert.equal(unknown.Weather,1);
  assert.equal(unknown.Future,1);
  assert.equal(definition.entities.c.components.Future.foo,'bar');
  assert.ok(!definition.entities.p && !definition.gameConfig && !definition.chatLog);
  assert.equal(literalStorageWrites('storage.rank = 1; run()'),null);
});

test('quest scripts require complete matching pairs and never auto-accept offers',()=>{
  const line=`if(check({type:'quest-status',questId:"Proof"})!=="completed")effects.push({type:"quest-progress",questId:"Proof"});`;
  const follow=`if(!["available","accepted","completed"].includes(check({type:"quest-status",questId:"New"})))effects.push({type:"quest-init",operator:"set",value:"New"});`;
  assert.deepEqual(mapScript(line+follow).effects.map(e=>e.questGuard),['active','not-offered']);
  assert.equal(mapScript(line+'unknown()'),null);
  assert.equal(mapScript(line.replace('Proof','Other')),null);
  const source=world();
  source.triggers={guard:{name:'guard',script:line,conditions:[],effects:[]}};
  const ir=compile(source);
  const session=makeSession();
  session.quests=[{id:'quest:p',templateId:'quest-template:Proof',status:'offered'}];
  const result=rt.compileStateTriggerOps({session,triggers:ir.triggers,questTemplates:questTemplates(ir.entities),turn:1,transactionId:'tx:g'});
  assert.ok(!result.ops.some(op=>op.kind==='quest.update'));
});

test('two rules can offer several different quests together without colliding operations',()=>{
  const session=makeSession();
  const questTemplates=Object.fromEntries(['One','Two','Three'].map(title=>['quest-template:'+title,{title}]));
  const triggers=[['One','Two'],['Three']].map((names,i)=>({
    id:'trigger:offer-'+i,phase:'state',runtimeStatus:'active',sourceRefs:['rule:'+i],conditions:[],
    effects:names.map(name=>({type:'quest-init',questTemplateId:'quest-template:'+name}))
  }));
  const {ops}=rt.compileStateTriggerOps({session,triggers,questTemplates,turn:1,transactionId:'tx:offers'});
  const final=run(session,ops,'tx:offers');
  assert.ok(final.ok,JSON.stringify(final.errors));
  assert.deepEqual(final.session.quests.map(q=>[q.title,q.status]),[['One','offered'],['Two','offered'],['Three','offered']]);
});

test('mechanical rules add traits once, apply modifiers and resources, remove cleanly, exclude unaccepted quests',()=>{
  const ir=compile(),session=makeSession();
  assert.equal(ir.narrativeEvents[0].title,'Summer Rain');
  assert.equal(ir.triggers.find(t=>t.sourceKey==='arbitrary').runtimeStatus,'inactive');
  const args={session,triggers:ir.triggers,transactionId:'tx:1',turn:1};
  const plan=rt.compileStateTriggerOps(args);
  assert.equal(plan.request,null);
  const r=run(session,plan.ops,'tx:1');
  assert.equal(r.ok,true,JSON.stringify(r.errors));
  assert.equal(r.session.player.attributes[0].value,11);
  assert.equal(r.session.player.skills[0].level,2);
  assert.equal(r.session.player.resources[0].current,8);
  assert.equal(r.session.triggerState.storage.rank,'none');
  const repeat=rt.compileStateTriggerOps({...args,session:r.session,turn:2,transactionId:'tx:2'});
  assert.ok(!repeat.ops.some(op=>op.kind==='player.modify'));
  const reverse=world();
  reverse.triggers.grant.effects[0].operator='remove';
  const removal=rt.compileStateTriggerOps({...args,session:r.session,turn:2,transactionId:'tx:3',triggers:compile(reverse).triggers});
  const restored=run(r.session,removal.ops,'tx:3');
  assert.equal(restored.session.player.attributes[0].value,10);
  assert.equal(restored.session.player.skills.length,0);
});

test('quest completion stores authored follow-up once for both semantic and direct DM paths',()=>{
  const ir=compile(),session=makeSession();
  session.quests=[{id:'quest:p',templateId:'quest-template:Proof',title:'Proof',status:'active',currentStepId:'step:go',steps:[{id:'step:go',title:'Go',status:'active'}],rewardApplied:false,source:'trigger'}];
  const args={session,triggers:ir.triggers.filter(t=>t.sourceKind==='quest-trigger'),questTemplates:questTemplates(ir.entities),transactionId:'tx:q',turn:1};
  const assessment=rt.collectStateTriggerAssessment(args);
  assert.equal(assessment.semanticConditions.length,1);
  const plan=rt.compileStateTriggerOps({...args,semanticResponse:{results:assessment.semanticConditions.map(c=>({conditionId:c.conditionId,satisfied:true}))}});
  const r=run(session,plan.ops,'tx:q');
  assert.equal(r.ok,true,JSON.stringify(r.errors));
  assert.equal(r.session.quests[0].status,'completed');
  const loaded=sess.normalizeSessionV2(JSON.parse(JSON.stringify(r.session)));
  assert.deepEqual(loaded.triggerState.storage.done,['proof']);
  assert.equal(loaded.triggerState.pendingStoryInstructions[0].instruction,'Remember.');
  const direct=rt.compileStateTriggerOps({...args,structuralSession:r.session});
  assert.equal(direct.ops.filter(op=>op.reason==='quest-completion').length,1);
  assert.equal(rt.compileStateTriggerOps({...args,session:loaded}).ops.length,0);
});

test('a world rule brings a named NPC into the scene, grants items and saves objectives, without spawning duplicates',()=>{
  const source=world();
  source.npcs={Mira:{name:'Mira',basicInfo:'A local guide.'}};
  source.itemTypes={Coin:{name:'Coin'}};
  source.triggers={visit:{name:'visit',conditions:[],effects:[
    {type:'npc-placement',operation:'moveHere',npc:'Mira'},
    {type:'known-entity',entity:'Mira',operator:'set',value:true},
    {type:'item-add',item:'Coin',quantity:2},
    {type:'party-next-step-set',text:'Meet the guide.'}
  ]}};
  const ir=compile(source);
  const session=makeSession();
  const items={'item-type:Coin':{id:'item-type:Coin',name:'Coin'}};
  const args={session,triggers:ir.triggers,itemTemplates:items,transactionId:'tx:visit',turn:1};
  const plan=rt.compileStateTriggerOps(args);
  const result=run(session,plan.ops,'tx:visit');
  assert.equal(result.ok,true,JSON.stringify(result.errors));
  const saved=result.session;
  assert.equal(saved.actorInstances[0].name,'Mira');
  assert.deepEqual(saved.scene.actorInstanceIds,[saved.actorInstances[0].instanceId]);
  assert.equal(saved.player.inventory[0].quantity,2);
  assert.equal(saved.triggerState.storage['tas:objective:party'],'Meet the guide.');
  assert.equal(saved.triggerState.storage['tas:known:npc:Mira'],true);
  assert.deepEqual(rt.compileStateTriggerOps({...args,session:saved,turn:2,transactionId:'tx:next'}).ops,[]);
  source.triggers.visit={name:'go',conditions:[],effects:[{type:'npc-placement',operation:'moveAway',npc:'Mira'}]};
  source.triggers={go:source.triggers.visit};
  const away=rt.compileStateTriggerOps({...args,session:saved,triggers:compile(source).triggers,turn:2,transactionId:'tx:go'});
  const moved=run(saved,away.ops,'tx:go');
  assert.equal(moved.ok,true,JSON.stringify(moved.errors));
  assert.equal(moved.session.actorInstances.length,1);
  assert.equal(moved.session.scene.actorInstanceIds.length,0);
});

test('refresh pins old DM and read paths, retains local layers, upgrades a separate save and refuses missing places',t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'tas-version-'));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const worldsRoot=path.join(base,'worlds'),saves=path.join(base,'saves');
  const install=(version,source)=>importExternalWorld({worldsRoot,id:'demo',title:'Test',sourceText:JSON.stringify(source),worldVersion:version,refresh:version!=='1'}).world;
  const old=world();
  old.itemTypes={Keepsake:{name:'Keepsake'}};
  old.npcs={Guide:{name:'Guide'}};
  const first=install('1',old);
  const session=makeSession();
  session.worldRef.hash=first.sourceHash;
  writeSaveSnapshot(saves,{id:'bridge',state:session,title:'A'});
  const local=path.join(worldsRoot,'demo','translations');
  fs.mkdirSync(local,{recursive:true});
  fs.writeFileSync(path.join(local,'dictionary.json'),'{}');
  const next=world();
  next.locations.Port={name:'Port',areas:{Pier:{description:'New'}}};
  const second=install('2',next);
  assert.equal(listWorlds(worldsRoot).worlds.length,1);
  assert.equal(fs.readFileSync(path.join(local,'dictionary.json'),'utf8'),'{}');
  const key=worldKeyForSave(worldsRoot,'demo',session.worldRef);
  assert.notEqual(key,'demo');
  const inUse=structuredClone(session);
  inUse.groundItems=[{objectId:'object:gem',itemTemplateId:'item-type:Keepsake'}];
  inUse.triggerState.storage['tas:known:npc:Guide']=true;
  const conflicts=assessWorldUpgrade(inUse,path.join(worldsRoot,'.versions',key),path.join(worldsRoot,'demo'));
  assert.deepEqual(conflicts.missing.sort(),['item-type:Keepsake','npc:Guide']);
  assert.equal(getWorldDetails(worldsRoot,key).worldVersion,'1');
  assert.equal(openDmWorldPackage(worldsRoot,'demo',session.worldRef).manifest.worldVersion,'1');
  const {report}=upgradeWorldSave(worldsRoot,saves,'bridge');
  assert.ok(report.compatible && report.added>0);
  const confirm={...report.to,fromHash:report.from.hash,revision:report.revision};
  assert.throws(()=>upgradeWorldSave(worldsRoot,saves,'bridge',{...confirm,revision:10}),/进度/);
  const {save}=upgradeWorldSave(worldsRoot,saves,'bridge',confirm);
  const copy=readSaveSnapshot(saves,save.id).state;
  assert.equal(copy.worldRef.hash,second.sourceHash);
  assert.equal(copy.sessionId,save.id);
  assert.equal(readSaveSnapshot(saves,'bridge').state.worldRef.hash,first.sourceHash);
  delete next.locations.Ridge;
  next.storyStarts.Dawn.locations=['Port'];next.storyStarts.Dawn.locationAreas=['Pier'];
  install('3',next);
  const blocked=upgradeWorldSave(worldsRoot,saves,'bridge').report;
  assert.ok(!blocked.compatible && blocked.missing.includes('location:Ridge'));
});
