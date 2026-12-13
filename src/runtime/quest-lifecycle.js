(function attachQuestLifecycle(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./state-reducer.js') : root?.TextAdventureStateReducer,
    typeof module === 'object' && module.exports ? require('./state-ops.js') : root?.TextAdventureStateOps,
    typeof module === 'object' && module.exports ? require('./session-v2.js') : root?.TextAdventureSessionV2,
    typeof module === 'object' && module.exports
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureQuestLifecycle = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createQuestLifecycle(stateReducer, stateOps, sessionV2, commonJs) {
  'use strict';

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort((left, right) => left.localeCompare(right, 'en')).map(key => [key, canonical(value[key])]))
    : value;
  const same = (left, right) => JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
  const fail = (session, code, message) => ({ ok: false, session: clone(session), code, errors: [{ code, message }], settlements: [] });
  const questById = (session, questId) => session?.quests?.find(quest => quest.id === questId) || null;
  const commandEvidence = commandId => `command:${commandId}`;
  const ready = commonJs ? Promise.resolve() : Promise.all([
    fetch('/schemas/runtime-v2/session-v2.schema.json').then(response => {
      if (!response.ok) throw new Error(`Session v2 schema failed to load: ${response.status}.`);
      return response.json();
    }),
    fetch('/schemas/runtime-v2/state-op.schema.json').then(response => {
      if (!response.ok) throw new Error(`StateOp schema failed to load: ${response.status}.`);
      return response.json();
    })
  ]).then(([sessionSchema, opSchema]) => {
    sessionV2.installSessionV2Schema(sessionSchema);
    stateOps.installStateOpSchemas(opSchema, sessionSchema);
  });

  function questProjection(session, questId) {
    const quest = questById(session, questId);
    if (!quest) return null;
    const steps = Array.isArray(quest.steps) ? quest.steps : [];
    const current = steps.find(step => step.id === quest.currentStepId && step.status === 'active') || null;
    const currentObjective = quest.status === 'active'
      ? current?.title || String(quest.mainObjective || '').trim() : '';
    const initialDescription = String(quest.data?.questStatement || quest.mainObjective || '').trim();
    const visibleSteps = steps.filter(step => step.status === 'completed' || (quest.status === 'active' && step.id === current?.id));
    const outcome = quest.data?.outcome ? clone(quest.data.outcome) : null;
    const journal = quest.status === 'completed' && quest.data?.journal ? clone(quest.data.journal) : null;
    return Object.freeze({
      id: quest.id, title: quest.title, status: quest.status, initialDescription, currentObjective,
      details: Object.freeze({ initialDescription, currentObjective, steps: clone(visibleSteps),
        ...(outcome ? { outcome } : {}), ...(journal ? { journal } : {}) }),
      rewardApplied: quest.rewardApplied
    });
  }

  function questUpdate(transactionId, commandId, questId, reason, fields) {
    return {
      opId: `${transactionId}:quest`, kind: 'quest.update', source: 'system', reason,
      evidenceRefs: [commandEvidence(commandId)], questId, ...fields
    };
  }

  function planQuestCommand(session, command) {
    const quest = questById(session, command.questId);
    if (!quest) return { error: ['unknown-quest', `Unknown quest ${command.questId}.`] };
    const stepIds = new Set(quest.steps.map(step => step.id));
    if (stepIds.size !== quest.steps.length) return { error: ['duplicate-quest-step', `Quest ${quest.id} contains duplicate step IDs.`] };
    const currentIndex = quest.steps.findIndex(step => step.id === quest.currentStepId);
    const evidence = commandEvidence(command.commandId);
    let op;
    let settlement;
    if (command.kind === 'accept') {
      if (quest.status !== 'offered') return { error: ['quest-not-offered', `Quest ${quest.id} is not awaiting acceptance.`] };
      const mainObjective = String(quest.mainObjective || '').trim();
      if (!quest.steps.length && !mainObjective) return { error: ['quest-no-actionable-objective', `Quest ${quest.id} has no actionable objective.`] };
      const fields = quest.steps.length
        ? { status: 'active', currentStepId: quest.steps[0].id, tracked: true }
        : { status: 'active', tracked: true };
      op = questUpdate(command.transactionId, command.commandId, quest.id, 'The player explicitly accepted the offered quest.', fields);
      settlement = { kind: 'quest-accepted', questId: quest.id, title: quest.title, objective: quest.steps[0]?.title || mainObjective };
    } else if (command.kind === 'decline') {
      if (quest.status !== 'offered') return { error: ['quest-not-offered', `Quest ${quest.id} is not awaiting a response.`] };
      op = questUpdate(command.transactionId, command.commandId, quest.id, 'The player explicitly declined the offered quest.', { status: 'declined' });
      settlement = { kind: 'quest-declined', questId: quest.id, title: quest.title };
    } else if (command.kind === 'progress') {
      if (quest.status !== 'active' || currentIndex < 0) return { error: ['quest-not-active', `Quest ${quest.id} has no active objective.`] };
      const next = quest.steps[currentIndex + 1];
      if (!next) return { error: ['quest-ready-for-completion', `Quest ${quest.id} has no later objective; use complete after validated evidence.`] };
      op = questUpdate(command.transactionId, command.commandId, quest.id, 'Validated evidence completed the current objective.', {
        currentStepId: next.id, completedStepIds: [quest.currentStepId]
      });
      settlement = { kind: 'quest-updated', questId: quest.id, title: quest.title, objective: next.title };
    } else if (command.kind === 'complete') {
      if (quest.status !== 'active') return { error: ['quest-not-active', `Quest ${quest.id} cannot be completed from ${quest.status}.`] };
      op = questUpdate(command.transactionId, command.commandId, quest.id, 'Validated final evidence closed the quest.', {
        status: 'completed', ...(Array.isArray(command.completedStepIds) ? { completedStepIds: clone(command.completedStepIds) } : {}),
        ...(Array.isArray(command.skippedStepIds) ? { skippedStepIds: clone(command.skippedStepIds) } : {}),
        ...(command.outcome ? { outcome: clone(command.outcome) } : {}),
        ...(command.journal ? { journal: clone(command.journal) } : {})
      });
      const rewardOps = clone(command.rewardOps || []);
      if (rewardOps.some(reward => reward.kind === 'relationship.adjust')) return { error: ['relationship-reward-out-of-scope', 'Quest completion cannot hide a relationship adjustment in Task 12A.'] };
      if (rewardOps.some(reward => !Array.isArray(reward.evidenceRefs) || !reward.evidenceRefs.includes(evidence))) {
        return { error: ['reward-evidence-mismatch', 'Every quest reward op must reference the explicit command evidence.'] };
      }
      op.rewardApplied = rewardOps.length > 0;
      settlement = { kind: 'quest-completed', questId: quest.id, title: quest.title, rewardOpIds: rewardOps.map(reward => reward.opId) };
      return { ops: [op, ...rewardOps], settlement };
    } else if (command.kind === 'fail') {
      if (quest.status !== 'active') return { error: ['quest-not-active', `Quest ${quest.id} cannot fail from ${quest.status}.`] };
      op = questUpdate(command.transactionId, command.commandId, quest.id, 'Validated failure evidence ended the quest.', { status: 'failed' });
      settlement = { kind: 'quest-failed', questId: quest.id, title: quest.title };
    } else if (command.kind === 'abandon') {
      if (quest.status !== 'active') return { error: ['quest-not-active', `Quest ${quest.id} cannot be abandoned from ${quest.status}.`] };
      op = questUpdate(command.transactionId, command.commandId, quest.id, 'The player explicitly abandoned the active quest.', { status: 'abandoned', tracked: false });
      settlement = { kind: 'quest-abandoned', questId: quest.id, title: quest.title };
    } else if (command.kind === 'untrack') {
      if (quest.status !== 'active' || quest.tracked === false) return { error: ['quest-not-tracked', `Quest ${quest.id} is not the tracked active quest.`] };
      op = questUpdate(command.transactionId, command.commandId, quest.id, 'The player cleared this quest from the active objective shortcut.', { tracked: false });
      settlement = { kind: 'quest-untracked', questId: quest.id, title: quest.title };
    } else if (command.kind === 'track') {
      if (quest.status !== 'active' || quest.tracked === true) return { error: ['quest-not-trackable', `Quest ${quest.id} cannot be activated for tracking.`] };
      const otherTracked = (session.quests || []).filter(candidate => candidate.id !== quest.id && candidate.status === 'active' && candidate.tracked !== false);
      const otherOps = otherTracked.map((candidate, index) => ({
        ...questUpdate(command.transactionId, command.commandId, candidate.id, 'Another active quest was selected for the objective shortcut.', { tracked: false }),
        opId: `${command.transactionId}:quest-untrack:${index}`
      }));
      op = questUpdate(command.transactionId, command.commandId, quest.id, 'The player selected this quest for the active objective shortcut.', { tracked: true });
      settlement = { kind: 'quest-tracked', questId: quest.id, title: quest.title };
      return { ops: [...otherOps, op], settlement };
    } else {
      return { error: ['unsupported-quest-command', `Unsupported quest command ${command.kind}.`] };
    }
    return { ops: [op], settlement };
  }

  function planQuestTerminalProgression(session, request = {}) {
    const transactionId = String(request.transactionId || '').trim();
    const questId = String(request.questId || '').trim();
    const questTemplateId = String(request.questTemplateId || '').trim();
    const evidenceRefs = [...new Set((Array.isArray(request.evidenceRefs) ? request.evidenceRefs : []).map(value => String(value || '').trim()).filter(Boolean))];
    if (!transactionId || !questTemplateId || !evidenceRefs.length) {
      return { ok: false, code: 'invalid-terminal-progression', ops: [], diagnostics: [{ code: 'invalid-terminal-progression', message: 'transactionId, exact questTemplateId, and evidenceRefs are required.' }] };
    }
    const exact = (session?.quests || []).filter(quest => quest.templateId === questTemplateId && (!questId || quest.id === questId));
    if (exact.length !== 1) {
      const code = exact.length ? 'ambiguous-quest-instance' : 'unknown-quest-template-instance';
      return { ok: true, code, ops: [], diagnostics: [{ code, message: `Terminal progression requires one exact Quest instance for ${questTemplateId}.` }] };
    }
    const quest = exact[0];
    if (quest.status !== 'active') {
      const code = quest.status === 'offered' ? 'quest-offered-not-accepted' : 'quest-terminal-no-op';
      return { ok: true, code, ops: [], diagnostics: [{ code, message: `Quest ${quest.id} remains ${quest.status}.` }] };
    }
    const stepIds = quest.steps.map(step => step.id);
    if (new Set(stepIds).size !== stepIds.length) {
      return { ok: false, code: 'duplicate-quest-step', ops: [], diagnostics: [{ code: 'duplicate-quest-step', message: `Quest ${quest.id} contains duplicate step IDs.` }] };
    }
    const completedStepIds = clone(request.completedStepIds || []);
    const skippedStepIds = clone(request.skippedStepIds || []);
    const allowedStepIds = new Set([...stepIds, ...(request.currentObjective?.id ? [request.currentObjective.id] : [])]);
    if (![completedStepIds, skippedStepIds].every(ids => Array.isArray(ids) && new Set(ids).size === ids.length && ids.every(id => allowedStepIds.has(id)))
      || completedStepIds.some(id => skippedStepIds.includes(id))) {
      return { ok: false, code: 'invalid-quest-step-result', ops: [], diagnostics: [{ code: 'invalid-quest-step-result', message: 'Quest step results must identify distinct known steps.' }] };
    }
    const completionOp = {
      opId: `${transactionId}:quest-terminal:${quest.id}`,
      kind: 'quest.update',
      source: 'system',
      reason: 'Exact formal terminal progression evidence completed the active quest.',
      evidenceRefs,
      questId: quest.id,
      status: 'completed',
      ...(completedStepIds.length ? { completedStepIds } : {}),
      ...(skippedStepIds.length ? { skippedStepIds } : {}),
      ...(request.currentObjective ? { currentObjective: clone(request.currentObjective) } : {}),
      ...(request.outcome ? { outcome: clone(request.outcome) } : {}),
      ...(request.journal ? { journal: clone(request.journal) } : {})
    };
    const rewardOps = clone(request.rewardOps || []);
    if (!Array.isArray(rewardOps)) return { ok: false, code: 'invalid-reward-ops', ops: [], diagnostics: [{ code: 'invalid-reward-ops', message: 'Quest reward ops must be an array.' }] };
    if (rewardOps.some(reward => reward.kind === 'relationship.adjust')) {
      return { ok: false, code: 'relationship-reward-out-of-scope', ops: [], diagnostics: [{ code: 'relationship-reward-out-of-scope', message: 'Quest completion cannot introduce unsupported relationship rewards.' }] };
    }
    if (rewardOps.some(reward => !Array.isArray(reward.evidenceRefs) || !evidenceRefs.some(ref => reward.evidenceRefs.includes(ref)))) {
      return { ok: false, code: 'reward-evidence-mismatch', ops: [], diagnostics: [{ code: 'reward-evidence-mismatch', message: 'Every Quest reward op must reference terminal progression evidence.' }] };
    }
    return {
      ok: true,
      code: 'planned',
      ops: [{ ...completionOp, rewardApplied: rewardOps.length > 0 }, ...rewardOps],
      diagnostics: [],
      settlement: { kind: 'quest-completed', questId: quest.id, title: quest.title, rewardOpIds: rewardOps.map(reward => reward.opId) }
    };
  }

  function executeQuestCommand(session, command = {}) {
    for (const key of ['transactionId', 'commandId', 'questId', 'kind', 'timestamp']) {
      if (typeof command[key] !== 'string' || !command[key].trim()) return fail(session, 'invalid-command', `${key} is required.`);
    }
    const commandExpectations = {
      accept: { status: 'active', tracked: true }, decline: { status: 'declined' }, complete: { status: 'completed' },
      fail: { status: 'failed' }, abandon: { status: 'abandoned', tracked: false }, progress: {}, untrack: { tracked: false }, track: { tracked: true }
    };
    if (!Object.hasOwn(commandExpectations, command.kind)) return fail(session, 'unsupported-quest-command', `Unsupported quest command ${command.kind}.`);
    const evidence = commandEvidence(command.commandId);
    const reusedCommand = session?.transactions?.auditRecords?.find(record => record.transactionId !== command.transactionId
      && record.ops?.some(op => op.evidenceRefs?.includes(evidence)));
    if (reusedCommand) return fail(session, 'command-id-reused', `Command ${command.commandId} was already committed by ${reusedCommand.transactionId}.`);
    const prior = session?.transactions?.auditRecords?.find(record => record.transactionId === command.transactionId);
    if (prior) {
      const priorQuestOp = prior.ops?.find(op => op.kind === 'quest.update' && op.questId === command.questId);
      const expected = commandExpectations[command.kind];
      const priorRewards = stateOps.sortStateOps((prior.ops || []).filter(op => op.kind !== 'quest.update'));
      const requestedRewards = stateOps.sortStateOps(command.kind === 'complete' ? clone(command.rewardOps || []) : []);
      if (!priorQuestOp || !priorQuestOp.evidenceRefs?.includes(evidence)
        || priorQuestOp.status !== expected.status || priorQuestOp.tracked !== expected.tracked || !same(priorRewards, requestedRewards)
        || command.kind === 'complete' && ['completedStepIds', 'skippedStepIds', 'outcome', 'journal'].some(key => !same(priorQuestOp[key], command[key]))) {
        return fail(session, 'transaction-id-conflict', `Transaction ${command.transactionId} was already used for a different quest command.`);
      }
      const duplicate = stateReducer.applyStateOps(session, prior.ops || [], { transactionId: command.transactionId, timestamp: command.timestamp });
      return { ...duplicate, code: duplicate.ok ? 'duplicate-command' : duplicate.errors?.[0]?.code, settlements: [] };
    }
    const built = planQuestCommand(session, command);
    if (built.error) return fail(session, built.error[0], built.error[1]);
    const validation = stateOps.validateStateOpBatch(built.ops);
    if (!validation.ok) return { ok: false, session: clone(session), code: 'invalid-command-ops', errors: validation.errors, settlements: [] };
    const result = stateReducer.applyStateOps(session, built.ops, { transactionId: command.transactionId, timestamp: command.timestamp });
    return {
      ...result,
      code: result.ok ? 'applied' : result.errors?.[0]?.code,
      settlements: result.ok && result.appliedOps.length ? [{ ...clone(built.settlement), ...(built.settlement.rewardOpIds ? { rewardOpIds: built.settlement.rewardOpIds.filter(id => result.appliedOps.some(op => op.opId === id)) } : {}) }] : [],
      projection: result.ok ? questProjection(result.session, command.questId) : questProjection(session, command.questId)
    };
  }

  return Object.freeze({ executeQuestCommand, planQuestCommand, planQuestTerminalProgression, questProjection, ready });
});
