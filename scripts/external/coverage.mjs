// A compilation inventory. Never interpret an opening check as gameplay coverage.
export function coverage(source,ir,adapted) {
  const issues = [];
  const group = kind => {
    const rows = ir.triggers.filter(t=>t.sourceKind===kind);
    const reasons = Object.create(null);
    for (const t of rows) {
      if (t.runtimeStatus==='active') continue;
      const reason = t.diagnostics?.[0]?.code || 'unknown';
      reasons[reason]=(reasons[reason]||0)+1;
      issues.push({kind,key:t.sourceKey,reason,message:t.diagnostics?.[0]?.message,source:t.sourceRefs?.[0]});
    }
    return {total:rows.length,active:rows.filter(t=>t.runtimeStatus==='active').length,reasons};
  };
  const triggers=group('trigger'),questTriggers=group('quest-trigger');
  const conditions=Object.create(null),effects=Object.create(null);
  const count=(rows,dest)=>{for (const row of rows || []) dest[row.type]=(dest[row.type]||0)+1;};
  for (const t of [...Object.values(source.triggers||{}),...Object.values(source.questTriggers||{})]) {
    count(t.conditions,conditions); count(t.effects,effects);
  }
  for (const row of [...Object.values(source.quests||{}),...Object.values(source.narrativeEvents||{})]) count(row.onCompleteEffects,effects);
  for (const row of ir.narrativeEvents || []) for (const d of row.diagnostics || [])
    issues.push({kind:'event',key:row.id,reason:d.code,source:d.sourceRefs?.[0]});
  for (const q of ir.quests || []) {
    const authored=q.data.onCompleteEffects || [];
    const compiled=q.data.compiledCompletionEffects || [];
    if (authored.length>compiled.length) issues.push({kind:'quest',key:q.id,reason:'partial-completion',
      missing:authored.length-compiled.length,source:q.sourceRefs?.[0]});
  }
  const summary = kind => new Set(issues.filter(i=>i.kind===kind).map(i=>i.key)).size;
  return {format:1,heroesVersion:source.heroesVersion,entitiesWithComponents:adapted?.registry?.length || 0,
    partialEvents:summary('event'),partialQuests:summary('quest'),
    literalScripts:ir.triggers.filter(t=>t.scriptMapping==='storage-literals').length,
    guardedQuestScripts:ir.triggers.filter(t=>t.scriptMapping==='quest-guards').length,
    unknownComponents:adapted?.unknown || {},triggers,questTriggers,conditions,effects,issues};
}
