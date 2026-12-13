import { createRequire } from 'node:module';
import { createAiTaskRegistry } from '../ai-task-registry.mjs';
import { compileCondition, compilePlayerEffect, mapScript } from './rules.mjs';

const require = createRequire(import.meta.url);
const contracts = require('../../src/runtime/contract-runtime.js');
const sessionV2 = require('../../src/runtime/session-v2.js');
const storyCompiler = require('../../src/runtime/story-start-compiler.js');
const worldIrSchema = require('../../schemas/runtime-v2/world-ir.schema.json');
const storyStartSchema = require('../../schemas/runtime-v2/story-start-ir.schema.json');
const compatibilitySchema = require('../../schemas/runtime-v2/compatibility-report.schema.json');

const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const list = value => Array.isArray(value) ? value : [];
const unique = values => [...new Set(values.filter(Boolean).map(String))];
const pointerToken = value => String(value).replace(/~/g, '~0').replace(/\//g, '~1');
const sourceRef = (version, section, sourceId) => `external-v${version}#/${pointerToken(section)}/${pointerToken(sourceId)}`;
const sourcePathRef = (version, section, sourceId, ...path) => `${sourceRef(version, section, sourceId)}${path.map(pointerToken).map(token => `/${token}`).join('')}`;
const diagnostic = (code, severity, message, refs, options = {}) => ({
  code, severity, message, sourceRefs: unique(refs), interpretationStatus: options.interpretationStatus || 'explicit',
  blocksPlayable: Boolean(options.blocksPlayable),
  ...(options.suggestedResolution ? { suggestedResolution: options.suggestedResolution } : {}),
  ...(options.confidence !== undefined ? { confidence: options.confidence } : {}),
  ...(options.interpretationNotes ? { interpretationNotes: options.interpretationNotes } : {})
});
const unresolved = (code, message, refs, suggestedResolution, options = {}) => ({
  code, message, sourceRefs: unique(refs), suggestedResolution, interpretationStatus: 'unresolved', blocksPlayable: Boolean(options.blocksPlayable)
});

function findScriptFields(value, trail = [], found = []) {
  if (Array.isArray(value)) value.forEach((entry, index) => findScriptFields(entry, [...trail, String(index)], found));
  else if (value && typeof value === 'object') for (const [key, entry] of Object.entries(value)) {
    if (key.toLocaleLowerCase('en') === 'script' && entry !== null && entry !== '' && !(Array.isArray(entry) && entry.length === 0)) found.push([...trail, key]);
    findScriptFields(entry, [...trail, key], found);
  }
  return found;
}

export function isMapReference(reference) {
  const relation = String(reference?.relation || '').trim().toLocaleLowerCase('en');
  const targetKind = String(reference?.targetKind || '').trim().toLocaleLowerCase('en');
  const targetId = String(reference?.targetId || '').trim().toLocaleLowerCase('en');
  return relation === 'path' && (['area', 'location'].includes(targetKind) || /^(area|location):/.test(targetId));
}

function projectEntity(entity, version, ids = null) {
  return {
    id: entity.id, kind: entity.kind, name: entity.name, content: clone(entity.content || {}), data: clone(entity.data || {}),
    references: unique(list(entity.references)
      .filter(reference => !ids || ids.has(reference?.targetId) || !isMapReference(reference))
      .map(reference => reference.targetId)),
    sourceRefs: [sourceRef(version, entity.source.section, entity.source.sourceId)]
  };
}

function compilePromptPolicies(source, version, interpretations, unresolvedMappings, diagnostics) {
  const policies = [];
  const addUnknown = (id, text, ref) => {
    const interpretation = interpretations?.prompts?.[id];
    if (!interpretation || interpretation.reviewStatus !== 'confirmed') {
      policies.push({ id, scope: 'unknown', strength: 'soft', form: 'semantic', languagePolicy: 'internal-only', text, sourceRefs: [ref], interpretationStatus: 'unresolved', interpretationNotes: 'External source metadata does not establish this prompt scope; the policy remains inactive until reviewed.', blocksPlayable: false });
      unresolvedMappings.push(unresolved('PROMPT-012', `Prompt ${id} has ambiguous runtime scope.`, [ref], 'Confirm its local runtime scope and strength.'));
      return;
    }
    const policy = { id, scope: interpretation.scope, strength: interpretation.strength, form: interpretation.form, languagePolicy: interpretation.languagePolicy, text, sourceRefs: [ref], interpretationStatus: 'explicit', blocksPlayable: false };
    policies.push(policy);
    if (policy.form === 'literal' && policy.languagePolicy === 'preserve') diagnostics.push(diagnostic('LANG-004', 'warning', `Literal prompt ${id} remains in the source language.`, [ref], { blocksPlayable: false }));
  };

  if (source.narratorStyle !== undefined) policies.push({
    id: 'prompt:narrator-style', scope: 'narration', strength: 'soft', form: 'semantic', languagePolicy: 'translate', text: String(source.narratorStyle),
    sourceRefs: [sourceRef(version, 'narratorStyle', 'narratorStyle')], interpretationStatus: 'explicit', blocksPlayable: false
  });
  for (const [key, value] of Object.entries(source.storySettings || {})) addUnknown(`story-prompt:${key}`, String(value), sourceRef(version, 'storySettings', key));
  return policies;
}

function exactSourceEntity(collection, kind, raw, fields = []) {
  const object = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  const candidates = [
    ...fields.map(field => object?.[field]),
    ...(object ? [object.sourceId, object.entityId, object.id] : []),
    ...(!object && (typeof raw === 'string' || typeof raw === 'number') ? [raw] : [])
  ].map(value => String(value ?? '').trim()).filter(Boolean);
  const entries = Object.entries(collection || {});
  for (const candidate of candidates) {
    if (Object.hasOwn(collection || {}, candidate)) {
      const sourceId = candidate.startsWith(`${kind}:`) ? candidate.slice(kind.length + 1) : candidate;
      return { id: candidate.startsWith(`${kind}:`) ? candidate : `${kind}:${candidate}`, sourceId, value: collection[candidate] };
    }
    const sourceId = candidate.startsWith(`${kind}:`) ? candidate.slice(kind.length + 1) : candidate;
    if (Object.hasOwn(collection || {}, sourceId)) return { id: `${kind}:${sourceId}`, sourceId, value: collection[sourceId] };
    const nameMatches = entries.filter(([, value]) => String(value?.name ?? '') === candidate);
    if (nameMatches.length === 1) {
      const [matchedSourceId, value] = nameMatches[0];
      return { id: `${kind}:${matchedSourceId}`, sourceId: matchedSourceId, value };
    }
    if (nameMatches.length > 1) return { ambiguous: true, candidate };
  }
  return null;
}

function mergeStartingPartyParticipants(reviewedParticipants, partyParticipants, diagnostics) {
  const participants = [];
  for (const entry of list(reviewedParticipants)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const normalized = {
      ...clone(entry),
      presence: entry.presence || 'required',
      entryMode: entry.entryMode || (entry.presence === 'forbidden' ? 'offstage' : 'already-present'),
      sourceRefs: unique(list(entry.sourceRefs))
    };
    const duplicate = participants.find(item => item.actorTemplateId === normalized.actorTemplateId && item.presence === normalized.presence);
    if (duplicate) duplicate.sourceRefs = unique([...list(duplicate.sourceRefs), ...normalized.sourceRefs]);
    else participants.push(normalized);
  }
  for (const party of partyParticipants) {
    const matches = participants.filter(entry => entry?.actorTemplateId === party.actorTemplateId);
    if (matches.some(entry => entry.presence === 'forbidden')) {
      diagnostics.push({
        code: 'START-PARTY-NPC-002', severity: 'blocking', blocksPlayable: true,
        message: `Starting party NPC ${party.actorTemplateId} conflicts with a forbidden opening participant.`,
        sourceRefs: unique([...party.sourceRefs, ...matches.flatMap(entry => list(entry.sourceRefs))])
      });
      continue;
    }
    const required = matches.find(entry => entry.presence === 'required');
    if (required) {
      required.entryMode = 'already-present';
      required.sourceRefs = unique([...list(required.sourceRefs), ...party.sourceRefs]);
      continue;
    }
    const optional = matches.find(entry => entry.presence === 'optional');
    if (optional) {
      optional.presence = 'required';
      optional.entryMode = 'already-present';
      optional.sourceRefs = unique([...list(optional.sourceRefs), ...party.sourceRefs]);
      continue;
    }
    participants.push(clone(party));
  }
  return participants;
}

function itemGrantFromEntity(entity, raw, sourceRefs) {
  const object = raw && typeof raw === 'object' && !Array.isArray(raw) ? clone(raw) : {};
  const metadataKeys = ['description', 'category', 'effects', 'bonuses', 'slot', 'quality', 'rarity', 'qualityKey', 'qualityIndex', 'qualityCount', 'qualityColor', 'provenance'];
  const data = {};
  for (const key of metadataKeys) {
    const value = object[key] !== undefined ? object[key] : entity?.data?.[key];
    if (value !== undefined && value !== null && value !== '') data[key] = clone(value);
  }
  if (data.description === undefined && entity?.content?.publicSummary) data.description = String(entity.content.publicSummary);
  const variant = {
    ...object,
    ...(entity?.content?.publicSummary && object.description === undefined ? { description: entity.content.publicSummary } : {}),
    ...(entity?.data && typeof entity.data === 'object' ? Object.fromEntries(metadataKeys.filter(key => object[key] === undefined && entity.data[key] !== undefined).map(key => [key, clone(entity.data[key])])) : {})
  };
  variant.sourceRefs = unique([...list(variant.sourceRefs), ...sourceRefs, ...list(entity?.sourceRefs)]);
  data.legacyVariants = [variant];
  data.sourceRefs = unique([...sourceRefs, ...list(entity?.sourceRefs)]);
  const provenance = object.provenance && typeof object.provenance === 'object' ? object.provenance : entity?.data?.provenance;
  data.provenance = provenance && typeof provenance === 'object'
    ? clone(provenance)
    : { entityId: entity?.id || '', grantEntityIds: [], sourceRefs: data.sourceRefs };
  return data;
}

function compileStoryStarts(source, version, interpretations, unresolvedMappings, entities = []) {
  const questIds = new Set(Object.keys(source.quests || {}));
  const itemsById = new Map(entities.filter(entity => entity.kind === 'item-type').map(entity => [entity.id, entity]));
  return Object.entries(source.storyStarts || {}).map(([key, raw]) => {
    const ref = sourceRef(version, 'storyStarts', key);
    const analysis = interpretations?.storyStarts?.[key];
    const authorityDiagnostics = [];
    const partyParticipants = [];
    for (const [index, entry] of list(raw?.startingPartyNPCs).entries()) {
      const entryRef = sourcePathRef(version, 'storyStarts', key, 'startingPartyNPCs', index);
      const resolved = exactSourceEntity(source.npcs, 'npc', entry, ['npcTemplateId', 'npc', 'entityId', 'id', 'name']);
      if (!resolved || resolved.ambiguous) {
        const code = resolved?.ambiguous ? 'START-PARTY-NPC-003' : 'START-PARTY-NPC-001';
        const message = resolved?.ambiguous
          ? `Starting party NPC reference ${resolved.candidate} is ambiguous.`
          : `Starting party NPC reference ${String(entry?.npc || entry?.name || entry || '')} does not resolve to an imported NPC.`;
        const refs = [entryRef, ref];
        authorityDiagnostics.push({ code, severity: 'blocking', blocksPlayable: true, message, sourceRefs: refs });
        unresolvedMappings.push(unresolved(code, message, refs, 'Resolve the Story Start field to one imported NPC source identity.', { blocksPlayable: false }));
        continue;
      }
      partyParticipants.push({ actorTemplateId: resolved.id, presence: 'required', entryMode: 'already-present', sourceRefs: [entryRef, ref] });
    }
    const initialItemGrants = [];
    for (const [index, entry] of list(raw?.startingItems).entries()) {
      const entryRef = sourcePathRef(version, 'storyStarts', key, 'startingItems', index);
      const resolved = exactSourceEntity(source.itemTypes, 'item-type', entry, ['itemTemplateId', 'item', 'entityId', 'id', 'name']);
      const quantity = entry && typeof entry === 'object' && !Array.isArray(entry) ? entry.quantity : null;
      if (!resolved || resolved.ambiguous || !Number.isInteger(quantity) || quantity <= 0) {
        const code = resolved?.ambiguous ? 'START-ITEM-003' : !resolved ? 'START-ITEM-001' : 'START-ITEM-002';
        const reference = String(entry?.item || entry?.name || entry || '');
        const message = resolved?.ambiguous
          ? `Starting item reference ${reference} is ambiguous.`
          : !resolved
            ? `Starting item reference ${reference} does not resolve to an imported item type.`
            : `Starting item ${reference} has an invalid quantity; expected a positive integer.`;
        const refs = [entryRef, ref];
        authorityDiagnostics.push({ code, severity: 'blocking', blocksPlayable: true, message, sourceRefs: refs });
        unresolvedMappings.push(unresolved(code, message, refs, 'Resolve the Story Start field to one imported item type with a positive integer quantity.', { blocksPlayable: false }));
        continue;
      }
      const entity = itemsById.get(resolved.id) || { id: resolved.id, name: String(resolved.value?.name || resolved.sourceId), data: resolved.value || {}, content: {}, sourceRefs: [sourcePathRef(version, 'itemTypes', resolved.sourceId)] };
      initialItemGrants.push({
        itemTemplateId: resolved.id,
        quantity,
        name: String(entity.name || resolved.sourceId),
        data: itemGrantFromEntity(entity, entry, [entryRef, ref]),
        sourceRefs: [entryRef, ref]
      });
    }
    const locations = list(raw?.locations);
    const areas = list(raw?.locationAreas);
    const locationCandidates = locations.map((value) => ({ id: `location:${value}`, sourceName: String(value) }));
    const areaCandidates = areas.map((value, index) => ({
      id: locations[index] ? `area:${locations[index]}::${value}` : '',
      ...(locations[index] ? { locationId: `location:${locations[index]}` } : {}),
      sourceName: String(value)
    }));
    const startingQuestCandidates = unique(list(raw?.startingQuests));
    const resolvedQuests = startingQuestCandidates.filter(candidate => questIds.has(candidate)).map(candidate => `quest-template:${candidate}`);
    const unresolvedQuests = startingQuestCandidates.filter(candidate => !questIds.has(candidate));
    if (unresolvedQuests.length) unresolvedMappings.push(unresolved('QUEST-003', `Story Start ${key} has quest values that do not resolve to quest templates: ${unresolvedQuests.join(', ')}.`, [ref], 'Map each value to an imported quest template or mark it as prose-only.'));
    const firstQuestContext = typeof raw?.firstQuest === 'string' ? raw.firstQuest.trim() : '';
    const initialPartyActorTemplateIds = unique(partyParticipants.map(participant => participant.actorTemplateId));
    const base = {
      id: `story-start:${key}`, name: String(raw?.name || key),
      locations: locationCandidates,
      locationAreas: areaCandidates,
      startLocationId: '',
      startAreaId: '',
      participants: partyParticipants,
      ...(initialPartyActorTemplateIds.length ? { initialPartyActorTemplateIds } : {}),
      ...(initialItemGrants.length ? { initialItemGrants } : {}),
      ...(authorityDiagnostics.length ? { diagnostics: authorityDiagnostics } : {}),
      sourceRefs: [ref], stopCondition: 'Stop when the opening situation is established and the player can choose an action.',
      ...(firstQuestContext ? { firstQuestContext } : {}),
      ...(resolvedQuests.length ? { initialQuestTemplateIds: resolvedQuests } : {})
    };
    let input = base;
    if (analysis?.reviewStatus === 'confirmed') {
      const reviewed = clone(analysis.value || {});
      input = {
        ...base, ...reviewed, id: base.id, name: base.name, sourceRefs: [ref],
        participants: mergeStartingPartyParticipants(reviewed.participants, partyParticipants, authorityDiagnostics),
        ...(initialPartyActorTemplateIds.length ? { initialPartyActorTemplateIds } : {}),
        ...(firstQuestContext ? { firstQuestContext } : {}),
        ...(initialItemGrants.length ? { initialItemGrants } : {})
      };
      if (!firstQuestContext) delete input.firstQuestContext;
      if (!initialPartyActorTemplateIds.length) delete input.initialPartyActorTemplateIds;
      if (authorityDiagnostics.length) input.diagnostics = authorityDiagnostics;
    }
    else {
      if (analysis?.interpretationStatus === 'inferred') unresolvedMappings.push(unresolved('START-ANALYSIS-002', `Inferred Story Start analysis for ${key} requires review.`, [ref], 'Confirm or replace the inferred participants and beats.'));
      else unresolvedMappings.push(unresolved('START-ANALYSIS-001', `Story Start ${key} requires structured analysis.`, [ref], 'Provide confirmed participants, beats, dialogue policy, and quest offers.'));
    }
    if (!locationCandidates.length) unresolvedMappings.push(unresolved('START-002', `Story Start ${key} has no resolvable Location candidates and cannot be started.`, [ref], 'Provide at least one reviewed Location candidate before starting a session.'));
    return storyCompiler.compileStoryStartIR(input);
  });
}

function checkStaticLocations(source, version, interpretations, entities, unresolvedMappings, diagnostics) {
  const inferredRefs = [];
  const unresolvedRefs = [];
  for (const [key, actor] of Object.entries(source.npcs || {})) {
    const locationFields = Object.keys(actor || {}).filter(field => /location|area/i.test(field));
    if (!locationFields.length) continue;
    const ref = sourceRef(version, 'npcs', key);
    const mapping = interpretations?.actorLocations?.[key];
    const entity = entities.find(item => item.id === `npc:${key}`);
    if (mapping?.reviewStatus === 'confirmed' && entity) {
      entity.data.locationInterpretation = clone(mapping.value || {});
      continue;
    }
    const location = typeof actor.currentLocation === 'string' ? actor.currentLocation : '';
    const area = typeof actor.currentArea === 'string' ? actor.currentArea : '';
    const locationTemplate = location ? source.locations?.[location] : null;
    const areaTemplate = area && locationTemplate?.areas?.[area];
    const knownFields = locationFields.every(field => ['currentLocation', 'currentArea'].includes(field));
    if (entity && knownFields && locationTemplate) {
      entity.data.locationInterpretation = {
        defaultLocationId: `location:${location}`,
        ...(areaTemplate ? { defaultAreaId: `area:${location}::${area}` } : {}),
        runtimeRole: 'template-default',
        interpretationStatus: 'inferred',
        confidence: area && !areaTemplate ? 0.8 : 0.95,
        interpretationNotes: 'Static External currentLocation/currentArea values are retained as template default metadata and never force Session v2 initial placement.'
      };
      inferredRefs.push(ref);
    } else unresolvedRefs.push(ref);
  }
  if (inferredRefs.length) diagnostics.push(diagnostic('REF-LOCATION-DEFAULT', 'warning', `${inferredRefs.length} actor static location records were preserved as template default metadata.`, inferredRefs, { blocksPlayable: false, interpretationStatus: 'inferred', confidence: 0.95, interpretationNotes: 'The source values resolve to imported location templates and do not participate in initial placement.' }));
  if (unresolvedRefs.length) unresolvedMappings.push(unresolved('REF-LOCATION-001', `${unresolvedRefs.length} actor static location records remain preserved without runtime placement semantics.`, unresolvedRefs, 'Review only if an opening explicitly requires one of these actors to be placed.'));
}

function actorTemplates(entities) {
  return Object.fromEntries(entities.filter(entity => entity.kind === 'npc').map(entity => [entity.id, {
    name: entity.name, hardFacts: list(entity.data.hardFacts), capabilities: entity.data.capabilities || {},
    resources: list(entity.data.resources), statuses: list(entity.data.statuses),
    ...(Object.hasOwn(entity.data || {}, 'hpCurrent') ? { hpCurrent: entity.data.hpCurrent } : {}),
    ...(Object.hasOwn(entity.data || {}, 'hpMax') ? { hpMax: entity.data.hpMax } : {}),
    ...(entity.data?.locationInterpretation && typeof entity.data.locationInterpretation === 'object' ? { locationAuthority: clone(entity.data.locationInterpretation) } : {}),
    data: { sourceRefs: entity.sourceRefs }
  }]));
}

function normalizedQuestSteps(data = {}) {
  const explicit = list(data.steps).map(step => ({ id: String(step?.id || '').trim(), title: String(step?.title || step?.text || '').trim() })).filter(step => step.id && step.title);
  if (explicit.length) return explicit;
  if (!data.objectives || typeof data.objectives !== 'object' || Array.isArray(data.objectives)) return [];
  return Object.entries(data.objectives).map(([key, objective]) => ({
    id: String(objective?.id || key).trim(),
    title: String(objective?.title || objective?.text || '').trim()
  })).filter(step => step.id && step.title);
}

export function questTemplates(entities) {
  return Object.fromEntries(entities.filter(entity => entity.kind === 'quest-template').map(entity => [entity.id, {
    title: entity.name,
    steps: normalizedQuestSteps(entity.data),
    completionCondition: clone(entity.data.completionCondition),
    onCompleteEffects: clone(entity.data.compiledCompletionEffects || []),
    mainObjective: typeof entity.data.mainObjective === 'string' ? entity.data.mainObjective : '',
    rewards: clone(entity.data.rewards || entity.data.reward || []),
    data: {
      ...(typeof entity.data.questLocation === 'string' && entity.data.questLocation.trim() ? {
        questLocation: entity.data.questLocation.trim(),
        ...(() => {
          const matches = entities.filter(candidate => candidate.kind === 'location'
            && (candidate.id === entity.data.questLocation || candidate.source?.sourceId === entity.data.questLocation
              || candidate.sourceRefs?.some(ref => ref.endsWith('#/locations/' + pointerToken(entity.data.questLocation)))));
          return matches.length === 1 ? { questLocationId: matches[0].id } : {};
        })()
      } : {}),
      questSource: typeof entity.data.questSource === 'string' ? entity.data.questSource : '',
      questStatement: typeof entity.data.questStatement === 'string' ? entity.data.questStatement : '',
      questDesignBrief: typeof entity.data.questDesignBrief === 'string' ? entity.data.questDesignBrief : '',
      sourceRefs: entity.sourceRefs
    }
  }]));
}

function simulateOpenings(worldIR, diagnostics, generatedAt, resourceSettings = {}) {
  const checks = [];
  const blockingStartRefs = new Set(worldIR.unresolvedMappings.filter(item => item.code === 'START-002').flatMap(item => item.sourceRefs));
  let passed = 0;
  worldIR.storyStarts.forEach((story, index) => {
    const id = `opening:${story.id}`;
    if (story.sourceRefs.some(ref => blockingStartRefs.has(ref))) {
      checks.push({ id, status: 'not-run', blocksPlayable: false, message: 'Opening has no resolvable Location candidates.', sourceRefs: story.sourceRefs });
      return;
    }
    const session = sessionV2.createSessionV2({
      sessionId: `simulation:${worldIR.metadata.id}:${index + 1}`, timestamp: generatedAt,
      worldRef: { id: worldIR.metadata.id, title: worldIR.metadata.title, version: worldIR.metadata.worldVersion, hash: worldIR.source.canonicalHash, sourceLanguage: worldIR.metadata.sourceLanguage || 'und', narrativeLanguage: worldIR.metadata.sourceLanguage || 'en' },
      settings: { uiLanguage: 'en', narrativeLanguage: worldIR.metadata.sourceLanguage || 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
      player: { id: 'player', name: 'Simulation Player' }, actorInstances: [],
      locationState: { currentLocationId: story.startLocationId, currentAreaId: story.startAreaId, visitedAreaIds: [], discoveredLocationIds: [], sessionAreaOverlays: {} },
      scene: { areaId: story.startAreaId, actorInstanceIds: [], unresolvedEventIds: [] }, quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
    });
    try {
      const result = storyCompiler.compileStoryStart(story, { session, transactionId: `simulation:${index + 1}`, timestamp: generatedAt, actorTemplates: actorTemplates(worldIR.entities), questTemplates: questTemplates(worldIR.entities), resourceSettings });
      if (result.playable) { passed += 1; checks.push({ id, status: 'passed', blocksPlayable: false, sourceRefs: story.sourceRefs }); }
      else {
        checks.push({ id, status: 'failed', blocksPlayable: false, message: result.diagnostics.map(item => `${item.code}: ${item.message}`).join(' '), sourceRefs: story.sourceRefs });
        diagnostics.push(...result.diagnostics.map(item => diagnostic(item.code, 'error', item.message, item.sourceRefs?.length ? item.sourceRefs : story.sourceRefs, { blocksPlayable: false })));
      }
    } catch (error) {
      checks.push({ id, status: 'failed', blocksPlayable: false, message: error.message, sourceRefs: story.sourceRefs });
      diagnostics.push(diagnostic('SIM-001', 'error', `Opening simulation failed for ${story.id}: ${error.message}`, story.sourceRefs, { blocksPlayable: false }));
    }
  });
  checks.push({ id: 'opening-simulation', status: passed > 0 ? 'passed' : 'failed', blocksPlayable: passed === 0, message: `${passed}/${worldIR.storyStarts.length} openings simulated successfully.`, sourceRefs: worldIR.storyStarts.flatMap(item => item.sourceRefs) });
  return checks;
}

function exactSourceKey(collection, value) {
  const key = String(value || '').trim();
  if (!key) return '';
  if (Object.hasOwn(collection || {}, key)) return key;
  const matches = Object.entries(collection || {}).filter(([, item]) => String(item?.name || '').trim() === key);
  return matches.length === 1 ? matches[0][0] : '';
}

function progressionResolvers(source) {
  const locations = source.locations || {};
  const quests = source.quests || {};
  const narrativeEvents = source.narrativeEvents || {};
  const resolveLocation = value => {
    const key = String(value || '');
    if (Object.hasOwn(locations, key)) return `location:${key}`;
    const matches = Object.entries(locations).filter(([, location]) => String(location?.name || '') === key);
    return matches.length === 1 ? `location:${matches[0][0]}` : '';
  };
  const resolveArea = value => {
    const key = String(value || '');
    const matches = [];
    for (const [locationKey, location] of Object.entries(locations)) {
      for (const [areaKey, area] of Object.entries(location?.areas || {})) {
        if (areaKey === key || String(area?.name || '') === key) matches.push(`area:${locationKey}::${areaKey}`);
      }
    }
    return matches.length === 1 ? matches[0] : '';
  };
  return {
    quest: value => {
      const key = exactSourceKey(quests, value);
      return key ? `quest-template:${key}` : '';
    },
    narrativeEvent: value => {
      const key = exactSourceKey(narrativeEvents, value);
      return key ? `narrative-event:${key}` : '';
    },
    location: resolveLocation,
    area: resolveArea,
    source
  };
}

function compileProgressionEffect(rawEffect, { sourceRef: effectSourceRef, resolvers }) {
  const effect = { ...clone(rawEffect), sourceRefs: [effectSourceRef] };
  const source = resolvers.source;
  if (/^(party|quest)-next-step-(set|clear)$/.test(effect.type)) {
    const quest=effect.type.startsWith('quest-');
    const id=quest ? resolvers.quest(effect.questId) : 'party';
    if (id && (effect.type.endsWith('-clear') || String(effect.text || '').trim()))
      return {ok:true,effect:{...effect,type:'write-string',operator:'set',key:'tas:objective:'+id,
        value:effect.type.endsWith('-clear') ? '' : String(effect.text).trim()}};
  }
  if (effect.type==='known-entity' && effect.operator==='set' && typeof effect.value==='boolean' && Object.hasOwn(source.npcs || {},effect.entity))
    return {ok:true,effect:{...effect,type:'write-boolean',key:'tas:known:npc:'+effect.entity}};
  if (effect.type==='item-add' && Object.hasOwn(source.itemTypes || {},effect.item) && Number.isSafeInteger(effect.quantity)
      && effect.quantity>0 && effect.quantity<=1000000 && (!effect.target || ['allPlayers','satisfyingPlayers'].includes(effect.target)))
    return {ok:true,effect:{...effect,itemTemplateId:'item-type:'+effect.item}};
  if (effect.type==='npc-placement' && Object.hasOwn(source.npcs || {},effect.npc)) {
    const npc=source.npcs[effect.npc];
    const dest=source.locations?.[effect.location];
    if (['moveHere','moveAway'].includes(effect.operation) ||
      (effect.operation==='moveTo' && dest && Object.hasOwn(dest.areas || {},effect.area))) {
      const hp=storyCompiler.canonicalWorldHealthResource(source.resourceSettings).resource;
      if (hp && Number.isFinite(npc.hpMax) && npc.hpMax>0) {
        hp.max=npc.hpMax;hp.current=Math.max(0,Math.min(hp.max,npc.hpCurrent ?? hp.max));
      }
      return {ok:true,effect:{...effect,template:{templateId:'npc:'+effect.npc,name:npc.name || effect.npc,
        summary:String(npc.basicInfo || ''),resources:hp ? [hp] : []}}};
    }
  }
  if (effect.type === 'quest-complete') effect.type='quest-progress';
  if (effect.type === 'write-array' && ['add','remove','clear','set'].includes(effect.operator) && effect.key) return {ok:true,effect};
  if (compilePlayerEffect(effect,resolvers.source)) return {ok:true,effect};
  if (effect.type === 'quest-init') {
    const questTemplateId = resolvers.quest(effect.questId ?? effect.value);
    if (!questTemplateId) return { ok: false, code: 'progression-effect-reference-unresolved', message: 'quest-init requires an exact Quest source identity.' };
    return { ok: true, effect: { ...effect, questTemplateId } };
  }
  if (effect.type === 'quest-progress') {
    const questTemplateId = resolvers.quest(effect.questId ?? effect.value);
    if (!questTemplateId) return { ok: false, code: 'progression-effect-reference-unresolved', message: 'quest-progress requires an exact Quest source identity.' };
    return { ok: true, effect: { ...effect, questTemplateId, progressionKind: 'terminal' } };
  }
  if (effect.type === 'narrative-event-start') {
    const narrativeEventTemplateId = resolvers.narrativeEvent(effect.eventId ?? effect.value);
    if (!narrativeEventTemplateId) return { ok: false, code: 'progression-effect-reference-unresolved', message: 'narrative-event-start requires an exact Event source identity.' };
    return { ok: true, effect: { ...effect, narrativeEventTemplateId } };
  }
  if (['write-boolean', 'write-string', 'write-number'].includes(effect.type)) return { ok: true, effect };
  if (effect.type === 'story' && String(effect.instruction || effect.value || '').trim()) return { ok: true, effect };
  return { ok: false, code: 'progression-effect-unsupported', message: `Effect ${String(effect.type || '(missing)')} has no safe World Progression mapping.` };
}

function compileNarrativeEvents(source, version, diagnostics) {
  const resolvers = progressionResolvers(source);
  return Object.entries(source.narrativeEvents || {}).map(([key, raw]) => {
    const sourceRefs = [sourceRef(version, 'narrativeEvents', key)];
    const localDiagnostics = [];
    const beats = (typeof raw?.beats === 'string' ? [raw.beats] : list(raw?.beats))
      .map(value => typeof value === 'string' ? value.trim() : String(value?.text || value?.description || '').trim())
      .filter(Boolean)
      .slice(0, 32);
    const rawEffects = list(raw?.onCompleteEffects);
    const onCompleteEffects = [];
    rawEffects.forEach((effect, index) => {
      const compiled = compileProgressionEffect(effect, { sourceRef: sourcePathRef(version, 'narrativeEvents', key, 'onCompleteEffects', index), resolvers });
      if (compiled.ok) onCompleteEffects.push(compiled.effect);
      else {
        const item = { code: compiled.code, message: compiled.message, sourceRefs: [sourcePathRef(version, 'narrativeEvents', key, 'onCompleteEffects', index)] };
        localDiagnostics.push(item);
        diagnostics.push(diagnostic(item.code, 'warning', `Narrative Event ${key}: ${item.message}`, item.sourceRefs, { blocksPlayable: false }));
      }
    });
    const identityValid = raw && (raw.name === undefined || raw.name === key || String(raw.name || '').trim().length > 0);
    if (!identityValid || !beats.length) {
      const item = { code: 'narrative-event-inactive-invalid-template', message: `Narrative Event ${key} requires a stable identity and at least one authored beat.`, sourceRefs };
      localDiagnostics.push(item);
      diagnostics.push(diagnostic(item.code, 'warning', item.message, sourceRefs, { blocksPlayable: false }));
    }
    const targetTurns = Number(raw?.targetTurns);
    return {
      id: `narrative-event:${key}`,
      title: String(raw?.title || raw?.name || key).trim(),
      beats,
      ...(Number.isInteger(targetTurns) && targetTurns > 0 ? { targetTurns } : {}),
      onCompleteEffects,
      sourceRefs,
      runtimeStatus: identityValid && beats.length ? 'active' : 'inactive',
      diagnostics: localDiagnostics
    };
  });
}

function compileTriggers(source, version, diagnostics) {
  const supportedConditions = new Set(['game-tick', 'party-location', 'party-area', 'read-boolean', 'read-string', 'read-number', 'story', 'quest-status', 'quests-completed', 'narrative-event-status', 'action', 'action-text']);
  const resolvers = progressionResolvers(source);
  const compileCollection = (collection, sourceKind, section) => Object.entries(collection || {}).map(([key, raw]) => {
    const sourceRefs = [sourceRef(version, section, key)];
    const inactive = (code, message) => {
      diagnostics.push(diagnostic(code, 'warning', message, sourceRefs, { blocksPlayable: false }));
      return { id: `${sourceKind}:${key}`, sourceKind, sourceKey: key, phase: 'state', recurring: raw?.recurring === true, conditions: [], effects: [], runtimeStatus: 'inactive', diagnostics: [{ code, message, sourceRefs }], sourceRefs };
    };
    if (!raw || raw.name !== key) return inactive('trigger-reference-unresolved', `Trigger ${key} does not exactly match its inner name.`);
    const script=mapScript(raw.script);
    const assignments=script?.effects;
    if (!assignments && String(raw.script ?? '').trim()) return inactive('trigger-inactive-script', `Trigger ${key} has an unsupported script.`);
    const conditions = list(raw.conditions).map((condition, index) => ({ ...clone(condition), id: `${sourceKind}:${key}:condition:${index}`, sourceRefs: [sourcePathRef(version, section, key, 'conditions', index)] }));
    const compiledEffects = [...list(raw.effects),...(assignments || [])].map((effect, index) => compileProgressionEffect(effect, { sourceRef: index<list(raw.effects).length ? sourcePathRef(version, section, key, 'effects', index) : sourcePathRef(version,section,key,'script'), resolvers }));
    const unknown = conditions.find(condition => !supportedConditions.has(condition.type) && !compileCondition(condition,source));
    if (unknown) return inactive('trigger-inactive-unsupported-condition', `Trigger ${key} contains an unsupported condition: ${unknown.type}.`);
    if (compiledEffects.some(result => !result.ok)) return inactive(compiledEffects.find(result => !result.ok).code, `Trigger ${key}: ${compiledEffects.find(result => !result.ok).message}`);
    const effects = compiledEffects.map(result => result.effect);
    for (const condition of conditions) {
      if (condition.type === 'party-location') {
        const id = resolvers.location(condition.value);
        if (!id) return inactive('trigger-reference-unresolved', `Trigger ${key} has an unresolved party-location reference.`);
        condition.value = id;
      }
      if (condition.type === 'party-area') {
        const id = resolvers.area(condition.value);
        if (!id) return inactive('trigger-reference-unresolved', `Trigger ${key} has an unresolved party-area reference.`);
        condition.value = id;
      }
      if (condition.type === 'read-boolean' && typeof condition.value !== 'boolean') return inactive('trigger-inactive-unsupported-condition', `Trigger ${key} read-boolean requires a JSON boolean.`);
      if (condition.type === 'quest-status' || condition.type === 'quests-completed') {
        const questTemplateId = resolvers.quest(condition.questId ?? condition.value);
        if (!questTemplateId) return inactive('trigger-reference-unresolved', `Trigger ${key} has an unresolved ${condition.type} Quest reference.`);
        condition.questTemplateId = questTemplateId;
      }
      if (condition.type === 'narrative-event-status') {
        const narrativeEventTemplateId = resolvers.narrativeEvent(condition.eventId ?? condition.value);
        if (!narrativeEventTemplateId) return inactive('trigger-reference-unresolved', `Trigger ${key} has an unresolved narrative-event-status reference.`);
        condition.narrativeEventTemplateId = narrativeEventTemplateId;
      }
      if (['action', 'action-text'].includes(condition.type) && !String(condition.query || '').trim()) {
        return inactive('trigger-inactive-unsupported-condition', `Trigger ${key} ${condition.type} requires an authored semantic query; regex/value matching is not runtime authority.`);
      }
    }
    const phase = conditions.some(condition => ['action', 'action-text'].includes(condition.type)) ? 'planning' : 'state';
    if (phase==='planning' && effects.some(e=>['quest-progress','quest-init','narrative-event-start','item-add','npc-placement'].includes(e.type)))
      return inactive('trigger-planning-progression',`Trigger ${key} requires state-phase progression.`);
    return { id: `${sourceKind}:${key}`, sourceKind, sourceKey: key, phase, recurring: raw.recurring === true, conditions, effects, runtimeStatus: 'active', sourceRefs,
      ...(raw.scope ? {scope:raw.scope} : {}), ...(assignments ? {scriptMapping:script.mapping} : {}) };
  });
  const compiled = [...compileCollection(source.triggers, 'trigger', 'triggers'), ...compileCollection(source.questTriggers, 'quest-trigger', 'questTriggers')];
  const terminalQuestTemplateIds = new Set(compiled.filter(trigger => trigger.runtimeStatus === 'active').flatMap(trigger => trigger.effects.filter(effect => effect.type === 'quest-progress').map(effect => effect.questTemplateId)));
  for (const [key, quest] of Object.entries(source.quests || {})) {
    const questTemplateId = `quest-template:${key}`;
    const completion = quest?.completionCondition;
    if (terminalQuestTemplateIds.has(questTemplateId) || completion?.type !== 'story' || !String(completion.query || '').trim()) continue;
    const conditionRef = sourcePathRef(version, 'quests', key, 'completionCondition');
    compiled.push({
      id: `quest-completion:${key}`,
      sourceKind: 'synthetic-quest-completion',
      sourceKey: key,
      phase: 'state',
      recurring: false,
      conditions: [
        { id: `quest-completion:${key}:condition:active`, type: 'quest-status', questTemplateId, operator: 'equals', value: 'active', sourceRefs: [conditionRef] },
        { id: `quest-completion:${key}:condition:story`, type: 'story', query: completion.query, sourceRefs: [conditionRef] }
      ],
      effects: [{ type: 'quest-progress', questId: key, questTemplateId, progressionKind: 'terminal', sourceRefs: [conditionRef] }],
      runtimeStatus: 'active',
      sourceRefs: [conditionRef]
    });
  }
  return compiled;
}

export function compileExternalWorldIR({ source, metadata, normalizedEntities, canonicalHash, originalHash, losslessReassembly, unaccountedSections = [], compatibilitySections = [], generatedAt = '1970-01-01T00:00:00Z', interpretations = {} }) {
  const version = source.heroesVersion;
  const diagnostics = [];
  const unresolvedMappings = [];
  const ids = new Set(normalizedEntities.map(entity => entity.id));
  const entities = normalizedEntities.map(entity => projectEntity(entity, version, ids));
  for (const section of compatibilitySections) unresolvedMappings.push(unresolved('SRC-UNKNOWN-SECTION', `Source section ${section} is preserved without known runtime semantics.`, [`external-v${version}#/${pointerToken(section)}`], 'Classify the section before enabling it as runtime behavior.'));
  checkStaticLocations(source, version, interpretations, entities, unresolvedMappings, diagnostics);
  const narrativePolicies = compilePromptPolicies(source, version, interpretations, unresolvedMappings, diagnostics);
  const storyStarts = compileStoryStarts(source, version, interpretations, unresolvedMappings, entities);
  const triggers = compileTriggers(source, version, diagnostics);
  const narrativeEvents = compileNarrativeEvents(source, version, diagnostics);
  const mapped = new Set(triggers.filter(t=>t.scriptMapping).map(t=>t.id));
  const scriptFields = findScriptFields(source).filter(([section,key,...trail]) =>
    !(trail.length===1 && ['triggers','questTriggers'].includes(section) && mapped.has((section==='triggers'?'trigger:':'quest-trigger:')+key)));
  const resolvers=progressionResolvers(source);
  for (const entity of entities.filter(row=>row.kind==='quest-template')) {
    const key = entity.id.slice('quest-template:'.length);
    const raw = source.quests?.[key];
    delete entity.data.compiledCompletionEffects;
    if (!list(raw?.onCompleteEffects).length) continue;
    entity.data.compiledCompletionEffects=[];
    for (const [i,effect] of raw.onCompleteEffects.entries()) {
      const ref = sourcePathRef(version,'quests',key,'onCompleteEffects',i);
      const compiled = compileProgressionEffect(effect,{sourceRef:ref,resolvers});
      if (compiled.ok) entity.data.compiledCompletionEffects.push(compiled.effect);
      else diagnostics.push(diagnostic(compiled.code,'warning',`Quest ${key}: ${compiled.message}`,[ref],{blocksPlayable:false}));
    }
  }
  const unsupportedFeatures = scriptFields.map(trail => ({ code: 'CAP-006', feature: 'external-script', sourceRefs: [`external-v${version}#/${trail.map(pointerToken).join('/')}`], blocksPlayable: false }));
  if (unsupportedFeatures.length) diagnostics.push(diagnostic('CAP-006', 'warning', `${unsupportedFeatures.length} External script fields were preserved as inactive source data.`, unsupportedFeatures.flatMap(feature => feature.sourceRefs), { blocksPlayable: false, interpretationNotes: 'External scripts are never executed by this runtime; a reviewed safe mapping is required before any script behavior can participate in play.' }));

  const worldIR = {
    irVersion: 1,
    metadata: { id: metadata.id, title: metadata.title, worldVersion: metadata.worldVersion, sourceLanguage: metadata.language },
    source: { format: 'external', version, canonicalHash, ...(originalHash ? { originalHash } : {}) },
    localization: { sourceLanguage: metadata.language, translatableByDefault: true },
    entities, storyStarts, triggers,
    quests: entities.filter(entity => entity.kind === 'quest-template').map(entity => ({
      id: entity.id,
      name: entity.name,
      data: { ...clone(entity.data), steps: normalizedQuestSteps(entity.data) },
      sourceRefs: entity.sourceRefs
    })),
    narrativeEvents,
    narrativePolicies,
    aiTaskRegistry: createAiTaskRegistry(source),
    runtimeRequirements: ['session-v2', 'state-ops', 'story-start-compiler'], unsupportedFeatures, unresolvedMappings
  };

  const brokenReferences = normalizedEntities.flatMap(entity => list(entity.references)
    .filter(reference => !ids.has(reference?.targetId))
    .map(reference => ({ entity, reference })));
  for (const item of brokenReferences) {
    const mapReference = isMapReference(item.reference);
    diagnostics.push(diagnostic(
      'REF-001',
      mapReference ? 'warning' : 'error',
      `Entity ${item.entity.id} references missing ${item.reference.targetId}.`,
      [sourceRef(version, item.entity.source?.section || 'unknown', item.entity.source?.sourceId || item.entity.id)],
      { blocksPlayable: !mapReference }
    ));
  }
  for (const mapping of unresolvedMappings) diagnostics.push(diagnostic(mapping.code, mapping.blocksPlayable ? 'error' : 'warning', mapping.message, mapping.sourceRefs, { blocksPlayable: mapping.blocksPlayable, interpretationStatus: 'unresolved', interpretationNotes: mapping.suggestedResolution || 'Manual review required.', suggestedResolution: mapping.suggestedResolution }));

  const schemaValidation = contracts.validateSchema(worldIrSchema, worldIR, { schemas: { 'world-ir.schema.json': worldIrSchema, 'story-start-ir.schema.json': storyStartSchema } });
  if (!schemaValidation.ok) diagnostics.push(...schemaValidation.errors.map(error => diagnostic('SRC-WORLD-IR-SCHEMA', 'error', `${error.path}: ${error.message}`, [`world-ir:${metadata.id}`], { blocksPlayable: true })));
  const checks = [
    { id: 'lossless-reconstruction', status: losslessReassembly ? 'passed' : 'failed', blocksPlayable: true },
    { id: 'source-accounting', status: unaccountedSections.length ? 'failed' : 'passed', blocksPlayable: true, ...(unaccountedSections.length ? { message: `Unaccounted sections: ${unaccountedSections.join(', ')}` } : {}) },
    { id: 'world-ir-schema', status: schemaValidation.ok ? 'passed' : 'failed', blocksPlayable: true },
    { id: 'entity-references', status: brokenReferences.length ? 'failed' : 'passed', blocksPlayable: brokenReferences.some(item => !isMapReference(item.reference)) }
  ];
  checks.push(...simulateOpenings(worldIR, diagnostics, generatedAt, source.resourceSettings || {}));
  const summary = { errors: diagnostics.filter(item => item.severity === 'error').length, warnings: diagnostics.filter(item => item.severity === 'warning').length };
  const report = { contractVersion: 1, worldId: metadata.id, status: 'compiled', generatedAt, sourceHash: canonicalHash, summary, diagnostics, checks, sourceRefs: [`external-v${version}#/`] };
  report.status = contracts.computeCompatibilityStatus(report);
  const reportValidation = contracts.validateSchema(compatibilitySchema, report);
  if (!reportValidation.ok) throw Object.assign(new Error('Compatibility Report schema validation failed.'), { validation: reportValidation });
  if (report.status === 'playable') {
    const playable = contracts.assertPlayableCompatibilityReport(report);
    if (!playable.ok) throw Object.assign(new Error('Playable Compatibility Report gate failed.'), { validation: playable });
  }
  return { worldIR, compatibilityReport: report };
}

export function compatibilityAllowsMount(report) {
  return contracts.assertMountableCompatibilityReport(report).ok;
}

export function validateWorldIRArtifacts(worldIR, report) {
  const errors = [];
  const worldValidation = contracts.validateSchema(worldIrSchema, worldIR, { schemas: { 'world-ir.schema.json': worldIrSchema, 'story-start-ir.schema.json': storyStartSchema } });
  errors.push(...worldValidation.errors.map(error => `WorldIR ${error.path}: ${error.message}`));
  const reportValidation = contracts.validateSchema(compatibilitySchema, report);
  errors.push(...reportValidation.errors.map(error => `Compatibility ${error.path}: ${error.message}`));
  if (reportValidation.ok && contracts.computeCompatibilityStatus(report) !== report.status) errors.push('Compatibility status does not match deterministic recomputation.');
  if (reportValidation.ok) errors.push(...contracts.assertMountableCompatibilityReport(report).errors.filter(error => error.code !== 'playable-blocked').map(error => `Compatibility ${error.path}: ${error.message}`));
  if (report?.status === 'playable') errors.push(...contracts.assertPlayableCompatibilityReport(report).errors.map(error => `Playable gate ${error.path}: ${error.message}`));
  return { ok: errors.length === 0, errors, mountable: errors.length === 0 && compatibilityAllowsMount(report) };
}
