(function attach(root, factory) {
  const runtime = factory(typeof module === 'object' && module.exports ? require('./session-v2.js') : root?.TextAdventureSessionV2);
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureMigration = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function migrationFactory(sessionV2) {
  'use strict';
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const text = (value, fallback = '') => String(value ?? '').trim() || fallback;
  const token = value => text(value, 'unknown').normalize('NFKC').toLowerCase().replace(/[^a-z0-9:_-]+/g, '-').replace(/^-|-$/g, '') || 'unknown';
  const bool = value => typeof value === 'boolean' ? value : null;

  function migrateInventory(items) {
    const stacks = new Map();
    list(items).forEach((item, index) => {
      const templateId = text(item?.itemTemplateId || item?.id, `legacy-item-${index + 1}`);
      const quantity = Math.max(0, Number.isInteger(item?.quantity) ? item.quantity : 1);
      if (stacks.has(templateId)) stacks.get(templateId).quantity += quantity;
      else stacks.set(templateId, { stackId: `stack:${token(templateId)}`, itemTemplateId: templateId, name: text(item?.name, templateId), quantity, ...(item?.data && typeof item.data === 'object' ? { data: clone(item.data) } : {}) });
    });
    return [...stacks.values()];
  }

  function migrateObjective(objective, warnings) {
    if (!objective) return [];
    const title = text(objective.title || objective.name || objective.text || objective.current, 'Legacy personal goal');
    const kind = text(objective.type || objective.kind);
    const personal = kind === 'personal-goal' || !kind;
    if (!kind) warnings.push({ code: 'objective-type-defaulted', message: 'Legacy objective type was missing; migrated as a personal goal.' });
    return [{ id: `${personal ? 'personal-goal' : 'quest'}:${token(objective.id || title)}`, templateId: text(objective.templateId || objective.id, `legacy:${token(title)}`), title, status: ['offered', 'active', 'completed', 'failed', 'declined', 'abandoned'].includes(objective.status) ? objective.status : 'active', steps: [], rewardApplied: false, source: 'migration', data: { legacyType: kind || 'personal-goal' } }];
  }

  function compatibilityReport(v1, context, generatedAt) {
    const installed = context.worldRef || {}, saved = v1.world || {}, diagnostics = [];
    const add = (code, severity, message, blocksPlayable) => diagnostics.push({ code, severity, message, sourceRefs: ['$/world'], interpretationStatus: blocksPlayable ? 'unresolved' : 'explicit', blocksPlayable, ...(blocksPlayable ? { interpretationNotes: 'A deterministic compatibility mapping is required.' } : {}) });
    if (installed.id && installed.id !== saved.id) add('world-id-mismatch', 'error', 'Saved and installed world IDs differ.', true);
    if (installed.hash && installed.hash !== saved.hash) add('world-hash-mismatch', 'warning', 'Saved and installed world hashes differ.', !context.compatibilityMap);
    if (installed.version && installed.version !== saved.version) add('world-version-mismatch', 'warning', 'Saved and installed world versions differ.', !context.compatibilityMap);
    const errors = diagnostics.filter(item => item.severity === 'error').length, warnings = diagnostics.filter(item => item.severity === 'warning').length;
    const blocked = diagnostics.some(item => item.blocksPlayable);
    return { contractVersion: 1, worldId: text(saved.id), status: diagnostics.length ? 'needs-review' : 'playable', generatedAt, sourceHash: text(context.sourceHash), summary: { errors, warnings }, diagnostics, checks: [{ id: 'world-identity', status: diagnostics.some(item => item.code === 'world-id-mismatch') ? 'failed' : 'passed', blocksPlayable: true }, { id: 'world-content', status: blocked ? 'failed' : 'passed', blocksPlayable: blocked }] };
  }

  function migrateSessionV1ToV2(input, context = {}) {
    const v1 = clone(input);
    if (v1?.format !== 'tas-session' || v1?.formatVersion !== 1) throw new Error('Expected a Session v1 input.');
    const timestamp = text(context.timestamp), sourceHash = text(context.sourceHash);
    if (!timestamp || !sourceHash) throw new Error('Migration requires explicit timestamp and sourceHash.');
    const warnings = [], conflicts = [], location = v1.currentLocation || {};
    let locationId = text(location.id), areaId = text(location.areaId);
    const bindings = context.compatibilityMap?.locations || {};
    locationId = text(bindings[locationId], locationId); areaId = text(bindings[areaId], areaId);
    if (!areaId || context.knownAreaIds && !context.knownAreaIds.includes(areaId)) conflicts.push({ code: 'unresolved-location-binding', path: '$/currentLocation/areaId', value: areaId, blocksPlayable: true });
    if (text(location.summary)) warnings.push({ code: 'legacy-location-summary', message: 'Legacy summary is retained as evidence and does not override areaId.', value: text(location.summary) });
    const characters = list(v1.scene?.characters);
    const actors = characters.map((character, index) => {
      const templateId = text(character.templateId || character.entityId || character.id, `legacy-actor-${index + 1}`);
      const capabilities = character.capabilities || {};
      return { instanceId: `actor:${token(v1.id)}:${token(templateId)}:${index + 1}`, templateId, name: text(character.name, templateId), ...(text(character.role) ? { role: text(character.role) } : {}), ...(text(character.summary) ? { summary: text(character.summary) } : {}), presence: 'present', locationId, areaId, hardFacts: list(character.hardFacts).map(clone), capabilities: { canMove: bool(capabilities.canMove), canSpeak: bool(capabilities.canSpeak), canRespond: bool(capabilities.canRespond) }, resources: list(character.resources).map(clone), statuses: list(character.statuses).map(clone), relationships: clone(character.relationships || {}), knowledge: list(character.knowledge).map(clone) };
    });
    const actorIds = new Map();
    characters.forEach((character, index) => [character.id, character.entityId, character.templateId].filter(Boolean).forEach(id => actorIds.set(String(id), actors[index].instanceId)));
    const records = list(v1.narrative?.records).map((record, recordIndex) => {
      const migrated = clone(record);
      if (list(record.settlements).length) { migrated.legacySettlements = clone(record.settlements); migrated.notAppliedToState = true; delete migrated.settlements; }
      list(migrated.blocks).forEach((block, blockIndex) => {
        const legacySpeaker = text(block.speakerInstanceId || block.speakerId || block.characterId);
        if (actorIds.has(legacySpeaker)) block.speakerInstanceId = actorIds.get(legacySpeaker);
        const actor = actors.find(item => item.instanceId === block.speakerInstanceId);
        if (block.type === 'dialogue' && actor?.capabilities.canSpeak === false) conflicts.push({ code: 'canon-conflict', recordId: text(record.id, `record-${recordIndex + 1}`), blockId: text(block.id, `block-${blockIndex + 1}`), fact: 'canSpeak=false', blocksPlayable: false });
      });
      return migrated;
    });
    const compatibility = compatibilityReport(v1, context, timestamp);
    conflicts.push(...compatibility.diagnostics.filter(item => item.blocksPlayable).map(item => ({ code: item.code, blocksPlayable: true })));
    const player = clone(v1.player || {}); delete player.items;
    const session = sessionV2.createSessionV2({ sessionId: text(v1.id), timestamp: text(v1.createdAt, timestamp), updatedAt: text(v1.updatedAt, timestamp), revision: Number.isInteger(v1.gm?.revision) ? v1.gm.revision : 0,
      worldRef: { id: text(v1.world?.id), title: text(v1.world?.title), version: text(v1.world?.version), hash: text(v1.world?.hash), sourceLanguage: text(context.sourceLanguage, 'unknown'), narrativeLanguage: text(context.narrativeLanguage, 'zh-CN') }, settings: { uiLanguage: text(context.uiLanguage, 'zh-CN'), narrativeLanguage: text(context.narrativeLanguage, 'zh-CN'), experienceFocus: text(context.experienceFocus, 'balanced'), gameIntensity: text(context.gameIntensity, 'standard') },
      player: { ...player, inventory: migrateInventory(v1.player?.items) }, actorInstances: actors, locationState: { currentLocationId: locationId, currentAreaId: areaId, visitedAreaIds: areaId ? [areaId] : [], discoveredLocationIds: locationId ? [locationId] : [], sessionAreaOverlays: clone(v1.overlays?.session || {}) }, scene: { areaId, actorInstanceIds: actors.map(actor => actor.instanceId), unresolvedEventIds: [] }, quests: migrateObjective(v1.objective, warnings), canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records }, transactions: { lastTransactionId: null, appliedOpIds: [], auditRecords: clone(v1.gm?.records || []) }, migration: { fromVersion: 1, migratedAt: timestamp, sourceHash, warnings, conflicts } });
    const blocked = conflicts.some(item => item.blocksPlayable);
    const report = { sessionId: session.sessionId, fromVersion: 1, toVersion: 2, sourceHash, startedAt: timestamp, completedAt: timestamp, status: blocked ? 'blocked' : warnings.length || conflicts.length ? 'success-with-warnings' : 'success', warnings: clone(warnings), conflicts: clone(conflicts), backupPath: text(context.backupPath, 'pending') };
    return { session, migrationReport: report, compatibilityReport: compatibility };
  }
  return Object.freeze({ migrateSessionV1ToV2 });
});
