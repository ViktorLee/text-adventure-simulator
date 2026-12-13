// Published games use entity components. Editor exports group definitions by name.
const sections = {
  Realm:'realms',Region:'regions',Location:'locations',Faction:'factions',WorldVoice:'worldVoices',
  NPC:'npcs',WorldLore:'worldLore',StoryStart:'storyStarts',ItemDefinition:'itemTypes',
  Ability:'abilities',Skill:'skills',Trait:'traits',TraitCategory:'traitCategories',NPCType:'npcTypes',
  Resource:'resourceSettings',Quest:'quests',NarrativeEvent:'narrativeEvents',TriggerDefinition:'triggers',
  QuestTrigger:'questTriggers',GameMode:'gameModes',Arc:'arcs',PremadeCharacter:'premadeCharacters'
};
const runtimeOnly = new Set(('entities embeddings gameConfig studioSession chatLog roomSettings eventStream ' +
  'nextWorldTick summaryViews memoryStore journalEvents embeddingModel embeddingDimension').split(' '));

// Only world definitions belong in provenance. Exclude play state, the party and account metadata.
export function definitionOf(state) {
  const result = Object.fromEntries(Object.entries(state).filter(([key]) => !runtimeOnly.has(key)));
  if (state.entities) result.entities = Object.fromEntries(Object.entries(state.entities)
    .filter(([,e])=>!e.components?.Party));
  return result;
}

const referenceFields = new Set(('currentLocation currentArea location region realm locations locationAreas startingPartyNPCs '+
  'npc npcId npcType faction factions firstQuest questId questLocation questSource trait traitId traits skill skills ability abilities '+
  'paths unlockedBy excludedBy item itemType startingItems typeId npcIds').split(' '));
const referenceConditions = new Set(['player-traits','player-item','party-location','party-region','party-area','party-realm',
  'story-start','quest-init','quest-progress','quests-completed','npc-location','npc-area','npc-placement','npc-in-party']);
function replaceReferences(value, names, isRef=false) {
  if (Array.isArray(value)) return value.map(item=>replaceReferences(item,names,isRef));
  if (!value || typeof value !== 'object') return isRef ? names.get(value) ?? value : value;
  const result = Object.entries(value).map(([key,v])=>{
    const mapped = isRef ? names.get(key) ?? key : key;
    const reference = referenceFields.has(key) || (key==='value' && referenceConditions.has(value.type));
    return [mapped,replaceReferences(v,names,reference)];
  });
  if (new Set(result.map(([key])=>key)).size !== result.length) throw Error('同名引用冲突，保留原始定义。');
  return Object.fromEntries(result);
}

export function adaptWorld(state, meta={}) {
  const definition = definitionOf(state);
  const registry = [];
  const unknown = Object.create(null);
  if (!Number.isInteger(state?.heroesVersion)) throw Error('缺少世界版本。');
  if (!state.entities && state.locations && state.storyStarts) return {source:definition,registry,unknown};
  const groups = Object.fromEntries(Object.keys(sections).map(k => [k,[]]));
  const areas = new Map();
  const names = new Map();
  const out = Object.fromEntries(Object.entries(state).filter(([key]) => !runtimeOnly.has(key)));
  const entities = Object.values(definition.entities || {}).sort((a,b) =>
    (a.components.Order?.order ?? 0) - (b.components.Order?.order ?? 0));
  for (const {id,components:c} of entities) {
    if (c.Party) continue;
    const k = c.Area ? 'Area' : Object.keys(groups).find(k => c[k]);
    const components=Object.keys(c);
    const section=k==='Area' ? 'areas' : sections[k] || null;
    const common = ['Order','Name','Template','Description','Transform','MemoryEmbedding','Place','Discovery','Secrets',
      'SceneImages','NPCLevelRange','PlacePaths','DetailGeneration','CircleCollider2D','FactionPresence','StartingItems'];
    for (const type of components) if (!common.includes(type) && !Object.hasOwn(sections,type) && type!=='Area')
      unknown[type] = (unknown[type] || 0) + 1;
    registry.push({id,section,key:['NarrativeEvent','WorldVoice'].includes(k) ? id : c.Name?.name || c[k]?.name || id,
      ...(c.Area ? {parent:c.Area.parentLocation} : {}), components});
    if (!k) continue;
    const name = c.Name?.name || c[k].name || id;
    if (!['NarrativeEvent','WorldVoice'].includes(k) && name !== id) names.set(id,name);
    if (c.Area) {
      const parent = c.Area.parentLocation;
      if (!areas.has(parent)) areas.set(parent,[]);
      areas.get(parent).push({id,name,c});
    } else groups[k].push({id,name,c});
  }
  for (const [kind,section] of Object.entries(sections)) {
    const rows = [];
    for (const {id,name,c} of groups[kind]) {
      let key = name;
      let row = {name,...c[kind]};
      if (['Realm','Region','Location','Faction'].includes(kind)) {
        row = {name,basicInfo:c.Description?.text,hiddenInfo:c.Secrets?.text,
          known:c.Discovery?.initialKnown ?? false,images:c.SceneImages,
          minLevel:c.NPCLevelRange?.min,maxLevel:c.NPCLevelRange?.max};
        if (c.Faction) Object.assign(row,c.Faction);
        if (c.Region) Object.assign(row,c.Region.gridPosition,{realm:c.Region.parentRealm});
        if (c.Location) {
          const children = areas.get(id) || [];
          children.sort((a,b) => Number(b.id===c.Location.entryAreaId)-Number(a.id===c.Location.entryAreaId));
          if (new Set(children.map(x=>x.name)).size!==children.length) throw Error('同名区域冲突 '+name);
          const {x,y} = c.Transform.position;
          Object.assign(row,{x,y,region:c.Location.parentRegion,radius:c.CircleCollider2D?.radius,
            ...c.DetailGeneration,factions:c.FactionPresence?.factionIds || [],
            areas:Object.fromEntries(children.map(({name,c})=>[name,{
              description:c.Description?.text, paths:c.PlacePaths?.placeIds || [],images:c.SceneImages
            }]))});
          areas.delete(id);
        }
      } else if (c.WorldLore) row = {text:c.Description?.text};
      else if (c.WorldVoice) { key=id; row=c.WorldVoice; }
      else if (c.NarrativeEvent) {
        key=id;
        const {status,turnsActive,...event}=c.NarrativeEvent;
        row={title:name,...event};
      } else if (c.Quest) {
        const {status,creationTick,contentOrigin,...quest}=row;
        row={...quest,initialStatus:status};
      } else if (c.NPC) {
        delete row.embeddingId;
      } else if (c.Description) row.description=c.Description.text;
      if (c.StartingItems) row.startingItems=c.StartingItems.items;
      rows.push([key,replaceReferences(row,names)]);
    }
    out[section] = kind==='PremadeCharacter' ? rows.map(([,v])=>v) : Object.fromEntries(rows);
    if (Object.keys(out[section]).length !== rows.length) throw Error('同名记录冲突 ' + section);
  }
  if (areas.size || !groups.Location.length || !groups.StoryStart.length) throw Error('地点或开局数据不完整。');
  if (!out.mods?.length && meta.shortId) out.mods=[{shortId:meta.shortId,version:meta.publishedVersion}];
  return {source:out,registry,unknown,definition};
}
