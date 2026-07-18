(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const storyFeed = $('#storyFeed');
  const storyStage = $('#storyStage');
  const suggestions = $('#storySuggestions');
  const actionInput = $('#actionInput');
  const dialogueLayer = $('#dialogueLayer');
  const dialogueBox = $('#dialogueBox');
  const dialoguePortrait = $('#dialoguePortrait');
  const dialogueSpeaker = $('#dialogueSpeaker');
  const dialogueDelivery = $('#dialogueDelivery');
  const dialogueText = $('#dialogueText');
  const quickSheet = $('#quickSheet');
  const detailSheet = $('#detailSheet');
  const questLayer = $('#questAcquisitionLayer');
  const settingsLayer = $('#settingsLayer');
  const settingsPanel = $('#settingsPanel');
  const mainMenu = $('#mainMenu');
  const appShell = $('#appShell');
  const mapViewport = $('#mapViewport');
  const mapCanvas = $('#mapCanvas');
  const SETTINGS_STORAGE_KEY = 'text-adventure-simulator.preferences.v1';
  const READING_THEMES = new Set(['warm', 'slate', 'pine']);
  const AI_BRIDGE_URL = window.location.protocol === 'file:'
    ? 'http://127.0.0.1:4173'
    : window.location.origin;
  const DEFAULT_AI_MODEL = 'gpt-5.6-sol';
  let AI_MODEL_REASONING_LEVELS = Object.freeze({
    'gpt-5.6-sol': Object.freeze({ defaultEffort: 'low', efforts: Object.freeze(['low','medium','high','xhigh','max','ultra']) }),
    'gpt-5.6-terra': Object.freeze({ defaultEffort: 'medium', efforts: Object.freeze(['low','medium','high','xhigh','max','ultra']) }),
    'gpt-5.6-luna': Object.freeze({ defaultEffort: 'medium', efforts: Object.freeze(['low','medium','high','xhigh','max']) }),
    'gpt-5.5': Object.freeze({ defaultEffort: 'medium', efforts: Object.freeze(['low','medium','high','xhigh']) })
  });
  const uiEnglish = {
    'app.name': 'Storyrealm', 'app.title': 'Storyrealm · Local text adventure',
    'nav.info': 'Information panels', 'nav.main': 'Main actions',
    'nav.character': 'Character', 'nav.journal': 'Journal', 'nav.map': 'Map', 'nav.save': 'Save', 'nav.settings': 'Settings',
    'common.close': 'Close',
    'scene.pulse': 'Scene pulse', 'scene.people': 'World activity', 'scene.current': 'Current scene', 'scene.exploring': 'Exploring',
    'panel.character': 'Character panel', 'panel.portraitPending': 'Character art pending', 'panel.status': 'Status', 'panel.knownInfo': 'Known information',
    'panel.journal': 'Journal panel', 'panel.map': 'Map panel',
    'tabs.overview': 'Overview', 'tabs.traits': 'Traits', 'tabs.abilities': 'Skills', 'tabs.items': 'Items',
    'journal.kicker': 'Traceable records', 'journal.title': 'Adventure journal', 'journal.quests': 'Quests', 'journal.timeline': 'Timeline',
    'journal.people': 'People', 'journal.places': 'Places', 'journal.empty': 'Accepted quests will be recorded here.',
    'story.label': 'Story', 'story.visualPending': 'Scene art pending', 'story.currentCast': 'Characters in the current scene',
    'party.members': 'Party members', 'party.label': 'Party',
    'map.title': 'Area map', 'map.current': 'Current location', 'map.quest': 'Quest location', 'map.inspect': 'Select a location for details',
    'actions.presets': 'Suggested story actions', 'actions.tools': 'Action tools', 'actions.abilities': 'Skills', 'actions.items': 'Items',
    'actions.input': 'Enter an action', 'actions.placeholder': 'Describe what you want to do…',
    'actions.prototype': 'Suggested actions are also available above', 'actions.send': 'Send action', 'objective.current': 'Current objective',
    'quest.seal': 'Quest', 'quest.new': 'New quest', 'quest.source': 'Quest source', 'quest.later': 'Decide later', 'quest.accept': 'Accept quest',
    'dialogue.continue': 'Continue · click the empty area to advance', 'dialogue.skip': 'Skip this line',
    'sheet.available': 'Available now', 'sheet.details': 'Details', 'sheet.questDetails': 'Quest details',
    'settings.kicker': 'Preferences', 'settings.title': 'Settings',
    'settings.subtitle': 'Play preferences and session details.', 'settings.categories': 'Settings categories',
    'settings.game': 'Game', 'settings.gameHint': 'Play & interaction', 'settings.aiEngine': 'AI engine', 'settings.aiEngineHint': 'Models & usage',
    'settings.display': 'Display', 'settings.displayHint': 'Text & language',
    'settings.audio': 'Audio', 'settings.audioHint': 'Music & narration', 'settings.tools': 'Session tools', 'settings.toolsHint': 'Inspect & record',
    'settings.prototypeVersion': 'Version', 'settings.leave': 'Leave game',
    'settings.leaveConfirm': 'Stop the local game and AI services, then leave?', 'settings.leaveEnding': 'Stopping services…',
    'settings.gameKicker': 'Game experience', 'settings.gameTitle': 'Turns & interaction',
    'settings.gameCopy': 'Only options that affect the current prototype are shown.', 'settings.flow': 'Play flow',
    'settings.savedLocal': 'Saved in this browser', 'settings.sessionRules': 'Session rules', 'settings.nextSession': 'For future dynamic sessions',
    'settings.gameMode': 'Play focus', 'settings.gameModeHint': 'Sets the experience the narration prioritizes',
    'settings.gameModeBalanced': 'Balanced adventure', 'settings.gameModeCharacter': 'Character-driven', 'settings.gameModeHighStakes': 'High-stakes exploration',
    'settings.difficulty': 'Challenge intensity', 'settings.difficultyHint': 'Affects check pressure, resource costs and consequences',
    'settings.difficultyForgiving': 'Forgiving', 'settings.difficultyStandard': 'Standard', 'settings.difficultyHarsh': 'Harsh',
    'settings.rulingStyle': 'Ruling style', 'settings.rulingStyleHint': 'Balances dramatic plausibility against explicit rules',
    'settings.rulingImmersive': 'Immersion first', 'settings.rulingBalanced': 'Balanced rulings', 'settings.rulingStrict': 'Rules first',
    'settings.readingUnits': 'Reading units', 'settings.readingUnitsHint': 'Sets non-dialogue paragraphs per action; takes effect when AI narration is connected',
    'settings.aiNarration': 'AI narration test', 'settings.codexLocal': 'Local Codex',
    'settings.aiBridge': 'Local narrative bridge', 'settings.aiUnchecked': 'Not checked', 'settings.aiChecking': 'Checking',
    'settings.aiConnected': 'Connected', 'settings.aiStopped': 'Stopped', 'settings.aiBusy': 'Generating', 'settings.aiOffline': 'Not connected', 'settings.aiRequestFailed': 'Request failed',
    'settings.aiStart': 'Start bridge', 'settings.aiStop': 'Stop bridge', 'settings.aiRefresh': 'Refresh status', 'settings.aiConfiguration': 'Generation configuration',
    'settings.aiModel': 'Narrative model', 'settings.aiModelHint': 'Used for the next real AI narrative request',
    'settings.aiReasoning': 'Reasoning effort', 'settings.aiReasoningHint': 'Available levels come from the connected bridge model catalog',
    'settings.reasoningLow': 'Low · faster', 'settings.reasoningMedium': 'Medium · balanced', 'settings.reasoningHigh': 'High · deeper',
    'settings.reasoningXHigh': 'XHigh · extra deep', 'settings.reasoningMax': 'Max · maximum', 'settings.reasoningUltra': 'Ultra · automatic delegation',
    'settings.aiUsageHint': 'Every generation counts toward the signed-in account’s Codex usage. Changes apply to the next request.',
    'settings.aiProcessUsage': 'Current bridge process', 'settings.aiRealUsage': 'Actual call history',
    'settings.aiRequests': 'Requests', 'settings.aiTokens': 'Tokens', 'settings.aiAverageLatency': 'Average latency', 'settings.aiLastModel': 'Latest model',
    'settings.aiSmokeTest': 'Narrative connectivity test', 'settings.aiConsumesUsage': 'Consumes Codex usage',
    'settings.aiScenario': 'Test scenario', 'settings.aiScenarioHint': 'Fixed scenes check prose, dialogue and narrative boundaries',
    'settings.aiRunTest': 'Run one real generation', 'settings.aiOneAtATime': 'Only one generation request can run at a time.',
    'settings.aiNeverRun': 'Not run yet', 'settings.aiTestPlaceholder': 'The generated result will appear here.',
    'settings.aiGenerating': 'Generating…', 'settings.aiTestFailed': 'Generation failed',
    'settings.reset': 'Reset', 'settings.resetReadingUnits': 'Reset reading units',
    'settings.resetFontSize': 'Reset story font size', 'settings.resetLineHeight': 'Reset story line spacing', 'settings.resetMeasure': 'Reset text width',
    'settings.turnFlow': 'Turn progression', 'settings.autoplay': 'Autoplay dialogue',
    'settings.autoplayHint': 'Play character lines in sequence without advancing each one', 'settings.stageDirections': 'Show dialogue stage directions',
    'settings.stageDirectionsHint': 'Show lightweight tone and expression cues beside character names', 'settings.characterColors': 'Show character colors',
    'settings.characterColorsHint': 'Use character colors for names in the main story text', 'settings.guidance': 'Show interaction hints',
    'settings.guidanceHint': 'Keep helper text for input, map and dialogue controls',
    'settings.livingWorld': 'Allow the world to evolve', 'settings.livingWorldHint': 'Off-screen characters and events continue developing between turns',
    'settings.storyLanguageCopy': 'UI language does not translate narration, dialogue, quest prose or world names.',
    'settings.displayKicker': 'Display preferences', 'settings.displayTitle': 'Interface & reading',
    'settings.displayCopy': 'Interface language and story typography are independent.', 'settings.uiLanguage': 'Interface language',
    'settings.uiLanguageHint': 'Changes navigation, panels, buttons and status labels only',
    'settings.theme': 'Reading theme', 'settings.themeHint': 'Sets surfaces, text and interface accents',
    'settings.themeWarm': 'Warm gold', 'settings.themeWarmHint': 'Warm text, gold accents',
    'settings.themeSlate': 'Soft gray', 'settings.themeSlateHint': 'Calm gray-blue tones',
    'settings.themePine': 'Pine green', 'settings.themePineHint': 'Soft green for long reads', 'settings.reading': 'Story typography',
    'settings.previewLive': 'Live preview', 'settings.fontSize': 'Story font size', 'settings.fontSizeHint': 'Adjusts the main story text only',
    'settings.lineHeight': 'Story line spacing', 'settings.lineHeightHint': 'Controls the density of long passages',
    'settings.measure': 'Text column width', 'settings.measureHint': 'Adjusts the maximum width of centered story text',
    'settings.accessibility': 'Readability', 'settings.motion': 'Reduce motion', 'settings.motionHint': 'Disable movement and fade animations',
    'settings.contrast': 'High-contrast text', 'settings.contrastHint': 'Brighten secondary and subtle labels',
    'settings.audioKicker': 'Audio', 'settings.audioTitle': 'Audio system placeholder',
    'settings.audioCopy': 'Music, ambience, narration and character voices will be managed here when audio is connected.',
    'settings.audioUnavailable': 'Audio is not connected in this version',
    'settings.audioUnavailableHint': 'This page keeps a stable information hierarchy without showing controls that cannot work.',
    'settings.planned': 'Planned', 'settings.toolsKicker': 'Session tools', 'settings.toolsTitle': 'Inspect current session',
    'settings.toolsCopy': 'Confirm the current location, objective, turn and save status.', 'settings.turn': 'Current turn',
    'settings.location': 'Current location', 'settings.objective': 'Tracked objective', 'settings.checkpoint': 'Latest checkpoint',
    'settings.notCreated': 'Not created', 'settings.createCheckpoint': 'Create checkpoint',
    'settings.createCheckpointHint': 'Record the current prototype state', 'settings.copySummary': 'Copy session summary',
    'settings.copySummaryHint': 'For handoff or issue reports', 'settings.toolsBoundaryTitle': 'Lightweight session inspection',
    'settings.toolsBoundaryCopy': 'This page gathers current session information without arbitrary state editing.',
    'turn.format': 'Turn {turn}', 'toast.checkpoint': 'Checkpoint created', 'toast.saved': 'Saved',
    'toast.summaryCopied': 'Session summary copied', 'toast.sessionTools': 'Session tools',
    'toast.copyFailed': 'Unable to copy the summary', 'toast.prototype': 'Prototype',
    'toast.customAction': 'That action does not match the current situation yet.',
    'ui.playerAction': 'Player action', 'ui.waiting': 'Waiting for your action', 'ui.turnEvent': 'Turn event',
    'ui.viewQuest': 'View quest', 'ui.use': 'Use', 'ui.source': 'Source', 'ui.currentSkills': 'Current skills',
    'ui.carriedItems': 'Carried items', 'ui.skills': 'Skills', 'ui.items': 'Items', 'ui.currentLocation': 'Current location',
    'ui.questLocation': 'Quest location', 'ui.travel': 'Travel', 'ui.travelConfirm': 'Confirm travel',
    'ui.cancel': 'Cancel', 'ui.confirmTravel': 'Confirm travel', 'ui.followup': 'Next', 'ui.health': 'Health', 'ui.dead': 'Dead',
    'ui.goTo': 'Go to {name}', 'ui.confirmLeave': 'Leave the current location and travel to {name}?', 'ui.arrived': 'Arrived at {name}',
    'ui.settlement': 'Settlement', 'ui.expandSummary': 'Expand milestone summary', 'ui.collapseSummary': 'Collapse milestone summary',
    'ui.skillSheetCopy': 'Names, categories, ranks and use actions are shown directly. Expand an entry for details and source.',
    'ui.itemSheetCopy': 'Names, categories, rarity colors and use actions are shown directly. Expand an entry for details and source.',
    'journal.milestones': 'Major milestones', 'journal.milestonesCopy': 'Only changes that affect quests, people or places are kept here. Expand an entry for its short summary.',
    'journal.questArchive': 'Quest archive', 'journal.questArchiveCopy': 'Accepted, deferred and completed quests remain here.',
    'journal.noQuest': 'No recordable quest has appeared yet.', 'journal.peopleArchive': 'People archive',
    'journal.peopleArchiveCopy': 'Select a person to open the full character card.', 'journal.placeRecords': 'Place records',
    'journal.placeRecordsCopy': 'Known places update as the investigation progresses. Select one to open it in the map panel.'
  };
  Object.assign(uiEnglish, {
    'menu.kicker': 'Local text adventure',
    'menu.tagline': 'Load a world, then write a story that belongs only to you.',
    'menu.navigation': 'Main menu',
    'menu.enter': 'Enter game',
    'menu.enterHint': 'Continue the current local demo session',
    'menu.library': 'Library',
    'menu.libraryHint': 'Manage world packages and local saves',
    'menu.settings': 'Settings',
    'menu.settingsHint': 'Adjust language, display, and the AI engine',
    'menu.exitHint': 'Close this page and the local game service',
    'menu.localFirst': 'Worlds and saves stay on this device',
    'menu.back': 'Back to main menu',
    'menu.return': 'Main menu',
    'menu.libraryKicker': 'Worlds & sessions',
    'menu.libraryCopy': 'Import worlds, inspect content, and manage adventures stored on this device.',
    'settings.library': 'Library',
    'settings.libraryHint': 'Worlds & saves',
    'library.categories': 'Library sections',
    'library.overview': 'Overview',
    'library.worlds': 'Worlds',
    'library.import': 'Convert',
    'library.saves': 'Saves',
    'library.localTitle': 'Local library',
    'library.localHint': 'Deterministic scripts, with no narrative-model calls',
    'library.refresh': 'Refresh',
    'library.installedWorlds': 'Installed worlds',
    'library.activeSaves': 'Available saves',
    'library.trashCount': 'Trash',
    'library.worldDirectory': 'World directory',
    'library.saveDirectory': 'Save directory',
    'library.checking': 'Reading local library…',
    'library.worldBrowser': 'World browser',
    'library.worldBrowserHint': 'Inspect manifests, starts, and entity indexes',
    'library.selectWorld': 'Select a world',
    'library.selectWorldHint': 'Details will appear here.',
    'library.worldDetails': 'World details',
    'library.openingWorld': 'Opening world…',
    'library.converter': 'External world converter',
    'library.converterHint': 'Select an exported JSON file and build a local world package with fixed rules',
    'library.noAi': '0 AI calls',
    'library.sourceFile': 'Source file',
    'library.chooseJsonHint': 'Choose a External world JSON file',
    'library.chooseFile': 'Choose file',
    'library.worldId': 'World ID',
    'library.worldTitle': 'Display name',
    'library.worldVersion': 'World version',
    'library.language': 'Content language',
    'library.unspecified': 'Unspecified',
    'library.refreshExisting': 'Refresh matching world',
    'library.refreshExistingHint': 'Rebuild the base layer while preserving local changes in overrides',
    'library.startConversion': 'Start conversion',
    'library.awaitingFile': 'Waiting for a file',
    'library.saveManager': 'Save manager',
    'library.saveManagerHint': 'Copy, trash, and restore locally',
    'library.saveCurrent': 'Save current demo',
    'library.currentSaves': 'Current saves',
    'library.trash': 'Trash',
    'library.searchPlaceholder': 'Search names or IDs',
    'library.allKinds': 'All types',
    'library.search': 'Search',
    'library.validate': 'Validate',
    'library.copy': 'Copy',
    'library.moveToTrash': 'Trash',
    'library.restore': 'Restore'
  });
  const originalUiValues = new WeakMap();
  let uiLocale = 'zh-CN';
  const rangeRefreshers = [];
  let lastCheckpointAt = '';

  function t(key, zhText) {
    return uiLocale === 'en' ? (uiEnglish[key] || zhText) : zhText;
  }

  function rememberUiValue(node, attribute) {
    const saved = originalUiValues.get(node) || {};
    if (!(attribute in saved)) saved[attribute] = attribute === 'textContent' ? node.textContent : node.getAttribute(attribute);
    originalUiValues.set(node, saved);
    return saved[attribute];
  }

  function applyUiLanguage(locale, { persist = true, refresh = true } = {}) {
    uiLocale = locale === 'en' ? 'en' : 'zh-CN';
    document.documentElement.lang = uiLocale;
    document.title = t('app.title', '叙界 · 本地文字冒险');
    $$('[data-i18n]').forEach(node => {
      const original = rememberUiValue(node, 'textContent');
      node.textContent = uiLocale === 'en' ? (uiEnglish[node.dataset.i18n] || original) : original;
    });
    [['data-i18n-aria', 'aria-label'], ['data-i18n-placeholder', 'placeholder']].forEach(([dataAttribute, attribute]) => {
      $$('[' + dataAttribute + ']').forEach(node => {
        const original = rememberUiValue(node, attribute);
        const key = node.getAttribute(dataAttribute);
        node.setAttribute(attribute, uiLocale === 'en' ? (uiEnglish[key] || original) : original);
      });
    });
    $$('[data-ui-language]').forEach(button => {
      const active = button.dataset.uiLanguage === uiLocale;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const activeSettingsTab = $('[data-settings-tab].active')?.dataset.settingsTab;
    if (activeSettingsTab) renderSettingsHeader(activeSettingsTab);
    rangeRefreshers.forEach(refreshRange => refreshRange({ persist: false }));
    if (refresh) {
      renderJournalTab(activeJournalTab);
      renderMapDetail(currentLocationId);
      renderSessionTools();
      if (libraryUiInitialized) refreshActiveLibraryView();
    }
    if (persist) savePreferences();
  }

  function applyReadingTheme(theme, { persist = true } = {}) {
    const nextTheme = READING_THEMES.has(theme) ? theme : 'warm';
    document.documentElement.dataset.theme = nextTheme;
    $$('[data-theme-option]').forEach(button => {
      const active = button.dataset.themeOption === nextTheme;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (persist) savePreferences();
  }
  const demo = window.DemoWorld;
  if (!demo) throw new Error('DemoWorld must load before app.js.');

  const {
    PLAYER_ID,
    COMPANION_ID,
    colors,
    portraits,
    skillCatalog,
    itemCatalog,
    traitDetails,
    traitSources,
    mapLocations,
    areaDefinitions
  } = demo;

  let gameState = demo.createInitialState();
  let characters = gameState.characters;
  let knownCharacterIds = new Set(gameState.knownCharacterIds);
  let timelineRecords = gameState.timeline;

  const narrativeTokens = Object.values(characters)
    .flatMap(profile => [profile.shortName, profile.name, ...(profile.aliases || [])]
      .filter(Boolean)
      .map(token => [token, profile.color]))
    .sort((left, right) => right[0].length - left[0].length);
  const narrativeTokenColors = new Map(narrativeTokens);
  function escapeNarrativeToken(token) {
    return token.replace(/[-/\\^$*+?.()|[\]{}]/g, match => '\\' + match);
  }

  const narrativeTokenPattern = new RegExp(
    narrativeTokens.map(([token]) => escapeNarrativeToken(token)).join('|'),
    'g'
  );

  function setNarrativeText(node, text, { expandPlayerName = false } = {}) {
    const playerName = characters[PLAYER_ID].shortName;
    const content = expandPlayerName ? String(text || '').replaceAll('你', playerName) : String(text || '');
    node.replaceChildren();
    let cursor = 0;
    for (const match of content.matchAll(narrativeTokenPattern)) {
      const index = match.index ?? 0;
      if (index > cursor) node.append(document.createTextNode(content.slice(cursor, index)));
      const character = document.createElement('span');
      character.className = 'narrative-character';
      character.style.setProperty('--character-color', narrativeTokenColors.get(match[0]));
      character.textContent = match[0];
      node.append(character);
      cursor = index + match[0].length;
    }
    if (cursor < content.length) node.append(document.createTextNode(content.slice(cursor)));
  }

  function syncStateAliases() {
    characters = gameState.characters;
    knownCharacterIds = new Set(gameState.knownCharacterIds);
    timelineRecords = gameState.timeline;
    currentLocationId = gameState.scene.locationId;
    activeSceneCastIds = demo.deriveSceneCast(gameState);
  }

  let activeProfileCharacterId = PLAYER_ID;
  let activeQueue = [];
  let queueIndex = 0;
  let queueCommit = false;
  let queueComplete = null;
  let autoplay = false;
  let autoplayTimer = null;
  let sceneStarted = false;
  let openingFinished = false;
  let storyBusy = false;
  let activeJournalTab = 'quests';
  let drawerTransitionTimer = null;
  let characterReturnToJournal = false;
  let currentLocationId = gameState.scene.locationId;
  let pendingTravelLocationId = null;
  let activeSceneCastIds = [];
  let selectedMapLocationId = gameState.scene.locationId;
  let activeQuestOfferId = null;
  let mapScale = 1;
  let mapPanX = 0;
  let mapPanY = 0;
  let mapDrag = null;

  function toast(message, accent) {
    const node = document.createElement('div');
    node.className = 'toast';
    if (accent) {
      const strong = document.createElement('b');
      strong.textContent = accent + ' ';
      node.append(strong);
    }
    node.append(document.createTextNode(message));
    $('#toastRegion').append(node);
    window.setTimeout(() => node.remove(), 2600);
  }

  function formatTurn(turn) {
    const value = String(turn).padStart(2, '0');
    return t('turn.format', '第 {turn} 回合').replace('{turn}', value);
  }
  function appendTurnMarker(turn) {
    const marker = document.createElement('div');
    marker.className = 'turn-marker';
    marker.innerHTML = '<span>' + formatTurn(turn) + '</span><i></i>';
    storyFeed.append(marker);
    return marker;
  }
  function scrollStoryTo(node) {
    node.scrollIntoView({ behavior: document.body.classList.contains('reduced-motion') ? 'auto' : 'smooth', block: 'center' });
  }
  function normalizeBeat(beat) {
    return {
      type: beat.type || 'narration',
      speaker: beat.speaker || '叙述',
      initial: beat.initial || '叙',
      color: beat.color || '#d9a657',
      portrait: beat.portrait || portraits.imor,
      delivery: beat.delivery || '叙述',
      text: beat.text || '',
      variant: beat.variant || '',
      icon: beat.icon || '!',
      title: beat.title || '事件'
    };
  }
  function appendStoryBeat(rawBeat) {
    const beat = normalizeBeat(rawBeat);
    let node;
    if (beat.type === 'dialogue') {
      node = document.createElement('div');
      node.className = 'speech-cue';
      node.style.setProperty('--character-color', beat.color);
      const avatar = document.createElement('span');
      avatar.className = 'mini-avatar';
      avatar.style.setProperty('--portrait', beat.portrait);
      avatar.textContent = beat.initial;
      const copy = document.createElement('span');
      const name = document.createElement('b');
      const delivery = document.createElement('small');
      const quote = document.createElement('q');
      name.textContent = beat.speaker;
      delivery.textContent = beat.delivery;
      setNarrativeText(quote, beat.text);
      copy.append(name, delivery, quote);
      node.append(avatar, copy);
    } else if (beat.type === 'event') {
      node = document.createElement('div');
      node.className = 'event-card ' + beat.variant;
      node.innerHTML = '<span class="event-icon">' + beat.icon + '</span><div><strong></strong><p></p></div>';
      $('strong', node).textContent = beat.title;
      setNarrativeText($('p', node), beat.text, { expandPlayerName: true });
    } else {
      node = document.createElement('p');
      node.className = 'narration';
      setNarrativeText(node, beat.text, { expandPlayerName: true });
    }
    storyFeed.append(node);
    scrollStoryTo(node);
  }

  function createActionCard(text) {
    const playerCharacter = Object.values(characters).find(character => character.partyRole === '主控角色') || characters[PLAYER_ID];
    const action = document.createElement('div');
    action.className = 'player-action';
    action.innerHTML = '<div class="player-action-copy"><strong></strong><p class="player-action-text"></p></div>';
    $('.player-action-copy strong', action).textContent = `${playerCharacter.shortName}：`;
    setNarrativeText($('.player-action-text', action), text);
    return action;
  }
  function appendWaiting() {
    $('.action-waiting', storyFeed)?.remove();
    const node = document.createElement('div');
    node.className = 'action-waiting';
    node.innerHTML = '<span></span><i></i>';
    $('span', node).textContent = t('ui.waiting', '等待你的行动');
    storyFeed.append(node);
    scrollStoryTo(node);
  }

  function updateDialogue() {
    const beat = normalizeBeat(activeQueue[queueIndex]);
    const eventMode = beat.type === 'event';
    const narratorMode = beat.type === 'narration';
    dialogueBox.classList.remove('narrator-mode','event-mode','is-dialogue-entering');
    dialogueBox.classList.toggle('narrator-mode', narratorMode);
    dialogueBox.classList.toggle('event-mode', eventMode);
    dialogueBox.dataset.variant = beat.variant;
    dialogueBox.style.setProperty('--character-color', beat.color);
    dialogueSpeaker.textContent = eventMode ? beat.title : beat.speaker;
    dialogueSpeaker.style.color = eventMode ? '' : beat.color;
    dialogueDelivery.textContent = eventMode ? t('ui.turnEvent', '回合事件') : beat.delivery;
    setNarrativeText(dialogueText, beat.text, { expandPlayerName: beat.type !== 'dialogue' });
    dialoguePortrait.style.backgroundImage = beat.portrait;
    $('span', dialoguePortrait).textContent = beat.initial;
    dialogueText.parentElement.dataset.eventIcon = eventMode ? beat.icon : '';
    if (beat.type === 'dialogue') {
      void dialogueBox.offsetWidth;
      dialogueBox.classList.add('is-dialogue-entering');
    }
    resetAutoplay();
  }

  function openBeatQueue(beats, options = {}) {
    if (!beats.length) return;
    activeQueue = beats.map(normalizeBeat);
    queueIndex = 0;
    queueCommit = Boolean(options.commit);
    queueComplete = options.onComplete || null;
    storyBusy = true;
    dialogueLayer.hidden = false;
    document.body.classList.add('dialogue-open');
    updateDialogue();
    $('#dialogueNext').focus({ preventScroll: true });
  }
  function closeDialogue() {
    window.clearTimeout(autoplayTimer);
    dialogueLayer.hidden = true;
    document.body.classList.remove('dialogue-open');
    dialogueBox.classList.remove('narrator-mode','event-mode','is-dialogue-entering');
  }
  function finishQueue() {
    const callback = queueComplete;
    activeQueue = [];
    queueIndex = 0;
    queueComplete = null;
    queueCommit = false;
    storyBusy = false;
    closeDialogue();
    callback?.();
  }
  function advanceDialogue() {
    if (dialogueLayer.hidden) return;
    if (queueCommit) appendStoryBeat(activeQueue[queueIndex]);
    if (queueIndex < activeQueue.length - 1) {
      queueIndex += 1;
      updateDialogue();
    } else finishQueue();
  }
  function skipDialogueQueue() {
    if (dialogueLayer.hidden) return;
    if (queueCommit) for (let index = queueIndex; index < activeQueue.length; index += 1) appendStoryBeat(activeQueue[index]);
    finishQueue();
  }
  function resetAutoplay() {
    window.clearTimeout(autoplayTimer);
    if (autoplay && !dialogueLayer.hidden) autoplayTimer = window.setTimeout(advanceDialogue, 5000);
  }

  function getTrackedQuest() {
    return demo.getTrackedQuest(gameState);
  }

  function getQuestOffer(questId = activeQuestOfferId) {
    const offer = demo.getOpenQuestOffer(gameState);
    return offer && (!questId || offer.questId === questId) ? offer : null;
  }

  function showQuestAcquisition(questId) {
    const offer = getQuestOffer(questId);
    if (!offer) return;
    activeQuestOfferId = offer.questId;
    $('#questAcquisitionTitle').textContent = offer.title;
    $('#questAcquisitionSource').textContent = offer.source;
    $('#questAcquisitionDescription').textContent = offer.description;
    questLayer.hidden = false;
    document.body.classList.add('quest-acquisition-open');
    $('#acceptQuest').focus({ preventScroll: true });
  }
  function hideQuestAcquisition() {
    questLayer.hidden = true;
    document.body.classList.remove('quest-acquisition-open');
  }

  function acceptQuest() {
    const offer = getQuestOffer();
    if (!offer || storyBusy) return;
    hideQuestAcquisition();
    playTurnAction('accept_kiln_rescue');
  }

  function deferQuest() {
    const offer = getQuestOffer();
    if (!offer || storyBusy) return;
    hideQuestAcquisition();
    playTurnAction('defer_kiln_rescue');
  }

  function renderActiveObjective() {
    const objective = $('#openActiveQuest');
    const current = $('.objective-current', objective);
    const quest = getTrackedQuest();
    objective.hidden = false;

    if (!quest) {
      $('#activeObjectiveTitle').textContent = '';
      $('#activeObjectiveCurrentStep').textContent = '';
      current.hidden = true;
      objective.dataset.state = 'empty';
      objective.disabled = true;
      objective.setAttribute('aria-disabled', 'true');
      return;
    }

    $('#activeObjectiveTitle').textContent = quest.title;
    $('#activeObjectiveCurrentStep').textContent = quest.currentObjective;
    current.hidden = false;
    objective.dataset.state = quest.status;
    objective.disabled = false;
    objective.setAttribute('aria-disabled', 'false');
  }

  function makeSettlementRecord(className, heading, text) {
    const article = document.createElement('article');
    article.className = 'turn-settlement-record ' + className;
    article.innerHTML = '<b></b><p></p>';
    $('b', article).textContent = heading;
    setNarrativeText($('p', article), text);
    return article;
  }

  function makeLocationSettlementRecord(record) {
    const location = mapLocations[record.locationId];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'turn-settlement-record travel location-settlement-record';
    button.innerHTML = '<b></b><p></p>';
    $('b', button).textContent = record.heading || ('◇ 地点变化 · ' + location[0]);
    $('p', button).textContent = record.text || location[2];
    button.addEventListener('click', () => {
      openPanel('mapPanel', true);
      renderMapDetail(record.locationId);
    });
    return button;
  }

  function collapseSettlements() {
    $$('.turn-settlement.is-open', storyFeed).forEach(section => {
      section.classList.remove('is-open');
      $('.turn-settlement-toggle', section)?.setAttribute('aria-expanded', 'false');
    });
  }
  function appendSettlement(turn, records = []) {
    if (!records.length) return;
    const section = document.createElement('section');
    section.className = 'turn-settlement is-open';
    section.innerHTML = '<button type="button" class="turn-settlement-toggle" aria-expanded="true"><span class="turn-settlement-label"></span></button><div class="turn-settlement-body"><div class="turn-settlement-panel"></div></div>';
    $('.turn-settlement-label', section).innerHTML = formatTurn(turn) + ' · ' + t('ui.settlement', '结算') + ' <svg><use href="#i-chevron"></use></svg>';
    const panel = $('.turn-settlement-panel', section);
    const classByKind = {
      location: 'travel', combat: 'combat-log', item: 'travel', skill: 'system',
      level: 'system', xp: 'system', quest: 'system', 'quest-completed': 'system', world: 'travel'
    };
    records.forEach(record => {
      if (record.kind === 'location' && record.locationId) panel.append(makeLocationSettlementRecord(record));
      else panel.append(makeSettlementRecord(classByKind[record.kind] || 'system', record.heading, record.text));
    });
    $('.turn-settlement-toggle', section).addEventListener('click', event => {
      const open = section.classList.toggle('is-open');
      event.currentTarget.setAttribute('aria-expanded', String(open));
    });
    storyFeed.append(section);
  }

  function updateSceneSurface() {
    const scene = gameState.scene;
    $('#ambientPulseTitle').textContent = scene.pulse[0];
    $('#ambientPulseText').textContent = scene.pulse[1];
    $('#sceneName').textContent = areaDefinitions[scene.areaId]?.name || mapLocations[scene.locationId]?.[0] || '未知地点';
    $('#sceneTime').textContent = scene.timeLabel;

    const waterThread = gameState.threads.waterShortage;
    const worldRows = [
      [areaDefinitions[scene.areaId]?.name || mapLocations[scene.locationId]?.[0] || '当前区域', scene.pulse[0], 'warm'],
      ['七槽渠', waterThread.waterFlow === 'stable' ? '送水恢复' : waterThread.status === 'rationing' ? '限量供水' : '送水中断', waterThread.waterFlow === 'stable' ? '' : 'danger'],
      ['镇内蓄水', waterThread.cisternLevel + '%', waterThread.cisternLevel <= 58 ? 'danger' : '']
    ];
    $$('.ambient-left .ambient-row').forEach((row, index) => {
      const [label, value, tone] = worldRows[index];
      $('b', row).textContent = label;
      const status = $('strong', row);
      status.textContent = value;
      status.className = tone;
    });

    $$('.map-node').forEach(node => {
      node.hidden = !gameState.knownLocationIds.includes(node.dataset.location);
    });

    syncMapNodeStates();
    renderSceneCast();
    renderPartyVitals();
    renderActiveObjective();
    renderJournalTab(activeJournalTab);
    renderSuggestions();
    renderSessionTools();

    if ($('#characterPanel').classList.contains('is-open') && characters[activeProfileCharacterId]) {
      renderCharacterProfile(activeProfileCharacterId);
    }
    if ($('#mapPanel').classList.contains('is-open') && !$('#mapDetail').classList.contains('is-travel-confirm')) {
      renderMapDetail(currentLocationId);
    }
  }
  function finishTurn(draft, { opening = false } = {}) {
    const previousOffer = demo.getOpenQuestOffer(gameState);
    try {
      gameState = demo.commitTurn(gameState, draft);
      syncStateAliases();
    } catch (error) {
      storyBusy = false;
      toast('回合提交失败，世界状态保持不变', error.message);
      renderSuggestions();
      appendWaiting();
      return;
    }

    appendSettlement(draft.turnNumber, draft.settlements);
    storyBusy = false;
    openingFinished ||= opening;
    updateSceneSurface();

    const nextOffer = demo.getOpenQuestOffer(gameState);
    if (draft.stopReason === 'quest-offer' && nextOffer && nextOffer.questId !== previousOffer?.questId) {
      window.setTimeout(() => showQuestAcquisition(nextOffer.questId), 120);
    }
    appendWaiting();
  }
  function playTurnAction(actionId) {
    if (storyBusy) return;
    let draft;
    try {
      draft = demo.planTurn(gameState, actionId);
    } catch (error) {
      toast('这项行动已经不再可用', error.message);
      renderSuggestions();
      return;
    }

    collapseSettlements();
    $('.action-waiting', storyFeed)?.remove();
    const marker = appendTurnMarker(draft.turnNumber);
    storyFeed.append(createActionCard(draft.actionText));
    scrollStoryTo(marker);
    storyBusy = true;
    renderSuggestions();
    window.setTimeout(() => openBeatQueue(draft.beats, {
      commit: true,
      onComplete: () => finishTurn(draft)
    }), 260);
  }

  function renderSuggestions() {
    suggestions.replaceChildren();
    const offer = demo.getOpenQuestOffer(gameState);
    if (offer) {
      const button = document.createElement('button');
      button.textContent = '查看请求 · ' + offer.title;
      button.disabled = storyBusy;
      button.addEventListener('click', () => showQuestAcquisition(offer.questId));
      suggestions.append(button);
    }

    const hiddenOfferActions = new Set(['accept_kiln_rescue', 'defer_kiln_rescue']);
    const pool = demo.deriveActionPool(gameState)
      .filter(action => !hiddenOfferActions.has(action.id))
      .slice(0, Math.max(0, 6 - suggestions.childElementCount));

    pool.forEach(action => {
      const button = document.createElement('button');
      button.className = action.priority >= 100 ? 'primary-story-action' : '';
      button.textContent = action.label;
      button.disabled = storyBusy;
      button.dataset.actionId = action.id;
      button.addEventListener('click', () => playTurnAction(action.id));
      suggestions.append(button);
    });

    if (!suggestions.childElementCount) {
      const label = document.createElement('span');
      label.className = 'story-complete-label';
      label.textContent = storyBusy ? '正在处理当前行动' : '当前场景没有可执行行动';
      suggestions.append(label);
    }
  }

  function startStory() {
    if (sceneStarted) return;
    sceneStarted = true;
    storyFeed.replaceChildren();
    appendTurnMarker(0);
    const draft = demo.buildOpeningDraft(gameState);
    const beats = draft.beats.map(beat => {
      if (!beat.speakerId) return beat;
      const profile = characters[beat.speakerId];
      return { ...beat, speaker: profile.shortName, initial: profile.initial, color: profile.color, portrait: profile.portrait };
    });
    storyBusy = true;
    renderSuggestions();
    window.setTimeout(() => openBeatQueue(beats, {
      commit: true,
      onComplete: () => finishTurn(draft, { opening: true })
    }), 360);
  }

  function getVitalPercent(profile) {
    if (!profile?.vitals || profile.vitals.max <= 0) return 0;
    return Math.round((profile.vitals.current / profile.vitals.max) * 100);
  }

  function getVitalColor(percent) {
    const value = Math.max(0, Math.min(100, Number(percent) || 0));
    if (value <= 0) return '#240607';
    if (value <= 35) {
      const lightness = 16 + (value / 35) * 26;
      return `hsl(0 74% ${lightness.toFixed(1)}%)`;
    }
    const hue = ((value - 35) / 65) * 132;
    const lightness = 45 + ((value - 35) / 65) * 4;
    return `hsl(${hue.toFixed(1)} 68% ${lightness.toFixed(1)}%)`;
  }

  function getCharacterProfession(profile) {
    return profile?.role?.replace(/^等级\s*\d+\s*·\s*/, '').trim() || '身份未知';
  }

  function getProfileMeters(profile) {
    const rows = [];
    if (profile.vitals) {
      rows.push([
        '生命',
        profile.vitals.current + ' / ' + profile.vitals.max,
        getVitalPercent(profile),
        profile.vitals.current === 0 ? 'danger' : ''
      ]);
    }
    const labels = { stamina: ['耐力', 'teal'], focus: ['专注', 'violet'] };
    Object.entries(profile.resources || {}).forEach(([resourceId, resource]) => {
      if (!labels[resourceId] || resource.max <= 0) return;
      rows.push([
        labels[resourceId][0],
        resource.current + ' / ' + resource.max,
        Math.round((resource.current / resource.max) * 100),
        labels[resourceId][1]
      ]);
    });
    return rows.length ? rows : (profile.meters || []).map(meter => [...meter]);
  }
  function renderPartyVitals() {
    $$('.party-member[data-character-id]').forEach(member => {
      const profile = characters[member.dataset.characterId];
      const health = $('.party-health', member);
      const fill = $('b', health);
      if (!profile?.vitals || !health || !fill) return;
      const percent = getVitalPercent(profile);
      const dead = profile.vitals.current === 0;
      const profession = getCharacterProfession(profile);
      const healthColor = getVitalColor(percent);
      const name = $('.party-member-name', member);
      if (name) name.textContent = profile.shortName;
      member.style.setProperty('--character-color', profile.color);
      member.style.setProperty('--portrait', profile.portrait);
      member.style.setProperty('--health-color', healthColor);
      member.setAttribute('aria-label', profile.shortName + ' · ' + profession + ' · ' + (dead ? t('ui.dead', '死亡') : t('ui.health', '生命') + ' ' + profile.vitals.current + ' / ' + profile.vitals.max));
      health.setAttribute('aria-label', dead ? t('ui.dead', '死亡') : t('ui.health', '生命') + ' ' + profile.vitals.current + ' / ' + profile.vitals.max);
      fill.style.width = percent + '%';
      fill.style.backgroundColor = healthColor;
      member.classList.toggle('is-dead', dead);
    });
  }

  activeSceneCastIds = demo.deriveSceneCast(gameState);

  function renderSceneCast() {
    const root = $('#sceneCast');
    if (!root) return;
    const ids = demo.deriveSceneCast(gameState).filter(characterId => !isPartyCharacter(characterId));
    activeSceneCastIds = ids;
    root.replaceChildren(...ids.map(characterId => {
      const profile = characters[characterId];
      if (!profile) return null;
      const card = document.createElement('button');
      const dead = profile.vitals?.current === 0;
      const percent = getVitalPercent(profile);
      const profession = getCharacterProfession(profile);
      card.type = 'button';
      card.className = 'party-member scene-npc-card' + (dead ? ' is-dead' : '');
      card.dataset.characterId = characterId;
      card.setAttribute('aria-pressed', String(activeProfileCharacterId === characterId && $('#characterPanel').classList.contains('is-open')));
      card.setAttribute('aria-label', profile.shortName + ' · ' + profession + ' · ' + (dead ? t('ui.dead', '死亡') : t('ui.health', '生命') + ' ' + profile.vitals.current + ' / ' + profile.vitals.max));
      card.title = profile.name + ' · ' + profession;
      const healthColor = getVitalColor(percent);
      card.style.setProperty('--character-color', profile.color);
      card.style.setProperty('--portrait', profile.portrait);
      card.style.setProperty('--health-color', healthColor);
      card.innerHTML = '<span><b class="party-initial"></b></span><small class="party-member-name"></small><em class="party-health" aria-label="生命"><b></b></em>';
      $('.party-initial', card).textContent = profile.initial;
      $('.party-member-name', card).textContent = profile.shortName;
      const health = $('.party-health', card);
      health.setAttribute('aria-label', dead ? t('ui.dead', '死亡') : t('ui.health', '生命') + ' ' + profile.vitals.current + ' / ' + profile.vitals.max);
      const fill = $('b', health);
      fill.style.width = percent + '%';
      fill.style.backgroundColor = healthColor;
      card.addEventListener('click', event => {
        event.stopPropagation();
        openCharacterProfile(characterId);
      });
      return card;
    }).filter(Boolean));
  }
  function getEntries(characterId, kind) {
    const profile = characters[characterId];
    if (!profile) return [];
    const catalog = kind === 'abilities' ? skillCatalog : itemCatalog;
    const ids = kind === 'abilities' ? profile.abilities : profile.items;
    return ids.map(id => catalog[id] ? {
      ...catalog[id],
      id,
      quantity: kind === 'items' ? (gameState.inventory[characterId]?.[id] || 0) : 1
    } : null).filter(Boolean);
  }
  function createGameEntry(item, kind = 'abilities', characterId = activeProfileCharacterId) {
    const details = document.createElement('details');
    details.className = 'game-entry';
    details.innerHTML = '<summary><span class="game-entry-icon"></span><span class="game-entry-copy"><strong></strong><small></small></span><span class="game-entry-rank"><b></b></span><svg><use href="#i-chevron"></use></svg><button type="button" class="game-entry-use"></button></summary><div class="game-entry-detail"><p></p><small></small></div>';
    $('.game-entry-icon', details).textContent = item.icon;
    $('.game-entry-copy strong', details).textContent = item.name;
    $('.game-entry-copy small', details).textContent = item.category;
    const rank = $('.game-entry-rank', details);
    $('b', rank).textContent = item.rank + (kind === 'items' && item.quantity > 1 ? ' ×' + item.quantity : '');
    if (kind === 'items') {
      const rarity = {
        '普通': 'common',
        '优良': 'uncommon',
        '稀有': 'rare',
        '史诗': 'epic',
        '传说': 'legendary',
        '神器': 'artifact'
      }[item.rank] || 'common';
      rank.classList.add('is-rarity', 'rarity-' + rarity);
    }
    $('.game-entry-detail p', details).textContent = item.text;
    $('.game-entry-detail > small', details).textContent = t('ui.source', '来源') + '：' + item.source;

    const useButton = $('.game-entry-use', details);
    const findContextAction = () => demo.deriveActionPool(gameState)
      .find(action => action.uses?.kind === kind && action.uses.id === item.id);
    useButton.textContent = t('ui.use', '使用');
    useButton.disabled = storyBusy;
    useButton.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if (storyBusy) return;
      const action = findContextAction();
      closeQuickSheet();
      if (action) {
        playTurnAction(action.id);
        return;
      }
      actionInput.value = t('ui.use', '使用') + item.name;
      actionInput.dispatchEvent(new Event('input'));
      actionInput.focus();
    });

    return details;
  }
  function openQuickSheet(kind, characterId = PLAYER_ID) {
    const normalized = kind === 'items' || kind === 'gear' ? 'items' : 'abilities';
    const profile = characters[characterId];
    if (!profile) return;
    $('#quickSheetKicker').textContent = profile.shortName + ' · ' + (normalized === 'abilities' ? t('ui.currentSkills', '当前技能') : t('ui.carriedItems', '携带物'));
    $('#quickSheetTitle').textContent = normalized === 'abilities' ? t('ui.skills', '技能') : t('ui.items', '物品');
    const intro = normalized === 'abilities'
      ? t('ui.skillSheetCopy', '名称、类别、等级与情境使用状态直接显示；展开条目查看详细说明和来源。')
      : t('ui.itemSheetCopy', '名称、类别、数量、品质与情境使用状态直接显示；展开条目查看详细说明和来源。');
    $('#quickSheetBody').innerHTML = '<p class="sheet-intro">' + intro + '</p><div class="game-entry-list"></div>';
    $('.game-entry-list', quickSheet).replaceChildren(
      ...getEntries(characterId, normalized).map(item => createGameEntry(item, normalized, characterId))
    );
    quickSheet.hidden = false;
    document.body.classList.add('sheet-open');
  }
  function closeQuickSheet() { quickSheet.hidden = true; document.body.classList.remove('sheet-open'); }
  function closeDetailSheet() { detailSheet.hidden = true; document.body.classList.remove('detail-open'); }

  function isPartyCharacter(characterId) {
    return $$('.party-rail .party-member[data-character-id]').some(member => member.dataset.characterId === characterId);
  }

  function syncCharacterTabAvailability(characterId) {
    const restricted = !isPartyCharacter(characterId);
    $('#characterPanel').classList.toggle('is-limited-profile', restricted);
    $$('[data-tabs="character"] button').forEach(button => {
      const disabled = restricted && button.dataset.tab !== 'overview';
      button.disabled = disabled;
      button.setAttribute('aria-disabled', String(disabled));
    });
  }

  function renderCharacterProfile(characterId) {
    const profile = characters[characterId];
    if (!profile) return;
    activeProfileCharacterId = characterId;
    syncCharacterTabAvailability(characterId);
    $('#characterPanel').style.setProperty('--profile-color', profile.color);
    $('#profilePortrait').style.setProperty('--portrait', profile.portrait);
    $('#profileInitial').textContent = profile.initial;
    $('#profileRole').textContent = profile.role;
    $('#profileName').textContent = profile.name;
    $('#profileQuote').textContent = profile.quote;
    $('#profileSummary').textContent = profile.summary;
    $('#profileMeters').replaceChildren(...getProfileMeters(profile).map(meter => {
      const row = document.createElement('div');
      row.innerHTML = '<span><span></span><b></b></span><i><em></em></i>';
      $('span span', row).textContent = meter[0];
      $('b', row).textContent = meter[1];
      const isHealth = meter[0] === '生命';
      const fill = $('em', row);
      $('i', row).className = isHealth ? 'health' : meter[3];
      if (isHealth) {
        const healthColor = getVitalColor(meter[2]);
        row.style.setProperty('--health-color', healthColor);
        fill.style.backgroundColor = healthColor;
      }
      fill.style.width = meter[2] + '%';
      return row;
    }));
    const progressionFacts = profile.progression ? [
      ['等级', String(profile.progression.level)],
      ['经验', profile.progression.xp + ' / ' + profile.progression.nextLevelXp]
    ] : [];
    $('#profileFacts').replaceChildren(...[...progressionFacts, ...(profile.facts || [])].map(pair => {
      const cell = document.createElement('div');
      cell.innerHTML = '<span></span><b></b>';
      $('span', cell).textContent = pair[0];
      $('b', cell).textContent = pair[1];
      return cell;
    }));
    const statuses = profile.statuses || [];
    const visibleStatuses = statuses.length ? statuses : ['无异常状态'];
    $('#profileStatuses').replaceChildren(...visibleStatuses.map(status => {
      const node = document.createElement('span');
      node.textContent = status;
      node.classList.toggle('is-empty', !statuses.length);
      return node;
    }));
  }
  function renderCharacterTab(tab) {
    if (tab !== 'overview' && !isPartyCharacter(activeProfileCharacterId)) tab = 'overview';
    $$('[data-tabs="character"] button').forEach(button => button.classList.toggle('active', button.dataset.tab === tab));
    $('#characterOverview').hidden = tab !== 'overview';
    $('#characterTabContent').hidden = tab === 'overview';
    if (tab === 'overview') $('#characterTabContent').replaceChildren();
    if (tab !== 'overview') {
      $('#characterTabContent').replaceChildren();
      if (tab === 'traits') {
        const traits = characters[activeProfileCharacterId].traits || [];
        const list = document.createElement('div');
        list.className = 'character-trait-list';
        list.replaceChildren(...(traits.length ? traits : ['暂无特质']).map(trait => {
          const item = document.createElement('details');
          item.className = 'game-entry character-trait';
          item.innerHTML = '<summary><span class="game-entry-icon"></span><span class="game-entry-copy"><strong></strong></span><svg><use href="#i-chevron"></use></svg></summary><div class="game-entry-detail"><p></p><small></small></div>';
          $('.game-entry-icon', item).textContent = trait.slice(0, 1);
          $('.game-entry-copy strong', item).textContent = trait;
          $('.game-entry-detail p', item).textContent = traitDetails[trait] || '当前没有更多已知说明。';
          $('.game-entry-detail > small', item).textContent = t('ui.source', '来源') + '：' + (traitSources[trait] || '人物档案');
          return item;
        }));
        $('#characterTabContent').append(list);
        return;
      }
      const list = document.createElement('div');
      const kind = tab === 'gear' ? 'items' : 'abilities';
      list.className = 'game-entry-list';
      list.replaceChildren(
        ...getEntries(activeProfileCharacterId, kind).map(item => createGameEntry(item, kind, activeProfileCharacterId))
      );
      $('#characterTabContent').append(list);
    }
  }
  function closeCharacterProfile() {
    const shouldReturn = characterReturnToJournal;
    characterReturnToJournal = false;
    closePanels('left');
    if (shouldReturn) {
      renderJournalTab('people');
      openPanel('journalPanel', true);
    }
  }

  function openCharacterProfile(characterId, options = {}) {
    const panel = $('#characterPanel');
    if (panel.classList.contains('is-open') && activeProfileCharacterId === characterId) return;
    characterReturnToJournal = Boolean(options.returnToJournal);
    renderCharacterProfile(characterId);
    renderCharacterTab('overview');
    openPanel('characterPanel', true);
  }

  function renderJournalSummary(title, text) {
    const root = $('#journalSummary');
    root.innerHTML = '<span class="section-kicker"></span><p></p>';
    $('.section-kicker', root).textContent = title;
    $('p', root).textContent = text;
  }
  function appendQuestSteps(root, questRecord) {
    if (!questRecord) return;
    const li = document.createElement('li');
    if (questRecord.status === 'closed') {
      li.className = 'done';
      li.textContent = questRecord.outcome || '任务已完成';
    } else {
      li.className = questRecord.status === 'active' ? 'current' : 'next';
      li.textContent = questRecord.currentObjective;
    }
    root.append(li);
  }
  function createQuestJournalCard(questRecord) {
    const pending = ['available', 'deferred'].includes(questRecord.status);
    const button = document.createElement('button');
    button.className = 'journal-task-card' + (pending ? ' pending' : '');
    button.innerHTML = '<strong class="journal-task-title"></strong><ol class="quest-steps"></ol>';
    $('.journal-task-title', button).textContent = questRecord.title;
    appendQuestSteps($('.quest-steps', button), questRecord);
    return button;
  }
  function createPersonJournalCard(id) {
    const profile = characters[id];
    const button = document.createElement('button');
    button.className = 'journal-person-card';
    button.dataset.characterId = id;
    button.style.setProperty('--portrait', profile.portrait);
    button.style.setProperty('--character-color', profile.color);
    button.innerHTML = '<span class="journal-avatar" aria-hidden="true"></span><span class="journal-person-copy"><strong></strong><small></small></span>';
    $('.journal-person-copy strong', button).textContent = profile.name;
    $('.journal-person-copy small', button).textContent = profile.role;
    button.addEventListener('click', () => openCharacterProfile(id, { returnToJournal: true }));
    return button;
  }

  function syncLocationPresentation(node, id, activeQuestLocationId = getActiveQuestLocationId()) {
    const isCurrent = id === currentLocationId;
    const isTask = id === activeQuestLocationId;
    node.classList.toggle('current', isCurrent);
    node.classList.toggle('task-active', isTask);
    const status = $('small', node);
    if (!status) return;
    if (isCurrent) status.textContent = t('ui.currentLocation', '当前位置');
    else if (isTask) status.textContent = t('ui.questLocation', '任务地点');
    else status.textContent = mapLocations[id]?.[1] || '';
  }
  function createPlaceJournalCard(id) {
    const location = mapLocations[id];
    const button = document.createElement('button');
    button.className = 'journal-place-card';
    button.dataset.location = id;
    button.innerHTML = '<span class="journal-place-marker" aria-hidden="true"></span><span><strong></strong><small></small></span>';
    $('strong', button).textContent = location[0];
    syncLocationPresentation(button, id);
    button.addEventListener('click', () => { openPanel('mapPanel', true); renderMapDetail(id); });
    return button;
  }
  function renderTimeline() {
    const root = $('#journalContent');
    const milestones = timelineRecords.filter(entry => entry.kind === 'milestone');
    root.replaceChildren(...milestones.map(entry => {
      const article = document.createElement('article');
      article.className = 'timeline-entry';
      article.innerHTML = '<button type="button" class="timeline-overview"><span class="timeline-turn"></span><span class="timeline-copy"><strong></strong><p></p></span></button><div class="timeline-detail" hidden><p data-field="summary"></p><p class="timeline-impact"><span></span><span data-field="impact"></span></p></div><button type="button" class="timeline-disclosure" aria-expanded="false"><svg><use href="#i-chevron"></use></svg></button>';
      $('.timeline-impact > span:first-child', article).textContent = t('ui.followup', '后续');
      $('.timeline-disclosure', article).setAttribute('aria-label', t('ui.expandSummary', '展开节点摘要'));

      $('.timeline-turn', article).textContent = formatTurn(entry.turn);
      $('.timeline-copy strong', article).textContent = entry.title;
      setNarrativeText($('.timeline-copy p', article), entry.preview);
      setNarrativeText($('[data-field="summary"]', article), entry.summary);
      setNarrativeText($('[data-field="impact"]', article), entry.impact);

      const detail = $('.timeline-detail', article);
      const disclosure = $('.timeline-disclosure', article);
      const toggle = () => {
        const open = article.classList.toggle('is-open');
        detail.hidden = !open;
        disclosure.setAttribute('aria-expanded', String(open));
        disclosure.setAttribute('aria-label', open ? t('ui.collapseSummary', '收起节点摘要') : t('ui.expandSummary', '展开节点摘要'));
      };
      $('.timeline-overview', article).addEventListener('click', toggle);
      disclosure.addEventListener('click', toggle);
      return article;
    }));
  }
  function renderQuestDetail(questId) {
    const records = demo.getKnownQuestRecords(gameState);
    const questRecord = (questId && records.find(record => record.id === questId))
      || getTrackedQuest()
      || records[0];
    if (!questRecord) return;
    if (['available', 'deferred'].includes(questRecord.status)) return showQuestAcquisition(questRecord.id);
    $('#detailSheetKicker').textContent = questRecord.source;
    $('#detailSheetTitle').textContent = questRecord.title;
    $('#detailSheetBody').innerHTML = '<section class="detail-summary"><p></p></section><ol class="quest-steps"></ol>';
    $('.detail-summary p', detailSheet).textContent = questRecord.description;
    appendQuestSteps($('.quest-steps', detailSheet), questRecord);
    detailSheet.hidden = false;
    document.body.classList.add('detail-open');
  }
  function renderJournalTab(tab = 'quests') {
    activeJournalTab = tab;
    $$('[data-tabs="journal"] button').forEach(button => button.classList.toggle('active', button.dataset.tab === tab));
    const root = $('#journalContent');
    root.className = tab === 'timeline' ? 'quest-list timeline-list' : 'quest-list';

    if (tab === 'timeline') {
      renderJournalSummary(t('journal.milestones', '重大节点'), t('journal.milestonesCopy', '仅记录影响任务、人物或地点的重大变化；收起时是一句话，展开后是几句话摘要。'));
      return renderTimeline();
    }

    if (tab === 'quests') {
      renderJournalSummary(t('journal.questArchive', '任务档案'), t('journal.questArchiveCopy', '接受、暂缓和完成的委托都会保留在这里。'));
      const records = demo.getKnownQuestRecords(gameState);
      if (!records.length) {
        root.innerHTML = '<div class="empty-state"></div>';
        $('.empty-state', root).textContent = t('journal.noQuest', '当前还没有出现可记录的委托。');
        return;
      }
      root.replaceChildren(...records.map(questRecord => {
        const card = createQuestJournalCard(questRecord);
        card.addEventListener('click', () => {
          if (['available', 'deferred'].includes(questRecord.status)) showQuestAcquisition(questRecord.id);
          else renderQuestDetail(questRecord.id);
        });
        return card;
      }));
      return;
    }

    if (tab === 'people') {
      renderJournalSummary(t('journal.peopleArchive', '人物档案'), t('journal.peopleArchiveCopy', '选择人物查看完整角色卡。'));
      root.replaceChildren(...Object.keys(characters).filter(id => knownCharacterIds.has(id)).map(createPersonJournalCard));
      return;
    }

    renderJournalSummary(t('journal.placeRecords', '地点记录'), t('journal.placeRecordsCopy', '已知地点会随探索推进更新，点击后在地图抽屉中查看。'));
    root.replaceChildren(...gameState.knownLocationIds.map(createPlaceJournalCard));
  }
  function renderMapDetail(id = currentLocationId) {
    const location = mapLocations[id] || mapLocations[currentLocationId] || mapLocations.town;
    const mapDetail = $('#mapDetail');
    selectedMapLocationId = id;
    mapDetail.className = 'map-detail';
    mapDetail.innerHTML = '<span class="section-kicker"></span><h3></h3><p></p>';
    $('.section-kicker', mapDetail).textContent = id === currentLocationId ? t('ui.currentLocation', '当前位置') : location[1];
    $('h3', mapDetail).textContent = location[0];
    $('p', mapDetail).textContent = location[2];
    mapDetail.onclick = () => openLocationDetail(id);
    const travelAction = demo.deriveActionPool(gameState).find(action => action.travelTarget === id);
    if (id !== currentLocationId && travelAction) {
      const button = document.createElement('button');
      button.className = 'map-travel-button';
      button.textContent = t('ui.travel', '旅行');
      button.addEventListener('click', event => {
        event.stopPropagation();
        showTravelConfirm(id);
      });
      mapDetail.classList.add('can-travel');
      mapDetail.append(button);
    }
    $$('.map-node').forEach(node => node.classList.toggle('selected', node.dataset.location === id));
  }
  function openLocationDetail(id) {
    const location = mapLocations[id] || mapLocations[currentLocationId] || mapLocations.town;
    $('#detailSheetKicker').textContent = id === currentLocationId ? t('ui.currentLocation', '当前位置') : location[1];
    $('#detailSheetTitle').textContent = location[0];
    $('#detailSheetBody').innerHTML = '<section class="detail-summary map-location-summary"><p></p></section><div class="detail-sheet-actions"></div>';
    $('.detail-summary p', detailSheet).textContent = location[2];
    const travelAction = demo.deriveActionPool(gameState).find(action => action.travelTarget === id);
    if (id !== currentLocationId && travelAction) {
      const button = document.createElement('button');
      button.className = 'detail-primary-action';
      button.textContent = t('ui.goTo', '前往{name}').replace('{name}', location[0]);
      button.addEventListener('click', () => {
        closeDetailSheet();
        showTravelConfirm(id);
      });
      $('.detail-sheet-actions', detailSheet).append(button);
    }
    detailSheet.hidden = false;
    document.body.classList.add('detail-open');
  }
  function getActiveQuestLocationId() {
    const quest = getTrackedQuest();
    return quest?.status === 'active' ? quest.targetLocationId : null;
  }
  function syncMapNodeStates() {
    const activeQuestLocationId = getActiveQuestLocationId();
    $$('.map-node, .journal-place-card').forEach(node => {
      syncLocationPresentation(node, node.dataset.location, activeQuestLocationId);
    });
  }

  function showTravelConfirm(id) {
    const location = mapLocations[id];
    pendingTravelLocationId = id;
    const mapDetail = $('#mapDetail');
    mapDetail.className = 'map-detail is-travel-confirm';
    mapDetail.onclick = null;
    mapDetail.innerHTML = '<span class="section-kicker"></span><div class="map-confirm-copy"><h3></h3><p></p></div><div class="map-confirm-actions"><button type="button" data-map-cancel></button><button type="button" data-map-confirm></button></div>';
    $('.section-kicker', mapDetail).textContent = t('ui.travelConfirm', '旅行确认');
    $('[data-map-cancel]', mapDetail).textContent = t('ui.cancel', '取消');
    $('[data-map-confirm]', mapDetail).textContent = t('ui.confirmTravel', '确认旅行');
    $('h3', mapDetail).textContent = t('ui.goTo', '前往{name}').replace('{name}', location[0]);
    $('p', mapDetail).textContent = t('ui.confirmLeave', '确认离开当前位置并前往{name}？').replace('{name}', location[0]);
    $('[data-map-cancel]', mapDetail).addEventListener('click', event => {
      event.stopPropagation();
      hideTravelConfirm();
    });
    $('[data-map-confirm]', mapDetail).addEventListener('click', event => {
      event.stopPropagation();
      confirmTravel();
    });
  }

  function hideTravelConfirm() {
    const selected = selectedMapLocationId;
    pendingTravelLocationId = null;
    if ($('#mapDetail').classList.contains('is-travel-confirm')) renderMapDetail(selected);
  }

  function confirmTravel() {
    if (!pendingTravelLocationId || storyBusy) return;
    const id = pendingTravelLocationId;
    const action = demo.deriveActionPool(gameState).find(candidate => candidate.travelTarget === id);
    pendingTravelLocationId = null;
    closeDetailSheet();
    closePanels('right');
    if (!action) {
      toast('当前局势下无法直接前往这里', mapLocations[id]?.[0] || '旅行');
      renderMapDetail(currentLocationId);
      return;
    }
    playTurnAction(action.id);
  }
  function updateMapTransform() {
    mapCanvas.style.setProperty('--map-scale', mapScale);
    mapCanvas.style.setProperty('--map-pan-x', mapPanX + 'px');
    mapCanvas.style.setProperty('--map-pan-y', mapPanY + 'px');
  }

  function setMapScale(nextScale) {
    mapScale = Math.min(1.9, Math.max(.82, Number(nextScale.toFixed(2))));
    updateMapTransform();
  }

  function handleMapWheel(event) {
    event.preventDefault();
    setMapScale(mapScale + (event.deltaY < 0 ? .11 : -.11));
  }

  function beginMapDrag(event) {
    if (event.button !== 0 || event.target.closest('.map-node, .map-zoom-hint')) return;
    mapDrag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, panX: mapPanX, panY: mapPanY };
    mapViewport.classList.add('is-dragging');
    mapViewport.setPointerCapture?.(event.pointerId);
  }

  function moveMapDrag(event) {
    if (!mapDrag || event.pointerId !== mapDrag.pointerId) return;
    mapPanX = Math.max(-300, Math.min(300, mapDrag.panX + event.clientX - mapDrag.startX));
    mapPanY = Math.max(-240, Math.min(240, mapDrag.panY + event.clientY - mapDrag.startY));
    updateMapTransform();
  }

  function endMapDrag(event) {
    if (!mapDrag || event.pointerId !== mapDrag.pointerId) return;
    mapViewport.releasePointerCapture?.(event.pointerId);
    mapDrag = null;
    mapViewport.classList.remove('is-dragging');
  }

  function getPanelSide(panel) { return panel?.dataset.panelSide || 'left'; }
  function lockDrawerTransition(side) {
    window.clearTimeout(drawerTransitionTimer);
    document.body.classList.add('drawer-transitioning');
    document.body.dataset.drawerTransitionSide = side;
    drawerTransitionTimer = window.setTimeout(() => {
      document.body.classList.remove('drawer-transitioning');
      delete document.body.dataset.drawerTransitionSide;
    }, side === 'right' ? 520 : 420);
  }

  function updateCharacterTriggers() {
    const profileOpen = $('#characterPanel').classList.contains('is-open');
    $$('.party-member, .scene-npc-card, .journal-person-card[data-character-id]').forEach(card => {
      const active = profileOpen && card.dataset.characterId === activeProfileCharacterId;
      card.classList.toggle('active', active);
      card.setAttribute('aria-pressed', String(active));
    });
  }

  function updatePanelState() {
    const panels = $$('.side-panel.is-open');
    $('#panelScrim').hidden = true;
    document.body.classList.toggle('panel-open', panels.length > 0);
    document.body.classList.remove('modal-open');
    document.body.classList.toggle('drawer-left-open', panels.some(panel => getPanelSide(panel) === 'left'));
    document.body.classList.toggle('drawer-right-open', panels.some(panel => getPanelSide(panel) === 'right'));
    updateCharacterTriggers();
  }
  function closePanels(side) {
    let changedSide = side;
    $$('.side-panel.is-open').forEach(panel => {
      if (!side || getPanelSide(panel) === side) {
        changedSide ||= getPanelSide(panel);
        panel.classList.remove('is-open');
        panel.setAttribute('aria-hidden','true');
      }
    });
    updatePanelState();
    if (!$('#characterPanel').classList.contains('is-open')) characterReturnToJournal = false;
    if (!$('#mapPanel').classList.contains('is-open')) hideTravelConfirm();
    if (changedSide) lockDrawerTransition(changedSide);
  }
  function openPanel(id, force) {
    const panel = document.getElementById(id);
    const side = getPanelSide(panel);
    if (panel.classList.contains('is-open') && !force) return closePanels(side);
    $$('.side-panel.is-open').forEach(open => {
      if (getPanelSide(open) === side && open !== panel) {
        open.classList.remove('is-open');
        open.setAttribute('aria-hidden','true');
      }
    });
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden','false');
    updatePanelState();
    lockDrawerTransition(side);
  }

  let libraryUiInitialized = false;
  let librarySelectedWorldKey = '';
  let libraryWorldEntitiesLoaded = false;
  let libraryEntityPage = 1;
  let libraryImportSourceText = '';
  let librarySaveCache = new Map();
  let libraryTrashCache = new Map();

  function escapeLibraryHtml(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function libraryText(en, zh) {
    return uiLocale === 'en' ? en : zh;
  }

  async function fetchLibraryJson(path, { method = 'GET', body } = {}) {
    const response = await fetch(AI_BRIDGE_URL + path, {
      method,
      headers: {
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' })
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `Local library request failed with HTTP ${response.status}.`);
    return payload;
  }

  function setLibraryStatus(node, text, state = '') {
    if (!node) return;
    node.textContent = text;
    if (state) node.dataset.state = state;
    else delete node.dataset.state;
  }

  function setLibraryView(view) {
    $$('[data-library-view]').forEach(button => {
      const active = button.dataset.libraryView === view;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    });
    $$('[data-library-panel]').forEach(panel => {
      const active = panel.dataset.libraryPanel === view;
      panel.classList.toggle('active', active);
      panel.hidden = !active;
    });
    refreshActiveLibraryView();
  }

  async function refreshLibraryOverview() {
    const statusNode = $('#libraryOverviewStatus');
    setLibraryStatus(statusNode, libraryText('Reading local library…', '正在读取本地资料……'));
    try {
      const payload = await fetchLibraryJson('/library/status');
      $('#libraryWorldCount').textContent = String(payload.counts?.worlds ?? 0);
      $('#librarySaveCount').textContent = String(payload.counts?.saves ?? 0);
      $('#libraryTrashCount').textContent = String(payload.counts?.trash ?? 0);
      $('#libraryWorldRoot').textContent = payload.roots?.worlds || 'worlds/';
      $('#librarySaveRoot').textContent = payload.roots?.saves || 'saves/';
      setLibraryStatus(statusNode, libraryText('Local library is ready. These operations do not call a language model.', '本地资料库已就绪，这些操作不会调用语言模型。'), 'ready');
    } catch (error) {
      setLibraryStatus(statusNode, error.message, 'error');
    }
  }

  function renderLibraryWorldList(worlds) {
    const list = $('#libraryWorldList');
    if (!worlds.length) {
      list.innerHTML = `<div class="library-list-empty">${escapeLibraryHtml(libraryText('No installed worlds.', '尚未安装世界包。'))}</div>`;
      return;
    }
    list.innerHTML = worlds.map(world => {
      const displayTitle = world.title || world.id || world.key;
      const worldId = world.id || world.key;
      const initial = displayTitle.trim().slice(0, 1).toLocaleUpperCase() || '•';
      return `
        <button type="button" class="library-world-card${world.key === librarySelectedWorldKey ? ' active' : ''}" data-world-key="${escapeLibraryHtml(world.key)}">
          <span class="library-world-card-mark" aria-hidden="true">${escapeLibraryHtml(initial)}</span>
          <span class="library-world-card-copy">
            <strong>${escapeLibraryHtml(displayTitle)}</strong>
            <small>${escapeLibraryHtml(worldId)}</small>
          </span>
          <span class="library-world-card-meta">
            <span>${escapeLibraryHtml(libraryText('Version', '版本'))} ${escapeLibraryHtml(world.worldVersion)}</span>
            <svg aria-hidden="true"><use href="#i-chevron"/></svg>
          </span>
        </button>`;
    }).join('');
  }

  async function refreshLibraryWorlds(selectKey = librarySelectedWorldKey) {
    const list = $('#libraryWorldList');
    list.innerHTML = `<div class="library-list-empty">${escapeLibraryHtml(libraryText('Reading worlds…', '正在读取世界包……'))}</div>`;
    try {
      const payload = await fetchLibraryJson('/library/worlds');
      const worlds = payload.worlds || [];
      if (selectKey && worlds.some(world => world.key === selectKey)) librarySelectedWorldKey = selectKey;
      else if (librarySelectedWorldKey && !worlds.some(world => world.key === librarySelectedWorldKey)) {
        librarySelectedWorldKey = '';
        closeLibraryWorldDetail();
      }
      renderLibraryWorldList(worlds);
      if (librarySelectedWorldKey && !$('#worldDetailLayer').hidden) await openLibraryWorld(librarySelectedWorldKey);
    } catch (error) {
      list.innerHTML = `<div class="library-list-empty">${escapeLibraryHtml(error.message)}</div>`;
    }
  }

  function renderLibraryWorldDetail(world) {
    const detail = $('#libraryWorldDetail');
    const kinds = world.kinds || [];
    const starts = world.storyStarts || [];
    const counts = world.counts || {};
    $('#worldDetailTitle').textContent = world.title;
    libraryWorldEntitiesLoaded = false;
    libraryEntityPage = 1;
    cancelLibraryWorldDetailTransition(detail);
    detail.classList.remove('is-cover-collapsed', 'is-content-index', 'is-transitioning-to-index');
    detail.dataset.worldDetailLastScrollTop = '0';
    detail.innerHTML = `
      <div class="world-detail-cover-title" aria-hidden="true">
        <strong>${escapeLibraryHtml(world.title)}</strong>
        <span>${escapeLibraryHtml(libraryText('Version', '版本'))} ${escapeLibraryHtml(world.worldVersion)} · ${escapeLibraryHtml(world.language)}</span>
      </div>
      <div class="world-cover-caption">
        <strong>${escapeLibraryHtml(world.title)}</strong>
        <span>${escapeLibraryHtml(libraryText('Version', '版本'))} ${escapeLibraryHtml(world.worldVersion)} · ${escapeLibraryHtml(world.language)}</span>
      </div>
      <section class="world-detail-hero">
        <div class="world-cover-placeholder" role="img" aria-label="${escapeLibraryHtml(libraryText('World cover placeholder', '世界封面占位图'))}">
          <div class="world-cover-placeholder-mark">
            <span>${escapeLibraryHtml(world.title.slice(0, 1).toLocaleUpperCase())}</span>
            <small>${escapeLibraryHtml(libraryText('16:9 cover image', '16:9 封面图'))}</small>
          </div>
        </div>
      </section>
      <div class="world-detail-content-surface">
        <nav class="world-detail-tabs" role="tablist" aria-label="${escapeLibraryHtml(libraryText('World detail sections', '世界资料分页'))}">
          <button type="button" class="active" role="tab" aria-selected="true" data-world-detail-tab="overview">${escapeLibraryHtml(libraryText('Overview', '概览'))}</button>
          <button type="button" role="tab" aria-selected="false" data-world-detail-tab="content">${escapeLibraryHtml(libraryText('Content index', '内容索引'))}</button>
        </nav>
        <section class="world-detail-tab-panel active" role="tabpanel" data-world-detail-panel="overview">
          <div class="world-detail-overview-layout">
            <main class="world-detail-overview-main">
              <section class="world-detail-section world-detail-description-block">
                <h3>${escapeLibraryHtml(libraryText('About this world', '世界简介'))}</h3>
                <p class="world-detail-description">${escapeLibraryHtml(world.description || libraryText('No world description is available.', '这个世界包暂未提供基本描述。'))}</p>
              </section>
            </main>
            <aside class="world-detail-sidebar">
              <section class="world-detail-info-card">
                <h3>${escapeLibraryHtml(libraryText('World package', '世界包信息'))}</h3>
                <dl>
                  <div><dt>${escapeLibraryHtml(libraryText('Version', '版本'))}</dt><dd>${escapeLibraryHtml(world.worldVersion)}</dd></div>
                  <div><dt>${escapeLibraryHtml(libraryText('Language', '语言'))}</dt><dd>${escapeLibraryHtml(world.language)}</dd></div>
                  <div><dt>${escapeLibraryHtml(libraryText('Entities', '实体'))}</dt><dd>${escapeLibraryHtml(String(counts.entities ?? 0))}</dd></div>
                  <div><dt>${escapeLibraryHtml(libraryText('Areas', '区域'))}</dt><dd>${escapeLibraryHtml(String(counts.areas ?? 0))}</dd></div>
                  <div><dt>${escapeLibraryHtml(libraryText('Lore files', '知识文档'))}</dt><dd>${escapeLibraryHtml(String(counts.loreDocuments ?? 0))}</dd></div>
                </dl>
              </section>
              <div class="library-world-tools">
                <button type="button" data-library-action="validate-world">${escapeLibraryHtml(t('library.validate', '完整验证'))}</button>
                <p class="library-status-copy" id="libraryValidationStatus">${escapeLibraryHtml(libraryText('Manifest and conversion report loaded.', '已读取清单与转换报告。'))}</p>
              </div>
            </aside>
          </div>
        </section>
        <section class="world-detail-tab-panel" role="tabpanel" data-world-detail-panel="content" hidden>
          <div class="world-detail-index-page">
            <section class="world-detail-section">
              <h3>${escapeLibraryHtml(libraryText('Story starts', '剧情开场'))}</h3>
              <div class="library-story-list">${starts.map(start => `<span title="${escapeLibraryHtml(start.id)}">${escapeLibraryHtml(start.name)}</span>`).join('') || `<span>${escapeLibraryHtml(libraryText('No story starts indexed', '没有已索引的开场'))}</span>`}</div>
            </section>
            <section class="world-detail-section">
              <h3>${escapeLibraryHtml(libraryText('Entity browser', '实体浏览'))}</h3>
              <form class="library-entity-search" id="libraryEntitySearch">
                <input id="libraryEntityQuery" type="search" placeholder="${escapeLibraryHtml(t('library.searchPlaceholder', '搜索名称或 ID'))}" autocomplete="off">
                <select id="libraryEntityKind"><option value="">${escapeLibraryHtml(t('library.allKinds', '全部类型'))}</option>${kinds.map(entry => `<option value="${escapeLibraryHtml(entry.kind)}">${escapeLibraryHtml(entry.kind)} (${entry.count})</option>`).join('')}</select>
                <button type="submit">${escapeLibraryHtml(t('library.search', '搜索'))}</button>
              </form>
              <div class="library-entity-results" id="libraryEntityResults"></div>
              <nav class="library-entity-pagination" id="libraryEntityPagination" aria-label="${escapeLibraryHtml(libraryText('Entity result pages', '实体结果翻页'))}" hidden>
                <span id="libraryEntityPageSummary"></span>
                <div>
                  <button type="button" data-entity-page="previous">${escapeLibraryHtml(libraryText('Previous', '上一页'))}</button>
                  <button type="button" data-entity-page="next">${escapeLibraryHtml(libraryText('Next', '下一页'))}</button>
                </div>
              </nav>
            </section>
          </div>
        </section>
      </div>`;
    if (!detail.dataset.worldDetailScrollBound) {
      detail.addEventListener('scroll', handleLibraryWorldDetailScroll, { passive: true });
      detail.dataset.worldDetailScrollBound = 'true';
    }
    requestAnimationFrame(() => updateLibraryWorldDetailCover(detail));
  }

  function getLibraryWorldDetailCollapseOffset(detail) {
    const surface = $('.world-detail-content-surface', detail);
    const modal = detail.closest('.world-detail-modal');
    if (!surface || !modal) return 0;
    const peek = Number.parseFloat(getComputedStyle(modal).getPropertyValue('--world-detail-peek')) || 68;
    return Math.max(0, surface.offsetTop - peek);
  }

  function updateLibraryWorldDetailCover(detail) {
    const title = $('.world-detail-cover-title', detail);
    const caption = $('.world-cover-caption', detail);
    if (detail.classList.contains('is-content-index')) {
      detail.classList.add('is-cover-collapsed');
      if (title) {
        title.style.opacity = '1';
        title.style.transform = 'none';
      }
      if (caption) caption.style.opacity = '0';
      return;
    }
    const collapseOffset = getLibraryWorldDetailCollapseOffset(detail);
    const progress = collapseOffset > 0 ? Math.min(1, Math.max(0, detail.scrollTop / collapseOffset)) : 0;
    const heroHeight = $('.world-detail-hero', detail)?.offsetHeight || 0;
    const captionY = Math.max(12, (heroHeight - 112) * (1 - progress) + 12 * progress);
    const captionOpacity = 1 - Math.min(1, Math.max(0, (progress - 0.35) / 0.45));
    const titleOpacity = Math.min(1, Math.max(0, (progress - 0.62) / 0.28));
    if (caption) {
      caption.style.opacity = String(captionOpacity);
      caption.style.transform = `translate3d(0, ${captionY}px, 0)`;
    }
    if (title) {
      title.style.opacity = String(titleOpacity);
      title.style.transform = `translateY(${(1 - titleOpacity) * -8}px)`;
    }
    detail.classList.toggle('is-cover-collapsed', progress >= 0.9);
  }

  function handleLibraryWorldDetailScroll(event) {
    updateLibraryWorldDetailCover(event.currentTarget);
  }

  function cancelLibraryWorldDetailTransition(detail) {
    if (!detail) return;
    window.clearTimeout(detail.worldDetailTransitionTimer);
    (detail.worldDetailIndexAnimations || []).forEach(animation => animation.cancel());
    detail.worldDetailIndexAnimations = [];
    delete detail.dataset.worldDetailTransition;
    detail.classList.remove('is-transitioning-to-index');
  }

  function finishLibraryWorldDetailContentTransition(detail, transitionId) {
    if (detail.dataset.worldDetailTransition !== transitionId) return;
    window.clearTimeout(detail.worldDetailTransitionTimer);
    detail.classList.remove('is-transitioning-to-index');
    detail.classList.add('is-content-index', 'is-cover-collapsed');
    detail.scrollTop = 0;
    (detail.worldDetailIndexAnimations || []).forEach(animation => animation.cancel());
    detail.worldDetailIndexAnimations = [];
    delete detail.dataset.worldDetailTransition;
    updateLibraryWorldDetailCover(detail);
  }

  function transitionLibraryWorldDetailToContent(detail) {
    const surface = $('.world-detail-content-surface', detail);
    const title = $('.world-detail-cover-title', detail);
    const caption = $('.world-cover-caption', detail);
    const modal = detail.closest('.world-detail-modal');
    if (!surface || !modal) return;
    const peek = Number.parseFloat(getComputedStyle(modal).getPropertyValue('--world-detail-peek')) || 68;
    const distance = Math.max(0, surface.getBoundingClientRect().top - detail.getBoundingClientRect().top - peek);
    const transitionId = `${Date.now()}-${Math.random()}`;
    detail.dataset.worldDetailTransition = transitionId;
    detail.classList.add('is-transitioning-to-index');
    if (distance < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof surface.animate !== 'function') {
      finishLibraryWorldDetailContentTransition(detail, transitionId);
      return;
    }
    const duration = Math.min(620, Math.max(420, distance * 0.46));
    const options = { duration, easing: 'cubic-bezier(.22,.8,.22,1)', fill: 'forwards' };
    const animations = [surface.animate([
      { transform: 'translate3d(0,0,0)' },
      { transform: `translate3d(0,${0 - distance}px,0)` }
    ], options)];
    if (title) animations.push(title.animate([
      { opacity: getComputedStyle(title).opacity, transform: getComputedStyle(title).transform },
      { opacity: 1, transform: 'none' }
    ], options));
    if (caption) animations.push(caption.animate([
      { opacity: getComputedStyle(caption).opacity },
      { opacity: 0 }
    ], options));
    detail.worldDetailIndexAnimations = animations;
    Promise.all(animations.map(animation => animation.finished.catch(() => null)))
      .then(() => finishLibraryWorldDetailContentTransition(detail, transitionId));
    detail.worldDetailTransitionTimer = window.setTimeout(
      () => finishLibraryWorldDetailContentTransition(detail, transitionId),
      duration + 160
    );
  }

  function setLibraryWorldDetailTab(tab) {
    const detail = $('#libraryWorldDetail');
    if (!detail) return;
    $$('[data-world-detail-tab]', detail).forEach(button => {
      const active = button.dataset.worldDetailTab === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    });
    $$('[data-world-detail-panel]', detail).forEach(panel => {
      const active = panel.dataset.worldDetailPanel === tab;
      panel.classList.toggle('active', active);
      panel.hidden = !active;
    });
    if (tab === 'content' && !libraryWorldEntitiesLoaded) searchLibraryEntities({ page: 1 });
    if (tab === 'content') {
      if (detail.classList.contains('is-content-index') || detail.dataset.worldDetailTransition) return;
      transitionLibraryWorldDetailToContent(detail);
      return;
    }
    const wasContentIndex = detail.classList.contains('is-content-index');
    if (detail.dataset.worldDetailTransition) {
      cancelLibraryWorldDetailTransition(detail);
    }
    detail.classList.remove('is-content-index');
    if (wasContentIndex) detail.scrollTop = getLibraryWorldDetailCollapseOffset(detail);
    updateLibraryWorldDetailCover(detail);
  }

  async function openLibraryWorld(worldKey) {
    librarySelectedWorldKey = worldKey;
    $$('.library-world-card').forEach(card => card.classList.toggle('active', card.dataset.worldKey === worldKey));
    const layer = $('#worldDetailLayer');
    const modal = layer.querySelector('.world-detail-modal');
    layer.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('world-detail-open');
    $('#worldDetailTitle').textContent = libraryText('Opening world…', '正在打开世界……');
    const detail = $('#libraryWorldDetail');
    detail.scrollTop = 0;
    detail.innerHTML = `<div class="library-empty"><strong>${escapeLibraryHtml(libraryText('Opening world…', '正在打开世界……'))}</strong></div>`;
    try {
      const payload = await fetchLibraryJson(`/library/worlds/${encodeURIComponent(worldKey)}`);
      renderLibraryWorldDetail(payload.world);
      requestAnimationFrame(() => { detail.scrollTop = 0; });
    } catch (error) {
      detail.innerHTML = `<div class="library-empty"><strong>${escapeLibraryHtml(libraryText('Unable to open world', '无法打开世界'))}</strong><span>${escapeLibraryHtml(error.message)}</span></div>`;
    }
  }

  function closeLibraryWorldDetail() {
    const layer = $('#worldDetailLayer');
    if (!layer || layer.hidden) return;
    const detail = $('#libraryWorldDetail');
    if (detail?.dataset.worldDetailTransition) cancelLibraryWorldDetailTransition(detail);
    layer.hidden = true;
    layer.querySelector('.world-detail-modal').setAttribute('aria-hidden', 'true');
    document.body.classList.remove('world-detail-open');
    $$('.library-world-card').forEach(card => card.classList.remove('active'));
  }

  async function searchLibraryEntities({ page = libraryEntityPage } = {}) {
    if (!librarySelectedWorldKey || !$('#libraryEntityResults')) return;
    const resultsNode = $('#libraryEntityResults');
    const paginationNode = $('#libraryEntityPagination');
    const query = $('#libraryEntityQuery')?.value || '';
    const kind = $('#libraryEntityKind')?.value || '';
    libraryEntityPage = Math.max(1, Number(page) || 1);
    libraryWorldEntitiesLoaded = true;
    resultsNode.innerHTML = `<div class="library-list-empty">${escapeLibraryHtml(libraryText('Searching index…', '正在查询索引……'))}</div>`;
    paginationNode.hidden = true;
    try {
      const parameters = new URLSearchParams({ query, kind, page: String(libraryEntityPage), limit: '20' });
      const payload = await fetchLibraryJson(`/library/worlds/${encodeURIComponent(librarySelectedWorldKey)}/entities?${parameters}`);
      const entities = payload.entities || [];
      libraryEntityPage = payload.page || 1;
      resultsNode.innerHTML = entities.length ? entities.map(entity => `
        <article class="library-entity-result">
          <header><strong>${escapeLibraryHtml(entity.name)}</strong><em>${escapeLibraryHtml(entity.kind)}</em></header>
          <p>${escapeLibraryHtml(entity.publicSummary || entity.id)}</p>
        </article>`).join('') : `<div class="library-list-empty">${escapeLibraryHtml(libraryText('No matching entities.', '没有匹配的实体。'))}</div>`;
      const pageCount = payload.pageCount || 1;
      $('#libraryEntityPageSummary').textContent = libraryText(
        `${payload.total || 0} results · Page ${libraryEntityPage} of ${pageCount}`,
        `共 ${payload.total || 0} 项 · 第 ${libraryEntityPage} / ${pageCount} 页`
      );
      const previous = $('[data-entity-page="previous"]', paginationNode);
      const next = $('[data-entity-page="next"]', paginationNode);
      previous.disabled = libraryEntityPage <= 1;
      next.disabled = libraryEntityPage >= pageCount;
      paginationNode.hidden = (payload.total || 0) === 0;
    } catch (error) {
      libraryWorldEntitiesLoaded = false;
      resultsNode.innerHTML = `<div class="library-list-empty">${escapeLibraryHtml(error.message)}</div>`;
    }
  }

  async function validateSelectedLibraryWorld(button) {
    if (!librarySelectedWorldKey) return;
    const statusNode = $('#libraryValidationStatus');
    button.disabled = true;
    setLibraryStatus(statusNode, libraryText('Checking every indexed file…', '正在检查全部索引文件……'));
    try {
      const payload = await fetchLibraryJson(`/library/worlds/${encodeURIComponent(librarySelectedWorldKey)}/validate`, { method: 'POST' });
      const validation = payload.validation;
      setLibraryStatus(statusNode, validation.ok
        ? libraryText('Full validation passed.', '完整验证已通过。')
        : validation.errors.join('; '), validation.ok ? 'ready' : 'error');
    } catch (error) {
      setLibraryStatus(statusNode, error.message, 'error');
    } finally {
      button.disabled = false;
    }
  }

  function slugLibraryFileName(value) {
    return String(value || '').replace(/\.[^.]+$/, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('en').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'imported-world';
  }

  async function readLibraryImportFile(file) {
    const statusNode = $('#libraryImportStatus');
    if (!file) {
      libraryImportSourceText = '';
      $('#libraryImportFileName').textContent = t('library.chooseJsonHint', '选择 External 世界 JSON');
      setLibraryStatus(statusNode, t('library.awaitingFile', '等待选择文件'));
      return;
    }
    $('#libraryImportFileName').textContent = file.name;
    setLibraryStatus(statusNode, libraryText('Reading file…', '正在读取文件……'));
    try {
      libraryImportSourceText = await file.text();
      const parsed = JSON.parse(libraryImportSourceText);
      if (!Number.isInteger(parsed?.heroesVersion)) throw new Error(libraryText('Missing integer heroesVersion.', '缺少整数 heroesVersion。'));
      const suggestedId = slugLibraryFileName(file.name.replace(/^official-world-/i, ''));
      $('#libraryImportId').value = suggestedId;
      $('#libraryImportTitle').value = String(parsed.title || parsed.name || file.name.replace(/\.json$/i, '')).trim();
      setLibraryStatus(statusNode, `${(file.size / 1024 / 1024).toFixed(1)} MB · ${libraryText('ready to convert', '可以转换')}`, 'ready');
    } catch (error) {
      libraryImportSourceText = '';
      setLibraryStatus(statusNode, error.message, 'error');
    }
  }

  async function submitLibraryImport(event) {
    event.preventDefault();
    const submitButton = $('#libraryImportSubmit');
    const statusNode = $('#libraryImportStatus');
    if (!libraryImportSourceText) {
      setLibraryStatus(statusNode, libraryText('Choose a valid External JSON file first.', '请先选择有效的 External JSON 文件。'), 'error');
      return;
    }
    submitButton.disabled = true;
    setLibraryStatus(statusNode, libraryText('Converting and validating…', '正在转换并验证……'));
    try {
      const payload = await fetchLibraryJson('/library/worlds/import', {
        method: 'POST',
        body: {
          sourceText: libraryImportSourceText,
          fileName: $('#libraryImportFile').files?.[0]?.name || 'external-world.json',
          id: $('#libraryImportId').value,
          title: $('#libraryImportTitle').value,
          worldVersion: $('#libraryImportVersion').value,
          language: $('#libraryImportLanguage').value,
          refresh: $('#libraryImportRefresh').checked
        }
      });
      librarySelectedWorldKey = payload.world.key;
      setLibraryStatus(statusNode, libraryText('Conversion and full validation passed.', '转换与完整验证已通过。'), 'ready');
      toast(libraryText('World package is ready', '世界包已就绪'), payload.world.title);
      setLibraryView('worlds');
    } catch (error) {
      setLibraryStatus(statusNode, error.message, 'error');
    } finally {
      submitButton.disabled = false;
    }
  }

  function renderLibrarySaveList(node, saves, { trash = false } = {}) {
    if (!saves.length) {
      node.innerHTML = `<div class="library-list-empty">${escapeLibraryHtml(trash ? libraryText('Trash is empty.', '回收区为空。') : libraryText('No file-based saves yet.', '暂时没有文件存档。'))}</div>`;
      return;
    }
    node.innerHTML = saves.map(save => `
      <article class="library-save-card">
        <span><strong>${escapeLibraryHtml(save.title)}</strong><small>${escapeLibraryHtml(save.worldId || libraryText('Unknown world', '未知世界'))} · ${escapeLibraryHtml(save.currentTurn == null ? libraryText('turn unknown', '回合未知') : libraryText(`turn ${save.currentTurn}`, `第 ${save.currentTurn} 回合`))}</small></span>
        <div class="library-card-actions">${trash
          ? `<button type="button" data-library-action="restore" data-save-id="${escapeLibraryHtml(save.directoryId)}">${escapeLibraryHtml(t('library.restore', '恢复'))}</button>`
          : `<button type="button" data-library-action="duplicate" data-save-id="${escapeLibraryHtml(save.id)}">${escapeLibraryHtml(t('library.copy', '复制'))}</button><button type="button" data-library-action="trash" data-save-id="${escapeLibraryHtml(save.id)}">${escapeLibraryHtml(t('library.moveToTrash', '移入回收区'))}</button>`}
        </div>
      </article>`).join('');
  }

  async function refreshLibrarySaves() {
    const saveList = $('#librarySaveList');
    const trashList = $('#libraryTrashList');
    saveList.innerHTML = trashList.innerHTML = `<div class="library-list-empty">${escapeLibraryHtml(libraryText('Reading saves…', '正在读取存档……'))}</div>`;
    try {
      const payload = await fetchLibraryJson('/library/saves');
      librarySaveCache = new Map((payload.saves || []).map(save => [save.id, save]));
      libraryTrashCache = new Map((payload.trash || []).map(save => [save.directoryId, save]));
      renderLibrarySaveList(saveList, payload.saves || []);
      renderLibrarySaveList(trashList, payload.trash || [], { trash: true });
    } catch (error) {
      saveList.innerHTML = `<div class="library-list-empty">${escapeLibraryHtml(error.message)}</div>`;
      trashList.innerHTML = '';
    }
  }

  async function saveCurrentLibrarySnapshot() {
    const button = $('#saveCurrentLibrarySnapshot');
    button.disabled = true;
    try {
      const version = ($('.version-badge')?.textContent || 'development').replace(/^v/, '');
      const payload = await fetchLibraryJson('/library/saves', {
        method: 'POST',
        body: {
          id: 'copper-rain-demo',
          title: libraryText('Copper Rain demo', '铜雨镇 Demo'),
          worldId: 'copper-rain-demo',
          worldVersion: version,
          currentTurn: gameState.turn,
          currentLocationId: gameState.scene.areaId || gameState.scene.locationId,
          state: gameState
        }
      });
      toast(libraryText('Demo save updated', 'Demo 存档已更新'), payload.save.title);
      await refreshLibrarySaves();
      refreshLibraryOverview();
    } catch (error) {
      toast(libraryText('Save failed', '保存失败'), error.message);
    } finally {
      button.disabled = false;
    }
  }

  async function handleLibrarySaveAction(button) {
    const action = button.dataset.libraryAction;
    const saveId = button.dataset.saveId;
    button.disabled = true;
    try {
      if (action === 'duplicate') {
        const save = librarySaveCache.get(saveId);
        await fetchLibraryJson(`/library/saves/${encodeURIComponent(saveId)}/duplicate`, {
          method: 'POST',
          body: { title: `${save?.title || saveId}${libraryText(' (copy)', '（副本）')}` }
        });
      } else if (action === 'trash') {
        await fetchLibraryJson(`/library/saves/${encodeURIComponent(saveId)}/trash`, { method: 'POST' });
      } else if (action === 'restore') {
        await fetchLibraryJson('/library/saves/restore', { method: 'POST', body: { trashId: saveId } });
      }
      await refreshLibrarySaves();
      refreshLibraryOverview();
    } catch (error) {
      toast(libraryText('Save operation failed', '存档操作失败'), error.message);
      button.disabled = false;
    }
  }

  function refreshActiveLibraryView() {
    if (!libraryUiInitialized) return;
    const view = $('[data-library-view].active')?.dataset.libraryView || 'overview';
    if (view === 'overview') refreshLibraryOverview();
    if (view === 'worlds') refreshLibraryWorlds();
    if (view === 'saves') refreshLibrarySaves();
  }

  function initializeLibraryUi() {
    if (libraryUiInitialized) return;
    libraryUiInitialized = true;
    $$('[data-library-view]').forEach(button => button.addEventListener('click', () => setLibraryView(button.dataset.libraryView)));
    $('#refreshLibraryOverview').addEventListener('click', refreshLibraryOverview);
    $('#refreshLibraryWorlds').addEventListener('click', () => refreshLibraryWorlds());
    $('#refreshLibrarySaves').addEventListener('click', refreshLibrarySaves);
    $('#saveCurrentLibrarySnapshot').addEventListener('click', saveCurrentLibrarySnapshot);
    $('#libraryWorldList').addEventListener('click', event => {
      const card = event.target.closest('[data-world-key]');
      if (card) openLibraryWorld(card.dataset.worldKey);
    });
    $('#libraryWorldDetail').addEventListener('submit', event => {
      if (event.target.id !== 'libraryEntitySearch') return;
      event.preventDefault();
      searchLibraryEntities({ page: 1 });
    });
    $('#libraryWorldDetail').addEventListener('change', event => {
      if (event.target.id === 'libraryEntityKind') searchLibraryEntities({ page: 1 });
    });
    $('#libraryWorldDetail').addEventListener('click', event => {
      const tab = event.target.closest('[data-world-detail-tab]');
      if (tab) {
        setLibraryWorldDetailTab(tab.dataset.worldDetailTab);
        return;
      }
      const pageButton = event.target.closest('[data-entity-page]');
      if (pageButton) {
        const page = pageButton.dataset.entityPage === 'previous' ? libraryEntityPage - 1 : libraryEntityPage + 1;
        searchLibraryEntities({ page });
        return;
      }
      const button = event.target.closest('[data-library-action="validate-world"]');
      if (button) validateSelectedLibraryWorld(button);
    });
    $$('[data-close-world-detail]').forEach(node => node.addEventListener('click', closeLibraryWorldDetail));
    $('#libraryImportFile').addEventListener('change', event => readLibraryImportFile(event.target.files?.[0]));
    $('#libraryImportForm').addEventListener('submit', submitLibraryImport);
    $('#librarySaveList').addEventListener('click', event => {
      const button = event.target.closest('[data-library-action]');
      if (button) handleLibrarySaveAction(button);
    });
    $('#libraryTrashList').addEventListener('click', event => {
      const button = event.target.closest('[data-library-action]');
      if (button) handleLibrarySaveAction(button);
    });
  }

  function renderSettingsHeader(tab) {
    const copy = {
      game: ['settings.game', '游戏', 'settings.gameHint', '游玩与交互'],
      ai: ['settings.aiEngine', 'AI 引擎', 'settings.aiEngineHint', '模型、用量与测试'],
      display: ['settings.display', '显示', 'settings.displayHint', '语言与阅读'],
      audio: ['settings.audio', '音频', 'settings.audioHint', '音乐与旁白'],
      tools: ['settings.tools', '会话工具', 'settings.toolsHint', '检查与记录']
    }[tab];
    if (!copy) return;
    $('#settingsTitle').textContent = t(copy[0], copy[1]);
    const subtitleNode = $('#settingsPanel .settings-header p');
    if (subtitleNode) subtitleNode.textContent = t(copy[2], copy[3]);
  }

  function renderSettingsTab(tab) {
    $$('[data-settings-tab]').forEach(button => {
      const active = button.dataset.settingsTab === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    $$('[data-settings-page]').forEach(page => {
      const active = page.dataset.settingsPage === tab;
      page.classList.toggle('active', active);
      page.hidden = !active;
    });
    renderSettingsHeader(tab);
    if (tab === 'ai') refreshAiDashboard();
    if (tab === 'tools') renderSessionTools();
  }

  let settingsReturnFocus = null;

  function openSettings(returnFocus = $('#openSettings')) {
    settingsReturnFocus = returnFocus;
    settingsLayer.hidden = false;
    settingsPanel.setAttribute('aria-hidden', 'false');
    $('#openSettings')?.setAttribute('aria-expanded', 'true');
    document.body.classList.add('settings-open');
    renderSettingsTab('game');
    renderSessionTools();
    $('#settingsTabGame').focus();
  }

  function closeSettings({ restoreFocus = true } = {}) {
    closeLibraryWorldDetail();
    settingsLayer.hidden = true;
    settingsPanel.setAttribute('aria-hidden', 'true');
    $('#openSettings')?.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('settings-open');
    if (restoreFocus && settingsReturnFocus && !settingsReturnFocus.closest('[hidden]')) settingsReturnFocus.focus();
    settingsReturnFocus = null;
  }

  function setMainMenuPage(page) {
    $$('[data-main-menu-page]').forEach(panel => {
      const active = panel.dataset.mainMenuPage === page;
      panel.classList.toggle('active', active);
      panel.hidden = !active;
    });
    if (page === 'library') {
      initializeLibraryUi();
      setLibraryView('overview');
      $('#closeMainLibrary').focus();
    } else {
      $('#enterGame').focus();
    }
  }

  function showMainMenu(page = 'home') {
    if (!settingsLayer.hidden) closeSettings({ restoreFocus: false });
    closeLibraryWorldDetail();
    closePanels();
    mainMenu.hidden = false;
    appShell.hidden = true;
    appShell.setAttribute('aria-hidden', 'true');
    document.body.classList.add('main-menu-open');
    setMainMenuPage(page);
  }

  function enterGame() {
    mainMenu.hidden = true;
    appShell.hidden = false;
    appShell.setAttribute('aria-hidden', 'false');
    document.body.classList.remove('main-menu-open');
    startStory();
    actionInput.focus();
  }

  function readPreferences() {
    try { return JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || '{}'); }
    catch { return {}; }
  }

  let aiDashboardRefreshing = false;
  let aiTestRunning = false;
  let aiBridgeEnabled = false;

  const aiStatusChinese = Object.freeze({
    'settings.aiUnchecked': '尚未检查',
    'settings.aiChecking': '正在检查',
    'settings.aiConnected': '已连接',
    'settings.aiStopped': '已关闭',
    'settings.aiBusy': '正在生成',
    'settings.aiOffline': '未连接',
    'settings.aiRequestFailed': '请求失败'
  });

  function setAiBridgeStatus(key, state, title = '') {
    const status = $('#aiBridgeStatus');
    if (!status) return;
    status.dataset.state = state;
    status.dataset.i18n = key;
    status.textContent = t(key, aiStatusChinese[key] || key);
    status.title = title;
  }

  function setAiBridgeControls({ enabled = aiBridgeEnabled, busy = false, offline = false } = {}) {
    aiBridgeEnabled = enabled;
    const toggleButton = $('#toggleAiBridge');
    const runButton = $('#runAiSmokeTest');
    if (toggleButton) {
      const action = enabled ? 'stop' : 'start';
      const key = enabled ? 'settings.aiStop' : 'settings.aiStart';
      toggleButton.disabled = offline || busy;
      toggleButton.dataset.serviceAction = action;
      const label = toggleButton.querySelector('span');
      if (label) {
        label.dataset.i18n = key;
        label.textContent = t(key, enabled ? '关闭桥接' : '启动桥接');
      }
      toggleButton.querySelector('use')?.setAttribute('href', enabled ? '#i-close' : '#i-spark');
    }
    if (runButton && !aiTestRunning) runButton.disabled = offline || !enabled || busy;
  }

  function formatAiNumber(value) {
    return new Intl.NumberFormat(uiLocale === 'en' ? 'en-US' : 'zh-CN').format(Number(value) || 0);
  }

  function formatAiLatency(value) {
    const milliseconds = Number(value);
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) return '—';
    return milliseconds < 1000 ? `${Math.round(milliseconds)} ms` : `${(milliseconds / 1000).toFixed(1)} s`;
  }

  function applyAiModelCatalog(payload) {
    const modelSelect = $('#aiModelSetting');
    if (!modelSelect || !Array.isArray(payload?.models) || !payload.models.length) return;
    const previousModel = modelSelect.value;
    const catalog = {};
    const options = [];
    payload.models.forEach(model => {
      if (!model?.id || !Array.isArray(model.reasoningEfforts) || !model.reasoningEfforts.length) return;
      catalog[model.id] = Object.freeze({
        defaultEffort: model.defaultReasoningEffort || model.reasoningEfforts[0],
        efforts: Object.freeze([...model.reasoningEfforts])
      });
      const option = document.createElement('option');
      option.value = model.id;
      option.textContent = model.label || model.id;
      options.push(option);
    });
    if (!options.length) return;
    AI_MODEL_REASONING_LEVELS = Object.freeze(catalog);
    modelSelect.replaceChildren(...options);
    modelSelect.value = catalog[previousModel] ? previousModel : catalog[payload.defaultModel] ? payload.defaultModel : options[0].value;
    syncAiReasoningOptions();
  }

  function applyAiScenarioCatalog(payload) {
    const scenarioSelect = $('#aiScenarioSetting');
    if (!scenarioSelect || !Array.isArray(payload?.scenarios) || !payload.scenarios.length) return;
    const previousScenario = scenarioSelect.value;
    const options = payload.scenarios.filter(scenario => scenario?.id).map(scenario => {
      const option = document.createElement('option');
      option.value = scenario.id;
      option.textContent = scenario.title || scenario.id;
      return option;
    });
    if (!options.length) return;
    scenarioSelect.replaceChildren(...options);
    scenarioSelect.value = options.some(option => option.value === previousScenario) ? previousScenario : options[0].value;
  }

  function renderAiUsage(usage) {
    $('#aiUsageRequests').textContent = formatAiNumber(usage?.requests);
    $('#aiUsageTokens').textContent = formatAiNumber(usage?.totalTokens);
    $('#aiUsageLatency').textContent = formatAiLatency(usage?.averageLatencyMs);
    $('#aiUsageLastModel').textContent = usage?.lastRequest?.model || '—';
  }

  async function fetchAiBridgeJson(path) {
    const response = await fetch(AI_BRIDGE_URL + path, { headers: { accept: 'application/json' } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `AI bridge request failed with HTTP ${response.status}.`);
    return payload;
  }

  async function refreshAiDashboard() {
    if (aiDashboardRefreshing) return;
    aiDashboardRefreshing = true;
    const refreshButton = $('#refreshAiBridge');
    const bridgeAddress = $('#aiBridgeAddress');
    if (bridgeAddress) bridgeAddress.textContent = AI_BRIDGE_URL;
    if (refreshButton) refreshButton.disabled = true;
    setAiBridgeStatus('settings.aiChecking', 'checking');
    try {
      const [health, models, scenariosPayload, usage] = await Promise.all([
        fetchAiBridgeJson('/health'),
        fetchAiBridgeJson('/models'),
        fetchAiBridgeJson('/scenarios'),
        fetchAiBridgeJson('/usage')
      ]);
      applyAiModelCatalog(models);
      applyAiScenarioCatalog(scenariosPayload);
      renderAiUsage(usage);
      const defaultLabel = uiLocale === 'en' ? 'default' : '默认';
      $('#aiBridgeBackend').textContent = `${health.backend || 'backend 未配置'} · ${defaultLabel} ${health.defaultModel || 'model 未配置'} / ${health.defaultReasoningEffort || '—'}`;
      const enabled = health.aiEnabled !== false;
      setAiBridgeControls({ enabled, busy: Boolean(health.busy) });
      setAiBridgeStatus(health.busy ? 'settings.aiBusy' : enabled ? 'settings.aiConnected' : 'settings.aiStopped', health.busy ? 'busy' : enabled ? 'online' : 'offline');
    } catch (error) {
      setAiBridgeStatus('settings.aiOffline', 'offline', error.message);
      $('#aiBridgeBackend').textContent = uiLocale === 'en' ? 'Bridge unavailable' : '桥接服务不可用';
      setAiBridgeControls({ enabled: false, offline: true });
    } finally {
      aiDashboardRefreshing = false;
      if (refreshButton) refreshButton.disabled = false;
    }
  }

  async function setAiBridgeEnabled(enabled) {
    setAiBridgeControls({ enabled: aiBridgeEnabled, busy: true });
    try {
      const response = await fetch(AI_BRIDGE_URL + (enabled ? '/service/ai/start' : '/service/ai/stop'), { method: 'POST' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `AI bridge request failed with HTTP ${response.status}.`);
      aiBridgeEnabled = result.aiEnabled;
      await refreshAiDashboard();
    } catch (error) {
      setAiBridgeStatus('settings.aiRequestFailed', 'error', error.message);
      setAiBridgeControls({ enabled: aiBridgeEnabled });
    }
  }

  function syncAiReasoningOptions(preferredEffort) {
    const modelSelect = $('#aiModelSetting');
    const reasoningSelect = $('#aiReasoningSetting');
    const fallbackModel = AI_MODEL_REASONING_LEVELS[DEFAULT_AI_MODEL] ? DEFAULT_AI_MODEL : Object.keys(AI_MODEL_REASONING_LEVELS)[0];
    const model = AI_MODEL_REASONING_LEVELS[modelSelect?.value] ? modelSelect.value : fallbackModel;
    const config = AI_MODEL_REASONING_LEVELS[model];
    if (modelSelect) modelSelect.value = model;
    if (!reasoningSelect || !config) return;
    const availableOptions = new Set($$('option', reasoningSelect).map(option => option.value));
    config.efforts.forEach(effort => {
      if (availableOptions.has(effort)) return;
      const option = document.createElement('option');
      option.value = effort;
      option.textContent = effort;
      reasoningSelect.append(option);
    });
    $$('option', reasoningSelect).forEach(option => { option.disabled = !config.efforts.includes(option.value); });
    const requested = preferredEffort || reasoningSelect.value;
    reasoningSelect.value = config.efforts.includes(requested) ? requested : config.defaultEffort;
  }

  function getAiRequestOptions() {
    syncAiReasoningOptions();
    const fallbackModel = AI_MODEL_REASONING_LEVELS[DEFAULT_AI_MODEL] ? DEFAULT_AI_MODEL : Object.keys(AI_MODEL_REASONING_LEVELS)[0];
    return {
      model: $('#aiModelSetting')?.value || fallbackModel,
      reasoningEffort: $('#aiReasoningSetting')?.value || AI_MODEL_REASONING_LEVELS[fallbackModel].defaultEffort
    };
  }

  async function requestAiNarrative(payload) {
    const response = await fetch(AI_BRIDGE_URL + '/narrate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, ...getAiRequestOptions() })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `AI bridge request failed with HTTP ${response.status}.`);
    return result;
  }

  async function runAiSmokeTest() {
    if (aiTestRunning) return;
    aiTestRunning = true;
    const runButton = $('#runAiSmokeTest');
    const refreshButton = $('#refreshAiBridge');
    const meta = $('#aiTestMeta');
    const output = $('#aiTestResult');
    runButton.disabled = true;
    refreshButton.disabled = true;
    delete meta.dataset.i18n;
    delete output.dataset.i18n;
    meta.textContent = t('settings.aiGenerating');
    output.textContent = t('settings.aiGenerating');
    setAiBridgeStatus('settings.aiBusy', 'busy');
    try {
      const result = await requestAiNarrative({ scenarioId: $('#aiScenarioSetting').value });
      const requestOptions = getAiRequestOptions();
      const tokens = Number(result.usage?.total_tokens) || 0;
      output.textContent = result.renderedText || '';
      meta.textContent = [
        result.model || requestOptions.model,
        result.reasoningEffort || requestOptions.reasoningEffort,
        formatAiLatency(result.latencyMs),
        tokens ? `${formatAiNumber(tokens)} tokens` : null
      ].filter(Boolean).join(' · ');
      setAiBridgeStatus('settings.aiConnected', 'online');
      try { renderAiUsage(await fetchAiBridgeJson('/usage')); }
      catch { /* The generated text remains valid if only the metrics refresh fails. */ }
    } catch (error) {
      meta.textContent = t('settings.aiTestFailed');
      output.textContent = error.message;
      setAiBridgeStatus('settings.aiRequestFailed', 'error', error.message);
    } finally {
      aiTestRunning = false;
      runButton.disabled = false;
      refreshButton.disabled = false;
    }
  }

  function savePreferences() {
    const preferences = {
      uiLocale,
      theme: document.documentElement.dataset.theme || 'warm',
      autoplay,
      gameMode: $('#gameModeSetting')?.value || 'balanced',
      difficulty: $('#difficultySetting')?.value || 'standard',
      rulingStyle: $('#rulingStyleSetting')?.value || 'balanced',
      aiModel: $('#aiModelSetting')?.value || DEFAULT_AI_MODEL,
      aiReasoningEffort: $('#aiReasoningSetting')?.value || Object.values(AI_MODEL_REASONING_LEVELS)[0].defaultEffort,
      readingUnitsOffset: $('#readingUnitsSetting')?.value || '0',
      livingWorld: $('#livingWorldSetting')?.checked ?? true,
      stageDirections: $('#stageDirectionsSetting')?.checked ?? false,
      characterColors: $('#characterColorsSetting')?.checked ?? true,
      guidance: $('#guidanceSetting')?.checked ?? true,
      reducedMotion: $('#motionSetting')?.checked ?? false,
      highContrast: $('#contrastSetting')?.checked ?? false,
      fontSize: $('#fontSizeSetting')?.value || '18',
      lineHeight: $('#lineHeightSetting')?.value || '1.75',
      measure: $('#measureSetting')?.value || '820',
      lastCheckpointAt
    };
    try { localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(preferences)); }
    catch { /* Local storage can be unavailable in private or embedded contexts. */ }
  }

  function restorePreferences() {
    const preferences = readPreferences();
    uiLocale = preferences.uiLocale === 'en' ? 'en' : 'zh-CN';
    applyReadingTheme(preferences.theme, { persist: false });
    autoplay = preferences.autoplay ?? false;
    lastCheckpointAt = preferences.lastCheckpointAt || '';
    $('#autoplaySetting').checked = autoplay;
    $('#gameModeSetting').value = preferences.gameMode || 'balanced';
    $('#difficultySetting').value = preferences.difficulty || 'standard';
    $('#rulingStyleSetting').value = preferences.rulingStyle || 'balanced';
    $('#aiModelSetting').value = AI_MODEL_REASONING_LEVELS[preferences.aiModel] ? preferences.aiModel : DEFAULT_AI_MODEL;
    syncAiReasoningOptions(preferences.aiReasoningEffort);
    const legacyReadingUnitOffsets = { concise: '-2', standard: '0', detailed: '2' };
    $('#readingUnitsSetting').value = preferences.readingUnitsOffset ?? legacyReadingUnitOffsets[preferences.narrativeLength] ?? '0';
    $('#livingWorldSetting').checked = preferences.livingWorld ?? true;
    $('#stageDirectionsSetting').checked = preferences.stageDirections ?? false;
    $('#characterColorsSetting').checked = preferences.characterColors ?? true;
    $('#guidanceSetting').checked = preferences.guidance ?? true;
    $('#motionSetting').checked = preferences.reducedMotion ?? false;
    $('#contrastSetting').checked = preferences.highContrast ?? false;
    $('#fontSizeSetting').value = preferences.fontSize || '18';
    $('#lineHeightSetting').value = preferences.lineHeight || '1.75';
    $('#measureSetting').value = preferences.measure || '820';
    document.body.classList.toggle('hide-guidance', !$('#guidanceSetting').checked);
    document.body.classList.toggle('hide-stage-directions', !$('#stageDirectionsSetting').checked);
    document.body.classList.toggle('hide-story-character-colors', !$('#characterColorsSetting').checked);
    document.body.classList.toggle('reduced-motion', $('#motionSetting').checked);
    document.body.classList.toggle('high-contrast', $('#contrastSetting').checked);
    applyUiLanguage(uiLocale, { persist: false, refresh: false });
  }

  function checkpointLabel() {
    if (!lastCheckpointAt) return t('settings.notCreated', '尚未创建');
    return new Intl.DateTimeFormat(uiLocale === 'en' ? 'en' : 'zh-CN', { hour: '2-digit', minute: '2-digit' }).format(new Date(lastCheckpointAt));
  }

  function renderSessionTools() {
    const quest = getTrackedQuest();
    $('#settingsSessionTurn').textContent = formatTurn(Math.max(0, gameState.turn));
    $('#settingsSessionLocation').textContent = areaDefinitions[gameState.scene.areaId]?.name || mapLocations[currentLocationId]?.[0] || '未知地点';
    $('#settingsSessionObjective').textContent = quest ? quest.title + ' · ' + quest.currentObjective : '无追踪目标';
    $('#settingsSessionCheckpoint').textContent = checkpointLabel();
  }
  function createCheckpoint() {
    lastCheckpointAt = new Date().toISOString();
    savePreferences();
    renderSessionTools();
    toast(t('toast.checkpoint', '检查点已创建'), t('toast.saved', '已保存'));
  }

  async function copySessionSummary() {
    const summary = [
      t('settings.turn', '当前回合') + '：' + $('#settingsSessionTurn').textContent,
      t('settings.location', '当前位置') + '：' + $('#settingsSessionLocation').textContent,
      t('settings.objective', '追踪目标') + '：' + $('#settingsSessionObjective').textContent,
      t('settings.checkpoint', '最近检查点') + '：' + $('#settingsSessionCheckpoint').textContent,
      'Version: ' + ($('.version-badge')?.textContent || 'development')
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      toast(t('toast.summaryCopied', '会话摘要已复制'), t('toast.sessionTools', '会话工具'));
    } catch {
      toast(t('toast.copyFailed', '无法复制会话摘要'), t('toast.sessionTools', '会话工具'));
    }
  }

  async function leaveGame() {
    if (!window.confirm(t('settings.leaveConfirm', '结束本地游戏与 AI 服务并退出？'))) return;
    const button = $('#leaveGame');
    const label = button?.querySelector('span');
    if (button) button.disabled = true;
    if (label) {
      delete label.dataset.i18n;
      label.textContent = t('settings.leaveEnding', '正在退出…');
    }
    try {
      const response = await fetch(AI_BRIDGE_URL + '/service/shutdown', {
        method: 'POST',
        keepalive: true
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Local service shutdown failed with HTTP ${response.status}.`);
      window.location.replace('about:blank');
    } catch (error) {
      if (button) button.disabled = false;
      if (label) {
        label.dataset.i18n = 'settings.leave';
        label.textContent = t('settings.leave', '退出游戏');
      }
      if (button) button.title = error.message;
    }
  }
  function bindRange(inputId, outputId, property, format) {
    const input = $('#' + inputId);
    const output = $('#' + outputId);
    const reset = $('[data-range-reset="' + inputId + '"]');
    const update = ({ persist = true } = {}) => {
      const rendered = format(input.value);
      if (property && rendered.css !== undefined) document.documentElement.style.setProperty(property, rendered.css);
      output.value = rendered.label;
      output.textContent = rendered.label;
      if (persist) savePreferences();
    };
    input.addEventListener('input', () => update());
    reset?.addEventListener('click', () => {
      input.value = input.dataset.defaultValue || input.defaultValue;
      update();
      input.focus();
    });
    rangeRefreshers.push(update);
    update({ persist: false });
  }

  dialogueLayer.addEventListener('click', event => { if (!event.target.closest('#dialogueNext')) advanceDialogue(); });
  $('#dialogueNext').addEventListener('click', event => { event.stopPropagation(); skipDialogueQueue(); });
  $('#acceptQuest').addEventListener('click', acceptQuest);
  $('#declineQuest').addEventListener('click', deferQuest);
  $$('[data-panel]').forEach(button => button.addEventListener('click', () => openPanel(button.dataset.panel)));
  $$('.side-panel .close-panel').forEach(button => button.addEventListener('click', () => {
    const panel = button.closest('.side-panel');
    if (panel.id === 'characterPanel') closeCharacterProfile();
    else closePanels(getPanelSide(panel));
  }));
  $('#panelScrim').addEventListener('click', () => closePanels());
  $$('[data-tabs="character"] button').forEach(button => button.addEventListener('click', () => renderCharacterTab(button.dataset.tab)));
  $$('[data-tabs="journal"] button').forEach(button => button.addEventListener('click', () => renderJournalTab(button.dataset.tab)));
  $$('.party-member').forEach(card => card.addEventListener('click', event => {
    event.stopPropagation();
    openCharacterProfile(card.dataset.characterId);
  }));
  storyStage.addEventListener('click', event => {
    if (!settingsLayer.hidden) return;
    const drawerOpen = document.body.classList.contains('drawer-left-open')
      || document.body.classList.contains('drawer-right-open');
    const interactiveTarget = event.target.closest('button, a, input, textarea, summary, details, [role="button"]');
    if (drawerOpen && !interactiveTarget) closePanels();
  });
  $$('[data-sheet]').forEach(button => button.addEventListener('click', () => openQuickSheet(button.dataset.sheet, PLAYER_ID)));
  $$('[data-close-sheet]').forEach(button => button.addEventListener('click', closeQuickSheet));
  $$('[data-close-detail]').forEach(button => button.addEventListener('click', closeDetailSheet));
  $('#openActiveQuest').addEventListener('click', () => {
    const quest = getTrackedQuest();
    if (quest) renderQuestDetail(quest.id);
  });
  $$('.map-node').forEach(node => node.addEventListener('click', () => renderMapDetail(node.dataset.location)));
  mapViewport.addEventListener('wheel', handleMapWheel, { passive: false });
  mapViewport.addEventListener('pointerdown', beginMapDrag);
  mapViewport.addEventListener('pointermove', moveMapDrag);
  mapViewport.addEventListener('pointerup', endMapDrag);
  mapViewport.addEventListener('pointercancel', endMapDrag);
  $('#quickSave').addEventListener('click', createCheckpoint);
  $('#openSettings').addEventListener('click', event => {
    event.stopPropagation();
    if (settingsLayer.hidden) openSettings(event.currentTarget);
    else closeSettings();
  });
  $('#enterGame').addEventListener('click', enterGame);
  $('#openMainLibrary').addEventListener('click', () => setMainMenuPage('library'));
  $('#closeMainLibrary').addEventListener('click', () => setMainMenuPage('home'));
  $('#openMenuSettings').addEventListener('click', event => openSettings(event.currentTarget));
  $('#returnToMainMenu').addEventListener('click', () => showMainMenu('home'));
  $$('[data-close-settings]').forEach(node => node.addEventListener('click', event => {
    event.stopPropagation();
    closeSettings();
  }));
  $$('[data-settings-tab]').forEach(button => {
    button.addEventListener('click', () => renderSettingsTab(button.dataset.settingsTab));
    button.addEventListener('keydown', event => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const tabs = $$('[data-settings-tab]');
      const current = tabs.indexOf(button);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[next].focus();
      renderSettingsTab(tabs[next].dataset.settingsTab);
    });
  });
  $$('[data-ui-language]').forEach(button => button.addEventListener('click', () => applyUiLanguage(button.dataset.uiLanguage)));
  $$('[data-theme-option]').forEach(button => button.addEventListener('click', () => applyReadingTheme(button.dataset.themeOption)));
  $$('#gameModeSetting, #difficultySetting, #rulingStyleSetting, #livingWorldSetting').forEach(control => control.addEventListener('change', savePreferences));
  $('#aiModelSetting').addEventListener('change', () => { syncAiReasoningOptions(); savePreferences(); });
  $('#aiReasoningSetting').addEventListener('change', savePreferences);
  $('#toggleAiBridge').addEventListener('click', () => setAiBridgeEnabled(!aiBridgeEnabled));
  $('#refreshAiBridge').addEventListener('click', refreshAiDashboard);
  $('#runAiSmokeTest').addEventListener('click', runAiSmokeTest);
  $('#autoplaySetting').addEventListener('change', event => { autoplay = event.target.checked; resetAutoplay(); savePreferences(); });
  $('#stageDirectionsSetting').addEventListener('change', event => { document.body.classList.toggle('hide-stage-directions', !event.target.checked); savePreferences(); });
  $('#characterColorsSetting').addEventListener('change', event => { document.body.classList.toggle('hide-story-character-colors', !event.target.checked); savePreferences(); });
  $('#guidanceSetting').addEventListener('change', event => { document.body.classList.toggle('hide-guidance', !event.target.checked); savePreferences(); });
  $('#motionSetting').addEventListener('change', event => { document.body.classList.toggle('reduced-motion', event.target.checked); savePreferences(); });
  $('#contrastSetting').addEventListener('change', event => { document.body.classList.toggle('high-contrast', event.target.checked); savePreferences(); });
  $('#createCheckpointSetting').addEventListener('click', createCheckpoint);
  $('#copySessionSummary').addEventListener('click', copySessionSummary);
  $('#leaveGame').addEventListener('click', leaveGame);
  restorePreferences();
  bindRange('readingUnitsSetting', 'readingUnitsValue', null, value => {
    const offset = Number(value);
    const paragraphs = 6 + offset;
    const signedOffset = offset > 0 ? '+' + offset : String(offset);
    return { label: uiLocale === 'en' ? `${signedOffset} · ${paragraphs} paragraphs` : `${signedOffset} · ${paragraphs} 段` };
  });
  bindRange('fontSizeSetting', 'fontSizeValue', '--story-size', value => ({ css: value + 'px', label: value + 'px' }));
  bindRange('lineHeightSetting', 'lineHeightValue', '--story-line-height', value => ({ css: value, label: Number(value).toFixed(2) }));
  bindRange('measureSetting', 'measureValue', '--story-measure', value => ({ css: value + 'px', label: value + 'px' }));
  function submitCustomAction() {
    if (storyBusy) return;
    const actionId = demo.findCustomAction(gameState, actionInput.value);
    if (!actionId) {
      toast('这句话暂时无法映射为当前可执行行动', '换一种说法');
      return;
    }
    actionInput.value = '';
    actionInput.dispatchEvent(new Event('input'));
    playTurnAction(actionId);
  }

  $('#sendAction').addEventListener('click', submitCustomAction);
  $('#actionInput').addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submitCustomAction();
    }
  });
  window.TextAdventureAI = Object.freeze({
    bridgeUrl: AI_BRIDGE_URL,
    getSettings: getAiRequestOptions,
    narrate: requestAiNarrative,
    refresh: refreshAiDashboard
  });
  document.addEventListener('keydown', event => {
    const typing = ['INPUT','TEXTAREA'].includes(document.activeElement?.tagName);
    if (event.key === 'Escape') {
      if (!questLayer.hidden) hideQuestAcquisition();
      else if (!detailSheet.hidden) closeDetailSheet();
      else if (!quickSheet.hidden) closeQuickSheet();
      else if (!$('#worldDetailLayer').hidden) closeLibraryWorldDetail();
      else if (!settingsLayer.hidden) closeSettings();
      else if (!mainMenu.hidden && !$('[data-main-menu-page="library"]').hidden) setMainMenuPage('home');
      else if (dialogueLayer.hidden) closePanels();
    }
    if (!typing && event.code === 'Space' && !dialogueLayer.hidden) {
      event.preventDefault();
      advanceDialogue();
    }
  });

  $$('.map-node').forEach(node => {
    node.hidden = !gameState.knownLocationIds.includes(node.dataset.location);
  });
  syncMapNodeStates();
  renderSceneCast();
  renderPartyVitals();
  updateMapTransform();
  renderCharacterProfile(PLAYER_ID);
  renderCharacterTab('overview');
  renderActiveObjective();
  renderJournalTab('quests');
  renderMapDetail(gameState.scene.locationId);
  renderSuggestions();
  showMainMenu('home');
})();
