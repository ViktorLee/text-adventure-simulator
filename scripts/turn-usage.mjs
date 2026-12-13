// Only keep numeric usage and routing labels. Never retain prompts, story or session IDs.
const routes = new Map([
  ['/gm/dm-turn', 'gm'], ['/gm/turn', 'writer'], ['/gm/opening-plan', 'opening'],
  ['/gm/action-assessment', 'action'], ['/gm/world-agency-plan', 'world'],
  ['/gm/state-trigger-assessment', 'trigger']
]);
function count(value) {
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) value = Number(value);
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export function usageCounters(usage = {}) {
  const input = count(usage.input_tokens ?? usage.prompt_tokens);
  const output = count(usage.output_tokens ?? usage.completion_tokens);
  const cached = count(usage.cached_input_tokens ?? usage.input_tokens_details?.cached_tokens ?? usage.prompt_tokens_details?.cached_tokens);
  const reasoning = count(usage.reasoning_output_tokens ?? usage.reasoning_tokens ?? usage.output_tokens_details?.reasoning_tokens ?? usage.completion_tokens_details?.reasoning_tokens);
  const total = count(usage.total_tokens) ?? (input != null && output != null ? input + output : null);
  return { input, output, cached, reasoning, total };
}

export function createTurnUsage() {
  const turns = new Map();
  const requests = new WeakMap();
  function register(signal, path, header) {
    const match = /^(\w[\w-]{0,79}):(opening|turn|rewrite):(\d{1,10})$/.exec(header || '');
    if (!match || !routes.has(path)) return;
    requests.set(signal, { key: header, kind: match[2], turn: Number(match[3]), stage: routes.get(path) });
  }
  async function invoke(provider, args) {
    const [payload, config, instruction] = args;
    const request = requests.get(config?.signal);
    if (!request) return provider(...args);
    const { key, kind, turn } = request;
    const entry = turns.get(key) || { kind, turn, calls: [] };
    turns.delete(key);
    turns.set(key, entry);
    if (turns.size > 20) turns.delete(turns.keys().next().value);
    let stage = request.stage;
    if (stage === 'trigger') {
      if (payload.storyReview) stage = payload.conditions?.length || payload.questRewards?.length ? 'combined' : 'review';
      else if (!payload.history && !payload.currentStory && payload.attempt) stage = 'planning';
    }
    if (stage === 'writer' && instruction?.kind === 'narrative-regeneration') stage = 'regenerate';
    const row = { stage, model: String(config.model || '').slice(0, 100), backend: config.backend,
      effort: config.reasoningEffort, status: 'running', started: Date.now(), ...usageCounters() };
    entry.calls.push(row);
    (request.rows ||= []).push(row);
    let result;
    try {
      result = await provider(...args);
      row.status = 'returned';
      if (stage === 'gm') {
        const reply = result?.value ?? result?.draft;
        if (reply && typeof reply === 'object' && !Array.isArray(reply)) {
          const kind = reply.kind || (reply.actions ? 'execute' : reply.queries ? 'query' : 'finish');
          if (['query','execute','finish','clarify'].includes(kind)) row.decision = kind;
        }
      }
      return result;
    } catch (error) {
      result = error?.generationResult || error;
      row.status = config.signal.aborted ? 'cancelled' : 'failed';
      throw error;
    } finally {
      row.ms = count(result?.latencyMs) ?? Math.max(0, Date.now() - row.started);
      Object.assign(row, usageCounters(result?.usage || {}));
      if (result?.model) row.model = String(result.model).slice(0, 100);
    }
  }
  function snapshot() {
    return Array.from(turns.values()).reverse().map(({ kind, turn, calls }) => {
      const sums = {};
      for (const field of ['total', 'input', 'output', 'cached', 'reasoning', 'ms']) {
        const values = calls.map(row => row[field]).filter(Number.isFinite);
        sums[field] = values.length ? values.reduce((a,b) => a+b, 0) : null;
        if (values.length && values.length < calls.length) sums.partial = [...(sums.partial || []), field];
      }
      return { kind, turn, calls: calls.map(row => ({...row})), ...sums };
    });
  }
  function validated(signal, attempts) {
    const rows = requests.get(signal)?.rows || [];
    rows.forEach((row, i) => {
      if (row.status === 'returned' && attempts[i]?.result?.hardValidationPassed === false) row.status = 'invalid';
    });
  }
  return { register, invoke, snapshot, validated };
}
