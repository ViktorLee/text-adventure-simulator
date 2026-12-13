// Pure translation from author vocabulary to TAS rules. No evaluation of imported code.
const rows = v => Array.isArray(v) ? v : v ? [v] : [];
const numeric = new Set(['equals','notEquals','greaterThan','lessThan','greaterThanOrEqual','lessThanOrEqual']);
const membership = new Set(['contains','notContains']);
const has = (object,key) => typeof key==='string' && key.length && Object.hasOwn(object || {},key);

export function compileCondition(c,source) {
  if (c.type==='player-traits') {
    if (!membership.has(c.operator) || !has(source.traits,c.value)) return false;
    c.traitId='trait:'+c.value;
    return true;
  }
  if (c.type==='read-array') return !!c.key && membership.has(c.operator) && ['string','boolean','number'].includes(typeof c.value);
  if (['player-level','player-resource','player-attribute','skill-value'].includes(c.type))
    return numeric.has(c.operator) && Number.isFinite(c.value) &&
      (c.type==='player-level' || (c.type==='player-resource' && has(source.resourceSettings,c.resource)) ||
       (c.type==='player-attribute' && source.attributeSettings?.attributeNames?.includes(c.attribute)) ||
       (c.type==='skill-value' && has(source.skills,c.skill)));
  if (!['equals','notEquals'].includes(c.operator)) return false;
  if (c.type==='story-start' && has(source.storyStarts,c.value)) {
    c.storyStartId='story-start:'+c.value;
    return true;
  }
  if (c.type==='party-region' || c.type==='party-realm') {
    const region = c.type==='party-region';
    if (!has(region?source.regions:source.realms,c.value)) return false;
    c.locations=Object.entries(source.locations||{})
      .filter(([,loc])=>(region ? loc.region : source.regions?.[loc.region]?.realm)===c.value)
      .map(([key])=>'location:'+key);
    return true;
  }
  return false;
}

function modifiers(values,key) {
  return rows(values).map(row=>({name:row[key],modifier:row.modifier}));
}
function ability(source,name) {
  const raw=source.abilities?.[name];
  if (!raw) return null;
  const {description,bonus,cooldown,cost,uses,damage,level,effects}=raw;
  return {id:'ability:'+name,name,description,bonus,cooldown,cost,uses,damage,level,effects};
}
function compileChange(source,mode,name,raw) {
  const attributes = modifiers(raw.attributes,'attribute');
  const resources = modifiers(raw.resources,'resource');
  const skills = modifiers(raw.skills,'skill');
  const abilities = rows(raw.abilities).map(item=>ability(source,item.ability ?? item));
  for (const a of attributes) {
    for (const rule of rows(source.attributeSettings?.attributeStatModifiers?.[a.name])) {
      if (!rule.type || rule.type==='characterResources') resources.push({name:rule.variable,modifier:rule.amount*a.modifier});
    }
  }
  if (abilities.includes(null) || [...attributes,...resources,...skills].some(m=>!m.name || !Number.isFinite(m.modifier))) return null;
  for (const skill of skills) {
    const spec=source.skills?.[skill.name];
    skill.template={id:'skill:'+skill.name,name:skill.name,description:spec?.description || ''};
    if (spec?.attribute) skill.template.attribute=spec.attribute;
  }
  const change = {mode,attributes,resources,skills,abilities};
  if (name) change.trait={id:'trait:'+name,name,description:raw.description || '',narrative:raw.traitNarrativeEffects || ''};
  return change;
}

export function compilePlayerEffect(effect,source) {
  if (effect.target && !['allPlayers','satisfyingPlayers'].includes(effect.target)) return false;
  if (effect.type==='player-traits') {
    if (!['add','remove'].includes(effect.operator)) return false;
    const names=rows(effect.value);
    if (!names.length || !names.every(name=>has(source.traits,name))) return false;
    effect.changes=names.map(name=>compileChange(source,effect.operator,name,source.traits[name]));
    return !effect.changes.includes(null);
  }
  if (!['add','subtract'].includes(effect.operator) || !Number.isFinite(effect.value)) return false;
  if (effect.type==='player-resource') return has(source.resourceSettings,effect.resource);
  if (effect.type==='player-attribute' && source.attributeSettings?.attributeNames?.includes(effect.attribute)) {
    const attr={attribute:effect.attribute,modifier:effect.operator==='add' ? effect.value : -effect.value};
    effect.changes=[compileChange(source,'add',null,{attributes:[attr]})];
    return !!effect.changes[0];
  }
  return false;
}

// Only complete literal assignment lists. A single unknown statement disables the whole script.
export function literalStorageWrites(script) {
  if (!script || typeof script!=='string') return null;
  const writes=[];
  for (const line of script.trim().split(/\r?\n/)) {
    const match=/^storage\.([a-zA-Z_]\w*)\s*=\s*(true|false|-?\d+(?:\.\d+)?|'[^'\\]*'|"[^"\\]*");?$/.exec(line.trim());
    if (!match || ['__proto__','prototype','constructor'].includes(match[1])) return null;
    const raw=match[2];
    let value;
    try { value=raw.startsWith("'") ? raw.slice(1,-1) : JSON.parse(raw); }
    catch { return null; }
    if (typeof value==='number' && !Number.isFinite(value)) return null;
    writes.push({type:'write-'+typeof value,key:match[1],operator:'set',value});
  }
  return writes;
}

// Recognize only two complete guard/action pairs. Tokens are matched in order, with
// identical quoted quest IDs on each side. No identifiers or expressions are evaluated.
function guardedQuests(script) {
  const lex = /\s*(?:"([^"\r\n\\]*)"|'([^'\r\n\\]*)'|([A-Za-z]+|!==|[!.,;:(){}[\]]))/y;
  const tokens=[];
  let offset=0;
  while (offset<script.length) {
    lex.lastIndex=offset;
    const token=lex.exec(script);
    if (!token) return null;
    tokens.push(token[3] ?? {literal:token[1] ?? token[2]});
    offset=lex.lastIndex;
  }
  let at=0;
  const take=(...expected)=>expected.every(item=>tokens[at++]===item);
  const quoted=literal=>tokens[at++]?.literal===literal;
  const effects=[];
  while (at<tokens.length) {
    if (!take('if','(')) return null;
    const init=tokens[at]==='!';
    if (init && !(take('!','[') && quoted('available') && take(',') && quoted('accepted') && take(',') &&
        quoted('completed') && take(']','.','includes','('))) return null;
    if (!(take('check','(','{','type',':') && quoted('quest-status') && take(',','questId',':'))) return null;
    const id=tokens[at++]?.literal;
    if (!id || !take('}',')')) return null;
    if (init ? !take(')') : !(take('!==') && quoted('completed'))) return null;
    if (!take(')','effects','.','push','(','{','type',':')) return null;
    const type=init ? 'quest-init' : 'quest-progress';
    if (!quoted(type)) return null;
    if (init ? !(take(',','operator',':') && quoted('set') && take(',','value',':')) : !take(',','questId',':')) return null;
    if (!quoted(id) || !take('}',')')) return null;
    effects.push({type,questId:id,questGuard:init ? 'not-offered' : 'active'});
    if (tokens[at]===';') at++;
  }
  return effects.length ? effects : null;
}

export function mapScript(script) {
  if (typeof script!=='string' || script.length>16000) return null;
  const text=script.trim();
  if (!text) return null;
  const assignments=literalStorageWrites(text);
  if (assignments) return {mapping:'storage-literals',effects:assignments};
  const effects=text.startsWith('if') && guardedQuests(text);
  return effects ? {mapping:'quest-guards',effects} : null;
}
