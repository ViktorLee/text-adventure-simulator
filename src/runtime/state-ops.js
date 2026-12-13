(function attachStateOps(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./contract-runtime.js') : root?.TextAdventureContracts,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/state-op.schema.json') : root?.TextAdventureRuntimeSchemas?.stateOp,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/session-v2.schema.json') : root?.TextAdventureRuntimeSchemas?.sessionV2,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/scene-event.schema.json') : root?.TextAdventureRuntimeSchemas?.sceneEvent,
    typeof module === 'object' && module.exports ? require('./relationship-runtime.js') : root?.TextAdventureRelationships
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureStateOps = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createStateOpsRuntime(contracts, initialSchema, initialSessionSchema, initialSceneEventSchema, relationships) {
  'use strict';

  let schema = initialSchema || null;
  let sessionSchema = initialSessionSchema || null;
  let sceneEventSchema = initialSceneEventSchema || null;
  const KIND_ORDER = Object.freeze([
    'location.create', 'actor.spawn', 'actor.update', 'actor.recruitability', 'actor.learn', 'actor.stay', 'encounter.start', 'ability.use', 'resource.adjust', 'combat.damage', 'inventory.grant', 'inventory.adjust', 'controlled-item.transfer', 'object.create', 'object.update', 'object.transfer', 'status.add', 'status.remove',
    'actor.move', 'player.move', 'player.modify', 'quest.create', 'quest.update', 'relationship.adjust',
    'fact.assert', 'fact.retract', 'fact.inform', 'time.advance', 'actor.despawn', 'scene.set', 'scene-event.start', 'scene-event.progress', 'scene-event.complete', 'trigger.commit', 'trigger.story.consume',
    'settings.update', 'party.leave', 'party.join', 'equipment.unequip', 'equipment.equip', 'encounter.advance', 'encounter.end'
  ]);
  const order = new Map(KIND_ORDER.map((kind, index) => [kind, index]));
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const error = (code, path, message) => ({ code, path, keyword: 'semantic', message, schemaPath: '#' });

  function validateStateOp(op) {
    if (!contracts?.validateSchema || !schema || !sessionSchema) return { ok: false, errors: [error('validator-unavailable', '$', 'StateOp validator is unavailable.')] };
    return contracts.validateSchema(schema, op, { schemas: { 'state-op.schema.json': schema, 'session-v2.schema.json': sessionSchema, 'scene-event.schema.json': sceneEventSchema } });
  }

  function validateStateOpBatch(ops) {
    if (!Array.isArray(ops)) return { ok: false, errors: [error('invalid-batch', '$', 'StateOp batch must be an array.')] };
    const errors = [];
    const seen = new Set();
    ops.forEach((op, index) => {
      const validation = validateStateOp(op);
      errors.push(...validation.errors.map(entry => ({ ...entry, path: `$/${index}${entry.path === '$' ? '' : entry.path.slice(1)}` })));
      if ((op?.kind === 'resource.adjust' || op?.kind === 'relationship.adjust') && Object.is(op.delta, 0)) errors.push(error('zero-delta', `$/${index}/delta`, `${op.kind} delta must change state.`));
      if (op?.kind === 'relationship.adjust') errors.push(...relationships.validateAdjustment(op).errors.map(entry => error(entry.code, `$/${index}${entry.path}`, entry.message)));
      if (typeof op?.opId === 'string' && seen.has(op.opId)) errors.push(error('duplicate-op-id', `$/${index}/opId`, `Duplicate opId ${op.opId}.`));
      seen.add(op?.opId);
    });
    return { ok: errors.length === 0, errors };
  }

  function sortStateOps(ops) {
    const timingRank = op => op.timing === 'end-of-turn' ? 1 : 0;
    return clone(ops).sort((left, right) => timingRank(left) - timingRank(right)
      || (left.actionOrder ?? 0) - (right.actionOrder ?? 0)
      || (order.get(left.kind) ?? 999) - (order.get(right.kind) ?? 999)
      || String(left.opId).localeCompare(String(right.opId), 'en'));
  }

  function installStateOpSchemas(nextSchema, nextSessionSchema, nextSceneEventSchema = sceneEventSchema) {
    schema = clone(nextSchema);
    sessionSchema = clone(nextSessionSchema);
    sceneEventSchema = clone(nextSceneEventSchema);
  }

  function validateRelationshipAdjustment(op, currentValue) {
    return relationships.validateAdjustment(op, currentValue);
  }

  return Object.freeze({ KIND_ORDER, validateStateOp, validateStateOpBatch, validateRelationshipAdjustment, sortStateOps, installStateOpSchemas });
});
