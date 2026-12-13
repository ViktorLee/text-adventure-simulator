(function attach(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TextAdventureWorldComponents = api;
})(typeof globalThis === 'object' ? globalThis : this, function worldComponents() {
  'use strict';
  const list = v => Array.isArray(v) ? v : [];
  const finite = Number.isFinite;
  const unique = (items, kind, value) => {
    if (!value) return null;
    const matches = list(items).filter(x => x.id === value || x.id === kind + ':' + value || x.name === value);
    return matches.length === 1 ? matches[0] : null;
  };
  const storageKey = key => typeof key === 'string' && key.trim() && !['__proto__','prototype','constructor'].includes(key.trim());
  const scalar = value => typeof value === 'string' || typeof value === 'boolean' || finite(value);
  const storageValue = value => scalar(value) || (Array.isArray(value) && value.every(scalar));
  const includes = (xs, op, value) => op === 'contains' ? xs.includes(value)
    : op === 'notContains' ? !xs.includes(value) : null;

  // Unknown components cannot satisfy a negative test. Absence in a known collection can.
  function test(condition, session, compare) {
    const { type, value, operator } = condition;
    const player = session?.player;
    if (!player) return null;
    if (type === 'player-traits') {
      if (!Array.isArray(player.traits)) return null;
      return includes(player.traits.flatMap(t=>typeof t === 'string' ? [t] : [t.name,t.id]),
        operator, condition.traitId && player.traits.some(t=>t.id===condition.traitId) ? condition.traitId : value);
    }
    if (type === 'read-array') {
      const xs = session.triggerState?.storage?.[condition.key] ?? [];
      return Array.isArray(xs) ? includes(xs,operator,value) : null;
    }
    if (type === 'story-start') {
      const id = session.worldRef?.storyStartId;
      return id ? compare(id,operator,condition.storyStartId) : null;
    }
    if (type === 'party-region' || type === 'party-realm') {
      const id = session.locationState?.currentLocationId;
      return id && condition.locations ? compare(condition.locations.includes(id),operator,true) : null;
    }
    let current;
    if (type === 'player-level') current = player.progression?.level;
    if (type === 'skill-value') {
      const entry = unique(player.skills,'skill',condition.skill);
      current = entry?.level ?? entry?.value ?? entry?.modifier;
    }
    if (type === 'player-attribute') current = unique(player.attributes,'attribute',condition.attribute)?.value;
    if (type === 'player-resource') current = unique(player.resources,'resource',condition.resource)?.current;
    return finite(current) && finite(value) ? compare(current,operator,value) : null;
  }

  function plan(effect, session, base, prior=[]) {
    if (effect.type === 'player-resource') {
      const r = unique(session.player.resources,'resource',effect.resource);
      if (!finite(r?.current) || !finite(effect.value)) return null;
      const delta = effect.operator === 'add' ? effect.value : effect.operator === 'subtract' ? -effect.value : null;
      if (!finite(delta)) return null;
      return delta ? [{...base,kind:'resource.adjust',actorId:session.player.id,resourceId:r.id,delta,clamp:true}] : [];
    }
    if (effect.type === 'player-attribute' || effect.type === 'player-traits') {
      if (!effect.changes?.length) return null;
      const changes=[];
      const active = new Set(list(session.player.traits).flatMap(t=>[t.id,t.name]));
      const remember = change => {
        if (!change.trait) return;
        for (const key of [change.trait.id,change.trait.name])
          if (change.mode==='add') active.add(key); else active.delete(key);
      };
      for (const op of prior) if (op.kind==='player.modify') op.changes.forEach(remember);
      for (const change of effect.changes) {
        if (change.trait && (change.mode==='add')===(active.has(change.trait.id)||active.has(change.trait.name))) continue;
        for (const field of ['attributes','resources']) for (const mod of list(change[field])) {
          if (!unique(session.player[field],field.slice(0,-1),mod.name)) return null;
        }
        changes.push(change);
        remember(change);
      }
      return changes.length ? [{...base,kind:'player.modify',changes}] : [];
    }
    return null;
  }

  // Apply only the delta a grant owns. Preserve XP, spent resources and independent abilities.
  function apply(player,changes) {
    for (const spec of changes) {
      const sign = spec.mode === 'remove' ? -1 : 1;
      let change = spec;
      if (spec.trait) {
        const found = player.traits.find(t=>t.id===spec.trait.id || t.name===spec.trait.name);
        if ((sign>0) === !!found) continue;
        if (found) {
          player.traits.splice(player.traits.indexOf(found),1);
          change = found.worldGrant || spec;
        } else {
          player.traits.push({...spec.trait, worldGrant:structuredClone(spec)});
        }
      }
      for (const {name,modifier} of list(change.attributes)) {
        const entry = unique(player.attributes,'attribute',name);
        if (!entry || !finite(modifier)) throw Error('Missing attribute '+name);
        const value = entry.value ?? entry.base ?? 0;
        entry.modifier = (entry.modifier || 0) + sign*modifier;
        entry.value = value + sign*modifier;
      }
      for (const {name,modifier} of list(change.resources)) {
        const r = unique(player.resources,'resource',name);
        if (!r || !finite(modifier)) throw Error('Missing resource '+name);
        const delta = sign*modifier;
        r.modifier = (r.modifier || 0) + delta;
        if (finite(r.max)) r.max = Math.max(r.min ?? 0,r.max + delta);
        if (finite(r.current)) {
          const min = r.resourceRole === 'health' && r.current>0 ? 1 : r.min ?? 0;
          if (r.resourceRole !== 'health' || r.current>0)
            r.current = Math.min(r.max ?? Infinity,Math.max(min,r.current + delta));
        }
      }
      for (const {name,modifier,template} of list(change.skills)) {
        let skill = unique(player.skills,'skill',name);
        if (!skill && sign<0) continue;
        if (!skill) {
          skill = {...template,level:0,modifier:0,xp:0,worldGranted:true};
          player.skills.push(skill);
        }
        const level = skill.level ?? skill.value ?? skill.modifier ?? 0;
        skill.modifier = (skill.modifier || 0) + sign*modifier;
        skill.level = Math.max(0,level + sign*modifier);
        if (skill.worldGranted && !skill.level && !skill.xp && !skill.modifier)
          player.skills.splice(player.skills.indexOf(skill),1);
      }
      for (const template of list(change.abilities)) {
        let ability = unique(player.abilities,'ability',template.id);
        if (!ability && sign<0) continue;
        if (!ability) {
          ability = {...template,worldGranted:true};
          player.abilities.push(ability);
        }
        const grants = new Set(ability.worldGrants || list(ability.provenance?.grantEntityIds).filter(id=>id.startsWith('trait:')));
        if (sign>0) grants.add(spec.trait.id);
        else grants.delete(spec.trait.id);
        ability.worldGrants = [...grants];
        if (!grants.size && ability.worldGranted) player.abilities.splice(player.abilities.indexOf(ability),1);
      }
    }
  }
  function place(effect,session,base,prior) {
    const {template,operation}=effect;
    const actors=[...session.actorInstances,...prior.filter(o=>o.kind==='actor.spawn').map(o=>o.instance)];
    const matches=actors.filter(a=>a.templateId===template.templateId);
    if (matches.length>1 || session.player.replacesNpcId===template.templateId) return null;
    const current=matches[0];
    if (current && (['dead','destroyed'].includes(current.presence) || session.party?.memberActorIds?.includes(current.instanceId))) return null;
    const here=session.locationState;
    const locationId=operation==='moveTo' ? 'location:'+effect.location : here.currentLocationId;
    const areaId=operation==='moveTo' ? 'area:'+effect.location+'::'+effect.area : here.currentAreaId;
    const enterScene=operation!=='moveAway' && here.currentLocationId===locationId && here.currentAreaId===areaId;
    const presence=enterScene ? 'present' : 'offstage';
    if (current) {
      if (operation==='moveAway' && (current.locationId!==locationId || current.areaId!==areaId)) return [];
      return [{...base,kind:'actor.move',actorInstanceId:current.instanceId,locationId,areaId,presence,enterScene}];
    }
    if (operation==='moveAway') return [];
    if (actors.some(a=>a.name===template.name || a.instanceId==='actor:world:'+template.templateId)) return null;
    return [{...base,kind:'actor.spawn',enterScene,instance:{
      ...template,instanceId:'actor:world:'+template.templateId,locationId,areaId,presence,hardFacts:[],
      capabilities:{canMove:null,canSpeak:null,canRespond:null},statuses:[],relationships:{},knowledge:[]
    }}];
  }
  return Object.freeze({test,plan,apply,place,storageKey,storageValue,scalar});
});
