(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const storyFeed = $('#storyFeed');
  const storyStage = $('#storyStage');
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
    'map.title': 'Map', 'map.world': 'World', 'map.location': 'Location', 'map.current': 'Current location', 'map.quest': 'Quest location', 'map.inspect': 'Select a location for details',
    'actions.tools': 'Action tools', 'actions.abilities': 'Skills', 'actions.items': 'Items',
    'actions.input': 'Enter an action', 'actions.placeholder': 'Describe what you want to do…',
    'actions.send': 'Send action', 'objective.current': 'Current objective',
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
    'menu.enterHint': 'Choose a world and begin a new adventure',
    'menu.releaseDemo': 'View v0.7.2 Demo',
    'menu.releaseDemoHint': 'Open the previous v0.7.2 interface in a new window',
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
    'library.saveCurrent': 'Save current session',
    'library.currentSaves': 'Current saves',
    'library.trash': 'Trash',
    'library.searchPlaceholder': 'Search names or IDs',
    'library.allKinds': 'All types',
    'library.search': 'Search',
    'library.validate': 'Validate',
    'library.copy': 'Copy',
    'library.moveToTrash': 'Trash',
    'library.restore': 'Restore',
    'setup.backMain': 'Back to main menu',
    'setup.backWorlds': 'Back to world selection',
    'setup.backCharacters': 'Back to character selection',
    'setup.worldStep': 'New adventure · 1 / 3',
    'setup.worldTitle': 'Choose a world',
    'setup.worldCopy': 'The world package defines rules, places, people, and story openings.',
    'setup.manageWorlds': 'Manage worlds',
    'setup.installedWorlds': 'Installed worlds',
    'setup.installedWorldsHint': 'Choose one to inspect its content',
    'setup.characterStep': 'New adventure · 2 / 3',
    'setup.characterTitle': 'Choose a character',
    'setup.newCharacter': 'New character',
    'setup.premades': 'Premade characters',
    'setup.premadesHint': 'Provided by the current world package',
    'setup.createStep': 'New adventure · 3 / 3',
    'setup.createTitle': 'Create character',
    'setup.identity': 'Identity',
    'setup.identityHint': 'Information the adventure will mention often',
    'setup.name': 'Name',
    'setup.pronouns': 'Address / pronouns',
    'setup.archetype': 'Character archetype',
    'setup.originIntent': 'Origin & intent',
    'setup.originIntentHint': 'Give the opening narration clear material',
    'setup.background': 'Short background',
    'setup.goal': 'Immediate goal',
    'setup.opening': 'Opening',
    'setup.fromWorld': 'Provided by the world package',
    'setup.storyOpening': 'Story opening',
    'setup.portraitUrl': 'Online portrait URL',
    'setup.optionalDirect': 'Optional · loads the original image directly',
    'setup.createAndStart': 'Create and start adventure',
    'setup.namePlaceholder': 'Character name',
    'setup.pronounsPlaceholder': 'For example: she / they / traveler',
    'setup.backgroundPlaceholder': 'Where do you come from, and what happened to you?',
    'setup.goalPlaceholder': 'What do you most want to accomplish right now?'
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
      if (document.body.dataset.runtime === 'world' || demoEnabled) {
        renderJournalTab(activeJournalTab);
        renderMapDetail(currentLocationId);
      }
      renderSessionTools();
      if (libraryUiInitialized) refreshActiveLibraryView();
      if (!mainMenu.hidden) refreshNewGameSetupLanguage();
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
  const sessionRuntime = window.TextAdventureSession;
  const gmRuntime = window.TextAdventureGM;
  const atomicRuntime = window.TextAdventureAtomicGuard;
  const turnControllerRuntime = window.TextAdventureTurnController;
  const sessionTurnController = turnControllerRuntime.createTurnController();
  if (!sessionRuntime) throw new Error('session-runtime.js must load before app.js.');
  const demo = window.DemoWorld || null;
  const demoEnabled = Boolean(demo);

  const {
    PLAYER_ID = 'player',
    COMPANION_ID = 'companion',
    colors = {},
    portraits = {},
    skillCatalog = {},
    itemCatalog = {},
    traitDetails = {},
    traitSources = {},
    mapLocations = {},
    areaDefinitions = {}
  } = demo || {};

  function createEmptyLegacyState() {
    return {
      characters: {},
      knownCharacterIds: [],
      knownLocationIds: [],
      timeline: [],
      inventory: {},
      scene: { locationId: '', castIds: [] }
    };
  }

  let gameState = demoEnabled ? demo.createInitialState() : createEmptyLegacyState();
  let characters = gameState.characters;
  let knownCharacterIds = new Set(gameState.knownCharacterIds);
  let timelineRecords = gameState.timeline;

  function escapeNarrativeToken(token) {
    return token.replace(/[-/\\^$*+?.()|[\]{}]/g, match => '\\' + match);
  }

  function narrativeCharacters() {
    if (activeSession) return [activeSession.player, ...(activeSession.scene?.characters || [])].filter(Boolean);
    return Object.values(characters);
  }

  function setNarrativeText(node, text, { expandPlayerName = false } = {}) {
    const playerName = activeSession?.player?.name || characters[PLAYER_ID]?.shortName || '';
    const content = expandPlayerName && playerName ? String(text || '').replaceAll('你', playerName) : String(text || '');
    const narrativeTokens = narrativeCharacters()
      .flatMap(profile => [profile.shortName, profile.name, ...(profile.aliases || [])]
        .filter(Boolean)
        .map(token => [token, { id: profile.id, color: profile.color || '#d9a657' }]))
      .sort((left, right) => right[0].length - left[0].length);
    node.replaceChildren();
    if (!narrativeTokens.length) {
      node.textContent = content;
      return;
    }
    const narrativeTokenCharacters = new Map(narrativeTokens);
    const narrativeTokenPattern = new RegExp(
      narrativeTokens.map(([token]) => escapeNarrativeToken(token)).join('|'),
      'g'
    );
    let cursor = 0;
    for (const match of content.matchAll(narrativeTokenPattern)) {
      const index = match.index ?? 0;
      if (index > cursor) node.append(document.createTextNode(content.slice(cursor, index)));
      const character = document.createElement('span');
      character.className = 'narrative-character';
      const profile = narrativeTokenCharacters.get(match[0]);
      character.style.setProperty('--character-color', profile.color);
      character.style.setProperty('--character-text-color', `color-mix(in srgb, ${profile.color} 58%, var(--paper))`);
      if (profile.id) character.dataset.characterId = profile.id;
      character.textContent = match[0];
      node.append(character);
      cursor = index + match[0].length;
    }
    if (cursor < content.length) node.append(document.createTextNode(content.slice(cursor)));
  }

  function syncStateAliases() {
    if (!demoEnabled) return;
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

  function projectSessionTurnBusy(session = activeSession) {
    if (!session || activeSession !== session) return;
    storyBusy = sessionTurnController.getState(session.id).status !== 'idle' || activeSessionHydrations.has(session.id);
    actionInput.disabled = storyBusy;
    $('#sendAction').disabled = storyBusy;
  }
  sessionTurnController.subscribe(event => {
    if (activeSession?.id === event.sessionId) projectSessionTurnBusy(activeSession);
  });
  let activeJournalTab = 'quests';
  let drawerTransitionTimer = null;
  let characterReturnToJournal = false;
  let currentLocationId = gameState.scene?.locationId || '';
  let pendingTravelLocationId = null;
  let activeSceneCastIds = [];
  let selectedMapLocationId = gameState.scene.locationId;
  let activeMapMode = 'location';
  let activeQuestOfferId = null;
  let mapScale = 1;
  let mapPanX = 0;
  let mapPanY = 0;
  let mapDrag = null;
  const portraitColorPromises = new Map();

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
      portrait: beat.portrait || portraits.imor || 'none',
      portraitFocus: sessionRuntime.imageFocus(beat.portraitFocus, '50% 35%'),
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
      avatar.style.backgroundPosition = beat.portraitFocus;
      avatar.classList.toggle('has-portrait', beat.portrait !== 'none');
      avatar.textContent = beat.portrait === 'none' ? beat.initial : '';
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
      node.innerHTML = '<span class="event-icon"></span><div><strong></strong><p></p></div>';
      $('.event-icon', node).textContent = beat.icon;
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
    const playerCharacter = activeSession?.player
      ? { shortName: activeSession.player.name }
      : Object.values(characters).find(character => character.partyRole === '主控角色') || characters[PLAYER_ID];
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
    dialoguePortrait.classList.toggle('has-portrait', beat.portrait !== 'none');
    $('span', dialoguePortrait).textContent = beat.portrait === 'none' ? beat.initial : '';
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
    const quest = activeSession && document.body.dataset.runtime === 'world'
      ? activeSession.objective
      : getTrackedQuest();

    if (!quest) {
      objective.hidden = false;
      $('#activeObjectiveTitle').textContent = '';
      $('#activeObjectiveCurrentStep').textContent = '';
      current.hidden = true;
      objective.dataset.state = 'empty';
      objective.disabled = true;
      objective.setAttribute('aria-disabled', 'true');
      return;
    }

    objective.hidden = false;
    $('#activeObjectiveTitle').textContent = quest.title;
    $('#activeObjectiveCurrentStep').textContent = quest.currentStep || quest.currentObjective || quest.title;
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
  function appendSettlement(turn, records = [], { open = true } = {}) {
    const settlementRecords = Array.isArray(records)
      ? records.filter(record => record && typeof record === 'object' && (
          (record.kind === 'location' && record.locationId && mapLocations[record.locationId])
          || String(record.heading || '').trim()
          || String(record.text || '').trim()
        ))
      : [];
    if (!settlementRecords.length) return null;
    const section = document.createElement('section');
    section.className = 'turn-settlement' + (open ? ' is-open' : '');
    section.innerHTML = '<button type="button" class="turn-settlement-toggle" aria-expanded="' + String(open) + '"><span class="turn-settlement-label"></span></button><div class="turn-settlement-body"><div class="turn-settlement-panel"></div></div>';
    $('.turn-settlement-label', section).innerHTML = formatTurn(turn) + ' · ' + t('ui.settlement', '结算') + ' <svg><use href="#i-chevron"></use></svg>';
    const panel = $('.turn-settlement-panel', section);
    const classByKind = {
      location: 'travel', combat: 'combat-log', item: 'travel', skill: 'system',
      level: 'system', xp: 'system', quest: 'system', 'quest-completed': 'system', world: 'travel'
    };
    settlementRecords.forEach(record => {
      if (record.kind === 'location' && record.locationId && mapLocations[record.locationId]) {
        panel.append(makeLocationSettlementRecord(record));
      } else {
        panel.append(makeSettlementRecord(
          classByKind[record.kind] || 'system',
          record.heading || t('ui.settlement', '结算'),
          record.text || ''
        ));
      }
    });
    $('.turn-settlement-toggle', section).addEventListener('click', event => {
      const open = section.classList.toggle('is-open');
      event.currentTarget.setAttribute('aria-expanded', String(open));
    });
    storyFeed.append(section);
    return section;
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
      return;
    }

    collapseSettlements();
    $('.action-waiting', storyFeed)?.remove();
    const marker = appendTurnMarker(draft.turnNumber);
    storyFeed.append(createActionCard(draft.actionText));
    scrollStoryTo(marker);
    storyBusy = true;
    window.setTimeout(() => openBeatQueue(draft.beats, {
      commit: true,
      onComplete: () => finishTurn(draft)
    }), 260);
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

  function activeCharacterVitals(character) {
    if (Number(character?.vitals?.max) > 0) {
      return {
        current: Math.max(0, Number(character.vitals.current) || 0),
        max: Number(character.vitals.max)
      };
    }
    const health = (character?.resources || []).find(resource => {
      const key = String(resource?.id || resource?.name || '').toLocaleLowerCase('en');
      return /(?:^|:)(?:health|hp|life)$/.test(key) || key === '生命';
    });
    return Number(health?.max) > 0 ? {
      current: Math.max(0, Number(health.current) || 0),
      max: Number(health.max)
    } : null;
  }

  function stableCharacterColor(character) {
    const key = String(character?.id || character?.name || 'character');
    let hash = 2166136261;
    for (let index = 0; index < key.length; index += 1) {
      hash ^= key.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return `hsl(${Math.abs(hash) % 360} 64% 60%)`;
  }

  function dominantPortraitColor(url, fallback) {
    if (portraitColorPromises.has(url)) return portraitColorPromises.get(url);
    const promise = new Promise(resolve => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.decoding = 'async';
      image.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 24;
          canvas.height = 24;
          const context = canvas.getContext('2d', { willReadFrequently: true });
          context.drawImage(image, 0, 0, 24, 24);
          const pixels = context.getImageData(0, 0, 24, 24).data;
          const buckets = new Map();
          for (let offset = 0; offset < pixels.length; offset += 4) {
            const alpha = pixels[offset + 3] / 255;
            if (alpha < .7) continue;
            const red = pixels[offset];
            const green = pixels[offset + 1];
            const blue = pixels[offset + 2];
            const max = Math.max(red, green, blue) / 255;
            const min = Math.min(red, green, blue) / 255;
            const lightness = (max + min) / 2;
            const saturation = max === min ? 0 : (max - min) / (1 - Math.abs(2 * lightness - 1));
            if (lightness < .12 || lightness > .88 || saturation < .18) continue;
            const key = `${red >> 5}:${green >> 5}:${blue >> 5}`;
            const weight = alpha * (.45 + saturation) * (1 - Math.abs(lightness - .52));
            const bucket = buckets.get(key) || { red: 0, green: 0, blue: 0, weight: 0 };
            bucket.red += red * weight;
            bucket.green += green * weight;
            bucket.blue += blue * weight;
            bucket.weight += weight;
            buckets.set(key, bucket);
          }
          const winner = [...buckets.values()].sort((left, right) => right.weight - left.weight)[0];
          if (!winner?.weight) return resolve(fallback);
          const brighten = channel => Math.round((channel / winner.weight) * .78 + 255 * .22);
          resolve(`rgb(${brighten(winner.red)}, ${brighten(winner.green)}, ${brighten(winner.blue)})`);
        } catch {
          resolve(fallback);
        }
      };
      image.onerror = () => resolve(fallback);
      image.src = url;
    });
    portraitColorPromises.set(url, promise);
    return promise;
  }

  function applyCharacterThemeColor(character, color) {
    if (!character || !color) return;
    character.color = color;
    $$('[data-character-id]').filter(node => node.dataset.characterId === character.id)
      .forEach(node => {
        node.style.setProperty('--character-color', color);
        node.style.setProperty('--character-text-color', `color-mix(in srgb, ${color} 58%, var(--paper))`);
      });
    if (activeProfileCharacterId === character.id) {
      $('#characterPanel').style.setProperty('--profile-color', color);
    }
  }

  function resolveCharacterThemeColor(character, portraitUrl) {
    const fallback = portraitUrl ? stableCharacterColor(character) : character?.color || stableCharacterColor(character);
    applyCharacterThemeColor(character, fallback);
    if (portraitUrl) void dominantPortraitColor(portraitUrl, fallback)
      .then(color => applyCharacterThemeColor(character, color));
    return fallback;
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
  function createActiveSessionCharacterCard(character, { scene = false } = {}) {
    const portraitUrl = remoteImageUrl(character?.portraitUrl);
    const vitals = activeCharacterVitals(character);
    const percent = vitals ? Math.round((vitals.current / vitals.max) * 100) : 0;
    const healthColor = getVitalColor(percent);
    const dead = vitals?.current === 0;
    const themeColor = resolveCharacterThemeColor(character, portraitUrl);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'party-member' + (scene ? ' scene-npc-card' : '') + (portraitUrl ? ' has-portrait' : '') + (dead ? ' is-dead' : '');
    card.dataset.characterId = character.id;
    card.setAttribute('aria-pressed', String(activeProfileCharacterId === character.id && $('#characterPanel').classList.contains('is-open')));
    card.setAttribute('aria-label', [
      character.name,
      character.archetypeName || character.role,
      vitals ? libraryText('Health ', '生命 ') + vitals.current + ' / ' + vitals.max : ''
    ].filter(Boolean).join(' · '));
    card.title = card.getAttribute('aria-label');
    card.style.setProperty('--character-color', themeColor);
    card.style.setProperty('--health-color', healthColor);
    card.style.setProperty('--portrait', portraitUrl ? 'url(' + JSON.stringify(portraitUrl) + ')' : 'none');
    card.style.setProperty('--portrait-focus', sessionRuntime.imageFocus(character.portraitFocus, '50% 35%'));
    card.innerHTML = '<span><b class="party-initial"></b></span><small class="party-member-name"></small><em class="party-health"><b></b></em>';
    $('.party-initial', card).textContent = portraitUrl ? '' : character.name.trim().slice(0, 1).toLocaleUpperCase() || '•';
    $('.party-member-name', card).textContent = character.name;
    const health = $('.party-health', card);
    health.hidden = !vitals;
    if (vitals) {
      health.setAttribute('aria-label', libraryText('Health ', '生命 ') + vitals.current + ' / ' + vitals.max);
      $('b', health).style.width = percent + '%';
      $('b', health).style.backgroundColor = healthColor;
    }
    card.addEventListener('click', event => {
      event.stopPropagation();
      openCharacterProfile(character.id);
    });
    return card;
  }

  function renderActiveSessionParty() {
    const rail = $('.party-rail', storyStage);
    const root = $('#partyRailList');
    if (!rail || !root) return;
    const player = activeSession?.player;
    root.replaceChildren(...(player ? [createActiveSessionCharacterCard(player)] : []));
    rail.hidden = !player;
  }

  function renderPartyVitals() {
    if (activeSession && document.body.dataset.runtime === 'world') {
      renderActiveSessionParty();
      return;
    }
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

  activeSceneCastIds = demoEnabled ? demo.deriveSceneCast(gameState) : [];

  function renderSceneCast() {
    const root = $('#sceneCast');
    if (!root) return;
    if (activeSession && document.body.dataset.runtime === 'world') {
      const sceneCharacters = activeSession.scene?.characters || [];
      activeSceneCastIds = sceneCharacters.map(character => character.id);
      const cards = sceneCharacters.map(character => createActiveSessionCharacterCard(character, { scene: true }));
      if (cards.length) {
        root.replaceChildren(...cards);
      } else {
        const empty = document.createElement('p');
        empty.className = 'scene-cast-empty';
        empty.textContent = libraryText('No other character has entered this scene yet.', '当前场景还没有其他人物。');
        root.replaceChildren(empty);
      }
      const container = $('.story-party', storyStage);
      if (container) {
        container.hidden = false;
        container.classList.toggle('is-empty', cards.length === 0);
      }
      return;
    }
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
      card.className = 'party-member scene-npc-card' + (dead ? ' is-dead' : '') + (profile.portrait && profile.portrait !== 'none' ? ' has-portrait' : '');
      card.dataset.characterId = characterId;
      card.setAttribute('aria-pressed', String(activeProfileCharacterId === characterId && $('#characterPanel').classList.contains('is-open')));
      card.setAttribute('aria-label', profile.shortName + ' · ' + profession + ' · ' + (dead ? t('ui.dead', '死亡') : t('ui.health', '生命') + ' ' + profile.vitals.current + ' / ' + profile.vitals.max));
      card.title = profile.name + ' · ' + profession;
      const healthColor = getVitalColor(percent);
      card.style.setProperty('--character-color', profile.color);
      card.style.setProperty('--portrait', profile.portrait);
      card.style.setProperty('--health-color', healthColor);
      card.innerHTML = '<span><b class="party-initial"></b></span><small class="party-member-name"></small><em class="party-health" aria-label="生命"><b></b></em>';
      $('.party-initial', card).textContent = profile.portrait && profile.portrait !== 'none' ? '' : profile.initial;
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
    if (activeSession && document.body.dataset.runtime === 'world') return activeSession.player?.id === characterId;
    return $$('.party-rail .party-member[data-character-id]').some(member => member.dataset.characterId === characterId);
  }

  function syncCharacterTabAvailability(characterId) {
    if (activeSession && document.body.dataset.runtime === 'world') {
      const playerProfile = activeSession.player?.id === characterId;
      $('#characterPanel').classList.toggle('is-limited-profile', !playerProfile);
      $$('[data-tabs="character"] button').forEach(button => {
        const disabled = !playerProfile && button.dataset.tab !== 'overview';
        button.disabled = disabled;
        button.setAttribute('aria-disabled', String(disabled));
      });
      return;
    }
    const restricted = !isPartyCharacter(characterId);
    $('#characterPanel').classList.toggle('is-limited-profile', restricted);
    $$('[data-tabs="character"] button').forEach(button => {
      const disabled = restricted && button.dataset.tab !== 'overview';
      button.disabled = disabled;
      button.setAttribute('aria-disabled', String(disabled));
    });
  }

  function localizedGender(value) {
    const normalized = String(value || '').trim().toLocaleLowerCase('en');
    const labels = {
      female: libraryText('Female', '女性'),
      male: libraryText('Male', '男性'),
      nonbinary: libraryText('Non-binary', '非二元'),
      'non-binary': libraryText('Non-binary', '非二元')
    };
    return labels[normalized] || value;
  }

  function romanSkillLevel(value) {
    let level = Math.max(1, Math.trunc(Number(value) || 1));
    const numerals = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let result = '';
    for (const [amount, numeral] of numerals) {
      while (level >= amount) {
        result += numeral;
        level -= amount;
      }
    }
    return result;
  }

  function itemQualityColor(entry) {
    if (entry.qualityColor) return entry.qualityColor;
    const anchors = ['#eceff4', '#56c271', '#4da3ff', '#b56cff', '#ff9f43', '#ff4d4f'];
    const count = Math.max(1, Number(entry.qualityCount) || 1);
    if (count === 1) return anchors[0];
    const position = Math.max(0, Math.min(count - 1, Number(entry.qualityIndex) || 0)) / (count - 1) * (anchors.length - 1);
    const leftIndex = Math.floor(position);
    const rightIndex = Math.min(anchors.length - 1, Math.ceil(position));
    const amount = position - leftIndex;
    const parse = color => [1, 3, 5].map(offset => Number.parseInt(color.slice(offset, offset + 2), 16));
    const left = parse(anchors[leftIndex]);
    const right = parse(anchors[rightIndex]);
    const mixed = left.map((channel, index) => Math.round(channel + (right[index] - channel) * amount));
    return `rgb(${mixed.join(', ')})`;
  }

  function itemQualityLabel(entry) {
    if (entry.quality) return entry.quality;
    const labels = {
      common: libraryText('Common', '普通'),
      uncommon: libraryText('Uncommon', '优良'),
      rare: libraryText('Rare', '稀有'),
      epic: libraryText('Epic', '史诗'),
      legendary: libraryText('Legendary', '传说'),
      artifact: libraryText('Artifact', '神器')
    };
    return labels[String(entry.qualityKey || '').toLocaleLowerCase('en')] || libraryText('Common', '普通');
  }

  function traitEffectLabel(effect) {
    const name = String(effect?.name || '').trim().replace(/\b[a-z]/g, letter => letter.toLocaleUpperCase('en'));
    const modifier = Number(effect?.modifier) || 0;
    return name + ' ' + (modifier > 0 ? '+' : '') + modifier;
  }

  function createSessionRulesEntry(entry, kind) {
    const item = document.createElement('details');
    const actionable = kind === 'skill' || kind === 'ability' || kind === 'item';
    item.className = 'game-entry session-rules-entry' + (kind === 'trait' ? ' character-trait' : '');
    item.innerHTML = kind === 'trait'
      ? '<summary><span class="game-entry-copy"><strong></strong><span class="trait-effect-list"></span></span><svg><use href="#i-chevron"></use></svg></summary><div class="game-entry-detail"><p></p></div>'
      : '<summary><span class="game-entry-icon"></span><span class="game-entry-copy"><strong></strong><small></small></span><span class="game-entry-rank"><b></b></span><svg><use href="#i-chevron"></use></svg><button type="button" class="game-entry-use"></button></summary><div class="game-entry-detail"><p></p></div>';
    const icon = $('.game-entry-icon', item);
    if (icon) icon.textContent = entry.name.trim().slice(0, 1).toLocaleUpperCase() || '•';
    $('.game-entry-copy strong', item).textContent = entry.name;
    const meta = kind === 'item'
      ? [entry.category || libraryText('Item', '物品'), libraryText('Quantity ', '数量 ') + Math.max(1, Number(entry.quantity) || 1)].join(' · ')
      : kind === 'skill'
        ? entry.category || libraryText('Skill', '技能')
        : kind === 'ability'
          ? entry.category || libraryText('Ability', '能力')
          : '';
    const metaNode = $('.game-entry-copy small', item);
    if (metaNode) {
      metaNode.textContent = meta;
      metaNode.hidden = !meta;
    }
    if (kind === 'trait') {
      const effects = $('.trait-effect-list', item);
      (entry.effects || []).forEach(effect => {
        const chip = document.createElement('span');
        chip.className = Number(effect.modifier) < 0 ? 'is-negative' : 'is-positive';
        chip.textContent = traitEffectLabel(effect);
        effects.append(chip);
      });
      effects.hidden = !effects.childElementCount;
    }
    if (actionable) {
      const rankNode = $('.game-entry-rank', item);
      if (kind === 'item') {
        $('b', rankNode).textContent = itemQualityLabel(entry);
        rankNode.classList.add('is-rarity');
        rankNode.style.setProperty('--rarity-color', itemQualityColor(entry));
      } else {
        $('b', rankNode).textContent = romanSkillLevel(entry.level);
      }
      const useButton = $('.game-entry-use', item);
      useButton.textContent = libraryText('Use', '使用');
      useButton.disabled = storyBusy;
      useButton.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        if (storyBusy) return;
        actionInput.value = libraryText('Use ', '使用') + entry.name;
        actionInput.dispatchEvent(new Event('input'));
        actionInput.focus();
      });
    }
    $('.game-entry-detail p', item).textContent = entry.description || libraryText('No additional description is provided by this world package.', '世界包暂未提供更多说明。');
    return item;
  }

  function appendSessionRulesSection(root, title, entries, kind) {
    if (!entries.length) return;
    const section = document.createElement('section');
    section.className = 'session-rules-section';
    const heading = document.createElement('h4');
    heading.textContent = title;
    const list = document.createElement('div');
    list.className = 'game-entry-list';
    list.replaceChildren(...entries.map(entry => createSessionRulesEntry(entry, kind)));
    section.append(heading, list);
    root.append(section);
  }

  function renderSessionRulesEmpty(root, label) {
    const empty = document.createElement('div');
    empty.className = 'empty-state session-rules-empty';
    empty.textContent = label;
    root.append(empty);
  }

  function renderCharacterProfile(characterId) {
    if (activeSession && document.body.dataset.runtime === 'world') {
      const profile = sessionRuntime.findCharacter(activeSession, characterId);
      if (!profile) return;
      const playerProfile = profile.id === activeSession.player.id;
      activeProfileCharacterId = profile.id;
      syncCharacterTabAvailability(profile.id);
      const portraitUrl = remoteImageUrl(profile.portraitUrl);
      const portraitNode = $('#profilePortrait');
      $('#characterPanel').style.setProperty('--profile-color', profile.color || (playerProfile ? '#d9a657' : '#65c7bd'));
      portraitNode.style.setProperty('--portrait', portraitUrl ? 'url(' + JSON.stringify(portraitUrl) + ')' : 'none');
      portraitNode.classList.toggle('has-portrait', Boolean(portraitUrl));
      portraitNode.style.backgroundSize = 'cover';
      portraitNode.style.backgroundPosition = sessionRuntime.imageFocus(profile.portraitFocus, '50% 35%');
      $('#profilePortrait small').hidden = Boolean(portraitUrl);
      $('#profileInitial').textContent = portraitUrl ? '' : profile.name.trim().slice(0, 1).toLocaleUpperCase() || '•';
      const profileRole = profile.archetypeName || profile.role || (playerProfile
        ? activeSession.source === 'premade' ? profile.traits?.[1] || libraryText('Premade character', '预设角色') : libraryText('Created character', '自建角色')
        : libraryText('Scene character', '场景人物'));
      $('#profileRole').textContent = profile.progression
        ? libraryText(`Level ${profile.progression.level} · ${profileRole}`, `等级 ${profile.progression.level} · ${profileRole}`)
        : profileRole;
      $('#profileName').textContent = profile.name;
      $('#profileQuote').textContent = playerProfile
        ? profile.goal || activeSession.storyStart.name
        : profile.role || libraryText('Present in the current scene', '当前场景人物');
      $('#profileSummary').textContent = profile.background || profile.summary || libraryText('No additional public information is known yet.', '目前还没有更多公开信息。');
      const resourceLabels = {
        health: libraryText('Health', '生命'),
        stamina: libraryText('Stamina', '耐力'),
        mana: libraryText('Mana', '法力')
      };
      const resourceOrder = { health: 0, stamina: 1, mana: 2 };
      const resourceMeters = [...(profile.resources || [])]
        .sort((left, right) => (resourceOrder[left.name.toLocaleLowerCase('en')] ?? 99) - (resourceOrder[right.name.toLocaleLowerCase('en')] ?? 99))
        .map(resource => ({
          label: resourceLabels[resource.name.toLocaleLowerCase('en')] || resource.name,
          value: `${resource.current} / ${resource.max}`,
          percent: resource.max > 0 ? Math.max(0, Math.min(100, resource.current / resource.max * 100)) : 0,
          className: resource.name.toLocaleLowerCase('en'),
          color: resource.color
        }));
      if (profile.progression) {
        resourceMeters.push({
          label: libraryText('Experience', '经验'),
          value: `${profile.progression.xp} / ${profile.progression.nextLevelXp}`,
          percent: Math.max(0, Math.min(100, profile.progression.xp / profile.progression.nextLevelXp * 100)),
          className: 'experience',
          color: ''
        });
      }
      $('#profileMeters').replaceChildren(...resourceMeters.map(meter => {
        const row = document.createElement('div');
        row.innerHTML = '<span><span></span><b></b></span><i><em></em></i>';
        $('span span', row).textContent = meter.label;
        $('b', row).textContent = meter.value;
        const track = $('i', row);
        const fill = $('em', row);
        track.className = meter.className;
        fill.style.width = meter.percent + '%';
        if (meter.color) fill.style.backgroundColor = meter.color;
        return row;
      }));
      const attributeLabels = {
        constitution: libraryText('Constitution', '体魄'),
        strength: libraryText('Strength', '力量'),
        dexterity: libraryText('Dexterity', '敏捷'),
        intelligence: libraryText('Intelligence', '学识'),
        wisdom: libraryText('Wisdom', '感知'),
        charisma: libraryText('Charisma', '魅力')
      };
      const facts = (profile.attributes || []).map(attribute => [
        attributeLabels[attribute.name.toLocaleLowerCase('en')] || attribute.name,
        String(attribute.value)
      ]);
      $('#profileFacts').replaceChildren(...facts.map(pair => {
        const cell = document.createElement('div');
        cell.innerHTML = '<span></span><b></b>';
        $('span', cell).textContent = pair[0];
        $('b', cell).textContent = pair[1];
        return cell;
      }));
      const statuses = profile.statuses || [];
      const visibleStatuses = statuses.length ? statuses : [libraryText('No abnormal status', '无异常状态')];
      $('#profileStatuses').replaceChildren(...visibleStatuses.map(status => {
        const node = document.createElement('span');
        node.textContent = status;
        node.classList.toggle('is-empty', !statuses.length);
        return node;
      }));
      const summaryKicker = $('#characterOverview .panel-section.prose .section-kicker');
      if (summaryKicker) summaryKicker.textContent = libraryText('Known information', '已知信息');
      return;
    }
    const profile = characters[characterId];
    if (!profile) return;
    activeProfileCharacterId = characterId;
    syncCharacterTabAvailability(characterId);
    $('#characterPanel').style.setProperty('--profile-color', profile.color);
    $('#profilePortrait').style.setProperty('--portrait', profile.portrait);
    const hasPortrait = Boolean(profile.portrait && profile.portrait !== 'none');
    $('#profilePortrait').classList.toggle('has-portrait', hasPortrait);
    $('#profileInitial').textContent = hasPortrait ? '' : profile.initial;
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
    if (profile.progression) {
      const experience = profile.progression;
      const row = document.createElement('div');
      row.innerHTML = '<span><span>经验</span><b></b></span><i class="experience"><em></em></i>';
      $('b', row).textContent = experience.xp + ' / ' + experience.nextLevelXp;
      $('em', row).style.width = Math.max(0, Math.min(100, experience.xp / experience.nextLevelXp * 100)) + '%';
      $('#profileMeters').append(row);
    }
    $('#profileFacts').replaceChildren(...(profile.facts || []).map(pair => {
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
    if (activeSession && document.body.dataset.runtime === 'world') {
      const profile = sessionRuntime.findCharacter(activeSession, activeProfileCharacterId);
      const playerProfile = profile?.id === activeSession.player.id;
      if (tab !== 'overview' && !playerProfile) tab = 'overview';
      $$('[data-tabs="character"] button').forEach(button => {
        const active = button.dataset.tab === tab;
        button.classList.toggle('active', active);
        button.setAttribute('aria-selected', String(active));
      });
      $('#characterOverview').hidden = tab !== 'overview';
      $('#characterTabContent').hidden = tab === 'overview';
      $('#characterTabContent').replaceChildren();
      if (tab === 'traits') {
        const traits = profile?.traitEntries?.length
          ? profile.traitEntries
          : (profile?.traits || []).map(name => ({ name, description: '', effects: [] }));
        const list = document.createElement('div');
        list.className = 'character-trait-list';
        list.replaceChildren(...traits.map(trait => createSessionRulesEntry({
          ...trait,
          description: trait.description || traitDetails[trait.name]
        }, 'trait')));
        if (traits.length) $('#characterTabContent').append(list);
        else renderSessionRulesEmpty($('#characterTabContent'), libraryText('No traits are recorded for this character.', '这个角色尚未记录特质。'));
      } else if (tab === 'abilities') {
        appendSessionRulesSection($('#characterTabContent'), libraryText('Skills', '技能'), profile?.skills || [], 'skill');
        appendSessionRulesSection($('#characterTabContent'), libraryText('Abilities', '能力'), profile?.abilities || [], 'ability');
        if (!$('#characterTabContent').childElementCount) {
          renderSessionRulesEmpty($('#characterTabContent'), libraryText('This world package provides no skills or abilities for the character.', '世界包没有为这个角色提供技能或能力。'));
        }
      } else if (tab === 'gear') {
        appendSessionRulesSection($('#characterTabContent'), libraryText('Items', '物品'), profile?.items || [], 'item');
        if (!$('#characterTabContent').childElementCount) {
          renderSessionRulesEmpty($('#characterTabContent'), libraryText('This world package provides no starting items for the character.', '世界包没有为这个角色提供初始物品。'));
        }
      }
      return;
    }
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
  function createActiveSessionJournalEntry({ title, body, kicker = '', button = false, onClick = null }) {
    const node = document.createElement(button ? 'button' : 'article');
    if (button) node.type = 'button';
    node.className = 'game-entry session-journal-entry';
    node.innerHTML = '<span class="game-entry-icon"></span><span class="game-entry-copy"><small></small><strong></strong><p></p></span>';
    $('.game-entry-icon', node).textContent = String(title || '•').trim().slice(0, 1).toLocaleUpperCase() || '•';
    $('.game-entry-copy small', node).textContent = kicker;
    $('.game-entry-copy strong', node).textContent = title;
    $('.game-entry-copy p', node).textContent = body;
    if (onClick) node.addEventListener('click', onClick);
    return node;
  }

  function renderActiveSessionJournal(tab, root) {
    const session = activeSession;
    if (!session) return;
    if (tab === 'quests') {
      renderJournalSummary(libraryText('Current objective', '当前目标'), libraryText('Only accepted or personal goals appear here.', '这里只记录已接受的目标或角色个人目标。'));
      if (!session.objective) {
        root.innerHTML = '<div class="empty-state"></div>';
        $('.empty-state', root).textContent = libraryText('No tracked objective yet.', '当前还没有追踪目标。');
        return;
      }
      root.replaceChildren(createActiveSessionJournalEntry({
        title: session.objective.title,
        body: session.objective.currentStep,
        kicker: libraryText('Active', '进行中')
      }));
      return;
    }
    if (tab === 'timeline') {
      renderJournalSummary(libraryText('Session timeline', '会话时间线'), libraryText('Committed opening and turn records from this save.', '这里显示已提交到当前存档的开场与回合记录。'));
      const records = session.narrative?.records || [];
      if (!records.length) {
        root.innerHTML = '<div class="empty-state"></div>';
        $('.empty-state', root).textContent = libraryText('The session has not recorded a narrative turn yet.', '会话尚未记录叙事回合。');
        return;
      }
      root.replaceChildren(...records.slice().reverse().map(record => createActiveSessionJournalEntry({
        title: record.turn === 0 ? session.storyStart.name : formatTurn(record.turn),
        body: record.action || record.text,
        kicker: record.kind === 'opening' ? libraryText('Opening', '开场') : libraryText('Committed turn', '已提交回合')
      })));
      return;
    }
    if (tab === 'people') {
      renderJournalSummary(libraryText('Known people', '已知人物'), libraryText('Only verified characters in the active session are listed.', '这里只列出当前会话中已验证的人物实体。'));
      const people = [session.player, ...(session.scene?.characters || [])].filter(Boolean);
      root.replaceChildren(...people.map(person => createActiveSessionJournalEntry({
        title: person.name,
        body: person.background || person.summary || libraryText('No further public information.', '暂无更多公开信息。'),
        kicker: person.id === session.player.id ? libraryText('Player', '玩家') : libraryText('Current scene', '当前场景'),
        button: true,
        onClick: () => openCharacterProfile(person.id, { returnToJournal: true })
      })));
      return;
    }
    renderJournalSummary(libraryText('Known places', '已知地点'), libraryText('Current location and verified exits from the world package.', '显示当前地点与世界包中已验证的出口。'));
    const location = session.currentLocation;
    const exits = (location.exits || []).map(exit => exit.name).join('、');
    root.replaceChildren(createActiveSessionJournalEntry({
      title: location.areaName || location.name,
      body: location.summary || (exits ? libraryText('Exits: ', '可前往：') + exits : session.storyStart.description),
      kicker: location.areaName ? location.name : libraryText('Current location', '当前位置')
    }));
  }

  function renderJournalTab(tab = 'quests') {
    activeJournalTab = tab;
    $$('[data-tabs="journal"] button').forEach(button => button.classList.toggle('active', button.dataset.tab === tab));
    const root = $('#journalContent');
    root.className = tab === 'timeline' ? 'quest-list timeline-list' : 'quest-list';

    if (activeSession && document.body.dataset.runtime === 'world') {
      renderActiveSessionJournal(tab, root);
      return;
    }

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
  function sessionMapModel() {
    if (activeMapMode === 'world') {
      const worldMap = activeSession?.world?.map || {};
      const locations = (worldMap.locations || []).filter(location => location.visibility !== 'hidden');
      const currentLocation = locations.find(location => location.id === activeSession.currentLocation.id)
        || (worldMap.locations || []).find(location => location.id === activeSession.currentLocation.id)
        || null;
      const currentRegionName = activeSession.currentLocation.region || currentLocation?.region || '';
      const regions = (worldMap.regions || []).filter(region => region.visibility !== 'hidden');
      const currentRegion = regions.find(region => region.name === currentRegionName) || null;
      const realmRegions = regions
        .filter(region => !currentRegion?.realm || region.realm === currentRegion.realm)
        .sort((left, right) => {
          const leftDistance = Math.hypot((left.x ?? 0) - (currentRegion?.x ?? 0), (left.y ?? 0) - (currentRegion?.y ?? 0));
          const rightDistance = Math.hypot((right.x ?? 0) - (currentRegion?.x ?? 0), (right.y ?? 0) - (currentRegion?.y ?? 0));
          return leftDistance - rightDistance || left.name.localeCompare(right.name);
        })
        .slice(0, 9)
        .map(region => ({
          ...region,
          mapKind: 'region',
          currentRegion: region.id === currentRegion?.id,
          current: false,
          exits: []
        }));
      const locationNodes = locations
        .filter(location => !currentRegionName || location.region === currentRegionName)
        .map(location => ({
        ...location,
        mapKind: 'location',
        current: location.id === activeSession.currentLocation.id,
        exits: []
      }));
      if (currentLocation && !locationNodes.some(location => location.id === currentLocation.id)) {
        locationNodes.push({ ...currentLocation, mapKind: 'location', current: true, exits: [] });
      }
      const nodes = [...realmRegions, ...locationNodes];
      const current = locationNodes.find(node => node.current) || locationNodes[0] || null;
      return { mode: 'world', current, currentRegion, regions: realmRegions, locations: locationNodes, nodes, edges: [], exits: [] };
    }
    const graph = sessionRuntime.locationGraph(activeSession);
    const nodes = graph.nodes.map(area => ({
      ...area,
      current: area.id === graph.current?.id
    }));
    return {
      mode: 'location',
      current: nodes.find(node => node.current) || nodes[0] || null,
      nodes,
      edges: graph.edges,
      exits: graph.exits
    };
  }

  function currentSessionMapNodeId() {
    if (!activeSession) return currentLocationId;
    return activeMapMode === 'world'
      ? activeSession.currentLocation?.id
      : activeSession.currentLocation?.areaId || activeSession.currentLocation?.id;
  }

  function setActiveMapMode(mode, { render = true } = {}) {
    activeMapMode = mode === 'world' ? 'world' : 'location';
    $$('[data-map-mode]').forEach(button => {
      const active = button.dataset.mapMode === activeMapMode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    pendingTravelLocationId = null;
    mapCanvas.dataset.sessionMapKey = '';
    if (render && activeSession && document.body.dataset.runtime === 'world') {
      renderMapDetail(currentSessionMapNodeId());
    }
  }

  function sessionMapPositions(model) {
    const positions = new Map();
    if (model.mode === 'world') {
      const currentRegion = model.currentRegion || model.regions?.find(region => region.currentRegion) || null;
      (model.regions || []).forEach((region, index) => {
        const fallbackAngle = (Math.PI * 2 * index) / Math.max(1, model.regions.length);
        const x = Number.isFinite(region.x) && Number.isFinite(currentRegion?.x)
          ? 50 + (region.x - currentRegion.x) * 32
          : 50 + Math.cos(fallbackAngle) * 32;
        const y = Number.isFinite(region.y) && Number.isFinite(currentRegion?.y)
          ? 50 - (region.y - currentRegion.y) * 32
          : 50 + Math.sin(fallbackAngle) * 32;
        positions.set(region.id, { x, y });
      });
      const regionCenter = positions.get(currentRegion?.id) || { x: 50, y: 50 };
      const localLocations = model.locations || [];
      const positioned = localLocations.filter(location => Number.isFinite(location.x) && Number.isFinite(location.y));
      const minX = Math.min(...positioned.map(location => location.x));
      const maxX = Math.max(...positioned.map(location => location.x));
      const minY = Math.min(...positioned.map(location => location.y));
      const maxY = Math.max(...positioned.map(location => location.y));
      localLocations.forEach((location, index) => {
        const fallbackAngle = (Math.PI * 2 * index) / Math.max(1, localLocations.length) - Math.PI / 2;
        positions.set(location.id, {
          x: Number.isFinite(location.x) && maxX > minX
            ? regionCenter.x - 12 + ((location.x - minX) / (maxX - minX)) * 24
            : regionCenter.x + Math.cos(fallbackAngle) * 10,
          y: Number.isFinite(location.y) && maxY > minY
            ? regionCenter.y + 12 - ((location.y - minY) / (maxY - minY)) * 24
            : regionCenter.y + Math.sin(fallbackAngle) * 10
        });
      });
      return positions;
    }
    const adjacency = new Map(model.nodes.map(node => [node.id, []]));
    model.edges.forEach(edge => {
      adjacency.get(edge.from)?.push(edge.to);
      adjacency.get(edge.to)?.push(edge.from);
    });
    const depths = new Map();
    if (model.current) depths.set(model.current.id, 0);
    const queue = model.current ? [model.current.id] : [];
    while (queue.length) {
      const id = queue.shift();
      for (const next of adjacency.get(id) || []) {
        if (depths.has(next)) continue;
        depths.set(next, depths.get(id) + 1);
        queue.push(next);
      }
    }
    const maxConnectedDepth = Math.max(0, ...depths.values());
    model.nodes.forEach(node => {
      if (!depths.has(node.id)) depths.set(node.id, maxConnectedDepth + 1);
    });
    const levels = new Map();
    model.nodes.forEach(node => {
      const depth = depths.get(node.id);
      const nodes = levels.get(depth) || [];
      nodes.push(node);
      levels.set(depth, nodes);
    });
    [...levels.entries()].sort(([left], [right]) => left - right).forEach(([depth, nodes]) => {
      if (depth === 0) {
        nodes.forEach(node => positions.set(node.id, { x: 50, y: 50 }));
        return;
      }
      const radius = Math.min(41, 19 + (depth - 1) * 10);
      const startAngle = -Math.PI / 2 + depth * .38;
      nodes.forEach((node, index) => {
        const angle = startAngle + (Math.PI * 2 * index) / Math.max(1, nodes.length);
        positions.set(node.id, {
          x: 50 + Math.cos(angle) * radius,
          y: 50 + Math.sin(angle) * radius * .86
        });
      });
    });
    return positions;
  }

  function renderSessionMap() {
    const model = sessionMapModel();
    if (!model.current) {
      mapCanvas.replaceChildren();
      return model;
    }
    const mapKey = [model.mode, model.current.id, ...model.nodes.map(node => `${node.id}:${node.name}:${node.x}:${node.y}:${node.imageUrl || ''}`), ...model.edges.map(edge => `${edge.from}>${edge.to}`)].join('|');
    if (mapCanvas.dataset.sessionMapKey === mapKey) return model;
    mapCanvas.dataset.sessionMapKey = mapKey;
    const positions = sessionMapPositions(model);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('session-map-links');
    svg.setAttribute('aria-hidden', 'true');
    model.edges.forEach(edge => {
      const from = positions.get(edge.from);
      const to = positions.get(edge.to);
      if (!from || !to) return;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', `${from.x}%`);
      line.setAttribute('y1', `${from.y}%`);
      line.setAttribute('x2', `${to.x}%`);
      line.setAttribute('y2', `${to.y}%`);
      svg.append(line);
    });
    const exitIds = new Set(model.exits.map(exit => exit.id));
    const nodes = model.nodes.map(node => {
      const position = positions.get(node.id) || { x: 50, y: 50 };
      const button = document.createElement('button');
      button.type = 'button';
      if (node.mapKind === 'region') {
        const imageUrl = remoteImageUrl(node.imageUrl);
        button.className = 'map-region-tile' + (node.currentRegion ? ' current-region' : '');
        button.dataset.location = node.id;
        button.style.setProperty('--x', position.x + '%');
        button.style.setProperty('--y', position.y + '%');
        button.style.setProperty('--region-image', imageUrl ? 'url(' + JSON.stringify(imageUrl) + ')' : 'none');
        button.style.setProperty('--region-focus', node.imageFocus || '50% 50%');
        button.innerHTML = '<span><strong></strong><small></small></span>';
        $('strong', button).textContent = node.name;
        $('small', button).textContent = node.currentRegion
          ? libraryText('Current region', '当前地区')
          : node.realm || libraryText('Known region', '已知地区');
        button.addEventListener('click', () => renderMapDetail(node.id));
        return button;
      }
      button.className = 'map-node session-map-node'
        + (node.current ? ' current' : exitIds.has(node.id) ? ' verified-exit' : ' known-area')
        + (model.mode === 'world' ? ' session-world-node session-world-location' : '');
      button.dataset.location = node.id;
      button.style.setProperty('--x', position.x + '%');
      button.style.setProperty('--y', position.y + '%');
      button.innerHTML = '<i></i><span><strong></strong><small></small></span>';
      $('strong', button).textContent = node.name;
      $('small', button).textContent = node.current
        ? libraryText(model.mode === 'world' ? 'Current location' : 'Current area', model.mode === 'world' ? '当前位置' : '当前区域')
        : model.mode === 'world'
          ? node.region || libraryText('Known location', '已知地点')
          : exitIds.has(node.id) ? libraryText('Connected area', '相邻场景') : libraryText('Known area', '已知场景');
      button.addEventListener('click', () => renderMapDetail(node.id));
      return button;
    });
    mapCanvas.replaceChildren(svg, ...nodes);
    mapScale = 1;
    mapPanX = 0;
    mapPanY = 0;
    updateMapTransform();
    return model;
  }

  function renderMapDetail(id = currentLocationId) {
    if (activeSession && document.body.dataset.runtime === 'world') {
      const location = activeSession.currentLocation;
      const model = renderSessionMap();
      const selected = model.nodes.find(node => node.id === id) || model.current;
      const mapDetail = $('#mapDetail');
      if (!selected) {
        mapDetail.replaceChildren();
        return;
      }
      selectedMapLocationId = selected.id;
      currentLocationId = model.current.id;
      mapDetail.className = 'map-detail session-map-detail';
      mapDetail.innerHTML = '<span class="section-kicker"></span><h3></h3><p></p><div class="tag-row session-map-exits"></div>';
      mapDetail.onclick = null;
      const directExit = model.exits.some(exit => exit.id === selected.id);
      const isRegion = selected.mapKind === 'region';
      $('.section-kicker', mapDetail).textContent = isRegion
        ? selected.currentRegion
          ? libraryText('Current region', '当前地区')
          : selected.realm || libraryText('Known region', '已知地区')
        : selected.current
        ? libraryText(model.mode === 'world' ? 'Current location' : 'Current area', model.mode === 'world' ? '当前位置' : '当前场景')
        : model.mode === 'world'
          ? selected.region || libraryText('Known location', '已知地点')
          : directExit ? libraryText('Connected area', '相邻场景') : libraryText('Known area', '已知场景');
      $('h3', mapDetail).textContent = selected.name;
      $('p', mapDetail).textContent = selected.summary || (selected.current
        ? activeSession.storyStart.description
        : libraryText('No additional public description is available.', '暂无更多公开说明。'));
      const exitRoot = $('.session-map-exits', mapDetail);
      (selected.exits || []).forEach(exit => {
        const tag = document.createElement('span');
        tag.textContent = libraryText('Exit · ', '出口 · ') + exit.name;
        exitRoot.append(tag);
      });
      exitRoot.hidden = !exitRoot.childElementCount;
      if (model.mode === 'location' && !selected.current && directExit) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'map-travel-button';
        button.textContent = libraryText('Travel', '旅行');
        button.disabled = storyBusy;
        button.addEventListener('click', event => {
          event.stopPropagation();
          showTravelConfirm(selected.id);
        });
        mapDetail.classList.add('can-travel');
        mapDetail.append(button);
      }
      $$('[data-location]', mapCanvas).forEach(node => node.classList.toggle('selected', node.dataset.location === selected.id));
      const header = $('#mapPanel .map-header .section-kicker');
      if (header) header.textContent = activeSession.world.title;
      const hint = $('.map-zoom-hint');
      if (hint) hint.textContent = model.mode === 'world'
        ? libraryText('Regions and locations follow world-package coordinates.', '地区与地点根据世界包坐标显示。')
        : libraryText('Local scenes and routes follow the current location graph.', '本地场景与路线根据连接关系自动更新。');
      return;
    }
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
    const sessionTarget = activeSession && document.body.dataset.runtime === 'world'
      ? sessionRuntime.locationGraph(activeSession).exits.find(area => area.id === id)
      : null;
    const location = mapLocations[id];
    const destinationName = sessionTarget?.name || location?.[0] || id;
    if (!destinationName) return;
    pendingTravelLocationId = id;
    const mapDetail = $('#mapDetail');
    mapDetail.className = 'map-detail is-travel-confirm';
    mapDetail.onclick = null;
    mapDetail.innerHTML = '<span class="section-kicker"></span><div class="map-confirm-copy"><h3></h3><p></p></div><div class="map-confirm-actions"><button type="button" data-map-cancel></button><button type="button" data-map-confirm></button></div>';
    $('.section-kicker', mapDetail).textContent = t('ui.travelConfirm', '旅行确认');
    $('[data-map-cancel]', mapDetail).textContent = t('ui.cancel', '取消');
    $('[data-map-confirm]', mapDetail).textContent = t('ui.confirmTravel', '确认旅行');
    $('h3', mapDetail).textContent = t('ui.goTo', '前往{name}').replace('{name}', destinationName);
    $('p', mapDetail).textContent = t('ui.confirmLeave', '确认离开当前位置并前往{name}？').replace('{name}', destinationName);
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
    if (activeSession && document.body.dataset.runtime === 'world') {
      const target = sessionRuntime.locationGraph(activeSession).exits.find(area => area.id === id);
      pendingTravelLocationId = null;
      closeDetailSheet();
      closePanels('right');
      if (!target) {
        toast(libraryText('This route is no longer available.', '这条路线当前已不可用。'), id);
        renderMapDetail(currentSessionMapNodeId());
        return;
      }
      const action = libraryText('Travel to ', '前往') + target.name;
      void playPreparedSessionAction(action, { travelTargetId: id });
      return;
    }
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
    if (event.button !== 0 || event.target.closest('[data-location], .map-zoom-hint')) return;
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
    $$('[data-panel]').forEach(button => {
      const active = document.getElementById(button.dataset.panel)?.classList.contains('is-open') || false;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-expanded', String(active));
    });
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
      if (open !== panel) {
        open.classList.remove('is-open');
        open.setAttribute('aria-hidden','true');
      }
    });
    if (id !== 'characterPanel') characterReturnToJournal = false;
    if (id !== 'mapPanel') hideTravelConfirm();
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden','false');
    updatePanelState();
    lockDrawerTransition(side);
    if (id === 'mapPanel' && activeSession && document.body.dataset.runtime === 'world') {
      setActiveMapMode(activeMapMode);
      const session = activeSession;
      void hydrateActiveSessionFromWorld({ force: true }).catch(error => {
        if (activeSession === session) toast(phaseMessage(error.phase || 'hydrate'), error.message);
      });
    }
  }

  let libraryUiInitialized = false;
  let librarySelectedWorldKey = '';
  let libraryWorldEntitiesLoaded = false;
  let libraryEntityPage = 1;
  let libraryImportSourceText = '';
  let librarySaveCache = new Map();
  let libraryTrashCache = new Map();
  const CURRENT_SESSION_STORAGE_KEY = 'text-adventure-current-session-v2';
  const LEGACY_SESSION_STORAGE_KEY = 'text-adventure-current-session-v1';
  const TURN_RECOVERY_STORAGE_KEY = 'text-adventure-turn-recovery-v1';
  sessionTurnController.subscribe(event => {
    try {
      const recovery = sessionTurnController.getRecovery(event.sessionId);
      if (recovery) sessionStorage.setItem(TURN_RECOVERY_STORAGE_KEY, JSON.stringify(recovery));
      else if (event.status === 'committed' || event.status === 'aborted' || event.status === 'rejected') sessionStorage.removeItem(TURN_RECOVERY_STORAGE_KEY);
    } catch { /* Recovery remains available in memory when browser storage is unavailable. */ }
  });
  const newGameSetup = {
    worlds: [],
    selectedWorldKey: '',
    selectedPremadeId: ''
  };
  let newGameSetupRequest = 0;
  let gameSetupStarting = false;
  let activeSession = (() => {
    try {
      const stored = localStorage.getItem(CURRENT_SESSION_STORAGE_KEY)
        || localStorage.getItem(LEGACY_SESSION_STORAGE_KEY)
        || 'null';
      return sessionRuntime.normalizeSession(JSON.parse(stored));
    } catch {
      return null;
    }
  })();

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

  async function assertWorldReadyForSession(worldKey) {
    const payload = await fetchLibraryJson(`/library/worlds/${encodeURIComponent(worldKey)}/validate`, { method: 'POST' });
    if (payload.validation?.ok && payload.validation?.mountable === true) return payload.validation;
    const details = [...(payload.validation?.errors || []), ...(payload.validation?.playableErrors || [])].slice(0, 3).join('; ');
    throw new Error(libraryText('World package validation failed. ', '世界包验证失败。') + details);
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
    const coverUrl = remoteImageUrl(world.cover);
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
        <div class="world-cover-placeholder${coverUrl ? ' has-remote-art' : ''}" role="img" aria-label="${escapeLibraryHtml(world.title)}">
          <div class="world-cover-placeholder-mark">
            <span>${escapeLibraryHtml(world.title.slice(0, 1).toLocaleUpperCase())}</span>
            <small>${escapeLibraryHtml(libraryText('16:9 cover image', '16:9 封面图'))}</small>
          </div>
          ${remoteArtMarkup(coverUrl, world.title)}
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
                <button type="button" class="library-danger-action" data-library-action="trash-world">${escapeLibraryHtml(t('library.moveToTrash', '移入回收站'))}</button>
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

  async function trashSelectedLibraryWorld(button) {
    if (!librarySelectedWorldKey) return;
    const worldKey = librarySelectedWorldKey;
    const worldTitle = $('#worldDetailTitle')?.textContent?.trim() || worldKey;
    const confirmed = window.confirm(libraryText(
      `Move “${worldTitle}” to worlds/.trash/? Existing saves will remain.`,
      `将“${worldTitle}”移入 worlds/.trash/？现有存档会保留。`
    ));
    if (!confirmed) return;
    const statusNode = $('#libraryValidationStatus');
    button.disabled = true;
    setLibraryStatus(statusNode, libraryText('Moving world to trash…', '正在将世界移入回收站……'));
    try {
      await fetchLibraryJson(`/library/worlds/${encodeURIComponent(worldKey)}/trash`, { method: 'POST' });
      librarySelectedWorldKey = '';
      closeLibraryWorldDetail();
      await Promise.all([refreshLibraryWorlds(''), refreshLibraryOverview()]);
    } catch (error) {
      setLibraryStatus(statusNode, error.message, 'error');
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
          : `<button type="button" data-library-action="load" data-save-id="${escapeLibraryHtml(save.id)}">${escapeLibraryHtml(libraryText('Continue', '继续游戏'))}</button><button type="button" data-library-action="duplicate" data-save-id="${escapeLibraryHtml(save.id)}">${escapeLibraryHtml(t('library.copy', '复制'))}</button><button type="button" data-library-action="trash" data-save-id="${escapeLibraryHtml(save.id)}">${escapeLibraryHtml(t('library.moveToTrash', '移入回收区'))}</button>`}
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

  let activeSaveRequest = null;

  async function saveActiveSession({ button = null } = {}) {
    if (!activeSession) {
      toast(libraryText('No current session', '当前没有会话'), libraryText('Finish character setup first.', '请先完成角色设置。'));
      return;
    }
    if (activeSaveRequest) return activeSaveRequest;
    if (button) button.disabled = true;
    activeSaveRequest = (async () => {
      try {
        const savePayload = sessionRuntime.buildSavePayload(activeSession);
        activeSession = savePayload.state;
        persistActiveSession();
        const payload = await fetchLibraryJson('/library/saves', { method: 'POST', body: savePayload });
        lastCheckpointAt = payload.save.updatedAt || new Date().toISOString();
        savePreferences();
        renderSessionTools();
        await refreshLibrarySaves();
        refreshLibraryOverview();
        toast(libraryText('Session saved', '会话已保存'), payload.save.title);
        return payload.save;
      } catch (error) {
        toast(libraryText('Save failed', '保存失败'), error.message);
        return null;
      } finally {
        if (button) button.disabled = false;
        activeSaveRequest = null;
      }
    })();
    return activeSaveRequest;
  }

  function saveCurrentLibrarySnapshot() {
    return saveActiveSession({ button: $('#saveCurrentLibrarySnapshot') });
  }

  async function handleLibrarySaveAction(button) {
    const action = button.dataset.libraryAction;
    const saveId = button.dataset.saveId;
    button.disabled = true;
    try {
      if (action === 'load') {
        const payload = await fetchLibraryJson(`/library/saves/${encodeURIComponent(saveId)}`);
        const storedState = payload.save?.state;
        const storedSaveId = payload.save?.metadata?.id;
        const loadableState = storedState?.format === sessionRuntime.SESSION_FORMAT && storedSaveId
          ? { ...storedState, id: storedSaveId }
          : storedState;
        const session = sessionRuntime.normalizeSession(loadableState);
        if (!session?.world?.id) throw new Error(libraryText('The save has no world identity.', '存档缺少世界包身份。'));
        const worldKey = session.world.key || session.world.id;
        await assertWorldReadyForSession(worldKey);
        const worldPayload = await fetchLibraryJson(`/library/worlds/${encodeURIComponent(worldKey)}`);
        sessionRuntime.hydrateSession(session, worldPayload.world);
        if (storedState?.format !== sessionRuntime.SESSION_FORMAT) {
          session.world.version ||= worldPayload.world.worldVersion || '';
          session.world.hash ||= worldPayload.world.sourceHash || '';
        }
        const errors = sessionRuntime.validateSession(session);
        if (errors.length) throw new Error(errors.join(' '));
        const compatibility = sessionRuntime.checkWorldCompatibility(session, worldPayload.world);
        if (!compatibility.compatible) throw new Error(libraryText('This save cannot use the installed world package. ', '该存档与当前安装的世界包不兼容。') + compatibility.reason);
        activeSession = session;
        lastCheckpointAt = payload.save?.metadata?.updatedAt || lastCheckpointAt;
        savePreferences();
        persistActiveSession();
        enterPreparedSession();
        return;
      } else if (action === 'duplicate') {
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
      const button = event.target.closest('[data-library-action]');
      if (button?.dataset.libraryAction === 'validate-world') validateSelectedLibraryWorld(button);
      if (button?.dataset.libraryAction === 'trash-world') trashSelectedLibraryWorld(button);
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


  function remoteImageUrl(value) {
    const url = String(value || '').trim();
    return /^https?:\/\//i.test(url) ? url : '';
  }

  function remoteArtMarkup(url, alt, focus = '50% 50%') {
    const safeUrl = remoteImageUrl(url);
    if (!safeUrl) return '';
    const safeFocus = sessionRuntime.imageFocus(focus, '50% 50%');
    return '<img data-remote-art src="' + escapeLibraryHtml(safeUrl) + '" alt="' + escapeLibraryHtml(alt || '') + '" style="object-position:' + escapeLibraryHtml(safeFocus) + '" loading="lazy" decoding="async">';
  }

  function currentSetupWorld() {
    return newGameSetup.worlds.find(world => world.key === newGameSetup.selectedWorldKey) || null;
  }

  function worldKindCount(world, kind) {
    return world.kinds?.find(entry => entry.kind === kind)?.count || 0;
  }

  function defaultSetupStoryStart(world) {
    const preferredId = world?.manifest?.entryPoints?.defaultStoryStartId;
    return world?.storyStarts?.find(start => start.id === preferredId) || world?.storyStarts?.[0] || null;
  }

  function storyStartOptions(world, selectedId = '') {
    const starts = world?.storyStarts || [];
    if (!starts.length) return '<option value="">' + escapeLibraryHtml(libraryText('World package needs a story start', '世界包缺少故事开场')) + '</option>';
    return starts.map(start => '<option value="' + escapeLibraryHtml(start.id) + '"' + (start.id === selectedId ? ' selected' : '') + '>' + escapeLibraryHtml(start.name) + '</option>').join('');
  }

  function renderNewGameWorldList() {
    const list = $('#newGameWorldList');
    const worlds = newGameSetup.worlds;
    $('#newGameWorldCount').textContent = String(worlds.length);
    if (!worlds.length) {
      list.innerHTML = '<div class="new-game-empty-state"><strong>' + escapeLibraryHtml(libraryText('No playable worlds are installed.', '还没有可玩的世界包。')) + '</strong><small>' + escapeLibraryHtml(libraryText('Open the library to import or repair a world package.', '前往资料库导入或修复世界包。')) + '</small></div>';
      return;
    }
    list.innerHTML = worlds.map(world => {
      const title = world.title || world.id || world.key;
      const initial = title.trim().slice(0, 1).toLocaleUpperCase() || '•';
      const selected = world.key === newGameSetup.selectedWorldKey;
      const unavailable = Boolean(world.loadError);
      return '<button type="button" class="world-choice-card' + (selected ? ' active' : '') + (unavailable ? ' is-unavailable' : '') + '" aria-pressed="' + String(selected) + '" data-new-game-world="' + escapeLibraryHtml(world.key) + '">'
        + '<span class="world-choice-art">' + escapeLibraryHtml(initial) + remoteArtMarkup(world.cover, title) + '</span>'
        + '<span class="world-choice-copy"><strong>' + escapeLibraryHtml(title) + '</strong><small>' + escapeLibraryHtml(world.loadError || world.description || libraryText('Ready to explore', '等待探索')) + '</small><em>' + escapeLibraryHtml(unavailable ? libraryText('Needs repair', '需要修复') : libraryText('Version ', '版本 ') + (world.worldVersion || '—')) + '</em></span></button>';
    }).join('');
  }

  function renderNewGameWorldSummary() {
    const pane = $('#newGameWorldSummary');
    const world = currentSetupWorld();
    if (!world) {
      pane.innerHTML = '<div class="new-game-summary-empty"><svg><use href="#i-map"/></svg><strong>' + escapeLibraryHtml(libraryText('Choose a world first', '先选择一个世界')) + '</strong><small>' + escapeLibraryHtml(libraryText('Its premise, content scale, and available openings will appear here.', '这里会显示世界简介、内容规模与可用开场。')) + '</small></div>';
      return;
    }
    const title = world.title || world.id || world.key;
    const starts = (world.storyStarts || []).slice(0, 3);
    const unavailable = Boolean(world.loadError);
    pane.innerHTML = '<div class="world-summary-art">' + escapeLibraryHtml(title.slice(0, 1).toLocaleUpperCase()) + remoteArtMarkup(world.cover, title) + '</div>'
      + '<div class="world-summary-copy"><span class="section-kicker">' + escapeLibraryHtml(world.language || libraryText('World package', '世界包')) + '</span><h3>' + escapeLibraryHtml(title) + '</h3>'
      + '<p>' + escapeLibraryHtml(world.loadError || world.description || libraryText('This package is ready for a new adventure.', '这个世界包已经可以开始一段新冒险。')) + '</p>'
      + '<div class="world-summary-stats"><span><strong>' + worldKindCount(world, 'location') + '</strong>' + escapeLibraryHtml(libraryText('Locations', '地点')) + '</span><span><strong>' + (world.premadeCharacters?.length || 0) + '</strong>' + escapeLibraryHtml(libraryText('Premades', '预设角色')) + '</span><span><strong>' + (world.storyStarts?.length || 0) + '</strong>' + escapeLibraryHtml(libraryText('Openings', '开场')) + '</span></div>'
      + '<div class="world-summary-starts"><strong>' + escapeLibraryHtml(libraryText('Available openings', '可用开场')) + '</strong>' + (starts.length ? starts.map(start => '<span>' + escapeLibraryHtml(start.name) + '</span>').join('') : '<span>' + escapeLibraryHtml(libraryText('This package needs a story start.', '这个世界包需要补充故事开场。')) + '</span>') + '</div>'
      + '<button class="new-game-primary-action" id="continueWorldSelection" type="button"' + (!unavailable && world.storyStarts?.length ? '' : ' disabled') + '><svg><use href="#i-chevron"/></svg><span>' + escapeLibraryHtml(unavailable ? libraryText('Repair this package first', '请先修复世界包') : libraryText('Choose character', '选择角色')) + '</span></button></div>';
  }


  function selectNewGameWorld(worldKey) {
    if (!newGameSetup.worlds.some(world => world.key === worldKey)) return;
    newGameSetup.selectedWorldKey = worldKey;
    newGameSetup.selectedPremadeId = '';
    renderNewGameWorldList();
    renderNewGameWorldSummary();
  }

  async function refreshNewGameWorlds() {
    const requestId = ++newGameSetupRequest;
    const list = $('#newGameWorldList');
    list.innerHTML = '<div class="new-game-empty-state"><strong>' + escapeLibraryHtml(libraryText('Reading world packages…', '正在读取世界包……')) + '</strong><small>' + escapeLibraryHtml(libraryText('Loading the standard package fields used by every adventure.', '正在加载所有冒险共用的标准世界包字段。')) + '</small></div>';
    $('#newGameWorldCount').textContent = '—';
    try {
      const payload = await fetchLibraryJson('/library/worlds');
      const summaries = payload.worlds || [];
      const details = await Promise.all(summaries.map(async summary => {
        try {
          const detailPayload = await fetchLibraryJson('/library/worlds/' + encodeURIComponent(summary.key));
          const world = detailPayload.world;
          if (!world?.key) throw new Error(libraryText('World package details are incomplete.', '世界包详情不完整。'));
          if (!world?.sourceHash) {
            return { ...world, loadError: libraryText('World package source hash is missing.', '世界包缺少来源哈希。') };
          }
          if (!world.worldVersion || world.worldVersion === '—') {
            return { ...world, loadError: libraryText('World package version is missing.', '世界包缺少版本信息。') };
          }
          return world;
        } catch (error) {
          return {
            ...summary,
            storyStarts: [],
            premadeCharacters: [],
            characterArchetypes: [],
            kinds: [],
            loadError: error.message || libraryText('World package validation failed.', '世界包验证失败。')
          };
        }
      }));
      if (requestId !== newGameSetupRequest) return;
      newGameSetup.worlds = details.filter(Boolean);
      if (!newGameSetup.worlds.some(world => world.key === newGameSetup.selectedWorldKey)) {
        newGameSetup.selectedWorldKey = newGameSetup.worlds[0]?.key || '';
      }
      newGameSetup.selectedPremadeId = '';
      renderNewGameWorldList();
      renderNewGameWorldSummary();
    } catch (error) {
      if (requestId !== newGameSetupRequest) return;
      newGameSetup.worlds = [];
      $('#newGameWorldCount').textContent = '0';
      list.innerHTML = '<div class="new-game-empty-state"><strong>' + escapeLibraryHtml(libraryText('Unable to read worlds', '无法读取世界包')) + '</strong><small>' + escapeLibraryHtml(error.message) + '</small></div>';
      renderNewGameWorldSummary();
    }
  }

  function beginNewGameSetup() {
    newGameSetup.selectedPremadeId = '';
    setMainMenuPage('world-select');
    refreshNewGameWorlds();
  }

  function openCharacterSelection() {
    const world = currentSetupWorld();
    if (!world || !world.storyStarts?.length) return;
    newGameSetup.selectedPremadeId = '';
    $('#characterSelectWorldName').textContent = libraryText(
      'Choose a character for ' + world.title + ', or create your own.',
      '为《' + world.title + '》选择角色，或创建自己的角色。'
    );
    renderCharacterWorldHero();
    renderPremadeCharacterList();
    renderPremadeCharacterDetail();
    setMainMenuPage('character-select');
  }


  function renderCharacterWorldHero() {
    const world = currentSetupWorld();
    const hero = $('#characterSelectWorldHero');
    if (!hero || !world) return;
    const title = world.title || world.id || world.key;
    const initial = title.trim().slice(0, 1).toLocaleUpperCase() || '•';
    hero.innerHTML = '<div class="character-world-hero-art">' + escapeLibraryHtml(initial) + remoteArtMarkup(world.cover, title) + '</div>'
      + '<div class="character-world-hero-copy"><span>' + escapeLibraryHtml(libraryText('Current world', '当前世界')) + '</span><strong>' + escapeLibraryHtml(title) + '</strong><small>' + escapeLibraryHtml(world.description || libraryText('Choose who will enter this world.', '选择谁将进入这个世界。')) + '</small></div>';
  }


  function renderPremadeCharacterList() {
    const world = currentSetupWorld();
    const characters = world?.premadeCharacters || [];
    const list = $('#premadeCharacterList');
    $('#premadeCharacterCount').textContent = String(characters.length);
    if (!characters.length) {
      list.innerHTML = '';
      return;
    }
    list.innerHTML = characters.map(character => {
      const initial = character.name.trim().slice(0, 1).toLocaleUpperCase() || '•';
      const portraitUrl = remoteImageUrl(character.portraitUrl);
      const selected = character.id === newGameSetup.selectedPremadeId;
      return '<button type="button" class="premade-character-card' + (selected ? ' active' : '') + '" aria-pressed="' + String(selected) + '" data-premade-character="' + escapeLibraryHtml(character.id) + '">'
        + '<span class="premade-character-art' + (portraitUrl ? ' has-remote-art' : '') + '"><span class="portrait-fallback">' + escapeLibraryHtml(initial) + '</span>' + remoteArtMarkup(portraitUrl, character.name, character.portraitFocus) + '</span>'
        + '<span><strong>' + escapeLibraryHtml(character.name) + '</strong><small>' + escapeLibraryHtml(character.gender || character.description || libraryText('Premade character', '预设角色')) + '</small></span></button>';
    }).join('');
  }

  function renderPremadeCharacterDetail() {
    const world = currentSetupWorld();
    const character = world?.premadeCharacters?.find(entry => entry.id === newGameSetup.selectedPremadeId) || null;
    const pane = $('#premadeCharacterDetail');
    if (!character) {
      const hasPremades = Boolean(world?.premadeCharacters?.length);
      pane.innerHTML = hasPremades
        ? '<div class="new-game-summary-empty"><svg><use href="#i-user"/></svg><strong>' + escapeLibraryHtml(libraryText('Choose a character', '选择一名角色')) + '</strong><small>' + escapeLibraryHtml(libraryText('Review their background, traits, and opening before starting.', '可以先查看背景、特质和开场，再开始冒险。')) + '</small></div>'
        : '';
      return;
    }
    const start = defaultSetupStoryStart(world);
    const traits = (character.traits || []).slice(0, 8);
    const initial = character.name.trim().slice(0, 1).toLocaleUpperCase() || '•';
    const portraitUrl = remoteImageUrl(character.portraitUrl);
    pane.innerHTML = '<div class="dossier-portrait' + (portraitUrl ? ' has-remote-art' : '') + '"><span class="portrait-fallback">' + escapeLibraryHtml(initial) + '</span>' + remoteArtMarkup(portraitUrl, character.name, character.portraitFocus) + '</div>'
      + '<div class="character-dossier-copy"><span class="section-kicker">' + escapeLibraryHtml(character.gender || libraryText('Premade character', '预设角色')) + '</span><h3>' + escapeLibraryHtml(character.name) + '</h3>'
      + '<p>' + escapeLibraryHtml(character.description || libraryText('This character is ready to enter the world.', '这名角色已经准备好进入世界。')) + '</p>'
      + (traits.length ? '<div class="character-traits">' + traits.map(trait => '<span>' + escapeLibraryHtml(typeof trait === 'string' ? trait : trait?.name || trait?.id || '') + '</span>').join('') + '</div>' : '')
      + '<label><span>' + escapeLibraryHtml(libraryText('Story opening', '故事开场')) + '</span><select id="premadeStoryStart">' + storyStartOptions(world, start?.id) + '</select></label>'
      + '<button class="new-game-primary-action" id="startWithPremade" type="button"' + (start ? '' : ' disabled') + '><svg><use href="#i-game"/></svg><span>' + escapeLibraryHtml(libraryText('Start adventure', '开始冒险')) + '</span></button></div>';
  }

  function selectPremadeCharacter(characterId) {
    const world = currentSetupWorld();
    if (!world?.premadeCharacters?.some(character => character.id === characterId)) return;
    newGameSetup.selectedPremadeId = characterId;
    renderPremadeCharacterList();
    renderPremadeCharacterDetail();
  }


  function openCharacterCreator() {
    const world = currentSetupWorld();
    if (!world) return;
    const form = $('#characterCreationForm');
    form.reset();
    $('#characterCreateWorldName').textContent = libraryText(
      'Create a character for ' + world.title + ' with this package\'s archetypes and openings.',
      '使用《' + world.title + '》世界包的角色原型与开场创建角色。'
    );
    $('#customCharacterArchetype').innerHTML = world.characterArchetypes?.length
      ? world.characterArchetypes.map(archetype => '<option value="' + escapeLibraryHtml(archetype.id) + '">' + escapeLibraryHtml(archetype.name) + '</option>').join('')
      : '<option value="">' + escapeLibraryHtml(libraryText('World package needs character archetypes', '世界包缺少角色原型')) + '</option>';
    $('#customStoryStart').innerHTML = storyStartOptions(world, defaultSetupStoryStart(world)?.id);
    $('#createCharacterAndStart').disabled = !world.characterArchetypes?.length || !world.storyStarts?.length;
    renderCharacterCreationPreview();
    setMainMenuPage('character-create');
  }

  function renderCharacterCreationPreview() {
    const world = currentSetupWorld();
    if (!world) return;
    const name = $('#customCharacterName').value.trim();
    const pronouns = $('#customCharacterPronouns').value.trim();
    const portraitUrl = remoteImageUrl($('#customCharacterPortrait').value);
    const archetype = $('#customCharacterArchetype').selectedOptions?.[0]?.textContent || '';
    const opening = $('#customStoryStart').selectedOptions?.[0]?.textContent || '';
    const displayName = name || libraryText('Unnamed traveler', '未命名的旅人');
    $('#customCharacterPreviewWorld').textContent = world.title;
    $('#customCharacterPreviewName').textContent = displayName;
    $('#customCharacterPreviewArchetype').textContent = archetype || libraryText('Choose an archetype', '选择角色原型');
    $('#customCharacterPreviewPronouns').textContent = pronouns || libraryText('Free to define', '自由填写');
    $('#customCharacterPreviewStart').textContent = opening || libraryText('Choose an opening', '选择故事开场');
    const art = $('#customCharacterPreviewArt');
    art.classList.toggle('has-portrait', Boolean(portraitUrl));
    const artKey = portraitUrl + '|' + displayName.slice(0, 1);
    if (art.dataset.artKey !== artKey) {
      art.dataset.artKey = artKey;
      art.classList.remove('remote-art-broken');
      art.innerHTML = '<span class="portrait-fallback" id="customCharacterPreviewInitial">' + escapeLibraryHtml(displayName.slice(0, 1).toLocaleUpperCase() || '?') + '</span>' + remoteArtMarkup(portraitUrl, displayName);
    }
  }

  function startPremadeSession() {
    const world = currentSetupWorld();
    const character = world?.premadeCharacters?.find(entry => entry.id === newGameSetup.selectedPremadeId);
    const storyStartId = $('#premadeStoryStart')?.value || '';
    if (!world || !character || !storyStartId) return;
    finishGameSetup({
      source: 'premade',
      button: $('#startWithPremade'),
      character: {
        id: character.id,
        entityId: character.replacesNpc || '',
        name: character.name,
        gender: character.gender || '',
        pronouns: '',
        archetypeId: '',
        archetypeName: '',
        background: character.description || '',
        goal: '',
        traits: character.traits || [],
        traitEntries: character.traitEntries || [],
        progression: character.progression || null,
        attributes: character.attributes || [],
        resources: character.resources || [],
        skills: character.skills || [],
        abilities: character.abilities || [],
        items: character.items || [],
        portraitUrl: remoteImageUrl(character.portraitUrl),
        portraitFocus: character.portraitFocus
      },
      storyStartId
    });
  }

  function submitCharacterCreation(event) {
    event.preventDefault();
    const world = currentSetupWorld();
    if (!world) return;
    const archetypeId = $('#customCharacterArchetype').value;
    const storyStartId = $('#customStoryStart').value;
    const archetype = world.characterArchetypes?.find(entry => entry.id === archetypeId);
    if (!archetype || !storyStartId) return;
    const name = $('#customCharacterName').value.trim();
    if (!name) {
      $('#customCharacterName').focus();
      return;
    }
    finishGameSetup({
      source: 'created',
      button: event.submitter || $('#createCharacterAndStart'),
      character: {
        id: 'player:' + Date.now().toString(36),
        name,
        pronouns: $('#customCharacterPronouns').value.trim(),
        archetypeId,
        archetypeName: archetype.name,
        background: $('#customCharacterBackground').value.trim(),
        goal: $('#customCharacterGoal').value.trim(),
        traits: [],
        portraitUrl: remoteImageUrl($('#customCharacterPortrait').value)
      },
      storyStartId
    });
  }


  async function finishGameSetup({ source, button, character, storyStartId }) {
    const world = currentSetupWorld();
    const storyStart = world?.storyStarts?.find(start => start.id === storyStartId);
    if (!world || !storyStart || gameSetupStarting) return;
    const previousSession = activeSession;
    gameSetupStarting = true;
    if (button) {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    }
    try {
      await assertWorldReadyForSession(world.key || world.id);
      activeSession = sessionRuntime.createSession({ source, world, character, storyStart });
      const errors = sessionRuntime.validateSession(activeSession);
      if (errors.length) throw new Error(errors.join(' '));
      persistActiveSession();
      enterPreparedSession();
    } catch (error) {
      activeSession = previousSession;
      toast(libraryText('Unable to start session', '无法开始会话'), error.message);
    } finally {
      gameSetupStarting = false;
      if (button) {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    }
  }

  function persistActiveSession() {
    if (!activeSession) return;
    try {
      localStorage.setItem(CURRENT_SESSION_STORAGE_KEY, JSON.stringify(sessionRuntime.snapshot(activeSession)));
      localStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
    }
    catch { /* The in-memory session remains usable when local storage is unavailable. */ }
  }

  function persistSessionCandidateStrict(candidate) {
    return atomicRuntime.persistStrictCandidate({
      storage: localStorage,
      key: CURRENT_SESSION_STORAGE_KEY,
      candidate,
      serialize: value => JSON.stringify(sessionRuntime.snapshot(value))
    });
  }

  function restoreTurnRecovery(session) {
    let recovery = null;
    try { recovery = JSON.parse(sessionStorage.getItem(TURN_RECOVERY_STORAGE_KEY) || 'null'); }
    catch { return false; }
    if (!recovery || recovery.sessionId !== session.id) return null;
    let recoveryPresented = false;
    const appendRecoveredTurn = staged => {
      $('.action-waiting', storyFeed)?.remove();
      if (staged.plan?.turn > 0) {
        appendTurnMarker(staged.plan.turn);
        const recoveredAction = String(staged.plan?.intent?.action || '').trim();
        if (recoveredAction) storyFeed.append(createActionCard(recoveredAction));
      }
      appendPreparedNarrative(staged, staged.nextSession || session);
      recoveryPresented = true;
    };
    const restored = sessionTurnController.restoreRecovery(recovery, {
      sessionId: session.id,
      isCurrent: () => activeSession === session,
      narrate: (transaction, context) => requestGmTurn({ turnPlan: transaction.plan }, { signal: context.signal }),
      validate: (transaction, result) => gmRuntime.stageTurn(transaction, result, sessionRuntime),
      preflight: staged => gmRuntime.preflightTurn(session, staged),
      present: staged => {
        const before = new Set(storyFeed.children);
        try { appendRecoveredTurn(staged); }
        catch (error) {
          [...storyFeed.children].filter(node => !before.has(node)).forEach(node => node.remove());
          throw error;
        }
        return () => [...storyFeed.children].filter(node => !before.has(node)).forEach(node => node.remove());
      },
      persist: persistSessionCandidateStrict,
      apply: candidate => sessionRuntime.replaceSession(session, candidate),
      candidate: staged => staged.nextSession,
      snapshot: () => sessionRuntime.snapshot(session),
      restore: previous => sessionRuntime.replaceSession(session, previous),
      finalize: staged => {
        if (!recoveryPresented) appendRecoveredTurn(staged);
        clearTurnRecoveryControls();
        renderSceneCast();
        refreshPreparedSessionLocationPresentation(session);
        renderSessionTools();
        renderJournalTab(activeJournalTab);
        appendSettlement(session.turn, staged.settlements);
        appendWaiting();
      }
    });
    return restored ? recovery.status : null;
  }

  const activeSessionHydrations = new Map();
  const hydratedWorldSessionIds = new Set();
  function hydrateActiveSessionFromWorld({ force = false, allowDuringTransaction = false } = {}) {
    const session = activeSession;
    if (!session) return Promise.resolve({ status: 'skipped', changed: false });
    if (activeSessionHydrations.has(session.id)) return activeSessionHydrations.get(session.id);
    if (!force && hydratedWorldSessionIds.has(session.id)) return Promise.resolve({ status: 'cached', changed: false });
    if (!allowDuringTransaction && sessionTurnController.getState(session.id).status !== 'idle') {
      return Promise.resolve({ status: 'busy', changed: false });
    }
    const worldKey = session.world.key || session.world.id;
    const hydration = fetchLibraryJson(`/library/worlds/${encodeURIComponent(worldKey)}`)
      .then(payload => {
        if (!payload.world) throw new Error('The world package did not return hydration data.');
        if (activeSession !== session) return { status: 'superseded', changed: false };
        const prepared = sessionRuntime.prepareHydratedSession(session, payload.world);
        if (activeSession !== session) return { status: 'superseded', changed: false };
        if (prepared.changed) {
          atomicRuntime.persistApplyCandidate({
            candidate: prepared.candidate,
            persist: persistSessionCandidateStrict,
            apply: () => sessionRuntime.applyHydratedSession(session, prepared),
            snapshot: () => sessionRuntime.snapshot(session),
            restore: previous => sessionRuntime.replaceSession(session, previous),
            isCurrent: () => activeSession === session
          });
        }
        hydratedWorldSessionIds.add(session.id);
        mapCanvas.dataset.sessionMapKey = '';
        if (prepared.changed && document.body.dataset.runtime === 'world') {
          refreshPreparedSessionLocationPresentation(session);
          if (activeProfileCharacterId === session.player.id) {
            const activeTab = $('[data-tabs="character"] button.active')?.dataset.tab || 'overview';
            renderCharacterProfile(session.player.id);
            renderCharacterTab(activeTab);
          }
        }
        return { status: 'hydrated', changed: prepared.changed };
      })
      .catch(error => { throw error; })
      .finally(() => {
        if (activeSessionHydrations.get(session.id) === hydration) activeSessionHydrations.delete(session.id);
        if (activeSession === session) projectSessionTurnBusy(session);
      });
    activeSessionHydrations.set(session.id, hydration);
    projectSessionTurnBusy(session);
    return hydration;
  }

  function preparedSessionLocation(session) {
    return session.currentLocation?.areaName || session.currentLocation?.name || session.storyStart.name;
  }

  function refreshPreparedSessionLocationPresentation(session) {
    if (!session) return;
    const locationArt = session.currentLocation?.imageUrl || session.world.coverUrl;
    const location = preparedSessionLocation(session);
    const sceneArt = $('.scene-art', storyStage);
    sceneArt?.classList.remove('remote-art-broken');
    if (sceneArt) {
      sceneArt.innerHTML = remoteArtMarkup(locationArt, location, session.currentLocation?.imageFocus)
        + '<div class="scene-art-label"><span>' + escapeLibraryHtml(session.world.title + ' · ' + location) + '</span><small>' + escapeLibraryHtml(session.storyStart.name) + '</small></div>';
    }
    $('#sceneName').textContent = location;
    $('#sceneTime').textContent = session.currentLocation?.name || session.world.title;
    $('#ambientPulseTitle').textContent = session.storyStart.name;
    $('#ambientPulseText').textContent = session.currentLocation?.summary || session.storyStart.description;
    renderActiveSessionParty();
    renderSceneCast();
    mapCanvas.dataset.sessionMapKey = '';
    renderMapDetail(currentSessionMapNodeId());
  }

  function appendPreparedNarrative(result, session) {
    const blocks = Array.isArray(result.draft?.blocks) ? result.draft.blocks : [];
    if (!blocks.length && result.renderedText) appendStoryBeat({ type: 'narration', text: result.renderedText });
    blocks.forEach(block => {
      if (block.type === 'dialogue') {
        const speaker = sessionRuntime.findCharacter(session, block.speakerId);
        if (!speaker) {
          appendStoryBeat({ type: 'narration', text: '“' + String(block.text || '') + '”' });
          return;
        }
        const portraitUrl = remoteImageUrl(speaker.portraitUrl);
        appendStoryBeat({
          ...block,
          speaker: speaker.name,
          initial: speaker.name.trim().slice(0, 1).toLocaleUpperCase() || '•',
          portrait: portraitUrl ? 'url(' + JSON.stringify(portraitUrl) + ')' : 'none',
          portraitFocus: speaker.portraitFocus,
          color: speaker.color || (speaker.id === session.player.id ? '#d9a657' : '#65c7bd'),
          delivery: block.delivery || libraryText('speaks', '开口')
        });
        return;
      }
      appendStoryBeat(block);
    });
    return result.renderedText || blocks.map(block => block.text).filter(Boolean).join('\n\n');
  }

  function appendPreparedSessionLoading(label) {
    const node = document.createElement('div');
    node.className = 'prepared-session-loading';
    node.innerHTML = '<i></i><span></span>';
    $('span', node).textContent = label;
    storyFeed.append(node);
    scrollStoryTo(node);
    return node;
  }

  function preparedOpeningFallback(session) {
    const location = preparedSessionLocation(session);
    const locationSummary = String(session.currentLocation?.summary || '').trim();
    return libraryText(
      session.player.name + ' arrives at ' + location + '. '
        + (locationSummary || 'The immediate situation is still taking shape.'),
      session.player.name + '已经来到' + location + '。'
        + (locationSummary || '眼前的局面仍待亲自确认。')
    );
  }

  function phaseMessage(phase) {
    const labels = {
      hydrate: libraryText('World hydration failed', '世界资料水合失败'),
      plan: libraryText('Turn planning failed', '回合规划失败'),
      narrate: libraryText('Narration failed', '叙事生成失败'),
      validate: libraryText('Turn validation failed', '回合验证失败'),
      commit: libraryText('Turn commit failed', '回合提交失败'),
      persist: libraryText('Turn save failed', '回合保存失败'),
      present: libraryText('Turn display failed', '回合显示失败')
    };
    return labels[phase] || labels.commit;
  }

  function clearTurnRecoveryControls() {
    $('.turn-recovery-controls', storyFeed)?.remove();
  }

  function showTurnRecoveryControls(session, message) {
    clearTurnRecoveryControls();
    const node = document.createElement('div');
    node.className = 'turn-recovery-controls';
    const copy = document.createElement('span');
    copy.textContent = message;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = libraryText('Retry turn', '重试本回合');
    const abandon = document.createElement('button');
    abandon.type = 'button';
    abandon.textContent = libraryText('Abandon turn', '放弃本回合');
    retry.addEventListener('click', async () => {
      retry.disabled = true; abandon.disabled = true;
      const state = sessionTurnController.getState(session.id);
      const result = state.status === 'recoverable-save-error'
        ? sessionTurnController.retrySave(session.id)
        : state.status === 'awaiting-presentation-retry'
          ? await sessionTurnController.retryPresentation(session.id)
          : await sessionTurnController.retryNarrative(session.id);
      if (result.status === 'committed') clearTurnRecoveryControls();
      else {
        retry.disabled = false; abandon.disabled = false;
        copy.textContent = result.error?.message || libraryText('The turn is still waiting for recovery.', '本回合仍在等待恢复。');
      }
    });
    abandon.addEventListener('click', () => {
      sessionTurnController.abort(session.id, 'Player abandoned the pending turn.');
      clearTurnRecoveryControls();
      projectSessionTurnBusy(session);
    });
    node.append(copy, retry, abandon);
    storyFeed.append(node);
    scrollStoryTo(node);
  }

  function openingFallbackStage(session, transaction) {
    const fallback = preparedOpeningFallback(session);
    return gmRuntime.stageTurn(transaction, {
      turnPlan: { id: transaction.id },
      draft: {
        blocks: [{ id: 'fallback-opening', type: 'narration', characterActions: [], text: fallback }],
        sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
        evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, ['fallback-opening']]))
      },
      renderedText: fallback
    }, sessionRuntime);
  }

  async function generatePreparedSessionOpening(session) {
    if (!session) return null;
    if (sessionTurnController.getState(session.id).status !== 'idle') return null;
    let loading = appendPreparedSessionLoading(libraryText('Preparing the opening…', '正在准备开场……'));
    let transaction = null;
    let fallbackReason = null;
    const commitResult = await sessionTurnController.execute({
      sessionId: session.id, kind: 'opening', baseRevision: session.gm?.revision || 0,
      isCurrent: () => activeSession === session,
      hydrate: () => hydrateActiveSessionFromWorld({ allowDuringTransaction: true }),
      plan: () => (transaction = gmRuntime.beginTurn(session, { opening: true }, sessionRuntime)),
      narrate: async (_resolution, context) => {
        try { return await requestGmTurn({ turnPlan: transaction.plan }, { signal: context.signal }); }
        catch (error) { fallbackReason = atomicRuntime.phaseError('narrate', error); return null; }
      },
      validate: (_resolution, result) => {
        if (result) {
          try { return gmRuntime.stageTurn(transaction, result, sessionRuntime); }
          catch (error) { fallbackReason = atomicRuntime.phaseError('validate', error); }
        }
        return openingFallbackStage(session, transaction);
      },
      preflight: staged => gmRuntime.preflightTurn(session, staged),
      present: staged => {
        const before = new Set(storyFeed.children);
        try {
          loading?.remove(); loading = null;
          appendPreparedNarrative(staged, staged.nextSession);
        } catch (error) {
          [...storyFeed.children].filter(node => !before.has(node)).forEach(node => node.remove());
          throw error;
        }
        return () => [...storyFeed.children].filter(node => !before.has(node)).forEach(node => node.remove());
      },
      persist: persistSessionCandidateStrict,
      apply: candidate => sessionRuntime.replaceSession(session, candidate),
      candidate: staged => staged.nextSession,
      snapshot: () => sessionRuntime.snapshot(session),
      restore: previous => sessionRuntime.replaceSession(session, previous),
      finalize: staged => {
        clearTurnRecoveryControls();
        renderSceneCast();
        appendSettlement(0, staged.settlements);
        appendWaiting();
        if (fallbackReason) toast(libraryText('Local opening fallback used', '开场已使用本地回退'), fallbackReason.message);
      }
    });
    if (commitResult.status !== 'committed') {
      loading?.remove(); loading = null;
      toast(phaseMessage(commitResult.error?.phase || 'commit'), commitResult.error?.message || 'Opening transaction paused.');
      if (sessionTurnController.getState(session.id).status !== 'idle') showTurnRecoveryControls(session, commitResult.error?.message || libraryText('The opening can be retried.', '可以重试开场。'));
    }
    if (activeSession === session && !storyBusy) actionInput.focus();
    return { commitResult };
  }

  async function playPreparedSessionAction(actionText, { travelTargetId = '' } = {}) {
    const session = activeSession;
    const action = String(actionText || '').trim();
    if (!session || !action) return null;
    if (sessionTurnController.getState(session.id).status !== 'idle' || activeSessionHydrations.has(session.id)) return null;
    collapseSettlements();
    $('.action-waiting', storyFeed)?.remove();
    const marker = appendTurnMarker((session.turn || 0) + 1);
    const actionCard = createActionCard(action);
    storyFeed.append(actionCard);
    scrollStoryTo(marker);
    let loading = appendPreparedSessionLoading(libraryText('The world is responding…', '世界正在回应……'));
    let transaction = null;
    const commitResult = await sessionTurnController.execute({
      sessionId: session.id, kind: travelTargetId ? 'travel' : 'turn', baseRevision: session.gm?.revision || 0,
      isCurrent: () => activeSession === session,
      plan: () => (transaction = gmRuntime.beginTurn(session, { action, travelTargetId }, sessionRuntime)),
      narrate: (_resolution, context) => requestGmTurn({ turnPlan: transaction.plan }, { signal: context.signal }),
      validate: (_resolution, result) => gmRuntime.stageTurn(transaction, result, sessionRuntime),
      preflight: staged => gmRuntime.preflightTurn(session, staged),
      present: staged => {
        const before = new Set(storyFeed.children);
        try {
          loading?.remove(); loading = null;
          appendPreparedNarrative(staged, staged.nextSession);
        } catch (error) {
          [...storyFeed.children].filter(node => !before.has(node)).forEach(node => node.remove());
          throw error;
        }
        return () => [...storyFeed.children].filter(node => !before.has(node)).forEach(node => node.remove());
      },
      persist: persistSessionCandidateStrict,
      apply: candidate => sessionRuntime.replaceSession(session, candidate),
      candidate: staged => staged.nextSession,
      snapshot: () => sessionRuntime.snapshot(session),
      restore: previous => sessionRuntime.replaceSession(session, previous),
      finalize: staged => {
        clearTurnRecoveryControls();
        renderSceneCast();
        if (travelTargetId) {
          setActiveMapMode('location', { render: false });
          refreshPreparedSessionLocationPresentation(session);
        }
        renderSessionTools();
        renderJournalTab(activeJournalTab);
        appendSettlement(session.turn, staged.settlements);
        appendWaiting();
      }
    });
    if (commitResult.status !== 'committed' && commitResult.status !== 'recoverable-save-error') {
      loading?.remove(); loading = null;
      if (activeSession === session) {
        if (sessionTurnController.getState(session.id).status === 'idle') {
          marker.remove();
          actionCard.remove();
          actionInput.value = action;
          actionInput.dispatchEvent(new Event('input'));
        }
        toast(phaseMessage(commitResult.error?.phase || 'commit'), commitResult.error?.message || 'Turn transaction paused.');
        if (sessionTurnController.getState(session.id).status !== 'idle') showTurnRecoveryControls(session, commitResult.error?.message || libraryText('The turn can be retried.', '可以重试本回合。'));
      }
    } else if (commitResult.status === 'recoverable-save-error') {
      toast(phaseMessage('persist'), commitResult.error.message);
      showTurnRecoveryControls(session, commitResult.error.message);
    }
    if (activeSession === session && !storyBusy) actionInput.focus();
    return { commitResult };
  }

  function restorePreparedSessionNarrative(session) {
    const records = session.narrative?.records || [];
    if (!records.length) return false;
    const lastSettlementIndex = records.reduce((lastIndex, record, index) => (
      Array.isArray(record.settlements) && record.settlements.length ? index : lastIndex
    ), -1);
    records.forEach((record, index) => {
      if (record.turn > 0) {
        appendTurnMarker(record.turn);
        if (record.action) storyFeed.append(createActionCard(record.action));
      }
      appendPreparedNarrative({ draft: { blocks: record.blocks || [] }, renderedText: record.text || '' }, session);
      appendSettlement(record.turn, record.settlements, { open: index === lastSettlementIndex });
    });
    appendWaiting();
    return true;
  }

  function enterPreparedSession() {
    const session = activeSession;
    if (!session) return;
    sessionTurnController.switchSession(session.id);
    mainMenu.hidden = true;
    appShell.hidden = false;
    appShell.setAttribute('aria-hidden', 'false');
    document.body.classList.remove('main-menu-open');
    document.body.dataset.runtime = 'world';
    const eyebrow = $('.brand-block .eyebrow');
    if (eyebrow) eyebrow.textContent = session.world.title + ' · ' + session.player.name;
    document.querySelectorAll('[data-panel]').forEach(button => {
      button.hidden = false;
      button.disabled = false;
      button.setAttribute('aria-disabled', 'false');
    });
    setActiveMapMode('location', { render: false });
    refreshPreparedSessionLocationPresentation(session);
    renderCharacterProfile(session.player.id);
    renderCharacterTab('overview');
    renderActiveObjective();
    renderJournalTab('quests');
    storyFeed.replaceChildren();
    if (!session.narrative?.records?.length) appendTurnMarker(0);
    actionInput.value = '';
    projectSessionTurnBusy(session);
    renderSessionTools();
    const restoredNarrative = restorePreparedSessionNarrative(session);
    const recoveryStatus = restoreTurnRecovery(session);
    if (recoveryStatus) {
      if (recoveryStatus === 'recoverable-save-error') {
        const recoveryResult = sessionTurnController.retrySave(session.id);
        if (recoveryResult.status !== 'committed') {
          toast(phaseMessage('persist'), recoveryResult.error?.message || 'Turn recovery is still waiting for storage.');
          showTurnRecoveryControls(session, recoveryResult.error?.message || libraryText('Retry saving this turn.', '重试保存本回合。'));
        }
      } else {
        showTurnRecoveryControls(session, libraryText('A pending turn can be retried or abandoned.', '有一个待处理回合，可以重试或放弃。'));
      }
    } else if (!restoredNarrative) void generatePreparedSessionOpening(session);
    else void hydrateActiveSessionFromWorld().catch(error => {
      if (activeSession === session) toast(phaseMessage(error.phase || 'hydrate'), error.message);
    });
  }


  function refreshNewGameSetupLanguage() {
    const page = $('[data-main-menu-page].active')?.dataset.mainMenuPage;
    const world = currentSetupWorld();
    if (page === 'world-select') {
      renderNewGameWorldList();
      renderNewGameWorldSummary();
    } else if (page === 'character-select' && world) {
      $('#characterSelectWorldName').textContent = libraryText(
        'Choose a character for ' + world.title + ', or create your own.',
        '为《' + world.title + '》选择角色，或创建自己的角色。'
      );
      renderCharacterWorldHero();
      renderPremadeCharacterList();
      renderPremadeCharacterDetail();
    } else if (page === 'character-create' && world) {
      $('#characterCreateWorldName').textContent = libraryText(
        'Create a character for ' + world.title + ' with this package\'s archetypes and openings.',
        '使用《' + world.title + '》世界包的角色原型与开场创建角色。'
      );
      renderCharacterCreationPreview();
    }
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
      return;
    }
    const focusTarget = {
      home: '#enterGame',
      'world-select': '#backFromWorldSelect',
      'character-select': '#openCharacterCreator',
      'character-create': '#customCharacterName'
    }[page];
    $(focusTarget || '#enterGame')?.focus();
  }

  function showMainMenu(page = 'home') {
    if (!settingsLayer.hidden) closeSettings({ restoreFocus: false });
    closeLibraryWorldDetail();
    closePanels();
    mainMenu.hidden = false;
    appShell.hidden = true;
    appShell.setAttribute('aria-hidden', 'true');
    delete document.body.dataset.runtime;
    document.body.classList.add('main-menu-open');
    setMainMenuPage(page);
  }

  function enterGame() {
    beginNewGameSetup();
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

  async function requestGmTurn(payload, { signal } = {}) {
    const response = await fetch(AI_BRIDGE_URL + '/gm/turn', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, ...getAiRequestOptions() }),
      ...(signal ? { signal } : {})
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `GM turn request failed with HTTP ${response.status}.`);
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
    const session = activeSession;
    if (session) {
      $('#settingsSessionTurn').textContent = formatTurn(Math.max(0, session.turn || 0));
      $('#settingsSessionLocation').textContent = preparedSessionLocation(session);
      $('#settingsSessionObjective').textContent = session.objective?.currentStep || libraryText('No tracked objective', '无追踪目标');
    } else {
      $('#settingsSessionTurn').textContent = '—';
      $('#settingsSessionLocation').textContent = t('settings.noSession', '尚未开始');
      $('#settingsSessionObjective').textContent = t('settings.noSessionObjective', '先从主菜单进入游戏');
    }
    $('#settingsSessionCheckpoint').textContent = checkpointLabel();
  }
  function createCheckpoint(event) {
    const button = event?.currentTarget?.tagName === 'BUTTON' ? event.currentTarget : $('#quickSave');
    return saveActiveSession({ button });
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
  $$('[data-map-mode]').forEach(button => button.addEventListener('click', () => {
    if (button.dataset.mapMode === activeMapMode) return;
    setActiveMapMode(button.dataset.mapMode);
  }));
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
    if (activeSession && document.body.dataset.runtime === 'world') {
      renderJournalTab('quests');
      openPanel('journalPanel', true);
      return;
    }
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
  $('#backFromWorldSelect').addEventListener('click', () => setMainMenuPage('home'));
  $('#manageWorldsFromSetup').addEventListener('click', () => setMainMenuPage('library'));
  $('#backToWorldSelection').addEventListener('click', () => setMainMenuPage('world-select'));
  $('#openCharacterCreator').addEventListener('click', openCharacterCreator);
  $('#backFromCharacterCreator').addEventListener('click', () => setMainMenuPage('character-select'));
  $('#newGameWorldList').addEventListener('click', event => {
    const card = event.target.closest('[data-new-game-world]');
    if (card) selectNewGameWorld(card.dataset.newGameWorld);
  });
  $('#newGameWorldSummary').addEventListener('click', event => {
    if (event.target.closest('#continueWorldSelection')) openCharacterSelection();
  });
  $('#premadeCharacterList').addEventListener('click', event => {
    const card = event.target.closest('[data-premade-character]');
    if (card) selectPremadeCharacter(card.dataset.premadeCharacter);
  });
  $('#premadeCharacterDetail').addEventListener('click', event => {
    if (event.target.closest('#startWithPremade')) startPremadeSession();
  });
  $('#characterCreationForm').addEventListener('input', renderCharacterCreationPreview);
  $('#characterCreationForm').addEventListener('change', renderCharacterCreationPreview);
  $('#characterCreationForm').addEventListener('submit', submitCharacterCreation);
  document.addEventListener('error', event => {
    if (!event.target.matches?.('[data-remote-art]')) return;
    event.target.parentElement?.classList.add('remote-art-broken');
    event.target.remove();
  }, true);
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
    if (document.body.dataset.runtime === 'world') {
      const action = actionInput.value.trim();
      if (!action) return;
      actionInput.value = '';
      actionInput.dispatchEvent(new Event('input'));
      playPreparedSessionAction(action);
      return;
    }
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
  window.TextAdventureTurns = Object.freeze({
    state: () => activeSession ? sessionTurnController.getState(activeSession.id) : null,
    recovery: () => activeSession ? sessionTurnController.getRecovery(activeSession.id) : null,
    retry: async () => {
      if (!activeSession) return { accepted: false, status: 'idle' };
      const state = sessionTurnController.getState(activeSession.id);
      if (state.status === 'recoverable-save-error') return sessionTurnController.retrySave(activeSession.id);
      if (state.status === 'awaiting-presentation-retry') return sessionTurnController.retryPresentation(activeSession.id);
      if (state.status === 'awaiting-narrative-retry') return sessionTurnController.retryNarrative(activeSession.id);
      return { accepted: false, status: state.status };
    },
    abandon: () => activeSession ? sessionTurnController.abort(activeSession.id, 'Player abandoned the pending turn.') : false
  });
  document.addEventListener('keydown', event => {
    const typing = ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);
    if (event.key === 'Escape') {
      if (!questLayer.hidden) hideQuestAcquisition();
      else if (!detailSheet.hidden) closeDetailSheet();
      else if (!quickSheet.hidden) closeQuickSheet();
      else if (!$('#worldDetailLayer').hidden) closeLibraryWorldDetail();
      else if (!settingsLayer.hidden) closeSettings();
      else if (!mainMenu.hidden) {
        const page = $('[data-main-menu-page].active')?.dataset.mainMenuPage;
        if (page === 'character-create') setMainMenuPage('character-select');
        else if (page === 'character-select') setMainMenuPage('world-select');
        else if (page !== 'home') setMainMenuPage('home');
      }
      else if (dialogueLayer.hidden) closePanels();
    }
    if (!typing && event.code === 'Space' && !dialogueLayer.hidden) {
      event.preventDefault();
      advanceDialogue();
    }
  });

  if (demoEnabled) {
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
  } else {
    $('.story-party', storyStage).hidden = true;
    $('.party-rail', storyStage).hidden = true;
    $('#openActiveQuest').hidden = true;
  }
  showMainMenu('home');
})();
