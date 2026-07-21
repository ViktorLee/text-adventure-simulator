(function attachRelationshipRuntime(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureRelationships = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createRelationshipRuntime() {
  'use strict';

  const DIMENSIONS = Object.freeze({
    trust: Object.freeze({ min: -100, max: 100, labelKey: 'relationship.trust' }),
    respect: Object.freeze({ min: -100, max: 100, labelKey: 'relationship.respect' }),
    affection: Object.freeze({ min: -100, max: 100, labelKey: 'relationship.affection' })
  });
  const RECORD_ONLY_EVENTS = Object.freeze(new Set([
    'quest.accepted', 'quest.declined',
    'intimacy.accepted', 'intimacy.declined', 'intimacy.stopped', 'intimacy.withdrawn'
  ]));
  const list = value => Array.isArray(value) ? value : [];

  function parseKey(key) {
    const separator = String(key).lastIndexOf(':');
    if (separator < 1 || separator === String(key).length - 1) return null;
    return { toActorId: String(key).slice(0, separator), dimension: String(key).slice(separator + 1) };
  }

  function validateAdjustment(op, currentValue) {
    const errors = [];
    const policy = DIMENSIONS[op?.dimension];
    if (!policy) errors.push({ code: 'unsupported-relationship-dimension', path: '/dimension', message: `Unsupported relationship dimension ${op?.dimension}.` });
    if (!Number.isInteger(op?.delta)) errors.push({ code: 'non-integer-relationship-delta', path: '/delta', message: 'Relationship adjustments must use integer deltas.' });
    if (op?.source !== 'migration' && !list(op?.evidenceRefs).length) errors.push({ code: 'missing-relationship-evidence', path: '/evidenceRefs', message: 'Relationship adjustments require evidence unless they are migration records.' });
    if (policy && Number.isFinite(currentValue)) {
      const next = currentValue + op.delta;
      if (next < policy.min || next > policy.max) errors.push({ code: 'relationship-out-of-range', path: '/delta', message: `${op.dimension} must remain between ${policy.min} and ${policy.max}.` });
    }
    return { ok: errors.length === 0, errors };
  }

  function sourcesFor(session, fromActorId, toActorId, dimension) {
    return list(session?.transactions?.auditRecords).flatMap(record => list(record?.ops)
      .filter(op => op?.kind === 'relationship.adjust' && op.fromActorId === fromActorId && op.toActorId === toActorId && op.dimension === dimension)
      .map(op => ({
        opId: op.opId, source: op.source, reason: op.reason, evidenceRefs: [...op.evidenceRefs],
        transactionId: record.transactionId, timestamp: record.timestamp
      })));
  }

  function projectInternal(session) {
    return list(session?.actorInstances).flatMap(actor => Object.entries(actor.relationships || {}).map(([key, value]) => {
      const parsed = parseKey(key);
      if (!parsed || typeof value !== 'number') return null;
      return {
        fromActorId: actor.instanceId, toActorId: parsed.toActorId, dimension: parsed.dimension,
        value, knownDimension: Boolean(DIMENSIONS[parsed.dimension]),
        sources: sourcesFor(session, actor.instanceId, parsed.toActorId, parsed.dimension)
      };
    }).filter(Boolean));
  }

  function projectForPlayer(session) {
    const playerId = session?.player?.id || 'player';
    const actors = new Map(list(session?.actorInstances).map(actor => [actor.instanceId, actor]));
    return projectInternal(session).filter(entry => {
      const owner = actors.get(entry.fromActorId);
      const visibility = list(owner?.data?.relationshipVisibility);
      const key = `${entry.toActorId}:${entry.dimension}`;
      return entry.knownDimension && (entry.toActorId === playerId || entry.toActorId === 'player') && visibility.includes(key);
    }).map(entry => ({
      actorId: entry.fromActorId,
      actorName: actors.get(entry.fromActorId)?.name || entry.fromActorId,
      dimension: entry.dimension,
      labelKey: DIMENSIONS[entry.dimension].labelKey,
      value: entry.value
    }));
  }

  function classifyEvent(kind) {
    return RECORD_ONLY_EVENTS.has(kind) ? 'record-only' : 'explicit-adjustment-required';
  }

  return Object.freeze({ DIMENSIONS, classifyEvent, projectForPlayer, projectInternal, validateAdjustment });
});
