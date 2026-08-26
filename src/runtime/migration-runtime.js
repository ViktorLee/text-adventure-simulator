(function attach(root, factory) {
  const runtime = factory(typeof module === 'object' && module.exports ? require('./session-v2.js') : root?.TextAdventureSessionV2);
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureMigration = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function migrationFactory(sessionV2) {
  'use strict';
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const text = (value, fallback = '') => String(value ?? '').trim() || fallback;
  const token = value => [...text(value, 'unknown')].map(character => character.codePointAt(0).toString(16).padStart(6, '0')).join('-');
  const bool = value => typeof value === 'boolean' ? value : null;

  function migrateInventory(items, warnings) {
    const stacks = new Map();
    list(items).forEach((item, index) => {
      const templateId = text(item?.itemTemplateId || item?.id, `legacy-item-${index + 1}`);
      const quantity = Math.max(0, Number.isInteger(item?.quantity) ? item.quantity : 1);
      const legacy = clone(item);
      if (stacks.has(templateId)) {
        const stack = stacks.get(templateId);
        stack.quantity += quantity;
        stack.data.legacyVariants.push(legacy);
        const prior = JSON.stringify({ ...stack.data.legacyVariants[0], quantity: undefined });
        const current = JSON.stringify({ ...legacy, quantity: undefined });
        if (prior !== current) warnings.push({ code: 'inventory-stack-data-conflict', message: `Legacy item variants for ${templateId} differ and were all preserved.`, itemTemplateId: templateId });
      } else {
        stacks.set(templateId, { stackId: `stack:${token(templateId)}`, itemTemplateId: templateId, name: text(item?.name, templateId), quantity, data: { legacyVariants: [legacy] } });
      }
    });
    return [...stacks.values()];
  }

  function migrateObjective(objective, warnings) {
    if (!objective) return [];
    const title = text(objective.title || objective.name || objective.text || objective.current, 'Legacy personal goal');
    const kind = text(objective.type || objective.kind);
    const personal = kind === 'personal-goal' || !kind;
    if (!kind) warnings.push({ code: 'objective-type-defaulted', message: 'Legacy objective type was missing; migrated as a personal goal.' });
    return [{ id: `${personal ? 'personal-goal' : 'quest'}:${token(objective.id || title)}`, templateId: text(objective.templateId || objective.id, `legacy:${token(title)}`), title, status: ['offered', 'active', 'completed', 'failed', 'declined', 'abandoned'].includes(objective.status) ? objective.status : 'active', steps: [], rewardApplied: false, source: 'migration', data: { legacyType: kind || 'personal-goal', legacy: clone(objective) } }];
  }

  function compatibilityReport(v1, context, generatedAt) {
    const installed = context.worldRef || {}, saved = v1.world || {}, diagnostics = [];
    const add = (code, severity, message, blocksPlayable) => diagnostics.push({ code, severity, message, sourceRefs: ['$/world'], interpretationStatus: blocksPlayable ? 'unresolved' : 'explicit', blocksPlayable, ...(blocksPlayable ? { interpretationNotes: 'A deterministic compatibility mapping is required.' } : {}) });
    if (installed.id && installed.id !== saved.id) add('world-id-mismatch', 'error', 'Saved and installed world IDs differ.', true);
    const worldMapping = context.compatibilityMap?.world || {};
    const hashMapped = worldMapping[saved.hash] === installed.hash;
    const versionMapped = context.compatibilityMap?.worldVersion?.[saved.version] === installed.version;
    if (installed.hash && installed.hash !== saved.hash) add('world-hash-mismatch', 'warning', 'Saved and installed world hashes differ.', !hashMapped);
    if (installed.version && installed.version !== saved.version) add('world-version-mismatch', 'warning', 'Saved and installed world versions differ.', !versionMapped);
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
    const locationBindings = context.compatibilityMap?.locationIds || {};
    const areaBindings = context.compatibilityMap?.areaIds || {};
    locationId = text(locationBindings[locationId], locationId); areaId = text(areaBindings[areaId], areaId);
    if (!areaId || context.knownAreaIds && !context.knownAreaIds.includes(areaId)) conflicts.push({ code: 'unresolved-location-binding', path: '$/currentLocation/areaId', value: areaId, blocksPlayable: true });
    else if (!context.knownAreaIds) warnings.push({ code: 'location-binding-unverified', message: 'No knownAreaIds context was supplied; the stable areaId was preserved without claiming resolution.', areaId });
    if (text(location.summary)) warnings.push({ code: 'legacy-location-summary', message: 'Legacy summary is retained as evidence; summary reconstruction is deferred until template context is supplied.', value: text(location.summary), reconstructed: false });
    const characters = list(v1.scene?.characters);
    const identityCounts = new Map();
    const actors = characters.map((character, index) => {
      const templateId = text(character.templateId || character.entityId || character.id, `legacy-actor-${index + 1}`);
      const sourceIdentity = text(character.id || character.entityId || `${templateId}|${text(character.name, templateId)}`, templateId);
      const occurrence = (identityCounts.get(sourceIdentity) || 0) + 1;
      identityCounts.set(sourceIdentity, occurrence);
      if (occurrence > 1) conflicts.push({ code: 'actor-instance-identity-ambiguous', message: `Multiple committed actors share legacy identity ${sourceIdentity}; occurrence was preserved for recovery.`, sourceIdentity, occurrence, blocksPlayable: true });
      const capabilities = character.capabilities || {};
      return {
        instanceId: `actor:${token(v1.id)}:${token(sourceIdentity)}:${occurrence}`,
        templateId,
        name: text(character.name, templateId),
        ...(text(character.role) ? { role: text(character.role) } : {}),
        ...(text(character.summary) ? { summary: text(character.summary) } : {}),
        presence: 'present',
        locationId,
        areaId,
        hardFacts: list(character.hardFacts).map(clone),
        capabilities: { canMove: bool(capabilities.canMove), canSpeak: bool(capabilities.canSpeak), canRespond: bool(capabilities.canRespond) },
        resources: list(character.resources).map(clone),
        ...(character.attributes === undefined ? {} : { attributes: list(character.attributes).map(clone) }),
        ...(character.skills === undefined ? {} : { skills: list(character.skills).map(clone) }),
        ...(character.abilities === undefined ? {} : { abilities: list(character.abilities).map(clone) }),
        statuses: list(character.statuses).map(clone),
        relationships: clone(character.relationships || {}),
        knowledge: list(character.knowledge).map(clone),
        data: { legacy: clone(character) }
      };
    });
    const actorIds = new Map();
    characters.forEach((character, index) => [character.id, character.entityId, character.templateId].filter(Boolean).forEach(id => actorIds.set(String(id), actors[index].instanceId)));
    const records = list(v1.narrative?.records).map((record, recordIndex) => {
      const migrated = clone(record);
      const recordSettlementKeys = Object.keys(record || {}).filter(key => /settlement/i.test(key));
      const blockHasSettlement = list(record?.blocks).some(block => Object.keys(block || {}).some(key => /settlement/i.test(key)));
      if (recordSettlementKeys.length || blockHasSettlement) {
        if (list(record.settlements).length) { migrated.legacySettlements = clone(record.settlements); delete migrated.settlements; }
        migrated.notAppliedToState = true;
      }
      list(migrated.blocks).forEach((block, blockIndex) => {
        const legacySpeaker = text(block.speakerInstanceId || block.speakerId || block.characterId);
        if (actorIds.has(legacySpeaker)) block.speakerInstanceId = actorIds.get(legacySpeaker);
        const actor = actors.find(item => item.instanceId === block.speakerInstanceId);
        if (block.type === 'dialogue' && actor?.capabilities.canSpeak === false) conflicts.push({ code: 'canon-conflict', recordId: text(record.id, `record-${recordIndex + 1}`), blockId: text(block.id, `block-${blockIndex + 1}`), fact: 'canSpeak=false', blocksPlayable: false });
        else if (block.type === 'dialogue' && !actor) conflicts.push({ code: 'unresolved-speaker-binding', recordId: text(record.id, `record-${recordIndex + 1}`), blockId: text(block.id, `block-${blockIndex + 1}`), speakerRef: legacySpeaker, blocksPlayable: true });
      });
      return migrated;
    });
    if (list(v1.settlements).length) records.push({ id: 'migration:legacy-settlements', turn: Math.max(0, Number(v1.turn) || 0), kind: 'migration', text: '', blocks: [], createdAt: timestamp, legacySettlements: clone(v1.settlements), notAppliedToState: true });
    if (v1.overlays && (Object.keys(v1.overlays.world || {}).length || Object.keys(v1.overlays.session || {}).length)) warnings.push({ code: 'legacy-overlays-preserved', message: 'Legacy overlays were preserved as migration evidence; semantic projection is deferred.', legacyValue: clone(v1.overlays) });
    const compatibility = compatibilityReport(v1, context, timestamp);
    conflicts.push(...compatibility.diagnostics.filter(item => item.blocksPlayable).map(item => ({ code: item.code, blocksPlayable: true })));
    const playerKeys = ['id', 'templateId', 'replacesNpcId', 'name', 'gender', 'pronouns', 'archetypeId', 'archetypeName', 'archetype', 'background', 'goal', 'hardFacts', 'capabilities', 'traits', 'progression', 'attributes', 'resources', 'statuses', 'skills', 'abilities', 'portraitUrl', 'portraitFocus', 'portraitAsset'];
    const player = Object.fromEntries(Object.entries(v1.player || {}).filter(([key]) => playerKeys.includes(key)).map(([key, value]) => [key, clone(value)]));
    if (!player.replacesNpcId) player.replacesNpcId = text(v1.player?.replacesNpcId || v1.player?.replacesNpc || v1.player?.entityId);
    if (!player.traits && Array.isArray(v1.player?.traitEntries)) player.traits = clone(v1.player.traitEntries);
    const legacyPlayerExtensions = Object.fromEntries(Object.entries(v1.player || {}).filter(([key]) => !playerKeys.includes(key) && !['items', 'traitEntries'].includes(key)).map(([key, value]) => [key, clone(value)]));
    if (Object.keys(legacyPlayerExtensions).length) warnings.push({ code: 'legacy-player-extensions-preserved', message: 'Unmapped legacy player fields were preserved as migration evidence.', legacyValue: legacyPlayerExtensions });
    const session = sessionV2.createSessionV2({ sessionId: text(v1.id), timestamp: text(v1.createdAt, timestamp), updatedAt: text(v1.updatedAt, timestamp), revision: Number.isInteger(v1.gm?.revision) ? v1.gm.revision : 0,
      worldRef: { id: text(v1.world?.id), title: text(v1.world?.title), version: text(v1.world?.version), hash: text(v1.world?.hash), sourceLanguage: text(context.sourceLanguage, 'unknown'), narrativeLanguage: text(context.narrativeLanguage, 'zh-CN') }, settings: { uiLanguage: text(context.uiLanguage, 'zh-CN'), narrativeLanguage: text(context.narrativeLanguage, 'zh-CN'), ...(Object.hasOwn(context, 'subtitleLanguage') ? { subtitleLanguage: text(context.subtitleLanguage) } : {}), experienceFocus: text(context.experienceFocus, 'balanced'), gameIntensity: text(context.gameIntensity, 'standard'), contentRating: 'mature', livingWorld: context.livingWorld === true },
      player: { ...player, inventory: migrateInventory(v1.player?.items, warnings), equipment: [] }, actorInstances: actors, locationState: { currentLocationId: locationId, currentAreaId: areaId, visitedAreaIds: areaId ? [areaId] : [], discoveredLocationIds: locationId ? [locationId] : [], sessionAreaOverlays: clone(context.sessionAreaOverlays || {}) }, scene: { areaId, actorInstanceIds: actors.map(actor => actor.instanceId), unresolvedEventIds: [] }, quests: migrateObjective(v1.objective, warnings), canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records }, transactions: { lastTransactionId: null, appliedOpIds: [], auditRecords: clone(v1.gm?.records || []) }, migration: { fromVersion: 1, migratedAt: timestamp, sourceHash, warnings, conflicts } });
    const migrationWarnings = list(session.migration?.warnings);
    const blocked = conflicts.some(item => item.blocksPlayable);
    const report = { sessionId: session.sessionId, fromVersion: 1, toVersion: 2, sourceHash, startedAt: timestamp, completedAt: timestamp, status: blocked ? 'blocked' : migrationWarnings.length || conflicts.length ? 'success-with-warnings' : 'success', warnings: clone(migrationWarnings), conflicts: clone(conflicts), backupPath: text(context.backupPath, 'pending') };
    return { session, migrationReport: report, compatibilityReport: compatibility };
  }
  return Object.freeze({ migrateSessionV1ToV2 });
});
