(function attachObjectRuntime(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureObjectRuntime = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createObjectRuntime() {
  'use strict';
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const text = value => typeof value === 'string' ? value.trim() : '';
  const encoded = value => encodeURIComponent(String(value));
  const legacyObjectId = (kind, identity, secondaryIdentity) => `object:${kind}:${encoded(identity)}${secondaryIdentity === undefined ? '' : ':' + encoded(secondaryIdentity)}`;
  const reject = (code, op, message) => {
    const error = new Error(message);
    Object.assign(error, { code, opId: op?.opId });
    throw error;
  };
  const currentPlace = session => ({ locationId: session.locationState?.currentLocationId || '', areaId: session.locationState?.currentAreaId || '' });
  const samePlace = (left, right) => left.locationId === right.locationId && (left.areaId || '') === (right.areaId || '');
  function holderRows(session) {
    const rows = [];
    for (const stack of list(session.player?.inventory)) {
      const objectId = text(stack.data?.objectId) || (stack.data?.provenance?.softPropId
        ? legacyObjectId('soft-prop', stack.data.provenance.softPropId) : legacyObjectId('player', stack.stackId));
      rows.push({ objectId, owner: { kind: 'player' }, entry: stack, container: session.player.inventory, key: stack.stackId, holder: 'player' });
    }
    for (const actor of list(session.actorInstances)) for (const [key, entry] of Object.entries(actor.controlledItems || {})) {
      rows.push({ objectId: text(entry.data?.objectId) || legacyObjectId('actor', actor.instanceId, key),
        owner: { kind: 'actor', actorId: actor.instanceId }, entry, container: actor.controlledItems, key, holder: 'actor' });
    }
    for (const entry of list(session.groundItems)) rows.push({ objectId: entry.objectId,
      owner: { kind: 'location', locationId: entry.locationId, areaId: entry.areaId || '' },
      entry, container: session.groundItems, key: entry.objectId, holder: 'location' });
    const held = new Set(rows.map(row => row.objectId));
    for (const prop of list(session.softProps)) {
      const objectId = legacyObjectId('soft-prop', prop.id);
      if (prop.acquisitionTransactionId || held.has(objectId)) continue;
      rows.push({ objectId, owner: { kind: 'location', locationId: prop.locationId, areaId: prop.areaId || '' },
        entry: { name: prop.name, itemTemplateId: `item:soft-prop:${encoded(prop.id)}`, quantity: 1,
          data: { ...(prop.description ? { description: prop.description } : {}), objectId,
            provenance: { ...clone(prop.provenance), softPropId: prop.id } } },
        prop, holder: 'soft-prop' });
    }
    return rows;
  }
  function projectRow(row) {
    return { objectId: row.objectId, ...(row.owner.kind === 'player' ? { stackId: row.entry.stackId } : {}), owner: clone(row.owner), itemTemplateId: row.entry.itemTemplateId || row.entry.itemTypeId || `item:object:${encoded(row.objectId)}`,
      name: row.entry.name || row.entry.itemTypeId || row.objectId, quantity: row.entry.quantity,
      data: { ...clone(row.entry.data || {}), ...(row.entry.description ? { description: row.entry.description } : {}), objectId: row.objectId } };
  }
  function projectObjects(session) { return holderRows(session).map(projectRow); }
  function findObject(session, objectId) {
    const rows = holderRows(session).filter(row => row.objectId === objectId);
    return rows.length === 1 ? projectRow(rows[0]) : null;
  }
  function validateOwner(session, owner, op) {
    if (!owner || !['player', 'actor', 'location'].includes(owner.kind)) reject('object-owner-invalid', op, 'Object owner must be a player, actor or location.');
    if (owner.kind === 'player') {
      if (owner.actorId && owner.actorId !== session.player?.id && owner.actorId !== 'player') reject('object-owner-invalid', op, 'Player owner identity does not match.');
      return { kind: 'player' };
    }
    if (owner.kind === 'actor') {
      const actor = list(session.actorInstances).find(entry => entry.instanceId === owner.actorId);
      if (!actor) reject('object-actor-missing', op, 'Object holder actor does not exist.');
      if (!samePlace(actor, currentPlace(session))) reject('object-owner-unreachable', op, 'Object holder is outside the current place.');
      const corpse = actor.presence === 'dead';
      if (!corpse && (actor.presence !== 'present' || !list(session.scene?.actorInstanceIds).includes(actor.instanceId)
        || session.scene?.actorInteractionModes?.[actor.instanceId] !== 'present')) reject('object-owner-unreachable', op, 'Object holder is not physically accessible.');
      return { kind: 'actor', actorId: actor.instanceId };
    }
    const place = { kind: 'location', locationId: text(owner.locationId), areaId: text(owner.areaId) };
    if (!place.locationId || !samePlace(place, currentPlace(session))) reject('object-owner-unreachable', op, 'Object location is outside the current place.');
    return place;
  }
  const sameOwner = (left, right) => left.kind === right.kind && (left.kind === 'actor' ? left.actorId === right.actorId : left.kind === 'location' ? samePlace(left, right) : true);
  function insertObject(session, object, owner, op) {
    const data = { ...clone(object.data || {}), objectId: object.objectId };
    const itemTemplateId = object.itemTemplateId || `item:object:${encoded(object.objectId)}`;
    if (owner.kind === 'player') {
      const stackId = `stack:object:${encoded(object.objectId)}`;
      if (list(session.player.inventory).some(stack => stack.stackId === stackId)) reject('object-stack-id-conflict', op, 'Destination stack identity already exists.');
      session.player.inventory.push({ stackId, itemTemplateId, name: object.name, quantity: object.quantity, data });
    } else if (owner.kind === 'actor') {
      const actor = session.actorInstances.find(entry => entry.instanceId === owner.actorId);
      actor.controlledItems ||= {};
      const key = `object:${encoded(object.objectId)}`;
      if (actor.controlledItems[key]) reject('object-controlled-id-conflict', op, 'Destination controlled-item identity already exists.');
      actor.controlledItems[key] = { itemTypeId: itemTemplateId, name: object.name, quantity: object.quantity, data,
        ...(data.description ? { description: data.description } : {}) };
    } else {
      session.groundItems ||= [];
      session.groundItems.push({ objectId: object.objectId, stackId: `stack:object:${encoded(object.objectId)}`, itemTemplateId,
        name: object.name, quantity: object.quantity, data, locationId: owner.locationId, areaId: owner.areaId });
    }
  }
  function applyObjectCreate(session, op) {
    const object = op.object || {};
    const owner = validateOwner(session, op.owner, op);
    if (!text(object.objectId) || !text(object.name) || !Number.isInteger(object.quantity) || object.quantity <= 0) reject('object-definition-invalid', op, 'Object creation requires identity, name and positive integer quantity.');
    if (object.data?.unique === true && object.quantity !== 1) reject('object-definition-invalid', op, 'A unique object must have quantity one.');
    if (holderRows(session).some(row => row.objectId === object.objectId)) reject('object-id-conflict', op, 'This object already exists.');
    insertObject(session, { ...clone(object), data: { ...clone(object.data || {}), ...(object.description !== undefined ? { description: object.description } : {}) } }, owner, op);
  }
  function applyObjectUpdate(session, op) {
    const owner = validateOwner(session, op.owner, op);
    const matches = holderRows(session).filter(row => row.objectId === op.objectId);
    if (matches.length !== 1) reject(matches.length ? 'object-identity-ambiguous' : 'object-missing', op, 'Expected exactly one object.');
    const row = matches[0];
    if (!sameOwner(owner, row.owner)) reject('object-source-mismatch', op, 'The expected holder no longer has this object.');
    const { name, description } = op.changes;
    if ((!name && description === undefined) || (name !== undefined && !text(name))) reject('object-update-invalid', op, 'Specify a nonempty name or a description.');
    // A prop row is a projection. Write to the actual holder so subsequent
    // acquisition, transfer and save/reload retain the same object.
    const target = row.prop || row.entry;
    if (name !== undefined) target.name = text(name);
    if (description !== undefined) {
      if (row.prop || row.holder === 'actor' || Object.hasOwn(target, 'description')) target.description = text(description);
      if (!row.prop) target.data = { ...target.data, description: text(description) };
    }
  }
  function applyObjectTransfer(session, op) {
    const from = validateOwner(session, op.from, op);
    const to = validateOwner(session, op.to, op);
    if (sameOwner(from, to)) reject('object-transfer-same-owner', op, 'Object transfer requires a different destination.');
    const matches = holderRows(session).filter(row => row.objectId === op.objectId);
    if (matches.length !== 1) reject(matches.length ? 'object-identity-ambiguous' : 'object-missing', op, 'Object identity must resolve to exactly one actual holder.');
    const row = matches[0];
    if (!sameOwner(row.owner, from)) reject('object-source-mismatch', op, 'Object is no longer held by the stated source.');
    if (!Number.isInteger(op.quantity) || op.quantity <= 0 || op.quantity > row.entry.quantity) reject('object-quantity-invalid', op, 'Transfer quantity exceeds actual possession.');
    const partial = op.quantity < row.entry.quantity;
    if (partial && (row.entry.data?.unique === true || row.entry.data?.fungible === false)) reject('object-not-divisible', op, 'This unique object cannot be split.');
    if (partial && !text(op.opId)) reject('object-split-id-missing', op, 'A split requires a stable operation identity.');
    const object = projectRow(row);
    object.quantity = op.quantity;
    if (partial) {
      object.objectId = legacyObjectId('split', op.objectId, op.opId);
      object.data = { ...object.data, objectId: object.objectId, originObjectId: row.entry.data?.originObjectId || op.objectId };
      if (holderRows(session).some(entry => entry.objectId === object.objectId)) reject('object-id-conflict', op, 'This split object already exists.');
    }
    insertObject(session, object, to, op);
    if (row.holder === 'soft-prop') row.prop.acquisitionTransactionId = op.opId;
    else if (partial) {
      row.entry.quantity -= op.quantity;
      row.entry.data = { ...clone(row.entry.data || {}), objectId: op.objectId };
    } else if (row.holder === 'actor') delete row.container[row.key];
    else {
      const index = row.container.indexOf(row.entry);
      row.container.splice(index, 1);
      if (row.holder === 'player') session.player.equipment = list(session.player.equipment).filter(entry => entry.stackId !== row.entry.stackId);
    }
  }
  return Object.freeze({ legacyObjectId, findObject, projectObjects, applyObjectCreate, applyObjectUpdate, applyObjectTransfer });
});
