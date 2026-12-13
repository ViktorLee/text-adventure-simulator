(function (global) {
  function create({ baseUrl, storage, onStatus, fetch: request = global.fetch.bind(global) }) {
    let settings = { version: 1, preferences: {}, translation: {} };
    let ready = false;
    let queue = Promise.resolve();
    const keys = {
      'text-adventure-display-language-v1': ['enabled', 'chinese', 'original'],
      'text-adventure-original-on-hover-v1': ['originalOnHover', 'visible', 'hidden'],
      'text-adventure-translation-panel-v1': ['progressPanel', 'visible', 'hidden']
    };
    async function exchange(body) {
      const response = await request(baseUrl + '/settings/game', { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(10000) });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || 'Settings request failed');
      return result.settings;
    }
    function save(patch) {
      onStatus('saving');
      queue = queue.then(async () => {
        if (!ready) throw new Error('Settings have not loaded. Reload after starting the local service.');
        await exchange({ settings: patch });
        onStatus('saved');
      }).catch(error => onStatus('error', error.message));
      return queue;
    }
    return {
      async load() {
        try {
          let loaded = await exchange();
          if (!loaded) {
            let preferences = {};
            try { preferences = JSON.parse(storage?.getItem('text-adventure-simulator.preferences.v1') || '{}'); } catch {}
            const translation = {};
            for (const [key, [field, , off]] of Object.entries(keys)) {
              try { translation[field] = storage?.getItem(key) !== off; } catch { translation[field] = true; }
            }
            loaded = await exchange({ initialize: true, settings: { preferences, translation } });
          }
          settings = loaded;
          ready = true;
          onStatus('saved');
        } catch (error) { onStatus('error', error.message); }
      },
      preferences: () => settings.preferences,
      setPreferences(value) { settings.preferences = value; return save({ preferences: value }); },
      getItem(key) { const [field, on, off] = keys[key]; return settings.translation[field] === false ? off : on; },
      setItem(key, value) { const [field, , off] = keys[key]; settings.translation[field] = value !== off; return save({ translation: { [field]: value !== off } }); }
    };
  }
  global.TextAdventureGameSettings = { create };
})(globalThis);
