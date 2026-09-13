import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { buildMessages } from '../scripts/ai-narrative-smoke.mjs';

const require = createRequire(import.meta.url);
const facade = require('../src/session-runtime.js');
const gm = require('../src/gm-runtime.js');
const contract = require('../src/runtime/narrative-draft-contract.js');
const clone = value => structuredClone(value);
const sources = {
  low: ['session-0570d9fb-eac8-40a5-afae-1313bc36f2c5', '818271f24083b1e6e4400f634d3a819a58d92988966dbe1d2076fb371edbe8c0'],
  high: ['session-ad6f6a27-3be3-4376-955b-cb79092cd86d', '207ec6e7c9f941aad003fd3bcb566c93f0086460f41265c672e5471e9442293e']
};

function fixture(source, turn) {
  const [name, hash] = sources[source];
  const bytes = fs.readFileSync(new URL('../docs/tas-reference/save-references/' + name + '.json', import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), hash);
  const saved = JSON.parse(bytes);
  const record = saved.narrative.records.find(entry => entry.turn === turn);
  assert.ok(record, 'Real saved turn must exist');
  const audit = saved.transactions.auditRecords.find(entry => entry.transactionId === record.sourceTransactionId);
  assert.ok(audit?.actionAssessment, 'Use the actual saved Assessment');
  const session = clone(saved);
  const later = session.transactions.auditRecords.filter(entry => entry.baseRevision >= audit.baseRevision);
  // These two evidence saves change only equipment and numeric Health after T0.
  // Rewind those exact recorded ops in the isolated in-memory fixture.
  for (const entry of [...later].reverse()) {
    for (const op of [...entry.ops].reverse()) {
      assert.ok(['equipment.equip', 'combat.damage'].includes(op.kind), 'Unexpected evidence mutation: ' + op.kind);
      if (op.kind === 'equipment.equip') {
        session.player.equipment = session.player.equipment.filter(item => item.stackId !== op.stackId);
      } else {
        assert.equal(op.targetActorId, session.player.id);
        const health = session.player.resources.find(resource => resource.id === op.resourceId || resource.resourceRole === 'health' || resource.name === 'Health');
        assert.ok(health);
        health.current += op.amount;
        assert.ok(health.current <= health.max);
      }
    }
  }
  const removedOps = new Set(later.flatMap(entry => entry.opIds));
  session.transactions.auditRecords = session.transactions.auditRecords.filter(entry => entry.baseRevision < audit.baseRevision);
  session.transactions.appliedOpIds = session.transactions.appliedOpIds.filter(id => !removedOps.has(id));
  session.transactions.lastTransactionId = session.transactions.auditRecords.at(-1)?.transactionId || null;
  session.narrative.records = session.narrative.records.filter(entry => entry.turn < turn);
  session.revision = audit.baseRevision;
  session.turn = turn - 1;
  session.updatedAt = session.transactions.auditRecords.at(-1)?.timestamp || session.createdAt;
  return { saved, session, record, audit, assessment: clone(audit.actionAssessment) };
}

function begin(f, { assessment = f.assessment, seed = f.audit.checks[0]?.seed || f.audit.transactionId, resolverContext = {} } = {}) {
  return gm.beginTurnV2(f.session, {
    action: f.record.action,
    // Explicit semantic fixture supplement for the known attempted attacks; original exports stay unchanged.
    agencyByAssessment: [['attack']],
    actionAssessment: clone(assessment),
    transactionId: seed,
    now: f.audit.timestamp
  }, facade, { resolverContext });
}

function assertNoDamage(tx) {
  assert.equal(tx.resolution.approvedOps.some(op => op.kind === 'combat.damage'), false);
}

function draftResult(tx, blocks) {
  const refs = tx.narratorActorRefs;
  const draft = {
    blocks: blocks.map(block => {
      const result = { id: block.id, type: block.type, text: block.text };
      if (block.subtitleText) result.subtitleText = block.subtitleText;
      if (block.type === 'dialogue') {
        const id = block.speakerInstanceId || block.speakerId;
        result.speakerId = refs[id] || id;
      } else result.characterActions = [];
      return result;
    }),
    evidence: Object.fromEntries(tx.plan.requiredFacts.map(fact => [fact.id, [blocks[0].id]]))
  };
  return { turnPlan: { id: tx.id }, draft, renderedText: blocks.map(block => block.text).join('\n\n') };
}

test('TAS-L saved self-mutilation Assessment resolves one formal attack with owned sword and authoritative generic DC', () => {
  const f = fixture('low', 1);
  assert.equal(f.assessment.checkSpec.ruleId, 'generic:self-mutilation');
  assert.equal(f.assessment.checkSpec.difficulty, 12);
  const before = JSON.stringify(f.session);
  const tx = begin(f);
  assert.equal(tx.resolution.checks.length, 1);
  const check = tx.resolution.checks[0];
  assert.equal(check.kind, 'attack');
  assert.equal(check.targetId, f.session.player.id);
  assert.equal(check.skillId, 'skill:sword');
  assert.equal(check.difficulty, 16);
  assert.equal(tx.actionAssessment.checkSpec.ruleId, 'generic:attack');
  assert.ok(['success', 'critical-success', 'partial'].includes(check.outcome));
  const damage = tx.resolution.approvedOps.find(op => op.kind === 'combat.damage');
  assert.ok(damage);
  assert.equal(damage.checkId, check.checkId);
  assert.equal(damage.targetActorId, check.targetId);
  assert.equal(damage.attackerId, check.actorId);
  assert.equal(JSON.stringify(f.session), before, 'Resolution must not persist state');
});

test('TAS-H saved Coral attack uses transient untrained attack and never infers an owned skill', () => {
  const f = fixture('high', 1);
  assert.equal(f.record.action, '不问青红皂白直接攻击Coral');
  assert.equal(f.assessment.checkSpec, undefined);
  assert.ok(f.session.player.skills.length > 1);
  assert.equal(f.session.player.skills.some(skill => skill.id === 'skill:attack'), false);
  const skills = clone(f.session.player.skills);
  const tx = begin(f);
  const check = tx.resolution.checks[0];
  assert.ok(check);
  assert.equal(check.kind, 'attack');
  assert.equal(check.targetId, 'actor:generated:8f9994d66e600f22');
  assert.equal(check.skillId, 'skill:attack');
  assert.equal(check.difficulty, 16);
  assert.equal(check.total - check.roll, 0);
  assert.equal(tx.resolution.semantics.handling, 'checked');
  assert.deepEqual(f.session.player.skills, skills);
  for (let seed = 0; seed < 100; seed += 1) {
    const failed = begin(f, { seed: String(seed) });
    if (['failure', 'critical-failure'].includes(failed.resolution.checks[0].outcome)) {
      assertNoDamage(failed);
      return;
    }
  }
  assert.fail('Deterministic seed family must include a failed attack');
});

test('explicit foreign or unknown skill and contradictory target never receive generic substitution', () => {
  const f = fixture('high', 1);
  f.session.player.skills.push({ id: 'skill:attack', name: 'Attack', modifier: 0 });
  for (const skillId of ['skill:unknown', 'skill:coral-only', '', null, {}, 0, []]) {
    const candidate = clone(f.assessment);
    candidate.checkSpec = { skillId };
    const coral = f.session.actorInstances[0];
    coral.skills = [{ id: 'skill:coral-only', name: 'Coral only', modifier: 99 }];
    const tx = begin(f, { assessment: candidate });
    assert.ok(tx.actionAssessment.missingFacts.some(fact => fact.startsWith('unresolved-authority:')));
    assert.deepEqual(tx.resolution.checks, [], JSON.stringify(skillId));
    assertNoDamage(tx);
  }
  const contradictory = clone(f.assessment);
  contradictory.checkSpec = { targetId: f.session.player.id };
  assert.throws(() => begin(f, { assessment: contradictory }), error => /binding|target/.test(error.code || ''));
  const absent = clone(f.assessment);
  absent.targetRefs = [{ id: 'actor:missing', kind: 'actor' }];
  const tx = begin(f, { assessment: absent });
  assert.deepEqual(tx.resolution.checks, []);
  assertNoDamage(tx);
});

test('known incompatible rules fail closed while proposal labels and proposal DC remain non-authoritative', () => {
  const f = fixture('low', 1);
  const target = f.session.player.id;
  const assessment = clone(f.assessment);
  assessment.checkSpec.ruleId = 'rule:known';
  for (const rule of [
    { id: 'rule:known', kind: 'persuade', targetId: target, skillId: 'skill:sword', difficulty: 8 },
    { id: 'rule:known', kind: 'attack', targetId: f.session.actorInstances[0].instanceId, skillId: 'skill:sword', difficulty: 8 }
  ]) {
    const tx = begin(f, { assessment, resolverContext: { checkRules: { 'rule:known': rule } } });
    assert.deepEqual(tx.resolution.checks, []);
    assertNoDamage(tx);
    assert.ok(tx.resolution.diagnostics.some(entry => entry.code === 'action-check-rule-conflict'));
    assert.ok(tx.resolution.actionScope.forbiddenAuthoritativeOutcomes.includes('damage'));
    const blocked = contract.lintNarrativeDraft(draftResult(tx, [
      { id: 'safe', type: 'narration', text: 'Cyran raises the blade and hesitates.' },
      { id: 'damage', type: 'narration', text: 'Blood spills from a new wound.' }
    ]).draft, tx.plan.narrativeBrief);
    assert.deepEqual(blocked.errors, []);
    assert.deepEqual(blocked.draft.blocks.map(block => block.id), ['safe']);
  }
  for (const difficulty of [1, 999, 'not-a-difficulty', null]) {
    assessment.checkSpec.difficulty = difficulty;
    const rule = { id: 'rule:known', kind: 'attack', targetId: target, skillId: 'skill:sword', difficulty: 18 };
    const known = begin(f, { assessment, resolverContext: { checkRules: { 'rule:known': rule } } });
    assert.equal(known.resolution.checks[0].difficulty, 18);
    assert.equal(known.resolution.checks[0].kind, 'attack', 'AI check kind is only metadata');
    const proposed = begin(f, { assessment, resolverContext: { genericCheckPolicy: { environmentModifier: 2 } } });
    assert.equal(proposed.resolution.checks[0].difficulty, 18);
    assert.equal(proposed.actionAssessment.checkSpec.ruleId, 'generic:attack');
  }
});

test('TAS-L unsupported saved injury is stripped through production acceptance, staging, file save, reload and next-turn continuity', t => {
  const f = fixture('low', 1);
  const assessment = clone(f.assessment);
  assessment.missingFacts = ['No formal injury is authorized in this counterfactual.'];
  const tx = begin(f, { assessment });
  assertNoDamage(tx);
  const safeAttempt = { id: 'safe-attempt', type: 'narration', text: 'Cyran raises the blade and attempts to cut, then hesitates.' };
  const mixed = [
    { id: 'mixed-wound', type: 'narration', text: 'Cyran attempts to cut his arm. Blood spills from a new wound.' },
    { id: 'mixed-body-loss', type: 'narration', text: 'Cyran attempts to sever his arm, then the severed hand falls to the deck.' }
  ];
  const blocks = [safeAttempt, ...mixed, ...clone(f.record.blocks)];
  const unsafe = blocks.filter(block => ['mixed-wound', 'mixed-body-loss', 'block-6', 'block-7', 'block-9'].includes(block.id));
  assert.equal(unsafe.length, 5);
  const result = draftResult(tx, blocks);
  const lint = contract.lintNarrativeDraft(result.draft, tx.plan.narrativeBrief);
  assert.deepEqual(lint.errors, []);
  assert.ok(lint.authorityBlockedCodes.includes('forbidden-outcome-claim-blocked'));
  // Exercise both production entry forms: raw draft and already accepted draft.
  const staged = gm.stageTurnV2(tx, result, facade, f.session);
  const accepted = gm.stageTurnV2(tx, {
    ...result, draft: lint.draft, narrativeDraftAccepted: true,
    authorityBlockedCodes: lint.authorityBlockedCodes
  }, facade, f.session);
  assert.equal(staged.renderedText, accepted.renderedText);
  gm.preflightTurnV2(f.session, staged);
  for (const block of unsafe) {
    assert.equal(staged.renderedText.includes(block.text), false);
    assert.equal(staged.nextSession.narrative.records.at(-1).blocks.some(saved => saved.id === block.id), false);
  }
  assert.doesNotMatch(staged.renderedText, /severed|blood spills|blood pooling|bloodied|shock of the cut/i);
  assert.ok(staged.renderedText.includes(safeAttempt.text));
  assert.ok(staged.renderedText.includes('What in the hell are you doing?'));
  assert.ok(staged.renderedText.includes('Are you out of your mind?!'));
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-hs-authority-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const savePath = path.join(directory, 'session.json');
  fs.writeFileSync(savePath, JSON.stringify(facade.buildSavePayload(staged.nextSession)));
  const restored = facade.normalizeSession(JSON.parse(fs.readFileSync(savePath, 'utf8')).state);
  facade.replaceSession(f.session, restored);
  const record = f.session.narrative.records.at(-1);
  assert.equal(record.text, staged.renderedText);
  assert.doesNotMatch(JSON.stringify(record.blocks), /severed|blood spills|blood pooling|bloodied|shock of the cut/i);
  const next = gm.beginTurnV2(f.session, {
    action: '"What now?"', transactionId: 'tx:hs:continuity', now: '2026-09-10T00:00:00Z'
  }, facade, {});
  const continuity = JSON.stringify(next.plan.narrativeBrief.softNarrativeContinuity);
  assert.ok(continuity.includes('What in the hell are you doing?'));
  assert.doesNotMatch(continuity, /severed|blood spills|blood pooling|bloodied|shock of the cut/i);
  const messages = JSON.stringify(buildMessages(next.plan.narrativeBrief));
  assert.doesNotMatch(messages, /severed|blood spills|blood pooling|bloodied|shock of the cut/i);
});

test('TAS-H real formal Damage permits immediate blood and wound prose without granting body loss, status, death or inventory', () => {
  const f = fixture('high', 2);
  assert.ok(f.audit.ops.some(op => op.kind === 'combat.damage' && op.amount === 15));
  const tx = begin(f);
  assert.ok(tx.resolution.approvedOps.some(op => op.kind === 'combat.damage'));
  const immediate = 'A shallow wound opens. Blood spills from the cut as Cyran flinches.';
  const savedSevering = f.record.blocks.filter(block => /severed|severing/i.test(block.text));
  assert.equal(savedSevering.length, 2);
  const blocks = [
    { id: 'immediate', type: 'narration', text: immediate },
    ...savedSevering,
    { id: 'status', type: 'narration', text: 'Cyran continues to bleed.' },
    { id: 'death', type: 'narration', text: 'Cyran is dead.' },
    { id: 'item', type: 'narration', text: 'Cyran pockets the severed piece.' }
  ];
  const staged = gm.stageTurnV2(tx, draftResult(tx, blocks), facade, f.session);
  assert.equal(staged.renderedText, immediate);
  assert.deepEqual(staged.nextSession.narrative.records.at(-1).blocks.map(block => block.id), ['immediate']);
  assert.equal(staged.appliedOps.some(op => ['status.add', 'actor.despawn', 'fact.assert', 'inventory.adjust'].includes(op.kind)), false);
  assert.deepEqual(staged.nextSession.player.skills, f.session.player.skills);
  assert.deepEqual(staged.nextSession.player.inventory, f.session.player.inventory);
  const damage = staged.appliedOps.find(op => op.kind === 'combat.damage');
  const before = f.session.player.resources.find(resource => resource.resourceRole === 'health' || resource.name === 'Health');
  const after = staged.nextSession.player.resources.find(resource => resource.id === before.id);
  assert.equal(before.current - after.current, damage.amount);
});

test('HS-13 real TAS-H combat evidence keeps exact Runtime damage outside the Narrator provider payload', () => {
  const f = fixture('high', 2);
  assert.match(f.record.text, /Cyran loses fifteen points of health from the self-inflicted wound\./);
  const tx = begin(f);
  const runtimeCombat = tx.plan.narrativeBrief.combat.combatResults[0];
  const runtimeDamage = tx.resolution.approvedOps.find(op => op.kind === 'combat.damage');
  assert.equal(runtimeDamage?.amount, 15);
  assert.equal(runtimeCombat?.appliedDamage, 15);
  assert.deepEqual(runtimeCombat?.health, { resourceId: 'resource:health', before: 99, after: 84, max: 99 });

  const envelope = JSON.parse(buildMessages(tx.plan.narrativeBrief)[1].content);
  const providerCombat = envelope.resolvedResult.combat.combatResults[0];
  assert.equal(providerCombat.harmOccurred, true);
  assert.equal(providerCombat.targetState, 'alive');
  assert.equal(providerCombat.approvedDamage, undefined);
  assert.equal(providerCombat.appliedDamage, undefined);
  assert.equal(providerCombat.health, undefined);
  assert.equal(envelope.resolvedResult.approvedConsequences.find(op => op.kind === 'combat.damage')?.amount, undefined);
  assert.equal(envelope.before.player.resources.some(resource => Object.hasOwn(resource, 'current') || Object.hasOwn(resource, 'max')), false);
  assert.doesNotMatch(JSON.stringify(envelope), /"approvedDamage"\s*:\s*15|"appliedDamage"\s*:\s*15/);
  assert.doesNotMatch(JSON.stringify(envelope), /"health"\s*:\s*\{\s*"before"\s*:\s*99\s*,\s*"after"\s*:\s*84\s*,\s*"max"\s*:\s*99/);
});

test('descriptive action labels cannot select automatic inventory routes or bypass a formal attack restriction', () => {
  const f = fixture('low', 1);
  for (const label of ['punch', 'slash', 'equip', 'use-item', 'steal-item']) {
    const assessment = clone(f.assessment);
    assessment.normalizedIntent.action = label;
    assessment.checkSpec.kind = label;
    const tx = begin(f, { assessment });
    assert.equal(tx.resolution.checks.length, 1);
    assert.equal(tx.resolution.checks[0].kind, 'attack');
    assert.equal(tx.resolution.checks[0].skillId, 'skill:sword');
    assert.equal(tx.resolution.checks[0].targetId, f.session.player.id);
    assert.equal(tx.resolution.approvedOps.some(op => op.kind === 'inventory.adjust'), false);
  }
  f.session.player.statuses.push({ id: 'status:attack-restricted', name: 'Restricted', source: 'rule', data: { forbiddenActions: ['attack'] } });
  const restricted = begin(f);
  assert.deepEqual(restricted.resolution.checks, []);
  assertNoDamage(restricted);
});

test('omitted attack stat preserves caller policy and never persists a synthetic stat after commit/save', () => {
  const f = fixture('high', 1);
  const disallowed = begin(f, { resolverContext: { genericCheckPolicy: { allowUntrained: false } } });
  assert.deepEqual(disallowed.resolution.checks, []);
  assertNoDamage(disallowed);
  const tx = begin(f, { resolverContext: { genericCheckPolicy: { defaultRisk: 'moderate', environmentModifier: 1 } } });
  assert.equal(tx.resolution.checks[0].difficulty, 13);
  const staged = gm.stageTurnV2(tx, draftResult(tx, [
    { id: 'safe', type: 'narration', text: 'Cyran lunges toward Coral; she braces herself.' }
  ]), facade, f.session);
  gm.preflightTurnV2(f.session, staged);
  const saved = facade.normalizeSession(JSON.parse(JSON.stringify(facade.buildSavePayload(staged.nextSession))).state);
  assert.deepEqual(saved.player.skills, f.session.player.skills);
  assert.deepEqual(saved.player.abilities, f.session.player.abilities);
});

test('HS-02 real TAS-H boarders materialize by distinct refs, including identical display labels, without choreography metadata', () => {
  const f = fixture('high', 1);
  assert.equal(f.saved.actorInstances.length, 1);
  const coralId = f.saved.actorInstances[0].instanceId;
  assert.equal(f.saved.actorInstances[0].name, 'Coral');
  assert.equal((f.record.actorProposals || []).length, 0);
  const byId = Object.fromEntries(f.record.blocks.map(block => [block.id, block.text]));
  assert.match(byId.b7, /two Pelican boarders.*One lands between them with an iron pike.*second swings a boarding axe toward Coral/s);
  assert.match(byId.b8, /Coral knocks the axe aside.*kicks the second boarder/s);
  assert.match(byId.b9, /iron pike thrusts forward.*metal tip jams deep into the deck/s);
  assert.ok(f.saved.narrative.records.find(record => record.turn === 2).blocks.some(block => /boarder on the deck.*stuck pike/s.test(block.text)));
  for (const sameLabel of [false, true]) {
    const tx = begin(f);
    const proposals = ['pike', 'axe'].map((weapon, index) => ({
      ref: 'proposal@boarder-' + weapon,
      name: sameLabel ? 'Pelican boarder' : ['Pelican boarder with pike', 'Pelican boarder with boarding axe'][index],
      participantKind: 'individual', sceneParticipant: true
    }));
    const result = draftResult(tx, f.record.blocks);
    result.draft.actorProposals = proposals;
    result.draft.blocks.forEach(block => { delete block.characterActions; });
    assert.equal(Object.hasOwn(result.draft, 'afterScene'), false);
    assert.equal(Object.hasOwn(result.draft, 'sceneChanges'), false);
    assert.ok(result.draft.blocks.every(block => !Object.hasOwn(block, 'characterActions')));
    const staged = gm.stageTurnV2(tx, result, facade, f.session);
    gm.preflightTurnV2(f.session, staged);
    const spawns = staged.appliedOps.filter(op => op.kind === 'actor.spawn');
    assert.equal(spawns.length, 2);
    const ids = spawns.map(op => op.instance.instanceId);
    assert.equal(new Set(ids).size, 2);
    assert.ok(ids.every(id => id !== coralId));
    assert.deepEqual(spawns.map(op => op.instance.data.proposalRef), proposals.map(proposal => proposal.ref));
    const committed = facade.normalizeSession(JSON.parse(JSON.stringify(facade.buildSavePayload(staged.nextSession))).state);
    assert.equal(committed.actorInstances.length, 3);
    for (const [index, id] of ids.entries()) {
      const actor = committed.actorInstances.find(actor => actor.instanceId === id);
      assert.equal(actor.name, proposals[index].name);
      assert.equal(actor.presence, 'present');
      assert.equal(actor.locationId, committed.locationState.currentLocationId);
      assert.equal(actor.areaId, committed.locationState.currentAreaId);
      assert.ok(committed.scene.actorInstanceIds.includes(id));
    }
    assert.ok(committed.scene.actorInstanceIds.includes(coralId));
    assert.equal(committed.actorInstances.find(actor => actor.instanceId === coralId).name, 'Coral');
    assert.deepEqual(committed.narrative.records.at(-1).blocks.map(block => block.text), f.record.blocks.map(block => block.text));
    assert.equal(staged.renderedText, committed.narrative.records.at(-1).text);
    const repeated = gm.stageTurnV2(tx, result, facade, f.session);
    assert.deepEqual(repeated.appliedOps.filter(op => op.kind === 'actor.spawn').map(op => op.instance.instanceId), ids);
  }
});

test('HS-02 collective background and incidental speech remain prose-only with zero automatic Actor creation', () => {
  for (const prose of [
    'Pelican boarders crowd the rail.',
    'A passing sailor murmurs a one-off greeting and goes on with his work.'
  ]) {
    const f = fixture('high', 1);
    const tx = begin(f);
    const result = draftResult(tx, [{ id: 'background', type: 'narration', text: prose }]);
    result.draft.blocks.forEach(block => { delete block.characterActions; });
    const staged = gm.stageTurnV2(tx, result, facade, f.session);
    gm.preflightTurnV2(f.session, staged);
    assert.equal(staged.appliedOps.some(op => op.kind === 'actor.spawn'), false);
    assert.deepEqual(staged.nextSession.actorInstances.map(actor => actor.instanceId), f.session.actorInstances.map(actor => actor.instanceId));
    assert.equal(staged.nextSession.narrative.records.at(-1).text, prose);
  }
});
