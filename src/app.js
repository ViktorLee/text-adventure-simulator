(async () => {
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
  const dialogueSubtitle = $('#dialogueSubtitle');
  const quickSheet = $('#quickSheet');
  const detailSheet = $('#detailSheet');
  const settingsLayer = $('#settingsLayer');
  const settingsPanel = $('#settingsPanel');
  const portraitEditorLayer = $('#portraitEditorLayer');
  const portraitEditorModal = $('#portraitEditorModal');
  const mainMenu = $('#mainMenu');
  const appShell = $('#appShell');
  const mapViewport = $('#mapViewport');
  const mapCanvas = $('#mapCanvas');
  const READING_THEMES = new Set(['warm', 'slate', 'pine']);
  const CONTENT_RATINGS = new Set(['everyone', 'teen', 'mature', 'unrated']);
  const EXPERIENCE_FOCUS_VALUES = new Set(['balanced', 'story', 'exploration', 'combat', 'survival']);
  const GAME_INTENSITY_VALUES = new Set(['relaxed', 'standard', 'harsh', 'brutal']);
  const SUBTITLE_LANGUAGE_VALUES = new Set(['', 'en', 'zh-CN']);
  const AI_BRIDGE_URL = window.location.protocol === 'file:'
    ? 'http://127.0.0.1:4173'
    : window.location.origin;
  const DEFAULT_AI_MODEL = 'gpt-5.6-sol';
  let legacyPreferenceStorage;
  try { legacyPreferenceStorage = window.localStorage; } catch {}
  const gameSettings = window.TextAdventureGameSettings.create({
    baseUrl: AI_BRIDGE_URL,
    storage: legacyPreferenceStorage,
    onStatus(status, detail) {
      let note = $('#gameSettingsStatus');
      if (!note) {
        note = document.createElement('p');
        note.id = 'gameSettingsStatus';
        note.className = 'settings-note';
        note.setAttribute('role', 'status');
        settingsPanel.append(note);
      }
      note.hidden = status !== 'error';
      note.textContent = status === 'error' ? `设置保存失败：${detail}` : '';
    }
  });
  await gameSettings.load();
  const DEFAULT_AI_TIMEOUT_SECONDS = 60;
  let AI_MODEL_REASONING_LEVELS = Object.freeze({
    'gpt-5.6-sol': Object.freeze({ defaultEffort: 'low', efforts: Object.freeze(['low','medium','high','xhigh','max','ultra']) }),
    'gpt-5.6-terra': Object.freeze({ defaultEffort: 'medium', efforts: Object.freeze(['low','medium','high','xhigh','max','ultra']) }),
    'gpt-5.6-luna': Object.freeze({ defaultEffort: 'medium', efforts: Object.freeze(['low','medium','high','xhigh','max']) }),
    'gpt-5.5': Object.freeze({ defaultEffort: 'medium', efforts: Object.freeze(['low','medium','high','xhigh']) })
  });
  const uiEnglish = {
    'settings.displayTranslation': 'Automatically translate content',
    'settings.translationCalls': 'Translation calls',
    'settings.translationEntries': 'Entries translated',
    'settings.translationTokens': 'Translation tokens',
    'settings.translationUsageHint': 'Translation usage is included in the totals above. One call can translate multiple entries.',
    'settings.translationTitle': 'Content translation',
    'settings.translationIntro': 'Read world, character, location, and item details in Chinese.',
    'settings.storyReading': 'Story and subtitles',
    'settings.storyReadingHint': 'The primary language is used for the story; subtitles add a second reading language.',
    'settings.contentIntensity': 'Description intensity',
    'settings.contentIntensityHint': 'Choose the highest level of detail allowed in the story',
    'settings.contentScopeTitle': 'Scope',
    'settings.contentScopeHint': 'The rating sets an intensity limit. The story context determines what appears.',
    'translation.panel': 'Content translation progress',
    'translation.completed': 'Translations completed',
    'settings.translationPanel': 'Translation progress panel',
    'settings.translationPanelHint': 'Keep translation progress visible across pages. Hiding the panel does not stop translation.',
    'settings.originalOnHover': 'Show original text on hover',
    'settings.originalOnHoverHint': 'Show the original text when hovering over translated reference content.',
    'translation.current': 'Translating now',
    'translation.stop': 'Stop translation',
    'translation.resume': 'Continue translation',

    'settings.displayTranslationHint': 'Translate viewed reference content into your game language with Auxiliary AI. Cached translations are reused.',
    'settings.retryDisplayTranslation': 'Retry unfinished translations',
    'setup.storyEyebrow': 'STORY OPENING', 'setup.modeEyebrow': 'GAME MODE',
    'setup.characterEyebrow': 'CHARACTER', 'setup.adventureEyebrow': 'YOUR ADVENTURE',
    'app.name': 'Storyrealm', 'app.title': 'Storyrealm · Local text adventure',
    'nav.info': 'Information panels', 'nav.main': 'Main actions',
    'nav.character': 'Character', 'nav.journal': 'Journal', 'nav.map': 'Map', 'nav.save': 'Save', 'nav.settings': 'Settings',
    'common.close': 'Close', 'common.cancel': 'Cancel', 'common.save': 'Save',
    'portrait.kicker': 'Player profile', 'portrait.title': 'Portrait settings', 'portrait.localFile': 'Local image', 'portrait.remoteUrl': 'http/https image URL', 'portrait.urlPlaceholder': 'https://…', 'portrait.remove': 'Remove portrait',
    'scene.pulse': 'Scene pulse', 'scene.people': 'World activity', 'scene.current': 'Current scene',
    'scene.threads': 'Active threads', 'scene.threadsEmpty': 'Unresolved threads will appear here.',
    'panel.character': 'Character panel', 'panel.portraitPending': 'Character art pending', 'panel.status': 'Status', 'panel.knownInfo': 'Known information',
    'panel.journal': 'Journal panel', 'panel.map': 'Map panel',
    'tabs.overview': 'Overview', 'tabs.stats': 'Stats', 'tabs.inventory': 'Inventory', 'tabs.skills': 'Skills', 'tabs.traits': 'Traits', 'tabs.abilities': 'Abilities',
    'journal.kicker': 'Traceable records', 'journal.title': 'Adventure journal', 'journal.quests': 'Quests', 'journal.timeline': 'Timeline',
    'journal.people': 'People', 'journal.places': 'Places', 'journal.empty': 'Accepted quests will be recorded here.',
    'story.label': 'Story', 'story.visualPending': 'Scene art pending', 'story.currentCast': 'Characters in the current scene',
    'party.members': 'Party members', 'party.label': 'Party',
    'map.title': 'Map', 'map.world': 'World', 'map.location': 'Location', 'map.current': 'Current location', 'map.quest': 'Quest location', 'map.inspect': 'Select a location for details',
    'actions.tools': 'Action tools', 'actions.skills': 'Skills', 'actions.abilities': 'Abilities', 'actions.items': 'Items',
    'actions.input': 'Enter an action', 'actions.placeholder': 'Describe what you want to do…',
    'actions.send': 'Send action', 'objective.current': 'Current objective',
    'quest.seal': 'Quest', 'quest.new': 'New quest', 'quest.source': 'Quest source', 'quest.later': 'Decide later', 'quest.details': 'View details', 'quest.decline': 'Decline quest', 'quest.accept': 'Accept quest', 'quest.cancelDecline': 'Cancel', 'quest.confirmDecline': 'Confirm decline',
    'dialogue.continue': 'Continue · click the empty area to advance', 'dialogue.skip': 'Skip this line',
    'sheet.available': 'Available now', 'sheet.details': 'Details', 'sheet.questDetails': 'Quest details',
    'settings.kicker': 'Preferences', 'settings.title': 'Settings',
    'settings.subtitle': 'Play preferences and session details.', 'settings.categories': 'Settings categories',
    'settings.game': 'Game', 'settings.gameHint': 'Play & interaction', 'settings.aiEngine': 'AI engine', 'settings.aiEngineHint': 'Models & usage',
    'settings.safety': 'Safety', 'settings.safetyHint': 'Content presentation', 'settings.contentRating': 'Content rating',
    'settings.display': 'Display', 'settings.displayHint': 'Text & language',
    'settings.audio': 'Audio', 'settings.audioHint': 'Music & narration', 'settings.tools': 'Session tools', 'settings.toolsHint': 'Inspect & record',
    'settings.prototypeVersion': 'Version', 'settings.leave': 'Leave game',
    'settings.leaveConfirm': 'Stop the local game and AI services, then leave?', 'settings.leaveEnding': 'Stopping services…',
    'settings.gameKicker': 'Game experience', 'settings.gameTitle': 'Turns & interaction',
    'settings.gameCopy': 'Only options that affect the current prototype are shown.', 'settings.flow': 'Play flow',
    'settings.sessionRules': 'Session rules', 'settings.nextSession': 'For future dynamic sessions',
    'settings.gameMode': 'Play focus', 'settings.gameModeHint': 'Sets the experience the narration prioritizes',
    'settings.gameModeBalanced': 'Balanced adventure', 'settings.gameModeCharacter': 'Character-driven', 'settings.gameModeHighStakes': 'High-stakes exploration',
    'settings.difficulty': 'Challenge intensity', 'settings.difficultyHint': 'Affects check pressure, resource costs and consequences',
    'settings.difficultyForgiving': 'Forgiving', 'settings.difficultyStandard': 'Standard', 'settings.difficultyHarsh': 'Harsh',
    'settings.rulingStyle': 'Ruling style', 'settings.rulingStyleHint': 'Balances dramatic plausibility against explicit rules',
    'settings.rulingImmersive': 'Immersion first', 'settings.rulingBalanced': 'Balanced rulings', 'settings.rulingStrict': 'Rules first',
    'settings.readingUnits': 'Reading units', 'settings.readingUnitsHint': 'Adjust the amount of narration after each action.',
    'settings.aiNarration': 'AI narration test', 'settings.codexLocal': 'Local Codex',
    'settings.aiBridge': 'TAS AI Service', 'settings.aiUnchecked': 'Not checked', 'settings.aiChecking': 'Checking',
    'settings.aiConnected': 'Connected', 'settings.aiStopped': 'Stopped', 'settings.aiBusy': 'Generating', 'settings.aiOffline': 'Not connected', 'settings.aiRequestFailed': 'Request failed',
    'settings.aiStart': 'Start bridge', 'settings.aiStop': 'Stop bridge', 'settings.aiRefresh': 'Refresh status', 'settings.aiConfiguration': 'Generation configuration',
    'settings.aiRuntime': 'Local AI runtime', 'settings.aiRuntimeSource': 'Source', 'settings.aiRuntimePath': 'Path', 'settings.aiCopyPath': 'Copy path',
    'settings.aiManagedRuntime': 'Managed runtime', 'settings.aiInstallManaged': 'Install managed version', 'settings.aiRepair': 'Repair', 'settings.aiUpdate': 'Update',
    'settings.aiManagedMissing': 'Not installed', 'settings.aiRuntimeNote': 'The detected runtime is currently in use. AI_CODEX_PATH remains preferred after installing a managed version.',
    'settings.aiTimeout': 'API timeout', 'settings.aiTimeoutHint': 'Maximum wait time for AI bridge requests',
    'settings.aiNarrator': 'Narrator model', 'settings.aiNarratorHint': 'The main model makes GM decisions. The Narrator only writes prose after the GM settles a regular turn.',
    'settings.aiNarratorReasoning': 'Narrator reasoning', 'settings.aiNarratorReasoningHint': 'Only affects prose generation',
    'settings.writingStyle': 'Personal writing style (optional)',
    'settings.writingStyleHint': 'Up to 200 characters for regular continuations and rewrites. Leave blank to use TAS defaults and the world’s style.',
    'settings.writingExample': 'Short style sample (optional)',
    'settings.writingExampleHint': 'Up to 500 characters. The Narrator uses the wording and rhythm only. The sample adds no characters or events to the story.',
    'settings.aiModel': 'Main GM model', 'settings.aiModelHint': 'Used for the next real AI narrative request', 'settings.aiCodexModelHint': 'Load available models from local Codex',
    'settings.aiReasoning': 'Reasoning effort', 'settings.aiReasoningHint': 'Available levels come from the connected bridge model catalog',
    'settings.aiAuxiliary': 'Auxiliary AI', 'settings.aiAuxiliaryHint': 'Used for action assessment and other structured utility requests',
    'settings.aiAuxiliaryAuto': 'Auto', 'settings.aiAuxiliaryCustom': 'Custom',
    'settings.aiAuxiliaryModel': 'Auxiliary model', 'settings.aiAuxiliaryModelHint': 'Choose from the connected Codex model catalog',
    'settings.aiAuxiliaryReasoning': 'Auxiliary reasoning', 'settings.aiAuxiliaryReasoningHint': 'Reasoning effort for custom auxiliary requests',
    'settings.aiProvider': 'AI Provider', 'settings.aiBackend': 'Runtime backend', 'settings.aiBackendHint': 'Selects the model service used by the next AI request',
    'settings.aiProviderCodex': 'Local Codex CLI', 'settings.aiProviderAgentPlatform': 'Google Agent Platform', 'settings.aiProviderGemini': 'Gemini Developer API', 'settings.aiProviderApi': 'Compatible API (environment configuration)',
    'settings.aiSaveApply': 'Save & Apply', 'settings.aiSaving': 'Saving…', 'settings.aiSaved': 'Provider settings applied',
    'settings.aiGeminiPending': 'Setup required', 'settings.aiGeminiConfigured': 'Configured', 'settings.aiGeminiError': 'Configuration error',
    'settings.aiGeminiKeyEmpty': 'Enter Gemini API Key', 'settings.aiGeminiKeySaved': 'A key is saved; leave blank to keep it',
    'settings.aiClearKey': 'Clear key', 'settings.aiClearKeyConfirm': 'Clear the saved Gemini API key?',
    'settings.aiClearKeyActive': 'Switch to another AI Provider and apply it before clearing the Gemini API key.',
    'settings.aiKeyCleared': 'Saved Gemini API key cleared',
    'settings.aiAgentPlatformPending': 'Setup required', 'settings.aiAgentPlatformConfigured': 'Configured', 'settings.aiAgentPlatformError': 'Configuration error',
    'settings.aiAgentPlatformMode': 'Mode', 'settings.aiAgentPlatformModeHint': 'Choose Express Mode or a standard Google Cloud project',
    'settings.aiAgentPlatformKeyEmpty': 'Enter Agent Platform API Key', 'settings.aiAgentPlatformKeySaved': 'A key is saved; leave blank to keep it',
    'settings.aiAgentPlatformProjectHint': 'Google Cloud project used by Standard mode', 'settings.aiAgentPlatformLocationHint': 'global or a region available to the project',
    'settings.aiAgentPlatformModel': 'Main GM model · Agent Platform', 'settings.aiAgentPlatformModelHint': 'Common models; availability depends on the current Agent Platform account',
    'settings.aiAgentPlatformCustomModel': 'Custom model ID…', 'settings.aiAgentPlatformCustomModelLabel': 'Custom model ID',
    'settings.aiAgentPlatformCustomModelHint': 'Enter an Agent Platform model ID available to the current account',
    'settings.aiAgentPlatformThinkingHint': 'Optional; leave blank to use the model default', 'settings.aiModelDefault': 'Use model default',
    'settings.aiAgentPlatformModelRequired': 'Choose or enter an Agent Platform model before applying this provider.',
    'settings.aiAgentPlatformProjectRequired': 'Enter a Project ID and Location for Standard mode.',
    'settings.aiAgentPlatformClearKeyConfirm': 'Clear the saved Agent Platform API key?',
    'settings.aiAgentPlatformClearKeyActive': 'Switch to another AI Provider and apply it before clearing the Agent Platform API key.',
    'settings.aiAgentPlatformKeyCleared': 'Saved Agent Platform API key cleared',
    'settings.aiService': 'Service', 'settings.aiGeminiModel': 'Main GM model · Gemini', 'settings.aiGeminiModelHint': 'Enter a model ID available to the current Google API project',
    'settings.aiGeminiReasoningHint': 'Optional; leave blank to use the Gemini model default',
    'settings.aiGeminiQuotaHint': 'Every generation uses quota from the current Gemini Developer API project. Changes apply to the next request.',
    'settings.aiAgentPlatformQuotaHint': 'Every generation uses quota from the current Google Agent Platform project. Changes apply to the next request.',
    'settings.aiApiQuotaHint': 'Every generation uses quota from the current API provider. Changes apply to the next request.',
    'settings.aiGeminiModelRequired': 'Enter a Gemini model before applying this provider.',
    'settings.reasoningLow': 'Low · faster', 'settings.reasoningMedium': 'Medium · balanced', 'settings.reasoningHigh': 'High · deeper',
    'settings.reasoningXHigh': 'XHigh · extra deep', 'settings.reasoningMax': 'Max · maximum', 'settings.reasoningUltra': 'Ultra · automatic delegation',
    'settings.aiUsageHint': 'Every generation counts toward the signed-in account’s Codex usage. Changes apply to the next request.',
    'settings.aiProcessUsage': 'Current bridge process', 'settings.aiRealUsage': 'Actual call history',
    'settings.turnUsage': 'Last 20 turn records',
    'settings.turnUsageHint': 'Calls since startup, with times summed. One Codex task may have multiple billing entries. Rewrites are listed separately. Cached and reasoning tokens count once. — means unavailable, + means partial.',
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
    'settings.storyLanguageCopy': 'Choose the language for menus, buttons, and system messages.',
    'settings.displayKicker': 'Display preferences', 'settings.displayTitle': 'Interface & reading',
    'settings.displayCopy': 'Interface language and story typography are independent.', 'settings.uiLanguage': 'Interface language',
    'settings.uiLanguageHint': 'Changes navigation, panels, buttons and status labels only',
    'settings.narrativeLanguage': 'Primary game language', 'settings.narrativeLanguageHint': 'Controls future generation and reading. Originals are kept. Switch between turns.',
    'settings.bilingualSubtitles': 'Bilingual subtitles', 'settings.bilingualSubtitlesHint': 'Show a second language under narration and dialogue.', 'settings.subtitleLanguage': 'Subtitle language', 'settings.subtitleLanguageHint': 'Choose the second language for subtitles.',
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
    'ui.carriedItems': 'Carried items', 'ui.currentAbilities': 'Current abilities', 'ui.skills': 'Skills', 'ui.abilities': 'Abilities', 'ui.items': 'Items', 'ui.currentLocation': 'Current location',
    'ui.questLocation': 'Quest location', 'ui.travel': 'Travel', 'ui.travelConfirm': 'Confirm travel',
    'ui.cancel': 'Cancel', 'ui.confirmTravel': 'Confirm travel', 'ui.followup': 'Next', 'ui.health': 'Health', 'ui.dead': 'Dead',
    'ui.goTo': 'Go to {name}', 'ui.confirmLeave': 'Leave the current location and travel to {name}?', 'ui.arrived': 'Arrived at {name}',
    'ui.settlement': 'Settlement', 'ui.expandSummary': 'Expand milestone summary', 'ui.collapseSummary': 'Collapse milestone summary',
    'ui.skillSheetCopy': 'Names, levels, experience and use actions are shown directly. Expand an entry for details and source.',
    'ui.abilitySheetCopy': 'Names, levels and use actions are shown directly. Expand an entry for details and source.',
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
    'menu.continue': 'Continue current session',
    'menu.continueEmpty': 'There is no recoverable session yet',
    'menu.library': 'Library',
    'menu.libraryHint': 'Manage world packages and local saves',
    'menu.settings': 'Settings',
    'menu.settingsHint': 'Adjust language, display, and the AI engine',
    'menu.exitHint': 'Close this page and the local game service',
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
    'library.converter': 'Import a world package',
    'library.converterHint': 'Select an exported JSON file and build a local world package with fixed rules',
    'library.noAi': '0 AI calls',
    'library.sourceFile': 'Source file',
    'library.chooseJsonHint': 'Choose a world file (.json)',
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
    'setup.worldTitle': 'Choose a world',
    'setup.worldCopy': 'Choose the world you want to explore.',
    'setup.installedWorlds': 'Installed worlds',
    'setup.installedWorldsHint': 'Choose one to inspect its content',
    'setup.languageTitle': 'Choose primary game language', 'setup.languageCopy': 'Choose your reading language; see translations when needed.', 'setup.targetLanguage': 'Primary game language', 'setup.bilingualSubtitles': 'Bilingual subtitles', 'setup.bilingualSubtitlesHint': 'Show a second language under narration and dialogue for this new game.', 'setup.subtitleLanguage': 'Subtitle language',
    'setup.characterTitle': 'Adventure preparation',
    "setup.manageWorlds": "Manage worlds",
    "setup.storyTab": "Story opening",
    "setup.storyTabHint": "Choose where to begin",
    "setup.modeTab": "Game mode",
    "setup.modeTabHint": "Choose your adventure experience",
    "setup.characterTab": "Character",
    "setup.characterTabHint": "Choose or create a character",
    "setup.storyCopy": "Choose the beginning of this adventure.",
    "setup.storySearch": "Search story openings",
    "setup.modeCopy": "Choose an adventure mode offered by this world.",
    "setup.modeEmpty": "This world uses its default rules and has no selectable modes.",
    "setup.chooseCharacter": "Choose a character",
    "setup.characterCopy": "Start with a premade character or create your own.",
    "setup.characterCards": "Characters",
    "setup.characterCardsHint": "Select a card to see details",
    "setup.summaryTitle": "Your adventure",
    "setup.summaryWorld": "World",
    "setup.summaryStory": "Opening",
    "setup.summaryMode": "Mode",
    "setup.startAdventure": "Start adventure",
    "setup.editorTitle": "Character editor",
    "setup.backgroundLabel": "Background",
    "setup.statusLabel": "Status",
    "setup.cancel": "Cancel",
    "setup.saveCharacter": "Save character",
    'setup.newCharacter': 'New character',
    'setup.premades': 'Premade characters',
    'setup.premadesHint': 'Provided by the current world package',
    'setup.createTitle': 'Create character',
    'setup.identity': 'Identity',
    'setup.identityHint': 'Information the adventure will mention often',
    'setup.name': 'Name',
    'setup.pronouns': 'Address / pronouns',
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
    if ($('#aiProviderSetting')) {
      $('#aiProviderActive').textContent = aiProviderText(activeAiProvider);
      renderAiProvider($('#aiProviderSetting').value || activeAiProvider);
      renderGeminiConfigurationState();
      renderAgentPlatformConfigurationState();
    }
    rangeRefreshers.forEach(refreshRange => refreshRange({ persist: false }));
    if (refresh) {
      if (document.body.dataset.runtime === 'world') {
        renderJournalTab(activeJournalTab);
        renderMapDetail(currentLocationId, { select: false });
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
  const stateReducer = window.TextAdventureStateReducer;
  const atomicRuntime = window.TextAdventureAtomicGuard;
  const locationHistory = window.TextAdventureLocationHistory;
  const turnControllerRuntime = window.TextAdventureTurnController;
  const uiSelectors = window.TextAdventureUiSelectors;
  const questLifecycle = window.TextAdventureQuestLifecycle;
  const sessionTurnController = turnControllerRuntime.createTurnController();
  const turnUsageKeys = new WeakMap();
  if (!sessionRuntime) throw new Error('session-runtime.js must load before app.js.');
  if (!uiSelectors) throw new Error('runtime/ui-selectors.js must load before app.js.');
  if (!questLifecycle) throw new Error('Quest runtime must load before app.js.');
  const runtimeV2Ready = Promise.all([
    'session-v2', 'scene-event', 'state-op', 'turn-intent', 'turn-resolution', 'story-start-ir', 'action-assessment'
  ].map(name => fetch(`/schemas/runtime-v2/${name}.schema.json`).then(response => {
    if (!response.ok) throw new Error(`Runtime v2 schema ${name} failed to load: ${response.status}.`);
    return response.json();
  }))).then(([sessionSchema, sceneEventSchema, stateOpSchema, intentSchema, resolutionSchema, storyStartSchema, actionAssessmentSchema]) => {
    sessionRuntime.installSessionV2Schema(sessionSchema, sceneEventSchema);
    window.TextAdventureStateOps.installStateOpSchemas(stateOpSchema, sessionSchema, sceneEventSchema);
    window.TextAdventureRuleResolver.installRuleResolverSchemas({ intentSchema, resolutionSchema, stateOpSchema, sessionSchema, sceneEventSchema, actionAssessmentSchema });
    window.TextAdventureStoryStartCompiler.installStoryStartSchemas({ storyStartSchema, intentSchema, resolutionSchema, stateOpSchema, sessionSchema, sceneEventSchema });
    return true;
  });
  const PLAYER_ID = 'player';

  function escapeNarrativeToken(token) {
    return token.replace(/[-/\\^$*+?.()|[\]{}]/g, match => '\\' + match);
  }

  function narrativeCharacters() {
    if (activeSession) return [...new Map([
      ...uiSelectors.visibleCharacters(activeSession), ...uiSelectors.partyMembers(activeSession)
    ].map(actor => [uiSelectors.actorId(actor), actor])).values()];
    return [];
  }

  function narrativeActorNames(profile) {
    const compact = globalThis.TextAdventurePresentationResolver?.actorLabels(profile)?.compact;
    // Recognize an explicit epithet form, without treating arbitrary first words as names.
    const epithetName = String(profile.name || '').match(/^([\p{Lu}][\p{L}\p{M}'’-]+) the [\p{Lu}][\p{L}\p{M}'’ -]+$/u)?.[1];
    return [profile.shortName, profile.name, compact, epithetName, ...(profile.aliases || [])].filter(Boolean);
  }

  function setNarrativeText(node, text, { expandPlayerName = false } = {}) {
    const playerName = activeSession?.player?.name || '';
    const content = expandPlayerName && playerName ? String(text || '').replaceAll('你', playerName) : String(text || '');
    const narrativeTokenCharacters = new Map();
    for (const profile of narrativeCharacters()) {
      const character = { id: uiSelectors.actorId(profile), color: characterThemeColor(profile) };
      for (const token of narrativeActorNames(profile)) {
        if (!narrativeTokenCharacters.has(token)) narrativeTokenCharacters.set(token, character);
        else if (narrativeTokenCharacters.get(token)?.id !== character.id) narrativeTokenCharacters.set(token, null);
      }
    }
    const narrativeTokens = [...narrativeTokenCharacters].sort((left, right) => right[0].length - left[0].length);
    node.replaceChildren();
    if (!narrativeTokens.length) {
      node.textContent = content;
      return;
    }
    const narrativeTokenPattern = new RegExp(
      narrativeTokens.map(([token]) => (/[A-Za-z]/.test(token[0]) ? '(?<![\\p{Script=Latin}\\p{N}_])' : '')
        + escapeNarrativeToken(token) + (/[A-Za-z]/.test(token.at(-1)) ? '(?![\\p{Script=Latin}\\p{N}_])' : '')).join('|'),
      'gu'
    );
    let cursor = 0;
    for (const match of content.matchAll(narrativeTokenPattern)) {
      const index = match.index ?? 0;
      if (index > cursor) node.append(document.createTextNode(content.slice(cursor, index)));
      const profile = narrativeTokenCharacters.get(match[0]);
      if (!profile?.id) {
        node.append(document.createTextNode(match[0]));
        cursor = index + match[0].length;
        continue;
      }
      const character = document.createElement('span');
      character.className = 'narrative-character';
      character.style.setProperty('--character-color', profile.color);
      character.style.setProperty('--character-text-color', `color-mix(in srgb, ${profile.color} 58%, var(--paper))`);
      if (profile.id) character.dataset.characterId = profile.id;
      referenceDisplayText(character, match[0], 'actor', profile.id);
      node.append(character);
      cursor = index + match[0].length;
    }
    if (cursor < content.length) node.append(document.createTextNode(content.slice(cursor)));
  }

  let activeProfileCharacterId = PLAYER_ID;
  let portraitEditorDraft = null;
  let portraitEditorReturnFocus = null;
  let portraitEditorSaving = false;
  let activeInventoryPage = 'inventory';
  let activeInventorySlotFilter = '';
  let activeQueue = [];
  let queueIndex = 0;
  let queueCommit = false;
  let queueComplete = null;
  let autoplay = false;
  let autoplayTimer = null;
  let storyBusy = false;
  let committedNarrativeRetryBusy = false;
  let questCommandBusy = false;
  let questCommandSequence = 0;
  let questDetailQuestId = '';
  let questDetailDeclineConfirming = false;
  let unusableRecoverySessionId = '';
  let turnSurfaceError = null;

  function clearTurnSurfaceError() {
    turnSurfaceError = null;
  }

  function turnErrorMessage(error) {
    if (error?.code === 'action-assessment-unavailable') {
      return libraryText('This action could not be adjudicated. Please try again.', '本次行动尚未完成裁定，请重试。');
    }
    return error?.message || String(error || libraryText('The operation failed.', '操作失败。'));
  }

  function showTurnSurfaceError(error, retry) {
    turnSurfaceError = {
      message: turnErrorMessage(error),
      retry: typeof retry === 'function' ? retry : null
    };
    if (activeSession) projectSessionTurnBusy(activeSession);
  }

  function projectTurnStatus(state) {
    const status = $('#turnStatus');
    if (!status) return;
    const phase = state?.phase || 'idle';
    const displayPhase = {
      planning: 'understanding',
      resolving: 'adjudicating',
      adjudicating: 'adjudicating',
      'awaiting-narrative': 'narrating',
      presenting: 'narrating',
      'validating-narrative': 'validating',
      committing: 'validating',
      persisting: 'persisting',
      finalizing: 'persisting'
    }[phase] || phase;
    const labels = {
      idle: libraryText('Ready for your action', '可以行动'),
      hydrating: libraryText('Loading world state…', '正在载入世界状态……'),
      understanding: libraryText('Understanding the action…', '正在理解行动…'),
      adjudicating: libraryText('Adjudicating the action…', '正在裁定行动…'),
      narrating: libraryText('The world is responding…', '世界正在回应…'),
      validating: libraryText('Validating the result…', '正在确认结果…'),
      persisting: libraryText('Saving the turn…', '正在保存回合…')
    };
    const recoverable = ['recoverable-save-error', 'awaiting-presentation-retry', 'awaiting-narrative-retry'].includes(state?.status);
    const surfaceError = state?.status === 'idle' ? turnSurfaceError : null;
    status.hidden = displayPhase === 'idle' && !recoverable && !surfaceError;
    status.dataset.state = recoverable || surfaceError ? 'error' : displayPhase;
    $('span', status).textContent = recoverable || surfaceError
      ? libraryText('This turn needs attention', '本回合需要处理')
      : labels[displayPhase] || labels.idle;
    $('#turnStatusDetail').textContent = recoverable ? (state?.error?.message || '') : (surfaceError?.message || '');
    const cancel = $('#cancelTurn');
    cancel.textContent = state?.committed ? libraryText('Finish playback', '结束播放') : libraryText('Cancel', '取消');
    cancel.hidden = !['planning', 'resolving', 'adjudicating', 'awaiting-narrative', 'validating-narrative', 'presenting'].includes(phase) || recoverable;
    cancel.disabled = false;
    const retry = $('#retryTurnSurface');
    retry.textContent = libraryText('Retry', '重试');
    retry.hidden = !surfaceError?.retry;
    document.dispatchEvent(new CustomEvent('tas:turn-phase', {
      detail: { phase: displayPhase, status: state?.status || 'idle' }
    }));
  }

  function projectSessionTurnBusy(session = activeSession) {
    if (!session || activeSession !== session) return;
    const sessionId = uiSelectors.sessionId(session);
    const state = sessionTurnController.getState(sessionId);
    storyBusy = unusableRecoverySessionId === sessionId
      || state.status !== 'idle'
      || activeSessionHydrations.has(sessionId)
      || committedNarrativeRetryBusy;
    actionInput.disabled = storyBusy;
    $('#sendAction').disabled = storyBusy;
    $$('[data-sheet], .game-entry-use, .map-travel-button').forEach(button => { button.disabled = storyBusy; });
    const committedRetry = $('#retryCommittedNarrative');
    const eligibility = uiSelectors.isV2(session) && gmRuntime?.committedNarrativeRetryEligibilityV2
      ? gmRuntime.committedNarrativeRetryEligibilityV2(session)
      : { eligible: false };
    committedRetry.textContent = libraryText('Retry Narrative', '重试叙事');
    committedRetry.hidden = !eligibility.eligible || state.status !== 'idle';
    committedRetry.disabled = storyBusy;
    const hydrationActive = activeSessionHydrations?.has(sessionId);
    projectTurnStatus(hydrationActive ? { ...state, status: 'running', phase: 'hydrating' } : state);
  }
  sessionTurnController.subscribe(event => {
    if (uiSelectors.sessionId(activeSession) === event.sessionId) {
      if (!['idle', 'rejected', 'aborted'].includes(event.status)) clearTurnSurfaceError();
      projectSessionTurnBusy(activeSession);
    }
  });
  $('#cancelTurn').addEventListener('click', () => {
    if (!activeSession) return;
    const button = $('#cancelTurn');
    button.disabled = true;
    sessionTurnController.abort(uiSelectors.sessionId(activeSession), 'Player cancelled the pending turn.');
  });
  $('#retryTurnSurface').addEventListener('click', async () => {
    const retry = turnSurfaceError?.retry;
    if (!retry) return;
    const button = $('#retryTurnSurface');
    button.disabled = true;
    clearTurnSurfaceError();
    projectSessionTurnBusy(activeSession);
    try { await retry(); }
    catch (error) { showTurnSurfaceError(error, retry); }
    finally { button.disabled = false; }
  });
  $('#retryCommittedNarrative').addEventListener('click', async () => {
    const session = activeSession;
    if (!session || committedNarrativeRetryBusy) return;
    const sessionId = uiSelectors.sessionId(session);
    if (sessionTurnController.getState(sessionId).status !== 'idle') return;
    committedNarrativeRetryBusy = true;
    projectSessionTurnBusy(session);
    try {
      const retry = gmRuntime.buildCommittedNarrativeRetryV2(session);
      const generated = await requestGmTurn({ turnPlan: retry.plan }, { configuration: retry.plan.generationConfiguration });
      const staged = gmRuntime.stageCommittedNarrativeRetryV2(session, retry, generated);
      await prepareHistoryPersistence(session, staged, { transactionId: staged.transactionId });
      gmRuntime.preflightTurnV2(session, staged);
      await atomicRuntime.persistApplyCandidate({
        candidate: staged.nextSession,
        persist: persistSessionCandidateStrict,
        apply: candidate => sessionRuntime.replaceSession(session, candidate),
        snapshot: () => sessionRuntime.snapshot(session),
        restore: previous => sessionRuntime.replaceSession(session, previous),
        isCurrent: () => activeSession === session
      });
      if (activeSession === session) {
        storyFeed.replaceChildren();
        restorePreparedSessionNarrative(session);
        renderSceneCast();
        renderSessionTools();
        renderJournalTab(activeJournalTab);
      }
    } catch (error) {
      toast(libraryText('Narrative retry failed', '叙事重试失败'), error?.message || libraryText('You can try again.', '可以再次尝试。'));
    } finally {
      committedNarrativeRetryBusy = false;
      if (activeSession === session) projectSessionTurnBusy(session);
    }
  });
  let activeJournalTab = 'quests';
  let drawerTransitionTimer = null;
  let characterReturnToJournal = false;
  let currentLocationId = '';
  let pendingTravelLocationId = null;
  let pendingTravelKind = null;
  let activeSceneCastIds = [];
  let selectedMapLocationId = '';
  let activeWorldRegionId = '';
  let mapSelectionVisible = false;
  let activeMapMode = 'location';
  let mapScale = 1;
  let mapPanX = 0;
  let mapPanY = 0;
  let mapDrag = null;
  let suppressMapClick = false;
  let mapCameraFrame = null;
  let mapCameraSmooth = false;
  let paintedMapCamera = null;
  const MAP_LOCATION_MIN_SIZE = 8;
  const MAP_LOCATION_MAX_SIZE = 32;
  const MAP_DRAG_THRESHOLD = 5;
  const mapCameraStates = new Map();
  const regionImageMetrics = new Map();
  const portraitColorPromises = new Map();
  const characterThemeColors = new Map();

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
    const rawText = String(beat.text || '');
    const narrativeLanguage = String(activeSession?.settings?.primaryDisplayLanguage || activeSession?.settings?.narrativeLanguage || 'zh-CN');
    const rawDelivery = String(beat.delivery || '').trim().replace(/地$/u, '');
    const delivery = beat.type === 'dialogue'
      ? /^zh(?:-|$)/i.test(narrativeLanguage)
        ? (/[㐀-鿿]/u.test(rawDelivery) && Array.from(rawDelivery).length <= 6 ? rawDelivery : '说道')
        : (/[\u3400-\u9fff]/u.test(rawDelivery) || !rawDelivery || /[，。！？；：,.!?;:]/u.test(rawDelivery) ? 'said' : rawDelivery)
      : '';
    const subtitleLanguage = String(activeSession?.settings?.subtitleLanguage || '').trim();
    const subtitleEnabled = activeSession?.settings?.bilingualSubtitles !== false && subtitleLanguage
      && subtitleLanguage.toLowerCase() !== String(activeSession?.settings?.narrativeLanguage || narrativeLanguage).toLowerCase();
    const normalized = {
      ...beat,
      type: beat.type || 'narration',
      speaker: beat.speaker || '叙述',
      characterId: beat.characterId || '',
      initial: beat.initial || '叙',
      color: beat.color || '#d9a657',
      portrait: beat.portrait && beat.portrait !== 'none' ? beat.portrait : '',
      portraitFocus: sessionRuntime.imageFocus(beat.portraitFocus, '50% 35%'),
      delivery: beat.delivery || '叙述',
      text: rawText,
      subtitleText: activeSession?.settings?.bilingualSubtitles !== false ? String(beat.subtitleText || '').trim() : '',
      subtitleDisplayLanguage: beat.subtitleDisplayLanguage,
      variant: beat.variant || '',
      icon: beat.icon || '!',
      title: beat.title || '事件'
    };
    normalized.delivery = delivery;
    return normalized;
  }
  function appendStoryBeat(rawBeat) {
    const beat = normalizeBeat(rawBeat);
    let node;
    if (beat.type === 'dialogue') {
      node = document.createElement('div');
      node.className = 'speech-cue';
      if (beat.characterId) node.dataset.characterId = beat.characterId;
      node.style.setProperty('--character-color', beat.color);
      const avatar = document.createElement('span');
      avatar.className = 'mini-avatar';
      avatar.innerHTML = '<b data-portrait-initial></b>';
      renderPortraitPresentation(avatar, {
        source: beat.portrait,
        initial: beat.initial,
        focus: beat.portraitFocus,
        alt: beat.speaker
      });
      const copy = document.createElement('span');
      const name = document.createElement('b');
      const delivery = document.createElement('small');
      const quote = document.createElement('q');
      referenceDisplayText(name, beat.speaker, 'actor', beat.characterId);
      name.className = 'reference-speaker';
      delivery.textContent = beat.delivery;
      setNarrativeText(quote, beat.text);
      copy.append(name, delivery, quote);
      if (beat.subtitleText) {
        const subtitle = document.createElement('small');
        subtitle.className = 'narrative-subtitle'; subtitle.lang = beat.subtitleDisplayLanguage || subtitleLanguageTag(beat.subtitleText, activeSession); subtitle.textContent = beat.subtitleText;
        copy.append(subtitle);
      }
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
      if (beat.subtitleText) appendSubtitle(node, beat.subtitleText, activeSession, beat.subtitleDisplayLanguage);
    }
    storyFeed.append(node);
    if (beat.pendingTranslationLanguage) bindHistoryTranslation(beat.type === 'dialogue' ? $('q', node) : node, beat);
    scrollStoryTo(node);
  }

  function subtitleLanguageTag(textValue, session = activeSession) {
    const settings = session?.settings || {};
    const language = String(settings.primaryDisplayLanguage === settings.subtitleLanguage
      ? settings.narrativeLanguage : settings.subtitleLanguage || '').trim();
    return language || (/^[\u3400-\u9fff]/u.test(String(textValue || '')) ? 'zh-CN' : 'en');
  }
  function appendSubtitle(parent, value, session = activeSession, language = '') {
    const subtitle = document.createElement('small');
    subtitle.className = 'narrative-subtitle'; subtitle.lang = language || subtitleLanguageTag(value, session); subtitle.textContent = value;
    parent.append(subtitle); return subtitle;
  }

  function createActionCard(text) {
    const playerCharacter = { shortName: uiSelectors.player(activeSession)?.name || libraryText('Player', '玩家') };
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
    if (beat.characterId) dialogueBox.dataset.characterId = beat.characterId;
    else delete dialogueBox.dataset.characterId;
    dialogueBox.style.setProperty('--character-color', beat.color);
    if (beat.type === 'dialogue') referenceDisplayText(dialogueSpeaker, beat.speaker, 'actor', beat.characterId);
    else { dialogueSpeaker.textContent = eventMode ? beat.title : beat.speaker; dialogueSpeaker.dataset.displayOriginal = ''; }
    if (beat.type === 'dialogue') delete dialogueSpeaker.dataset.displayOriginal;
    dialogueSpeaker.style.color = eventMode ? '' : 'var(--character-color)';
    dialogueDelivery.textContent = eventMode ? t('ui.turnEvent', '回合事件') : beat.delivery;
    setNarrativeText(dialogueText, beat.text, { expandPlayerName: beat.type !== 'dialogue' });
    if (dialogueSubtitle) { dialogueSubtitle.textContent = beat.subtitleText || ''; dialogueSubtitle.lang = beat.subtitleDisplayLanguage || subtitleLanguageTag(beat.subtitleText, activeSession); dialogueSubtitle.hidden = !beat.subtitleText; }
    renderPortraitPresentation(dialoguePortrait, {
      source: beat.portrait,
      initial: beat.initial,
      focus: beat.portraitFocus,
      alt: beat.speaker
    });
    dialogueText.parentElement.dataset.eventIcon = eventMode ? beat.icon : '';
    const encounter = activeSession?.encounter;
    const currentActor = encounter?.status === 'active'
      ? window.TextAdventureEncounterRuntime.currentActor(activeSession, encounter) : null;
    window.TextAdventureAdventureView.renderBeat({
      beat,
      encounter: encounter?.status === 'active' ? {
        round: `${libraryText('Round', '回合')} ${encounter.round}`,
        objective: encounter.objective,
        nextActor: currentActor?.name ? `${libraryText('Next', '行动者')} · ${currentActor.name}` : ''
      } : null
    });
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

  function renderActiveObjective() {
    const objective = $('#openActiveQuest');
    const current = $('.objective-current', objective);
    const quest = activeSession && document.body.dataset.runtime === 'world'
      ? uiSelectors.activeQuest(activeSession)
      : null;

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
    referenceDisplayText($('#activeObjectiveTitle'), quest.title, 'quest', quest.templateId || quest.id, 'title');
    referenceDisplayText($('#activeObjectiveCurrentStep'), uiSelectors.currentQuestStep(quest), 'quest', quest.templateId || quest.id, 'mainObjective');
    current.hidden = false;
    objective.dataset.state = quest.status;
    objective.disabled = false;
    objective.setAttribute('aria-disabled', 'false');
  }

  function questDetailTarget(session = activeSession) {
    if (!session || !questDetailQuestId) return null;
    return uiSelectors.quests(session).find(quest => quest.id === questDetailQuestId && ['offered', 'completed'].includes(quest.status)) || null;
  }

  function renderQuestDetail() {
    const quest = questDetailTarget();
    if (!detailSheet || !quest) {
      if (detailSheet?.dataset.surface === 'quest') closeDetailSheet();
      return;
    }
    detailSheet.dataset.surface = 'quest';
    $('#detailSheetKicker').textContent = libraryText('Quest details', '任务详情');
    referenceDisplayText($('#detailSheetTitle'), quest.title || libraryText('Quest details', '任务详情'), 'quest', quest.templateId || quest.id, 'title');
    const body = $('#detailSheetBody');
    body.replaceChildren();
    detailSheet.hidden = false;
    document.body.classList.add('detail-open');

    if (questDetailDeclineConfirming) {
      const confirmation = document.createElement('article');
      confirmation.className = 'quest-detail-confirmation';
      const copy = document.createElement('p');
      copy.textContent = libraryText(
        'Declining means this quest will not be offered again.',
        '拒绝后，这个任务将不会再次提供。'
      );
      confirmation.append(copy);
      const actions = document.createElement('div');
      actions.className = 'detail-quest-actions';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'detail-quest-secondary';
      cancel.textContent = libraryText('Cancel', '取消');
      cancel.disabled = questCommandBusy;
      cancel.addEventListener('click', () => {
        if (questCommandBusy) return;
        questDetailDeclineConfirming = false;
        renderQuestDetail();
      });
      const confirm = document.createElement('button');
      confirm.type = 'button';
      confirm.className = 'detail-quest-confirm';
      confirm.textContent = libraryText('Confirm decline', '确认拒绝');
      confirm.disabled = questCommandBusy;
      confirm.addEventListener('click', () => { void executeQuestDecision('decline'); });
      actions.append(cancel, confirm);
      confirmation.append(actions);
      body.append(confirmation);
      (questCommandBusy ? cancel : confirm).focus({ preventScroll: true });
      return;
    }

    const summary = document.createElement('article');
    summary.className = 'quest-detail-summary';
    const content = questPresentationContent(quest);
    if (content.initialDescription) {
      const description = document.createElement('p');
      referenceDisplayText(description, content.initialDescription, 'quest', quest.templateId || quest.id, 'description');
      summary.append(description);
    }
    if (content.objectives.length) {
      const steps = document.createElement('ul');
      steps.className = 'quest-steps';
      for (const objective of content.objectives) {
        const step = document.createElement('li');
        step.className = objective.status === 'completed' ? 'done' : 'current';
        step.dataset.displayKind = 'text';
        step.textContent = objective.text;
        steps.append(step);
      }
      summary.append(steps);
    }
    if (quest.status === 'completed') {
      for (const [label, entry] of [[libraryText('Outcome', '结果'), content.outcome], [libraryText('Journal', '经历'), content.journal]]) {
        if (!entry?.text) continue;
        const heading = document.createElement('h3'); heading.textContent = label;
        const paragraph = document.createElement('p'); paragraph.textContent = entry.text;
        summary.append(heading, paragraph);
      }
      body.append(summary);
      $('.close-sheet', detailSheet)?.focus({ preventScroll: true });
      return;
    }
    const actions = document.createElement('div');
    actions.className = 'detail-quest-actions';
    const decline = document.createElement('button');
    decline.type = 'button';
    decline.className = 'detail-quest-secondary';
    decline.textContent = libraryText('Decline quest', '拒绝任务');
    decline.disabled = questCommandBusy;
    decline.addEventListener('click', () => {
      if (questCommandBusy) return;
      questDetailDeclineConfirming = true;
      renderQuestDetail();
    });
    const accept = document.createElement('button');
    accept.type = 'button';
    accept.className = 'detail-primary-action';
    accept.textContent = libraryText('Accept quest', '接受任务');
    accept.disabled = questCommandBusy;
    accept.addEventListener('click', () => { void executeQuestDecision('accept'); });
    actions.append(decline, accept);
    summary.append(actions);
    body.append(summary);
    accept.focus({ preventScroll: true });
  }

  function openQuestDetail(questId = '') {
    const quest = activeSession && uiSelectors.quests(activeSession).find(entry => (!questId || entry.id === questId) && ['offered', 'completed'].includes(entry.status));
    if (!quest || questCommandBusy) return;
    questDetailQuestId = quest.id;
    questDetailDeclineConfirming = false;
    renderQuestDetail();
  }

  async function executeQuestDecision(kind, questId = '') {
    const session = activeSession;
    const offerDecision = ['accept', 'decline'].includes(kind);
    const quest = session && (offerDecision ? uiSelectors.offeredQuests(session) : uiSelectors.quests(session).filter(entry => entry.status === 'active'))
      .find(entry => !questId || entry.id === questId);
    const declineConfirmed = kind === 'decline'
      && detailSheet?.dataset.surface === 'quest'
      && questDetailDeclineConfirming
      && questDetailQuestId === quest?.id;
    if (!session || !quest || storyBusy || questCommandBusy || !['accept', 'decline', 'abandon', 'untrack', 'track'].includes(kind)
      || (kind === 'decline' && !declineConfirmed)) return;
    questCommandBusy = true;
    if (detailSheet?.dataset.surface === 'quest') renderQuestDetail();
    try {
      await questLifecycle.ready;
      if (activeSession !== session) return;
      questCommandSequence += 1;
      const timestamp = new Date().toISOString();
      const suffix = `${Date.now().toString(36)}:${questCommandSequence.toString(36)}`;
      const commandId = `quest-command:${uiSelectors.sessionId(session)}:${quest.id}:${suffix}`;
      const command = {
        transactionId: `quest:${kind}:${commandId}`,
        commandId,
        questId: quest.id,
        kind,
        timestamp
      };
      const result = questLifecycle.executeQuestCommand(session, command);
      if (!result.ok) {
        toast(libraryText('Quest decision failed', '任务决定未完成'), result.errors?.[0]?.message || libraryText('This quest is no longer available.', '这个任务已经无法处理。'));
        return;
      }
      let committed;
      try {
        atomicRuntime.persistApplyCandidate({
          candidate: result.session,
          persist: persistSessionCandidateStrict,
          apply: candidate => sessionRuntime.replaceSession(session, candidate),
          snapshot: () => sessionRuntime.snapshot(session),
          restore: previous => sessionRuntime.replaceSession(session, previous),
          isCurrent: () => activeSession === session
        });
        committed = { ...result, persisted: true };
      } catch (error) {
        committed = {
          ok: false,
          session: sessionRuntime.snapshot(session),
          code: 'quest-persistence-failed',
          errors: [{ code: 'quest-persistence-failed', phase: error?.phase || 'persist', message: error?.message || String(error) }],
          settlements: []
        };
      }
      if (!committed.ok) {
        toast(libraryText('Unable to save quest decision', '任务决定保存失败'), committed.errors?.[0]?.message || libraryText('Please try again.', '请重试。'));
        return;
      }
      if (detailSheet?.dataset.surface === 'quest') closeDetailSheet();
      const notices = {
        accept: libraryText('Quest accepted', '已接受任务'), decline: libraryText('Quest declined', '已拒绝任务'),
        abandon: libraryText('Quest abandoned', '已放弃任务'), untrack: libraryText('Active quest cleared', '已清除激活任务'),
        track: libraryText('Quest activated', '已激活任务')
      };
      toast(notices[kind]);
      renderActiveObjective();
      renderJournalTab(activeJournalTab);
      renderSessionTools();
      refreshQuestSettlementCards(quest.id);
    } catch (error) {
      toast(libraryText('Unable to save quest decision', '任务决定保存失败'), error.message || String(error));
    } finally {
      questCommandBusy = false;
      if (activeSession === session) {
        projectSessionTurnBusy(session);
        renderActiveObjective();
        renderJournalTab(activeJournalTab);
        if (detailSheet?.dataset.surface === 'quest') renderQuestDetail();
      }
    }
  }

  function makeSettlementRecord(className, heading, text) {
    const article = document.createElement('article');
    article.className = 'turn-settlement-record ' + className;
    article.innerHTML = '<b></b><p></p>';
    setNarrativeText($('b', article), heading);
    setNarrativeText($('p', article), text);
    return article;
  }

  function questPresentationContent(quest, liveQuest = null) {
    const authoritativeQuest = liveQuest || quest || {};
    const template = sessionRuntimeContext(activeSession)?.world?.questTemplates?.[authoritativeQuest.templateId] || {};
    const content = uiSelectors.questPresentation(activeSession, authoritativeQuest, template);
    content.objectives = content.objectives.map(row => row.kind === 'travel'
      ? { ...row, text: libraryText('Travel to ', '前往 ') + row.destination } : row);
    return content;
  }
  function createQuestPresentationCard(quest, { settlement = false } = {}) {
    const liveQuest = uiSelectors.quests(activeSession).find(candidate => candidate.id === quest?.id) || null;
    const currentStatus = liveQuest?.status || quest?.status || 'unknown';
    const presentationQuest = settlement ? quest : (liveQuest || quest);
    const compactSettlement = settlement && currentStatus !== 'offered';
    const untracked = currentStatus === 'active' && liveQuest?.tracked === false;
    const card = document.createElement('article');
    if (quest?.id) card.dataset.questId = quest.id;
    card.className = 'quest-presentation-card' + (settlement ? ' is-settlement' : ' is-journal') + ` status-${currentStatus}`
      + (compactSettlement ? ' is-compact-settlement' : '')
      + (untracked ? ' is-untracked' : '');
    if (compactSettlement) {
      const compactStatusLabels = {
        active: libraryText('Quest accepted', '任务已接受'), completed: libraryText('Quest completed', '任务已完成'),
        failed: libraryText('Quest failed', '任务已失败'), declined: libraryText('Quest declined', '任务已拒绝'),
        abandoned: libraryText('Quest abandoned', '任务已放弃')
      };
      card.innerHTML = '<header><span data-display-original class="quest-card-status"></span><h3></h3></header>';
      $('.quest-card-status', card).textContent = compactStatusLabels[currentStatus] || libraryText('Quest updated', '任务已更新');
      referenceDisplayText($('h3', card), presentationQuest?.title || libraryText('Untitled quest', '未命名任务'), 'quest', presentationQuest?.templateId || presentationQuest?.id, 'title');
      if (currentStatus === 'completed' && liveQuest) {
        const details = document.createElement('button');
        details.type = 'button'; details.className = 'quest-card-secondary'; details.textContent = libraryText('View journal', '查看经历');
        details.addEventListener('click', () => openQuestDetail(liveQuest.id));
        card.append(details);
      }
      return card;
    }
    const rawSource = String(presentationQuest?.sourceLabel || presentationQuest?.data?.questSource || presentationQuest?.source || presentationQuest?.authoredBy || '').trim();
    const source = new Set(['migration', 'story-start', 'runtime', 'system']).has(rawSource.toLowerCase()) ? '' : rawSource;
    const content = questPresentationContent(presentationQuest, liveQuest);
    const objectives = content.objectives;
    const statusLabels = {
      offered: libraryText('Available', '待决定'), active: libraryText('Active', '进行中'), completed: libraryText('Completed', '已完成'),
      failed: libraryText('Failed', '已失败'), declined: libraryText('Declined', '已拒绝'), abandoned: libraryText('Abandoned', '已放弃')
    };
    card.innerHTML = '<header><span data-display-original class="quest-card-status"></span><h3></h3><small class="quest-card-source"></small></header><p class="quest-card-description"></p><div class="quest-card-objective"><span data-display-original class="quest-card-objective-label"></span><div class="quest-card-objective-list"></div></div><footer></footer>';
    const displayStatus = untracked ? libraryText('Accepted', '已接受') : (statusLabels[currentStatus] || currentStatus);
    $('.quest-card-status', card).textContent = settlement
      ? `${libraryText('Quest introduced', '任务出现')} · ${statusLabels[currentStatus] || currentStatus}`
      : displayStatus;
    $('.quest-card-source', card).textContent = source;
    $('.quest-card-source', card).hidden = !source;
    referenceDisplayText($('h3', card), presentationQuest?.title || libraryText('Untitled quest', '未命名任务'), 'quest', presentationQuest?.templateId || presentationQuest?.id, 'title');
    const description = content.initialDescription;
    referenceDisplayText($('.quest-card-description', card), description, 'quest', presentationQuest?.templateId || presentationQuest?.id, 'description');
    $('.quest-card-description', card).hidden = !description;
    $('.quest-card-objective-label', card).textContent = objectives.length > 1 ? libraryText('Objectives', '目标') : libraryText('Objective', '目标');
    const objectiveList = $('.quest-card-objective-list', card);
    $('.quest-card-objective', card).hidden = !objectives.length;
    const objectiveRows = objectives;
    for (const objective of objectiveRows) {
      const row = document.createElement('strong');
      row.className = `status-${objective.status}`;
      row.innerHTML = '<span class="quest-card-objective-marker" aria-hidden="true"></span><span data-display-kind="text" class="quest-card-objective-text"></span>';
      const textNode = $('.quest-card-objective-text', row);
      if (objective.kind === 'travel') {
        const prefix = document.createElement('span'); prefix.dataset.displayOriginal = ''; prefix.textContent = libraryText('Travel to ', '前往 ');
        const destination = document.createElement('span'); referenceDisplayText(destination, objective.destination, 'location', objective.destinationId);
        textNode.append(prefix, destination);
      } else textNode.textContent = objective.text;
      objectiveList.append(row);
    }
    const actions = $('footer', card);
    actions.dataset.displayOriginal = '';
    if (currentStatus === 'offered' && liveQuest) {
      const decline = document.createElement('button');
      decline.type = 'button'; decline.className = 'quest-card-secondary'; decline.textContent = libraryText('Decline', '拒绝');
      decline.addEventListener('click', () => { questDetailQuestId = liveQuest.id; questDetailDeclineConfirming = true; renderQuestDetail(); });
      const details = document.createElement('button');
      details.type = 'button'; details.className = 'quest-card-secondary'; details.textContent = libraryText('View details', '查看详情');
      details.addEventListener('click', () => openQuestDetail(liveQuest.id));
      const accept = document.createElement('button');
      accept.type = 'button'; accept.className = 'quest-card-primary'; accept.textContent = libraryText('Accept', '接受');
      accept.addEventListener('click', () => { void executeQuestDecision('accept', liveQuest.id); });
      [decline, details, accept].forEach(button => { button.disabled = questCommandBusy; });
      actions.append(decline, details, accept);
    } else if (currentStatus === 'active' && liveQuest) {
      const abandon = document.createElement('button');
      abandon.type = 'button'; abandon.className = 'quest-card-danger'; abandon.textContent = libraryText('Abandon', '放弃');
      abandon.addEventListener('click', () => { void executeQuestDecision('abandon', liveQuest.id); });
      const tracking = document.createElement('button');
      tracking.type = 'button'; tracking.className = 'quest-card-secondary';
      tracking.textContent = liveQuest.tracked === false ? libraryText('Set active', '设为激活') : libraryText('Clear active', '清除激活');
      tracking.addEventListener('click', () => { void executeQuestDecision(liveQuest.tracked === false ? 'track' : 'untrack', liveQuest.id); });
      [abandon, tracking].forEach(button => { button.disabled = questCommandBusy; });
      actions.append(abandon, tracking);
    } else if (currentStatus === 'completed' && liveQuest) {
      const details = document.createElement('button');
      details.type = 'button'; details.className = 'quest-card-secondary'; details.textContent = libraryText('View journal', '查看经历');
      details.addEventListener('click', () => openQuestDetail(liveQuest.id));
      actions.append(details);
    } else actions.hidden = true;
    return card;
  }

  function refreshQuestSettlementCards(questId) {
    if (!questId) return;
    document.querySelectorAll('.quest-presentation-card.is-settlement[data-quest-id]').forEach(card => {
      if (card.dataset.questId !== questId) return;
      const quest = uiSelectors.quests(activeSession).find(candidate => candidate.id === questId);
      if (quest) card.replaceWith(createQuestPresentationCard(quest, { settlement: true }));
    });
  }

  function settlementNumber(value) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
    const number = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function structuredCombatDamage(record) {
    if (!record || record.kind !== 'combat') return null;
    const attackerName = String(record.attacker?.name || '').trim();
    const targetName = String(record.target?.name || '').trim();
    if (!attackerName || !targetName) return null;
    const damage = [record.damage, record.amount]
      .map(settlementNumber)
      .find(value => value !== null && value > 0);
    if (damage === undefined) return null;
    const before = settlementNumber(record.health?.before);
    const after = settlementNumber(record.health?.after);
    return {
      attackerName,
      targetName,
      damage,
      health: before !== null && after !== null ? { before, after } : null
    };
  }

  function makeCombatSettlementRecord(record) {
    const structured = structuredCombatDamage(record);
    if (!structured) {
      return makeSettlementRecord(
        'combat-log',
        record.heading || t('ui.settlement', '结算'),
        record.text || ''
      );
    }
    const article = document.createElement('article');
    article.className = 'turn-settlement-record combat-log combat-damage-record';
    article.setAttribute('aria-label', `${structured.attackerName} → ${structured.targetName} · ${libraryText('Damage', '伤害')} ${structured.damage}`);
    article.innerHTML = '<div class="combat-damage-route"><span class="combat-damage-actor"></span><span class="combat-damage-arrow" aria-hidden="true">→</span><span class="combat-damage-actor"></span></div><div class="combat-damage-value"><span class="combat-damage-label"></span><strong></strong></div><div class="combat-damage-health" hidden><span class="combat-damage-health-label"></span><span class="combat-damage-health-value"></span></div>';
    const actors = $$('.combat-damage-actor', article);
    actors[0].textContent = structured.attackerName;
    actors[1].textContent = structured.targetName;
    $('.combat-damage-label', article).textContent = libraryText('Damage', '伤害');
    $('.combat-damage-value strong', article).textContent = String(structured.damage);
    if (structured.health) {
      const health = $('.combat-damage-health', article);
      health.hidden = false;
      $('.combat-damage-health-label', health).textContent = libraryText('Health', '生命');
      $('.combat-damage-health-value', health).textContent = `${structured.health.before} → ${structured.health.after}`;
    }
    return article;
  }

  function makeCheckRevealItem(check) {
    const article = document.createElement('article');
    article.className = `turn-check-result outcome-${check.outcome}`;
    article.dataset.outcome = check.outcome;
    article.innerHTML = '<b></b><p class="turn-check-formula"></p><strong></strong>';
    $('b', article).textContent = libraryText('Check', '检定');
    const details = [];
    if (check.kind) details.push(String(check.kind));
    if (check.skillId) details.push(String(check.skillId));
    if (Object.hasOwn(check, 'difficulty') && check.difficulty !== null && check.difficulty !== undefined) details.push(`${libraryText('Difficulty', '难度')} ${check.difficulty}`);
    if (Object.hasOwn(check, 'roll') && check.roll !== null && check.roll !== undefined) details.push(`${libraryText('Roll', '掷骰')} ${check.roll}`);
    if (Object.hasOwn(check, 'total') && check.total !== null && check.total !== undefined) details.push(`${libraryText('Total', '总值')} ${check.total}`);
    const formula = $('.turn-check-formula', article);
    formula.textContent = details.join(' · ');
    formula.hidden = !details.length;
    $('strong', article).textContent = {
      success: libraryText('Success', '成功'),
      'critical-success': libraryText('Critical success', '大成功'),
      partial: libraryText('Partial success', '部分成功'),
      failure: libraryText('Failure', '失败'),
      'critical-failure': libraryText('Critical failure', '大失败')
    }[check.outcome] || check.outcome;
    return article;
  }

  function appendCheckReveal(turn, checkResults = []) {
    const checks = Array.isArray(checkResults)
      ? checkResults.filter(check => check && typeof check === 'object' && String(check.outcome || '').trim())
      : [];
    if (!checks.length) return null;
    const section = document.createElement('section');
    section.className = 'turn-check-reveal';
    section.dataset.turn = String(turn);
    const heading = document.createElement('div');
    heading.className = 'turn-check-reveal-heading';
    heading.textContent = `${formatTurn(turn)} · ${libraryText('Check', '检定')}`;
    const list = document.createElement('div');
    list.className = 'turn-check-reveal-list';
    list.replaceChildren(...checks.map(makeCheckRevealItem));
    section.append(heading, list);
    storyFeed.append(section);
    return section;
  }

  function makeLocationSettlementRecord(record) {
    const context = sessionRuntimeContext(activeSession);
    const contextualWorldMap = context.world?.worldMap || context.world?.map || {};
    const sessionWorldMap = activeSession.world?.worldMap || activeSession.world?.map || {};
    const worldMap = contextualWorldMap.locations?.length ? contextualWorldMap : sessionWorldMap;
    const storyLocations = context.storyStart?.locations?.length
      ? context.storyStart.locations
      : activeSession.storyStart?.locations || [];
    const locationId = record.locationId || record.after?.locationId;
    const areaId = record.areaId || record.after?.areaId;
    const mapLocation = (worldMap.locations || []).find(entry => entry.id === locationId) || null;
    const storyLocation = storyLocations.find(entry => entry.id === locationId) || null;
    const location = mapLocation || storyLocation
      ? {
          ...(mapLocation || {}),
          ...(storyLocation || {}),
          imageUrl: storyLocation?.imageUrl || storyLocation?.image || mapLocation?.imageUrl || mapLocation?.image || mapLocation?.art
        }
      : null;
    const area = (location?.areas || []).find(entry => entry.id === areaId) || null;
    const region = (worldMap.regions || []).find(entry => entry.id === location?.region || entry.name === location?.region) || null;
    const locationName = location?.name || locationId || '';
    const areaName = area?.name || '';
    const publicDescription = location?.summary
      || location?.basicInfo
      || location?.content?.publicSummary
      || location?.content?.public
      || area?.summary
      || area?.basicInfo
      || '';
    const imageUrl = remoteImageUrl(location?.imageUrl || location?.image || location?.art);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'turn-settlement-record travel location-settlement-record';
    button.dataset.locationId = locationId;
    if (areaId) button.dataset.areaId = areaId;
    button.innerHTML = '<span class="location-settlement-icon" aria-hidden="true"><svg><use href="#i-map"></use></svg></span><span class="location-settlement-copy"><b></b><strong></strong><p></p></span>';
    $('b', button).textContent = record.heading || libraryText('Location updated', '位置已更新');
    const placeName = document.createElement('span');
    referenceDisplayText(placeName, locationName, 'location', locationId);
    $('strong', button).append(placeName);
    if (areaName) {
      const separator = document.createElement('span'); separator.dataset.displayOriginal = ''; separator.textContent = ' — ';
      const areaLabel = document.createElement('span'); referenceDisplayText(areaLabel, areaName, 'area', areaId);
      $('strong', button).append(separator, areaLabel);
    }
    $('b', button).dataset.displayOriginal = '';
    referenceDisplayText($('p', button), publicDescription, 'location', locationId, 'summary');
    $('p', button).hidden = !publicDescription;
    if (imageUrl) {
      const image = document.createElement('img');
      image.className = 'location-settlement-image';
      image.alt = '';
      image.src = imageUrl;
      image.addEventListener('error', () => image.remove(), { once: true });
      button.prepend(image);
    }
    const isCurrentTarget = () => {
      const currentLocationId = uiSelectors.isV2(activeSession)
        ? activeSession.locationState.currentLocationId
        : activeSession.currentLocation?.id;
      const currentAreaId = uiSelectors.isV2(activeSession)
        ? activeSession.locationState.currentAreaId
        : activeSession.currentLocation?.areaId;
      return locationId === currentLocationId && (!areaId || areaId === currentAreaId);
    };
    const syncLabel = () => button.setAttribute('aria-label', isCurrentTarget()
      ? libraryText(`Open local scene for ${areaName || locationName}`, `打开${areaName || locationName}的本地场景`)
      : libraryText(`View historical details for ${areaName || locationName}`, `查看${areaName || locationName}的历史详情`));
    syncLabel();
    button.addEventListener('focus', syncLabel);
    button.addEventListener('click', event => {
      if (event.target.closest('[data-settlement-action]')) return;
      if (isCurrentTarget()) {
        setActiveMapMode('location', { render: false });
        openPanel('mapPanel', true);
        renderMapDetail(areaId || locationId);
        return;
      }
      const selected = area
        ? { ...area, mapKind: 'area', current: false }
        : { ...(location || { id: locationId, name: locationName, summary: publicDescription }), mapKind: 'location', current: false };
      openMapEntityDetail({
        mode: 'location',
        location: location || selected,
        nodes: location?.areas || [],
        exits: area?.exits || location?.exits || []
      }, selected, {
        readOnly: true,
        hierarchy: [region?.realm || location?.realm, region?.name || location?.region, locationName].filter(Boolean)
      });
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
          (['location', 'location-established', 'location-changed', 'location-update', 'location-confirmed', 'area-update'].includes(record.kind) && (record.locationId || record.after?.locationId))
          || structuredCombatDamage(record)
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
      location: 'travel', 'location-established': 'travel', 'location-changed': 'travel', 'location-update': 'travel', 'location-confirmed': 'travel', 'area-update': 'travel', combat: 'combat-log', item: 'travel', skill: 'system',
      level: 'system', xp: 'system', quest: 'system', 'quest-completed': 'system', world: 'travel'
    };
    settlementRecords.forEach(record => {
      if (record.kind === 'combat') {
        panel.append(makeCombatSettlementRecord(record));
      } else if (['location', 'location-established', 'location-changed', 'location-update', 'location-confirmed', 'area-update'].includes(record.kind) && (record.locationId || record.after?.locationId)) {
        panel.append(makeLocationSettlementRecord(record));
      } else if (record.kind === 'quest' && record.quest) {
        panel.append(createQuestPresentationCard(record.quest, { settlement: true }));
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
    const projectedVitals = character?.vitals;
    if (Number(projectedVitals?.max) > 0 && Number.isFinite(Number(projectedVitals?.current))) {
      return {
        current: Math.max(0, Number(projectedVitals.current)),
        max: Number(projectedVitals.max)
      };
    }
    const healthResources = (character?.resources || []).filter(resource => resource?.resourceRole === 'health');
    const health = healthResources.length === 1 ? healthResources[0] : null;
    const effectiveMax = character === activeSession?.player && globalThis.TextAdventureResourceAuthority
      ? globalThis.TextAdventureResourceAuthority.effectiveResourceMax(activeSession, activeSession.player.id, health)
      : Number(health?.max);
    return effectiveMax > 0 && Number.isFinite(Number(health?.current)) ? {
      current: Math.max(0, Number(health.current)),
      max: effectiveMax
    } : null;
  }

  function createResourceMeterRow(meter, { compact = false } = {}) {
    const row = document.createElement('div');
    row.className = 'resource-meter-row' + (compact ? ' scene-vitals-meter' : '') + (meter.unknown ? ' is-unknown' : '');
    if (meter.className) row.classList.add(`resource-${meter.className}`);
    row.tabIndex = 0;
    row.dataset.resourceName = meter.label;
    row.dataset.resourceId = String(meter.id || '').replace(/^resource:/, '');
    row.dataset.resourceIcon = 'unknown';
    row.innerHTML = '<span class="resource-meter-label"><span class="resource-meter-icon" data-display-original aria-hidden="true"></span><span class="resource-meter-name" data-display-kind="name"></span><b data-display-original></b></span><i><em></em></i><small class="resource-name-tooltip" data-display-kind="text" role="tooltip"></small>';
    applyResourceMeterIcon(row);
    const tooltip = $('.resource-name-tooltip', row);
    referenceDisplayText(tooltip, meter.description || '', 'resource', meter.id, 'description');
    tooltip.hidden = !meter.description;
    row.addEventListener('pointerenter', () => displayTranslationView?.refresh());
    row.addEventListener('focus', () => displayTranslationView?.refresh());
    $('.resource-meter-name', row).textContent = meter.unknown ? libraryText('Health unknown', '生命未知') : meter.label;
    $('b', row).textContent = meter.value;
    const track = $('i', row);
    const fill = $('em', row);
    track.className = meter.className;
    if (meter.unknown) {
      row.dataset.displayOriginal = '';
      row.setAttribute('aria-label', libraryText('Health unknown', '生命未知') + ' · —');
    } else {
      row.setAttribute('aria-label', `${meter.label} ${meter.value}`);
      row.setAttribute('role', 'progressbar');
      row.setAttribute('aria-valuemin', '0');
      row.setAttribute('aria-valuemax', '100');
      row.setAttribute('aria-valuenow', String(Math.round(meter.percent)));
      fill.style.width = meter.percent + '%';
      if (meter.color) fill.style.backgroundColor = meter.color;
    }
    return row;
  }

  function characterResourceKey(entry) {
    return `${String(entry?.id || '')} ${String(entry?.name || '')}`.toLocaleLowerCase('en');
  }

  function characterResourceColor(entry, percent) {
    const presentation = globalThis.TextAdventurePresentationResolver?.resourcePresentation(entry);
    if (presentation?.family === 'health') return getVitalColor(percent);
    return hasCharacterField(entry, 'color') ? String(entry.color) : (presentation?.color || '');
  }

  function characterResourceClass(entry) {
    return globalThis.TextAdventurePresentationResolver?.resourcePresentation(entry)?.family || 'custom-resource';
  }

  function createCharacterProgressionRow(progression) {
    const level = hasCharacterField(progression, 'level') ? String(progression.level) : '';
    const xp = Number(progression.xp);
    const nextLevelXp = Number(progression.nextLevelXp);
    if (!level || !Number.isFinite(xp) || !Number.isFinite(nextLevelXp) || nextLevelXp <= 0) return null;
    const percent = Math.max(0, Math.min(100, xp / nextLevelXp * 100));
    const row = document.createElement('div');
    row.className = 'character-progression-strip';
    row.innerHTML = '<div><span></span><b></b></div><i><em></em></i>';
    $('span', row).textContent = `${libraryText('Level', '等级')} ${level}`;
    $('b', row).textContent = `${progression.xp} / ${progression.nextLevelXp} ${libraryText('XP', '经验')}`;
    const track = $('i', row);
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', `${libraryText('Experience', '经验')} ${progression.xp} / ${progression.nextLevelXp}`);
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    track.setAttribute('aria-valuenow', String(Math.round(percent)));
    $('em', track).style.width = percent + '%';
    return row;
  }

  function activeCharacterHealthMeter(character, { allowUnknown = false } = {}) {
    const vitals = activeCharacterVitals(character);
    if (!vitals) {
      return allowUnknown ? {
        label: libraryText('Health', '生命'),
        value: '—',
        percent: 0,
        className: 'health',
        color: '',
        unknown: true
      } : null;
    }
    const percent = Math.max(0, Math.min(100, vitals.current / vitals.max * 100));
    return {
      label: libraryText('Health', '生命'),
      value: `${vitals.current} / ${vitals.max}`,
      percent,
      className: 'health',
      color: getVitalColor(percent),
      unknown: false
    };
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
      image.referrerPolicy = 'no-referrer';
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

  function characterThemeColor(character) {
    return characterThemeColors.get(uiSelectors.actorId(character)) || character?.color || stableCharacterColor(character);
  }

  function applyCharacterThemeColor(character, color) {
    if (!character || !color) return;
    const characterId = uiSelectors.actorId(character);
    characterThemeColors.set(characterId, color);
    $$('[data-character-id]').filter(node => node.dataset.characterId === characterId)
      .forEach(node => {
        node.style.setProperty('--character-color', color);
        node.style.setProperty('--character-text-color', `color-mix(in srgb, ${color} 58%, var(--paper))`);
      });
    if (activeProfileCharacterId === characterId) {
      $('#characterPanel').style.setProperty('--profile-color', color);
    }
  }

  function resolveCharacterThemeColor(character, portraitUrl) {
    const fallback = portraitUrl ? stableCharacterColor(character) : characterThemeColor(character);
    applyCharacterThemeColor(character, fallback);
    if (portraitUrl) void dominantPortraitColor(portraitUrl, fallback)
      .then(color => applyCharacterThemeColor(character, color));
    return fallback;
  }

  function createActiveSessionCharacterCard(character, { scene = false } = {}) {
    const characterId = uiSelectors.actorId(character);
    const portraitPresentation = characterPortraitPresentation(character);
    const portraitUrl = characterPortraitSource(character);
    const vitals = activeCharacterVitals(character);
    const healthMeter = activeCharacterHealthMeter(character, { allowUnknown: true });
    const interactionMode = scene && character?.interactionMode === 'reachable' ? 'reachable' : 'present';
    const interactionLabel = character?.partyPresence === 'away'
      ? libraryText('Away', '离队活动中')
      : interactionMode === 'reachable' ? libraryText('Nearby', '附近') : '';
    const percent = healthMeter?.unknown ? 0 : Math.round(healthMeter.percent);
    const healthColor = healthMeter?.color || '#43c97a';
    const mortality = uiSelectors.mortalityState(character);
    const mortalityLabel = mortality === 'dead'
      ? libraryText('Dead', '死亡')
      : mortality === 'dying' ? libraryText('Dying', '濒死') : '';
    const mortalityClass = mortality === 'dead'
      ? ' is-dead'
      : mortality === 'dying' ? ' is-dying' : '';
    const labels = globalThis.TextAdventurePresentationResolver?.actorLabels(character) || { full: String(character?.name || '').trim() || '•', compact: String(character?.name || '').trim() || '•' };
    const displayName = character.shortName || String(labels.full).match(/^([\p{Lu}][\p{L}\p{M}'’-]+) the [\p{Lu}][\p{L}\p{M}'’ -]+$/u)?.[1] || labels.compact;
    const themeColor = resolveCharacterThemeColor(character, portraitUrl);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'party-member' + (scene ? ' scene-npc-card' : '') + (interactionMode === 'reachable' ? ' is-reachable' : '') + (portraitUrl ? ' has-portrait' : '') + (healthMeter?.unknown ? ' is-health-unknown' : '') + mortalityClass;
    card.dataset.characterId = characterId;
    card.setAttribute('aria-pressed', String(activeProfileCharacterId === characterId && $('#characterPanel').classList.contains('is-open')));
    card.setAttribute('aria-label', [
      labels.full,
      character.archetypeName || character.role,
      interactionLabel,
      mortalityLabel,
      vitals
        ? libraryText('Health ', '生命 ') + vitals.current + ' / ' + vitals.max
        : libraryText('Health unknown', '生命未知') + ' · —'
    ].filter(Boolean).join(' · '));
    card.dataset.fullName = labels.full;
    card.style.setProperty('--character-color', themeColor);
    card.style.setProperty('--health-color', healthColor);
    card.style.setProperty('--portrait', portraitUrl ? 'url(' + JSON.stringify(portraitUrl) + ')' : 'none');
    card.style.setProperty('--portrait-focus', sessionRuntime.imageFocus(portraitPresentation.focus, '50% 35%'));
    card.innerHTML = '<span class="party-portrait"><b class="party-initial" data-portrait-initial></b></span><small class="party-member-name"></small><small class="party-status" aria-hidden="true"></small><em class="party-health"><b></b></em>';
    renderPortraitPresentation($('.party-portrait', card), {
      source: portraitUrl,
      initial: portraitInitial(displayName),
      focus: portraitPresentation.focus,
      alt: labels.full
    });
    referenceDisplayText($('.party-member-name', card), displayName, 'actor', characterId);
    $('.party-member-name', card).setAttribute('data-no-original-tooltip', '');
    const showPreview = () => showCharacterHoverCard(card, character);
    card.addEventListener('pointerenter', showPreview);
    card.addEventListener('focus', showPreview);
    card.addEventListener('pointerleave', hideCharacterHoverCard);
    card.addEventListener('blur', hideCharacterHoverCard);
    card.addEventListener('keydown', event => { if (event.key === 'Escape') hideCharacterHoverCard(); });
    queueMicrotask(() => refreshCharacterCardTitles(true));
    const statusMarker = $('.party-status', card);
    statusMarker.textContent = mortalityLabel;
    statusMarker.hidden = !mortalityLabel;
    statusMarker.classList.toggle('is-dead', mortality === 'dead');
    statusMarker.classList.toggle('is-dying', mortality === 'dying');
    const health = $('.party-health', card);
    health.setAttribute('aria-label', healthMeter?.unknown
      ? libraryText('Health unknown', '生命未知')
      : libraryText('Health ', '生命 ') + healthMeter.value);
    if (healthMeter?.unknown) {
      health.classList.add('is-unknown');
    } else {
      health.setAttribute('role', 'progressbar');
      health.setAttribute('aria-valuemin', '0');
      health.setAttribute('aria-valuemax', '100');
      health.setAttribute('aria-valuenow', String(percent));
      $('b', health).style.width = percent + '%';
      $('b', health).style.backgroundColor = healthColor;
    }
    card.addEventListener('click', event => {
      event.stopPropagation();
      hideCharacterHoverCard();
      openCharacterProfile(characterId);
    });
    return card;
  }

  function refreshCharacterCardTitles(enqueue = false) {
    const enabled = displayTranslationEnabled();
    const scope = displayWorldScope();
    for (const card of $$('#partyRailList [data-full-name], #sceneCast [data-full-name]')) {
      const source = card.dataset.fullName;
      const translated = enabled && displayTranslationService && scope
        ? displayTranslationService[enqueue ? 'lookup' : 'peek']({ scope, source, kind: 'name', language: activeReadingLanguage(), priority: 0 })
        : source;
      card.removeAttribute('title');
      const label = $('.party-member-name', card);
      if (label) label.removeAttribute('title');
      const preview = $('#characterHoverCard');
      if (preview?.dataset.characterId === card.dataset.characterId) $('strong', preview).textContent = translated || source;
    }
  }

  function hideCharacterHoverCard() {
    const preview = $('#characterHoverCard');
    if (preview) preview.hidden = true;
  }

  function refreshProfileName() {
    const node = $('#profileName');
    if (!node?.dataset.fullName) return;
    const full = node.dataset.fullName;
    const short = node.dataset.shortName;
    const enabled = displayTranslationEnabled() && displayTranslationService;
    const translate = source => enabled ? displayTranslationService.peek({ scope: displayWorldScope(), source, kind: 'name', language: activeReadingLanguage() }) || source : source;
    const text = translate(full);
    const name = translate(short);
    const index = name && name !== text ? text.indexOf(name) : -1;
    node.replaceChildren();
    const pieces = index >= 0 ? [text.slice(0, index), name, text.slice(index + name.length)] : [text];
    for (const piece of pieces.filter(Boolean)) {
      const span = document.createElement('span');
      span.textContent = piece;
      node.append(span);
    }
  }

  function showCharacterHoverCard(card, character) {
    let preview = $('#characterHoverCard');
    if (!preview) {
      preview = document.createElement('aside');
      preview.id = 'characterHoverCard';
      preview.setAttribute('role', 'tooltip');
      document.body.append(preview);
      window.addEventListener('scroll', hideCharacterHoverCard, true);
      window.addEventListener('resize', hideCharacterHoverCard);
    }
    preview.replaceChildren();
    preview.dataset.characterId = uiSelectors.actorId(character);
    const name = document.createElement('strong');
    referenceDisplayText(name, character.name, 'actor', uiSelectors.actorId(character));
    const role = document.createElement('span');
    role.className = 'character-hover-role';
    role.dataset.displayKind = 'name';
    role.textContent = character.role || character.archetypeName || character.archetype || '';
    preview.append(name, role);
    const meter = activeCharacterHealthMeter(character, { allowUnknown: true });
    if (meter) preview.append(createResourceMeterRow(meter, { compact: true }));
    preview.hidden = false;
    card.setAttribute('aria-describedby', preview.id);
    const bounds = card.getBoundingClientRect();
    const size = preview.getBoundingClientRect();
    preview.style.left = Math.max(8, Math.min(innerWidth - size.width - 8, bounds.right + 10)) + 'px';
    preview.style.top = Math.max(8, Math.min(innerHeight - size.height - 8, bounds.top)) + 'px';
    refreshCharacterCardTitles(true);
    displayTranslationView?.refresh();
  }

  function renderActiveSessionParty() {
    const rail = $('.party-rail', storyStage);
    const root = $('#partyRailList');
    if (!rail || !root) return;
    const player = activeSession?.player;
    const members = activeSession ? uiSelectors.partyMembers(activeSession) : [];
    root.replaceChildren(...(player ? [createActiveSessionCharacterCard(player), ...members.map(member => createActiveSessionCharacterCard(member))] : []));
    rail.hidden = !player;
  }

  function renderSceneCast() {
    const root = $('#sceneCast');
    if (!root || !activeSession || document.body.dataset.runtime !== 'world') return;
      const sceneCharacters = uiSelectors.sceneCharacters(activeSession);
      activeSceneCastIds = sceneCharacters.map(uiSelectors.actorId);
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
  }
  function openQuickSheet(kind, characterId = PLAYER_ID, { focus = true } = {}) {
    const normalized = kind === 'items' || kind === 'gear' ? 'items' : kind === 'abilities' ? 'abilities' : 'skills';
    if (activeSession && document.body.dataset.runtime === 'world') {
      const profile = uiSelectors.findCharacter(activeSession, characterId) || uiSelectors.player(activeSession);
      if (!profile) return;
      const entries = normalized === 'items'
        ? (profile.inventory || profile.items || [])
        : normalized === 'abilities'
          ? (profile.abilities || [])
          : (profile.skills || []);
      const isItems = normalized === 'items';
      const isAbilities = normalized === 'abilities';
      $('#quickSheetKicker').textContent = profile.name + ' · ' + (isItems
        ? t('ui.carriedItems', '携带物')
        : isAbilities
          ? t('ui.currentAbilities', '当前能力')
          : t('ui.currentSkills', '当前技能'));
      $('#quickSheetTitle').textContent = isItems ? t('ui.items', '物品') : isAbilities ? t('ui.abilities', '能力') : t('ui.skills', '技能');
      const intro = isItems
        ? t('ui.itemSheetCopy', '名称、数量、品质与使用入口直接来自当前会话。')
        : isAbilities
          ? t('ui.abilitySheetCopy', '名称、等级与使用入口直接来自当前会话。')
          : t('ui.skillSheetCopy', '名称、类别、等级与使用入口直接来自当前会话。');
      $('#quickSheetBody').innerHTML = '<p class="sheet-intro"></p><div class="game-entry-list"></div>';
      $('.sheet-intro', quickSheet).textContent = intro;
      $('.game-entry-list', quickSheet).replaceChildren(...entries.map(entry => normalized === 'items'
        ? createInventoryItemEntry(entry)
        : normalized === 'abilities'
          ? createAbilityEntry(entry)
          : createSkillEntry(entry)));
      if (!entries.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = isItems
          ? libraryText('No carried items.', '当前没有携带物品。')
          : isAbilities
            ? libraryText('No available abilities.', '当前没有可用能力。')
            : libraryText('No available skills.', '当前没有可用技能。');
        $('.game-entry-list', quickSheet).append(empty);
      }
      quickSheet.dataset.kind = normalized;
      quickSheet.dataset.characterId = uiSelectors.actorId(profile);
      quickSheet.hidden = false;
      document.body.classList.add('sheet-open');
      if (focus) $('.close-sheet', quickSheet)?.focus({ preventScroll: true });
      return;
    }
  }
  function closeQuickSheet() { quickSheet.hidden = true; document.body.classList.remove('sheet-open'); }
  function closeDetailSheet() {
    const surface = detailSheet?.dataset.surface;
    detailSheet.hidden = true;
    document.body.classList.remove('detail-open');
    if (surface === 'quest') {
      delete detailSheet.dataset.surface;
      questDetailQuestId = '';
      questDetailDeclineConfirming = false;
    }
    if (surface === 'narrative-record' || surface === 'map') delete detailSheet.dataset.surface;
  }

  function syncCharacterTabAvailability(characterId) {
    const playerProfile = uiSelectors.actorId(uiSelectors.player(activeSession)) === characterId;
    $('#characterPanel').classList.toggle('is-limited-profile', !playerProfile);
    $('[data-tabs="character"]').hidden = !playerProfile;
    $$('[data-tabs="character"] button').forEach(button => {
      const disabled = !playerProfile;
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

  function hasCharacterField(value, key) {
    return Boolean(value && typeof value === 'object' && Object.hasOwn(value, key) && value[key] !== undefined && value[key] !== null);
  }

  function characterFieldValue(value) {
    return typeof value === 'number' && value > 0 ? `+${value}` : String(value);
  }

  function canonicalItemModifierProjection(stack, player = activeSession?.player) {
    const modifiers = window.TextAdventureRuleResolver?.canonicalItemModifiers?.(stack, player) || [];
    const targets = new Map([
      ...(Array.isArray(player?.attributes) ? player.attributes : []),
      ...(Array.isArray(player?.skills) ? player.skills : []),
      ...(Array.isArray(player?.resources) ? player.resources : [])
    ].map(entry => [String(entry?.id || '').trim(), entry]).filter(([id]) => id));
    return modifiers.flatMap(modifier => {
      const value = Number(modifier?.value);
      if (!Number.isFinite(value)) return [];
      if (modifier.kind === 'stat') {
        const displayName = {
          armor: libraryText('Armor', '护甲'),
          damage: libraryText('Damage', '伤害')
        }[modifier.stat];
        return displayName ? [{ canonical: true, displayName, value }] : [];
      }
      if (!['attribute', 'skill', 'resource'].includes(modifier?.kind)) return [];
      const target = targets.get(String(modifier.targetId || '').trim());
      if (!target) return [];
      const displayName = String(target.name || '').trim() || titleCaseDisplayName(modifier.targetId);
      return displayName ? [{ canonical: true, displayName, value }] : [];
    });
  }

  function simpleEffectLabels(effects) {
    if (!Array.isArray(effects)) return [];
    return effects.flatMap(effect => {
      if (typeof effect === 'string' && effect.trim()) return [effect.trim()];
      if (!effect || typeof effect !== 'object' || Array.isArray(effect)) return [];
      if (effect.canonical === true && effect.displayName) return [`${effect.displayName} ${characterFieldValue(effect.value)}`];
      const name = String(effect.name || effect.target || effect.label || '').trim();
      if (!name) return [];
      const suffix = hasCharacterField(effect, 'modifier')
        ? ` ${characterFieldValue(effect.modifier)}`
        : hasCharacterField(effect, 'value') && typeof effect.value !== 'object'
          ? ` ${characterFieldValue(effect.value)}`
          : '';
      return [name + suffix];
    });
  }

  function createCharacterEntry(entry, { fields = [], summaryFields = fields, detailFields = fields, effects = [], description = '', action = null, color = '' } = {}) {
    const item = document.createElement('details');
    item.className = 'game-entry session-rules-entry authoritative-entry';
    item.innerHTML = '<summary><span class="game-entry-icon"></span><span class="game-entry-copy"><strong></strong><small></small></span><svg><use href="#i-chevron"></use></svg></summary><div class="game-entry-detail"><p></p><div class="character-field-list"></div><div class="trait-effect-list"></div><div class="game-entry-actions"></div></div>';
    const name = String(entry?.name || '').trim();
    $('.game-entry-icon', item).textContent = name.slice(0, 1).toLocaleUpperCase() || '•';
    $('.game-entry-copy strong', item).textContent = name;
    const summary = summaryFields.slice(0, 2).map(field => `${field.label} ${field.value}`).join(' · ');
    const summaryNode = $('.game-entry-copy small', item);
    summaryNode.innerHTML = summaryFields.slice(0, 2).map(field => '<span data-display-original>' + escapeLibraryHtml(field.label) + ' </span><span>' + escapeLibraryHtml(field.value) + '</span>').join('<span data-display-original> · </span>');
    summaryNode.hidden = !summary;
    if (color) item.style.setProperty('--entry-color', color);
    const detail = $('.game-entry-detail', item);
    const descriptionNode = $('p', detail);
    descriptionNode.textContent = description;
    descriptionNode.hidden = !description;
    const fieldList = $('.character-field-list', detail);
    detailFields.forEach(field => {
      const node = document.createElement('span');
      node.innerHTML = '<small data-display-original></small><b></b>';
      $('small', node).textContent = `${field.label} `;
      $('b', node).textContent = field.value;
      fieldList.append(node);
    });
    fieldList.hidden = !fieldList.childElementCount;
    const effectList = $('.trait-effect-list', detail);
    effects.forEach(effect => {
      const chip = document.createElement('span');
      chip.innerHTML = effectLabelMarkup(effect);
      effectList.append(chip);
    });
    effectList.hidden = !effectList.childElementCount;
    appendCharacterAction($('.game-entry-actions', detail), action);
    if (!description && !detailFields.length && !effects.length && !action) detail.hidden = true;
    return item;
  }

  function appendCharacterAction(target, action) {
    if (!action) return null;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'game-entry-use';
    button.dataset.displayOriginal = '';
    button.textContent = action.label;
    button.disabled = storyBusy;
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if (!storyBusy) action.run();
    });
    target.append(button);
    return button;
  }

  function characterUseAction(entry) {
    const name = String(entry?.name || '').trim();
    if (!name) return null;
    return {
      label: libraryText('Use', '使用'),
      run: () => {
        actionInput.value = `${libraryText('Use', '使用')} ${name}`;
        actionInput.dispatchEvent(new Event('input'));
        actionInput.focus();
      }
    };
  }

  function effectLabelMarkup(label) {
    const match = String(label).match(/^(.*?)\s+([+-]?\d+(?:\.\d+)?(?:\s*%|\s*\/\s*\d+(?:\.\d+)?)?)$/u);
    return match ? '<span data-display-kind="name">' + escapeLibraryHtml(match[1]) + '</span><span data-display-original> ' + escapeLibraryHtml(match[2]) + '</span>' : escapeLibraryHtml(label);
  }

  function appendEffectChips(root, effects) {
    const labels = simpleEffectLabels(effects);
    labels.forEach((label, index) => {
      const chip = document.createElement('span');
      chip.innerHTML = effectLabelMarkup(label);
      const effect = Array.isArray(effects) ? effects[index] : null;
      const value = effect && typeof effect === 'object' && !Array.isArray(effect)
        ? effect.modifier ?? effect.value
        : null;
      chip.classList.add(Number(value) < 0 ? 'is-negative' : 'is-positive');
      root.append(chip);
    });
    root.hidden = !labels.length;
    return root;
  }

  function appendCharacterDetailFields(root, fields) {
    fields.forEach(field => {
      const node = document.createElement('span');
      node.innerHTML = '<small data-display-original></small><b></b>';
      $('small', node).textContent = `${field.label} `;
      $('b', node).textContent = field.value;
      root.append(node);
    });
    root.hidden = !root.childElementCount;
  }

  function appendCharacterSection(root, title, nodes, emptyLabel) {
    const section = document.createElement('section');
    section.className = 'session-rules-section';
    const heading = document.createElement('h4');
    heading.dataset.displayOriginal = '';
    heading.textContent = title;
    heading.hidden = !title;
    const list = document.createElement('div');
    list.className = 'game-entry-list';
    list.replaceChildren(...nodes);
    section.append(heading, list);
    root.append(section);
    if (!nodes.length) renderSessionRulesEmpty(list, emptyLabel);
    return section;
  }

  function renderSessionRulesEmpty(root, label) {
    const empty = document.createElement('div');
    empty.className = 'empty-state session-rules-empty';
    empty.dataset.displayOriginal = '';
    empty.textContent = label;
    root.append(empty);
  }

  function ruleFields(entry, definitions) {
    return definitions.flatMap(([key, label]) => hasCharacterField(entry, key)
      ? [{ key, label, value: key === 'modifier' ? characterFieldValue(entry[key]) : String(entry[key]) }]
      : []);
  }

  function titleCaseDisplayName(value) {
    return String(value || '').trim().replace(/(^|[\s/_-])([a-z])/gi, (_, separator, letter) => separator + letter.toLocaleUpperCase('en'));
  }

  function createCompactFacts(fields) {
    return fields.map(field => {
      const node = document.createElement('div');
      node.innerHTML = '<span data-display-original></span><b></b>';
      $('span', node).textContent = field.label;
      $('b', node).textContent = field.key === 'gender' ? localizedGender(field.value) : field.value;
      return node;
    });
  }

  function appendCompactSection(root, title, className, nodes) {
    if (!nodes.length) return null;
    const section = document.createElement('section');
    section.className = `character-summary-section ${className}`;
    const heading = document.createElement('h4');
    heading.dataset.displayOriginal = '';
    heading.textContent = title;
    const content = document.createElement('div');
    content.className = className + '-content';
    content.replaceChildren(...nodes);
    section.append(heading, content);
    root.append(section);
    return content;
  }

  function renderPlayerStats(root, player) {
    root.classList.add('character-stats-page');
    const progression = player.progression && typeof player.progression === 'object' && !Array.isArray(player.progression)
      ? player.progression
      : null;
    const progressionNode = progression ? createCharacterProgressionRow(progression) : null;
    if (progressionNode) root.append(progressionNode);
    const resources = Array.isArray(player.resources) ? player.resources : [];
    const resourceNodes = resources.flatMap(entry => {
      const hasCurrent = hasCharacterField(entry, 'current');
      const hasMax = hasCharacterField(entry, 'max');
      if (!hasCurrent && !hasMax) return [];
      const current = Number(entry.current);
      const max = hasMax && globalThis.TextAdventureResourceAuthority
        ? globalThis.TextAdventureResourceAuthority.effectiveResourceMax(activeSession, player.id, entry)
        : Number(entry.max);
      if (hasCurrent && hasMax && Number.isFinite(current) && Number.isFinite(max) && max > 0) {
        return [createResourceMeterRow({
          id: entry.id,
          label: entry.name,
          description: sessionRuntimeContext(activeSession)?.world?.resourceDescriptions?.[String(entry.id || '').replace(/^resource:/, '')] || entry.description || '',
          value: `${entry.current} / ${max}${hasCharacterField(entry, 'min') ? ` · ${libraryText('Min', '下限')} ${entry.min}` : ''}`,
          percent: Math.max(0, Math.min(100, current / max * 100)),
          className: characterResourceClass(entry),
          color: characterResourceColor(entry, Math.max(0, Math.min(100, current / max * 100)))
        })];
      }
      const node = document.createElement('div');
      node.className = 'overview-resource-value';
      node.innerHTML = '<span data-display-kind="name"></span><b data-display-original></b>';
      $('span', node).textContent = entry.name;
      $('b', node).textContent = hasCurrent && hasMax
        ? `${entry.current} / ${max}`
        : hasCurrent
          ? `${libraryText('Current', '当前')} ${entry.current}`
          : `${libraryText('Maximum', '上限')} ${max}`;
      return [node];
    });
    const resourceHost = $('#profileResourceSummary');
    if (resourceHost) {
      resourceHost.replaceChildren(...resourceNodes);
      resourceHost.hidden = !resourceNodes.length;
      resourceHost.setAttribute('aria-label', libraryText('Resources', '资源'));
    }
    if (resourceNodes.length) {
      const resourceSummary = document.createElement('span');
      resourceSummary.className = 'sr-only character-resource-a11y';
      resourceSummary.innerHTML = resourceNodes.map(node => '<span data-display-kind="name">' + escapeLibraryHtml(node.dataset.resourceName || $('span', node).textContent) + '</span><span data-display-original> ' + escapeLibraryHtml($('b', node).textContent) + '</span>').join('<span data-display-original> · </span>');
      root.append(resourceSummary);
    }

    const attributes = Array.isArray(player.attributes) ? player.attributes : [];
    const attributeNodes = attributes.flatMap(entry => {
      if (!hasCharacterField(entry, 'value')) return [];
      const node = document.createElement('div');
      node.innerHTML = '<span data-display-kind="name"></span><b data-display-original></b>';
      $('span', node).textContent = entry.name;
      $('b', node).textContent = String(entry.value);
      return [node];
    });
    appendCompactSection(root, libraryText('Attributes', '属性'), 'character-attribute-summary', attributeNodes);

    const statuses = Array.isArray(player.statuses) ? player.statuses : [];
    const statusNodes = statuses.map(entry => {
      const node = document.createElement('span');
      const details = ruleFields(entry, [
        ['stacks', libraryText('Stacks', '层数')],
        ['expiresAtTurn', libraryText('Expires at turn', '到期回合')],
        ['source', libraryText('Source', '来源')]
      ]).map(field => `${field.label} ${field.value}`);
      node.innerHTML = '<span data-display-kind="name">' + escapeLibraryHtml(entry.name || '') + '</span><span data-display-original>' + escapeLibraryHtml(details.length ? ' · ' + details.join(' · ') : '') + '</span>';
      if (hasCharacterField(entry, 'description')) node.title = String(entry.description);
      return node;
    });
    appendCompactSection(root, libraryText('Statuses', '状态'), 'character-status-summary', statusNodes);
    if (hasCharacterField(player, 'background') && String(player.background).trim()) {
      const paragraph = document.createElement('p');
      paragraph.textContent = player.background;
      appendCompactSection(root, libraryText('Known information', '已知信息'), 'character-background-summary', [paragraph]);
    }
  }

  function createSkillEntry(entry) {
    const node = document.createElement('details');
    node.className = 'game-entry session-rules-entry authoritative-entry character-skill-entry';
    node.innerHTML = '<summary><span class="game-entry-copy"><span class="skill-title-row"><strong></strong><b class="skill-modifier"></b></span><small class="skill-level"></small><span class="skill-progress-row"><span></span><i><em></em></i></span></span><svg><use href="#i-chevron"></use></svg></summary><div class="game-entry-detail"><p></p><div class="character-field-list"></div><div class="trait-effect-list"></div><div class="skill-entry-actions"></div></div>';
    $('.game-entry-copy strong', node).textContent = titleCaseDisplayName(entry?.name);
    const modifierNode = $('.skill-modifier', node);
    if (hasCharacterField(entry, 'modifier')) {
      const modifier = Number(entry.modifier);
      modifierNode.textContent = Number.isFinite(modifier) ? `(${modifier >= 0 ? '+' : ''}${modifier})` : `(${entry.modifier})`;
      modifierNode.classList.toggle('is-negative', Number.isFinite(modifier) && modifier < 0);
    }
    modifierNode.hidden = !modifierNode.textContent;
    const levelNode = $('.skill-level', node);
    if (hasCharacterField(entry, 'level')) levelNode.textContent = `${libraryText('Level', '等级')} ${entry.level}`;
    levelNode.hidden = !levelNode.textContent;
    const xpRow = $('.skill-progress-row', node);
    const hasProgress = hasCharacterField(entry, 'xp') && hasCharacterField(entry, 'nextLevelXp') && Number(entry.nextLevelXp) > 0;
    xpRow.hidden = !hasProgress;
    if (hasProgress) {
      const xp = Number(entry.xp);
      const nextXp = Number(entry.nextLevelXp);
      const percent = Number.isFinite(xp) && Number.isFinite(nextXp) ? Math.max(0, Math.min(100, xp / nextXp * 100)) : 0;
      $('span', xpRow).textContent = `${entry.xp} / ${entry.nextLevelXp} XP`;
      $('i', xpRow).setAttribute('role', 'progressbar');
      $('i', xpRow).setAttribute('aria-label', `${libraryText('Experience', '经验')} ${entry.xp} / ${entry.nextLevelXp}`);
      $('i', xpRow).setAttribute('aria-valuemin', '0');
      $('i', xpRow).setAttribute('aria-valuemax', '100');
      $('i', xpRow).setAttribute('aria-valuenow', String(Math.round(percent)));
      $('em', xpRow).style.width = percent + '%';
    }
    const detail = $('.game-entry-detail', node);
    const descriptionNode = $('p', detail);
    const description = hasCharacterField(entry, 'description') ? String(entry.description) : '';
    descriptionNode.textContent = description;
    descriptionNode.hidden = !description;
    appendCharacterDetailFields($('.character-field-list', detail), ruleFields(entry, [
      ['attribute', libraryText('Attribute', '关联属性')]
    ]));
    appendEffectChips($('.trait-effect-list', detail), entry.effects);
    appendCharacterAction($('.skill-entry-actions', detail), characterUseAction(entry));
    if (!description && !$('.character-field-list', detail).childElementCount && !$('.trait-effect-list', detail).childElementCount && !$('.skill-entry-actions', detail).childElementCount) detail.hidden = true;
    return node;
  }

  function createTraitEntry(entry) {
    const node = document.createElement('details');
    node.className = 'game-entry session-rules-entry authoritative-entry character-trait-entry';
    node.innerHTML = '<summary><span class="game-entry-copy"><span class="trait-title-row"><strong></strong><small class="trait-category"></small></span><span class="trait-effect-list"></span></span><svg><use href="#i-chevron"></use></svg></summary><div class="game-entry-detail"><p></p></div>';
    referenceDisplayText($('.game-entry-copy strong', node), String(entry?.name || '').trim(), 'trait', entry?.templateId || entry?.id);
    const category = hasCharacterField(entry, 'category') ? String(entry.category) : '';
    const categoryNode = $('.trait-category', node);
    referenceDisplayText(categoryNode, category, 'category', entry?.categoryId || category);
    categoryNode.hidden = !category;
    const effectsNode = $('.trait-effect-list', node);
    appendEffectChips(effectsNode, entry.effects);
    const description = hasCharacterField(entry, 'description') ? String(entry.description) : '';
    const descriptionNode = $('.game-entry-detail p', node);
    referenceDisplayText(descriptionNode, description, 'trait', entry?.templateId || entry?.id, 'description');
    descriptionNode.hidden = !description;
    node.dataset.traitCategory = category;
    if (!description) $('.game-entry-detail', node).hidden = true;
    return node;
  }

  const ABILITY_POWER_ROMAN_TIERS = Object.freeze({
    I: 1,
    II: 2,
    III: 3,
    IV: 4,
    V: 5,
    VI: 6,
    VII: 7,
    VIII: 8,
    IX: 9,
    X: 10,
    XI: 11,
    XII: 12
  });

  function abilityExplicitPowerTier(entry) {
    if (!hasCharacterField(entry, 'power')) return null;
    if (typeof entry.power === 'number') {
      return Number.isInteger(entry.power) && entry.power >= 1 ? entry.power : null;
    }
    if (typeof entry.power !== 'string') return null;
    const power = entry.power.trim();
    if (/^\d+$/.test(power)) {
      const numericPower = Number(power);
      return Number.isInteger(numericPower) && numericPower >= 1 ? numericPower : null;
    }
    return ABILITY_POWER_ROMAN_TIERS[power] || null;
  }

  function abilityPowerTier(entry) {
    const explicitTier = abilityExplicitPowerTier(entry);
    if (explicitTier !== null) return explicitTier;
    if (!hasCharacterField(entry, 'bonus')) return null;
    const bonus = Number(entry.bonus);
    if (!Number.isFinite(bonus)) return null;
    return Math.max(1, Math.ceil(bonus / 5));
  }

  function abilityTierPresentationClass(tier) {
    if (!Number.isInteger(tier) || tier < 1) return '';
    return tier >= 7 ? 'ability-tier-rainbow' : `ability-tier-${tier}`;
  }

  function createAbilityEntry(entry) {
    const powerTier = abilityPowerTier(entry);
    const fields = ruleFields(entry, [['level', libraryText('Level', '等级')], ['cost', libraryText('Cost', '消耗')], ['uses', libraryText('Uses', '次数')], ['damage', libraryText('Damage', '伤害')]]);
    const summaryFields = ruleFields(entry, [['cooldown', libraryText('Cooldown', '冷却')]]);
    if (hasCharacterField(entry, 'cooldown')) {
      const cooldownState = window.TextAdventureAbilityCooldown.abilityCooldownState(entry, (activeSession?.turn || 0) + 1);
      summaryFields.push({
        label: libraryText('Status', '状态'),
        value: cooldownState.ready ? libraryText('Ready', '可用')
          : libraryText(`Ready in ${cooldownState.remaining} turns`, `还需 ${cooldownState.remaining} 回合`)
      });
    }
    const node = createCharacterEntry(entry, { fields, summaryFields, detailFields: fields, effects: simpleEffectLabels(entry.effects), description: hasCharacterField(entry, 'description') ? String(entry.description) : '', action: characterUseAction(entry) });
    node.classList.add('character-ability-entry');
    const title = $('.game-entry-copy strong', node);
    const cooldown = $('.game-entry-copy small', node);
    const summary = $('summary', node);
    const chevron = $('summary > svg', node);
    cooldown.classList.add('ability-cooldown');
    summary.insertBefore(cooldown, chevron);
    if (powerTier !== null) {
      node.dataset.abilityTier = String(powerTier);
      title.dataset.abilityTier = String(powerTier);
      title.title = libraryText(`Ability power tier ${powerTier}`, `威力层级 ${powerTier}`);
      const presentationClass = abilityTierPresentationClass(powerTier);
      if (presentationClass) title.classList.add(presentationClass);
    }
    return node;
  }

  function renderRuleCollection(root, title, entries, kind, emptyLabel) {
    const renderer = kind === 'skill' ? createSkillEntry : kind === 'trait' ? createTraitEntry : createAbilityEntry;
    const groups = new Map();
    if (kind === 'skill') entries.forEach(entry => { const key = String(entry.attribute || entry.category || libraryText('Other', '其他')); groups.set(key, [...(groups.get(key) || []), entry]); });
    else groups.set(title, entries);
    for (const [group, groupedEntries] of groups) appendCharacterSection(root, kind === 'skill' ? group : title, groupedEntries.map(renderer), emptyLabel);
    if (!entries.length) appendCharacterSection(root, title, [], emptyLabel);
  }

  function publicInventoryData(stack) {
    const data = stack?.data && typeof stack.data === 'object' && !Array.isArray(stack.data) ? stack.data : {};
    const variants = Array.isArray(data.legacyVariants) ? data.legacyVariants.filter(value => value && typeof value === 'object' && !Array.isArray(value)) : [];
    const result = {};
    for (const key of ['description', 'category', 'level', 'rank', 'quality', 'rarity', 'qualityColor', 'effects', 'bonuses', 'armor', 'damage', 'slot']) {
      const values = [
        ...(hasCharacterField(data, key) ? [data[key]] : []),
        ...variants.filter(variant => hasCharacterField(variant, key)).map(variant => variant[key])
      ];
      if (values.length && new Set(values.map(value => JSON.stringify(value))).size === 1) result[key] = values[0];
    }
    return result;
  }

  function visibleInventorySource(source) {
    if (typeof source === 'string') return source;
    if (!source || typeof source !== 'object' || Array.isArray(source)) return '';
    return String(source.name || source.label || '').trim();
  }

  function equipmentAction(stack, equipped, targetSlot = null) {
    return {
      label: equipped ? libraryText('Unequip', '卸下') : libraryText('Equip', '装备'),
      run: () => {
        try {
          const itemData = publicInventoryData(stack);
          const itemSlot = hasCharacterField(itemData, 'slot') ? String(itemData.slot).trim() || null : null;
          const timestamp = Date.now();
          const target = targetSlot || itemSlot;
          const ops = [{ opId: `equipment.${equipped ? 'unequip' : 'equip'}:${stack.stackId}:${timestamp}`, kind: equipped ? 'equipment.unequip' : 'equipment.equip', source: 'rule', reason: equipped ? 'Player unequipped an item.' : 'Player equipped an item.', evidenceRefs: [], stackId: stack.stackId, ...(equipped ? {} : { slotId: target, equippedAt: new Date().toISOString() }) }];
          commitSessionStateOps(ops, 'equipment');
          renderCharacterTab('inventory');
        } catch (error) {
          toast(libraryText('Unable to update equipment', '无法更新装备'), error.message);
        }
      }
    };
  }

  function createInventoryLikeEntry(stack, { equipment = null, equippedPage = false, actionEnabled = true, targetSlot = null } = {}) {
    const data = publicInventoryData(stack);
    const equipped = Boolean(equipment) || equippedPage;
    const category = hasCharacterField(data, 'category') ? String(data.category) : libraryText('Item', '物品');
    const node = document.createElement('details');
    node.className = `game-entry session-rules-entry authoritative-entry ${equippedPage ? 'character-equipped-entry' : 'character-inventory-entry'}`;
    node.innerHTML = '<summary><span class="game-entry-copy"><span class="item-title-row"><strong></strong><span class="item-summary-side"><small class="item-summary-meta"></small><small class="item-equipment-label"></small></span></span><span class="item-effect-list trait-effect-list"></span></span><svg><use href="#i-chevron"></use></svg></summary><div class="game-entry-detail"><p></p><div class="character-field-list"></div><div class="game-entry-actions"></div></div>';
    $('.game-entry-copy strong', node).textContent = String(stack?.name || '').trim();
    $('.item-summary-meta', node).innerHTML = '<span data-display-kind="name">' + escapeLibraryHtml(category) + '</span><span data-display-original> ×' + escapeLibraryHtml(stack.quantity) + '</span>';
    const equipmentLabel = $('.item-equipment-label', node);
    if (equipment) {
      equipmentLabel.innerHTML = '<span data-display-original>' + escapeLibraryHtml(libraryText('Equipped', '已装备')) + ' · </span><span data-display-kind="name">' + escapeLibraryHtml(category) + '</span>';
      equipmentLabel.classList.add('is-equipped');
    }
    equipmentLabel.hidden = equippedPage || !equipment;
    const fields = [
        ...(hasCharacterField(data, 'level') ? [{ label: libraryText('Level', '等级'), value: String(data.level) }] : []),
        ...(hasCharacterField(data, 'rank') ? [{ label: libraryText('Rank', '阶级'), value: String(data.rank) }] : []),
        ...(hasCharacterField(data, 'quality') ? [{ label: libraryText('Quality', '品质'), value: String(data.quality) }] : []),
        ...(hasCharacterField(data, 'rarity') ? [{ label: libraryText('Rarity', '稀有度'), value: String(data.rarity) }] : []),
        ...(hasCharacterField(data, 'armor') ? [{ label: libraryText('Armor', '护甲'), value: String(data.armor) }] : []),
        ...(hasCharacterField(data, 'damage') ? [{ label: libraryText('Damage', '伤害'), value: String(data.damage) }] : [])
      ];
    const detail = $('.game-entry-detail', node);
    const description = hasCharacterField(data, 'description') ? String(data.description) : '';
    $('p', detail).textContent = description;
    $('p', detail).hidden = !description;
    appendCharacterDetailFields($('.character-field-list', detail), fields);
    const effectList = $('.item-effect-list', node);
    appendEffectChips(effectList, canonicalItemModifierProjection(stack));
    if (equippedPage) $('.item-summary-side', node).append(effectList);
    if (actionEnabled) {
      const actionList = $('.game-entry-actions', detail);
      const useButton = appendCharacterAction(actionList, characterUseAction(stack));
      const equipmentButton = appendCharacterAction(actionList, equipmentAction(stack, equipped, targetSlot));
      if (useButton) useButton.classList.add('item-use-action');
      if (equipmentButton) equipmentButton.classList.add('item-equipment-action');
    }
    if (hasCharacterField(data, 'qualityColor')) node.style.setProperty('--entry-color', String(data.qualityColor));
    return node;
  }

  function createInventoryItemEntry(stack, equipped = false, targetSlot = null) {
    if (equipped === null) return createInventoryLikeEntry(stack, { actionEnabled: false });
    return createInventoryLikeEntry(stack, { equipment: equipped && typeof equipped === 'object' ? equipped : null, targetSlot });
  }

  function equippedEntry(stack, equipment) {
    const node = createInventoryLikeEntry(stack, { equipment, equippedPage: true });
    node.dataset.slotId = equipment.slotId === null ? '' : String(equipment.slotId);
    return node;
  }

  function emptyEquipmentSlot(label, canEquip = false, onEquip = null) {
    const node = document.createElement(canEquip ? 'button' : 'div');
    node.className = 'equipment-empty-slot';
    if (canEquip) {
      node.type = 'button';
      node.classList.add('can-equip');
      node.addEventListener('click', onEquip);
    }
    node.innerHTML = '<small></small><em></em>';
    $('small', node).textContent = label;
    $('em', node).textContent = canEquip ? libraryText('Equip', '装备') : libraryText('Empty', '空');
    return node;
  }

  function equipmentDisplayLayout(world = null) {
    const fallback = [
      { title: libraryText('Armor', '护甲'), slots: ['head', 'body', 'shield', 'legs', 'outerwear', 'feet', 'hands'] },
      { title: libraryText('Weapons', '武器'), slots: ['weapon 1', 'weapon 2', 'weapon 3'] },
      { title: libraryText('Accessories', '饰品'), slots: ['accessory 1', 'accessory 2', 'accessory 3'] }
    ];
    const itemSlots = Array.isArray(world?.itemSettings?.itemSlots) ? world.itemSettings.itemSlots : [];
    if (!itemSlots.length) return fallback;
    const armorSlots = new Set(['head', 'body', 'shield', 'legs', 'outerwear', 'feet', 'hands']);
    const sectionLabels = {
      armor: libraryText('Armor', '护甲'),
      weapon: libraryText('Weapons', '武器'),
      accessory: libraryText('Accessories', '饰品'),
      consumable: libraryText('Consumables', '消耗品'),
      tool: libraryText('Tools', '工具'),
      miscellaneous: libraryText('Miscellaneous', '杂项')
    };
    const sections = [];
    const sectionByKey = new Map();
    const addSectionSlots = (key, title, slots) => {
      if (!slots.length) return;
      let section = sectionByKey.get(key);
      if (!section) {
        section = { title, slots: [], slotSet: new Set() };
        sectionByKey.set(key, section);
        sections.push(section);
      }
      slots.forEach(slot => {
        if (section.slotSet.has(slot)) return;
        section.slotSet.add(slot);
        section.slots.push(slot);
      });
    };
    itemSlots.forEach(definition => {
      const rawSlot = String(definition?.slot || '').trim();
      if (!rawSlot) return;
      const normalized = rawSlot.toLocaleLowerCase('en');
      const category = String(definition?.category || '').trim().toLocaleLowerCase('en');
      const quantityValue = Number(definition?.quantity);
      const quantity = Number.isFinite(quantityValue) ? Math.max(0, Math.floor(quantityValue)) : 1;
      if (!quantity) return;
      const genericBase = {
        weapon: 'weapon',
        weapons: 'weapon',
        accessory: 'accessory',
        accessories: 'accessory',
        consumable: 'consumable',
        consumables: 'consumable'
      }[normalized];
      const slotBase = genericBase || normalized;
      const slots = genericBase
        ? Array.from({ length: quantity }, (_, index) => `${genericBase} ${index + 1}`)
        : quantity === 1
          ? [normalized]
          : Array.from({ length: quantity }, (_, index) => `${slotBase} ${index + 1}`);
      const sectionKey = genericBase || category === 'armor' || armorSlots.has(normalized)
        ? genericBase || 'armor'
        : category || normalized;
      const title = sectionLabels[sectionKey] || (category ? String(definition.category).trim() : rawSlot);
      addSectionSlots(sectionKey, title, slots);
    });
    return sections.length ? sections.map(({ slotSet, ...section }) => section) : fallback;
  }

  function equipmentDisplaySlot(stack, equipment, counters) {
    const itemData = publicInventoryData(stack);
    const itemSlot = hasCharacterField(itemData, 'slot') ? String(itemData.slot).trim() : '';
    const formalSlot = equipment.slotId === null || equipment.slotId === undefined || String(equipment.slotId).trim() === ''
      ? itemSlot
      : String(equipment.slotId).trim();
    const normalized = formalSlot.toLocaleLowerCase('en');
    if (['head', 'body', 'shield', 'legs', 'outerwear', 'feet', 'hands'].includes(normalized)) return normalized;
    const numberedWeapon = normalized.match(/^weapon\s*([1-3])$/);
    if (numberedWeapon) return `weapon ${numberedWeapon[1]}`;
    if (normalized === 'weapon' || normalized === 'weapons') return `weapon ${++counters.weapon}`;
    const numberedAccessory = normalized.match(/^accessor(?:y|ies)\s*([1-3])$/);
    if (numberedAccessory) return `accessory ${numberedAccessory[1]}`;
    if (normalized === 'accessory' || normalized === 'accessories') return `accessory ${++counters.accessory}`;
    const numberedConsumable = normalized.match(/^consumables?\s*([1-9]\d*)$/);
    if (numberedConsumable) return `consumable ${numberedConsumable[1]}`;
    if (normalized === 'consumable' || normalized === 'consumables') return `consumable ${++counters.consumable}`;
    return formalSlot;
  }

  function inventoryItemMatchesSlot(stack, slot) {
    const data = publicInventoryData(stack);
    const itemSlot = hasCharacterField(data, 'slot') ? String(data.slot).trim().toLocaleLowerCase('en') : '';
    if (!itemSlot) return false;
    const numberedSlot = slot.match(/^(.+)\s+[1-9]\d*$/);
    if (numberedSlot) return itemSlot === numberedSlot[1] || itemSlot === slot;
    return itemSlot === slot;
  }

  function renderPlayerInventory(root, player, world = null) {
    const inventory = Array.isArray(player.inventory) ? player.inventory : [];
    const equipment = Array.isArray(player.equipment) ? player.equipment : [];
    const equippedIds = new Set(equipment.map(entry => entry.stackId));
    const equipmentByStack = new Map(equipment.map(entry => [entry.stackId, entry]));
    const equippedDisplaySlotByStack = new Map();
    const displaySlotCounters = { weapon: 0, accessory: 0, consumable: 0 };
    equipment.forEach(entry => {
      const stack = inventory.find(item => item.stackId === entry.stackId);
      if (stack) equippedDisplaySlotByStack.set(entry.stackId, equipmentDisplaySlot(stack, entry, displaySlotCounters).toLocaleLowerCase('en'));
    });
    const tabs = document.createElement('div');
    tabs.className = 'inventory-subtabs';
    tabs.innerHTML = '<button type="button" class="active" data-inventory-page="inventory"></button><button type="button" data-inventory-page="equipped"></button>';
    $('[data-inventory-page="inventory"]', tabs).textContent = libraryText('Inventory', '物品');
    $('[data-inventory-page="equipped"]', tabs).textContent = libraryText('Equipped', '已装备');
    const content = document.createElement('div');
    content.className = 'inventory-subpage';
    root.append(tabs, content);
    const renderPage = (page, slotFilter = '') => {
      activeInventoryPage = page;
      activeInventorySlotFilter = page === 'inventory' ? slotFilter : '';
      content.replaceChildren();
      $$('[data-inventory-page]', tabs).forEach(button => button.classList.toggle('active', button.dataset.inventoryPage === page));
      if (page === 'inventory') {
        if (slotFilter) {
          const picker = document.createElement('div');
          picker.className = 'inventory-slot-picker';
          picker.innerHTML = '<i aria-hidden="true"></i><span></span>';
          $('span', picker).textContent = slotFilter;
          content.append(picker);
        }
        const candidates = slotFilter
          ? inventory.filter(stack => inventoryItemMatchesSlot(stack, slotFilter)
              && (!equippedIds.has(stack.stackId) || equippedDisplaySlotByStack.get(stack.stackId) === slotFilter.toLocaleLowerCase('en')))
          : inventory;
        const nodes = candidates.map(stack => {
          const node = createInventoryItemEntry(stack, equipmentByStack.get(stack.stackId) || (equippedIds.has(stack.stackId) ? true : false), slotFilter || null);
          if (slotFilter) node.open = true;
          return node;
        });
        return appendCharacterSection(content, '', nodes, slotFilter ? libraryText('No carried item fits this slot.', '没有可装入该槽位的携带物品。') : libraryText('There are no items.', '当前没有物品。'));
      }
      const counters = { weapon: 0, accessory: 0, consumable: 0 };
      const slotted = new Map();
      equipment.forEach(entry => {
        const stack = inventory.find(item => item.stackId === entry.stackId);
        if (!stack) {
          console.warn('Character Panel skipped missing equipment stack.', { stackId: entry.stackId });
          return;
        }
        const slot = equipmentDisplaySlot(stack, entry, counters);
        const key = slot ? slot.toLocaleLowerCase('en') : '';
        slotted.set(key, [...(slotted.get(key) || []), equippedEntry(stack, entry)]);
      });
      const standardKeys = new Set();
      equipmentDisplayLayout(world).forEach(section => {
        const nodes = [];
        section.slots.forEach(slot => {
          standardKeys.add(slot);
          const entries = slotted.get(slot) || [];
          if (entries.length) {
            entries.forEach(entry => {
              const label = document.createElement('small');
              label.className = 'equipment-slot-label';
              label.textContent = slot.toLocaleUpperCase();
              $('.game-entry-copy', entry).prepend(label);
              nodes.push(entry);
            });
          } else {
            const canEquip = inventory.some(stack => !equippedIds.has(stack.stackId) && inventoryItemMatchesSlot(stack, slot));
            nodes.push(emptyEquipmentSlot(slot.toLocaleUpperCase(), canEquip, () => renderPage('inventory', slot)));
          }
        });
        appendCharacterSection(content, section.title, nodes, '');
      });
      for (const [slot, nodes] of slotted) {
        if (standardKeys.has(slot)) continue;
        appendCharacterSection(content, slot || libraryText('Unslotted', '未指定槽位'), nodes, '');
      }
    };
    $$('[data-inventory-page]', tabs).forEach(button => button.addEventListener('click', () => renderPage(button.dataset.inventoryPage)));
    renderPage(activeInventoryPage, activeInventoryPage === 'inventory' ? activeInventorySlotFilter : '');
  }

  function characterTraitByCategory(character, category) {
    const wanted = String(category || '').trim().toLocaleLowerCase('en');
    if (!wanted) return null;
    const entries = [
      ...(Array.isArray(character?.traits) ? character.traits : []),
      ...(Array.isArray(character?.traitEntries) ? character.traitEntries : [])
    ];
    return entries.find(entry => String(entry?.category || '').split(' · ').some(value => value.trim().toLocaleLowerCase('en') === wanted)) || null;
  }

  function renderCharacterProfile(characterId) {
    if (!activeSession || document.body.dataset.runtime !== 'world') return;
      const playerId = uiSelectors.actorId(activeSession.player);
      const profile = characterId === playerId
        ? activeSession.player
        : uiSelectors.findCharacter(activeSession, characterId)
          || activeSession.actorInstances?.find(actor => uiSelectors.actorId(actor) === characterId || actor.templateId === characterId);
      if (!profile) return;
      const profileId = uiSelectors.actorId(profile);
      const playerProfile = profileId === playerId;
      activeProfileCharacterId = profileId;
      syncCharacterTabAvailability(profileId);
      const portraitUrl = characterPortraitSource(profile);
      const portraitNode = $('#profilePortrait');
      $('#characterPanel').style.setProperty('--profile-color', resolveCharacterThemeColor(profile, portraitUrl) || (playerProfile ? '#d9a657' : '#65c7bd'));
      portraitNode.classList.toggle('is-editable', playerProfile);
      portraitNode.dataset.characterId = profileId;
      portraitNode.setAttribute('aria-label', playerProfile
        ? libraryText('Edit player portrait', '编辑玩家头像')
        : libraryText('Character portrait', '角色头像'));
      portraitNode.setAttribute('aria-disabled', String(!playerProfile));
      renderPortraitPresentation(portraitNode, {
        source: portraitUrl,
        initial: portraitInitial(profile.name),
        focus: profile.portraitFocus,
        statusNode: $('#profilePortrait small'),
        alt: profile.name
      });
      const profileRaceEntry = characterTraitByCategory(profile, 'race');
      const profileRace = profileRaceEntry?.name || profile.race || profile.species || '';
      referenceDisplayText($('#profileRace'), profileRace, 'trait', profileRaceEntry?.id || profileRace);
      $('#profileRace').hidden = !profileRace;
      const profileRole = profile.role || profile.archetypeName || profile.archetype || '';
      referenceDisplayText($('#profileRole'), profileRole, 'trait', profileRole);
      $('#profileRole').hidden = !profileRole;
      referenceDisplayText($('#profileName'), profile.name, 'actor', profileId);
      const profileName = $('#profileName');
      profileName.dataset.displayOriginal = '';
      profileName.dataset.fullName = profile.name;
      profileName.dataset.shortName = profile.shortName || String(profile.name).match(/^([\p{Lu}][\p{L}\p{M}'’-]+) the /u)?.[1]
        || globalThis.TextAdventurePresentationResolver?.actorLabels(profile)?.compact || profile.name;
      if (displayTranslationEnabled() && displayTranslationService) {
        for (const source of [profileName.dataset.fullName, profileName.dataset.shortName]) displayTranslationService.lookup({ scope: displayWorldScope(), source, kind: 'name', language: activeReadingLanguage(), priority: 0 });
      }
      refreshProfileName();
      const partyAction = $('#profilePartyAction');
      const partyMembers = new Set(activeSession.party?.memberActorIds || []);
      const inParty = partyMembers.has(profileId);
      const sceneMode = activeSession.scene?.actorInteractionModes?.[profileId];
      const canInvite = !playerProfile && profile.capabilities?.recruitable === true
        && ['present', 'reachable'].includes(sceneMode)
        && !['dead', 'destroyed', 'departed'].includes(profile.presence);
      partyAction.hidden = playerProfile || (!inParty && !canInvite);
      partyAction.textContent = inParty ? libraryText('Leave Party', '离开队伍') : libraryText('Invite to Party', '邀请入队');
      partyAction.onclick = partyAction.hidden ? null : () => {
        try {
          const joining = !inParty;
          const now = Date.now();
          commitSessionStateOps([{
            opId: `party.${joining ? 'join' : 'leave'}:${profileId}:${now}`,
            kind: joining ? 'party.join' : 'party.leave', source: 'system',
            reason: joining ? 'Player invited an explicitly recruitable Actor to the Party.' : 'Player removed a Party member.',
            evidenceRefs: [], actorInstanceId: profileId
          }], 'party');
          renderActiveSessionParty();
          renderCharacterProfile(profileId);
        } catch (error) {
          toast(libraryText('Unable to update Party', '无法更新队伍'), error.message);
        }
      };
      const progression = profile.progression && typeof profile.progression === 'object' && !Array.isArray(profile.progression) ? profile.progression : null;
      const resourceHost = $('#profileResourceSummary');
      if (resourceHost) {
        resourceHost.replaceChildren();
        const health = !playerProfile && activeCharacterHealthMeter(profile, { allowUnknown: true });
        if (health) resourceHost.append(createResourceMeterRow(health));
        resourceHost.hidden = !health;
      }
      const profileLevel = progression && hasCharacterField(progression, 'level') ? `${libraryText('Level', '等级')} ${progression.level}` : '';
      $('#profileLevel').textContent = profileLevel;
      $('#profileLevel').hidden = !profileLevel;
      const profileXpNode = $('#profileXp');
      const hasProfileXp = progression && hasCharacterField(progression, 'xp') && hasCharacterField(progression, 'nextLevelXp') && Number(progression.nextLevelXp) > 0;
      profileXpNode.hidden = !hasProfileXp;
      if (hasProfileXp) {
        const xp = Number(progression.xp);
        const nextXp = Number(progression.nextLevelXp);
        const percent = Number.isFinite(xp) && Number.isFinite(nextXp) ? Math.max(0, Math.min(100, xp / nextXp * 100)) : 0;
        $('#profileXpLabel').textContent = libraryText('Experience', '经验');
        $('#profileXpValue').textContent = `${progression.xp} / ${progression.nextLevelXp} ${libraryText('XP', '经验')}`;
        const profileXpTrack = $('i', profileXpNode);
        profileXpTrack.setAttribute('role', 'progressbar');
        profileXpTrack.setAttribute('aria-label', `${libraryText('Experience', '经验')} ${progression.xp} / ${progression.nextLevelXp}`);
        profileXpTrack.setAttribute('aria-valuemin', '0');
        profileXpTrack.setAttribute('aria-valuemax', '100');
        profileXpTrack.setAttribute('aria-valuenow', String(Math.round(percent)));
        $('em', profileXpTrack).style.width = percent + '%';
      } else {
        $('#profileXpValue').textContent = '';
        $('em', profileXpNode).style.width = '0%';
      }
      const quote = playerProfile ? (hasCharacterField(profile, 'goal') ? profile.goal : '') : profile.role || '';
      $('#profileQuote').textContent = quote;
      $('#profileQuote').hidden = true;
      const summary = playerProfile ? (hasCharacterField(profile, 'background') ? profile.background : '') : profile.summary || '';
      $('#profileSummary').textContent = summary;
      $('#profileSummary').closest('.panel-section').hidden = !summary;
      const hardFacts = Array.isArray(profile.hardFacts) ? profile.hardFacts.filter(fact => typeof fact === 'string' && fact.trim()) : [];
      $('#profileHardFacts').replaceChildren(...hardFacts.map(fact => { const item = document.createElement('li'); item.textContent = fact; return item; }));
      $('#profileHardFactsSection').hidden = !hardFacts.length;
      const summaryKicker = $('#characterOverview .panel-section.prose .section-kicker');
      if (summaryKicker) summaryKicker.textContent = libraryText('Known information', '已知信息');
  }
  function renderCharacterTab(tab) {
    if (!activeSession || document.body.dataset.runtime !== 'world') return;
      const profile = uiSelectors.findCharacter(activeSession, activeProfileCharacterId);
      const playerProfile = uiSelectors.actorId(profile) === uiSelectors.actorId(activeSession.player);
      if (!playerProfile) tab = 'profile';
      $$('[data-tabs="character"] button').forEach(button => {
        const active = button.dataset.tab === tab;
        button.classList.toggle('active', active);
        button.setAttribute('aria-selected', String(active));
      });
      $('#characterOverview').hidden = tab !== 'profile';
      $('#characterTabContent').hidden = tab === 'profile';
      $('#characterTabContent').replaceChildren();
      const content = $('#characterTabContent');
      content.className = 'tab-content';
      const player = activeSession.player;
      if (tab === 'stats') renderPlayerStats(content, player);
      else if (tab === 'inventory') {
        const contextWorld = sessionRuntimeContext(activeSession).world || {};
        const sessionWorld = activeSession.world || {};
        const world = {
          ...sessionWorld,
          ...contextWorld,
          ...(contextWorld.itemSettings || sessionWorld.itemSettings
            ? { itemSettings: contextWorld.itemSettings || sessionWorld.itemSettings }
            : {})
        };
        renderPlayerInventory(content, player, world);
      }
      else if (tab === 'skills') renderRuleCollection(content, libraryText('Skills', '技能'), player.skills || [], 'skill', libraryText('This character has no formal skills.', '当前角色没有正式技能。'));
      else if (tab === 'traits') renderRuleCollection(content, libraryText('Traits', '特质'), player.traits || [], 'trait', libraryText('This character has no formal traits.', '当前角色没有正式特质。'));
      else if (tab === 'abilities') renderRuleCollection(content, libraryText('Abilities', '能力'), player.abilities || [], 'ability', libraryText('This character has no formal abilities.', '当前角色没有正式能力。'));
  }
  function closeCharacterProfile() {
    const shouldReturn = characterReturnToJournal;
    characterReturnToJournal = false;
    closePanels('left');
    if (shouldReturn) {
      renderJournalTab('entries');
      openPanel('journalPanel', true);
    }
  }

  function portraitEditorSetStatus(message = '', { error = false } = {}) {
    const node = $('#portraitEditorStatus');
    if (!node) return;
    node.textContent = message;
    node.classList.toggle('is-error', error);
  }

  function releasePortraitEditorDraft() {
    if (portraitEditorDraft?.objectUrl) {
      try { URL.revokeObjectURL(portraitEditorDraft.objectUrl); } catch { /* object URL cleanup is best effort */ }
    }
    portraitEditorDraft = null;
  }

  function setPortraitEditorPreview(source, initial, focus) {
    if (!portraitEditorDraft) return;
    const token = (portraitEditorDraft.previewToken || 0) + 1;
    portraitEditorDraft.previewToken = token;
    portraitEditorDraft.previewState = source ? 'loading' : 'empty';
    renderPortraitPresentation($('#portraitEditorPreview'), {
      source,
      initial,
      focus,
      statusNode: $('#portraitEditorPreviewStatus'),
      alt: initial,
      onState: state => {
        if (!portraitEditorDraft || portraitEditorDraft.previewToken !== token) return;
        portraitEditorDraft.previewState = state;
        const saveButton = $('#portraitEditorSave');
        if (saveButton) saveButton.disabled = ['url', 'local'].includes(portraitEditorDraft.mode) && state !== 'ready';
        if (state === 'broken') portraitEditorSetStatus(libraryText('The image could not be loaded. Check the URL or choose another file.', '图片无法载入，请检查地址或选择其他文件。'), { error: true });
        else if (state === 'ready' && portraitEditorDraft.mode !== 'unchanged') portraitEditorSetStatus(libraryText('Preview ready. Save to apply this portrait.', '预览已就绪，点击保存以应用头像。'));
      }
    });
    const saveButton = $('#portraitEditorSave');
    if (saveButton) saveButton.disabled = ['url', 'local'].includes(portraitEditorDraft.mode) && portraitEditorDraft.previewState !== 'ready';
  }

  function openPortraitEditor(event) {
    const player = uiSelectors.player(activeSession);
    if (!player || uiSelectors.actorId(player) !== activeProfileCharacterId) return;
    portraitEditorReturnFocus = event?.currentTarget || $('#profilePortrait');
    releasePortraitEditorDraft();
    const remoteUrl = remoteImageUrl(player.portraitUrl);
    portraitEditorDraft = {
      mode: 'unchanged',
      url: remoteUrl,
      file: null,
      objectUrl: '',
      initial: portraitInitial(player.name),
      focus: player.portraitFocus,
      previewToken: 0,
      previewState: 'empty'
    };
    $('#portraitEditorUrl').value = remoteUrl;
    $('#portraitEditorFile').value = '';
    $('#portraitEditorRemove').disabled = !remoteUrl && !player.portraitAsset;
    portraitEditorSetStatus(player.portraitAsset
      ? libraryText('A local portrait is saved with this session.', '当前会话已保存本地头像。')
      : remoteUrl
        ? libraryText('The current online portrait is shown below.', '下方显示当前在线头像。')
        : libraryText('Choose a local image or enter an http/https URL.', '请选择本地图片或输入 http/https 图片地址。'));
    setPortraitEditorPreview(characterPortraitSource(player), portraitEditorDraft.initial, portraitEditorDraft.focus);
    portraitEditorLayer.hidden = false;
    portraitEditorModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('portrait-editor-open');
    $('#portraitEditorUrl').focus();
  }

  function closePortraitEditor({ restoreFocus = true } = {}) {
    if (!portraitEditorLayer || portraitEditorLayer.hidden) return;
    releasePortraitEditorDraft();
    portraitEditorLayer.hidden = true;
    portraitEditorModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('portrait-editor-open');
    if (restoreFocus && portraitEditorReturnFocus && !portraitEditorReturnFocus.closest('[hidden]')) portraitEditorReturnFocus.focus();
    portraitEditorReturnFocus = null;
  }

  function fileToBase64(file) {
    return file.arrayBuffer().then(buffer => {
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
      return btoa(binary);
    });
  }

  function handlePortraitEditorUrlInput(event) {
    if (!portraitEditorDraft) return;
    const value = String(event.currentTarget.value || '').trim();
    portraitEditorDraft.file = null;
    if (portraitEditorDraft.objectUrl) {
      try { URL.revokeObjectURL(portraitEditorDraft.objectUrl); } catch { /* object URL cleanup is best effort */ }
      portraitEditorDraft.objectUrl = '';
    }
    if (!value) {
      portraitEditorDraft.mode = 'unchanged';
      portraitEditorSetStatus(libraryText('Choose a local image or enter an http/https URL.', '请选择本地图片或输入 http/https 图片地址。'));
      setPortraitEditorPreview(characterPortraitSource(uiSelectors.player(activeSession)), portraitEditorDraft.initial, portraitEditorDraft.focus);
      return;
    }
    const safeUrl = remoteImageUrl(value);
    portraitEditorDraft.mode = 'url';
    portraitEditorDraft.url = value;
    $('#portraitEditorRemove').disabled = false;
    if (!safeUrl) {
      portraitEditorDraft.previewState = 'invalid';
      portraitEditorSetStatus(libraryText('Only http/https image URLs can be saved.', '只能保存 http/https 图片地址。'), { error: true });
      setPortraitEditorPreview('', portraitEditorDraft.initial, portraitEditorDraft.focus);
      return;
    }
    portraitEditorSetStatus(libraryText('Loading image preview…', '正在加载图片预览……'));
    setPortraitEditorPreview(safeUrl, portraitEditorDraft.initial, portraitEditorDraft.focus);
  }

  function handlePortraitEditorFile(event) {
    if (!portraitEditorDraft) return;
    const file = event.currentTarget.files?.[0] || null;
    if (!file) return;
    const mimeType = String(file.type || '').toLocaleLowerCase('en');
    if (!PORTRAIT_MIME_TYPES.has(mimeType)) {
      event.currentTarget.value = '';
      portraitEditorDraft.previewState = 'invalid';
      portraitEditorSetStatus(libraryText('Choose a PNG, JPEG, WebP, or GIF image.', '请选择 PNG、JPEG、WebP 或 GIF 图片。'), { error: true });
      return;
    }
    if (file.size > MAX_PORTRAIT_BYTES) {
      event.currentTarget.value = '';
      portraitEditorDraft.previewState = 'invalid';
      portraitEditorSetStatus(libraryText('This image is larger than 8 MB.', '图片大小不能超过 8 MB。'), { error: true });
      return;
    }
    portraitEditorDraft.mode = 'local';
    $('#portraitEditorRemove').disabled = false;
    portraitEditorDraft.url = '';
    portraitEditorDraft.file = file;
    $('#portraitEditorUrl').value = '';
    if (portraitEditorDraft.objectUrl) {
      try { URL.revokeObjectURL(portraitEditorDraft.objectUrl); } catch { /* object URL cleanup is best effort */ }
    }
    portraitEditorDraft.objectUrl = URL.createObjectURL(file);
    portraitEditorSetStatus(libraryText('Loading image preview…', '正在加载图片预览……'));
    setPortraitEditorPreview(portraitEditorDraft.objectUrl, portraitEditorDraft.initial, portraitEditorDraft.focus);
  }

  function selectPortraitRemoval() {
    if (!portraitEditorDraft) return;
    portraitEditorDraft.mode = 'remove';
    portraitEditorDraft.url = '';
    portraitEditorDraft.file = null;
    $('#portraitEditorUrl').value = '';
    $('#portraitEditorFile').value = '';
    if (portraitEditorDraft.objectUrl) {
      try { URL.revokeObjectURL(portraitEditorDraft.objectUrl); } catch { /* object URL cleanup is best effort */ }
      portraitEditorDraft.objectUrl = '';
    }
    portraitEditorSetStatus(libraryText('The portrait will be removed when you save.', '保存后将移除当前头像。'));
    setPortraitEditorPreview('', portraitEditorDraft.initial, portraitEditorDraft.focus);
    $('#portraitEditorSave').disabled = false;
  }

  async function savePortraitEditor() {
    const draft = portraitEditorDraft;
    const player = uiSelectors.player(activeSession);
    if (!draft || !player || uiSelectors.actorId(player) !== activeProfileCharacterId) return;
    if (draft.mode === 'unchanged') {
      closePortraitEditor();
      return;
    }
    if (['url', 'local'].includes(draft.mode) && draft.previewState !== 'ready') {
      portraitEditorSetStatus(libraryText('Wait for a successful image preview before saving.', '图片预览成功后才能保存。'), { error: true });
      return;
    }
    if (activeSaveRequest) {
      portraitEditorSetStatus(libraryText('A save is already in progress. Try again in a moment.', '当前正在保存，请稍后再试。'), { error: true });
      return;
    }
    const saveButton = $('#portraitEditorSave');
    saveButton.disabled = true;
    portraitEditorSaving = true;
    portraitEditorSetStatus(libraryText('Saving portrait…', '正在保存头像……'));
    try {
      const candidate = sessionRuntime.snapshot(activeSession);
      const candidatePlayer = candidate.player;
      let assetPayload;
      if (draft.mode === 'local') {
        const dataBase64 = await fileToBase64(draft.file);
        candidatePlayer.portraitAsset = { key: MANAGED_PORTRAIT_KEY, mimeType: draft.file.type.toLocaleLowerCase('en') };
        delete candidatePlayer.portraitUrl;
        assetPayload = { action: 'set', mimeType: draft.file.type.toLocaleLowerCase('en'), dataBase64 };
      } else if (draft.mode === 'url') {
        candidatePlayer.portraitUrl = remoteImageUrl(draft.url);
        delete candidatePlayer.portraitAsset;
        assetPayload = { action: 'remote' };
      } else {
        delete candidatePlayer.portraitUrl;
        delete candidatePlayer.portraitAsset;
        assetPayload = { action: 'remove' };
      }
      if (draft.mode === 'url' && !candidatePlayer.portraitUrl) {
        portraitEditorSetStatus(libraryText('Only http/https image URLs can be saved.', '只能保存 http/https 图片地址。'), { error: true });
        saveButton.disabled = false;
        return;
      }
      const savePayload = sessionRuntime.buildSavePayload(candidate);
      savePayload.portraitAsset = assetPayload;
      const payload = await fetchLibraryJson('/library/saves', { method: 'POST', body: savePayload });
      activeSession = sessionRuntime.normalizeSession(savePayload.state);
      lastCheckpointAt = payload.save?.updatedAt || lastCheckpointAt;
      persistActiveSession();
      renderActiveSessionParty();
      renderSceneCast();
      renderCharacterProfile(activeProfileCharacterId);
      const activeTab = $('[data-tabs="character"] button.active')?.dataset.tab || 'stats';
      renderCharacterTab(activeTab);
      await refreshLibrarySaves();
      refreshLibraryOverview();
      closePortraitEditor();
    } catch {
      portraitEditorSetStatus(libraryText('Portrait could not be saved. Check the image and try again.', '头像未能保存，请检查图片后重试。'), { error: true });
      saveButton.disabled = false;
    } finally {
      portraitEditorSaving = false;
    }
  }

  function openCharacterProfile(characterId, options = {}) {
    const panel = $('#characterPanel');
    if (panel.classList.contains('is-open') && activeProfileCharacterId === characterId) return;
    characterReturnToJournal = Boolean(options.returnToJournal);
    renderCharacterProfile(characterId);
    renderCharacterTab(uiSelectors.actorId(activeSession.player) === characterId ? 'stats' : 'profile');
    openPanel('characterPanel', true);
  }

  function renderJournalSummary(title, text) {
    const root = $('#journalSummary');
    root.innerHTML = '<span class="section-kicker"></span><p></p>';
    $('.section-kicker', root).textContent = title;
    $('p', root).textContent = text;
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

  function createPersonJournalCard(person, session) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'journal-person-card';
    const portraitPresentation = characterPortraitPresentation(person);
    const portrait = characterPortraitSource(person);
    button.style.setProperty('--character-color', characterThemeColor(person) || '#65c7bd');
    button.innerHTML = '<span class="journal-avatar" aria-hidden="true"><b data-portrait-initial></b></span><span class="journal-person-copy"><strong></strong><small></small></span>';
    renderPortraitPresentation($('.journal-avatar', button), {
      source: portrait,
      initial: portraitInitial(person.name),
      focus: portraitPresentation.focus,
      alt: person.name
    });
    $('.journal-person-copy strong', button).textContent = person.name;
    const player = uiSelectors.actorId(person) === uiSelectors.actorId(session.player);
    $('.journal-person-copy small', button).textContent = player ? libraryText('Player character', '玩家角色') : (person.role || person.relationship || person.status || libraryText('Known character', '已知人物'));
    button.addEventListener('click', () => openCharacterProfile(uiSelectors.actorId(person), { returnToJournal: true }));
    return button;
  }

  function createPlaceJournalCard(place, session) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'journal-place-card';
    button.innerHTML = '<span class="journal-place-marker" aria-hidden="true"></span><span><strong></strong><small></small><p></p></span>';
    $('strong', button).textContent = place.name;
    $('small', button).textContent = place.current ? libraryText('Current', '当前') : place.visited ? libraryText('Visited', '已到访') : libraryText('Known', '已发现');
    $('p', button).textContent = place.summary || place.locationName || libraryText('No additional public information.', '暂无更多公开信息。');
    button.addEventListener('click', () => { activeMapMode = 'world'; openPanel('mapPanel', true); renderMapDetail(place.id); });
    return button;
  }

  function findNarrativeRecordForEvent(event, session) {
    const recordIds = Array.isArray(event?.narrativeRecordIds) ? event.narrativeRecordIds : [];
    const records = Array.isArray(session?.narrative?.records) ? session.narrative.records : [];
    return records.find(record => record && recordIds.includes(record.id)) || null;
  }

  function openNarrativeRecordDetail(record) {
    if (!record || !detailSheet) return;
    detailSheet.dataset.surface = 'narrative-record';
    $('#detailSheetKicker').textContent = libraryText('Turn record', '回合记录');
    $('#detailSheetTitle').textContent = formatTurn(record.turn || 0);
    const body = $('#detailSheetBody');
    body.replaceChildren();
    const article = document.createElement('article');
    article.className = 'detail-summary narrative-record-detail';
    const copy = document.createElement('p');
    copy.className = 'narrative-record-text';
    const display = uiSelectors.narrativePresentation(activeSession, { ...record, type: 'narration' });
    copy.textContent = display.text;
    article.append(copy);
    body.append(article);
    if (display.pendingTranslationLanguage) bindHistoryTranslation(copy, display);
    detailSheet.hidden = false;
    document.body.classList.add('detail-open');
    $('.close-sheet', detailSheet)?.focus({ preventScroll: true });
  }

  function createMajorEventCard(event, session) {
    const article = document.createElement('article');
    article.className = 'timeline-entry';
    article.innerHTML = '<button type="button" class="timeline-overview"><span class="timeline-turn"></span><span class="timeline-copy"><strong></strong><small data-field="category"></small></span></button><div class="timeline-detail" hidden><p data-field="summary"></p><p data-field="details"></p></div><button type="button" class="timeline-disclosure" aria-expanded="false"><svg><use href="#i-chevron"></use></svg></button>';
    $('.timeline-turn', article).textContent = formatTurn(event.turn || 0);
    $('.timeline-copy strong', article).textContent = event.title;
    $('[data-field="category"]', article).textContent = [event.category, event.subtype].filter(Boolean).join(' · ');
    $('[data-field="summary"]', article).textContent = event.summary;
    $('[data-field="details"]', article).textContent = event.details || '';
    if (findNarrativeRecordForEvent(event, session)) {
      const actions = document.createElement('div');
      actions.className = 'detail-sheet-actions';
      const originalTurn = document.createElement('button');
      originalTurn.type = 'button';
      originalTurn.className = 'detail-primary-action';
      originalTurn.dataset.action = 'view-original-turn';
      originalTurn.textContent = libraryText('View original turn', '查看原回合');
      originalTurn.addEventListener('click', clickEvent => {
        clickEvent.stopPropagation();
        const record = findNarrativeRecordForEvent(event, session);
        if (record) openNarrativeRecordDetail(record);
        else originalTurn.remove();
      });
      actions.append(originalTurn);
      $('.timeline-detail', article).append(actions);
    }
    const toggle = () => { const open = article.classList.toggle('is-open'); $('.timeline-detail', article).hidden = !open; $('.timeline-disclosure', article).setAttribute('aria-expanded', String(open)); };
    $('.timeline-overview', article).addEventListener('click', toggle);
    $('.timeline-disclosure', article).addEventListener('click', toggle);
    return article;
  }

  function createLocationVisitCard(visit, session, current) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'game-entry session-journal-entry location-visit-entry' + (current ? ' current' : '');
    button.innerHTML = '<span class="game-entry-icon"></span><span class="game-entry-copy"><small></small><strong></strong><p></p></span>';
    const context = sessionRuntimeContext(session);
    const worldMap = context.world?.worldMap || context.world?.map || {};
    const location = [...(context.storyStart?.locations || []), ...(context.world?.worldMap?.locations || [])].find(entry => entry.id === visit.locationId) || {};
    const region = (worldMap.regions || []).find(entry => entry.id === location.region || entry.name === location.region) || {};
    const realm = (worldMap.realms || []).find(entry => entry.id === region.realm || entry.name === region.realm) || {};
    const hierarchy = { realmName: realm.name || region.realm || location.realm || '', regionName: region.name || location.region || '' };
    $('.game-entry-icon', button).textContent = String(location.name || visit.locationId).slice(0, 1);
    $('.game-entry-copy small', button).textContent = visit.turn === null || visit.turn === undefined
      ? libraryText(`Earlier record · ${visit.visitType}`, `早期记录 · ${visit.visitType}`)
      : `${formatTurn(visit.turn)} · ${visit.visitType}`;
    referenceDisplayText($('.game-entry-copy strong', button), location.name || visit.locationId, 'location', visit.locationId);
    const areaName = location.areas?.find(area => area.id === visit.arrivalAreaId)?.name || '';
    const summary = $('.game-entry-copy p', button);
    const prefix = document.createElement('span'); prefix.dataset.displayOriginal = ''; prefix.textContent = current ? libraryText('Current location', '当前地点') : libraryText('Visited location', '已访问地点');
    summary.append(prefix);
    for (const [text, type, id, separator] of [
      [areaName, 'area', visit.arrivalAreaId, ' · '],
      [hierarchy.realmName, 'realm', realm.id || region.realm, ' · '],
      [hierarchy.regionName, 'region', region.id || location.region, hierarchy.realmName ? ' → ' : ' · ']
    ]) {
      if (!text) continue;
      const divider = document.createElement('span'); divider.dataset.displayOriginal = ''; divider.textContent = separator;
      const label = document.createElement('span'); referenceDisplayText(label, text, type, id);
      summary.append(divider, label);
    }
    $('.game-entry-icon', button).dataset.displayOriginal = '';
    $('.game-entry-copy small', button).dataset.displayOriginal = '';
    button.addEventListener('click', () => { activeMapMode = 'world'; openPanel('mapPanel', true); renderMapDetail(visit.locationId); });
    return button;
  }

  function renderJournalEntries(root, session) {
    const events = (session.canon?.events || []).filter(event => event.kind === 'major-event');
    root.replaceChildren();
    const heading = document.createElement('h3');
    heading.className = 'journal-subheading';
    heading.dataset.entryCategory = 'major-events';
    heading.textContent = libraryText('Major events', '重大事件');
    root.append(heading);
    if (events.length) root.append(...events.slice().reverse().map(event => createMajorEventCard(event, session)));
    else {
      const empty = document.createElement('p');
      empty.className = 'empty-state';
      empty.textContent = libraryText('No major event has been recorded.', '尚未记录重大事件。');
      root.append(empty);
    }
    const peopleHeading = document.createElement('h3');
    peopleHeading.className = 'journal-subheading';
    peopleHeading.dataset.entryCategory = 'people';
    peopleHeading.textContent = libraryText('People', '人物');
    const people = session.actorInstances?.length
      ? [session.player, ...session.actorInstances.filter(person => person.presence !== 'hidden')]
      : uiSelectors.visibleCharacters(session);
    root.append(peopleHeading, ...(people.length ? people.map(person => createPersonJournalCard(person, session)) : [Object.assign(document.createElement('p'), { className: 'empty-state', textContent: libraryText('No known people.', '暂无已知人物。') })]));
    const placesHeading = document.createElement('h3');
    placesHeading.className = 'journal-subheading';
    placesHeading.dataset.entryCategory = 'places';
    placesHeading.textContent = libraryText('Places', '地点');
    const context = sessionRuntimeContext(session);
    const locations = [...(context.storyStart?.locations || []), ...(context.world?.worldMap?.locations || [])];
    const currentLocationId = uiSelectors.isV2(session) ? session.locationState.currentLocationId : session.currentLocation?.id;
    const knownIds = [...new Set([currentLocationId, ...(session.locationState?.discoveredLocationIds || []), ...(session.canon?.events || []).filter(event => event.kind === 'location-visit').map(event => event.locationId)].filter(Boolean))];
    const places = knownIds.map(id => { const location = locations.find(entry => entry.id === id) || {}; return { id, name: location.name || id, locationName: [location.realm, location.region].filter(Boolean).join(' → '), summary: location.summary || '', current: id === currentLocationId, visited: true }; });
    root.append(placesHeading, ...(places.length ? places.map(place => createPlaceJournalCard(place, session)) : [Object.assign(document.createElement('p'), { className: 'empty-state', textContent: libraryText('No known places.', '暂无已知地点。') })]));
  }

  function renderActiveSessionJournal(tab, root) {
    const session = activeSession;
    if (!session) return;
    if (tab === 'timeline') {
      renderJournalSummary(libraryText('Location timeline', '地点时间线'), libraryText('Each stop records a Location visit. Area movement stays inside the current stop.', '每个停留记录一次地点访问；同一地点内的区域移动不会新增停留。'));
      const visits = (session.canon?.events || []).filter(event => event.kind === 'location-visit');
      if (!visits.length) {
        root.innerHTML = '<div class="empty-state"></div>';
        $('.empty-state', root).textContent = libraryText('Location history is not available for this save yet.', '此存档暂时没有可用的地点历史。');
        return;
      }
      root.replaceChildren();
      if (session.migration?.locationHistory?.historyIncomplete || visits.some(visit => visit.historyIncomplete)) {
        const warning = document.createElement('p');
        warning.className = 'empty-state location-history-incomplete';
        warning.textContent = libraryText('Earlier location records are incomplete.', '早期地点记录不完整。');
        root.append(warning);
      }
      const currentLocationId = uiSelectors.isV2(session) ? session.locationState.currentLocationId : session.currentLocation?.id;
      root.append(...visits.slice().reverse().map(visit => createLocationVisitCard(visit, session, visit.locationId === currentLocationId && visit.id === visits.at(-1)?.id)));
      return;
    }
    if (tab === 'entries') {
      renderJournalSummary(libraryText('Entries', '记录'), libraryText('Major events and verified people remain separate from location history.', '重大事件与已验证人物独立于地点历史。'));
      renderJournalEntries(root, session);
      return;
    }
    if (tab === 'places') {
      renderJournalSummary(libraryText('Known locations', '已知地点'), libraryText('Places are deduplicated by Location; their Areas are listed inside each dossier.', '地点按地点实体去重；各区域收录在地点详情内。'));
      const context = sessionRuntimeContext(session);
      const locations = [...(context.storyStart?.locations || []), ...(context.world?.worldMap?.locations || [])];
      const currentLocationId = uiSelectors.isV2(session) ? session.locationState.currentLocationId : session.currentLocation?.id;
      const knownIds = [...new Set([currentLocationId, ...(session.locationState?.discoveredLocationIds || []), ...(session.canon?.events || []).filter(event => event.kind === 'location-visit').map(event => event.locationId)].filter(Boolean))];
      const places = knownIds.map(id => {
        const location = locations.find(entry => entry.id === id) || {};
        return { id, name: location.name || id, locationName: [location.realm, location.region].filter(Boolean).join(' → '), summary: location.summary || '', current: id === currentLocationId, visited: true };
      });
      root.replaceChildren(...places.map(place => createPlaceJournalCard(place, session)));
      return;
    }
    if (tab === 'quests') {
      renderJournalSummary(libraryText('Quest journal', '任务日志'), libraryText('Available decisions and current quest states remain recoverable here.', '待决定与当前任务状态会持续保留在这里。'));
      const quests = uiSelectors.quests(session);
      if (!quests.length) {
        root.innerHTML = '<div class="empty-state"></div>';
        $('.empty-state', root).textContent = libraryText('No quest has been recorded yet.', '尚未记录任务。');
        return;
      }
      const order = { offered: 0, active: 1, completed: 2, failed: 3, declined: 4, abandoned: 5 };
      const entries = [...quests].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
      root.replaceChildren(...entries.map(quest => createQuestPresentationCard(quest)));
      return;
    }
    if (tab === 'people') {
      renderJournalSummary(libraryText('Known people', '已知人物'), libraryText('Only verified characters in the active session are listed.', '这里只列出当前会话中已验证的人物实体。'));
      const people = Array.isArray(session.actorInstances)
        ? [session.player, ...session.actorInstances.filter(person => person.presence !== 'hidden')]
        : uiSelectors.visibleCharacters(session);
      root.replaceChildren(...people.map(person => createPersonJournalCard(person, session)));
      return;
    }
    renderJournalSummary(libraryText('Known places', '已知地点'), libraryText('Places discovered during this session.', '显示当前会话已经发现的地点。'));
    const current = uiSelectors.currentArea(session);
    const overlays = session.locationState?.sessionAreaOverlays || {};
    const exits = current.exits || [];
    const ids = [...new Set([current.id, ...(session.locationState?.visitedAreaIds || []), ...Object.keys(overlays), ...exits.map(exit => exit.id)].filter(Boolean))];
    const places = ids.map(id => {
      const exit = exits.find(entry => entry.id === id) || {};
      return { id, name: overlays[id]?.name || exit.name || (id === current.id ? current.name : id), locationName: overlays[id]?.locationName || current.locationName || '', summary: overlays[id]?.summary || exit.summary || '', current: id === current.id, visited: (session.locationState?.visitedAreaIds || []).includes(id) };
    });
    root.replaceChildren(...places.map(place => createPlaceJournalCard(place, session)));
  }

  function renderJournalTab(tab = 'quests') {
    activeJournalTab = tab;
    $$('[data-tabs="journal"] button').forEach(button => {
      const active = button.dataset.tab === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    const root = $('#journalContent');
    root.className = tab === 'timeline' ? 'quest-list timeline-list' : 'quest-list';

    if (!activeSession || document.body.dataset.runtime !== 'world') return;
    renderActiveSessionJournal(tab, root);
  }
  function sessionMapModel() {
    const context = sessionRuntimeContext(activeSession);
    const baseMap = context.world?.worldMap || context.world?.map || uiSelectors.world(activeSession).map || {};
    const locationsById = new Map();
    for (const location of [...(baseMap.locations || []), ...(uiSelectors.world(activeSession).map?.locations || [])]) {
      if (location?.id && !locationsById.has(location.id)) locationsById.set(location.id, location);
    }
    const worldMap = { ...baseMap, locations: [...locationsById.values()] };
    const sessionLocationIds = new Set((activeSession.locationState?.sessionLocations || []).map(location => location.id));
    if (activeMapMode === 'world') {
      const sessionLocation = sessionRuntime.projectSessionV2ToLegacy
        ? sessionRuntime.projectSessionV2ToLegacy(activeSession, context).currentLocation
        : activeSession.currentLocation;
      const discoveredLocationIds = new Set([
        sessionLocation.id,
        ...(activeSession.locationState?.discoveredLocationIds || [])
      ].filter(Boolean));
      const locations = (worldMap.locations || []).filter(location => location.visibility !== 'hidden'
        && (location.known !== false || discoveredLocationIds.has(location.id)));
      if (sessionLocation?.id && !locations.some(location => location.id === sessionLocation.id)) {
        locations.push(sessionLocation);
      }
      const currentLocation = locations.find(location => location.id === sessionLocation.id)
        || (worldMap.locations || []).find(location => location.id === sessionLocation.id && location.visibility !== 'hidden')
        || null;
      const currentRegionName = sessionLocation.region || currentLocation?.region || '';
      const allRegions = worldMap.regions || [];
      const currentRegion = allRegions.find(region => region.id === currentRegionName || region.name === currentRegionName) || null;
      const regions = allRegions.filter(region => region.visibility !== 'hidden' && (region.known !== false || region.id === currentRegion?.id));
      const realmEntries = worldMap.realms || [];
      const currentRealmId = String(currentRegion?.realm || currentLocation?.realm || '').trim();
      const currentRealmEntry = realmEntries.find(realm => realm.id === currentRealmId || realm.name === currentRealmId) || null;
      const currentRealm = String(currentRealmEntry?.name || currentRealmId).trim();
      const realmNames = [...new Set(regions.map(region => {
        const id = String(region.realm || '').trim();
        return String(realmEntries.find(realm => realm.id === id || realm.name === id)?.name || id).trim();
      }).filter(Boolean))];
      const realmRegions = regions
        .filter(region => !currentRegion?.realm || region.realm === currentRegion.realm)
        .sort((left, right) => {
          const leftDistance = Math.hypot((left.x ?? 0) - (currentRegion?.x ?? 0), (left.y ?? 0) - (currentRegion?.y ?? 0));
          const rightDistance = Math.hypot((right.x ?? 0) - (currentRegion?.x ?? 0), (right.y ?? 0) - (currentRegion?.y ?? 0));
          return leftDistance - rightDistance || left.name.localeCompare(right.name);
        })
        .map(region => ({
          ...region,
          mapKind: 'region',
          currentRegion: region.id === currentRegion?.id,
          current: false,
          exits: []
        }));
      const selectedLocation = locations.find(location => location.id === selectedMapLocationId) || null;
      const selectedRegionName = selectedLocation?.region || selectedMapLocationId || activeWorldRegionId;
      const selectedRegion = realmRegions.find(region => region.id === selectedRegionName || region.name === selectedRegionName)
        || realmRegions.find(region => region.currentRegion)
        || realmRegions[0]
        || null;
      const locationNodes = locations
        .map(location => ({
          ...location,
          mapKind: 'location',
          current: location.id === sessionLocation.id,
          regionNode: realmRegions.find(region => region.id === location.region || region.name === location.region) || null,
          exits: []
        }))
        .filter(location => location.regionNode || location.current || sessionLocationIds.has(location.id));
      const nodes = [...realmRegions, ...locationNodes];
      const current = locationNodes.find(node => node.current) || selectedRegion || currentRegion || realmRegions[0] || null;
      const regionSize = Number(worldMap.coordinateBasis?.regionSize);
      const reliableCoordinateBasis = Number.isFinite(regionSize) && regionSize > 0;
      return {
        mode: 'world', current, currentRegion, selectedRegion, currentRealm,
        currentLocationId: currentLocation?.id || sessionLocation.id,
        realms: realmNames.map(name => ({ id: name, name })),
        regions: realmRegions, locations: locationNodes, nodes, edges: [], exits: [],
        coordinateBasis: {
          realmGrid: Boolean(currentRegion && Number.isFinite(currentRegion.x) && Number.isFinite(currentRegion.y)),
          regionLocal: reliableCoordinateBasis,
          regionSize
        },
        spatial: Boolean(reliableCoordinateBasis
          && !locationNodes.some(location => sessionLocationIds.has(location.id) && !location.regionNode)
          && realmRegions.some(region => Number.isFinite(region.x) && Number.isFinite(region.y))
          && (!currentLocation || locationNodes.some(location => location.current && location.regionNode)))
      };
    }
    const graph = sessionRuntime.locationGraph(activeSession);
    const locationId = uiSelectors.isV2(activeSession) ? activeSession.locationState.currentLocationId : activeSession.currentLocation?.id;
    const projectedSessionLocation = sessionRuntime.projectSessionV2ToLegacy
      ? sessionRuntime.projectSessionV2ToLegacy(activeSession, context).currentLocation
      : activeSession.currentLocation;
    const location = { ...((projectedSessionLocation?.id === locationId ? projectedSessionLocation : null)
      || (worldMap.locations || []).find(entry => entry.id === locationId)
      || (context.storyStart?.locations || []).find(entry => entry.id === locationId)
      || { id: locationId, name: locationId }) };
    const packageLocations = [
      (worldMap.locations || []).find(entry => entry.id === locationId),
      (context.storyStart?.locations || []).find(entry => entry.id === locationId)
    ].filter(Boolean);
    const descriptionSource = packageLocations.find(entry => entry.publicDescription || entry.description || entry.summary);
    // A scene projection can carry Area prose; this summary belongs to the whole Location.
    location.publicDescription = descriptionSource?.publicDescription || '';
    location.description = descriptionSource?.description || '';
    location.summary = descriptionSource?.summary || '';
    location.imageUrl ||= packageLocations.find(entry => entry.imageUrl)?.imageUrl || '';
    const currentAreaId = uiSelectors.isV2(activeSession) ? activeSession.locationState.currentAreaId : activeSession.currentLocation?.areaId;
    const localExits = graph.exits?.length ? graph.exits : location.exits || [];
    const discoveredAreaIds = uiSelectors.isV2(activeSession)
      ? activeSession.locationState?.discoveredAreaIds || []
      : [...(activeSession.locationState?.visitedAreaIds || []), ...localExits.map(exit => exit.id)];
    const knownAreaIds = new Set([currentAreaId, ...discoveredAreaIds].filter(Boolean));
    const areaSource = location.areas?.length ? location.areas : graph.nodes || [];
    const areas = areaSource.filter(area => knownAreaIds.has(area.id) || area.id === currentAreaId)
      .map(area => ({ ...area, mapKind: 'area', known: true, current: area.id === currentAreaId }));
    const visibleIds = new Set(areas.map(area => area.id));
    const edges = [];
    const edgeKeys = new Set();
    for (const area of areas) {
      for (const exit of area.exits || []) {
        if (!visibleIds.has(exit.id)) continue;
        const key = [area.id, exit.id].sort().join('>');
        if (edgeKeys.has(key)) continue;
        edgeKeys.add(key);
        edges.push({ from: area.id, to: exit.id });
      }
    }
    const current = areas.find(area => area.current)
      || (!areas.length ? { ...location, mapKind: 'location', current: true, exits: localExits } : null);
    const layoutNodes = areaSource.map(area => ({ ...area }));
    const layoutNodeIds = new Set(layoutNodes.map(area => area.id));
    const layoutEdges = [];
    const layoutEdgeKeys = new Set();
    layoutNodes.forEach(area => {
      (area.exits || []).forEach(exit => {
        if (!layoutNodeIds.has(exit.id)) return;
        const key = [area.id, exit.id].sort().join('>');
        if (layoutEdgeKeys.has(key)) return;
        layoutEdgeKeys.add(key);
        layoutEdges.push({ from: area.id, to: exit.id });
      });
    });
    return {
      mode: 'location',
      locationPage: false,
      simpleLocation: !areas.length,
      graphicalExits: Boolean(current && areas.length && edges.length),
      location,
      current,
      nodes: areas,
      edges,
      layoutNodes,
      layoutEdges,
      layoutRootId: location.mapRootAreaId || location.rootAreaId || areaSource[0]?.id || '',
      exits: localExits
    };
  }

  function currentSessionMapNodeId() {
    if (!activeSession) return currentLocationId;
    if (activeMapMode === 'world') return uiSelectors.isV2(activeSession) ? activeSession.locationState.currentLocationId : activeSession.currentLocation?.id;
    return uiSelectors.isV2(activeSession) ? activeSession.locationState.currentLocationId : activeSession.currentLocation?.id;
  }

  function mapCameraKey(mode = activeMapMode) {
    const sessionId = uiSelectors.sessionId(activeSession);
    if (mode === 'world') return `${sessionId}:world`;
    const locationId = uiSelectors.isV2(activeSession)
      ? activeSession.locationState.currentLocationId
      : activeSession.currentLocation?.id;
    return `${sessionId}:location:${locationId || ''}`;
  }

  function saveMapCamera() {
    if (!activeSession) return;
    mapCameraStates.set(mapCameraKey(), { scale: mapScale, panX: mapPanX, panY: mapPanY });
  }

  function applyMapCamera(camera) {
    mapScale = camera?.scale ?? 1;
    mapPanX = camera?.panX ?? 0;
    mapPanY = camera?.panY ?? 0;
    updateMapTransform();
  }

  function setActiveMapMode(mode, { render = true } = {}) {
    const nextMode = mode === 'world' ? 'world' : 'location';
    if (nextMode !== activeMapMode) {
      saveMapCamera();
      selectedMapLocationId = '';
      mapSelectionVisible = false;
      if (nextMode === 'world') activeWorldRegionId = '';
    }
    activeMapMode = nextMode;
    applyMapCamera(mapCameraStates.get(mapCameraKey()));
    $$('[data-map-mode]').forEach(button => {
      const active = button.dataset.mapMode === activeMapMode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    pendingTravelLocationId = null;
    pendingTravelKind = null;
    mapCanvas.dataset.sessionMapKey = '';
    if (render && activeSession && document.body.dataset.runtime === 'world') {
      renderMapDetail(currentSessionMapNodeId(), { select: false });
    }
  }

  function regionCoordinateBasis(regions) {
    const axis = key => {
      const values = [...new Set(regions.map(region => region[key]).filter(Number.isFinite))].sort((left, right) => left - right);
      const differences = values.slice(1).map((value, index) => value - values[index]).filter(value => value > 0);
      const step = differences.length ? Math.min(...differences) : null;
      const regular = values.length >= 3 && differences.every(value => {
        const units = value / step;
        return Math.abs(units - Math.round(units)) <= 1e-6;
      });
      return { values, step, regular };
    };
    const x = axis('x');
    const y = axis('y');
    const activeAxes = [x, y].filter(entry => entry.values.length > 1);
    const grid = activeAxes.length > 0 && activeAxes.every(entry => entry.regular);
    const fallbackSteps = activeAxes.map(entry => entry.step).filter(Number.isFinite);
    const fallbackStep = fallbackSteps.length ? Math.min(...fallbackSteps) : null;
    return {
      grid,
      xStep: grid ? x.step : fallbackStep,
      yStep: grid ? y.step : fallbackStep,
      spacing: grid ? 1 : 1.18
    };
  }

  function sessionMapPositions(model) {
    const positions = new Map();
    if (model.mode === 'world') {
      if (!model.spatial) return positions;
      const viewportWidth = Math.max(1, mapViewport.clientWidth);
      const viewportHeight = Math.max(1, mapViewport.clientHeight);
      const tileSide = Math.max(96, Math.min(viewportWidth, viewportHeight) * .32);
      const coordinateBasis = regionCoordinateBasis(model.regions || []);
      const horizontalStep = tileSide * coordinateBasis.spacing / viewportWidth * 100;
      const verticalStep = tileSide * coordinateBasis.spacing / viewportHeight * 100;
      mapCanvas.style.setProperty('--region-tile-side', tileSide + 'px');
      const currentRegion = model.currentRegion || model.regions?.find(region => region.currentRegion) || null;
      const coordinateOrigin = Number.isFinite(currentRegion?.x) && Number.isFinite(currentRegion?.y)
        ? currentRegion
        : (model.regions || []).find(region => Number.isFinite(region.x) && Number.isFinite(region.y));
      (model.regions || []).forEach(region => {
        const x = Number.isFinite(region.x) && Number.isFinite(coordinateOrigin?.x) && Number.isFinite(coordinateBasis.xStep)
          ? 50 + ((region.x - coordinateOrigin.x) / coordinateBasis.xStep) * horizontalStep
          : 50;
        const y = Number.isFinite(region.y) && Number.isFinite(coordinateOrigin?.y) && Number.isFinite(coordinateBasis.yStep)
          ? 50 - ((region.y - coordinateOrigin.y) / coordinateBasis.yStep) * verticalStep
          : 50;
        positions.set(region.id, { x, y });
      });
      const localLocations = model.locations || [];
      const regionSize = model.coordinateBasis.regionSize;
      const parseFocus = (value) => {
        const parts = String(value || '50% 50%').match(/-?\d+(?:\.\d+)?/g) || [];
        return {
          x: Math.min(1, Math.max(0, Number(parts[0] ?? 50) / 100)),
          y: Math.min(1, Math.max(0, Number(parts[1] ?? 50) / 100))
        };
      };
      const unlocatedByRegion = new Map();
      localLocations.filter(location => location.regionNode && (!Number.isFinite(location.x) || !Number.isFinite(location.y)))
        .sort((left, right) => String(left.id).localeCompare(String(right.id)))
        .forEach(location => {
          const entries = unlocatedByRegion.get(location.regionNode.id) || [];
          entries.push(location);
          unlocatedByRegion.set(location.regionNode.id, entries);
        });
      localLocations.forEach(location => {
        const region = location.regionNode;
        const regionCenter = positions.get(region?.id);
        if (!regionCenter) return;
        let pixelX;
        let pixelY;
        if (Number.isFinite(location.x) && Number.isFinite(location.y)) {
          const u = Math.min(1, Math.max(0, location.x / regionSize + .5));
          const v = Math.min(1, Math.max(0, .5 - location.y / regionSize));
          const metrics = regionImageMetrics.get(region.id);
          const focus = parseFocus(region.imageFocus);
          let renderedWidth = tileSide;
          let renderedHeight = tileSide;
          if (metrics?.width > 0 && metrics?.height > 0) {
            const coverScale = Math.max(tileSide / metrics.width, tileSide / metrics.height);
            renderedWidth = metrics.width * coverScale;
            renderedHeight = metrics.height * coverScale;
          }
          pixelX = (tileSide - renderedWidth) * focus.x + renderedWidth * u;
          pixelY = (tileSide - renderedHeight) * focus.y + renderedHeight * v;
        } else {
          const unlocated = unlocatedByRegion.get(region.id) || [];
          const index = Math.max(0, unlocated.findIndex(entry => entry.id === location.id));
          const columns = Math.min(5, Math.max(1, unlocated.length));
          pixelX = tileSide * (.12 + ((index % columns) + .5) / columns * .76);
          pixelY = tileSide * (.9 - Math.floor(index / columns) * .09);
        }
        positions.set(location.id, {
          x: regionCenter.x + (pixelX - tileSide / 2) / viewportWidth * 100,
          y: regionCenter.y + (pixelY - tileSide / 2) / viewportHeight * 100
        });
      });
      return positions;
    }
    const stableLayout = sessionRuntime.stableAreaMapLayout(
      model.layoutNodes || model.nodes,
      model.layoutEdges || model.edges,
      { rootId: model.layoutRootId }
    );
    model.nodes.forEach(node => {
      if (stableLayout[node.id]) positions.set(node.id, stableLayout[node.id]);
    });
    return positions;
  }

  function renderSessionMap() {
    const model = sessionMapModel();
    if (model.mode !== 'location') {
      mapViewport.classList.remove('has-local-map-image');
      mapViewport.querySelector('.session-local-map-image')?.remove();
    }
    if (!model.current) {
      mapCanvas.replaceChildren();
      return model;
    }
    if (model.mode === 'world' && !model.spatial) {
      const listRoot = document.createElement('div');
      listRoot.className = 'map-non-spatial-list';
      const notice = document.createElement('p');
      notice.className = 'map-non-spatial-notice';
      notice.textContent = libraryText('This world has no reliable map coordinates. Locations are shown by Realm → Region → Location.', '当前世界没有可靠地图坐标。地点按领域 → 地区 → 地点展示。');
      listRoot.append(notice);
      model.nodes.forEach(node => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'map-list-entry' + (node.current ? ' current' : '');
        button.dataset.location = node.id;
        button.innerHTML = '<strong></strong><small></small>';
        $('strong', button).textContent = node.name;
        $('small', button).textContent = node.mapKind === 'region'
          ? [node.realm, libraryText('Region', '地区')].filter(Boolean).join(' · ')
          : [node.region, libraryText('Location', '地点')].filter(Boolean).join(' · ');
        button.addEventListener('click', () => renderMapDetail(node.id));
        listRoot.append(button);
      });
      mapCanvas.replaceChildren(listRoot);
      return model;
    }
    const mapKey = [
      model.mode,
      model.current.id,
      mapViewport.clientWidth,
      mapViewport.clientHeight,
      model.coordinateBasis?.regionSize || '',
      model.location?.imageUrl || '',
      ...model.nodes.map(node => `${node.id}:${node.name}:${node.x}:${node.y}:${node.imageUrl || ''}`),
      ...model.edges.map(edge => `${edge.from}>${edge.to}`),
      ...(model.layoutNodes || []).map(node => `${node.id}:${node.x}:${node.y}`),
      ...(model.layoutEdges || []).map(edge => `${edge.from}>${edge.to}`)
    ].join('|');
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
      line.dataset.from = edge.from;
      line.dataset.to = edge.to;
      svg.append(line);
    });
    const exitIds = new Set(model.exits.map(exit => exit.id));
    const nodes = model.nodes.map(node => {
      const position = positions.get(node.id) || { x: 50, y: 50 };
      const button = document.createElement('button');
      button.type = 'button';
      if (node.mapKind === 'region') {
        const imageUrl = worldMapImageUrl(node.imageUrl);
        button.className = 'map-region-tile'
          + (imageUrl ? ' image-loading' : ' no-image')
          + (node.currentRegion ? ' current-region' : '')
          + (mapSelectionVisible && (node.id === selectedMapLocationId || node.name === selectedMapLocationId) ? ' selected' : '');
        button.dataset.location = node.id;
        button.dataset.worldX = node.x;
        button.dataset.worldY = node.y;
        button.style.setProperty('--x', position.x + '%');
        button.style.setProperty('--y', position.y + '%');
        button.style.setProperty('--region-focus', node.imageFocus || '50% 50%');
        button.setAttribute('aria-label', node.name);
        const title = document.createElement('div');
        title.className = 'map-region-title';
        referenceDisplayText(title, node.name, 'region', node.id);
        button.append(title);
        if (imageUrl) {
          const image = document.createElement('img');
          image.className = 'map-region-image';
          image.alt = '';
          image.style.objectPosition = node.imageFocus || '50% 50%';
          image.addEventListener('load', () => {
            button.classList.remove('image-loading');
            button.classList.add('image-loaded');
            const previous = regionImageMetrics.get(node.id);
            if (previous?.width === image.naturalWidth && previous?.height === image.naturalHeight) return;
            regionImageMetrics.set(node.id, { width: image.naturalWidth, height: image.naturalHeight });
            const updatedPositions = sessionMapPositions(model);
            mapCanvas.querySelectorAll('[data-location]').forEach(mapNode => {
              const updatedPosition = updatedPositions.get(mapNode.dataset.location);
              if (!updatedPosition) return;
              mapNode.style.setProperty('--x', updatedPosition.x + '%');
              mapNode.style.setProperty('--y', updatedPosition.y + '%');
            });
            updateMapTransform(mapCameraSmooth);
          }, { once: true });
          image.addEventListener('error', () => {
            button.classList.remove('image-loading');
            button.classList.add('image-failed');
            image.remove();
          }, { once: true });
          image.src = imageUrl;
          button.prepend(image);
        }
        button.addEventListener('click', () => renderMapDetail(node.id));
        button.addEventListener('pointerenter', () => updateWorldRegionActivity(node.id));
        button.addEventListener('pointerleave', event => updateWorldRegionActivity(event.relatedTarget?.closest?.('[data-region]')?.dataset.region || ''));
        button.addEventListener('focus', () => updateWorldRegionActivity(node.id));
        button.addEventListener('blur', () => updateWorldRegionActivity());
        return button;
      }
      const selectedRegionId = model.selectedRegion?.id;
      const currentRegionId = model.currentRegion?.id;
      const locationRegionId = node.regionNode?.id || '';
      const activeRegion = model.mode !== 'world'
        || locationRegionId === selectedRegionId
        || locationRegionId === currentRegionId;
      button.className = 'map-node session-map-node'
        + (node.current ? ' current' : exitIds.has(node.id) ? ' verified-exit' : ' known-area')
        + (model.mode === 'world' ? ' session-world-node session-world-location' : '')
        + (model.mode === 'location' ? ' session-local-node' : '')
        + (model.mode === 'world' && !activeRegion && !node.current ? ' inactive-region' : '')
        + (model.mode === 'world' && (!Number.isFinite(node.x) || !Number.isFinite(node.y)) ? ' unlocated-location' : '')
        + (mapSelectionVisible && node.id === selectedMapLocationId ? ' selected' : '');
      button.dataset.location = node.id;
      if (model.mode === 'world') button.dataset.region = locationRegionId;
      button.style.setProperty('--x', position.x + '%');
      button.style.setProperty('--y', position.y + '%');
      button.innerHTML = '<i></i><span><strong></strong><small></small></span>';
      if (model.mode === 'world' && node.imageUrl) {
        const image = document.createElement('img');
        image.alt = '';
        image.src = remoteImageUrl(node.imageUrl);
        image.addEventListener('error', () => image.remove(), { once: true });
        $('i', button).append(image);
      }
      referenceDisplayText($('strong', button), node.name, node.mapKind || (model.mode === 'world' ? 'location' : 'area'), node.id);
      $('small', button).textContent = node.current
        ? libraryText(model.mode === 'world' ? 'Current location' : 'Current area', model.mode === 'world' ? '当前位置' : '当前区域')
        : model.mode === 'world'
          ? node.region || libraryText('Known location', '已知地点')
          : exitIds.has(node.id) ? libraryText('Connected area', '相邻场景') : libraryText('Known area', '已知场景');
      button.addEventListener('click', () => renderMapDetail(node.id));
      if (model.mode === 'world') {
        button.addEventListener('pointerenter', () => updateWorldRegionActivity(locationRegionId));
        button.addEventListener('pointerleave', event => updateWorldRegionActivity(event.relatedTarget?.closest?.('[data-region]')?.dataset.region || ''));
        button.addEventListener('focus', () => updateWorldRegionActivity(locationRegionId));
        button.addEventListener('blur', () => updateWorldRegionActivity());
      }
      if (model.mode === 'location') {
        button.addEventListener('pointerenter', () => updateLocalAreaLabels(node.id));
        button.addEventListener('pointerleave', () => updateLocalAreaLabels());
        button.addEventListener('focus', () => updateLocalAreaLabels(node.id));
        button.addEventListener('blur', () => updateLocalAreaLabels());
      }
      return button;
    });
    const cameraKey = [
      uiSelectors.sessionId(activeSession),
      model.mode,
      model.mode === 'world' ? model.currentLocationId : model.location?.id || model.current.id
    ].join(':');
    if (mapCanvas.dataset.cameraKey !== cameraKey) {
      mapCanvas.dataset.cameraKey = cameraKey;
      const savedCamera = mapCameraStates.get(mapCameraKey(model.mode));
      if (savedCamera) {
        applyMapCamera(savedCamera);
      } else {
        mapScale = 1;
        mapPanX = 0;
        mapPanY = 0;
        if (model.mode === 'world') {
        const currentPosition = positions.get(model.currentLocationId)
          || positions.get(model.currentRegion?.id);
        if (currentPosition) {
            mapPanX = ((50 - currentPosition.x) / 100) * mapViewport.clientWidth;
            mapPanY = ((50 - currentPosition.y) / 100) * mapViewport.clientHeight;
          }
        }
        saveMapCamera();
        updateMapTransform();
      }
    }
    mapViewport.classList.remove('has-local-map-image');
    mapViewport.querySelector('.session-local-map-image')?.remove();
    let artwork = null;
    const localImageUrl = model.mode === 'location' && remoteImageUrl(model.location?.imageUrl);
    if (localImageUrl) {
      artwork = document.createElement('img');
      artwork.className = 'session-local-map-image';
      artwork.alt = '';
      artwork.draggable = false;
      artwork.addEventListener('load', () => {
        if (artwork.isConnected && activeMapMode === 'location') mapViewport.classList.add('has-local-map-image');
      }, { once: true });
      artwork.addEventListener('error', () => {
        if (artwork.isConnected) {
          mapViewport.classList.remove('has-local-map-image');
          artwork.remove();
        }
      }, { once: true });
      artwork.src = localImageUrl;
    }
    if (artwork) mapViewport.prepend(artwork);
    mapCanvas.replaceChildren(svg, ...nodes);
    updateMapTransform();
    updateLocalAreaLabels();
    return model;
  }

  function updateWorldRegionActivity(previewRegionId = '') {
    if (mapDrag) return;
    const model = sessionMapModel();
    if (model.mode !== 'world') return;
    const activeIds = new Set([
      model.currentRegion?.id,
      model.selectedRegion?.id,
      previewRegionId
    ].filter(Boolean));
    $$('.session-world-location', mapCanvas).forEach(node => {
      const active = activeIds.has(node.dataset.region)
        || node.classList.contains('current')
        || node.classList.contains('selected');
      node.classList.toggle('inactive-region', !active);
      node.classList.toggle('region-preview', Boolean(previewRegionId && node.dataset.region === previewRegionId));
    });
  }

  function updateLocalAreaLabels(previewAreaId = '') {
    if (activeMapMode !== 'location') return;
    const visibleAreaId = previewAreaId;
    $$('.session-local-node', mapCanvas).forEach(node => {
      node.classList.toggle('label-visible', node.dataset.location === visibleAreaId);
    });
  }

  function openMapEntityDetail(model, selected, { readOnly = false, hierarchy = null } = {}) {
    if (!selected) return;
    const isRegion = selected.mapKind === 'region';
    detailSheet.dataset.surface = 'map';
    const sessionHierarchy = sessionLocationHierarchy(activeSession);
    const isArea = selected.mapKind === 'area';
    const location = isArea ? model.location || {} : selected;
    const path = hierarchy || (isArea
      ? [sessionHierarchy.realmName, sessionHierarchy.regionName, sessionHierarchy.locationName]
      : [model.currentRealm, selected.region].filter(Boolean));
    const description = String(
      selected.publicDescription
      || selected.description
      || selected.summary
      || (isArea && selected.current ? sessionRuntimeContext(activeSession).storyStart?.description : '')
      || libraryText('No additional public description is available.', '暂无更多公开说明。')
    ).trim();
    const imageUrl = isRegion ? worldMapImageUrl(selected.imageUrl) : remoteImageUrl(selected.imageUrl || location.imageUrl);
    const related = isRegion ? model.locations.filter(entry => entry.regionNode?.id === selected.id).map(entry => ({ id: entry.id, name: entry.name })) : isArea
      ? (selected.exits || []).map(exit => {
          const id = typeof exit === 'string' ? exit : exit.id;
          const target = model.nodes.find(node => node.id === id);
          return { id, name: target?.name || exit.name || id };
        })
      : (selected.knownAreas || selected.areas || []).map(area => ({ id: area.id, name: area.name || area.id }));

    $('#detailSheetKicker').textContent = readOnly
      ? libraryText('Historical location', '历史地点')
      : libraryText(isRegion ? 'Region details' : isArea ? 'Area details' : 'Location details', isRegion ? '区域详情' : isArea ? '区域详情' : '地点详情');
    referenceDisplayText($('#detailSheetTitle'), selected.name, isRegion ? 'region' : isArea ? 'area' : 'location', selected.id);
    const body = $('#detailSheetBody');
    body.replaceChildren();
    const article = document.createElement('article');
    article.className = 'map-entity-detail';
    if (imageUrl) {
      const figure = document.createElement('figure');
      figure.className = 'map-entity-detail-image';
      const image = document.createElement('img');
      image.src = imageUrl;
      image.alt = selected.name;
      image.addEventListener('error', () => figure.remove(), { once: true });
      figure.append(image);
      article.append(figure);
    }
    if (path.length) {
      const pathNode = document.createElement('p');
      pathNode.className = 'map-entity-detail-hierarchy';
      pathNode.textContent = path.join(' → ');
      article.append(pathNode);
    }
    const copy = document.createElement('p');
    copy.className = 'map-entity-detail-description';
    copy.textContent = description;
    const background = document.createElement('section');
    background.className = 'map-entity-background';
    const summary = document.createElement('h3');
    summary.textContent = libraryText('Background', '背景介绍');
    background.append(summary, copy);
    article.append(background);
    if (related.length) {
      const section = document.createElement('section');
      section.className = 'map-entity-related';
      const heading = document.createElement('h3');
      heading.textContent = libraryText(isRegion ? 'Known locations' : isArea ? 'Known exits' : 'Known areas', isRegion ? '已知地点' : isArea ? '已知出口' : '已知区域');
      const list = document.createElement('ul');
      related.forEach(entry => {
        const item = document.createElement('li');
        item.dataset.entityId = entry.id;
        referenceDisplayText(item, entry.name, isRegion ? 'location' : 'area', entry.id);
        list.append(item);
      });
      section.append(heading, list);
      article.append(section);
    }
    if (!readOnly) {
      const travel = createMapTravelButton(model, selected);
      if (travel) {
        const actions = document.createElement('footer');
        actions.className = 'map-entity-actions';
        actions.append(travel);
        article.append(actions);
      }
    }
    body.append(article);
    detailSheet.hidden = false;
    document.body.classList.add('detail-open');
    $('.close-sheet', detailSheet)?.focus({ preventScroll: true });
  }

  function mapCanTravel(model, selected) {
    return Boolean(selected && !selected.current && selected.mapKind !== 'region'
      && (model.mode === 'world' || model.exits.some(exit => exit.id === selected.id)));
  }

  function createMapTravelButton(model, selected) {
    if (!mapCanTravel(model, selected)) return null;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'map-travel-button';
    button.textContent = libraryText('Travel here', '前往此处');
    button.disabled = storyBusy;
    button.addEventListener('click', event => {
      event.stopPropagation();
      showTravelConfirm(selected.id);
    });
    return button;
  }

  function mapSelectionCard() {
    let card = $('#mapSelectionCard');
    if (card) return card;
    card = document.createElement('section');
    card.id = 'mapSelectionCard';
    card.className = 'map-selection-card';
    card.hidden = true;
    card.setAttribute('aria-label', libraryText('Selected place', '选中地点'));
    card.addEventListener('pointerdown', event => event.stopPropagation());
    card.addEventListener('click', event => event.stopPropagation());
    card.addEventListener('wheel', event => event.stopPropagation(), { passive: true });
    card.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        renderMapDetail(currentSessionMapNodeId(), { select: false });
      }
    });
    mapViewport.append(card);
    return card;
  }

  function positionMapSelection(camera, width, height) {
    const card = $('#mapSelectionCard');
    if (!card || card.hidden) return;
    const anchor = [...mapCanvas.querySelectorAll('[data-location]')].find(node => node.dataset.location === card.dataset.location);
    if (!anchor) { card.hidden = true; return; }
    const x = width / 2 + camera.panX + (parseFloat(anchor.style.getPropertyValue('--x')) - 50) / 100 * width * camera.scale;
    const y = height / 2 + camera.panY + (parseFloat(anchor.style.getPropertyValue('--y')) - 50) / 100 * height * camera.scale;
    const cardWidth = Math.min(224, width - 24);
    card.style.width = cardWidth + 'px';
    card.style.left = Math.max(12, Math.min(width - cardWidth - 12, (Number.isFinite(x) ? x : width / 2) - cardWidth / 2)) + 'px';
    card.style.top = Math.max(12, Math.min(height - 190, (Number.isFinite(y) ? y : height / 2) + 22)) + 'px';
  }

  function renderMapDetail(id = currentLocationId, { select = true } = {}) {
    if (!activeSession || document.body.dataset.runtime !== 'world') return;
    pendingTravelLocationId = null;
    pendingTravelKind = null;
    mapSelectionVisible = select;
    selectedMapLocationId = select ? id : '';
    const model = renderSessionMap();
    const selected = model.nodes.find(node => node.id === id) || model.current;
    if (select && selected?.mapKind === 'region') activeWorldRegionId = selected.id;
    const current = model.mode === 'world'
      ? model.regions.find(region => region.id === activeWorldRegionId)
        || model.regions.find(region => region.currentRegion) || model.currentRegion || model.current
      : { ...model.location, knownAreas: model.nodes.filter(node => node.mapKind === 'area'), mapKind: 'location', current: true };
    const mapDetail = $('#mapDetail');
    mapDetail.className = 'map-detail session-map-detail';
    delete mapDetail.dataset.actionKind;
    mapDetail.replaceChildren();
    const card = mapSelectionCard();
    card.hidden = true;
    if (!current) return;
    currentLocationId = model.currentLocationId || model.location?.id || model.current.id;
    selectedMapLocationId = select ? selected?.id || '' : '';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'map-detail-open is-interactive';
    open.setAttribute('aria-label', libraryText(`View details for ${current.name}`, `查看${current.name}详情`));
    open.innerHTML = '<h3></h3><p class="map-detail-summary"></p>';
    referenceDisplayText($('h3', open), current.name, current.mapKind || 'location', current.id);
    $('p', open).textContent = current.summary || current.publicDescription || current.description
      || libraryText('No additional public description is available.', '暂无更多公开说明。');
    open.addEventListener('click', () => openMapEntityDetail(model, current));
    mapDetail.append(open);
    const exits = document.createElement('div');
    exits.className = 'tag-row session-map-exits';
    if (model.mode === 'location' && !model.graphicalExits) {
      (model.exits || []).forEach(exit => {
        const tag = document.createElement('span');
        tag.textContent = libraryText('Exit · ', '出口 · ') + exit.name;
        exits.append(tag);
      });
    }
    exits.hidden = !exits.childElementCount;
    mapDetail.append(exits);
    if (select && selected && selected.mapKind !== 'region') {
      card.dataset.location = selected.id;
      card.className = 'map-selection-card';
      delete card.dataset.actionKind;
      card.innerHTML = '<header><h3></h3><button type="button" data-map-action="close">×</button></header><div class="map-selection-actions"><button type="button" data-map-action="view"></button></div>';
      referenceDisplayText($('h3', card), selected.name, selected.mapKind || 'location', selected.id);
      $('[data-map-action="close"]', card).setAttribute('aria-label', libraryText('Close', '关闭'));
      $('[data-map-action="close"]', card).onclick = () => renderMapDetail(currentSessionMapNodeId(), { select: false });
      const view = $('[data-map-action="view"]', card);
      view.textContent = libraryText('View', '查看');
      view.onclick = () => openMapEntityDetail(model, selected);
      const travel = createMapTravelButton(model, selected);
      if (travel) $('.map-selection-actions', card).append(travel);
      card.hidden = false;
    }
    mapCanvas.querySelectorAll('[data-location]').forEach(node => node.classList.toggle('selected', select && node.dataset.location === selected?.id));
    updateWorldRegionActivity();
    updateLocalAreaLabels();
    updateMapTransform();
    const header = $('#mapPanel .map-header .section-kicker');
    if (header) header.textContent = uiSelectors.world(activeSession).title;
  }

  function showTravelConfirm(id) {
    const model = activeSession && document.body.dataset.runtime === 'world' ? sessionMapModel() : null;
    const sessionTarget = model?.mode === 'world'
      ? model.locations.find(location => location.id === id && !location.current)
      : sessionRuntime.locationGraph(activeSession).exits.find(area => area.id === id);
    const destinationName = sessionTarget?.name || id;
    if (!sessionTarget || storyBusy) return;
    pendingTravelLocationId = id;
    pendingTravelKind = model.mode === 'world' ? 'travel' : 'move';
    const mapDetail = !detailSheet.hidden && detailSheet.dataset.surface === 'map'
      ? $('.map-entity-actions', detailSheet) : mapSelectionCard();
    if (!mapDetail) return;
    mapDetail.classList.add('is-travel-confirm');
    mapDetail.hidden = false;
    mapDetail.dataset.actionKind = pendingTravelKind;
    mapDetail.onclick = null;
    mapDetail.innerHTML = '<span class="section-kicker"></span><div class="map-confirm-copy"><h3></h3><p></p></div><div class="map-confirm-actions"><button type="button" data-map-cancel></button><button type="button" data-map-confirm></button></div>';
    $('.section-kicker', mapDetail).textContent = pendingTravelKind === 'move'
      ? libraryText('Confirm move', '移动确认')
      : t('ui.travelConfirm', '旅行确认');
    $('[data-map-cancel]', mapDetail).textContent = t('ui.cancel', '取消');
    $('[data-map-confirm]', mapDetail).textContent = pendingTravelKind === 'move'
      ? libraryText('Confirm move', '确认移动')
      : t('ui.confirmTravel', '确认旅行');
    for (const [selector, template] of [
      ['h3', t('ui.goTo', '前往{name}')],
      ['p', t('ui.confirmLeave', '确认离开当前位置并前往{name}？')]
    ]) {
      const copy = $(selector, mapDetail);
      const parts = template.split('{name}');
      copy.replaceChildren(document.createTextNode(parts[0]));
      for (const suffix of parts.slice(1)) {
        const name = document.createElement('span');
        referenceDisplayText(name, destinationName, pendingTravelKind === 'move' ? 'area' : 'location', id);
        copy.append(name, document.createTextNode(suffix));
      }
    }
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
    pendingTravelKind = null;
    if (!activeSession) return;
    const model = sessionMapModel();
    const target = model.nodes.find(node => node.id === selected);
    if (!detailSheet.hidden && detailSheet.dataset.surface === 'map' && target) openMapEntityDetail(model, target);
    renderMapDetail(selected);
  }

  function confirmTravel() {
    if (!pendingTravelLocationId || storyBusy || !activeSession || document.body.dataset.runtime !== 'world') return;
    const id = pendingTravelLocationId;
    const travelKind = pendingTravelKind;
      const model = sessionMapModel();
      const target = model.mode === 'world'
        ? model.locations.find(location => location.id === id && !location.current)
        : sessionRuntime.locationGraph(activeSession).exits.find(area => area.id === id);
      pendingTravelLocationId = null;
      pendingTravelKind = null;
      closeDetailSheet();
      closePanels('right');
      if (!target) {
        toast(libraryText('This route is no longer available.', '这条路线当前已不可用。'), id);
        renderMapDetail(currentSessionMapNodeId());
        return;
      }
      const action = libraryText(travelKind === 'move' ? 'Move to ' : 'Travel to ', '前往') + target.name;
      void playPreparedSessionAction(action, { travelTargetId: id });
  }
  function paintWorldMapCamera(camera, width = mapViewport.clientWidth, height = mapViewport.clientHeight) {
    // Read geometry before writes. World labels never inherit a scaled ancestor.
    const side = parseFloat(mapCanvas.style.getPropertyValue('--region-tile-side')) || 96;
    const tileSize = side * camera.scale;
    const progress = Math.min(1, (camera.scale - .55) / (3.2 - .55));
    const size = MAP_LOCATION_MIN_SIZE + progress * (MAP_LOCATION_MAX_SIZE - MAP_LOCATION_MIN_SIZE);
    const fade = Math.max(0, Math.min(1, (camera.scale - 1.25) / .85));
    const opacity = fade * fade * (3 - 2 * fade);
    mapCanvas.style.transform = 'none';
    mapCanvas.dataset.worldCamera = 'true';
    for (const node of mapCanvas.querySelectorAll('.map-region-tile, .session-world-location')) {
      const region = node.classList.contains('map-region-tile');
      const x = width / 2 + camera.panX + (parseFloat(node.style.getPropertyValue('--x')) - 50) / 100 * width * camera.scale;
      const y = height / 2 + camera.panY + (parseFloat(node.style.getPropertyValue('--y')) - 50) / 100 * height * camera.scale;
      const radius = region ? tileSize / 2 : size / 2;
      const visible = x + radius >= -32 && x - radius <= width + 32
        && y + radius >= -32 && y - radius <= height + 32;
      node.hidden = !visible;
      if (!visible) continue;
      // Only screen-visible elements receive geometry changes; no inherited zoom variables.
      node.style.left = (region ? x - radius : x) + 'px';
      node.style.top = (region ? y - radius : y) + 'px';
      if (region) {
        node.style.width = tileSize + 'px';
        node.style.height = tileSize + 'px';
        const title = node.querySelector('.map-region-title');
        if (title) title.style.opacity = Math.max(0, Math.min(1, (1.65 - camera.scale) / .8));
      } else {
        const marker = node.querySelector('i');
        marker.style.transform = `translate(-50%, -50%) scale(${size / MAP_LOCATION_MAX_SIZE})`;
        const image = marker.querySelector('img');
        if (image) image.style.opacity = opacity;
        const label = node.querySelector('span');
        if (label) label.style.left = (MAP_LOCATION_MAX_SIZE / 2 + size / 2 + 7) + 'px';
      }
    }
  }

  function updateMapTransform(animate = false) {
    mapCameraSmooth = animate;
    if (mapCameraFrame !== null) return;
    let previousTime = null;
    const paint = time => {
      const target = { scale: mapScale, panX: mapPanX, panY: mapPanY };
      const previous = paintedMapCamera;
      const elapsed = previousTime === null ? 1000 / 60 : time - previousTime;
      previousTime = time;
      const blend = mapCameraSmooth && previous ? 1 - Math.exp(-elapsed / 55) : 1;
      const camera = previous ? {
        scale: previous.scale + (target.scale - previous.scale) * blend,
        panX: previous.panX + (target.panX - previous.panX) * blend,
        panY: previous.panY + (target.panY - previous.panY) * blend
      } : target;
      const settled = Math.abs(camera.scale - target.scale) < .0001
        && Math.abs(camera.panX - target.panX) < .05
        && Math.abs(camera.panY - target.panY) < .05;
      if (settled) Object.assign(camera, target);
      const width = mapViewport.clientWidth;
      const height = mapViewport.clientHeight;
      positionMapSelection(camera, width, height);
      if (activeMapMode === 'world') {
        paintWorldMapCamera(camera, width, height);
      } else {
        delete mapCanvas.dataset.worldCamera;
        mapCanvas.style.transform = `translate(${camera.panX}px, ${camera.panY}px) scale(${camera.scale})`;
      }
      if (activeMapMode !== 'world' && (!previous || previous.scale !== camera.scale)) {
        mapCanvas.style.setProperty('--map-inverse-scale', 1 / camera.scale);
      }
      paintedMapCamera = camera;
      mapCameraFrame = settled ? null : window.requestAnimationFrame(paint);
    };
    mapCameraFrame = window.requestAnimationFrame(paint);
  }

  function setMapScale(nextScale, clientX, clientY) {
    const scale = Math.min(activeMapMode === 'world' ? 6.4 : 3.2, Math.max(.55, nextScale));
    if (!Number.isFinite(scale) || scale === mapScale) return;
    if (activeMapMode === 'world' && Number.isFinite(clientX) && Number.isFinite(clientY)) {
      const bounds = mapViewport.getBoundingClientRect();
      const x = clientX - bounds.left - mapViewport.clientLeft - mapViewport.clientWidth / 2;
      const y = clientY - bounds.top - mapViewport.clientTop - mapViewport.clientHeight / 2;
      const origin = mapCameraSmooth && paintedMapCamera
        ? paintedMapCamera : { scale: mapScale, panX: mapPanX, panY: mapPanY };
      const ratio = scale / origin.scale;
      mapPanX = x - (x - origin.panX) * ratio;
      mapPanY = y - (y - origin.panY) * ratio;
    }
    mapScale = scale;
    saveMapCamera();
    updateMapTransform(true);
  }

  function handleMapWheel(event) {
    event.preventDefault();
    if (mapDrag || !event.deltaY) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? mapViewport.clientHeight : 1;
    const delta = Math.max(-240, Math.min(240, event.deltaY * unit));
    setMapScale(mapScale * Math.exp(-delta * .0015), event.clientX, event.clientY);
  }

  function beginMapDrag(event) {
    const dragButton = event.button;
    if ((dragButton !== 0 && !(activeMapMode === 'world' && dragButton === 1)) || mapDrag || event.target.closest('[data-map-action], [data-map-cancel], [data-map-confirm], .map-travel-button, .close-panel, [data-map-mode]')) return;
    if (dragButton === 1) event.preventDefault();
    // Start at the visible camera if a wheel animation is still in flight.
    if (mapCameraSmooth && paintedMapCamera) {
      mapScale = paintedMapCamera.scale;
      mapPanX = paintedMapCamera.panX;
      mapPanY = paintedMapCamera.panY;
    }
    updateMapTransform();
    suppressMapClick = false;
    mapDrag = {
      button: dragButton,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panX: mapPanX,
      panY: mapPanY,
      maxPanX: activeMapMode === 'world' ? Math.max(mapViewport.clientWidth * 4, Math.abs(mapPanX)) : 300,
      maxPanY: activeMapMode === 'world' ? Math.max(mapViewport.clientHeight * 4, Math.abs(mapPanY)) : 240,
      moved: false
    };
    if (dragButton === 1) {
      mapViewport.setPointerCapture?.(event.pointerId);
      mapViewport.classList.add('is-dragging');
    }
  }

  function moveMapDrag(event) {
    if (!mapDrag || event.pointerId !== mapDrag.pointerId) return;
    const deltaX = event.clientX - mapDrag.startX;
    const deltaY = event.clientY - mapDrag.startY;
    if (!mapDrag.moved && mapDrag.button === 0 && Math.hypot(deltaX, deltaY) < MAP_DRAG_THRESHOLD) return;
    if (!mapDrag.moved) {
      mapDrag.moved = true;
      mapViewport.classList.add('is-dragging');
      mapViewport.setPointerCapture?.(event.pointerId);
    }
    event.preventDefault();
    mapPanX = Math.max(-mapDrag.maxPanX, Math.min(mapDrag.maxPanX, mapDrag.panX + deltaX));
    mapPanY = Math.max(-mapDrag.maxPanY, Math.min(mapDrag.maxPanY, mapDrag.panY + deltaY));
    updateMapTransform();
  }

  function endMapDrag(event) {
    if (!mapDrag || event.pointerId !== mapDrag.pointerId) return;
    const moved = mapDrag.moved;
    saveMapCamera();
    mapDrag = null;
    if (mapViewport.hasPointerCapture?.(event.pointerId)) mapViewport.releasePointerCapture(event.pointerId);
    mapViewport.classList.remove('is-dragging');
    if (activeMapMode === 'world') updateWorldRegionActivity();
    if (moved) {
      suppressMapClick = true;
      window.setTimeout(() => { suppressMapClick = false; }, 0);
    }
  }

  function cancelMapDrag() {
    if (!mapDrag) return;
    const pointerId = mapDrag.pointerId;
    saveMapCamera();
    mapDrag = null;
    mapViewport.classList.remove('is-dragging');
    if (mapViewport.hasPointerCapture?.(pointerId)) mapViewport.releasePointerCapture(pointerId);
    if (activeMapMode === 'world') updateWorldRegionActivity();
  }

  function suppressDraggedMapClick(event) {
    if (!suppressMapClick) return;
    suppressMapClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function resetLocalMapSelection(event) {
    if (event.target.closest('[data-location], [data-map-action], .map-travel-button, #mapSelectionCard')) return;
    const current = sessionMapModel().current;
    if (!current) return;
    selectedMapLocationId = '';
    mapSelectionVisible = false;
    renderMapDetail(current.id, { select: false });
  }

  function handleMapResize() {
    if (!activeSession || document.body.dataset.runtime !== 'world' || !$('#mapPanel').classList.contains('is-open')) return;
    mapCanvas.dataset.sessionMapKey = '';
    renderSessionMap();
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
      if (!force) {
        selectedMapLocationId = '';
        activeWorldRegionId = '';
        mapSelectionVisible = false;
      }
      setActiveMapMode(activeMapMode);
      const session = activeSession;
      void hydrateActiveSessionFromWorld({ force: true }).catch(error => {
        if (activeSession === session) {
          toast(phaseMessage(error.phase || 'hydrate'), error.message);
          showTurnSurfaceError(error, () => hydrateActiveSessionFromWorld({ force: true }));
        }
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
  let latestSavedSessionId = '';
  const CURRENT_SESSION_STORAGE_KEY = 'text-adventure-current-session-v2';
  const LEGACY_SESSION_STORAGE_KEY = 'text-adventure-current-session-v1';
  const TURN_RECOVERY_STORAGE_KEY = 'text-adventure-turn-recovery-v1';
  const CUSTOM_CHARACTERS_STORAGE_KEY = 'text-adventure-custom-characters-v1';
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
    selectedPremadeId: '',
    selectedStoryStartId: '',
    selectedGameModeId: '',
    preparationTab: 'story',
    creatorDraft: null,
    creatorTab: 'identity',
    creatorPreview: null,
    creatorPreviewRequest: 0,
    creatorPreviewController: null,
    creatorPreviewTimer: null,
    creatorSaveBusy: false,
    targetLanguage: '',
    subtitleLanguage: '',
  };
  function readCustomCharacters() {
    try {
      const value = JSON.parse(localStorage.getItem(CUSTOM_CHARACTERS_STORAGE_KEY) || '[]');
      return Array.isArray(value) ? value : [];
    } catch { return []; }
  }
  function writeCustomCharacter(entry) {
    try {
      const entries = readCustomCharacters();
      const index = entries.findIndex(item => item.id === entry.id);
      if (index >= 0) entries[index] = entry;
      else entries.unshift(entry);
      localStorage.setItem(CUSTOM_CHARACTERS_STORAGE_KEY, JSON.stringify(entries));
      return true;
    } catch { return false; }
  }
  function customCharactersForWorld(worldKey) {
    return readCustomCharacters().filter(entry => entry.worldKey === worldKey);
  }
  let newGameSetupRequest = 0;
  let newGameListController = null;
  let newGameSetupController = null;
  let newGameWorldCatalogValid = false;
  let gameSetupStarting = false;
  let pendingOpeningSessionRollback = null;
  let contentRatingDefault = null;

  function invalidateNewGameWorldCatalog() {
    newGameWorldCatalogValid = false;
  }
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
  const sessionRuntimeContexts = new Map();

  function setSessionRuntimeContext(session, world, storyStart = null) {
    if (!session) return null;
    const sessionId = uiSelectors.sessionId(session);
    const previous = sessionRuntimeContexts.get(sessionId) || {};
    const next = { ...previous, ...(world ? { world } : {}), ...(storyStart ? { storyStart } : {}) };
    sessionRuntimeContexts.set(sessionId, next);
    return next;
  }

  function sessionRuntimeContext(session) {
    return sessionRuntimeContexts.get(uiSelectors.sessionId(session)) || {};
  }

  function resolveInitialContentRating(preferences, worldManifest) {
    if (CONTENT_RATINGS.has(preferences?.contentRatingDefault)) return preferences.contentRatingDefault;
    if (CONTENT_RATINGS.has(worldManifest?.recommendedContentRating)) return worldManifest.recommendedContentRating;
    return 'mature';
  }

  function normalizeSessionRuleDefaults(preferences = {}) {
    const source = preferences && typeof preferences === 'object' && !Array.isArray(preferences) ? preferences : {};
    const rawOffset = Number(source.readingUnitsOffsetDefault ?? source.readingUnitsOffset);
    const subtitleLanguage = source.subtitleLanguageDefault ?? source.subtitleLanguage;
    return {
      experienceFocus: EXPERIENCE_FOCUS_VALUES.has(source.experienceFocusDefault ?? source.experienceFocus)
        ? (source.experienceFocusDefault ?? source.experienceFocus)
        : 'balanced',
      gameIntensity: GAME_INTENSITY_VALUES.has(source.gameIntensityDefault ?? source.gameIntensity)
        ? (source.gameIntensityDefault ?? source.gameIntensity)
        : 'standard',
      readingUnitsOffset: Number.isInteger(rawOffset) ? Math.min(4, Math.max(-2, rawOffset)) : 0,
      contentRating: CONTENT_RATINGS.has(source.contentRatingDefault) ? source.contentRatingDefault : null,
      livingWorld: source.livingWorldDefault === true || source.livingWorld === true,
      subtitleLanguage: SUBTITLE_LANGUAGE_VALUES.has(subtitleLanguage) ? subtitleLanguage : ''
    };
  }

  function backfillPremadePlayerProjection(player, world) {
    if (!player || !world) return false;
    const premade = (world.premadeCharacters || []).find(character => character.id === player.id)
      || (world.premadeCharacters || []).find(character => character.name && character.name.toLocaleLowerCase('en') === String(player.name || '').toLocaleLowerCase('en'));
    if (!premade) return false;
    let changed = false;
    if (!hasCharacterField(player, 'archetypeName') && hasCharacterField(premade, 'archetypeName')) {
      player.archetypeName = premade.archetypeName;
      changed = true;
    }
    if (premade.progression) {
      if (!player.progression || typeof player.progression !== 'object' || Array.isArray(player.progression)) player.progression = {};
      for (const key of ['level', 'xp', 'nextLevelXp']) {
        if (!hasCharacterField(premade.progression, key)) continue;
        const current = Number(player.progression[key]);
        const source = Number(premade.progression[key]);
        const staleDefault = key === 'level'
          ? current === 1 && source > 1
          : key === 'xp'
            ? current === 0 && source !== 0
            : current === 100 && source !== 100;
        if (!hasCharacterField(player.progression, key) || staleDefault) {
          player.progression[key] = premade.progression[key];
          changed = true;
        }
      }
    }
    const sourceSkills = Array.isArray(premade.skills) ? premade.skills : [];
    if (Array.isArray(player.skills) && sourceSkills.length) {
      player.skills.forEach(skill => {
        const source = sourceSkills.find(candidate => candidate.id === skill.id || candidate.name?.toLocaleLowerCase('en') === String(skill.name || '').toLocaleLowerCase('en'));
        if (!source) return;
        for (const key of ['level', 'xp', 'nextLevelXp']) {
          if (!hasCharacterField(source, key)) continue;
          const current = Number(skill[key]);
          const sourceValue = Number(source[key]);
          const staleDefault = key === 'level'
            ? current === 1 && sourceValue > 1
            : key === 'xp'
              ? current === 0 && sourceValue !== 0
              : current === 100 && sourceValue !== 100;
          if (!hasCharacterField(skill, key) || staleDefault) {
            skill[key] = source[key];
            changed = true;
          }
        }
      });
    }
    const sourceInventory = Array.isArray(premade.inventory) ? premade.inventory : [];
    if (Array.isArray(player.inventory) && sourceInventory.length) {
      player.inventory.forEach(stack => {
        const source = sourceInventory.find(candidate => candidate.itemTemplateId === stack.itemTemplateId
          || candidate.id === stack.itemTemplateId
          || candidate.name?.toLocaleLowerCase('en') === String(stack.name || '').toLocaleLowerCase('en'));
        if (!source || !hasCharacterField(source, 'slot')) return;
        if (!stack.data || typeof stack.data !== 'object' || Array.isArray(stack.data)) stack.data = {};
        if (!hasCharacterField(stack.data, 'slot')) {
          stack.data.slot = source.slot;
          changed = true;
        }
      });
    }
    return changed;
  }

  function createPlayableSessionV2({ source, world, character, storyStart }) {
    const sessionId = sessionRuntime.createSessionId();
    const selectedIR = gmRuntime.compileStoryStartIRV2(storyStart, { selectionKey: sessionId });
    const selectedLocation = (storyStart.locations || []).find(location => location.id === selectedIR.startLocationId);
    if (!selectedLocation) throw new Error(libraryText('The story opening has no legal location.', '剧情开场没有合法地点。'));
    const selectedArea = (selectedLocation.areas || []).find(area => area.id === selectedIR.startAreaId) || null;
    if (selectedIR.startAreaId && !selectedArea) throw new Error(libraryText('The story opening has an invalid area.', '剧情开场区域无效。'));
    const frozenLocation = {
      ...selectedLocation,
      areaId: selectedIR.startAreaId,
      areaName: selectedArea?.name || '',
      summary: selectedArea?.summary || selectedLocation.summary || '',
      exits: selectedArea?.exits || selectedLocation.exits || [],
      sceneCharacters: selectedArea?.sceneCharacters || selectedLocation.sceneCharacters || []
    };
    const frozenStoryStart = {
      ...storyStart,
      startLocationId: selectedIR.startLocationId,
      startAreaId: selectedIR.startAreaId,
      currentLocation: frozenLocation,
      sceneCharacters: frozenLocation.sceneCharacters
    };
    const legacy = sessionRuntime.createSession({ id: sessionId, source, world, character, storyStart: frozenStoryStart });
    const areas = (storyStart.locations || []).flatMap(location => (location.areas || []).map(area => ({ location, area })));
    const sessionAreaOverlays = Object.fromEntries(areas.map(({ location, area }) => [area.id, {
      name: area.name || area.id,
      locationName: location.name || location.id,
      summary: area.summary || '',
      exits: area.exits || [],
      ...((area.imageUrl || location.imageUrl) ? { imageUrl: area.imageUrl || location.imageUrl } : {}),
      ...((area.imageFocus || location.imageFocus) ? { imageFocus: area.imageFocus || location.imageFocus } : {})
    }]));
    const sessionDefaults = normalizeSessionRuleDefaults(readPreferences());
    const primaryDisplayLanguage = newGameSetup.targetLanguage || uiLocale;
    const sourceLanguage = primaryDisplayLanguage;
    const translationLanguage = sameLanguage(sourceLanguage, primaryDisplayLanguage)
      ? normalizeSubtitleLanguage(newGameSetup.subtitleLanguage) : primaryDisplayLanguage;
    const result = sessionRuntime.migrateSessionV1ToV2(legacy, {
      timestamp: legacy.createdAt,
      sourceHash: `new-session:${legacy.id}`,
      knownAreaIds: areas.map(({ area }) => area.id),
      sessionAreaOverlays,
      worldRef: { id: legacy.world.id, version: legacy.world.version, hash: legacy.world.hash },
      sourceLanguage: legacy.world.language || world.sourceLanguage || 'und',
      narrativeLanguage: sourceLanguage, uiLanguage: uiLocale,
      subtitleLanguage: translationLanguage,
      experienceFocus: sessionDefaults.experienceFocus,
      gameIntensity: sessionDefaults.gameIntensity,
      readingUnitsOffset: sessionDefaults.readingUnitsOffset,
      livingWorld: sessionDefaults.livingWorld
    });
    if (result.migrationReport.status === 'blocked') throw new Error(result.migrationReport.conflicts.map(conflict => conflict.code).join(', '));
    result.session.migration = { fromVersion: null, warnings: [], conflicts: [] };
    result.session.settings.primaryDisplayLanguage = primaryDisplayLanguage;
    result.session.settings.bilingualSubtitles = Boolean(newGameSetup.subtitleLanguage);
    result.session.settings.contentRating = resolveInitialContentRating(readPreferences(), world.manifest);
    if (sessionDefaults.contentRating) result.session.settings.contentRating = sessionDefaults.contentRating;
    result.session.settings.readingUnitsOffset = sessionDefaults.readingUnitsOffset;
    result.session.settings.livingWorld = sessionDefaults.livingWorld;
    const selectedMode = world.gameModes?.find(mode => mode.id === newGameSetup.selectedGameModeId);
    if (selectedMode) result.session.settings.worldGameMode = structuredClone(selectedMode);
    result.session.worldRef.storyStartId = frozenStoryStart.id;
    const materialized = sessionRuntime.materializePlayerV2(character, { timestamp: legacy.createdAt });
    result.session.player = materialized.player;
    result.session.migration.warnings.push(...materialized.warnings);
    const validation = sessionRuntime.validateSession(result.session);
    if (validation.length) throw new Error(validation.join(' '));
    setSessionRuntimeContext(result.session, world, frozenStoryStart);
    return result.session;
  }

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

  function savedWorldQuery(ref) {
    return ref?.version && ref.hash ? '?' + new URLSearchParams({id:ref.id,version:ref.version,hash:ref.hash}) : '';
  }
  async function assertWorldReadyForSession(worldKey, ref) {
    const payload = await fetchLibraryJson(`/library/worlds/${encodeURIComponent(worldKey)}/validate` + savedWorldQuery(ref), { method: 'POST' });
    if (payload.validation?.ok && payload.validation?.mountable === true) return payload.validation;
    const details = [...(payload.validation?.errors || []), ...(payload.validation?.playableErrors || [])].slice(0, 3).join('; ');
    if (payload.validation?.packageValid === false) throw new Error(libraryText('World package is invalid. ', '世界包结构无效。') + details);
    if (payload.validation?.storyStartSummary?.playable === 0) throw new Error(libraryText('This world has no available story openings. ', '这个世界没有可用的故事开场。') + details);
    throw new Error(libraryText('World compatibility prevents starting a session. ', '世界兼容性检查阻止了会话启动。') + details);
  }

  const libraryGetRequests = new Map();
  async function fetchLibraryJson(path, { method = 'GET', body, signal } = {}) {
    if (method === 'GET' && !signal && libraryGetRequests.has(path)) return libraryGetRequests.get(path);
    const request = (async () => {
    const response = await fetch(AI_BRIDGE_URL + path, {
      method,
      signal,
      headers: {
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' })
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `Local library request failed with HTTP ${response.status}.`);
    return payload;
    })();
    if (method === 'GET' && !signal) libraryGetRequests.set(path, request);
    try { return await request; }
    finally { if (libraryGetRequests.get(path) === request) libraryGetRequests.delete(path); }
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
      $('#libraryTrashCount').textContent = String((payload.counts?.trash ?? 0) + (payload.counts?.worldTrash ?? 0));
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

  function renderLibraryWorldTrash(worlds) {
    const list = $('#libraryWorldTrashList');
    if (!worlds.length) {
      list.innerHTML = `<div class="library-list-empty">${escapeLibraryHtml(libraryText('World trash is empty.', '世界回收区为空。'))}</div>`;
      return;
    }
    list.innerHTML = worlds.map(world => `<article class="library-save-card"><span><strong>${escapeLibraryHtml(world.title)}</strong><small>${escapeLibraryHtml(world.originalKey)}</small></span><div class="library-card-actions"><button type="button" data-library-action="restore-world" data-world-trash-key="${escapeLibraryHtml(world.key)}">${escapeLibraryHtml(t('library.restore', '恢复'))}</button></div></article>`).join('');
  }

  async function refreshLibraryWorlds(selectKey = librarySelectedWorldKey) {
    const list = $('#libraryWorldList');
    list.innerHTML = `<div class="library-list-empty">${escapeLibraryHtml(libraryText('Reading worlds…', '正在读取世界……'))}</div>`;
    try {
      const payload = await fetchLibraryJson('/library/worlds');
      const worlds = payload.worlds || [];
      if (selectKey && worlds.some(world => world.key === selectKey)) librarySelectedWorldKey = selectKey;
      else if (librarySelectedWorldKey && !worlds.some(world => world.key === librarySelectedWorldKey)) {
        librarySelectedWorldKey = '';
        closeLibraryWorldDetail();
      }
      renderLibraryWorldList(worlds);
      renderLibraryWorldTrash(payload.trash || []);
      if (librarySelectedWorldKey && !$('#worldDetailLayer').hidden) await openLibraryWorld(librarySelectedWorldKey);
    } catch (error) {
      list.innerHTML = `<div class="library-list-empty">${escapeLibraryHtml(error.message)}</div>`;
      $('#libraryWorldTrashList').innerHTML = '';
    }
  }


  const resourceIconStates = new Map();
  const resourceIconLoads = new Map();
  const resourceIconAssignments = new Map();
  const resourceIconErrors = new Map();
  function activeResourceIconWorld() {
    return activeSession ? uiSelectors.world(activeSession).id : '';
  }
  function applyResourceMeterIcon(row) {
    const state = resourceIconStates.get(activeResourceIconWorld());
    const entry = state?.resources?.find(item => item.id === row.dataset.resourceId);
    row.dataset.resourceIcon = entry?.iconId || 'unknown';
    $('.resource-meter-icon', row).innerHTML = globalThis.TextAdventureResourceIcons.svg(row.dataset.resourceIcon);
  }
  function applyResourceIconState(reference, state) {
    resourceIconStates.set(reference, state);
    resourceIconStates.set(state.worldId, state);
    resourceIconErrors.delete(reference);
    resourceIconErrors.delete(state.worldId);
    if ([reference, state.worldId].includes(activeResourceIconWorld())) {
      $$('.resource-meter-row').forEach(applyResourceMeterIcon);
    }
    renderResourceIconManager();
    return state;
  }
  async function resourceIconRequest(reference, operation = '', body) {
    const route = '/library/worlds/' + encodeURIComponent(reference) + '/resource-icons' + operation;
    let result;
    if (operation === '/assign') {
      const response = await fetchAiBridge(route, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
      });
      result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Resource icon assignment failed.');
    } else {
      result = await fetchLibraryJson(route, body === undefined ? {} : { method: 'POST', body });
    }
    return applyResourceIconState(reference, result);
  }
  async function loadResourceIcons(reference) {
    if (resourceIconLoads.has(reference)) return resourceIconLoads.get(reference);
    const task = resourceIconRequest(reference).catch(error => {
      resourceIconErrors.set(reference, error.message);
      renderResourceIconManager();
      throw error;
    }).finally(() => resourceIconLoads.delete(reference));
    resourceIconLoads.set(reference, task);
    return task;
  }
  async function assignWorldResourceIcons(reference, mode = 'automatic') {
    if (resourceIconAssignments.has(reference)) return resourceIconAssignments.get(reference);
    const task = Promise.resolve().then(async () => {
      await ensureAiRequestConfiguration();
      return resourceIconRequest(reference, '/assign', { ...getAuxiliaryRequestOptions(), mode });
    }).catch(error => {
      resourceIconErrors.set(reference, error.message);
      throw error;
    }).finally(() => {
      resourceIconAssignments.delete(reference);
      const state = resourceIconStates.get(reference);
      if (state) state.assigning = false;
      renderResourceIconManager();
      void fetchAiBridgeJson('/usage').then(renderAiUsage).catch(() => {});
    });
    resourceIconAssignments.set(reference, task);
    renderResourceIconManager();
    return task;
  }
  async function ensureWorldResourceIcons(reference) {
    if (!reference) return;
    const state = await loadResourceIcons(reference);
    if ((state.needsAutomatic || state.assigning) && !resourceIconErrors.has(reference)) {
      await assignWorldResourceIcons(reference);
    }
  }
  function renderResourceIconManager() {
    const root = $('#resourceIconManager');
    if (!root || !dictionaryWorld) return;
    const reference = dictionaryWorld.id || dictionaryWorld.key;
    const state = resourceIconStates.get(reference);
    const busy = resourceIconAssignments.has(reference) || state?.assigning;
    const error = resourceIconErrors.get(reference);
    const status = $('#resourceIconStatus');
    if (status) status.textContent = error
      ? libraryText('Assignment failed: ', '分配未完成：') + error
      : busy ? libraryText('Assigning in the background…', '正在后台分配……')
      : !state ? libraryText('Reading configuration…', '正在读取配置……')
      : libraryText('Saved locally · Manual selections take priority.', '本地保存 · 手动选择优先。');
    root.innerHTML = state ? state.resources.map(row => `
      <div class="resource-icon-setting-row">
        <span class="resource-icon-preview" aria-hidden="true">${globalThis.TextAdventureResourceIcons.svg(row.iconId)}</span>
        <span><strong>${escapeLibraryHtml(row.name)}</strong><small>${escapeLibraryHtml(row.id)} · ${row.source === 'manual' ? libraryText('Manual', '手动') : row.source === 'automatic' ? libraryText('Automatic', '自动') : row.error ? libraryText('Retry needed', '待重试') : libraryText('Unassigned', '未分配')}</small></span>
        <select data-resource-icon-id="${escapeLibraryHtml(row.id)}" aria-label="${escapeLibraryHtml(row.name)}">
          <option value="" ${row.iconId === 'unknown' ? 'selected' : ''} disabled>${libraryText('Unassigned', '未分配')}</option>
          ${globalThis.TextAdventureResourceIcons.catalog.map(icon => `<option value="${icon.id}" ${icon.id === row.iconId ? 'selected' : ''}>${escapeLibraryHtml(libraryText(icon.id, icon.label))}</option>`).join('')}
        </select>
        <button type="button" data-resource-icon-reset="${escapeLibraryHtml(row.id)}" ${row.source !== 'manual' ? 'disabled' : ''}>${libraryText('Automatic', '恢复自动')}</button>
      </div>`).join('') || '<p>' + libraryText('No resources defined.', '这个世界包没有资源定义。') + '</p>' : '';
    $$('[data-resource-icon-action]').forEach(button => { button.disabled = Boolean(busy || !state || !state.resources.length); });
  }
  async function changeResourceIcon(id, iconId) {
    const reference = dictionaryWorld.id || dictionaryWorld.key;
    await resourceIconRequest(reference, '', { id, iconId });
    if (iconId === null) await assignWorldResourceIcons(reference);
  }

  const translationStores = new Map();
  const translationStoreReady = new Set();
  const translationStoreErrors = new Map();
  const translationMigrations = new Set();
  let translationDiskWrites = Promise.resolve();
  async function translationStoreRequest(worldId, body) {
    const response = await fetchAiBridge('/library/worlds/' + encodeURIComponent(worldId) + '/translations', body ? {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    } : {});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '译文文件读写失败');
    return result;
  }
  function persistWorldTranslationEntries(entries) {
    const write = translationDiskWrites.catch(() => {}).then(async () => {
      const worlds = new Map();
      for (const row of entries) {
        const scope = JSON.parse(row.scope);
        if (typeof scope !== 'string' || !scope.startsWith('world:')) continue;
        const id = scope.slice(6).split(':session:')[0];
        if (!worlds.has(id)) worlds.set(id, []);
        worlds.get(id).push(row);
      }
      const encoder = new TextEncoder();
      const budget = 240 * 1024;
      for (const [id, rows] of worlds) {
        let chunk = [];
        let bytes = encoder.encode(JSON.stringify({ entries: [] })).length;
        for (const row of rows) {
          const size = encoder.encode(JSON.stringify(row)).length;
          if (size + 14 > budget) throw new Error('单条译文过大，无法保存。');
          if (chunk.length && bytes + size + 1 > budget) {
            await translationStoreRequest(id, { entries: chunk });
            chunk = []; bytes = 14;
          }
          bytes += size + (chunk.length ? 1 : 0);
          chunk.push(row);
        }
        if (chunk.length) await translationStoreRequest(id, { entries: chunk });
      }
    });
    translationDiskWrites = write;
    return write;
  }
  function ensureTranslationStore(world) {
    const id = world.id || world.key;
    if (translationStores.has(id)) return translationStores.get(id);
    translationStoreErrors.delete(id);
    const load = (async () => {
      const saved = await translationStoreRequest(id);
      const scope = 'world:' + id;
      const local = displayTranslationService.exportEntries().filter(row => {
        const value = JSON.parse(row.scope); return value === scope || value.startsWith(scope + ':session:');
      });
      const migrationKey = 'tas-translation-migration:' + id;
      let migrating = translationMigrations.has(id);
      try { migrating ||= localStorage.getItem(migrationKey) === 'pending'; } catch {}
      if ((!saved.exists || migrating) && local.length) {
        translationMigrations.add(id);
        try { localStorage.setItem(migrationKey, 'pending'); } catch {}
        const savedIds = new Set((saved.entries || []).map(row => row.id));
        const missing = local.filter(row => !savedIds.has(row.id));
        await persistWorldTranslationEntries(missing);
        translationMigrations.delete(id);
        try { localStorage.removeItem(migrationKey); } catch {}
        if (saved.exists) displayTranslationService.replaceEntries(scope, [...saved.entries, ...missing]);
      } else if (saved.exists) displayTranslationService.replaceEntries(scope, saved.entries);
      displayTranslationView?.resetProjection();
      translationStoreReady.add(id);
      void displayTranslationService.flush();
      renderTranslationDictionary();
    })().catch(error => { translationStores.delete(id); translationStoreErrors.set(id, error.message); refreshDisplayTranslationStatus(); toast('译文文件未能载入', error.message); throw error; });
    translationStores.set(id, load);
    return load;
  }
  let dictionaryWorld = null;
  let dictionaryPage = 0;
  const dictionarySelection = new Set();
  // Classification is for review/removal only; never delete source data by a heuristic.
  function legacyTranslationUiEntry(row) {
    if (row.kind !== 'text') return false;
    const source = String(row.source || '').trim();
    if (['头像 URL', '输入一个持久的 HTTP(S) 图片地址。', 'Portrait URL', 'Add a durable HTTP(S) image address for this character.'].includes(source)) return true;
    const parts = source.split(/\s*·\s*/u);
    return parts.length > 1 && (parts.every(part => /^[a-z][a-z_]*$/u.test(part))
      || parts.every(part => /^[a-z][a-z_]*:\s*[+-]?\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?$/u.test(part)));
  }

  function renderTranslationDictionary() {
    const list = $('#translationDictionaryRows');
    if (!list || !dictionaryWorld || $('[data-world-detail-panel="dictionary"]')?.hidden) return;
    const query = ($('#translationDictionaryQuery').value || '').trim().toLowerCase();
    const kind = $('#translationDictionaryKind').value;
    const state = $('#translationDictionaryState').value;
    const language = $('#translationDictionaryLanguage').value;
    const rows = (displayTranslationService?.listEntries('world:' + (dictionaryWorld.id || dictionaryWorld.key)) || [])
      .filter(row => (!kind || (kind === 'legacy-ui' ? legacyTranslationUiEntry(row) : row.kind === kind)) && (!state || row.state === state) && (!language || row.language === language)
        && (!query || (row.source + ' ' + row.text).toLowerCase().includes(query)));
    const states = { translated: '已翻译', failed: '待重试', queued: '排队中', translating: '翻译中', removed: '已删除' };
    dictionaryPage = Math.min(dictionaryPage, Math.max(0, Math.ceil(rows.length / 50) - 1));
    const pageRows = rows.slice(dictionaryPage * 50, (dictionaryPage + 1) * 50);
    list.innerHTML = pageRows.map(row => '<label class="translation-dictionary-row"><input type="checkbox" data-dictionary-id="' + escapeLibraryHtml(row.id) + '"' + (dictionarySelection.has(row.id) ? ' checked' : '') + '><span><small>' + escapeLibraryHtml((legacyTranslationUiEntry(row) ? '旧界面内容（建议删除）' : row.kind === 'name' ? '名称 / 术语' : '说明 / 正文') + ' · ' + (row.language === 'en' ? 'English' : '中文') + ' · ' + states[row.state]) + '</small><span class="translation-dictionary-pair"><span>' + escapeLibraryHtml(row.source) + '</span><span>' + escapeLibraryHtml(row.text || '暂无译文') + '</span></span></span></label>').join('') || '<p>没有符合条件的译文。</p>';
    $('#translationDictionarySummary').textContent = rows.length + ' 条 · 已选 ' + dictionarySelection.size + ' 条 · 第 ' + (dictionaryPage + 1) + ' / ' + Math.max(1, Math.ceil(rows.length / 50)) + ' 页';
    for (const action of ['remove', 'retry']) $('[data-dictionary-action="' + action + '"]').disabled = !dictionarySelection.size;
    $('[data-dictionary-action="previous"]').disabled = dictionaryPage === 0;
    $('[data-dictionary-action="next"]').disabled = (dictionaryPage + 1) * 50 >= rows.length;
  }

  async function handleDictionaryAction(action) {
    if (action === 'select') { $$('[data-dictionary-id]').forEach(node => dictionarySelection.add(node.dataset.dictionaryId)); }
    else if (action === 'clear') dictionarySelection.clear();
    else if (action === 'previous') dictionaryPage -= 1;
    else if (action === 'next') dictionaryPage += 1;
    else if (action === 'remove' || action === 'retry') {
      await ensureTranslationStore(dictionaryWorld);
      const scope = 'world:' + (dictionaryWorld.id || dictionaryWorld.key);
      if (action === 'retry') {
        if (displayTranslationService.listEntries(scope).some(row => dictionarySelection.has(row.id) && legacyTranslationUiEntry(row))) { toast('旧界面内容无需重译', '请删除这些旧记录；名称会按独立词条自动复用。'); return; }
        if (!translationTaskEnabled()) { toast('资料翻译已关闭', '请先在显示设置中开启自动翻译资料。'); return; }
        const job = displayTranslationJob;
        const status = displayTranslationService.status();
        if (job && job.scope !== scope && (status.active || status.pending || status.failed)
            && !window.confirm('是否停止“' + job.title + '”的剩余翻译，重新翻译当前世界选中的条目？已有译文会保留。')) return;
        if (!job || job.scope !== scope) {
          displayTranslationService.stop();
          displayTranslationService.discardPending();
          displayTranslationService.resetProgress();
          displayTranslationJob = { world: dictionaryWorld, scope, title: dictionaryWorld.title, entries: new Map() };
        }
      }
      const chosenIds = [...dictionarySelection];
      const count = displayTranslationService.manageEntries(scope, chosenIds, 'remove');
      await translationDiskWrites.catch(() => {});
      await translationStoreRequest(dictionaryWorld.id || dictionaryWorld.key, { remove: chosenIds });
      if (action === 'retry') displayTranslationService.manageEntries(scope, chosenIds, 'retry');
      dictionarySelection.clear();
      displayTranslationView?.resetProjection();
      toast(action === 'retry' ? '已加入重新翻译队列' : '已删除译文', count + ' 条');
    }
    renderTranslationDictionary();
  }

  function renderLibraryWorldDetail(world) {
    dictionaryWorld = world;
    dictionaryPage = 0;
    dictionarySelection.clear();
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
          <button type="button" role="tab" aria-selected="false" data-world-detail-tab="dictionary">译文词典</button>
        </nav>
        <section class="world-detail-tab-panel active" role="tabpanel" data-world-detail-panel="overview">
          <div class="world-detail-overview-layout">
            <main class="world-detail-overview-main">
              <section class="world-detail-section world-detail-description-block">
                <h3>${escapeLibraryHtml(libraryText('About this world', '世界简介'))}</h3>
                <p class="world-detail-description">${escapeLibraryHtml(world.description || libraryText('No world description is available.', '这个世界包暂未提供基本描述。'))}</p>
              </section>
              <section class="world-detail-section resource-icon-settings" data-display-original>
                <h3>${escapeLibraryHtml(libraryText("Resource icons", "资源图标"))}</h3>
                <p id="resourceIconStatus" class="library-status-copy" aria-live="polite"></p>
                <div id="resourceIconManager"></div>
                <div class="resource-icon-actions">
                  <button type="button" data-resource-icon-action="missing">${libraryText("Retry missing icons", "重试缺失图标")}</button>
                  <button type="button" data-resource-icon-action="all">${libraryText("Reassign automatic icons", "重新自动分配")}</button>
                </div>
              </section>
            </main>
            <aside class="world-detail-sidebar">
              <section class="world-detail-info-card">
                <h3>${escapeLibraryHtml(libraryText('World', '世界信息'))}</h3>
                <dl>
                  <div><dt>${escapeLibraryHtml(libraryText('Version', '版本'))}</dt><dd>${escapeLibraryHtml(world.worldVersion)}</dd></div>
                  <div><dt>${escapeLibraryHtml(libraryText('Language', '语言'))}</dt><dd>${escapeLibraryHtml(world.language)}</dd></div>
                  <div><dt>${escapeLibraryHtml(libraryText('Entities', '实体'))}</dt><dd>${escapeLibraryHtml(String(counts.entities ?? 0))}</dd></div>
                  <div><dt>${escapeLibraryHtml(libraryText('Areas', '区域'))}</dt><dd>${escapeLibraryHtml(String(counts.areas ?? 0))}</dd></div>
                  <div><dt>${escapeLibraryHtml(libraryText('Lore files', '知识文档'))}</dt><dd>${escapeLibraryHtml(String(counts.loreDocuments ?? 0))}</dd></div>
                  ${world.ruleCoverage ? ['triggers','questTriggers'].map(key=>{
                    const row=world.ruleCoverage[key];
                    return '<div><dt>'+escapeLibraryHtml(key==='triggers' ? libraryText('Compiled triggers','已编译触发器') : libraryText('Quest triggers','任务触发器'))+
                      '</dt><dd>'+escapeLibraryHtml(row.active+' / '+row.total)+'</dd></div>';
                  }).join('') : ''}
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
        <section class="world-detail-tab-panel translation-dictionary" role="tabpanel" data-world-detail-panel="dictionary" hidden data-display-original>
          <p>管理当前世界 translations/dictionary.json 中保存的资料译文。重新翻译会使用辅助 AI；删除仅影响译文缓存。内置固定术语不在此列表中。</p>
          <div class="translation-dictionary-filters">
            <input type="search" id="translationDictionaryQuery" placeholder="搜索原文或译文" aria-label="搜索原文或译文">
            <select id="translationDictionaryKind" aria-label="译文种类"><option value="">全部种类</option><option value="name">名称 / 术语</option><option value="text">说明 / 正文</option><option value="legacy-ui">旧界面内容</option></select>
            <select id="translationDictionaryState" aria-label="翻译状态"><option value="">全部状态</option><option value="translated">已翻译</option><option value="failed">待重试</option><option value="queued">排队中</option><option value="translating">翻译中</option><option value="removed">已删除</option></select>
            <select id="translationDictionaryLanguage" aria-label="目标语言"><option value="">全部语言</option><option value="zh-CN">中文</option><option value="en">English</option></select>
          </div>
          <div class="translation-dictionary-actions"><button type="button" data-dictionary-action="select">选择本页</button><button type="button" data-dictionary-action="clear">取消选择</button><button type="button" data-dictionary-action="retry">重新翻译所选</button><button type="button" data-dictionary-action="remove">删除所选译文</button></div>
          <p id="translationDictionarySummary" aria-live="polite"></p>
          <div id="translationDictionaryRows"></div>
          <div class="translation-dictionary-actions"><button type="button" data-dictionary-action="previous">上一页</button><button type="button" data-dictionary-action="next">下一页</button></div>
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
    renderResourceIconManager();
    void loadResourceIcons(world.id || world.key).catch(() => {});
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
    if (tab === 'dictionary') { renderTranslationDictionary(); void ensureTranslationStore(dictionaryWorld).catch(() => {}); }
    if (tab === 'content' && !libraryWorldEntitiesLoaded) searchLibraryEntities({ page: 1 });
    if (tab === 'content' || tab === 'dictionary') {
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
    let dependencies;
    try { dependencies = await fetchLibraryJson(`/library/worlds/${encodeURIComponent(worldKey)}/dependencies`); }
    catch (error) { toast(libraryText('Unable to check dependent saves', '无法检查关联存档'), error.message); return; }
    const count = dependencies.dependentSaveCount || 0;
    const confirmed = window.confirm(libraryText(
      `Move “${worldTitle}” to worlds/.trash/? ${count} active save(s) depend on it and will require restoration before loading.`,
      `将“${worldTitle}”移入 worlds/.trash/？有 ${count} 个存档依赖它，恢复世界前无法载入。`
    ));
    if (!confirmed) return;
    const statusNode = $('#libraryValidationStatus');
    button.disabled = true;
    setLibraryStatus(statusNode, libraryText('Moving world to trash…', '正在将世界移入回收站……'));
    try {
      await fetchLibraryJson(`/library/worlds/${encodeURIComponent(worldKey)}/trash`, { method: 'POST' });
      invalidateNewGameWorldCatalog();
      librarySelectedWorldKey = '';
      closeLibraryWorldDetail();
      await Promise.all([refreshLibraryWorlds(''), refreshLibraryOverview()]);
    } catch (error) {
      setLibraryStatus(statusNode, error.message, 'error');
      button.disabled = false;
    }
  }

  async function restoreLibraryWorld(button) {
    button.disabled = true;
    try {
      await fetchLibraryJson('/library/worlds/restore', { method: 'POST', body: { trashKey: button.dataset.worldTrashKey } });
      invalidateNewGameWorldCatalog();
      await Promise.all([refreshLibraryWorlds(''), refreshLibraryOverview()]);
    } catch (error) {
      toast(libraryText('World restore failed', '世界恢复失败'), error.message);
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
      $('#libraryImportFileName').textContent = t('library.chooseJsonHint', '选择世界文件（.json）');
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
      setLibraryStatus(statusNode, libraryText('Choose a valid world file (.json) first.', '请先选择有效的世界文件（.json）。'), 'error');
      return;
    }
    submitButton.disabled = true;
    setLibraryStatus(statusNode, libraryText('Converting and validating…', '正在转换并验证……'));
    try {
      const payload = await fetchLibraryJson('/library/worlds/import', {
        method: 'POST',
        body: {
          sourceText: libraryImportSourceText,
          fileName: $('#libraryImportFile').files?.[0]?.name || 'world.json',
          id: $('#libraryImportId').value,
          title: $('#libraryImportTitle').value,
          worldVersion: $('#libraryImportVersion').value,
          language: $('#libraryImportLanguage').value,
          refresh: $('#libraryImportRefresh').checked
        }
      });
      invalidateNewGameWorldCatalog();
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
          ${!trash && save.canCheckUpgrade ? `<button type="button" data-library-action="world-upgrade" data-save-id="${escapeLibraryHtml(save.id)}">${escapeLibraryHtml(libraryText('Upgrade a copy', '迁移副本'))}</button>` : ''}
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
    if (activeSaveRequest || portraitEditorSaving) return activeSaveRequest;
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
        await runtimeV2Ready;
        let payload = await fetchLibraryJson(`/library/saves/${encodeURIComponent(saveId)}`);
        let storedState = payload.save?.state;
        const storedSaveId = payload.save?.metadata?.id;
        const savedWorld = storedState?.formatVersion === 2 ? storedState.worldRef : storedState?.world;
        if (!savedWorld?.id) throw new Error(libraryText('The save has no world identity.', '存档缺少世界包身份。'));
        const worldKey = savedWorld.key || savedWorld.id;
        await assertWorldReadyForSession(worldKey,savedWorld);
        const worldPayload = await fetchLibraryJson(`/library/worlds/${encodeURIComponent(worldKey)}` + savedWorldQuery(savedWorld));
        const legacyStoryStartId = storedState?.storyStart?.id || storedState?.worldRef?.storyStartId;
        if (storedState?.format === sessionRuntime.SESSION_FORMAT && storedState?.formatVersion === 1) {
          const knownAreaIds = (worldPayload.world.storyStarts || []).flatMap(start => (start.locations || []).flatMap(location => (location.areas || []).map(area => area.id)));
          payload = await fetchLibraryJson(`/library/saves/${encodeURIComponent(saveId)}/migrate-v2`, {
            method: 'POST',
            body: { timestamp: new Date().toISOString(), knownAreaIds, worldRef: { id: worldPayload.world.id, version: worldPayload.world.worldVersion, hash: worldPayload.world.sourceHash } }
          });
          storedState = payload.save?.state;
        }
        const loadableState = storedState?.format === sessionRuntime.SESSION_FORMAT && storedSaveId && storedState.formatVersion !== 2
          ? { ...storedState, id: storedSaveId }
          : storedState;
        const session = sessionRuntime.normalizeSession(loadableState);
        await restoreStoryMemory(session);
        sessionRuntime.hydrateSession(session, worldPayload.world);
        backfillPremadePlayerProjection(session.player, worldPayload.world);
        if (storedState?.format !== sessionRuntime.SESSION_FORMAT) {
          session.world.version ||= worldPayload.world.worldVersion || '';
          session.world.hash ||= worldPayload.world.sourceHash || '';
        }
        const errors = sessionRuntime.validateSession(session);
        if (errors.length) throw new Error(errors.join(' '));
        const compatibility = sessionRuntime.checkWorldCompatibility(session, worldPayload.world);
        if (!compatibility.compatible) throw new Error(libraryText('This save cannot use the installed world package. ', '该存档与当前安装的世界包不兼容。') + compatibility.reason);
        const storyStart = worldPayload.world.storyStarts?.find(start => start.id === legacyStoryStartId) || null;
        setSessionRuntimeContext(session, worldPayload.world, storyStart);
        activeSession = session;
        lastCheckpointAt = payload.save?.metadata?.updatedAt || lastCheckpointAt;
        savePreferences();
        persistActiveSession();
        // This load already hydrated the session from the installed world above.
        hydratedWorldSessionIds.add(uiSelectors.sessionId(session));
        enterPreparedSession();
        return;
      } else if (action === 'world-upgrade') {
        const endpoint='/library/saves/'+encodeURIComponent(saveId)+'/world-upgrade';
        const {report}=await fetchLibraryJson(endpoint);
        if (!report.compatible) throw new Error(libraryText('Cannot migrate yet. ', '暂时无法迁移。')+report.missing.join('、'));
        const versions=report.from.version+' → '+report.to.version;
        const confirmed=window.confirm(libraryText(
          `Create a copy for ${versions}? The original stays playable. New rules apply going forward. Prior turns cannot be rewritten in the copy.`,
          `将进度复制到 ${versions}？发现 ${report.added} 个新增条目。原档仍可继续，副本从下一轮使用新版规则。已有角色和任务保留原进度，副本不能重写迁移前的正文。`));
        if (!confirmed) { button.disabled=false; return; }
        await fetchLibraryJson(endpoint,{method:'POST',body:{...report.to,revision:report.revision,fromHash:report.from.hash}});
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

  async function refreshMainMenuLatestSave() {
    const continueButton = $('#continueSession');
    continueButton.disabled = true;
    continueButton.setAttribute('aria-disabled', 'true');
    delete continueButton.dataset.saveId;
    latestSavedSessionId = '';
    try {
      const payload = await fetchLibraryJson('/library/saves');
      const latest = (payload.saves || []).find(save => save?.status === 'ready');
      if (!latest) {
        $('#continueSessionHint').textContent = t('menu.continueEmpty', '当前没有可恢复的会话');
        return;
      }
      latestSavedSessionId = latest.id;
      continueButton.dataset.libraryAction = 'load';
      continueButton.dataset.saveId = latest.id;
      continueButton.disabled = false;
      continueButton.setAttribute('aria-disabled', 'false');
      $('#continueSessionHint').textContent = libraryText(
        `${latest.title} · ${latest.worldId || 'Unknown world'} · Turn ${latest.currentTurn ?? '?'}`,
        `${latest.title} · ${latest.worldId || '未知世界'} · 第 ${latest.currentTurn ?? '?'} 回合`
      );
    } catch (error) {
      $('#continueSessionHint').textContent = libraryText('Unable to read saved games', '无法读取存档');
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
    $('#libraryWorldTrashList').addEventListener('click', event => {
      const button = event.target.closest('[data-library-action="restore-world"]');
      if (button) restoreLibraryWorld(button);
    });
    $('#libraryWorldDetail').addEventListener('submit', event => {
      if (event.target.id !== 'libraryEntitySearch') return;
      event.preventDefault();
      searchLibraryEntities({ page: 1 });
    });
    $('#libraryWorldDetail').addEventListener('input', event => {
      if (event.target.id === 'translationDictionaryQuery') { dictionaryPage = 0; renderTranslationDictionary(); }
    });
    $('#libraryWorldDetail').addEventListener('change', event => {
      if (event.target.dataset.resourceIconId) {
        void changeResourceIcon(event.target.dataset.resourceIconId, event.target.value)
          .catch(error => toast(libraryText('Icon not saved', '图标未保存'), error.message));
        return;
      }
      if (event.target.dataset.dictionaryId) {
        if (event.target.checked) dictionarySelection.add(event.target.dataset.dictionaryId);
        else dictionarySelection.delete(event.target.dataset.dictionaryId);
        renderTranslationDictionary();
      }
      if (event.target.id.startsWith('translationDictionary')) { dictionaryPage = 0; renderTranslationDictionary(); }
      if (event.target.id === 'libraryEntityKind') searchLibraryEntities({ page: 1 });
    });
    $('#libraryWorldDetail').addEventListener('click', event => {
      const iconAction = event.target.closest('[data-resource-icon-action]');
      const iconReset = event.target.closest('[data-resource-icon-reset]');
      if (iconAction || iconReset) {
        const task = iconReset ? changeResourceIcon(iconReset.dataset.resourceIconReset, null)
          : assignWorldResourceIcons(dictionaryWorld.id || dictionaryWorld.key, iconAction.dataset.resourceIconAction);
        void task.catch(error => toast(libraryText('Icon assignment failed', '图标分配未完成'), error.message));
        return;
      }
      const dictionaryAction = event.target.closest('[data-dictionary-action]');
      if (dictionaryAction) { void handleDictionaryAction(dictionaryAction.dataset.dictionaryAction).catch(error => toast('译文操作未完成', error.message)); return; }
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
    if (/^tas-cover:[\w.%-]+$/.test(url)) return AI_BRIDGE_URL + '/library/worlds/' + url.slice(10) + '/external-cover';
    return /^https?:\/\//i.test(url) ? url : '';
  }

  const MANAGED_PORTRAIT_KEY = 'player-portrait';
  const PORTRAIT_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
  const MAX_PORTRAIT_BYTES = 8 * 1024 * 1024;

  function managedPortraitUrl(character) {
    const reference = character?.portraitAsset;
    const sessionId = activeSession ? uiSelectors.sessionId(activeSession) : '';
    if (!reference || reference.key !== MANAGED_PORTRAIT_KEY || !PORTRAIT_MIME_TYPES.has(String(reference.mimeType || '').toLocaleLowerCase('en')) || !sessionId) return '';
    return `${AI_BRIDGE_URL}/library/saves/${encodeURIComponent(sessionId)}/assets/${encodeURIComponent(MANAGED_PORTRAIT_KEY)}`;
  }

  function characterPortraitSource(character) {
    const resolved = characterPortraitPresentation(character);
    return managedPortraitUrl(character) || remoteImageUrl(resolved.url || character?.portraitUrl);
  }

  function characterPortraitPresentation(character) {
    return globalThis.TextAdventurePresentationResolver?.actorPortrait(character, sessionRuntimeContext(activeSession)) || { url: character?.portraitUrl || '', focus: character?.portraitFocus || '50% 35%' };
  }

  function portraitInitial(name) {
    return String(name || '').trim().slice(0, 1).toLocaleUpperCase() || '•';
  }

  function renderPortraitPresentation(node, { source = '', initial = '•', focus = '50% 35%', statusNode = null, alt = '', onState = null } = {}) {
    if (!node) return;
    node.querySelectorAll('img[data-portrait-image]').forEach(image => image.remove());
    node.classList.remove('has-portrait', 'is-loading', 'is-loaded', 'is-broken', 'portrait-placeholder');
    node.style.setProperty('--portrait', 'none');
    node.style.setProperty('--portrait-focus', sessionRuntime.imageFocus(focus, '50% 35%'));
    const initialNode = node.querySelector('[data-portrait-initial]') || node.querySelector('.party-initial') || node.querySelector('#profileInitial');
    if (initialNode) initialNode.textContent = '';
    if (statusNode) {
      delete statusNode.dataset.i18n;
      statusNode.hidden = true;
      statusNode.textContent = '';
    }
    const safeSource = String(source || '').trim();
    if (!safeSource) {
      node.classList.add('portrait-placeholder');
      onState?.('empty');
      return;
    }
    node.classList.add('has-portrait', 'is-loading', 'portrait-placeholder');
    onState?.('loading');
    const image = document.createElement('img');
    image.dataset.portraitImage = 'true';
    image.referrerPolicy = 'no-referrer';
    image.alt = alt;
    image.decoding = 'async';
    image.loading = 'eager';
    image.addEventListener('load', () => {
      node.classList.remove('is-loading', 'is-broken', 'portrait-placeholder');
      node.classList.add('is-loaded');
      if (initialNode) initialNode.textContent = '';
      if (statusNode) statusNode.hidden = true;
      onState?.('ready');
    }, { once: true });
    image.addEventListener('error', () => {
      node.classList.remove('is-loading', 'is-loaded');
      node.classList.add('is-broken', 'portrait-placeholder');
      if (initialNode) initialNode.textContent = '';
      if (statusNode) {
        statusNode.hidden = false;
        statusNode.textContent = libraryText('Image could not load', '图片无法载入');
      }
      onState?.('broken');
    }, { once: true });
    node.append(image);
    image.src = safeSource;
  }

  function worldMapImageUrl(value, requestedWorldId = '') {
    const remoteUrl = remoteImageUrl(value);
    const worldId = String(requestedWorldId || activeSession?.worldRef?.id || activeSession?.world?.key || activeSession?.world?.id || '').trim();
    if (!remoteUrl || !worldId) return '';
    const query = new URLSearchParams(requestedWorldId ? '' : savedWorldQuery(activeSession?.worldRef));
    query.set('url', remoteUrl);
    return '/library/worlds/' + encodeURIComponent(worldId) + '/map-image?' + query;
  }

  function remoteArtMarkup(url, alt, focus = '50% 50%', eager = false) {
    const safeUrl = remoteImageUrl(url);
    if (!safeUrl) return '';
    const safeFocus = sessionRuntime.imageFocus(focus, '50% 50%');
    return '<img data-remote-art referrerpolicy="no-referrer" src="' + escapeLibraryHtml(safeUrl) + '" alt="' + escapeLibraryHtml(alt || '') + '" style="object-position:' + escapeLibraryHtml(safeFocus) + '" loading="' + (eager ? 'eager' : 'lazy') + '" decoding="async">';
  }

  // Character creation is a subroute of the third setup stage.
  const NEW_GAME_STEPS = [
    { stage: 'world', page: 'world-select', label: ['World', '选择世界'] },
    { stage: 'language', page: 'language-select', label: ['Language', '选择游戏语言'] },
    { stage: 'character', page: 'character-select', label: ['Character', '选择角色'] },
    { stage: 'review', page: 'journey-review', label: ['Review', '确认旅程'] }
  ];

  function newGameStep(page) {
    const index = NEW_GAME_STEPS.findIndex(step => step.page === (page === 'character-create' ? 'character-select' : page));
    if (index < 0) return null;
    const step = NEW_GAME_STEPS[index];
    const backPage = page === 'character-create' ? step.page : NEW_GAME_STEPS[index - 1]?.page || 'home';
    const backStep = NEW_GAME_STEPS.find(entry => entry.page === backPage);
    return {
      backPage,
      backText: backStep ? libraryText('Back to ' + backStep.label[0].toLowerCase(), '返回' + backStep.label[1]) : libraryText('Back to main menu', '返回主菜单')
    };
  }

  function renderNewGameSteps() {
    $$('.new-game-page').forEach(panel => {
      const step = newGameStep(panel.dataset.mainMenuPage);
      if (!step) return;
      const backLabel = $('[data-setup-back] span', panel);
      if (backLabel) backLabel.textContent = step.backText;
    });
  }

  function backNewGameSetup() {
    const step = newGameStep($('[data-main-menu-page].active')?.dataset.mainMenuPage);
    if (!step) return;
    if (step.backPage === 'language-select') renderNarrativeLanguageSelection();
    else {
      if (step.backPage === 'character-select') renderPreparation();
      setMainMenuPage(step.backPage);
    }
  }

  function cancelCharacterPreviewRequests() {
    newGameSetup.creatorPreviewRequest += 1;
    newGameSetup.creatorPreviewController?.abort();
    newGameSetup.creatorPreviewController = null;
    if (newGameSetup.creatorPreviewTimer) {
      window.clearTimeout(newGameSetup.creatorPreviewTimer);
      newGameSetup.creatorPreviewTimer = null;
    }
    newGameSetup.creatorPreview = null;
  }

  function invalidateNewGameWorldChoices() {
    cancelCharacterPreviewRequests();
    newGameSetup.selectedPremadeId = '';
    newGameSetup.selectedStoryStartId = '';
    newGameSetup.selectedGameModeId = '';
    newGameSetup.creatorDraft = null;
    newGameSetup.creatorPreview = null;
  }

  function currentSetupWorld() {
    return newGameSetup.worlds.find(world => world.key === newGameSetup.selectedWorldKey) || null;
  }

  function worldKindCount(world, kind) {
    return world.kinds?.find(entry => entry.kind === kind)?.count || 0;
  }

  function defaultSetupStoryStart(world) {
    const preferredId = world?.manifest?.entryPoints?.defaultStoryStartId;
    const preferred = world?.storyStarts?.find(start => start.id === preferredId) || null;
    if (preferredId) return preferred?.playable ? preferred : null;
    return world?.storyStarts?.find(start => start.playable) || null;
  }

  function storyStartUnavailableLabel(start) {
    if (start?.unavailableCodes?.includes('START-002')) return libraryText('missing starting location', '缺少起始地点');
    return start?.unavailableReasons?.[0] || libraryText('opening compatibility failed', '开场兼容性检查未通过');
  }

  function storyStartSelectionNotice(world) {
    const preferredId = world?.manifest?.entryPoints?.defaultStoryStartId;
    const preferred = world?.storyStarts?.find(start => start.id === preferredId);
    return preferred && !preferred.playable
      ? libraryText('The default opening is unavailable. Choose another available opening.', '默认开局不可用，请选择其他可用开局。')
      : '';
  }

  function renderNewGameWorldList() {
    const list = $('#newGameWorldList');
    const worlds = newGameSetup.worlds;
    $('#newGameWorldCount').textContent = String(worlds.length);
    if (!worlds.length) {
      list.innerHTML = '<div class="new-game-empty-state"><strong>' + escapeLibraryHtml(libraryText('No playable worlds are installed.', '还没有可探索的世界。')) + '</strong><small>' + escapeLibraryHtml(libraryText('Open the library to import or repair a world package.', '前往资料库导入或修复世界包。')) + '</small></div>';
      return;
    }
    list.innerHTML = worlds.map(world => {
      const title = world.title || world.id || world.key;
      const initial = title.trim().slice(0, 1).toLocaleUpperCase() || '•';
      const selected = world.key === newGameSetup.selectedWorldKey;
      const unavailable = Boolean(world.loadError);
      return '<button type="button" class="world-choice-card' + (selected ? ' active' : '') + (unavailable ? ' is-unavailable' : '') + '" aria-pressed="' + String(selected) + '" data-new-game-world="' + escapeLibraryHtml(world.key) + '">'
        + '<span class="world-choice-art">' + escapeLibraryHtml(initial) + remoteArtMarkup(world.cover, title) + '</span>'
        + '<span class="world-choice-copy"><strong>' + escapeLibraryHtml(title) + '</strong>' + (world.loadError || world.description ? '<small>' + escapeLibraryHtml(world.loadError || world.description) + '</small>' : '') + '<em>' + escapeLibraryHtml(unavailable ? libraryText('Needs repair', '需要修复') : libraryText('Version ', '版本 ') + (world.worldVersion || '—')) + '</em></span></button>';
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
    const startSummary = world.storyStartSummary || { total: world.storyStarts?.length || 0, playable: (world.storyStarts || []).filter(start => start.playable).length, blocked: 0 };
    const unavailable = Boolean(world.loadError);
    pane.innerHTML = '<div class="world-summary-art">' + escapeLibraryHtml(title.slice(0, 1).toLocaleUpperCase()) + remoteArtMarkup(world.cover, title) + '</div>'
      + '<div class="world-summary-copy"><span class="section-kicker">' + escapeLibraryHtml(world.language || libraryText('World', '世界')) + '</span><h3>' + escapeLibraryHtml(title) + '</h3>'
      + (world.loadError || world.description ? '<p>' + escapeLibraryHtml(world.loadError || world.description) + '</p>' : '')
      + '<div class="world-summary-stats"><span><strong>' + worldKindCount(world, 'location') + '</strong>' + escapeLibraryHtml(libraryText('Locations', '地点')) + '</span><span><strong>' + (world.premadeCharacters?.length || 0) + '</strong>' + escapeLibraryHtml(libraryText('Premades', '预设角色')) + '</span><span><strong>' + startSummary.playable + ' / ' + startSummary.total + '</strong>' + escapeLibraryHtml(libraryText(' openings available', ' 个开局可用')) + '</span></div>'
      + '<button class="new-game-primary-action" id="continueWorldSelection" type="button"' + (!unavailable && startSummary.playable > 0 && world.setupLoaded ? '' : ' disabled') + '><svg><use href="#i-chevron"/></svg><span>' + escapeLibraryHtml(unavailable ? libraryText('Repair this package first', '请先修复世界包') : libraryText('Continue to language', '选择游戏语言')) + '</span></button></div>';
  }


  function selectNewGameWorld(worldKey) {
    if (!newGameSetup.worlds.some(world => world.key === worldKey)) return;
    if (newGameSetup.selectedWorldKey !== worldKey) {
      invalidateNewGameWorldChoices();
      const search = $('#storyStartSearch');
      if (search) search.value = '';
    }
    newGameSetup.selectedWorldKey = worldKey;
    renderNewGameWorldList();
    renderNewGameWorldSummary();
    if (!currentSetupWorld()?.setupLoaded) void loadNewGameWorldSetup(worldKey, newGameSetupRequest);
  }

  async function loadNewGameWorldSetup(worldKey, requestId) {
    newGameSetupController?.abort();
    const controller = new AbortController();
    newGameSetupController = controller;
    try {
      const payload = await fetchLibraryJson(`/library/worlds/${encodeURIComponent(worldKey)}/setup`, { signal: controller.signal });
      if (requestId !== newGameSetupRequest || controller.signal.aborted) return;
      const index = newGameSetup.worlds.findIndex(world => world.key === worldKey);
      if (index < 0) return;
      const world = payload.world;
      const loadError = !world?.sourceHash
        ? libraryText('World package source hash is missing.', '世界包缺少来源哈希。')
        : (!world.worldVersion || world.worldVersion === '—' ? libraryText('World package version is missing.', '世界包缺少版本信息。') : '');
      newGameSetup.worlds[index] = { ...newGameSetup.worlds[index], ...world, setupLoaded: true, loadError };
      if (newGameSetup.selectedWorldKey === worldKey) {
        renderNewGameWorldList();
        renderNewGameWorldSummary();
      }
    } catch (error) {
      if (error.name === 'AbortError' || requestId !== newGameSetupRequest) return;
      const index = newGameSetup.worlds.findIndex(world => world.key === worldKey);
      if (index >= 0) newGameSetup.worlds[index] = { ...newGameSetup.worlds[index], setupLoaded: true, loadError: error.message };
      if (newGameSetup.selectedWorldKey === worldKey) { renderNewGameWorldList(); renderNewGameWorldSummary(); }
    }
  }

  async function refreshNewGameWorlds() {
    const requestId = ++newGameSetupRequest;
    newGameListController?.abort();
    newGameSetupController?.abort();
    newGameListController = new AbortController();
    const list = $('#newGameWorldList');
    list.innerHTML = '<div class="new-game-empty-state"><strong>' + escapeLibraryHtml(libraryText('Reading worlds…', '正在读取世界……')) + '</strong><small>' + escapeLibraryHtml(libraryText('Preparing worlds and story openings.', '正在准备世界与故事开场。')) + '</small></div>';
    $('#newGameWorldCount').textContent = '—';
    try {
      const payload = await fetchLibraryJson('/library/worlds', { signal: newGameListController.signal });
      const summaries = payload.worlds || [];
      if (requestId !== newGameSetupRequest) return;
      const cachedWorlds = new Map(newGameSetup.worlds.map(world => [world.key, world]));
      newGameSetup.worlds = summaries.map(summary => {
        const cached = cachedWorlds.get(summary.key);
        const unchanged = cached?.setupLoaded
          && cached.sourceHash === summary.sourceHash
          && cached.worldVersion === summary.worldVersion
          && cached.modifiedAt === summary.modifiedAt;
        return unchanged
          ? { ...cached, ...summary, setupLoaded: true }
          : { ...summary, storyStarts: [], premadeCharacters: [], kinds: [], setupLoaded: false };
      });
      newGameWorldCatalogValid = true;
      if (!newGameSetup.worlds.some(world => world.key === newGameSetup.selectedWorldKey)) {
        newGameSetup.selectedWorldKey = newGameSetup.worlds[0]?.key || '';
      }
      newGameSetup.selectedPremadeId = '';
      newGameSetup.selectedStoryStartId = '';
      newGameSetup.selectedGameModeId = '';
      newGameSetup.creatorDraft = null;
      renderNewGameWorldList();
      renderNewGameWorldSummary();
      if (newGameSetup.selectedWorldKey && !currentSetupWorld()?.setupLoaded) await loadNewGameWorldSetup(newGameSetup.selectedWorldKey, requestId);
    } catch (error) {
      if (error.name === 'AbortError' || requestId !== newGameSetupRequest) return;
      newGameSetup.worlds = [];
      $('#newGameWorldCount').textContent = '0';
      list.innerHTML = '<div class="new-game-empty-state"><strong>' + escapeLibraryHtml(libraryText('Unable to read worlds', '无法读取世界')) + '</strong><small>' + escapeLibraryHtml(error.message) + '</small></div>';
      renderNewGameWorldSummary();
    }
  }

  function beginNewGameSetup() {
    invalidateNewGameWorldChoices();
    newGameSetup.targetLanguage = uiLocale === 'en' ? 'en' : 'zh-CN';
    newGameSetup.subtitleLanguage = normalizeSubtitleLanguage(normalizeSessionRuleDefaults(readPreferences()).subtitleLanguage);
    reconcileNewGameSubtitleLanguage();
    setMainMenuPage('world-select');
    if (newGameWorldCatalogValid && newGameSetup.worlds.length) {
      renderNewGameWorldList();
      renderNewGameWorldSummary();
      if (newGameSetup.selectedWorldKey && !currentSetupWorld()?.setupLoaded) void loadNewGameWorldSetup(newGameSetup.selectedWorldKey, newGameSetupRequest);
    } else refreshNewGameWorlds();
  }

  function languageLabel(language) { return String(language || '').toLowerCase().startsWith('zh') ? '中文' : language === 'en' || String(language || '').toLowerCase().startsWith('en') ? 'English' : language || '—'; }
  function sameLanguage(left, right) { return String(left || '').toLowerCase().split('-')[0] === String(right || '').toLowerCase().split('-')[0]; }
  function normalizeSubtitleLanguage(language) { return SUBTITLE_LANGUAGE_VALUES.has(language) ? language : ''; }
  function reconcileNewGameSubtitleLanguage() {
    const subtitleLanguage = normalizeSubtitleLanguage(newGameSetup.subtitleLanguage);
    newGameSetup.subtitleLanguage = subtitleLanguage && sameLanguage(subtitleLanguage, newGameSetup.targetLanguage)
      ? subtitleDefaultFor(newGameSetup.targetLanguage)
      : subtitleLanguage;
  }
  function renderNarrativeLanguageSelection() {
    const world = currentSetupWorld();
    if (!world) return;
    reconcileNewGameSubtitleLanguage();
    $('#worldSourceLanguage').textContent = `${libraryText('Original world language', '世界原文语言')}：${languageLabel(world.sourceLanguage || world.language)}`;
    $$('[data-narrative-language]').forEach(button => { const active = button.dataset.narrativeLanguage === newGameSetup.targetLanguage; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active)); });
    const subtitleToggle = $('#newGameBilingualSubtitles');
    const subtitleEnabled = Boolean(newGameSetup.subtitleLanguage);
    const subtitleLanguage = subtitleEnabled ? newGameSetup.subtitleLanguage : subtitleDefaultFor(newGameSetup.targetLanguage);
    if (subtitleToggle) {
      subtitleToggle.checked = subtitleEnabled;
      subtitleToggle.setAttribute('aria-checked', String(subtitleEnabled));
    }
    $$('[data-new-game-subtitle-language]').forEach(button => {
      const active = subtitleEnabled && button.dataset.newGameSubtitleLanguage === subtitleLanguage;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-checked', String(active));
      button.disabled = !subtitleEnabled;
    });
    $('#continueLanguageSelection').hidden = false;
    setMainMenuPage('language-select');
  }

  function continueNarrativeLanguageSelection() {
    if (!currentSetupWorld()) return;
    reconcileNewGameSubtitleLanguage();
    openCharacterSelection();
  }

  function selectedStoryStart(world) {
    const selected = world?.storyStarts?.find(start => start.id === newGameSetup.selectedStoryStartId);
    return selected ? (selected.playable ? selected : null) : defaultSetupStoryStart(world);
  }

  function selectedGameMode(world) {
    return world?.gameModes?.find(mode => mode.id === newGameSetup.selectedGameModeId) || null;
  }

  function selectedSetupCharacter(world = currentSetupWorld()) {
    const draft = newGameSetup.creatorDraft?.worldKey === world?.key ? newGameSetup.creatorDraft : null;
    const preset = world?.premadeCharacters?.find(entry => entry.id === newGameSetup.selectedPremadeId) || null;
    return { preset, character: preset || (draft?.saved ? (draft.savedCharacter || draft.character) : null) };
  }

  function renderPreparationTabs() {
    $$('[data-preparation-tab]').forEach(button => {
      const active = button.dataset.preparationTab === newGameSetup.preparationTab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    $$('[data-preparation-panel]').forEach(panel => {
      const active = panel.dataset.preparationPanel === newGameSetup.preparationTab;
      panel.classList.toggle('active', active);
      panel.hidden = !active;
    });
  }

  function renderPreparationSummary() {
    const world = currentSetupWorld();
    const start = world?.storyStarts?.find(entry => entry.id === newGameSetup.selectedStoryStartId) || selectedStoryStart(world);
    const character = selectedSetupCharacter(world).character;
    const reviewButton = $('#openJourneyReview');
    if (reviewButton) {
      const ready = Boolean(world && start?.playable && character);
      reviewButton.classList.toggle('is-ready', ready);
      reviewButton.setAttribute('aria-label', libraryText('Review the adventure', '确认旅程'));
    }
  }

  function renderJourneyReview() {
    const world = currentSetupWorld();
    const start = selectedStoryStart(world);
    const mode = selectedGameMode(world);
    const { character } = selectedSetupCharacter(world);
    if (!world) return;
    const selectedStart = world.storyStarts?.find(entry => entry.id === newGameSetup.selectedStoryStartId) || start;
    const readyStart = selectedStart?.playable ? selectedStart : null;
    const missingTab = !readyStart ? 'story' : !character ? 'character' : '';
    const title = world.title || world.id || world.key;
    const worldCopy = world.description || world.summary || '';
    $('#reviewWorldTitle').textContent = title;
    $('#reviewWorldDescription').textContent = worldCopy;
    $('#reviewWorldDescription').hidden = !worldCopy;
    $('#reviewStoryTitle').textContent = readyStart?.name || libraryText('Choose a story opening', '选择故事开场');
    $('#reviewStoryDescription').textContent = readyStart?.description || libraryText('Select an available beginning before departure.', '启程前请选择一个可用的故事开场。');
    $('#reviewModeTitle').textContent = mode?.name || libraryText('World default rules', '世界默认规则');
    $('#reviewModeDescription').textContent = mode?.description || libraryText('Use the rules and pacing defined by this world.', '使用这个世界定义的规则与节奏。');
    $('#reviewCharacterDetails').innerHTML = character ? characterReviewDetailsMarkup(character) : '';
    const portraitUrl = remoteImageUrl(character?.portraitUrl);
    const characterArt = $('#reviewCharacterArt');
    characterArt.className = 'journey-character-art' + (character ? ' portrait-placeholder' : ' is-empty') + (portraitUrl ? ' has-remote-art' : '');
    const characterName = character?.name || libraryText('Choose your character', '选择你的角色');
    const characterMeta = character ? ([localizedGender(character.gender), character.pronouns].filter(Boolean).join(' · ') || libraryText('Ready for the journey', '已准备启程')) : libraryText('One choice remains', '还差一项选择');
    const characterDescription = character?.background || character?.description || libraryText('Choose a premade traveler or create your own character.', '选择一名预设角色，或创建属于自己的角色。');
    const identityMarkup = '<div class="journey-character-identity"><h3 id="reviewCharacterName" data-display-kind="name">' + escapeLibraryHtml(characterName) + '</h3><p class="journey-character-meta" id="reviewCharacterMeta">' + escapeLibraryHtml(characterMeta) + '</p></div>'
      + '<p class="journey-character-background" id="reviewCharacterDescription">' + escapeLibraryHtml(characterDescription) + '</p>';
    characterArt.innerHTML = character
      ? '<span class="portrait-fallback" data-portrait-initial>' + escapeLibraryHtml((character.name || '?').trim().slice(0, 1).toLocaleUpperCase() || '?') + '</span>' + remoteArtMarkup(portraitUrl, character.name || 'character', character.portraitFocus, true) + identityMarkup
      : '<div class="journey-character-empty"><svg><use href="#i-user"/></svg><span>' + escapeLibraryHtml(libraryText('Your traveler will appear here', '你的旅人将在这里出现')) + '</span></div>' + identityMarkup;
    const coverArt = $('#journeyReviewCoverArt');
    coverArt.classList.remove('remote-art-broken');
    const openingLocation = (readyStart?.locations || []).find(entry => entry.id === readyStart.startLocationId) || readyStart?.locations?.[0];
    const openingRegion = (world.worldMap?.regions || []).find(entry => entry.id === openingLocation?.region || entry.name === openingLocation?.region);
    const openingImage = worldMapImageUrl(openingLocation?.imageUrl || openingRegion?.imageUrl, world.key || world.id);
    coverArt.innerHTML = openingImage
      ? '<img data-remote-art src="' + escapeLibraryHtml(openingImage) + '" alt="' + escapeLibraryHtml(readyStart.name || title) + '" style="object-position:' + escapeLibraryHtml(sessionRuntime.imageFocus(openingLocation?.imageFocus || openingRegion?.imageFocus, '50% 50%')) + '">'
      : remoteArtMarkup(world.cover, title);
    const notice = $('#journeyReviewNotice');
    notice.classList.toggle('is-incomplete', Boolean(missingTab));
    notice.dataset.reviewEdit = missingTab;
    notice.disabled = !missingTab;
    $('span', notice).textContent = missingTab === 'story'
      ? libraryText('Choose an available story opening', '请选择可用的故事开场')
      : missingTab === 'character'
        ? libraryText('Choose or create a character', '请选择或创建角色')
        : libraryText('All required choices are complete', '所有必要选择已完成');
    const startButton = $('#startAdventure');
    startButton.disabled = gameSetupStarting || Boolean(missingTab);
    startButton.setAttribute('aria-busy', String(gameSetupStarting));
  }

  function openJourneyReview() {
    const world = currentSetupWorld();
    if (!world) return;
    renderJourneyReview();
    setMainMenuPage('journey-review');
  }

  function renderStoryStartBrowser({ preserveScroll = false } = {}) {
    const world = currentSetupWorld();
    const list = $('#storyStartList');
    const detail = $('#storyStartDetail');
    if (!list || !detail) return;
    const previousScrollTop = preserveScroll ? list.scrollTop : 0;
    const start = world?.storyStarts?.find(entry => entry.id === newGameSetup.selectedStoryStartId) || selectedStoryStart(world);
    if (start) newGameSetup.selectedStoryStartId = start.id;
    const query = String($('#storyStartSearch')?.value || '').trim().toLocaleLowerCase();
    const starts = (world?.storyStarts || []).filter(start => !query
      || `${start.name || ''} ${start.description || ''} ${storyStartDisplaySearch(start)}`.toLocaleLowerCase().includes(query));
    const existingStarts = [...list.querySelectorAll('[data-story-start]')];
    const selectionOnly = preserveScroll && existingStarts.length === starts.length
      && existingStarts.every((button, index) => button.dataset.storyStart === starts[index].id);
    if (selectionOnly) {
      existingStarts.forEach(button => {
        const active = button.dataset.storyStart === newGameSetup.selectedStoryStartId;
        button.classList.toggle('active', active);
        button.setAttribute('aria-selected', String(active));
      });
    } else if (!starts.length) {
      list.innerHTML = '<div class="new-game-empty-state"><strong>' + escapeLibraryHtml(libraryText('No matching openings', '没有匹配的开场')) + '</strong><small>' + escapeLibraryHtml(libraryText('Try a different search.', '换一个搜索词。')) + '</small></div>';
    } else {
      list.innerHTML = starts.map(start => {
        const active = start.id === newGameSetup.selectedStoryStartId;
        const unavailable = !start.playable;
        return '<button type="button" class="story-start-item' + (active ? ' active' : '') + (unavailable ? ' unavailable' : '') + '" data-story-start="' + escapeLibraryHtml(start.id) + '" aria-selected="' + String(active) + '"><strong>' + escapeLibraryHtml(start.name || start.id) + '</strong><small>' + escapeLibraryHtml(start.description || '') + '</small></button>';
      }).join('');
    }
    if (start) {
      const location = (start.locations || []).find(entry => entry.id === start.startLocationId) || start.locations?.[0] || null;
      const region = (world?.worldMap?.regions || []).find(entry => entry.id === location?.region || entry.name === location?.region) || null;
      const mapImage = worldMapImageUrl(location?.imageUrl || region?.imageUrl, world.key || world.id);
      const locationLabel = [location?.name, region?.name && region.name !== location?.name ? region.name : ''].filter(Boolean).join(' · ');
      const mapMarkup = mapImage
        ? '<div class="story-start-map-preview" role="img" aria-label="' + escapeLibraryHtml(libraryText('Opening location map', '开场位置地图')) + '"><img src="' + escapeLibraryHtml(mapImage) + '" alt="" style="object-position:' + escapeLibraryHtml(location?.imageFocus || region?.imageFocus || '50% 50%') + '"><div class="story-start-map-shade"></div><span class="story-start-map-location"><svg><use href="#i-map"/></svg><b>' + escapeLibraryHtml(locationLabel || libraryText('Opening region', '开场区域')) + '</b></span></div>'
        : '';
      detail.classList.toggle('has-map-preview', Boolean(mapMarkup));
      detail.innerHTML = mapMarkup + '<div class="story-start-detail-copy"><span class="section-kicker">' + escapeLibraryHtml(start.playable ? libraryText('AVAILABLE OPENING', '可用开场') : libraryText('UNAVAILABLE', '不可用')) + '</span><h4>' + escapeLibraryHtml(start.name || start.id) + '</h4>' + (!start.playable ? '<p class="story-start-unavailable">' + escapeLibraryHtml(storyStartUnavailableLabel(start)) + '</p>' : '') + '<p>' + escapeLibraryHtml(start.description || libraryText('No public description is available.', '没有公开描述。')) + '</p></div>';
    } else {
      detail.classList.remove('has-map-preview');
      detail.innerHTML = '<div class="new-game-summary-empty"><strong>' + escapeLibraryHtml(libraryText('Choose an opening', '请选择故事开场')) + '</strong></div>';
    }
    if (preserveScroll) list.scrollTop = previousScrollTop;
  }

  function renderGameModes({ selectionOnly = false } = {}) {
    const world = currentSetupWorld();
    const list = $('#gameModeList');
    const empty = $('#gameModeEmpty');
    if (!list) return;
    const modes = Array.isArray(world?.gameModes) ? world.gameModes : [];
    if (!modes.some(mode => mode.id === newGameSetup.selectedGameModeId)) newGameSetup.selectedGameModeId = modes[0]?.id || '';
    empty.hidden = Boolean(modes.length);
    const cards = [...list.querySelectorAll('[data-game-mode]')];
    if (selectionOnly && cards.length === modes.length
      && cards.every((card, index) => card.dataset.gameMode === modes[index].id)) {
      cards.forEach(card => {
        const active = card.dataset.gameMode === newGameSetup.selectedGameModeId;
        card.classList.toggle('active', active);
        card.setAttribute('aria-selected', String(active));
        const action = card.querySelector('[data-use-game-mode]');
        if (action) action.textContent = active ? libraryText('Selected', '已选择') : libraryText('Choose', '选择');
      });
      return;
    }
    list.innerHTML = modes.map(mode => {
      const active = mode.id === newGameSetup.selectedGameModeId;
      const difficultyMarkup = mode.difficulty === undefined || mode.difficulty === null || mode.difficulty === '' ? ''
        : '<span class="mode-difficulty mode-difficulty-text">' + escapeLibraryHtml(libraryText('Difficulty: ', '难度：') + String(mode.difficulty)) + '</span>';
      return '<article class="game-mode-card' + (active ? ' active' : '') + '" data-game-mode="' + escapeLibraryHtml(mode.id) + '" tabindex="0" role="option" aria-selected="' + String(active) + '"><div><h4>' + escapeLibraryHtml(mode.name || mode.id) + '</h4><p>' + escapeLibraryHtml(mode.description || libraryText('World-defined rules for this adventure.', '这次冒险将遵循的规则。')) + '</p>' + difficultyMarkup + '</div><button class="mode-action" type="button" data-use-game-mode="' + escapeLibraryHtml(mode.id) + '">' + escapeLibraryHtml(active ? libraryText('Selected', '已选择') : libraryText('Choose', '选择')) + '</button></article>';
    }).join('');
  }

  function renderPreparation() {
    const world = currentSetupWorld();
    if (!world) return;
    $('#characterSelectWorldName').textContent = libraryText('Prepare an adventure in ' + world.title + '.', '在《' + world.title + '》中准备冒险。');
    renderPreparationTabs();
    renderStoryStartBrowser();
    renderGameModes();
    renderSetupWorldHeaderArt();
    renderPremadeCharacterList();
    renderPremadeCharacterDetail();
    renderPreparationSummary();
  }

  function openCharacterSelection() {
    const world = currentSetupWorld();
    if (!world || !world.storyStarts?.length) return;
    const start = world.storyStarts.find(entry => entry.id === newGameSetup.selectedStoryStartId) || selectedStoryStart(world);
    newGameSetup.selectedStoryStartId = start?.id || '';
    if (!world.premadeCharacters?.some(character => character.id === newGameSetup.selectedPremadeId)) newGameSetup.selectedPremadeId = '';
    if (!Array.isArray(world.gameModes)) newGameSetup.selectedGameModeId = '';
    newGameSetup.preparationTab = 'story';
    renderPreparation();
    setMainMenuPage('character-select');
  }


  function renderSetupWorldHeaderArt() {
    const world = currentSetupWorld();
    if (!world) return;
    const title = world.title || world.id || world.key;
    const artKey = JSON.stringify([world.cover, title]);
    document.querySelectorAll('.setup-header-art').forEach(hero => {
      if (hero.dataset.artKey === artKey) return;
      hero.dataset.artKey = artKey;
      hero.classList.remove('remote-art-broken');
      hero.innerHTML = remoteArtMarkup(world.cover, title, '50% 50%', true);
    });
  }


  function renderPremadeCharacterList() {
    const world = currentSetupWorld();
    const characters = world?.premadeCharacters || [];
    const list = $('#premadeCharacterList');
    if (!list) return;
    const customCharacters = customCharactersForWorld(world?.key);
    $('#premadeCharacterCount').textContent = String(characters.length + customCharacters.length + 1);
    const draft = newGameSetup.creatorDraft;
    const createSelected = Boolean(draft && draft.worldKey === world?.key && !draft.storageId && !newGameSetup.selectedPremadeId);
    const createCard = '<button type="button" id="openCharacterCreator" data-display-original class="premade-character-card custom-character-card' + (createSelected ? ' active' : '') + '" aria-pressed="' + String(createSelected) + '" data-open-character-creator="true"><span class="premade-character-art custom-character-art"><span class="custom-character-plus">＋</span></span><span class="premade-character-copy"><strong class="premade-character-name">' + escapeLibraryHtml(libraryText('New character', '新建角色')) + '</strong><small class="premade-character-gender">' + escapeLibraryHtml(libraryText('Build your own', '自定义人物')) + '</small></span></button>';
    const customCards = customCharacters.map(entry => {
      const character = entry.character || {};
      const portraitUrl = remoteImageUrl(character.portraitUrl);
      const selected = draft?.storageId === entry.id && !newGameSetup.selectedPremadeId;
      return '<button type="button" class="premade-character-card custom-character-card saved-custom-character' + (selected ? ' active' : '') + '" aria-pressed="' + String(selected) + '" data-custom-character="' + escapeLibraryHtml(entry.id) + '"><span class="premade-character-art portrait-placeholder' + (portraitUrl ? ' has-remote-art' : '') + '"><span class="portrait-fallback" data-portrait-initial>' + escapeLibraryHtml((character.name || '?').slice(0,1).toLocaleUpperCase()) + '</span>' + remoteArtMarkup(portraitUrl, character.name || 'character', character.portraitFocus) + '</span><span class="premade-character-copy"><strong class="premade-character-name">' + escapeLibraryHtml(character.name || libraryText('Unnamed traveler','未命名的旅人')) + '</strong><small data-display-original class="premade-character-gender">' + escapeLibraryHtml(libraryText('Your character','自定义角色')) + '</small></span></button>';
    }).join('');
    list.innerHTML = createCard + customCards + characters.map(character => {
      const initial = character.name.trim().slice(0, 1).toLocaleUpperCase() || '•';
      const portraitUrl = remoteImageUrl(character.portraitUrl);
      const selected = character.id === newGameSetup.selectedPremadeId;
      return '<button type="button" class="premade-character-card' + (selected ? ' active' : '') + '" aria-pressed="' + String(selected) + '" data-premade-character="' + escapeLibraryHtml(character.id) + '">'
        + '<span class="premade-character-art portrait-placeholder' + (portraitUrl ? ' has-remote-art' : '') + '"><span class="portrait-fallback" data-portrait-initial>' + escapeLibraryHtml(initial) + '</span>' + remoteArtMarkup(portraitUrl, character.name, character.portraitFocus) + '</span>'
        + '<span class="premade-character-copy"><strong class="premade-character-name">' + escapeLibraryHtml(character.name) + '</strong><small class="premade-character-gender">' + escapeLibraryHtml(localizedGender(character.gender) || character.description || libraryText('Premade character', '预设角色')) + '</small></span></button>';
    }).join('');
  }

  function characterDetailValue(value) {
    const entries = Array.isArray(value) ? value : value && typeof value === 'object'
      ? Object.entries(value).map(([name, entry]) => entry && typeof entry === 'object' ? { ...entry, name: entry.name || name } : { name, value: entry })
      : value == null ? [] : [String(value)];
    return entries.map(entry => {
      const name = typeof entry === 'string' ? entry : entry?.name || entry?.id || '';
      if (!name) return '';
      const suffix = Number.isFinite(entry?.current) ? ': ' + entry.current + (Number.isFinite(entry.max) ? ' / ' + entry.max : '')
        : Number.isFinite(entry?.quantity) ? ' × ' + entry.quantity
          : typeof entry === 'object' && Object.hasOwn(entry, 'value') ? ': ' + entry.value : '';
      return '<span data-display-kind="name">' + escapeLibraryHtml(name) + '</span>'
        + (suffix ? '<span data-display-original>' + escapeLibraryHtml(suffix) + '</span>' : '');
    }).filter(Boolean).join('<span data-display-original> · </span>');
  }

  // Resolve every trait presentation through the same world option and name cache.
  function characterTraitNameMarkup(value) {
    const traits = currentSetupWorld()?.characterCreation?.traits || [];
    const id = typeof value === 'string' ? value : value?.id;
    const name = typeof value === 'string' ? value : value?.name || id || '';
    const trait = traits.find(entry => entry.id === id) || traits.find(entry => entry.name === name);
    return '<span data-display-kind="name"' + (trait?.id ? ' data-entity-id="' + escapeLibraryHtml(trait.id) + '"' : '') + '>' + escapeLibraryHtml(trait?.name || name) + '</span>';
  }

  function characterDetailMarkup(character) {
    const rows = [
      [libraryText('Attributes', '属性'), characterDetailValue(character?.attributes)],
      [libraryText('Resources', '资源'), characterDetailValue(character?.resources)],
      [libraryText('Skills', '技能'), characterDetailValue(character?.skills)],
      [libraryText('Abilities', '能力'), characterDetailValue(character?.abilities)],
      [libraryText('Starting inventory', '初始物品'), characterDetailValue(character?.inventory || character?.items)],
      [libraryText('Equipped', '已装备'), characterDetailValue(character?.equipment)]
    ].filter(([, value]) => value);
    return rows.length ? '<dl class="character-dossier-details">' + rows.map(([label, value]) => '<div><dt>' + escapeLibraryHtml(label) + '</dt><dd>' + value + '</dd></div>').join('') + '</dl>' : '';
  }

  function characterReviewDetailsMarkup(character) {
    const groups = [
      [libraryText('Attributes', '属性'), character?.attributes, 'values'],
      [libraryText('Resources', '资源'), character?.resources, 'values'],
      [libraryText('Skills', '技能'), character?.skills, 'names'],
      [libraryText('Abilities', '能力'), character?.abilities, 'names'],
      [libraryText('Starting inventory', '初始物品'), character?.inventory || character?.items, 'names'],
      [libraryText('Equipped', '已装备'), character?.equipment, 'names'],
    ];
    const sections = groups.map(([label, values, kind]) => {
      const entries = (Array.isArray(values) ? values : values && typeof values === 'object' ? Object.entries(values).map(([name, value]) => ({ name, value })) : [])
        .map(entry => {
          if (typeof entry === 'string') return { name: entry, value: '' };
          const name = entry?.name || entry?.id || '';
          const value = Number.isFinite(entry?.current) ? `${entry.current}${Number.isFinite(entry.max) ? ' / ' + entry.max : ''}`
            : Number.isFinite(entry?.quantity) ? `× ${entry.quantity}`
              : Object.hasOwn(entry || {}, 'value') ? String(entry.value) : '';
          return { name, value };
        }).filter(entry => entry.name);
      if (!entries.length) return '';
      return '<section class="journey-detail-group journey-detail-' + kind + '"><h5>' + escapeLibraryHtml(label) + '</h5><div>' + entries.map(entry => '<span><b data-display-kind="name">' + escapeLibraryHtml(entry.name) + '</b>' + (entry.value ? '<em data-display-original>' + escapeLibraryHtml(entry.value) + '</em>' : '') + '</span>').join('') + '</div></section>';
    }).filter(Boolean);
    return sections.join('');
  }

  function renderPremadeCharacterDetail() {
    renderPreparationSummary();
    const world = currentSetupWorld();
    const character = world?.premadeCharacters?.find(entry => entry.id === newGameSetup.selectedPremadeId) || null;
    const pane = $('#premadeCharacterDetail');
    const rawDraft = newGameSetup.creatorDraft?.worldKey === world?.key ? newGameSetup.creatorDraft : null;
    const meaningfulDraftFields = ['name', 'gender', 'pronouns', 'background', 'goal', 'portraitUrl'];
    const draft = rawDraft && (rawDraft.saved || meaningfulDraftFields.some(field => String(rawDraft.identity?.[field] || '').trim())) ? rawDraft : null;
    const layout = pane.closest('.character-select-layout');
    layout?.classList.toggle('has-character-selection', Boolean(character || draft));
    pane.hidden = false;
    if (draft && !character) {
      const preview = draft.savedCharacter || draft.character || { name: draft.identity?.name || '', background: draft.identity?.background || '', portraitUrl: draft.identity?.portraitUrl || '' };
      const savedLabel = draft.saved ? libraryText('Saved character', '已保存角色') : libraryText('Unsaved draft', '未保存草稿');
      const draftPortraitUrl = remoteImageUrl(preview.portraitUrl);
      const draftArt = draftPortraitUrl
        ? '<div class="dossier-portrait portrait-placeholder has-remote-art"><span class="portrait-fallback" data-portrait-initial>' + escapeLibraryHtml((preview.name || '?').slice(0, 1).toLocaleUpperCase()) + '</span>' + remoteArtMarkup(draftPortraitUrl, preview.name || 'character', preview.portraitFocus) + '</div>'
        : '<div class="dossier-portrait dossier-portrait-empty"><div><svg><use href="#i-user"/></svg><span>' + escapeLibraryHtml(libraryText('No portrait selected', '尚未选择头像')) + '</span></div></div>';
      pane.innerHTML = draftArt + '<div class="character-dossier-copy"><span class="section-kicker">' + escapeLibraryHtml(savedLabel) + '</span><h3>' + escapeLibraryHtml(preview.name || libraryText('Unnamed traveler', '未命名的旅人')) + '</h3><div class="character-dossier-scroll"><p>' + escapeLibraryHtml(preview.background || libraryText('A custom character draft.', '自定义角色草稿。')) + '</p>' + characterDetailMarkup(preview) + '</div><div class="character-dossier-actions"><button class="new-game-quiet-action" id="editCharacterDraft" type="button">' + escapeLibraryHtml(libraryText('Edit character', '编辑角色')) + '</button>' + (draft.saved ? '<button class="new-game-primary-action" id="startWithDraft" type="button"><span>' + escapeLibraryHtml(libraryText('Use this character', '使用此角色')) + '</span></button>' : '') + '</div></div>';
      return;
    }
    if (!character) {
      pane.innerHTML = '<div class="dossier-portrait dossier-portrait-empty"><div><svg><use href="#i-user"/></svg><span>' + escapeLibraryHtml(libraryText('Choose a character to view the portrait', '选择角色后查看头像')) + '</span></div></div>'
        + '<div class="character-dossier-copy character-dossier-empty"><span class="section-kicker">' + escapeLibraryHtml(libraryText('Character dossier', '角色档案')) + '</span><h3>' + escapeLibraryHtml(libraryText('Choose your traveler', '选择你的旅人')) + '</h3><p>' + escapeLibraryHtml(libraryText('Select a premade character or create your own. Their background and rules will remain visible here.', '选择一名预设角色，或创建自己的角色。背景和规则资料会固定显示在这里。')) + '</p></div>';
      return;
    }
    const start = selectedStoryStart(world);
    const startNotice = start ? '' : storyStartSelectionNotice(world);
    const traits = (character.traits || []).slice(0, 8);
    const initial = character.name.trim().slice(0, 1).toLocaleUpperCase() || '•';
    const portraitUrl = remoteImageUrl(character.portraitUrl);
    pane.innerHTML = '<button class="premade-clear-selection" id="clearPremadeCharacterSelection" type="button">' + escapeLibraryHtml(libraryText('Clear selection', '取消选择')) + '</button>'
      + '<div class="dossier-portrait portrait-placeholder' + (portraitUrl ? ' has-remote-art' : '') + '"><span class="portrait-fallback" data-portrait-initial>' + escapeLibraryHtml(initial) + '</span>' + remoteArtMarkup(portraitUrl, character.name, character.portraitFocus) + '</div>'
      + '<div class="character-dossier-copy"><span class="section-kicker">' + escapeLibraryHtml(localizedGender(character.gender) || libraryText('Premade character', '预设角色')) + '</span><h3>' + escapeLibraryHtml(character.name) + '</h3>'
      + '<div class="character-dossier-scroll"><p>' + escapeLibraryHtml(character.description || character.background || libraryText('This character is ready to enter the world.', '这名角色已经准备好进入世界。')) + '</p>' + characterDetailMarkup(character)
      + (traits.length ? '<div class="character-traits">' + traits.map(characterTraitNameMarkup).join('') + '</div>' : '') + '</div>'
      + '<small class="story-start-status"' + (startNotice ? '' : ' hidden') + '>' + escapeLibraryHtml(startNotice) + '</small>'
      + '<div class="character-dossier-actions"><button class="new-game-quiet-action" id="customizePremade" type="button">' + escapeLibraryHtml(libraryText('Customize', '编辑角色')) + '</button><button class="new-game-primary-action" id="startWithPremade" type="button"' + (start ? '' : ' disabled') + '><span>' + escapeLibraryHtml(libraryText('Use this character', '使用此角色')) + '</span></button></div></div>';
  }

  function clearPremadeCharacterSelection() {
    const previousCharacterId = newGameSetup.selectedPremadeId;
    if (!previousCharacterId) return false;
    newGameSetup.selectedPremadeId = '';
    $$('[data-premade-character]').forEach(card => {
      card.classList.remove('active');
      card.setAttribute('aria-pressed', 'false');
    });
    renderPremadeCharacterDetail();
    [...$$('[data-premade-character]')]
      .find(card => card.dataset.premadeCharacter === previousCharacterId)
      ?.focus();
    return true;
  }

  function selectPremadeCharacter(characterId) {
    const world = currentSetupWorld();
    if (!world?.premadeCharacters?.some(character => character.id === characterId)) return;
    if (newGameSetup.selectedPremadeId === characterId) {
      clearPremadeCharacterSelection();
      return;
    }
    newGameSetup.selectedPremadeId = characterId;
    $$('[data-premade-character]').forEach(card => {
      const selected = card.dataset.premadeCharacter === characterId;
      card.classList.toggle('active', selected);
      card.setAttribute('aria-pressed', String(selected));
    });
    $$('[data-custom-character], [data-open-character-creator]').forEach(card => {
      card.classList.remove('active');
      card.setAttribute('aria-pressed', 'false');
    });
    renderPremadeCharacterDetail();
  }

  function selectCustomCharacter(storageId) {
    const world = currentSetupWorld();
    const entry = customCharactersForWorld(world?.key).find(character => character.id === storageId);
    if (!world || !entry) return;
    cancelCharacterPreviewRequests();
    newGameSetup.selectedPremadeId = '';
    newGameSetup.creatorDraft = {
      worldKey: world.key,
      storageId: entry.id,
      selection: structuredClone(entry.selection || entry.character?.creation || {}),
      identity: structuredClone(entry.identity || { name: entry.character?.name || '', background: entry.character?.background || '' }),
      character: structuredClone(entry.character),
      savedCharacter: structuredClone(entry.character),
      saved: true,
      dirty: false,
    };
    $$('[data-premade-character], [data-open-character-creator]').forEach(card => {
      card.classList.remove('active');
      card.setAttribute('aria-pressed', 'false');
    });
    $$('[data-custom-character]').forEach(card => {
      const selected = card.dataset.customCharacter === storageId;
      card.classList.toggle('active', selected);
      card.setAttribute('aria-pressed', String(selected));
    });
    renderPremadeCharacterDetail();
  }


  function openCharacterCreator() {
    const world = currentSetupWorld();
    if (!world) return;
    const sameWorldDraft = newGameSetup.creatorDraft?.worldKey === world.key;
    if (sameWorldDraft) {
      const draft = newGameSetup.creatorDraft;
      const validIds = new Set((world.characterCreation?.traits || []).map(trait => trait.id));
      const retained = draft.selection.selectedTraitIds.filter(id => validIds.has(id));
      if (retained.length !== draft.selection.selectedTraitIds.length) {
        draft.selection.selectedTraitIds = retained;
        draft.saved = false;
        draft.savedCharacter = null;
        cancelCharacterPreviewRequests();
      }
    }
    if (!sameWorldDraft) {
      const creation = world.characterCreation || {};
      const attributes = creation.attributeSettings || {};
      const values = Object.fromEntries((attributes.attributeNames || []).map(name => [name, Number(attributes.startingAttributeValue ?? 0)]));
      const defaults = creation.defaultSelection || {};
      newGameSetup.creatorDraft = { worldKey: world.key, selection: { presetId: defaults.presetId || null, selectedTraitIds: [...(defaults.selectedTraitIds || [])], attributeValues: { ...values, ...(defaults.attributeValues || {}) } }, identity: { name: '', gender: '', pronouns: '', background: '', goal: '', portraitUrl: '', portraitFocus: '50% 35%' }, saved: false, dirty: true, character: null, savedCharacter: null };
    }
    newGameSetup.creatorTab = newGameSetup.creatorTab || 'identity';
    $('#characterCreateWorldName').textContent = libraryText('Create a character for ' + world.title + '.', '在《' + world.title + '》中创建角色。');
    renderCharacterEditor();
    void requestCharacterPreview();
    setMainMenuPage('character-create');
  }

  function characterDraftIdentity() {
    return newGameSetup.creatorDraft?.identity || {};
  }

  function characterCreationData() {
    return currentSetupWorld()?.characterCreation || {};
  }

  function renderCharacterEditor() {
    const draft = newGameSetup.creatorDraft;
    const creation = characterCreationData();
    const categories = Array.isArray(creation.categories) ? creation.categories : [];
    const tabs = $('#characterEditorTabs');
    const content = $('#characterEditorContent');
    if (!draft || !tabs || !content) return;
    const attributeNames = Array.isArray(creation.attributeSettings?.attributeNames) ? creation.attributeSettings.attributeNames : [];
    const tabEntries = [{ id: 'identity', name: libraryText('Identity', '身份'), description: libraryText('Name and personal details', '名字与个人信息') }, ...(attributeNames.length ? [{ id: 'attributes', name: libraryText('Attributes', '属性'), description: libraryText('Starting values', '起始属性') }] : []), ...categories.map(category => ({ id: 'category:' + category.id, name: category.name || category.id, description: category.description || libraryText('World-defined options', '角色选项') })), { id: 'background', name: libraryText('Background', '背景故事'), description: libraryText('Write your own background', '手动输入背景') }, { id: 'portrait', name: libraryText('Portrait', '头像'), description: libraryText('Remote image URL', '远程图片地址') }];
    if (!tabEntries.some(entry => entry.id === newGameSetup.creatorTab)) newGameSetup.creatorTab = 'identity';
    const tabRenderKey = JSON.stringify(tabEntries);
    if (tabs.dataset.renderKey !== tabRenderKey) {
      tabs.innerHTML = tabEntries.map(entry => '<button type="button" role="tab" aria-selected="' + String(entry.id === newGameSetup.creatorTab) + '" class="' + (entry.id === newGameSetup.creatorTab ? 'active' : '') + '" data-character-editor-tab="' + escapeLibraryHtml(entry.id) + '"' + (entry.id.startsWith('category:') ? '' : ' data-display-original') + ' title="' + escapeLibraryHtml(entry.description) + '"><strong>' + escapeLibraryHtml(entry.name) + '</strong></button>').join('');
      tabs.dataset.renderKey = tabRenderKey;
    } else {
      tabs.querySelectorAll('[data-character-editor-tab]').forEach(tab => {
        const active = tab.dataset.characterEditorTab === newGameSetup.creatorTab;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-selected', String(active));
      });
    }
    const identity = characterDraftIdentity();
    if (newGameSetup.creatorTab === 'identity') {
      content.innerHTML = '<section class="character-create-section" data-display-original><h3>' + escapeLibraryHtml(libraryText('Identity', '身份')) + '</h3><p>' + escapeLibraryHtml(libraryText('Give your character a name and the details you want the story to use.', '填写希望故事使用的角色名字和身份信息。')) + '</p><div class="character-editor-identity"><label>' + escapeLibraryHtml(libraryText('Name', '名字')) + '<input data-creator-field="name" type="text" maxlength="80" value="' + escapeLibraryHtml(identity.name) + '" autocomplete="off" placeholder="' + escapeLibraryHtml(libraryText('Character name', '角色名')) + '"></label><label>' + escapeLibraryHtml(libraryText('Gender', '性别')) + '<input data-creator-field="gender" type="text" maxlength="80" value="' + escapeLibraryHtml(identity.gender) + '" placeholder="' + escapeLibraryHtml(libraryText('Optional', '可选')) + '"></label><label>' + escapeLibraryHtml(libraryText('Pronouns', '称谓 / 代词')) + '<input data-creator-field="pronouns" type="text" maxlength="80" value="' + escapeLibraryHtml(identity.pronouns) + '" placeholder="' + escapeLibraryHtml(libraryText('For example: she / they / traveler', '例如：她 / they / 旅人')) + '"></label><label>' + escapeLibraryHtml(libraryText('Current goal', '眼前目标')) + '<input data-creator-field="goal" type="text" maxlength="320" value="' + escapeLibraryHtml(identity.goal) + '" placeholder="' + escapeLibraryHtml(libraryText('Optional goal', '可选目标')) + '"></label></div></section>';
    } else if (newGameSetup.creatorTab === 'background') {
      content.innerHTML = '<section class="character-create-section" data-display-original><h3>' + escapeLibraryHtml(libraryText('Background', '背景故事')) + '</h3><p>' + escapeLibraryHtml(libraryText('This background will travel with the character into the story.', '手动输入的背景会随角色进入故事上下文。')) + '</p><div class="character-editor-identity"><label>' + escapeLibraryHtml(libraryText('Background', '背景故事')) + '<textarea data-creator-field="background" maxlength="2000" placeholder="' + escapeLibraryHtml(libraryText('Where did you come from, and what happened?', '你从哪里来，经历过什么？')) + '">' + escapeLibraryHtml(identity.background) + '</textarea></label></div></section>';
    } else if (newGameSetup.creatorTab === 'portrait') {
      const portraitUrl = remoteImageUrl(identity.portraitUrl);
      content.innerHTML = '<section class="character-create-section" data-display-original><h3>' + escapeLibraryHtml(libraryText('Portrait', '头像')) + '</h3><p>' + escapeLibraryHtml(libraryText('Add a durable HTTP(S) image address for this character.', '输入一个持久的 HTTP(S) 图片地址。')) + '</p><div class="character-editor-identity"><label>' + escapeLibraryHtml(libraryText('Portrait URL', '头像 URL')) + '<input data-creator-field="portraitUrl" type="url" inputmode="url" maxlength="2000" value="' + escapeLibraryHtml(identity.portraitUrl) + '" placeholder="https://…"></label><label>' + escapeLibraryHtml(libraryText('Portrait focus', '头像焦点')) + '<input data-creator-field="portraitFocus" type="text" maxlength="40" value="' + escapeLibraryHtml(identity.portraitFocus || '50% 35%') + '" placeholder="50% 35%"></label><div class="character-preview-art editor-portrait-preview' + (portraitUrl ? ' has-portrait' : '') + '"><span class="portrait-fallback">' + escapeLibraryHtml((identity.name || '?').slice(0, 1).toLocaleUpperCase()) + '</span>' + remoteArtMarkup(portraitUrl, identity.name || 'portrait', identity.portraitFocus) + '</div></div></section>';
    } else if (newGameSetup.creatorTab === 'attributes') {
      const settings = creation.attributeSettings || {};
      const names = Array.isArray(settings.attributeNames) ? settings.attributeNames : [];
      content.innerHTML = '<section class="character-create-section"><h3 data-display-original>' + escapeLibraryHtml(libraryText('Attributes', '属性分配')) + '</h3><p data-display-original>' + escapeLibraryHtml(settings.startingAttributePoints === undefined ? libraryText('This world supplies fixed starting values.', '这个世界使用固定起始属性。') : libraryText('Distribute the points supplied by this world.', '分配角色的起始属性点。')) + '</p><p data-display-original class="attribute-points-inline" id="creatorAttributeRemainingInline"></p><div class="character-attribute-grid">' + names.map(name => '<label><span data-display-kind="name">' + escapeLibraryHtml(name) + '</span><input type="number" data-creator-attribute="' + escapeLibraryHtml(name) + '" value="' + escapeLibraryHtml(draft.selection.attributeValues?.[name] ?? settings.startingAttributeValue ?? 0) + '" min="' + escapeLibraryHtml(settings.startingAttributeValue ?? 0) + '" max="' + escapeLibraryHtml(settings.maxStartingAttribute === undefined ? '' : Math.max(settings.maxStartingAttribute, currentSetupWorld()?.premadeCharacters?.find(character => character.id === draft.selection.presetId)?.creation?.attributeValues?.[name] ?? -Infinity)) + '"></label>').join('') + '</div></section>';
    } else {
      const categoryId = newGameSetup.creatorTab.replace(/^category:/, '');
      const category = categories.find(entry => entry.id === categoryId);
      const traits = (creation.traits || []).filter(trait => category?.traitIds?.includes(trait.id)).sort((left, right) => {
        const leftSelected = draft.selection.selectedTraitIds.includes(left.id);
        const rightSelected = draft.selection.selectedTraitIds.includes(right.id);
        const leftBlocked = !leftSelected && newGameSetup.creatorPreview?.optionStates?.[left.id]?.available === false;
        const rightBlocked = !rightSelected && newGameSetup.creatorPreview?.optionStates?.[right.id]?.available === false;
        return Number(leftBlocked) - Number(rightBlocked);
      });
      const max = Number.isInteger(category?.maxSelections) ? category.maxSelections : 0;
      content.innerHTML = '<section class="character-create-section"><h3>' + escapeLibraryHtml(category?.name || categoryId) + '</h3><p>' + escapeLibraryHtml(category?.description || '') + (max ? '<span data-display-original> · ' + escapeLibraryHtml(libraryText('Choose up to ' + max, '最多选择 ' + max + ' 项')) + '</span>' : '') + '</p><div class="character-editor-options">' + traits.map(trait => { const checked = draft.selection.selectedTraitIds.includes(trait.id); const state = newGameSetup.creatorPreview?.optionStates?.[trait.id]; const disabled = state && !state.available && !checked; const effects = Array.isArray(trait.effects) ? trait.effects.map(effect => {
        const match = typeof effect === 'string' ? effect.match(/^(.*?)\s+([+-]\d+(?:\.\d+)?)$/u) : null;
        const name = typeof effect === 'string' ? (match ? match[1] : effect) : effect?.name || effect?.id || '';
        const value = typeof effect === 'string' ? (match?.[2] || '') : Number.isFinite(effect?.modifier) ? (effect.modifier > 0 ? '+' : '') + effect.modifier : '';
        if (!name) return '';
        return '<span data-display-kind="name">' + escapeLibraryHtml(name) + '</span>' + (value ? '<span data-display-original> ' + escapeLibraryHtml(value) + '</span>' : '');
      }).filter(Boolean).join('<span data-display-original> · </span>') : ''; return '<label class="character-editor-option"><input type="checkbox" name="trait:' + escapeLibraryHtml(categoryId) + '" data-creator-trait="' + escapeLibraryHtml(trait.id) + '"' + (checked ? ' checked' : '') + (disabled ? ' disabled' : '') + '><span><strong>' + escapeLibraryHtml(trait.name || trait.id) + '</strong><small>' + escapeLibraryHtml(trait.description || '') + '</small>' + (effects ? '<em class="creator-effect-summary">' + effects + '</em>' : '') + (state?.reasons?.length && disabled ? '<em data-display-original>' + escapeLibraryHtml(state.reasons.join(' · ')) + '</em>' : '') + '</span></label>'; }).join('') + '</div></section>';
    }
    $('#customCharacterPreviewWorld').textContent = currentSetupWorld()?.title || '';
    $('#customCharacterPreviewName').textContent = identity.name || libraryText('Unnamed traveler', '未命名的旅人');
    $('#customCharacterPreviewTraits').innerHTML = draft.selection.selectedTraitIds.map(characterTraitNameMarkup).join('<span data-display-original> · </span>') || escapeLibraryHtml(libraryText('Character preview', '角色预览'));
    $('#customCharacterPreviewBackground').textContent = identity.background || libraryText('Free to define', '自由填写');
    const status = $('#customCharacterPreviewValidation');
    status.textContent = newGameSetup.creatorPreview?.validation?.valid ? libraryText('Ready to save', '可以保存') : libraryText('Previewing selection', '正在计算选择');
    updateCharacterEditorPreview();
  }

  function renderCharacterCreationPreviewArt() {
    const world = currentSetupWorld();
    const identity = characterDraftIdentity();
    const art = $('#customCharacterPreviewArt');
    if (!art) return;
    const url = remoteImageUrl(identity.portraitUrl);
    const key = url + '|' + identity.name + '|' + identity.portraitFocus;
    if (art.dataset.artKey === key) return;
    art.dataset.artKey = key;
    art.classList.remove('remote-art-broken');
    art.className = 'character-preview-art' + (url ? ' has-portrait portrait-placeholder' : ' is-empty');
    art.innerHTML = url
      ? '<span class="portrait-fallback" id="customCharacterPreviewInitial" data-portrait-initial>' + escapeLibraryHtml((identity.name || '?').slice(0, 1).toLocaleUpperCase()) + '</span>' + remoteArtMarkup(url, identity.name || world?.title || 'character', identity.portraitFocus)
      : '<div class="character-preview-empty"><svg><use href="#i-user"/></svg><span>' + escapeLibraryHtml(libraryText('Add a portrait when you are ready', '准备好后再添加头像')) + '</span></div>';
  }

  function updateCharacterEditorPreview() {
    const draft = newGameSetup.creatorDraft;
    if (!draft) return;
    const identity = characterDraftIdentity();
    const preview = newGameSetup.creatorPreview;
    const validation = preview?.validation || {};
    $('#customCharacterPreviewName').textContent = identity.name || libraryText('Unnamed traveler', '未命名的旅人');
    $('#customCharacterPreviewTraits').innerHTML = draft.selection.selectedTraitIds.map(characterTraitNameMarkup).join('<span data-display-original> · </span>') || escapeLibraryHtml(libraryText('Character preview', '角色预览'));
    $('#customCharacterPreviewBackground').textContent = identity.background || libraryText('Free to define', '自由填写');
    $('#customCharacterPreviewValidation').textContent = validation.valid ? libraryText('Ready to save', '可以保存') : preview ? libraryText('Review the choices below', '请检查下方选择') : libraryText('Previewing selection', '正在计算选择');
    const issues = Array.isArray(validation.issues) ? validation.issues.map(issue => issue?.message).filter(Boolean) : [];
    const issueNode = $('#customCharacterPreviewIssues');
    if (issueNode) {
      issueNode.hidden = !issues.length;
      issueNode.textContent = issues.join(' · ');
    }
    const settings = characterCreationData().attributeSettings || {};
    const names = Array.isArray(settings.attributeNames) ? settings.attributeNames : Object.keys(draft.selection.attributeValues || {});
    const original = currentSetupWorld()?.premadeCharacters?.find(character => character.id === draft.selection.presetId)?.creation?.attributeValues || {};
    const authoredPool = Number(settings.startingAttributePoints);
    const originalSpent = Object.values(original).reduce((sum, value) => sum + Math.max(0, Number(value) - Number(settings.startingAttributeValue || 0)), 0);
    const pointPool = Number.isFinite(authoredPool) ? Math.max(authoredPool, originalSpent) : NaN;
    const baseline = Number(settings.startingAttributeValue || 0);
    const spent = names.reduce((sum, key) => sum + Math.max(0, Number(draft.selection.attributeValues?.[key] ?? baseline) - baseline), 0);
    const remaining = Number.isFinite(pointPool) ? pointPool - spent : null;
    const remainingNode = $('#customCharacterRemainingPoints');
    const remainingText = remaining === null ? libraryText('Attribute points: fixed values', '属性点：固定起始值') : libraryText(`Attribute points remaining: ${remaining}`, `剩余属性点：${remaining}`);
    if (remainingNode) remainingNode.textContent = remainingText;
    const inlineRemaining = $('#creatorAttributeRemainingInline');
    if (inlineRemaining) inlineRemaining.textContent = remainingText;
    const attributeTab = $('[data-character-editor-tab="attributes"]');
    if (attributeTab) {
      attributeTab.classList.toggle('has-unspent-points', Number.isFinite(remaining) && remaining > 0);
      attributeTab.setAttribute('aria-label', Number.isFinite(remaining) && remaining > 0 ? libraryText(`${remaining} attribute points remaining`, `还有 ${remaining} 点属性未分配`) : libraryText('Attributes', '属性'));
    }
    const rulesNode = $('#customCharacterPreviewRules');
    if (rulesNode) {
      const character = preview?.character || draft.character;
      rulesNode.innerHTML = characterDetailMarkup(character) || escapeLibraryHtml(libraryText('Rules result will appear after preview.', '预览完成后显示规则结果。'));
    }
    const categories = Array.isArray(characterCreationData().categories) ? characterCreationData().categories : [];
    $$('[data-creator-trait]').forEach(input => {
      input.checked = draft.selection.selectedTraitIds.includes(input.dataset.creatorTrait);
      const categoryId = String(input.name || '').replace(/^trait:/, '');
      const category = categories.find(entry => entry.id === categoryId);
      const idsInCategory = new Set(category?.traitIds || []);
      const selectedInCategory = draft.selection.selectedTraitIds.filter(id => idsInCategory.has(id));
      const max = Number.isInteger(category?.maxSelections) ? category.maxSelections : 0;
      const state = preview?.optionStates?.[input.dataset.creatorTrait];
      input.disabled = Boolean(!input.checked && state && !state.available) || Boolean(!input.checked && max !== 1 && Number.isInteger(category?.maxSelections) && selectedInCategory.length >= max);
      const label = input.closest('.character-editor-option');
      if (!label) return;
      let reason = label.querySelector('[data-option-reasons]');
      const reasons = state?.reasons || [];
      if (!reason && reasons.length) {
        reason = document.createElement('em');
        reason.dataset.optionReasons = 'true';
        reason.dataset.displayOriginal = '';
        label.querySelector('span')?.append(reason);
      }
      if (reason) {
        reason.textContent = reasons.join(' · ');
        reason.hidden = !reasons.length;
      }
    });
    // Keep option positions and focused inputs stable while async previews arrive.
    // renderCharacterEditor sorts available options when the category is opened.
    renderCharacterCreationPreviewArt();
  }

  function scheduleCharacterPreview() {
    newGameSetup.creatorPreviewRequest += 1;
    newGameSetup.creatorPreviewController?.abort();
    if (newGameSetup.creatorPreviewTimer) window.clearTimeout(newGameSetup.creatorPreviewTimer);
    newGameSetup.creatorPreviewTimer = window.setTimeout(() => {
      newGameSetup.creatorPreviewTimer = null;
      void requestCharacterPreview();
    }, 220);
  }

  function creatorSelectionPayload() {
    const draft = newGameSetup.creatorDraft || {};
    return { presetId: draft.selection?.presetId || null, selectedTraitIds: [...(draft.selection?.selectedTraitIds || [])], attributeValues: { ...(draft.selection?.attributeValues || {}) } };
  }

  async function requestCharacterPreview() {
    const world = currentSetupWorld();
    const draft = newGameSetup.creatorDraft;
    if (!world || !draft || draft.worldKey !== world.key) return null;
    const previewWorldKey = world.key;
    const requestId = ++newGameSetup.creatorPreviewRequest;
    newGameSetup.creatorPreviewController?.abort();
    const controller = new AbortController();
    newGameSetup.creatorPreviewController = controller;
    $('#characterPreviewError').hidden = true;
    try {
      const payload = await fetchLibraryJson('/library/worlds/' + encodeURIComponent(world.key || world.id) + '/character-preview', { method: 'POST', body: { sourceHash: world.sourceHash, selection: creatorSelectionPayload(), identity: { ...draft.identity } }, signal: controller.signal });
      if (requestId !== newGameSetup.creatorPreviewRequest || controller.signal.aborted || currentSetupWorld()?.key !== previewWorldKey || newGameSetup.creatorDraft !== draft) return null;
      newGameSetup.creatorPreview = payload;
      if (payload.character) draft.character = payload.character;
      updateCharacterEditorPreview();
      return payload;
    } catch (error) {
      if (error.name === 'AbortError' || requestId !== newGameSetup.creatorPreviewRequest) return null;
      $('#characterPreviewError').textContent = error.message;
      $('#characterPreviewError').hidden = false;
      return null;
    }
  }

  function renderCharacterCreationPreview() {
    renderCharacterEditor();
  }

  function syncStoryStartControls() {
    renderPreparationSummary();
  }

  function customizeSelectedPremade() {
    const world = currentSetupWorld();
    const character = world?.premadeCharacters?.find(entry => entry.id === newGameSetup.selectedPremadeId);
    if (!world || !character) return;
    const creation = character.creation || {};
    newGameSetup.creatorDraft = {
      worldKey: world.key,
      selection: {
        presetId: creation.presetId || character.id || null,
        selectedTraitIds: [...(creation.selectedTraitIds || [])],
        attributeValues: { ...(creation.attributeValues || {}) }
      },
      identity: { id: character.id, name: character.name || '', gender: character.gender || '', pronouns: character.pronouns || '', background: character.description || character.background || '', goal: character.goal || '', portraitUrl: character.portraitUrl || '', portraitFocus: character.portraitFocus || '50% 35%' },
      character: null,
      savedCharacter: null,
      saved: false,
      dirty: true
    };
    newGameSetup.creatorTab = 'identity';
    openCharacterCreator();
  }

  function submitCharacterCreation(event) {
    event.preventDefault();
    void saveCharacterDraft();
  }

  async function saveCharacterDraft() {
    if (newGameSetup.creatorSaveBusy) return false;
    const draft = newGameSetup.creatorDraft;
    if (!draft) return false;
    newGameSetup.creatorSaveBusy = true;
    const button = $('#saveCharacterDraft');
    if (button) {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    }
    try {
      return await saveCharacterDraftUnsafe(draft);
    } finally {
      newGameSetup.creatorSaveBusy = false;
      if (button) {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    }
  }

  async function saveCharacterDraftUnsafe(draft) {
    const world = currentSetupWorld();
    const worldKey = world?.key;
    if (!world || newGameSetup.creatorDraft !== draft || draft.worldKey !== worldKey) return false;
    if (newGameSetup.creatorPreviewTimer) {
      window.clearTimeout(newGameSetup.creatorPreviewTimer);
      newGameSetup.creatorPreviewTimer = null;
    }
    if (!String(draft.identity?.name || '').trim()) {
      newGameSetup.creatorTab = 'identity';
      renderCharacterEditor();
      const field = $('[data-creator-field="name"]');
      if (field) field.focus();
      $('#characterPreviewError').textContent = libraryText('Enter a character name before saving.', '保存前请填写角色名字。');
      $('#characterPreviewError').hidden = false;
      return false;
    }
    const preview = await requestCharacterPreview();
    if (newGameSetup.creatorDraft !== draft || currentSetupWorld()?.key !== worldKey) return false;
    if (!preview?.validation?.valid || !preview.character) {
      const issues = preview?.validation?.issues?.map(issue => issue.message).filter(Boolean) || [libraryText('Finish the required character choices first.', '请先完成角色必需的选择。')];
      $('#characterPreviewError').textContent = issues.join(' ');
      $('#characterPreviewError').hidden = false;
      if (!draft.identity?.name?.trim()) {
        newGameSetup.creatorTab = 'identity';
        renderCharacterEditor();
        $('[data-creator-field="name"]')?.focus();
      }
      return false;
    }
    draft.storageId ||= 'custom:' + (crypto.randomUUID?.() || Date.now().toString(36));
    if (!writeCustomCharacter({ id: draft.storageId, worldKey, sourceHash: world.sourceHash, selection: structuredClone(draft.selection), identity: structuredClone(draft.identity), character: structuredClone(preview.character), updatedAt: new Date().toISOString() })) {
      $('#characterPreviewError').textContent = libraryText('The browser could not save this character locally.', '浏览器无法在本地保存这个角色。');
      $('#characterPreviewError').hidden = false;
      return false;
    }
    draft.character = preview.character;
    draft.savedCharacter = preview.character;
    draft.saved = true;
    draft.dirty = false;
    newGameSetup.selectedPremadeId = '';
    newGameSetup.selectedStoryStartId = selectedStoryStart(world)?.id || newGameSetup.selectedStoryStartId;
    renderPreparation();
    setMainMenuPage('character-select');
    return true;
  }

  function startSelectedAdventure() {
    const world = currentSetupWorld();
    const storyStartId = selectedStoryStart(world)?.id;
    if (!world || !storyStartId) {
      openJourneyReview();
      return;
    }
    const { preset, character } = selectedSetupCharacter(world);
    if (!character) {
      openJourneyReview();
      return;
    }
    const preparedCharacter = preset ? {
      ...preset,
      templateId: preset.templateId || preset.id,
      background: preset.background || preset.description || '',
      replacesNpcId: preset.replacesNpcId || preset.replacesNpc || ''
    } : character;
    finishGameSetup({ source: preset ? 'premade' : 'created', button: $('#startAdventure'), character: preparedCharacter, storyStartId });
  }


  async function finishGameSetup({ source, button, character, storyStartId }) {
    const world = currentSetupWorld();
    const storyStartSummary = world?.storyStarts?.find(start => start.id === storyStartId);
    if (!world || gameSetupStarting) return;
    if (!storyStartSummary?.playable) {
      syncStoryStartControls();
      toast(libraryText('Unable to start session', '无法开始会话'), libraryText('The selected story opening is unavailable.', '所选剧情开场不可用。'));
      return;
    }
    const previousSession = activeSession;
    gameSetupStarting = true;
    if (button) {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    }
    try {
      await runtimeV2Ready;
      await assertWorldReadyForSession(world.key || world.id);
      const startPayload = await fetchLibraryJson(`/library/worlds/${encodeURIComponent(world.key || world.id)}/start/${encodeURIComponent(storyStartId)}`);
      const storyStart = startPayload.start;
      if (!storyStart?.id) throw new Error(libraryText('The selected story opening is unavailable.', '所选剧情开场不可用。'));
      activeSession = createPlayableSessionV2({ source, world, character, storyStart });
      const errors = sessionRuntime.validateSession(activeSession);
      if (errors.length) throw new Error(errors.join(' '));
      pendingOpeningSessionRollback = {
        sessionId: uiSelectors.sessionId(activeSession),
        previousSession
      };
      persistActiveSession();
      enterPreparedSession();
    } catch (error) {
      if (pendingOpeningSessionRollback?.sessionId === uiSelectors.sessionId(activeSession)) {
        pendingOpeningSessionRollback = null;
      }
      activeSession = previousSession;
      toast(libraryText('Unable to start session', '无法开始会话'), error.message);
    } finally {
      gameSetupStarting = false;
      if (button) {
        button.removeAttribute('aria-busy');
      }
      renderPreparationSummary();
      syncStoryStartControls();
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

  function commitSessionStateOps(ops, transactionPrefix) {
    if (!uiSelectors.isV2(activeSession)) {
      const storyStart = sessionRuntimeContext(activeSession).storyStart || activeSession.storyStart || {};
      const locations = storyStart.locations || [];
      const areas = locations.flatMap(location => location.areas || []);
      const migrated = sessionRuntime.migrateSessionV1ToV2(activeSession, {
        timestamp: new Date().toISOString(),
        sourceHash: activeSession.world?.sourceHash || '',
        knownAreaIds: areas.map(area => area.id),
        sessionAreaOverlays: Object.fromEntries(areas.map(area => [area.id, { name: area.name, summary: area.summary, exits: area.exits || [] }])),
        worldRef: { id: activeSession.world?.id, version: activeSession.world?.version, hash: activeSession.world?.sourceHash },
        narrativeLanguage: activeSession.settings?.narrativeLanguage || uiLocale,
        uiLanguage: activeSession.settings?.uiLanguage || uiLocale,
        experienceFocus: activeSession.settings?.experienceFocus || 'balanced',
        gameIntensity: activeSession.settings?.gameIntensity || 'standard',
        livingWorld: activeSession.settings?.livingWorld === true
      });
      if (migrated.migrationReport.status === 'blocked') throw new Error(migrated.migrationReport.conflicts.map(conflict => conflict.code).join(' '));
      sessionRuntime.replaceSession(activeSession, migrated.session);
      persistActiveSession();
    }
    const transactionId = transactionPrefix + ':' + Date.now();
    const result = stateReducer.applyStateOps(activeSession, ops, { transactionId, timestamp: new Date().toISOString() });
    if (!result.ok) throw new Error(result.errors?.[0]?.message || 'Session update failed.');
    atomicRuntime.persistApplyCandidate({
      candidate: result.session,
      persist: persistSessionCandidateStrict,
      apply: candidate => sessionRuntime.replaceSession(activeSession, candidate),
      snapshot: () => sessionRuntime.snapshot(activeSession),
      restore: previous => sessionRuntime.replaceSession(activeSession, previous),
      isCurrent: () => Boolean(activeSession)
    });
    return activeSession;
  }

  function turnPipelineVersion(session) {
    return uiSelectors.isV2(session) ? 'v2' : 'legacy';
  }

  async function prepareHistoryPersistence(session, staged, { signal, transactionId } = {}) {
    if (!uiSelectors.isV2(session) || !staged?.nextSession) return;
    signal?.throwIfAborted();
    staged.historyPreparation ||= window.TextAdventureHistoryRuntime.prepareHistorySegment(session, staged.nextSession, {
      transactionId: transactionId || staged.transactionId
    });
    staged.nextSession.narrative.history = staged.historyPreparation.descriptor;
    const response = await fetchAiBridge('/library/saves/' + encodeURIComponent(uiSelectors.sessionId(session)) + '/history/prepare', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ segment: staged.historyPreparation.segment }), ...(signal ? { signal } : {})
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(result.detail || result.error || libraryText('History could not be saved. Retry this turn.', '原文记录保存失败，请重试本回合。')), {
      code: result.code || 'history-prepare-failed'
    });
    signal?.throwIfAborted();
  }

  async function restoreStoryMemory(session) {
    if (!uiSelectors.isV2(session)) return false;
    const history = window.TextAdventureHistoryRuntime;
    const { records, history: descriptor } = session.narrative;
    // Retained originals can be upgraded locally. Older turns need their archived source.
    const known = new Set(records.map(record => record.id));
    let upgradeArchived = false;
    for (const item of session.canon.memorySummaries) {
      if (item?.authority !== history.EPISODE || !item.recordId || known.has(item.recordId)) continue;
      if (history.needsDigestUpgrade(item)) upgradeArchived = true;
      known.add(item.recordId);
    }
    let recovered = [];
    if (descriptor && (upgradeArchived || known.size !== descriptor.recordCount)) {
      try {
        const page = await fetchLibraryJson('/library/saves/' + encodeURIComponent(uiSelectors.sessionId(session)) + '/history/memories',
          { method: 'POST', body: { descriptor } });
        if (page.incomplete) console.warn('Partial narrative memory recovery:', page.incomplete.code);
        recovered = page.memories || [];
      } catch (error) { console.warn('Could not recover archived memories:', error.message); }
    }
    if (session.narrative.history?.head !== descriptor?.head || session.narrative.records !== records) return false;
    return history.updateMemories(session, records.slice(0, -1), recovered);
  }

  function sessionForDmRequest(session) {
    const copy = sessionRuntime.snapshot(session);
    copy.narrative.records = copy.narrative.records.map(record => {
      const value = { ...record };
      delete value.narrativeRetrySnapshot;
      delete value.openingPlanSnapshot;
      return value;
    });
    return copy;
  }

  function stagePreparedTurn(transaction, result, session, signal) {
    return turnPipelineVersion(session) === 'v2'
      ? stageTurnV2WithTriggers(transaction, result, session, signal)
      : gmRuntime.stageTurn(transaction, result, sessionRuntime);
  }

  function preflightPreparedTurn(session, staged) {
    return turnPipelineVersion(session) === 'v2'
      ? gmRuntime.preflightTurnV2(session, staged)
      : gmRuntime.preflightTurn(session, staged);
  }

  async function presentPreparedTurn(staged, session, {
    playback = true,
    includeAction = false,
    revealChecks = true,
    beforePresentation = null,
    signal = null
  } = {}) {
    const before = new Set(storyFeed.children);
    try {
      beforePresentation?.();
      refreshPreparedSessionLocationPresentation(session);
      renderSessionTools();
      renderJournalTab(activeJournalTab);
      if (pendingOpeningSessionRollback?.sessionId === uiSelectors.sessionId(session)) pendingOpeningSessionRollback = null;
      if (includeAction) {
        const recordId = staged.nextSession?.narrative?.records?.at(-1)?.id;
        if (recordId) {
          $$('[data-narrative-record-id]', storyFeed).filter(node => node.dataset.narrativeRecordId === recordId).forEach(node => node.remove());
        }
        $('.action-waiting', storyFeed)?.remove();
        if (staged.plan?.turn > 0) {
          appendTurnMarker(staged.plan.turn);
          const recoveredAction = String(
            staged.plan?.intent?.rawText
              || staged.resolution?.intent?.rawText
              || staged.plan?.intent?.action
              || ''
          ).trim();
          if (recoveredAction) storyFeed.append(createActionCard(recoveredAction));
        }
      }
      if (revealChecks) appendCheckReveal(uiSelectors.turn(staged.nextSession || session), staged.checkResults);
      if (playback) await playPreparedNarrative(staged, staged.nextSession || session, { signal });
      else appendPreparedNarrative(staged, staged.nextSession || session);
    } catch (error) {
      [...storyFeed.children].filter(node => !before.has(node)).forEach(node => node.remove());
      throw error;
    }
  }

  function recoveryCompatibility(session, recovery) {
    const expectedPipeline = turnPipelineVersion(session);
    const storedPipeline = String(recovery?.pipelineVersion || '').trim();
    if (storedPipeline && ['legacy', 'v2'].includes(storedPipeline) && storedPipeline !== expectedPipeline) {
      return { ok: false, reason: 'recovery-pipeline-mismatch' };
    }
    const transactionId = String(recovery?.transactionId || '').trim();
    const resolutionId = String(recovery?.resolution?.id || recovery?.resolution?.transactionId || '').trim();
    const stagedId = String(recovery?.staged?.transactionId || '').trim();
    if ((resolutionId && resolutionId !== transactionId) || (stagedId && stagedId !== transactionId)) {
      return { ok: false, reason: 'recovery-transaction-mismatch' };
    }
    const base = recovery?.resolution?.base || recovery?.staged?.base;
    const currentRevision = Number(uiSelectors.revision(session));
    if (recovery.committed === true) {
      const candidate = recovery.staged?.nextSession;
      if (!candidate || Number(uiSelectors.revision(candidate)) !== currentRevision
        || String(candidate.updatedAt || '') !== String(session.updatedAt || '')) {
        return { ok: false, reason: 'recovery-stale' };
      }
      return { ok: true, pipelineVersion: storedPipeline || expectedPipeline };
    }
    if (Number.isFinite(Number(recovery?.baseRevision)) && Number(recovery.baseRevision) !== currentRevision) {
      return { ok: false, reason: 'recovery-stale' };
    }
    if (base && Number.isFinite(Number(base.revision)) && Number(base.revision) !== currentRevision) {
      return { ok: false, reason: 'recovery-stale' };
    }
    if (expectedPipeline === 'v2' && base?.updatedAt && String(base.updatedAt) !== String(session.updatedAt)) {
      return { ok: false, reason: 'recovery-stale' };
    }
    return { ok: true, pipelineVersion: storedPipeline || expectedPipeline };
  }

  function unusableRecoveryDiagnostic(code, detail = '') {
    return { kind: 'unusable-recovery', code: String(code || 'recovery-unavailable'), detail: String(detail || '') };
  }

  function restoreTurnRecovery(session) {
    let rawRecovery = null;
    try { rawRecovery = sessionStorage.getItem(TURN_RECOVERY_STORAGE_KEY); }
    catch (error) { return unusableRecoveryDiagnostic('recovery-storage-read-failed', error.message); }
    if (rawRecovery === null) return null;
    let recovery = null;
    try { recovery = JSON.parse(rawRecovery); }
    catch (error) { return unusableRecoveryDiagnostic('recovery-format-invalid', error.message); }
    if (!recovery || typeof recovery !== 'object' || Array.isArray(recovery)) {
      return unusableRecoveryDiagnostic('recovery-payload-invalid', 'Recovery snapshot payload is invalid.');
    }
    if (recovery.sessionId !== uiSelectors.sessionId(session)) {
      return unusableRecoveryDiagnostic('recovery-session-mismatch', 'Recovery snapshot belongs to a different Session.');
    }
    const compatibility = recoveryCompatibility(session, recovery);
    if (!compatibility.ok) {
      return compatibility.reason === 'recovery-stale'
        ? compatibility.reason
        : unusableRecoveryDiagnostic(compatibility.reason);
    }
    const appendRecoveredTurn = (staged, { playback = false, signal = null } = {}) => presentPreparedTurn(staged, session, {
      playback,
      signal,
      includeAction: true,
      revealChecks: staged.plan?.kind !== 'opening' && staged.plan?.intent?.kind !== 'opening'
    });
    let restored = false;
    try {
      restored = sessionTurnController.restoreRecovery(recovery, {
        sessionId: uiSelectors.sessionId(session),
        pipelineVersion: compatibility.pipelineVersion,
        isCurrent: () => activeSession === session,
        narrate: (transaction, context) => requestGmTurn({ turnPlan: transaction.plan }, { signal: context.signal, configuration: transaction.generationConfiguration }),
        validate: (transaction, result, context) => stagePreparedTurn(transaction, result, session, context.signal),
        preflight: staged => preflightPreparedTurn(session, staged),
      preparePersistence: (staged, context) => prepareHistoryPersistence(session, staged, context),
        present: (staged, context) => appendRecoveredTurn(staged, { playback: true, signal: context.signal }),
        persist: persistSessionCandidateStrict,
        apply: candidate => sessionRuntime.replaceSession(session, candidate),
        candidate: staged => staged.nextSession,
        snapshot: () => sessionRuntime.snapshot(session),
        restore: previous => sessionRuntime.replaceSession(session, previous),
        finalize: staged => {
          clearTurnRecoveryControls();
          appendSettlement(uiSelectors.turn(session), staged.settlements);
          appendWaiting();
        }
      });
    } catch (error) {
      return unusableRecoveryDiagnostic(error?.code || 'recovery-unavailable', error?.message);
    }
    return restored ? recovery.status : unusableRecoveryDiagnostic('recovery-unavailable', 'The pending turn could not be restored.');
  }

  const activeSessionHydrations = new Map();
  const hydratedWorldSessionIds = new Set();
  function hydrateActiveSessionFromWorld({ force = false, allowDuringTransaction = false } = {}) {
    const session = activeSession;
    if (!session) return Promise.resolve({ status: 'skipped', changed: false });
    const sessionId = uiSelectors.sessionId(session);
    if (activeSessionHydrations.has(sessionId)) return activeSessionHydrations.get(sessionId);
    if (!force && hydratedWorldSessionIds.has(sessionId)) return Promise.resolve({ status: 'cached', changed: false });
    if (!allowDuringTransaction && sessionTurnController.getState(sessionId).status !== 'idle') {
      return Promise.resolve({ status: 'busy', changed: false });
    }
    const worldView = uiSelectors.world(session);
    const worldKey = worldView.key || worldView.id;
    const hydration = fetchLibraryJson(`/library/worlds/${encodeURIComponent(worldKey)}` + savedWorldQuery(session.worldRef))
      .then(async payload => {
        if (!payload.world) throw new Error('The world package did not return hydration data.');
        if (session.worldRef?.hash && !sessionRuntime.checkWorldCompatibility(session,payload.world).compatible)
          throw new Error('找不到此进度使用的世界版本，请先恢复原版或迁移副本。');
        const memoryChanged = await restoreStoryMemory(session);
        if (activeSession !== session) return { status: 'superseded', changed: false };
        const context = sessionRuntimeContext(session);
        const storyStartId = context.storyStart?.id || context.storyStartId || session.worldRef?.storyStartId;
        const storyStart = context.storyStart || payload.world.storyStarts?.find(start => start.id === storyStartId) || null;
        setSessionRuntimeContext(session, payload.world, storyStart);
        const projectionChanged = backfillPremadePlayerProjection(session.player, payload.world);
        if (projectionChanged || memoryChanged) persistActiveSession();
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
        hydratedWorldSessionIds.add(sessionId);
        mapCanvas.dataset.sessionMapKey = '';
        if ((prepared.changed || projectionChanged) && document.body.dataset.runtime === 'world') {
          refreshPreparedSessionLocationPresentation(session);
        }
        return { status: 'hydrated', changed: prepared.changed || projectionChanged || memoryChanged };
      })
      .catch(error => { throw error; })
      .finally(() => {
        if (activeSessionHydrations.get(sessionId) === hydration) activeSessionHydrations.delete(sessionId);
        if (activeSession === session) projectSessionTurnBusy(session);
      });
    activeSessionHydrations.set(sessionId, hydration);
    projectSessionTurnBusy(session);
    return hydration;
  }

  function sessionLocationHierarchy(session) {
    const context = sessionRuntimeContext(session);
    const area = uiSelectors.currentArea(session);
    const locationId = uiSelectors.isV2(session) ? session.locationState.currentLocationId : session.currentLocation?.id;
    const areaId = uiSelectors.isV2(session) ? session.locationState.currentAreaId : session.currentLocation?.areaId;
    const worldLocations = context.world?.worldMap?.locations || context.world?.map?.locations || [];
    const storyLocation = (context.storyStart?.locations || []).find(entry => entry.id === locationId) || {};
    const mapLocation = worldLocations.find(entry => entry.id === locationId) || {};
    const location = { ...mapLocation, ...storyLocation };
    const regions = context.world?.worldMap?.regions || context.world?.map?.regions || [];
    const region = regions.find(entry => entry.id === location.region || entry.name === location.region) || {};
    const realms = context.world?.worldMap?.realms || context.world?.map?.realms || [];
    const realm = realms.find(entry => entry.id === region.realm || entry.name === region.realm) || {};
    return {
      realmName: String(realm.name || region.realm || location.realm || '').trim(),
      regionName: String(region.name || location.region || '').trim(),
      locationId: String(locationId || '').trim(),
      locationName: String(location.name || area.locationName || locationId || '').trim(),
      areaId: String(areaId || '').trim(),
      areaName: String(area.name || '').trim(),
      location,
      region,
      area
    };
  }

  function sessionSceneLabel(session) {
    const hierarchy = sessionLocationHierarchy(session);
    return [hierarchy.locationName, hierarchy.areaName].filter(Boolean).join(' — ') || libraryText('Unknown scene', '未知场景');
  }

  function renderActiveThreads(session) {
    const root = $('#ambientThreadList');
    if (!root) return;
    const card = $('#ambientThreadsCard');
    const threads = (session?.canon?.unresolvedThreads || []).filter(thread => thread?.status !== 'resolved');
    const activeQuest = uiSelectors.activeQuest(session);
    const questPressure = activeQuest ? uiSelectors.currentQuestStep(activeQuest) : '';
    root.replaceChildren();
    if (!threads.length && !questPressure) {
      if (card) card.hidden = true;
      const empty = document.createElement('p');
      empty.textContent = libraryText('No unresolved thread is active here.', '当前没有未解决的线索。');
      root.append(empty);
      return;
    }
    if (card) card.hidden = false;
    threads.slice(0, 4).forEach(thread => {
      const item = document.createElement('p');
      item.textContent = thread.title || thread.currentSituation || thread.unresolvedTension || thread.summary || thread.id;
      root.append(item);
    });
    if (questPressure) {
      const item = document.createElement('p');
      item.textContent = questPressure;
      root.append(item);
    }
  }

  function preparedSessionLocation(session) {
    const view = uiSelectors.view(session);
    const hierarchy = sessionLocationHierarchy(session);
    return hierarchy.locationName || view?.area.name || view?.world.title || libraryText('Unknown location', '未知地点');
  }

  function refreshPreparedSessionLocationPresentation(session) {
    if (!session) return;
    const view = uiSelectors.view(session);
    const hierarchy = sessionLocationHierarchy(session);
    const locationArt = view.area.imageUrl || hierarchy.location.imageUrl || view.world.coverUrl;
    const location = hierarchy.locationName || view.area.name;
    const sceneLabel = sessionSceneLabel(session);
    const sceneArt = $('.scene-art', storyStage);
    sceneArt?.classList.remove('remote-art-broken');
    if (sceneArt) {
      sceneArt.innerHTML = remoteArtMarkup(locationArt, location, view.area.imageFocus)
        + '<div class="scene-art-label"><span>' + escapeLibraryHtml(view.world.title + ' · ' + location) + '</span><small>' + escapeLibraryHtml(view.area.locationName || view.world.title) + '</small></div>';
    }
    $('#sceneName').textContent = sceneLabel;
    $('#sceneTime').textContent = libraryText(`Turn ${uiSelectors.turn(session)}`, `第 ${uiSelectors.turn(session)} 回合`);
    $('#sceneMode').textContent = libraryText('Current', '当前');
    const sceneStatus = $('.scene-status > span');
    if (sceneStatus) sceneStatus.textContent = libraryText('Current', '当前');
    const pulseCard = $('#ambientPulseCard');
    const pulse = (session.scene?.signals || []).map(signal => signal?.summary || signal?.text).filter(Boolean);
    if (pulseCard) pulseCard.hidden = !pulse.length;
    if (pulse.length) {
      $('#ambientPulseTitle').textContent = sceneLabel;
      $('#ambientPulseText').textContent = pulse.join(' · ');
    }
    renderActiveThreads(session);
    renderActiveSessionParty();
    renderSceneCast();
    mapCanvas.dataset.sessionMapKey = '';
    renderMapDetail(currentSessionMapNodeId(), { select: false });
    if ($('#characterPanel').classList.contains('is-open')) {
      const activeTab = $('[data-tabs="character"] button.active')?.dataset.tab || 'stats';
      renderCharacterProfile(activeProfileCharacterId);
      renderCharacterTab(activeTab);
    }
    if (!quickSheet.hidden && quickSheet.dataset.kind) {
      openQuickSheet(quickSheet.dataset.kind, quickSheet.dataset.characterId, { focus: false });
    }
  }

  function preparedNarrativeBeats(result, session) {
    const terminology = sessionRuntimeContext(session).localization?.terminology;
    if (terminology) result = TextAdventureLocalization.normalizeNarrativeFields(result, terminology);
    const blocks = (Array.isArray(result.draft?.blocks) ? result.draft.blocks : []).flatMap(block => {
      if (block?.type !== 'narration') return [block];
      const source = String(block.text || '').trim();
      const paragraphs = source.split(/\n\s*\n/).map(value => value.trim()).filter(Boolean);
      const subtitleSource = String(block.subtitleText || '').trim();
      const subtitleParagraphs = subtitleSource.split(/\n\s*\n/).map(value => value.trim()).filter(Boolean);
      if (paragraphs.length > 1 && subtitleSource && subtitleParagraphs.length === paragraphs.length) {
        return paragraphs.map((paragraph, index) => ({ ...block, id: `${block.id || 'narration'}:${index + 1}`, text: paragraph, subtitleText: subtitleParagraphs[index], characterActions: index === 0 ? (block.characterActions || []) : [] }));
      }
      if (paragraphs.length > 1 && subtitleSource) return [{ ...block, text: source, subtitleText: subtitleSource, characterActions: block.characterActions || [] }];
      if (paragraphs.length > 1) return paragraphs.map((paragraph, index) => ({ ...block, id: `${block.id || 'narration'}:${index + 1}`, text: paragraph, ...(index ? { subtitleText: '' } : {}), characterActions: index === 0 ? (block.characterActions || []) : [] }));
      return [block];
    });
    if (!blocks.length && result.renderedText) return [{ type: 'narration', text: result.renderedText }];
    return blocks.map(rawBlock => {
      const block = uiSelectors.narrativePresentation(session, rawBlock);
      if (block.type === 'dialogue') {
        const speaker = uiSelectors.dialogueSpeaker(session, block);
        if (!speaker) {
          return { type: 'narration', text: String(block.text || '') };
        }
        const portrait = characterPortraitPresentation(speaker);
        const portraitUrl = characterPortraitSource(speaker);
        const characterId = uiSelectors.actorId(speaker);
        const color = characterThemeColors.has(characterId)
          ? characterThemeColor(speaker)
          : resolveCharacterThemeColor(speaker, portraitUrl);
        return {
          ...block,
          speaker: speaker.name,
          characterId,
          initial: speaker.name.trim().slice(0, 1).toLocaleUpperCase() || '•',
          portrait: portraitUrl,
          portraitFocus: portrait.focus,
          color,
          delivery: block.delivery || (String(session.settings?.primaryDisplayLanguage || session.settings?.narrativeLanguage || '').toLowerCase().startsWith('zh') ? '说道' : 'says')
        };
      }
      return block;
    });
  }

  function appendPreparedNarrative(result, session) {
    const beats = preparedNarrativeBeats(result, session);
    beats.forEach(appendStoryBeat);
    const blocks = Array.isArray(result.draft?.blocks) ? result.draft.blocks : [];
    return result.renderedText || blocks.map(block => block.text).filter(Boolean).join('\n\n');
  }

  function playPreparedNarrative(result, session, { signal = null } = {}) {
    const beats = preparedNarrativeBeats(result, session);
    if (!beats.length) return Promise.resolve('');
    return new Promise(resolve => {
      const complete = () => {
        signal?.removeEventListener('abort', cancel);
        resolve(result.renderedText || beats.map(beat => beat.text).filter(Boolean).join('\n\n'));
      };
      const cancel = () => {
        activeQueue.slice(queueIndex).forEach(appendStoryBeat);
        finishQueue();
      };
      openBeatQueue(beats, { commit: true, onComplete: complete });
      signal?.addEventListener('abort', cancel, { once: true });
    });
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
    const hierarchy = sessionLocationHierarchy(session);
    const location = hierarchy.locationName || preparedSessionLocation(session);
    const locationSummary = String(uiSelectors.currentArea(session).summary || hierarchy.location.summary || '').trim();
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

  function recoveryUnavailableMessage(code) {
    return `${libraryText(
      'This pending turn cannot be safely recovered. Discard it explicitly before continuing.',
      '这个待恢复回合无法安全恢复，请先明确丢弃后再继续。'
    )} [${String(code || 'recovery-unavailable')}]`;
  }

  function showUnusableRecoveryControls(session, diagnostic) {
    const sessionId = uiSelectors.sessionId(session);
    let code = String(diagnostic?.code || 'recovery-unavailable');
    unusableRecoverySessionId = sessionId;
    turnSurfaceError = { code, message: recoveryUnavailableMessage(code), retry: null };
    clearTurnRecoveryControls();
    const node = document.createElement('div');
    node.className = 'turn-recovery-controls';
    node.dataset.recoveryMode = 'unusable';
    node.dataset.recoveryErrorCode = code;
    const copy = document.createElement('span');
    copy.textContent = turnSurfaceError.message;
    const discard = document.createElement('button');
    discard.type = 'button';
    discard.className = 'recovery-discard';
    discard.textContent = libraryText('Discard pending turn', '丢弃待恢复回合');
    discard.addEventListener('click', () => {
      try {
        sessionStorage.removeItem(TURN_RECOVERY_STORAGE_KEY);
      } catch (error) {
        code = 'recovery-discard-failed';
        node.dataset.recoveryErrorCode = code;
        turnSurfaceError = { code, message: recoveryUnavailableMessage(code), retry: null };
        copy.textContent = turnSurfaceError.message;
        projectSessionTurnBusy(session);
        return;
      }
      if (unusableRecoverySessionId === sessionId) unusableRecoverySessionId = '';
      clearTurnRecoveryControls();
      clearTurnSurfaceError();
      projectSessionTurnBusy(session);
    });
    node.append(copy, discard);
    storyFeed.append(node);
    scrollStoryTo(node);
    projectSessionTurnBusy(session);
  }

  function restoreCharacterSelectionAfterOpeningAbandon(session) {
    const sessionId = uiSelectors.sessionId(session);
    const previousSession = pendingOpeningSessionRollback?.sessionId === sessionId
      ? pendingOpeningSessionRollback.previousSession
      : null;
    pendingOpeningSessionRollback = null;
    activeSession = previousSession;
    storyBusy = false;
    try {
      if (activeSession) persistActiveSession();
      else {
        localStorage.removeItem(CURRENT_SESSION_STORAGE_KEY);
        localStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
      }
    } catch { /* The abandoned opening is still removed from in-memory play state. */ }
    showMainMenu('character-select');
    if (currentSetupWorld()) {
      renderSetupWorldHeaderArt();
      renderPremadeCharacterList();
      renderPremadeCharacterDetail();
    }
  }

  function abandonPendingTurn(session) {
    const sessionId = uiSelectors.sessionId(session);
    const state = sessionTurnController.getState(sessionId);
    const opening = state.kind === 'opening';
    const aborted = sessionTurnController.abort(sessionId, 'Player abandoned the pending turn.');
    clearTurnRecoveryControls();
    if (opening && !state.committed) restoreCharacterSelectionAfterOpeningAbandon(session);
    else projectSessionTurnBusy(session);
    return aborted;
  }

  function showTurnRecoveryControls(session, message) {
    clearTurnRecoveryControls();
    const pending = sessionTurnController.getState(uiSelectors.sessionId(session));
    const opening = pending.kind === 'opening';
    const node = document.createElement('div');
    node.className = 'turn-recovery-controls';
    const copy = document.createElement('span');
    copy.textContent = message;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = pending.committed ? libraryText('Replay narrative', '重新播放叙事')
      : opening ? libraryText('Retry opening', '重试开场') : libraryText('Retry turn', '重试本回合');
    const abandon = document.createElement('button');
    abandon.type = 'button';
    abandon.textContent = pending.committed ? libraryText('Finish playback', '结束播放')
      : opening ? libraryText('Abandon opening', '放弃开场') : libraryText('Abandon turn', '放弃本回合');
    retry.addEventListener('click', async () => {
      retry.disabled = true; abandon.disabled = true;
      const sessionId = uiSelectors.sessionId(session);
      const state = sessionTurnController.getState(sessionId);
      const result = state.status === 'recoverable-save-error'
        ? await sessionTurnController.retrySave(sessionId)
        : state.status === 'awaiting-presentation-retry'
          ? await sessionTurnController.retryPresentation(sessionId)
          : await sessionTurnController.retryNarrative(sessionId);
      if (result.status === 'committed' && sessionTurnController.getState(sessionId).status === 'idle') clearTurnRecoveryControls();
      else {
        retry.disabled = false; abandon.disabled = false;
        copy.textContent = sessionTurnController.getState(sessionId).error?.message || result.error?.message || libraryText('The turn is still waiting for recovery.', '本回合仍在等待恢复。');
        if (sessionTurnController.getState(sessionId).committed) {
          retry.textContent = libraryText('Replay narrative', '重新播放叙事');
          abandon.textContent = libraryText('Finish playback', '结束播放');
        }
      }
    });
    abandon.addEventListener('click', () => { abandonPendingTurn(session); });
    node.append(copy, retry, abandon);
    storyFeed.append(node);
    scrollStoryTo(node);
  }

  function openingFallbackStage(session, transaction) {
    const fallback = preparedOpeningFallback(session);
    const result = {
      turnPlan: { id: transaction.id },
      draft: {
        blocks: [{ id: 'fallback-opening', type: 'narration', characterActions: [], text: fallback }],
        sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
        evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, ['fallback-opening']]))
      },
      renderedText: fallback
    };
    return uiSelectors.isV2(session)
      ? gmRuntime.stageTurnV2(transaction, result, sessionRuntime, session)
      : gmRuntime.stageTurn(transaction, result, sessionRuntime);
  }

  function buildSessionV2TurnContext(session) {
    const context = sessionRuntimeContext(session);
    const storyStart = context.storyStart ? {
      ...context.storyStart,
      startLocationId: session.locationState.currentLocationId,
      startAreaId: session.locationState.currentAreaId,
      sceneCharacters: (context.storyStart.locations || [])
        .find(location => location.id === session.locationState.currentLocationId)?.areas
        ?.find(area => area.id === session.locationState.currentAreaId)?.sceneCharacters
        || context.storyStart.sceneCharacters
        || []
    } : null;
    const existingResolverContext = {
      ...(context.world?.resolverContext || {}),
      ...(context.resolverContext || {})
    };
    const { itemRules, intentCatalog } = window.TextAdventureItemUseContext.buildItemUseContext(session);
    const graph = sessionRuntime.locationGraph(session);
    const locationByArea = Object.fromEntries(graph.nodes.map(area => [area.id, session.locationState.currentLocationId]));
    const contextWorldMap = sessionRuntimeContext(session).world?.worldMap || sessionRuntimeContext(session).world?.map || {};
    const locationCatalog = (contextWorldMap.locations || []).filter(location => location.known !== false && location.visibility !== 'hidden');
    const travelCatalog = window.TextAdventureWorldContinuity.locationCatalog(session, locationCatalog);
    travelCatalog.forEach(location => (location.areas || []).forEach(area => { locationByArea[area.id] = location.id; }));
    return {
      ...context,
      ...(storyStart ? { storyStart } : {}),
      locationByArea,
      locationCatalog,
      originAreaId: session.locationState.currentAreaId,
      resolverContext: {
        ...existingResolverContext,
        itemRules: { ...(existingResolverContext.itemRules || {}), ...itemRules },
        intentCatalog: [...(existingResolverContext.intentCatalog || []), ...intentCatalog],
          presentActorInstanceIds: (session.actorInstances || [])
            .filter(actor => actor.presence === 'present'
              && actor.areaId === (session.scene?.areaId || session.locationState.currentAreaId))
          .map(actor => actor.instanceId),
        reachableAreaIds: graph.exits.map(area => area.id),
        reachableLocationIds: travelCatalog.map(location => location.id), locationByArea, locationCatalog: travelCatalog
      }
    };
  }

  async function generatePreparedSessionOpening(session) {
    if (!session) return null;
    if (uiSelectors.isV2(session)) await runtimeV2Ready;
    if (sessionTurnController.getState(uiSelectors.sessionId(session)).status !== 'idle') return null;
    let loading = null;
    let transaction = null;
    let fallbackReason = null;
    const commitResult = await sessionTurnController.execute({
      sessionId: uiSelectors.sessionId(session), kind: 'opening', pipelineVersion: turnPipelineVersion(session), baseRevision: uiSelectors.revision(session),
      isCurrent: () => activeSession === session,
      hydrate: () => hydrateActiveSessionFromWorld({ allowDuringTransaction: true }),
      plan: async context => {
        transaction = uiSelectors.isV2(session)
          ? gmRuntime.beginTurnV2(session, { opening: true }, sessionRuntime, buildSessionV2TurnContext(session))
          : gmRuntime.beginTurn(session, { opening: true }, sessionRuntime);
        if (uiSelectors.isV2(session)) {
          let proposal = null;
          const directorDiagnostics = [];
          try {
            const director = await requestGmOpeningPlan({ sourceCapsule: transaction.openingSourceCapsule }, { signal: context.signal });
            proposal = director.openingPlan || director.plan || director.draft || null;
            directorDiagnostics.push(...(director.diagnostics || []));
          } catch (error) {
            directorDiagnostics.push({ code: 'opening-director-unavailable', severity: 'warning', message: String(error?.message || 'Opening Director unavailable.').slice(0, 280) });
          }
          const fallbackBrief = structuredClone(transaction.plan.narrativeBrief);
          const fallbackScenePolicy = structuredClone(transaction.plan.scenePolicy);
          const fallbackBindings = transaction.narratorActorBindings?.actorIdsByRef instanceof Map
            ? new Map(transaction.narratorActorBindings.actorIdsByRef)
            : null;
          try {
            gmRuntime.resolveOpeningPlanV2(transaction, proposal, session, directorDiagnostics);
          } catch (error) {
            transaction.plan.narrativeBrief = fallbackBrief;
            transaction.narrativeTransaction.plan.narrativeBrief = fallbackBrief;
            transaction.plan.scenePolicy = fallbackScenePolicy;
            transaction.narrativeTransaction.plan.scenePolicy = fallbackScenePolicy;
            if (fallbackBindings) transaction.narratorActorBindings.actorIdsByRef = fallbackBindings;
            transaction.pendingOpeningActorOps = [];
            transaction.openingPlan = null;
          }
        }
        return transaction;
      },
      narrate: async (_resolution, context) => {
        try {
          const result = await requestGmTurn({ turnPlan: transaction.plan }, { signal: context.signal });
          if (result.fallbackUsed) {
            fallbackReason = atomicRuntime.phaseError(
              'narrate',
              new Error(libraryText(
                'The opening narrative used safe fallback text.',
                '开场叙事使用了安全兜底文本。'
              ))
            );
          }
          return result;
        }
        catch (error) { fallbackReason = atomicRuntime.phaseError('narrate', error); return null; }
      },
      validate: async (_resolution, result, context) => {
        if (result) {
          try { return await stagePreparedTurn(transaction, result, session, context.signal); }
          catch (error) { fallbackReason = atomicRuntime.phaseError('validate', error); }
        }
        if (uiSelectors.isV2(session)) throw fallbackReason || new Error('Session v2 opening narration is unavailable.');
        return openingFallbackStage(session, transaction);
      },
      preflight: staged => preflightPreparedTurn(session, staged),
      preparePersistence: (staged, context) => prepareHistoryPersistence(session, staged, context),
      present: async (staged, context) => {
        return presentPreparedTurn(staged, session, {
          signal: context.signal,
          revealChecks: false,
          beforePresentation: () => { loading?.remove(); loading = null; }
        });
      },
      persist: persistSessionCandidateStrict,
      apply: candidate => sessionRuntime.replaceSession(session, candidate),
      candidate: staged => staged.nextSession,
      snapshot: () => sessionRuntime.snapshot(session),
      restore: previous => sessionRuntime.replaceSession(session, previous),
      finalize: staged => {
        if (pendingOpeningSessionRollback?.sessionId === uiSelectors.sessionId(session)) {
          pendingOpeningSessionRollback = null;
        }
        clearTurnRecoveryControls();
        appendSettlement(0, staged.settlements);
        appendWaiting();
        if (fallbackReason) toast(libraryText('Local opening fallback used', '开场已使用本地回退'), fallbackReason.message);
      }
    });
    if (commitResult.status !== 'committed') {
      loading?.remove(); loading = null;
      toast(phaseMessage(commitResult.error?.phase || 'commit'), commitResult.error?.message || 'Opening transaction paused.');
      if (sessionTurnController.getState(uiSelectors.sessionId(session)).status !== 'idle') showTurnRecoveryControls(session, commitResult.error?.message || libraryText('The opening can be retried.', '可以重试开场。'));
      else showTurnSurfaceError(commitResult.error, () => generatePreparedSessionOpening(session));
    }
    if (commitResult.status === 'committed' && activeSession === session) {
      const presentation = sessionTurnController.getState(uiSelectors.sessionId(session));
      if (presentation.status === 'awaiting-presentation-retry') {
        loading?.remove(); loading = null;
        showTurnRecoveryControls(session, presentation.error?.message || libraryText('The saved narrative can be replayed.', '可以重新播放已保存的叙事。'));
      }
      projectSessionTurnBusy(session);
    }
    if (activeSession === session && !storyBusy) actionInput.focus();
    return { commitResult };
  }

  function clarificationPrompt(session, resolution) {
    if (resolution?.clarification?.prompt) return resolution.clarification.prompt;
    const assessment = resolution?.assessment;
    const targetIds = [...new Set([
      ...(resolution?.intent?.targetIds || []),
      ...(assessment?.targetRefs || []).map(ref => ref?.id)
    ].map(String).filter(Boolean))];
    const names = targetIds.map(id => (
      session.actorInstances?.find(actor => actor.instanceId === id)?.name
      || (session.player?.id === id ? session.player.name : '')
      || id
    )).filter(Boolean);
    const chinese = String(session.settings?.narrativeLanguage || '').toLowerCase().startsWith('zh');
    const action = String(assessment?.normalizedIntent?.action || resolution?.intent?.kind || '');
    if (names.length > 1) {
      const joined = chinese ? names.join('、') : names.join(', ');
      if (action === 'attack') {
        return chinese
          ? `你已经准备动手，但面前有 ${joined}。你要攻击谁？`
          : `You are ready to act, but ${joined} are possible targets. Who do you attack?`;
      }
      return chinese
        ? `这次行动有多个可能目标：${joined}。请说明你指的是哪一个。`
        : `This action has several possible targets: ${joined}. Which one do you mean?`;
    }
    return chinese ? '请再说明这次行动的具体目标。' : 'Please clarify the specific target of this action.';
  }

  function appendClarificationSurface(session, resolution) {
    const surface = document.createElement('div');
    surface.className = 'turn-clarification';
    surface.setAttribute('role', 'status');
    surface.dataset.transient = 'true';
    const heading = document.createElement('strong');
    const copy = document.createElement('p');
    const chinese = String(session.settings?.narrativeLanguage || '').toLowerCase().startsWith('zh');
    heading.textContent = chinese ? '需要确认' : 'Clarification needed';
    copy.textContent = clarificationPrompt(session, resolution);
    surface.append(heading, copy);
    storyFeed.append(surface);
    scrollStoryTo(surface);
    return { surface, prompt: copy.textContent };
  }

  async function playPreparedSessionAction(actionText, { travelTargetId = '' } = {}) {
    const session = activeSession;
    const action = String(actionText || '').trim();
    if (!session || !action) return null;
    if (uiSelectors.isV2(session)) await runtimeV2Ready;
    if (sessionTurnController.getState(uiSelectors.sessionId(session)).status !== 'idle' || activeSessionHydrations.has(uiSelectors.sessionId(session))) return null;
    collapseSettlements();
    $('.action-waiting', storyFeed)?.remove();
    $('.turn-clarification', storyFeed)?.remove();
    const marker = appendTurnMarker(uiSelectors.turn(session) + 1);
    const actionCard = createActionCard(action);
    storyFeed.append(actionCard);
    scrollStoryTo(marker);
    let loading = null;
    let transaction = null;
    const commitResult = await sessionTurnController.execute({
      sessionId: uiSelectors.sessionId(session), kind: travelTargetId ? 'travel' : 'turn', pipelineVersion: turnPipelineVersion(session), baseRevision: uiSelectors.revision(session),
      isCurrent: () => activeSession === session,
      plan: async context => {
        if (!uiSelectors.isV2(session)) {
          transaction = gmRuntime.beginTurn(session, { action, travelTargetId }, sessionRuntime);
          return transaction;
        }
        await ensureAiRequestConfiguration();
        const generationConfiguration = currentGmConfiguration();
        const narratorConfiguration = session.encounter?.status === 'active'
          ? undefined : narratorConfigurationFor(activeAiProvider);
        const triggerRequestOptions = { backend: activeAiProvider, ...getAuxiliaryRequestOptions({ profile: 'high-risk-structured-mechanics' }) };
        let triggerGenerationConfiguration = null;
        const runtimeContext = { ...buildSessionV2TurnContext(session), timestamp: new Date().toISOString() };
        const progressionRuntime = window.TextAdventureTriggerRuntime;
        const planningAssessment = progressionRuntime?.collectPlanningTriggerAssessment?.({
          session, triggers: runtimeContext.world?.triggers, action
        });
        let planningSemanticResponse = null;
        if (planningAssessment?.request) {
          context.setPhase('adjudicating');
          try {
            const planningResult = await requestGmStateTriggerAssessment(planningAssessment.request, {
              signal: context.signal, requestOptions: triggerRequestOptions
            });
            planningSemanticResponse = planningResult.assessment || null;
            triggerGenerationConfiguration = planningResult.configuration || null;
          } catch (error) {
            if (error?.name === 'AbortError') throw error;
          }
        }
        const planningTriggerPlan = progressionRuntime?.compilePlanningTriggerPlan?.({
          session, triggers: runtimeContext.world?.triggers, action, semanticResponse: planningSemanticResponse,
          transactionId: context.transactionId, turn: uiSelectors.turn(session) + 1
        }) || { ops: [], guidance: [], diagnostics: [] };
        const planningGuidance = planningTriggerPlan.guidance.map(item => item.instruction);
        const classified = gmRuntime.classifyTurnActionV2(session, { action, travelTargetId }, runtimeContext);
        const itemRule = runtimeContext.resolverContext.itemRules?.[classified.intent?.targetIds?.[0]];
        const directCommand = ['equip', 'unequip'].includes(classified.intent?.kind)
          || classified.intent?.kind === 'use-item' && itemRule?.effects?.length && !itemRule.requiresDmAdjudication;
        if (session.encounter?.status !== 'active' && directCommand && !classified.requiresActionAssessment) {
          transaction = gmRuntime.beginTurnV2(session, {
            action, travelTargetId, transactionId: context.transactionId, planningTriggerPlan, planningGuidance
          }, sessionRuntime, runtimeContext);
          transaction.generationConfiguration = generationConfiguration;
          transaction.plan.generationConfiguration = generationConfiguration;
          transaction.plan.triggerRequestOptions = triggerRequestOptions;
          if (triggerGenerationConfiguration) transaction.plan.triggerGenerationConfiguration = triggerGenerationConfiguration;
          return transaction;
        }
        context.setPhase('adjudicating');
        const directed = await requestGmDmTurn({
          session: sessionForDmRequest(session), action, transactionId: context.transactionId,
          runtimeContext: { ...runtimeContext, planningGuidance },
          configuration: generationConfiguration, narratorConfiguration, auxiliary: triggerRequestOptions.auxiliary,
          ...(triggerGenerationConfiguration ? { auxiliaryConfiguration: triggerGenerationConfiguration } : {})
        }, { signal: context.signal });
        const gmGenerationConfiguration = directed.configuration || generationConfiguration;
        triggerGenerationConfiguration = directed.auxiliaryConfiguration || triggerGenerationConfiguration;
        if (directed.clarification) {
          transaction = {
            id: context.transactionId,
            resolution: { semantics: { execution: 'needs-clarification' }, clarification: directed.clarification }
          };
          return transaction;
        }
        transaction = gmRuntime.beginDmTurnV2(session, {
          action, transactionId: context.transactionId, now: runtimeContext.timestamp,
          dmDecision: directed.decision, dmModels: directed.models, dmQueryLog: directed.queryLog,
          gmGenerationConfiguration, planningTriggerPlan, planningGuidance,
          generationConfiguration: narratorConfiguration
            ? directed.narratorConfiguration || narratorConfiguration
            : gmGenerationConfiguration
        }, sessionRuntime, runtimeContext);
        transaction.plan.triggerRequestOptions = triggerRequestOptions;
        if (triggerGenerationConfiguration) transaction.plan.triggerGenerationConfiguration = triggerGenerationConfiguration;
        return transaction;
      },
      completeWithoutCommit: planned => {
        const resolution = planned?.resolution || planned;
        if (resolution?.semantics?.execution !== 'needs-clarification') return null;
        loading?.remove(); loading = null;
        marker.remove();
        actionCard.remove();
        clearTurnRecoveryControls();
        const clarification = appendClarificationSurface(session, resolution);
        actionInput.value = action;
        actionInput.dispatchEvent(new Event('input'));
        actionInput.focus();
        return { clarification: { prompt: clarification.prompt } };
      },
      narrate: (_resolution, context) => requestGmTurn({ turnPlan: transaction.plan }, { signal: context.signal, configuration: transaction.generationConfiguration }),
      validate: async (_resolution, result, context) => stagePreparedTurn(transaction, result, session, context.signal),
      preflight: staged => preflightPreparedTurn(session, staged),
      preparePersistence: (staged, context) => prepareHistoryPersistence(session, staged, context),
      present: async (staged, context) => {
        return presentPreparedTurn(staged, session, {
          signal: context.signal,
          beforePresentation: () => {
            loading?.remove(); loading = null;
            if (travelTargetId) setActiveMapMode('location', { render: false });
          }
        });
      },
      persist: persistSessionCandidateStrict,
      apply: candidate => sessionRuntime.replaceSession(session, candidate),
      candidate: staged => staged.nextSession,
      snapshot: () => sessionRuntime.snapshot(session),
      restore: previous => sessionRuntime.replaceSession(session, previous),
      finalize: staged => {
        clearTurnRecoveryControls();
        appendSettlement(uiSelectors.turn(session), staged.settlements);
        appendWaiting();
      }
    });
    if (!['committed', 'recoverable-save-error', 'clarification'].includes(commitResult.status)) {
      loading?.remove(); loading = null;
      if (activeSession === session) {
        if (sessionTurnController.getState(uiSelectors.sessionId(session)).status === 'idle') {
          marker.remove();
          actionCard.remove();
          actionInput.value = action;
          actionInput.dispatchEvent(new Event('input'));
        }
        if (commitResult.error?.code !== 'turn-aborted') {
          toast(phaseMessage(commitResult.error?.phase || 'commit'), turnErrorMessage(commitResult.error) || 'Turn transaction paused.');
          if (sessionTurnController.getState(uiSelectors.sessionId(session)).status !== 'idle') showTurnRecoveryControls(session, commitResult.error?.message || libraryText('The turn can be retried.', '可以重试本回合。'));
          else showTurnSurfaceError(commitResult.error, () => playPreparedSessionAction(action, { travelTargetId }));
        }
      }
    } else if (commitResult.status === 'recoverable-save-error') {
      toast(phaseMessage('persist'), commitResult.error.message);
      showTurnRecoveryControls(session, commitResult.error.message);
    }
    if (commitResult.status === 'committed' && activeSession === session) {
      const presentation = sessionTurnController.getState(uiSelectors.sessionId(session));
      if (presentation.status === 'awaiting-presentation-retry') {
        loading?.remove(); loading = null;
        showTurnRecoveryControls(session, presentation.error?.message || libraryText('The saved narrative can be replayed.', '可以重新播放已保存的叙事。'));
      }
      projectSessionTurnBusy(session);
    }
    if (activeSession === session && !storyBusy) actionInput.focus();
    return { commitResult };
  }

  function restorePreparedSessionNarrative(session) {
    const records = session.narrative?.records || [];
    if (!records.length) return false;
    const lastSettlementIndex = records.reduce((lastIndex, record, index) => (
      (Array.isArray(record.settlements) && record.settlements.length)
        ? index
        : lastIndex
    ), -1);
    records.forEach((record, index) => {
      const previous = storyFeed.lastElementChild;
      if (record.turn > 0) {
        appendTurnMarker(record.turn);
        if (record.action) storyFeed.append(createActionCard(record.action));
      }
      appendCheckReveal(record.turn, record.checkResults);
      appendPreparedNarrative({ draft: { blocks: record.blocks?.length ? record.blocks.map(block => ({ ...block, sourceLanguage: block.sourceLanguage || record.sourceLanguage, translationLanguage: block.translationLanguage ?? record.translationLanguage })) : [{ type: 'narration', text: record.text || '', sourceLanguage: record.sourceLanguage, translationLanguage: record.translationLanguage }] }, renderedText: record.text || '' }, session);
      appendSettlement(record.turn, record.settlements, { open: index === lastSettlementIndex });
      for (let node = previous ? previous.nextElementSibling : storyFeed.firstElementChild; node; node = node.nextElementSibling) {
        node.dataset.narrativeRecordId = record.id;
      }
    });
    appendWaiting();
    return true;
  }

  async function enterPreparedSession() {
    const session = activeSession;
    if (!session) return;
    void ensureWorldResourceIcons(uiSelectors.world(session).id).catch(() => {});
    if (uiSelectors.isV2(session) && locationHistory) {
      const beforeVisitCount = locationHistory.locationVisits(session).length;
      locationHistory.migrateVisitHistory(session);
      if (locationHistory.locationVisits(session).length !== beforeVisitCount) persistActiveSession();
    }
    sessionTurnController.switchSession(uiSelectors.sessionId(session));
    unusableRecoverySessionId = '';
    clearTurnSurfaceError();
    mainMenu.hidden = true;
    appShell.hidden = false;
    appShell.setAttribute('aria-hidden', 'false');
    document.body.classList.remove('main-menu-open');
    document.body.dataset.runtime = 'world';
    syncDisplayTranslationContext();
    syncSessionRuleInputs();
    const eyebrow = $('.brand-block .eyebrow');
    if (eyebrow) eyebrow.textContent = uiSelectors.world(session).title + ' · ' + session.player.name;
    document.querySelectorAll('[data-panel]').forEach(button => {
      button.hidden = false;
      button.disabled = false;
      button.setAttribute('aria-disabled', 'false');
    });
    setActiveMapMode('location', { render: false });
    refreshPreparedSessionLocationPresentation(session);
    renderCharacterProfile(session.player.id);
    renderCharacterTab('stats');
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
        const recoveryResult = await sessionTurnController.retrySave(uiSelectors.sessionId(session));
        if (activeSession !== session) return;
        const recoveryState = sessionTurnController.getState(uiSelectors.sessionId(session));
        if (recoveryResult.status !== 'committed' || recoveryState.status === 'awaiting-presentation-retry') {
          const message = recoveryState.error?.message || recoveryResult.error?.message || libraryText('Retry saving this turn.', '重试保存本回合。');
          toast(phaseMessage(recoveryState.committed ? 'present' : 'persist'), message);
          showTurnRecoveryControls(session, message);
        }
      } else if (recoveryStatus === 'recovery-stale') {
        sessionStorage.removeItem(TURN_RECOVERY_STORAGE_KEY);
        toast(libraryText('Pending turn recovery was discarded because the session changed.', '会话状态已经变化，已丢弃过期的待恢复回合。'));
      } else if (recoveryStatus.kind === 'unusable-recovery') {
        showUnusableRecoveryControls(session, recoveryStatus);
      } else {
        showTurnRecoveryControls(session, libraryText('A pending turn can be retried or abandoned.', '有一个待处理回合，可以重试或放弃。'));
      }
    } else if (!restoredNarrative) void generatePreparedSessionOpening(session);
    else void hydrateActiveSessionFromWorld().catch(error => {
      if (activeSession === session) {
        toast(phaseMessage(error.phase || 'hydrate'), error.message);
        showTurnSurfaceError(error, () => hydrateActiveSessionFromWorld({ force: true }));
      }
    });
  }


  function refreshNewGameSetupLanguage() {
    renderNewGameSteps();
    const page = $('[data-main-menu-page].active')?.dataset.mainMenuPage;
    const world = currentSetupWorld();
    if (page === 'world-select') {
      renderNewGameWorldList();
      renderNewGameWorldSummary();
    } else if (page === 'language-select' && world) {
      renderNarrativeLanguageSelection();
    } else if (page === 'character-select' && world) {
      $('#characterSelectWorldName').textContent = libraryText(
        'Choose a character for ' + world.title + ', or create your own.',
        '为《' + world.title + '》选择角色，或创建自己的角色。'
      );
      renderPreparation();
    } else if (page === 'character-create' && world) {
      $('#characterCreateWorldName').textContent = libraryText(
        'Create a character for ' + world.title + '.',
        '为《' + world.title + '》塑造即将踏上旅程的角色。'
      );
      renderCharacterCreationPreview();
    }
  }

  function renderSettingsHeader(tab) {
    const copy = {
      game: ['settings.game', '游戏', 'settings.gameHint', '游玩与交互'],
      ai: ['settings.aiEngine', 'AI 引擎', 'settings.aiEngineHint', '模型、用量与测试'],
      safety: ['settings.safety', '内容安全', 'settings.safetyHint', '内容表现等级'],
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
    if (tab === 'display') syncSessionRuleInputs();
    if (tab === 'ai') refreshAiDashboard();
    if (tab === 'tools') renderSessionTools();
  }

  let settingsReturnFocus = null;

  function settingsUseActiveSession() {
    return Boolean(activeSession && !appShell.hidden);
  }

  function renderContentRatingSetting() {
    const input = $('#contentRatingSetting');
    if (!input) return;
    const inSession = settingsUseActiveSession();
    const sessionRating = uiSelectors.settings(activeSession).contentRating;
    input.value = inSession && CONTENT_RATINGS.has(sessionRating)
      ? sessionRating
      : (CONTENT_RATINGS.has(contentRatingDefault) ? contentRatingDefault : 'mature');
    $('#contentRatingScope').textContent = inSession
      ? libraryText('Used for the current session', '用于当前会话')
      : libraryText('Default for future new sessions', '用于之后的新会话');
    $('#contentRatingPreview').textContent = inSession
      ? libraryText('Takes effect from the next generation and does not rewrite the existing story.', '从下一次生成开始生效，不会重写已有故事。')
      : libraryText('Used for future games. Until you choose, the world recommendation applies.', '选择后用于之后的新游戏；尚未选择时采用世界推荐。');
  }

  function syncSessionRuleInputs() {
    const defaults = normalizeSessionRuleDefaults(readPreferences());
    const settings = settingsUseActiveSession() ? uiSelectors.settings(activeSession) : defaults;
    $('#gameModeSetting').value = settings.experienceFocus;
    $('#difficultySetting').value = settings.gameIntensity;
    $('#readingUnitsSetting').value = String(settings.readingUnitsOffset);
    $('#livingWorldSetting').checked = settings.livingWorld === true;
    renderContentRatingSetting();
    syncSubtitleSettings();
  }

  function activeReadingLanguage() {
    return normalizeSubtitleLanguage(mainMenu.hidden && activeSession
      ? activeSession.settings?.primaryDisplayLanguage || activeSession.settings?.narrativeLanguage
      : newGameSetup.targetLanguage) || 'zh-CN';
  }

  function updateNarrativeLanguage(event) {
    const language = normalizeSubtitleLanguage(event.target.value);
    if (!language) return;
    if (!settingsUseActiveSession()) { newGameSetup.targetLanguage = language; syncDisplayTranslationContext(); return; }
    const session = activeSession;
    if (storyBusy || committedNarrativeRetryBusy || sessionTurnController.getState(uiSelectors.sessionId(session)).status !== 'idle') {
      event.target.value = activeReadingLanguage();
      toast(libraryText('Turn in progress', '回合正在进行'), libraryText('Change language after the current operation finishes.', '请在当前操作结束后切换语言。'));
      return;
    }
    try {
      commitSessionStateOps([{ opId: 'settings:language:' + Date.now(), kind: 'settings.update', source: 'system',
        reason: 'Player changed the language for future generated content and reading.', evidenceRefs: [],
        settings: { narrativeLanguage: language, primaryDisplayLanguage: language,
          subtitleLanguage: session.settings.bilingualSubtitles === false ? '' : subtitleDefaultFor(language) }
      }], 'settings-language');
      historyTranslationService?.stop();
      historyTranslationService?.discardPending();
      void historyTranslationService?.retry();
      storyFeed.replaceChildren();
      restorePreparedSessionNarrative(activeSession);
      syncDisplayTranslationContext();
      renderSessionTools();
    } catch (error) {
      event.target.value = activeReadingLanguage();
      toast(libraryText('Language was not changed', '语言修改未保存'), String(error.message || error));
    }
  }

  function subtitleDefaultFor(narrativeLanguage) {
    return /^zh(?:-|$)/i.test(String(narrativeLanguage || '')) ? 'en' : 'zh-CN';
  }
  function syncSubtitleSettings() {
    const inSession = settingsUseActiveSession();
    const session = inSession ? activeSession : null;
    const settings = session ? uiSelectors.settings(session) : normalizeSessionRuleDefaults(readPreferences());
    const primary = String(settings.primaryDisplayLanguage || settings.narrativeLanguage || '');
    const selected = settings.primaryDisplayLanguage && sameLanguage(settings.primaryDisplayLanguage, settings.subtitleLanguage)
      ? normalizeSubtitleLanguage(settings.narrativeLanguage) : normalizeSubtitleLanguage(settings.subtitleLanguage);
    const enabled = settings.bilingualSubtitles !== false && Boolean(selected && (!primary || !sameLanguage(selected, primary)));
    const fallback = subtitleDefaultFor(primary || uiLocale);
    const choice = selected && (!primary || !sameLanguage(selected, primary)) ? selected : fallback;
    const toggle = $('#bilingualSubtitlesSetting');
    const buttons = $$('[data-subtitle-language]');
    const scope = $('#subtitleSettingsScope');
    if (!toggle || !buttons.length) return;
    toggle.checked = enabled;
    toggle.setAttribute('aria-checked', String(enabled));
    buttons.forEach(button => {
      const active = enabled && button.dataset.subtitleLanguage === choice;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-checked', String(active));
      button.disabled = Boolean(session && !enabled);
    });
    if (scope) scope.textContent = inSession
      ? libraryText('Takes effect from the next story generation; existing text is not retranslated.', '从下一次剧情生成开始生效，已有内容不会重新翻译')
      : libraryText('Used as the default for new games.', '用作新游戏的默认字幕设置');
    document.body.classList.toggle('subtitles-disabled', !enabled);
  }
  function updateSubtitleSettings(event) {
    const toggle = $('#bilingualSubtitlesSetting');
    const buttons = $$('[data-subtitle-language]');
    if (!toggle || !buttons.length) return;
    const buttonSelection = event?.currentTarget?.dataset?.subtitleLanguage ? event.currentTarget : null;
    const selectedButton = buttonSelection || $('.active[data-subtitle-language]');
    if (!settingsUseActiveSession()) {
      if (buttonSelection) toggle.checked = true;
      const next = toggle.checked
        ? normalizeSubtitleLanguage(selectedButton?.dataset.subtitleLanguage || subtitleDefaultFor(uiLocale))
        : '';
      savePreferences({ sessionDefaults: { subtitleLanguage: next } });
      syncSubtitleSettings();
      return;
    }
    const sessionId = uiSelectors.sessionId(activeSession);
    if (committedNarrativeRetryBusy || sessionTurnController.getState(sessionId).status !== 'idle') { syncSubtitleSettings(); toast(libraryText('Turn in progress', '回合正在进行'), libraryText('Change this setting after the current operation finishes.', '请在当前操作结束后修改设置。')); return; }
    const settings = uiSelectors.settings(activeSession);
    const primary = String(settings.primaryDisplayLanguage || settings.narrativeLanguage || 'zh-CN');
    const requested = normalizeSubtitleLanguage(selectedButton?.dataset.subtitleLanguage || subtitleDefaultFor(primary));
    const next = toggle.checked ? (requested && !sameLanguage(requested, primary) ? requested : subtitleDefaultFor(primary)) : '';
    commitSessionStateOps([{ opId: `settings:subtitleLanguage:${Date.now()}`, kind: 'settings.update', source: 'system', reason: 'Player updated bilingual subtitle settings.', evidenceRefs: [], settings: settings.primaryDisplayLanguage
      ? { bilingualSubtitles: toggle.checked, subtitleLanguage: sameLanguage(primary, settings.narrativeLanguage) ? next : primary }
      : { subtitleLanguage: next } }], 'settings');
    syncSubtitleSettings();
    renderSessionTools();
  }

  function openSettings(returnFocus = $('#openSettings')) {
    settingsReturnFocus = returnFocus;
    settingsLayer.hidden = false;
    settingsPanel.setAttribute('aria-hidden', 'false');
    $('#openSettings')?.setAttribute('aria-expanded', 'true');
    document.body.classList.add('settings-open');
    renderSettingsTab('game');
    renderContentRatingSetting();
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
    renderNewGameSteps();
    if (['language-select', 'character-select', 'character-create', 'journey-review'].includes(page)) renderSetupWorldHeaderArt();
    $$('[data-main-menu-page]').forEach(panel => {
      const active = panel.dataset.mainMenuPage === page;
      panel.classList.toggle('active', active);
      panel.hidden = !active;
    });
    syncDisplayTranslationContext();
    if (page === 'library') {
      initializeLibraryUi();
      setLibraryView('overview');
      $('#closeMainLibrary').focus();
      return;
    }
    const focusTarget = {
      home: '#enterGame',
      'world-select': '#backFromWorldSelect',
      'language-select': '#continueLanguageSelection',
      'character-select': '[data-preparation-tab].active',
      'journey-review': '#startAdventure',
      'character-create': '#characterEditorContent input, #characterEditorContent textarea'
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
    syncSessionRuleInputs();
    void refreshMainMenuLatestSave();
    setMainMenuPage(page);
  }

  function enterGame() {
    beginNewGameSetup();
  }

  // Display translations are a disposable projection. They never enter world/session state.
  let displayTranslationService = null;
  let displayTranslationView = null;
  let displayTranslationError = '';
  let leavingGame = false;
  const aiRequestControllers = new Set();

  function displayTranslationEnabled() {
    const page = $('[data-main-menu-page].active')?.dataset.mainMenuPage;
    const inPreparation = ['character-select', 'character-create', 'journey-review'].includes(page);
    const language = mainMenu.hidden
      ? activeSession?.settings?.primaryDisplayLanguage || activeSession?.settings?.narrativeLanguage
      : newGameSetup.targetLanguage;
    return !leavingGame && (mainMenu.hidden ? Boolean(activeSession) : inPreparation)
      && ['zh-CN', 'en'].includes(normalizeSubtitleLanguage(language)) && $('#displayTranslationSetting')?.checked === true;
  }

  let displayTranslationContext = '';
  let displayTranslationJob = null;
  let translationSwitchPending = false;
  let declinedTranslationWorld = '';

  function translationTaskEnabled() {
    return !leavingGame && $('#displayTranslationSetting')?.checked === true;
  }

  function startTranslationJob(world) {
    void ensureTranslationStore(world).catch(() => {});
    displayTranslationService.stop();
    displayTranslationService.discardPending();
    displayTranslationService.resetProgress();
    displayTranslationJob = { world, scope: 'world:' + (world.id || world.key), title: world.title || world.name || world.id || world.key, entries: new Map() };
    void displayTranslationService.retry();

    displayTranslationView?.refresh();
  }

  function admitTranslationEntry(entry) {
    if (!translationTaskEnabled()) return false;
    const job = displayTranslationJob;
    if (job && (entry.scope === job.scope || entry.scope.startsWith(job.scope + ':session:'))) {
      if (!displayTranslationService.status().paused) job.entries.set(JSON.stringify([entry.scope, entry.kind, entry.source]), { ...entry });
      return true;
    }
    if (!displayTranslationEnabled()) return false;
    const world = mainMenu.hidden ? activeSession && uiSelectors.world(activeSession) : currentSetupWorld();
    if (!world) return false;
    const scope = 'world:' + (world.id || world.key);
    if (entry.scope !== scope && !entry.scope.startsWith(scope + ':session:')) return false;
    if (!job) {
      startTranslationJob(world);
      displayTranslationJob.entries.set(JSON.stringify([entry.scope, entry.kind, entry.source]), { ...entry });
      return true;
    }
    if (translationSwitchPending || declinedTranslationWorld === scope) return false;
    translationSwitchPending = true;
    setTimeout(() => {
      translationSwitchPending = false;
      if (!displayTranslationEnabled() || displayWorldScope() !== scope) return;
      const state = displayTranslationService.status();
      const unfinished = state.active || state.pending || state.failed || state.cancelled;
      if (unfinished && !window.confirm(libraryText(
        'Stop translating “' + job.title + '” and translate “' + (world.title || world.name || world.key) + '” instead? Completed translations will be kept.',
        '是否停止“' + job.title + '”的剩余翻译，转而翻译“' + (world.title || world.name || world.key) + '”？已完成的译文会保留。'))) {
        declinedTranslationWorld = scope;
        return;
      }
      startTranslationJob(world);
    }, 0);
    return false;
  }
  let displayCacheRevision = -1;

  function syncDisplayTranslationContext() {
    const translationWorld = mainMenu.hidden ? activeSession && uiSelectors.world(activeSession) : currentSetupWorld();
    if (displayTranslationService && translationWorld) void ensureTranslationStore(translationWorld).catch(() => {});
    if (!displayTranslationService) return;
    const enabled = displayTranslationEnabled();
    const context = [displayWorldScope(), mainMenu.hidden ? uiSelectors.sessionId(activeSession) : 'preparation', enabled].join('|');
    if (context !== displayTranslationContext) {
      displayTranslationContext = context;
      declinedTranslationWorld = '';
    }
    displayTranslationView?.refresh();
    refreshCharacterCardTitles(true);
    refreshDisplayTranslationStatus();
    refreshProfileName();
  }

  function displayWorldScope() {
    const world = !mainMenu.hidden ? currentSetupWorld() : activeSession ? uiSelectors.world(activeSession) : null;
    const identity = world?.id || world?.key;
    return identity ? 'world:' + identity : '';
  }

  function referenceDisplayText(node, source, type, id, field = 'name') {
    if (!node) return;
    const world = mainMenu.hidden ? sessionRuntimeContext(activeSession)?.world || {} : currentSetupWorld() || {};
    const values = value => Array.isArray(value) ? value : Object.entries(value || {}).map(([key, entry]) => ({ ...entry, id: entry.id || key }));
    const actors = [...values(world.npcs), ...values(world.actorTemplates), ...values(world.premadeCharacters),
      ...values(world.storyStarts).flatMap(start => values(start.locations).flatMap(location => [...values(location.sceneCharacters), ...values(location.areas).flatMap(area => values(area.sceneCharacters))]))];
    const locations = [...values(world.worldMap?.locations), ...values(world.storyStarts).flatMap(start => values(start.locations))];
    const actor = type === 'actor' ? narrativeCharacters().find(entry => uiSelectors.actorId(entry) === id)
      || uiSelectors.findCharacter(activeSession, id) : null;
    let referenceId = type === 'resource' ? String(id || '').replace(/^resource:/, '') : id;
    if (type === 'actor') referenceId = actor?.templateId || id;
    const pool = type === 'actor' ? actors : type === 'quest' ? values(world.questTemplates) : type === 'location' ? locations
      : type === 'area' ? locations.flatMap(location => values(location.areas)) : type === 'trait' ? values(world.characterCreation?.traits) : type === 'category' ? values(world.characterCreation?.categories)
      : type === 'resource' ? values(world.resourceSettings) : type === 'region' ? values(world.worldMap?.regions) : type === 'realm' ? values(world.worldMap?.realms) : [];
    const authored = referenceId ? pool.find(entry => entry.id === referenceId || entry.templateId === referenceId) : null;
    const canonical = authored?.[field] ?? (field === 'name' ? authored?.title : undefined);
    const equivalent = typeof canonical === 'string' && (String(canonical).trim().toLowerCase() === String(source || '').trim().toLowerCase() || source === id || source === referenceId);
    node.textContent = equivalent ? canonical : source || '';
    node.dataset.displayKind = field === 'name' || field === 'title' ? 'name' : 'text';
    node.dataset.displayReference = JSON.stringify([type, referenceId || '', field]);
    node.toggleAttribute('data-display-world-source', equivalent);
    // Identity is shared; the name form in the prose remains its own translation key.
    // A nickname must never silently become the actor's full name.
    delete node.dataset.displayLookupSource;
  }

  function displayTranslationScope(node, { kind } = {}) {
    const element = node?.parentElement;
    if (element?.closest('#detailSheet[data-surface="narrative-record"], .section-kicker, .new-game-empty-state')) return '';
    if (element?.closest('#storyFeed, #journalContent') && !element.closest('.narrative-character, .reference-speaker, .quest-presentation-card, .location-settlement-copy, .location-visit-entry')) return '';
    const worldCardKey = element?.closest('[data-new-game-world]')?.dataset.newGameWorld;
    const cardWorld = worldCardKey ? newGameSetup.worlds.find(world => world.key === worldCardKey) : null;
    const worldScope = cardWorld ? 'world:' + (cardWorld.id || cardWorld.key) : displayWorldScope();
    if (!worldScope) return '';
    if (element?.closest('[data-display-world-source]')) return worldScope;
    // Names are shared terms; mutable descriptions remain scoped to the session.
    if (kind === 'name') return worldScope;
    // Authored map/opening fields survive package updates; live actors/items are session-scoped.
    const liveSurface = mainMenu.hidden && element?.closest('#characterPanel, #quickSheet, #sceneCast, #partyRailList, #detailSheet, .reference-speaker, .quest-presentation-card, .location-settlement-copy, .location-visit-entry, [data-display-reference]');
    const mapDetail = element?.closest('#detailSheet')?.dataset.surface === 'map';
    if (liveSurface && !mapDetail && activeSession) return worldScope + ':session:' + uiSelectors.sessionId(activeSession);
    return worldScope;
  }

  function refreshDisplayTranslationStatus() {
    const node = $('#displayTranslationStatus');
    if (!node) return;
    const state = displayTranslationService?.status() || {};
    const enabled = displayTranslationEnabled();
    const message = state.paused && enabled
      ? libraryText('Translation stopped. Completed translations are kept.', '翻译已停止，已完成的译文仍可使用。')
      : !enabled
      ? libraryText('Showing original content.', '当前显示资料原文。')
      : state.active || state.pending
        ? libraryText('Translating content; the current view comes first…', '正在翻译资料，当前页面优先……')
        : state.failed
          ? libraryText('Some content remains in its original language. Check Auxiliary AI, then retry.', '部分内容暂时显示原文。请检查辅助 AI 配置后重试。')
          : libraryText('Reference translation is enabled. Translations are reused locally.', '已启用资料翻译，已有译文会在本地复用。');
    const storageNote = state.storageFailed
      ? libraryText(' Storage is unavailable; translations last for this page only.', ' 本地缓存暂时不可用，本次页面仍可使用译文。') : '';
    const next = message + storageNote;
    if (node.textContent !== next) node.textContent = next;
    node.title = state.failed ? displayTranslationError : '';
    $('#retryDisplayTranslation').disabled = (!translationTaskEnabled() || Boolean(state.active))
      && !historyTranslationService?.status().failed;
    $('#retryDisplayTranslation span').textContent = state.paused
      ? libraryText('Continue translation', '继续翻译')
      : libraryText('Retry unfinished translations', '重试未完成的翻译');
    renderTranslationProgress(state, enabled);
  }

  function renderTranslationProgress(state, enabled) {
    const panel = $('#translationProgress');
    if (!panel) return;
    const busy = Boolean(state.active || state.pending);
    panel.hidden = leavingGame || !displayTranslationJob || !$('#translationPanelSetting').checked;
    $('#translationProgressWorld').textContent = displayTranslationJob?.title || '';
    $('#translationProgressWorld').title = displayTranslationJob?.title || '';
    const storeError = translationStoreErrors.get(displayTranslationJob?.world.id || displayTranslationJob?.world.key);
    const title = storeError ? libraryText('Translation storage needs retry', '译文保存待重试') : state.paused ? libraryText('Translation stopped', '翻译已停止')
      : busy ? libraryText('Translating content', '正在翻译资料')
      : state.failed ? libraryText('Some translations failed', '部分资料待重试')
      : libraryText('Content translated', '资料翻译完成');
    $('#translationProgressTitle').textContent = title;
    const completed = state.completed || 0;
    const total = state.total || 0;
    $('#translationProgressCount').textContent = libraryText(
      completed + ' / ' + total + ' entries completed', '已完成 ' + completed + ' / ' + total + ' 条');
    $('#translationProgressBar').max = Math.max(1, total);
    $('#translationProgressBar').value = completed;
    $('#translationProgressExplanation').textContent = storeError ? '译文文件读写未完成，点击继续翻译重试。已有译文和等待队列会保留。' : state.paused
      ? libraryText('Completed translations are kept. Continue whenever you are ready.', '已完成的译文保留，点击继续可翻译剩余资料。')
      : libraryText('Progress covers discovered content. More entries may appear as you browse.', '进度统计当前已发现的资料，浏览新内容时条目数会增加。');
    $('#translationProgressRemaining').textContent = state.paused
      ? libraryText((state.cancelled || 0) + ' entries stopped · ' + (state.failed || 0) + ' failed', '已停止 ' + (state.cancelled || 0) + ' 条 · 待重试 ' + (state.failed || 0) + ' 条')
      : libraryText(
      (state.active || 0) + ' translating · ' + (state.pending || 0) + ' queued · ' + (state.failed || 0) + ' failed',
      '正在翻译 ' + (state.active || 0) + ' 条 · 等待 ' + (state.pending || 0) + ' 条 · 待重试 ' + (state.failed || 0) + ' 条');
    $('#stopDisplayTranslation').hidden = !busy;
    $('#resumeDisplayTranslation').hidden = !storeError && (busy || !(state.paused || state.failed));
  }

  function resumeDisplayTranslation() {
    if (displayTranslationJob && !translationStoreReady.has(displayTranslationJob.world.id || displayTranslationJob.world.key)) {
      void ensureTranslationStore(displayTranslationJob.world).then(() => resumeDisplayTranslation()).catch(() => {});
      return;
    }
    void historyTranslationService?.retry();
    if (!translationTaskEnabled()) return;
    displayTranslationError = '';
    void displayTranslationService.retry();
    displayTranslationView.refresh();
    if (displayTranslationJob) {
      for (const entry of displayTranslationJob.entries.values()) displayTranslationService.lookup(entry);
      void displayTranslationService.flush();
    }
    refreshDisplayTranslationStatus();
  }

  function stopPageAiTasks() {
    leavingGame = true;
    displayTranslationService?.stop();
    historyTranslationService?.stop();
    for (const controller of aiRequestControllers) controller.abort();
  }

  async function translateDisplayBatch(payload, { signal } = {}) {
    await ensureAiRequestConfiguration();
    signal?.throwIfAborted();
    if (leavingGame) throw new Error('Game is closing.');
    try {
      const response = await fetchAiBridge('/translate-display', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...payload, ...getAuxiliaryRequestOptions() }),
        signal
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Display translation failed: HTTP ' + response.status);
      displayTranslationError = '';
      return result;
    } catch (error) {
      displayTranslationError = error.name === 'AbortError'
        ? libraryText('Translation timed out. You can retry.', '翻译超时，可以稍后重试。')
        : String(error.message || error);
      throw error;
    }
  }

  let historyTranslationService = null;
  let historyTranslationObserver = null;
  const historyTranslationTargets = new Map();
  let textTranslationTail = Promise.resolve();

  function queueTextTranslation(payload, options = {}) {
    const currentWorld = mainMenu.hidden ? activeSession && uiSelectors.world(activeSession) : currentSetupWorld();
    const worlds = [displayTranslationJob?.world, currentWorld].filter(Boolean);
    const world = worlds.find(candidate => {
      const scope = 'world:' + (candidate.id || candidate.key);
      return payload.scope === scope || (typeof payload.scope === 'string' && payload.scope.startsWith(scope + ':session:'));
    }) || (activeSession && typeof payload.scope === 'string'
      && payload.scope.startsWith('narrative:' + uiSelectors.sessionId(activeSession) + ':') ? uiSelectors.world(activeSession) : null);
    const publicContext = world ? {
      title: Array.from(String(world.title || world.name || '')).slice(0, 200).join(''),
      description: Array.from(String(world.description || '')).slice(0, 1200).join('')
    } : undefined;
    // Capture context before another queued batch or a world switch changes the active UI.
    const { scope: _scope, ...batchPayload } = payload;
    const requestPayload = { ...batchPayload, ...(publicContext ? { publicContext } : {}) };
    const request = textTranslationTail.catch(() => {}).then(() => {
      options.signal?.throwIfAborted();
      return translateDisplayBatch(requestPayload, options);
    });
    textTranslationTail = request.catch(() => {});
    return request;
  }

  function projectHistoryTranslations() {
    if (!historyTranslationService) return;
    for (const [node, descriptor] of historyTranslationTargets) {
      if (!node.isConnected) {
        historyTranslationObserver?.unobserve(node);
        historyTranslationTargets.delete(node);
        continue;
      }
      const translated = historyTranslationService.peek(descriptor);
      if (translated === descriptor.source || node.dataset.translationValue === translated) continue;
      setNarrativeText(node, translated);
      node.dataset.translationValue = translated;
      node.lang = descriptor.language;
      node.title = descriptor.source;
      if (activeSession?.settings?.bilingualSubtitles !== false) {
        const subtitle = appendSubtitle(node, descriptor.source, activeSession);
        subtitle.lang = descriptor.sourceLanguage;
      }
    }
  }

  function bindHistoryTranslation(node, block) {
    if (!node || !historyTranslationService || !activeSession || !block.pendingTranslationLanguage) return;
    const descriptor = { scope: 'narrative:' + uiSelectors.sessionId(activeSession) + ':' + block.sourceLanguage,
      kind: 'text', source: block.originalText || block.text, sourceLanguage: block.sourceLanguage,
      language: block.pendingTranslationLanguage };
    historyTranslationTargets.set(node, descriptor);
    projectHistoryTranslations();
    if (historyTranslationObserver) historyTranslationObserver.observe(node);
    else { historyTranslationService.lookup(descriptor); void historyTranslationService.flush(); }
  }

  function initializeHistoryTranslation(storage) {
    historyTranslationService = window.TextAdventureDisplayLocalization.createService({
      storage, storageKey: 'text-adventure-narrative-translations-v1',
      translate: queueTextTranslation, canTranslate: () => !leavingGame && Boolean(activeSession),
      onChange: () => { projectHistoryTranslations(); refreshDisplayTranslationStatus(); }
    });
    if (typeof IntersectionObserver === 'function') historyTranslationObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const descriptor = historyTranslationTargets.get(entry.target);
        if (descriptor) historyTranslationService.lookup(descriptor);
      }
      void historyTranslationService.flush();
    }, { rootMargin: '24px' });
  }

  function initializeDisplayTranslation() {
    if (!window.TextAdventureDisplayLocalization || !window.TextAdventureDisplayView) return;
    let storage;
    try { storage = window.localStorage; } catch { storage = null; }
    const setting = $('#displayTranslationSetting');
    try { setting.checked = gameSettings.getItem('text-adventure-display-language-v1') !== 'original'; } catch { setting.checked = true; }
    const panelSetting = $('#translationPanelSetting');
    const originalOnHoverSetting = $('#originalOnHoverSetting');
    try { originalOnHoverSetting.checked = gameSettings.getItem('text-adventure-original-on-hover-v1') !== 'hidden'; } catch { originalOnHoverSetting.checked = true; }
    originalOnHoverSetting.addEventListener('change', () => {
      gameSettings.setItem('text-adventure-original-on-hover-v1', originalOnHoverSetting.checked ? 'visible' : 'hidden');
      displayTranslationView?.refresh();
    });
    try { panelSetting.checked = gameSettings.getItem('text-adventure-translation-panel-v1') !== 'hidden'; } catch { panelSetting.checked = true; }
    panelSetting.addEventListener('change', () => {
      gameSettings.setItem('text-adventure-translation-panel-v1', panelSetting.checked ? 'visible' : 'hidden');
      refreshDisplayTranslationStatus();
    });
    displayTranslationService = window.TextAdventureDisplayLocalization.createService({
      storage,
      translate: queueTextTranslation,
      canTranslate: () => translationTaskEnabled() && Boolean(displayTranslationJob && translationStoreReady.has(displayTranslationJob.world.id || displayTranslationJob.world.key)),
      persistEntries: entries => persistWorldTranslationEntries(entries).catch(error => { toast('译文未能写入世界包', error.message); throw error; }),
      canQueue: admitTranslationEntry,
      onChange: () => {
        const revision = displayTranslationService?.status().revision;
        if (revision !== displayCacheRevision) {
          displayCacheRevision = revision;
          displayTranslationView?.refresh();
          refreshCharacterCardTitles();
          refreshProfileName();
        }
        refreshDisplayTranslationStatus();
        renderTranslationDictionary();
      }
    });
    displayTranslationView = window.TextAdventureDisplayView.create({
      service: displayTranslationService,
      getScope: displayTranslationScope,
      getLanguage: () => activeReadingLanguage(),
      isEnabled: displayTranslationEnabled,
      showOriginalOnHover: () => originalOnHoverSetting.checked,
      roots: [
        '#newGameWorldList', '#newGameWorldSummary',
        '#storyStartList', '#storyStartDetail', '#gameModeList',
        '#premadeCharacterList', '#premadeCharacterDetail',
        '#characterEditorContent', '#characterEditorTabs',
        '#customCharacterPreviewName', '#customCharacterPreviewTraits', '#customCharacterPreviewBackground', '#customCharacterPreviewRules',
        '#reviewWorldTitle', '#reviewWorldDescription', '#reviewStoryTitle', '#reviewStoryDescription',
        '#reviewModeTitle', '#reviewModeDescription', '#reviewCharacterDetails',
        '#reviewCharacterArt',
        '#characterPanel', '#detailSheetTitle', '#detailSheetBody',
        '#quickSheetKicker', '#quickSheetBody', '#mapDetail', '#mapCanvas', '#mapSelectionCard',
        '#sceneCast', '#partyRailList', '#characterHoverCard', '#sceneName', '#dialogueSpeaker', '#storyFeed', '#journalContent', '#activeObjectiveTitle', '#activeObjectiveCurrentStep'
      ]
    });
    setting.addEventListener('change', () => {
      gameSettings.setItem('text-adventure-display-language-v1', setting.checked ? 'chinese' : 'original');
      if (!setting.checked) {
        displayTranslationService.stop();
      } else resumeDisplayTranslation();
      syncDisplayTranslationContext();
    });
    $('#sessionNarrativeLanguage').addEventListener('change', updateNarrativeLanguage);
    $('#retryDisplayTranslation').addEventListener('click', resumeDisplayTranslation);
    $('#resumeDisplayTranslation').addEventListener('click', resumeDisplayTranslation);
    $('#stopDisplayTranslation').addEventListener('click', () => {
      displayTranslationService.stop();
      historyTranslationService?.stop();
    });
    $('#translationProgressToggle').addEventListener('click', () => {
      const toggle = $('#translationProgressToggle');
      const expanded = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(expanded));
      $('#translationProgressDetails').hidden = !expanded;
    });
    $('#translationProgress').addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      $('#translationProgressToggle').setAttribute('aria-expanded', 'false');
      $('#translationProgressDetails').hidden = true;
      $('#translationProgressToggle').focus();
    });
    window.addEventListener('pagehide', stopPageAiTasks);
    window.addEventListener('pageshow', event => {
      if (!event.persisted) return;
      leavingGame = false;
      displayTranslationContext = '';
      syncDisplayTranslationContext();
    });
    $$('[data-ui-language]').forEach(button => button.addEventListener('click', () => {
      displayTranslationView.refresh();
      refreshDisplayTranslationStatus();
    }));
    initializeHistoryTranslation(storage);
    syncDisplayTranslationContext();
  }

  function storyStartDisplaySearch(start) {
    if (!displayTranslationEnabled() || !displayTranslationService) return '';
    const scope = displayWorldScope();
    return [
      displayTranslationService.peek({ scope, source: start.name || '', kind: 'name', language: activeReadingLanguage() }),
      displayTranslationService.peek({ scope, source: start.description || '', kind: 'text', language: activeReadingLanguage() })
    ].join(' ');
  }
  function readPreferences() {
    return gameSettings.preferences();
  }

  let aiDashboardRefreshing = false;
  let pendingAiRuntimeOperation = '';
  let aiTestRunning = false;
  let aiBridgeEnabled = false;
  let activeAiProvider = 'codex';
  let appliedGmConfiguration;
  const narratorProviders = {
    codex: { prefix: 'aiCodexNarrator', select: '#aiModelSetting' },
    gemini: { prefix: 'aiGeminiNarrator', select: '#aiGeminiModelSelect' },
    'agent-platform': { prefix: 'aiAgentPlatformNarrator', select: '#aiAgentPlatformModelSelect' }
  };
  let aiProviderSettingsLoaded = false;
  let aiRequestConfigurationPromise = null;
  let geminiApiKeyConfigured = false;
  let agentPlatformApiKeyConfigured = false;
  let agentPlatformModelCapabilities = new Map();
  let agentPlatformKnownModels = new Set([
    'gemini-3.6-flash',
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3.1-pro-preview',
    'gemini-3-flash-preview',
    'gemini-3-pro-preview',
    'gemini-2.5-pro',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash-001',
    'gemini-2.0-flash-lite-001'
  ]);

  const aiStatusChinese = Object.freeze({
    'settings.aiUnchecked': '尚未检查',
    'settings.aiChecking': '正在检查',
    'settings.aiConnected': '已连接',
    'settings.aiStopped': '已关闭',
    'settings.aiBusy': '正在生成',
    'settings.aiOffline': '未连接',
    'settings.aiRequestFailed': '请求失败'
  });

  function aiProviderText(provider) {
    const labels = {
      codex: ['Local Codex', '本机 Codex'],
      'agent-platform': ['Google Agent Platform', 'Google Agent Platform'],
      gemini: ['Gemini Developer API', 'Gemini Developer API'],
      api: ['Compatible API (environment configuration)', '兼容 API（环境配置）']
    };
    return libraryText(...(labels[provider] || [provider || 'Not configured', provider || '未配置']));
  }

  function setAiProviderFeedback(message = '', state = '') {
    const feedback = $('#aiProviderFeedback');
    if (!feedback) return;
    feedback.textContent = message;
    if (state) feedback.dataset.state = state;
    else delete feedback.dataset.state;
  }

  function ensureCurrentProviderOption(provider) {
    const select = $('#aiProviderSetting');
    if (!select) return;
    select.querySelector('option[data-current-provider]')?.remove();
    if (provider === 'codex' || provider === 'agent-platform' || provider === 'gemini') return;
    const option = document.createElement('option');
    option.value = provider;
    option.disabled = true;
    option.dataset.currentProvider = 'true';
    option.textContent = aiProviderText(provider);
    select.prepend(option);
  }

  function selectedAgentPlatformModel() {
    const selected = $('#aiAgentPlatformModelSelect')?.value || '';
    return selected === '__custom__' ? $('#aiAgentPlatformCustomModel')?.value.trim() || '' : selected;
  }

  function selectedGeminiModel() {
    const selected = $('#aiGeminiModelSelect')?.value || '__custom__';
    return selected === '__custom__' ? $('#aiGeminiModel')?.value.trim() || '' : selected;
  }

  function setSelectValueWithFallbackOption(select, value, fallbackLabel = value) {
    if (!select) return;
    const normalized = String(value || 'auto').trim() || 'auto';
    if (![...select.options].some(option => option.value === normalized)) {
      const option = document.createElement('option');
      option.value = normalized;
      option.textContent = fallbackLabel || normalized;
      option.dataset.savedModel = 'true';
      select.append(option);
    }
    select.value = normalized;
  }

  function syncGeminiModel() {
    const custom = $('#aiGeminiModelSelect')?.value === '__custom__';
    $('#aiGeminiCustomModelRow').hidden = !custom;
    renderGeminiConfigurationState();
  }

  function syncProviderAuxiliaryControls() {
    $('#aiGeminiAuxiliaryReasoningRow').hidden = $('#aiGeminiAuxiliaryModel').value === 'auto';
    $('#aiAgentPlatformAuxiliaryThinkingRow').hidden = $('#aiAgentPlatformAuxiliaryModel').value === 'auto';
    if ($('#aiAgentPlatformAuxiliaryModel').value !== 'auto') {
      syncAgentPlatformReasoningOptions($('#aiAgentPlatformAuxiliaryThinking'), $('#aiAgentPlatformAuxiliaryModel').value);
    }
  }

  function syncAgentPlatformReasoningOptions(select, modelId) {
    const capabilities = agentPlatformModelCapabilities.get(modelId);
    if (!select || !capabilities) return;
    const previous = select.value;
    const defaultOption = document.createElement('option');
    defaultOption.value = '';
    defaultOption.textContent = capabilities.defaultReasoningEffort
      ? libraryText(`Model default · ${capabilities.defaultReasoningEffort}`, `模型默认 · ${capabilities.defaultReasoningEffort}`)
      : libraryText('Use model default', '使用模型默认');
    const options = capabilities.reasoningEfforts.map(effort => {
      const option = document.createElement('option');
      option.value = effort;
      option.textContent = effort.charAt(0).toUpperCase() + effort.slice(1);
      return option;
    });
    select.replaceChildren(defaultOption, ...options);
    select.value = capabilities.reasoningEfforts.includes(previous) ? previous : '';
  }

  function syncAgentPlatformMode() {
    const standard = $('#aiAgentPlatformMode')?.value === 'standard';
    if ($('#aiAgentPlatformStandard')) $('#aiAgentPlatformStandard').hidden = !standard;
    renderAgentPlatformConfigurationState();
  }

  function syncAgentPlatformModel() {
    const custom = $('#aiAgentPlatformModelSelect')?.value === '__custom__';
    if ($('#aiAgentPlatformCustomModelRow')) $('#aiAgentPlatformCustomModelRow').hidden = !custom;
    if (!custom) syncAgentPlatformReasoningOptions($('#aiAgentPlatformThinking'), $('#aiAgentPlatformModelSelect').value);
    renderAgentPlatformConfigurationState();
  }

  function renderGeminiConfigurationState() {
    const keyHint = $('#aiGeminiKeyHint');
    const keyHintKey = geminiApiKeyConfigured ? 'settings.aiGeminiKeySaved' : 'settings.aiGeminiKeyEmpty';
    keyHint.dataset.i18n = keyHintKey;
    keyHint.textContent = t(keyHintKey, geminiApiKeyConfigured ? '已保存密钥；留空表示继续使用' : '输入 Gemini API Key');
    const configured = geminiApiKeyConfigured && Boolean(selectedGeminiModel());
    const invalidActive = activeAiProvider === 'gemini' && !configured;
    const stateKey = configured ? 'settings.aiGeminiConfigured' : invalidActive ? 'settings.aiGeminiError' : 'settings.aiGeminiPending';
    const state = $('#aiGeminiState');
    state.dataset.i18n = stateKey;
    state.dataset.state = configured ? 'online' : invalidActive ? 'error' : 'warning';
    state.textContent = t(stateKey, configured ? '已配置' : invalidActive ? '配置错误' : '待配置');
  }

  function renderAgentPlatformConfigurationState() {
    const keyHint = $('#aiAgentPlatformKeyHint');
    const keyHintKey = agentPlatformApiKeyConfigured ? 'settings.aiAgentPlatformKeySaved' : 'settings.aiAgentPlatformKeyEmpty';
    keyHint.dataset.i18n = keyHintKey;
    keyHint.textContent = t(keyHintKey, agentPlatformApiKeyConfigured ? '已保存密钥；留空表示继续使用' : '输入 Agent Platform API Key');
    const standard = $('#aiAgentPlatformMode')?.value === 'standard';
    const configured = agentPlatformApiKeyConfigured
      && Boolean(selectedAgentPlatformModel())
      && (!standard || (Boolean($('#aiAgentPlatformProject').value.trim()) && Boolean($('#aiAgentPlatformLocation').value.trim())));
    const invalidActive = activeAiProvider === 'agent-platform' && !configured;
    const stateKey = configured
      ? 'settings.aiAgentPlatformConfigured'
      : invalidActive
        ? 'settings.aiAgentPlatformError'
        : 'settings.aiAgentPlatformPending';
    const state = $('#aiAgentPlatformState');
    state.dataset.i18n = stateKey;
    state.dataset.state = configured ? 'online' : invalidActive ? 'error' : 'warning';
    state.textContent = t(stateKey, configured ? '已配置' : invalidActive ? '配置错误' : '待配置');
  }

  function renderAiProvider(provider = $('#aiProviderSetting')?.value || activeAiProvider) {
    const selected = provider || activeAiProvider;
    renderNarratorOptions(selected);
    const codexSelected = selected === 'codex';
    const agentPlatformSelected = selected === 'agent-platform';
    const geminiSelected = selected === 'gemini';
    $('#aiRuntimePanel').hidden = !codexSelected;
    $('#aiAgentPlatformPanel').hidden = !agentPlatformSelected;
    $('#aiGeminiPanel').hidden = !geminiSelected;
    $('#aiCodexGeneration').hidden = !codexSelected;
    $('#aiAgentPlatformGeneration').hidden = !agentPlatformSelected;
    $('#aiGeminiGeneration').hidden = !geminiSelected;
    $('#refreshAgentPlatformModels').hidden = !agentPlatformSelected;
    $('#refreshCodexModels').hidden = !codexSelected;
    const generationProvider = $('#aiGenerationProvider');
    generationProvider.textContent = aiProviderText(selected);
    delete generationProvider.dataset.i18n;
    const usageHint = $('#aiProviderUsageHint');
    const usageKey = selected === 'agent-platform'
      ? 'settings.aiAgentPlatformQuotaHint'
      : selected === 'gemini'
        ? 'settings.aiGeminiQuotaHint'
        : selected === 'api'
          ? 'settings.aiApiQuotaHint'
          : 'settings.aiUsageHint';
    const usageChinese = selected === 'agent-platform'
      ? '每次生成都会使用当前 Google Agent Platform 项目的配额；设置只影响下一次请求。'
      : selected === 'gemini'
      ? '每次生成都会使用当前 Gemini Developer API 项目的配额；设置只影响下一次请求。'
      : selected === 'api'
        ? '每次生成都会使用当前 API Provider 的配额；设置只影响下一次请求。'
        : '每次生成都会计入当前账号的 Codex usage；设置只影响下一次请求。';
    usageHint.dataset.i18n = usageKey;
    usageHint.textContent = t(usageKey, usageChinese);
  }

  function applyAiProviderSettings(payload, { keepDraft = false } = {}) {
    aiProviderSettingsLoaded = true;
    activeAiProvider = payload?.backend || 'codex';
    appliedGmConfiguration = providerGmConfiguration(activeAiProvider, payload);
    geminiApiKeyConfigured = payload?.gemini?.apiKeyConfigured === true;
    agentPlatformApiKeyConfigured = payload?.agentPlatform?.apiKeyConfigured === true;
    ensureCurrentProviderOption(activeAiProvider);
    const providerSelect = $('#aiProviderSetting');
    if (!keepDraft) {
      providerSelect.value = activeAiProvider;
      const geminiModel = payload?.gemini?.model || '';
      const geminiModelOption = [...$('#aiGeminiModelSelect').options].some(option => option.value === geminiModel);
      $('#aiGeminiModelSelect').value = geminiModelOption ? geminiModel : '__custom__';
      $('#aiGeminiModel').value = geminiModelOption ? '' : geminiModel;
      $('#aiGeminiReasoning').value = payload?.gemini?.reasoningEffort || '';
      setSelectValueWithFallbackOption($('#aiGeminiAuxiliaryModel'), payload?.gemini?.auxiliaryModel || 'auto');
      $('#aiGeminiAuxiliaryReasoning').value = payload?.gemini?.auxiliaryReasoningEffort || '';
      $('#aiAgentPlatformMode').value = payload?.agentPlatform?.mode === 'standard' ? 'standard' : 'express';
      $('#aiAgentPlatformProject').value = payload?.agentPlatform?.project || '';
      $('#aiAgentPlatformLocation').value = payload?.agentPlatform?.location || '';
      $('#aiAgentPlatformThinking').value = payload?.agentPlatform?.thinkingLevel || '';
      setSelectValueWithFallbackOption($('#aiAgentPlatformAuxiliaryModel'), payload?.agentPlatform?.auxiliaryModel || 'auto');
      $('#aiAgentPlatformAuxiliaryThinking').value = payload?.agentPlatform?.auxiliaryThinkingLevel || '';
      const model = payload?.agentPlatform?.model || '';
      if (model && !agentPlatformKnownModels.has(model)) {
        $('#aiAgentPlatformModelSelect').value = '__custom__';
        $('#aiAgentPlatformCustomModel').value = model;
      } else {
        $('#aiAgentPlatformModelSelect').value = model || 'gemini-3.5-flash';
        $('#aiAgentPlatformCustomModel').value = '';
      }
    }
    $('#aiProviderActive').textContent = aiProviderText(activeAiProvider);
    $('#aiGeminiKey').value = '';
    $('#aiAgentPlatformKey').value = '';
    $('#aiGeminiKeyActions').hidden = !geminiApiKeyConfigured;
    $('#aiAgentPlatformKeyActions').hidden = !agentPlatformApiKeyConfigured;
    syncAgentPlatformMode();
    syncAgentPlatformModel();
    syncGeminiModel();
    syncProviderAuxiliaryControls();
    renderGeminiConfigurationState();
    renderAgentPlatformConfigurationState();
    renderAiProvider(providerSelect.value);
  }

  async function saveAiProviderSettings({
    clearApiKey = false,
    clearAgentPlatformApiKey = false,
    backend = $('#aiProviderSetting').value,
    keepDraft = false
  } = {}) {
    const button = $('#saveAiProvider');
    const provider = backend;
    const model = selectedGeminiModel();
    if (provider === 'gemini' && !model) {
      setAiProviderFeedback(t('settings.aiGeminiModelRequired', '应用 Gemini 前请填写模型。'), 'error');
      ($('#aiGeminiModelSelect').value === '__custom__' ? $('#aiGeminiModel') : $('#aiGeminiModelSelect')).focus();
      return;
    }
    const agentPlatformMode = $('#aiAgentPlatformMode').value;
    const agentPlatformModel = selectedAgentPlatformModel();
    const agentPlatformProject = $('#aiAgentPlatformProject').value.trim();
    const agentPlatformLocation = $('#aiAgentPlatformLocation').value.trim();
    if (provider === 'agent-platform' && !agentPlatformModel) {
      setAiProviderFeedback(t('settings.aiAgentPlatformModelRequired', '应用 Agent Platform 前请选择或填写模型。'), 'error');
      ($('#aiAgentPlatformModelSelect').value === '__custom__'
        ? $('#aiAgentPlatformCustomModel')
        : $('#aiAgentPlatformModelSelect')).focus();
      return;
    }
    if (provider === 'agent-platform' && agentPlatformMode === 'standard' && (!agentPlatformProject || !agentPlatformLocation)) {
      setAiProviderFeedback(t('settings.aiAgentPlatformProjectRequired', 'Standard 模式需要填写 Project ID 和 Location。'), 'error');
      (!agentPlatformProject ? $('#aiAgentPlatformProject') : $('#aiAgentPlatformLocation')).focus();
      return;
    }
    const gemini = {
      model,
      reasoningEffort: $('#aiGeminiReasoning').value.trim(),
      auxiliaryModel: $('#aiGeminiAuxiliaryModel').value,
      auxiliaryReasoningEffort: $('#aiGeminiAuxiliaryReasoning').value.trim()
    };
    const apiKey = $('#aiGeminiKey').value.trim();
    if (apiKey) gemini.apiKey = apiKey;
    if (clearApiKey) gemini.clearApiKey = true;
    const agentPlatform = {
      mode: agentPlatformMode,
      model: agentPlatformModel,
      project: agentPlatformProject,
      location: agentPlatformLocation,
      thinkingLevel: $('#aiAgentPlatformThinking').value,
      auxiliaryModel: $('#aiAgentPlatformAuxiliaryModel').value,
      auxiliaryThinkingLevel: $('#aiAgentPlatformAuxiliaryThinking').value
    };
    const agentPlatformApiKey = $('#aiAgentPlatformKey').value.trim();
    if (agentPlatformApiKey) agentPlatform.apiKey = agentPlatformApiKey;
    if (clearAgentPlatformApiKey) agentPlatform.clearApiKey = true;
    button.disabled = true;
    setAiProviderFeedback(t('settings.aiSaving', '正在保存…'));
    try {
      const response = await fetchAiBridge('/settings/ai', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ backend: provider, gemini, agentPlatform })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `AI settings request failed with HTTP ${response.status}.`);
      applyAiProviderSettings(payload, { keepDraft });
      setAiProviderFeedback(
        clearApiKey
          ? t('settings.aiKeyCleared', '已清除保存的 Gemini API Key。')
          : clearAgentPlatformApiKey
            ? t('settings.aiAgentPlatformKeyCleared', '已清除保存的 Agent Platform API Key。')
          : t('settings.aiSaved', 'Provider 设置已应用。'),
        'success'
      );
      await refreshAiDashboard();
    } catch (error) {
      setAiProviderFeedback(error.message, 'error');
    } finally {
      button.disabled = false;
    }
  }

  function clearGeminiApiKey() {
    if (activeAiProvider === 'gemini') {
      setAiProviderFeedback(
        t('settings.aiClearKeyActive', '请先切换到其他 AI Provider 并保存应用，再清除 Gemini API Key。'),
        'error'
      );
      return;
    }
    if (!window.confirm(t('settings.aiClearKeyConfirm', '清除已保存的 Gemini API Key？'))) return;
    saveAiProviderSettings({ clearApiKey: true, backend: activeAiProvider, keepDraft: true });
  }

  function clearAgentPlatformApiKey() {
    if (activeAiProvider === 'agent-platform') {
      setAiProviderFeedback(
        t('settings.aiAgentPlatformClearKeyActive', '请先切换到其他 AI Provider 并保存应用，再清除 Agent Platform API Key。'),
        'error'
      );
      return;
    }
    if (!window.confirm(t('settings.aiAgentPlatformClearKeyConfirm', '清除已保存的 Agent Platform API Key？'))) return;
    saveAiProviderSettings({ clearAgentPlatformApiKey: true, backend: activeAiProvider, keepDraft: true });
  }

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
    const runButton = $('#checkAiConnection');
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
    const auxiliaryModelSelect = $('#aiAuxiliaryModel');
    if ((!modelSelect && !auxiliaryModelSelect) || !Array.isArray(payload?.models) || !payload.models.length) return;
    const restoringModel = modelSelect?.disabled;
    const previousModel = modelSelect?.value;
    const previousEffort = $('#aiReasoningSetting')?.value;
    const previousAuxiliaryModel = auxiliaryModelSelect?.value;
    const stored = readPreferences();
    const catalog = {};
    const options = [];
    const auxiliaryOptions = [];
    const autoAuxiliaryOption = document.createElement('option');
    autoAuxiliaryOption.value = 'auto';
    const auxiliaryDefault = payload.models.find(model => model.id === payload.auxiliaryDefaultModel);
    autoAuxiliaryOption.textContent = libraryText('Auto · ' + (auxiliaryDefault?.label || 'Codex'), '自动 · ' + (auxiliaryDefault?.label || 'Codex'));
    auxiliaryOptions.push(autoAuxiliaryOption);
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
      const auxiliaryOption = option.cloneNode(true);
      auxiliaryOptions.push(auxiliaryOption);
    });
    if (!options.length) return;
    AI_MODEL_REASONING_LEVELS = Object.freeze(catalog);
    modelSelect.disabled = false;
    auxiliaryModelSelect.disabled = false;
    $('#aiCodexModelStatus').textContent = libraryText(`${options.length} Codex models loaded`, `已读取 ${options.length} 个 Codex 模型`);
    if (modelSelect) {
      if (JSON.stringify([...modelSelect.options].map(option => [option.value, option.textContent])) !== JSON.stringify(options.map(option => [option.value, option.textContent]))) modelSelect.replaceChildren(...options);
      const preferredModel = restoringModel ? stored.aiModel || previousModel : previousModel || stored.aiModel;
      modelSelect.value = catalog[preferredModel] ? preferredModel : catalog[payload.defaultModel] ? payload.defaultModel : options[0].value;
    }
    if (auxiliaryModelSelect) {
      auxiliaryModelSelect.replaceChildren(...auxiliaryOptions);
      const preferredAuxiliaryModel = stored.aiAuxiliaryModel || previousAuxiliaryModel || 'auto';
      auxiliaryModelSelect.value = preferredAuxiliaryModel === 'auto'
        ? 'auto'
        : catalog[preferredAuxiliaryModel]
        ? preferredAuxiliaryModel
        : catalog[payload.auxiliaryDefaultModel]
          ? payload.auxiliaryDefaultModel
          : options[0].value;
    }
    syncAiReasoningOptions(restoringModel ? stored.aiReasoningEffort : previousEffort);
    syncAuxiliaryReasoningOptions(stored.aiAuxiliaryReasoningEffort);
    renderNarratorOptions();
  }

  async function refreshCodexModelCatalog(force = false) {
    const status = $('#aiCodexModelStatus');
    const button = $('#refreshCodexModels');
    if (button) button.disabled = true;
    status.textContent = libraryText('Loading Codex models…', '正在读取 Codex 模型…');
    try {
      const payload = await fetchAiBridgeJson(force ? '/models?refresh=1' : '/models');
      if (!Array.isArray(payload.models) || !payload.models.length) throw new Error(libraryText('No Codex models available', '没有可用的 Codex 模型'));
      applyAiModelCatalog(payload);
    } catch (error) {
      status.textContent = libraryText('Codex model list failed: ', 'Codex 模型列表读取失败：') + error.message;
    } finally {
      if (button) button.disabled = false;
    }
  }

  function applyGeminiModelCatalog(payload) {
    if (!Array.isArray(payload?.models) || !payload.models.length) return;
    const narrative = $('#aiGeminiModelSelect');
    const auxiliary = $('#aiGeminiAuxiliaryModel');
    const currentNarrative = selectedGeminiModel();
    const currentAuxiliary = auxiliary.value || 'auto';
    const custom = document.createElement('option');
    custom.value = '__custom__';
    custom.textContent = libraryText('Custom model ID…', '自定义模型 ID…');
    const automatic = document.createElement('option');
    automatic.value = 'auto';
    automatic.textContent = libraryText('Auto · Follow GM', '自动 · 跟随 GM');
    const options = payload.models.map(model => {
      const option = document.createElement('option');
      option.value = model.id;
      option.textContent = model.label || model.id;
      return option;
    });
    narrative.replaceChildren(...options.map(option => option.cloneNode(true)), custom);
    auxiliary.replaceChildren(automatic, ...options);
    if ([...narrative.options].some(option => option.value === currentNarrative)) narrative.value = currentNarrative;
    else { narrative.value = '__custom__'; $('#aiGeminiModel').value = currentNarrative; }
    auxiliary.value = [...auxiliary.options].some(option => option.value === currentAuxiliary) ? currentAuxiliary : 'auto';
    $('#aiGeminiModelStatus').textContent = libraryText(`${payload.models.length} generation models loaded`, `已读取 ${payload.models.length} 个生成模型`);
    syncGeminiModel();
    syncProviderAuxiliaryControls();
    renderNarratorOptions();
  }

  async function refreshGeminiModelCatalog() {
    if (!geminiApiKeyConfigured) return;
    try { applyGeminiModelCatalog(await fetchAiBridgeJson('/models/gemini')); }
    catch (error) { $('#aiGeminiModelStatus').textContent = error.message; }
  }

  function applyAgentPlatformModelCatalog(payload) {
    if (!Array.isArray(payload?.models) || !payload.models.length) return;
    const narrative = $('#aiAgentPlatformModelSelect');
    const auxiliary = $('#aiAgentPlatformAuxiliaryModel');
    const currentNarrative = selectedAgentPlatformModel();
    const currentAuxiliary = auxiliary.value || 'auto';
    agentPlatformKnownModels = new Set(payload.models.map(model => model.id));
    agentPlatformModelCapabilities = new Map(payload.models.map(model => [model.id, {
      reasoningEfforts: Array.isArray(model.reasoningEfforts) ? model.reasoningEfforts : [],
      defaultReasoningEffort: model.defaultReasoningEffort || null
    }]));
    const custom = document.createElement('option');
    custom.value = '__custom__';
    custom.textContent = libraryText('Custom model ID…', '自定义模型 ID…');
    const automatic = document.createElement('option');
    automatic.value = 'auto';
    automatic.textContent = libraryText('Auto · Follow GM', '自动 · 跟随 GM');
    const options = payload.models.map(model => {
      const option = document.createElement('option');
      option.value = model.id;
      option.textContent = model.label || model.id;
      return option;
    });
    narrative.replaceChildren(...options.map(option => option.cloneNode(true)), custom);
    auxiliary.replaceChildren(automatic, ...options);
    const currentNarrativeAvailable = [...narrative.options].some(option => option.value === currentNarrative && option.value !== '__custom__');
    if (currentNarrativeAvailable) {
      narrative.value = currentNarrative;
      $('#aiAgentPlatformCustomModel').value = '';
    } else {
      narrative.value = options[0].value;
      $('#aiAgentPlatformCustomModel').value = '';
    }
    auxiliary.value = [...auxiliary.options].some(option => option.value === currentAuxiliary) ? currentAuxiliary : 'auto';
    const fallbackMessage = currentNarrative && !currentNarrativeAvailable
      ? libraryText(
          `${currentNarrative} is unavailable; selected ${options[0].textContent}`,
          `${currentNarrative} 当前不可用；已选择 ${options[0].textContent}`
        )
      : libraryText(
          `${payload.models.length} models verified for this API key`,
          `已验证当前 API Key 可用的 ${payload.models.length} 个模型`
        );
    $('#aiAgentPlatformModelStatus').textContent = fallbackMessage;
    syncAgentPlatformModel();
    syncProviderAuxiliaryControls();
    renderNarratorOptions();
  }

  async function refreshAgentPlatformModelCatalog() {
    if (!agentPlatformApiKeyConfigured) return;
    try { applyAgentPlatformModelCatalog(await fetchAiBridgeJson('/models/agent-platform')); }
    catch (error) { $('#aiAgentPlatformModelStatus').textContent = error.message; }
  }

  async function refreshAgentPlatformModelsFromButton() {
    const button = $('#refreshAgentPlatformModels');
    if (!agentPlatformApiKeyConfigured) {
      $('#aiAgentPlatformModelStatus').textContent = libraryText('Save an Agent Platform API key first', '请先保存 Agent Platform API Key');
      $('#aiAgentPlatformKey').focus();
      return;
    }
    button.disabled = true;
    button.classList.add('is-loading');
    $('#aiAgentPlatformModelStatus').textContent = libraryText('Refreshing remote models…', '正在重新拉取远端模型…');
    try { await refreshAgentPlatformModelCatalog(); }
    finally { button.disabled = false; button.classList.remove('is-loading'); }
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

  function renderTurnUsage(turns = []) {
    const root = $('#aiTurnUsage');
    if (!root) return;
    root.replaceChildren();
    const labels = {
      gm: ['GM', 'GM'], writer: ['Prose', '正文'], opening: ['Opening', '开场安排'],
      action: ['Ruling', '裁定'], world: ['World', '世界行动'], planning: ['Planning trigger', '行动触发'],
      trigger: ['Story trigger', '剧情触发'], review: ['Review', '变化核对'], combined: ['Trigger + review', '触发与核对'],
      regenerate: ['Regeneration', '正文重写'], query: ['Lookup', '查阅'], execute: ['Action', '执行'],
      finish: ['Scene', '定稿'], clarify: ['Clarify', '追问'], failed: ['Failed', '失败'],
      cancelled: ['Cancelled', '取消'], running: ['Running', '进行中'], invalid: ['Rejected', '校验未过']
    };
    const label = key => libraryText(...(labels[key] || [key, key]));
    const metric = (row, key) => !Number.isFinite(row[key]) ? '—'
      : (key === 'ms' ? (row.ms / 1000).toFixed(2) + ' s' : formatAiNumber(row[key])) + (row.partial?.includes(key) ? '+' : '');
    const add = (parent, tag, value) => {
      const node = document.createElement(tag);
      if (value != null) node.textContent = value;
      parent.append(node);
      return node;
    };
    if (!turns.length) add(root, 'p', libraryText('No turns recorded since startup.', '本次服务启动后还没有回合记录。'));
    for (const [i, turn] of turns.entries()) {
      const detail = add(root, 'details');
      detail.open = i === 0;
      const summary = add(detail, 'summary');
      const name = turn.kind === 'opening' ? libraryText('Opening', '开场')
        : libraryText('Turn ' + turn.turn, '第 ' + turn.turn + ' 回合') + (turn.kind === 'rewrite' ? libraryText(' · Rewrite', ' · 重写') : '');
      const time = new Date(turn.calls[0].started).toLocaleTimeString([], { hour12: false });
      add(summary, 'strong', name + '  ·  ' + time);
      add(summary, 'span', [turn.calls.length + libraryText(' calls',' 次调用'), metric(turn, 'ms'), metric(turn, 'total') + ' tokens'].join('  ·  '));
      const table = add(add(detail, 'div'), 'table');
      const head = add(add(table, 'thead'), 'tr');
      for (const title of libraryText(['Stage','Model','Time','In','Cached','Out','Reasoning','Total'],
        ['阶段','模型','耗时','输入','缓存','输出','推理','合计'])) add(head, 'th', title);
      const body = add(table, 'tbody');
      for (const call of [...turn.calls, turn]) {
        const tr = add(body, 'tr');
        add(tr, 'td', call === turn ? libraryText('Total','合计') : [call.stage, call.decision, call.status === 'returned' ? null : call.status].filter(Boolean).map(label).join(' · '));
        add(tr, 'td', [call.model, call.effort].filter(Boolean).join(' / ')).title = call.backend || '';
        for (const key of ['ms','input','cached','output','reasoning','total']) add(tr, 'td', metric(call, key));
      }
    }
  }

  function renderAiUsage(usage) {
    renderTurnUsage(usage?.turns);
    $('#aiUsageRequests').textContent = formatAiNumber(usage?.bridgeRequests ?? usage?.requests);
    $('#aiUsageModelAttempts').textContent = formatAiNumber(usage?.modelAttempts);
    $('#aiUsageSuccess').textContent = formatAiNumber(usage?.successfulModelAttempts);
    $('#aiUsageFailed').textContent = formatAiNumber(usage?.failedModelAttempts);
    $('#aiUsageRecovered').textContent = formatAiNumber(usage?.recoveredModelAttempts);
    $('#aiUsageTokens').textContent = usage?.missingUsage && usage.missingUsage === usage.modelAttempts
      ? '—' : formatAiNumber(usage?.totalTokens) + (usage?.missingUsage ? '+' : '');
    $('#aiUsageTranslationCalls').textContent = usage?.displayTranslation ? formatAiNumber(usage.displayTranslation.calls) : '—';
    $('#aiUsageTranslationEntries').textContent = usage?.displayTranslation ? formatAiNumber(usage.displayTranslation.completedEntries) : '—';
    $('#aiUsageTranslationTokens').textContent = usage?.displayTranslation ? formatAiNumber(usage.displayTranslation.tokens) : '—';
    $('#aiUsageLatency').textContent = formatAiLatency(usage?.averageLatencyMs);
    $('#aiUsageLastModel').textContent = usage?.lastRequest?.model || '—';
  }

  function aiTimeoutSeconds() {
    const value = Number($('#aiTimeoutSetting')?.value);
    return Math.min(300, Math.max(10, Number.isFinite(value) ? value : DEFAULT_AI_TIMEOUT_SECONDS));
  }

  async function fetchAiBridge(path, options = {}) {
    if (leavingGame) throw new DOMException('Game is closing.', 'AbortError');
    const externalSignal = options.signal;
    if (path.startsWith('/gm/') && activeSession) {
      let key = externalSignal && turnUsageKeys.get(externalSignal);
      if (!key) {
        const state = sessionTurnController.getState(uiSelectors.sessionId(activeSession));
        const kind = committedNarrativeRetryBusy ? 'rewrite' : state.kind === 'opening' ? 'opening' : 'turn';
        const number = uiSelectors.turn(activeSession) + (kind === 'turn' ? 1 : 0);
        key = [crypto.randomUUID(), kind, number].join(':');
        if (externalSignal) turnUsageKeys.set(externalSignal, key);
      }
      options = { ...options, headers: { ...options.headers, 'x-tas-turn': key } };
    }
    const controller = new AbortController();
    aiRequestControllers.add(controller);
    const timeoutSeconds = aiTimeoutSeconds();
    const abortFromExternal = () => controller.abort(externalSignal.reason);
    if (externalSignal?.aborted) abortFromExternal();
    else externalSignal?.addEventListener('abort', abortFromExternal, { once: true });
    const timer = window.setTimeout(() => {
      const error = new Error(libraryText(
        `AI request timed out after ${timeoutSeconds} seconds.`,
        `AI 请求等待超过 ${timeoutSeconds} 秒。`
      ));
      error.name = 'TimeoutError';
      controller.abort(error);
    }, timeoutSeconds * 1000);
    try {
      return await fetch(AI_BRIDGE_URL + path, { ...options, signal: controller.signal });
    } finally {
      aiRequestControllers.delete(controller);
      window.clearTimeout(timer);
      externalSignal?.removeEventListener('abort', abortFromExternal);
    }
  }

  async function fetchAiBridgeJson(path) {
    const response = await fetchAiBridge(path, { headers: { accept: 'application/json' } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `AI bridge request failed with HTTP ${response.status}.`);
    return payload;
  }

  function compactRuntimePath(value) {
    const runtimePath = String(value || '');
    if (runtimePath.length <= 48) return runtimePath;
    const separator = runtimePath.includes('\\') ? '\\' : '/';
    const segments = runtimePath.split(/[\\/]/).filter(Boolean);
    const filename = segments.at(-1) || runtimePath;
    const drive = runtimePath.match(/^[A-Za-z]:/)?.[0];
    return drive ? `${drive}${separator}…${separator}${filename}` : `${separator}…${separator}${filename}`;
  }

  function renderAiRuntimeStatus(payload) {
    const runtime = payload?.runtime || {};
    const managed = payload?.managed || {};
    const available = runtime.available === true;
    const loggedIn = runtime.loginStatus === 'logged-in';
    const runtimeState = $('#aiRuntimeState');
    delete runtimeState.dataset.i18n;
    runtimeState.textContent = available
      ? libraryText(`Available${loggedIn ? ' · Signed in' : ''}`, `可用${loggedIn ? ' · 已登录' : ''}`)
      : libraryText('Unavailable', '不可用');
    runtimeState.dataset.state = available ? loggedIn ? 'online' : 'warning' : 'error';
    $('#aiRuntimeVersion').textContent = runtime.version?.replace(/^codex(?:-cli)?\s+/i, '')
      || libraryText('Not detected', '未检测');
    const sourcePresentation = {
      'AI_CODEX_PATH': [libraryText('Manually specified', '手动指定'), 'AI_CODEX_PATH'],
      'managed runtime': [libraryText('Managed version', '托管版本'), 'TAS managed runtime'],
      'global npm Codex CLI': [libraryText('Global npm installation', '全局 npm 安装'), 'npm'],
      'project standalone Codex CLI': [libraryText('Bundled with project', '项目内置'), 'standalone-codex'],
      'system PATH': [libraryText('System installation', '系统安装'), 'PATH']
    };
    const source = sourcePresentation[runtime.source];
    $('#aiRuntimeSource').textContent = source?.[0] || runtime.source || libraryText('No accepted source', '没有可用来源');
    $('#aiRuntimeSourceDetail').textContent = source?.[1] || runtime.source || '—';
    const runtimePath = $('#aiRuntimePath');
    runtimePath.textContent = runtime.path
      ? compactRuntimePath(runtime.path)
      : libraryText('Set AI_CODEX_PATH or install Codex CLI', '请设置 AI_CODEX_PATH 或安装正式 Codex CLI');
    runtimePath.title = runtime.path || '';
    const copyButton = $('#aiRuntimeCopyPath');
    copyButton.dataset.path = runtime.path || '';
    copyButton.disabled = !runtime.path;
    const managedStatus = managed.status || 'missing';
    const managedState = $('#aiManagedRuntimeState');
    delete managedState.dataset.i18n;
    managedState.textContent = managedStatus === 'healthy'
      ? libraryText(`Installed${managed.version ? ` · ${managed.version}` : ''}`, `已安装${managed.version ? ` · ${managed.version}` : ''}`)
      : managedStatus === 'failed'
        ? libraryText('Needs repair', '需要修复')
        : libraryText('Not installed', '尚未安装');
    $('#aiRuntimeInstall').disabled = managedStatus !== 'missing';
    $('#aiRuntimeRepair').disabled = managedStatus !== 'failed' && managed.operationStatus !== 'failed';
    $('#aiRuntimeUpdate').disabled = true;
    const probeSummary = (runtime.checked || []).map(entry => `${entry.source}: ${entry.ok ? 'ok' : entry.reason}`).join('\n');
    runtimeState.title = [runtime.error, probeSummary, managed.error].filter(Boolean).join('\n');
    const note = $('#aiRuntimeManagement');
    if (note && managed.status && managed.status !== 'missing') {
      delete note.dataset.i18n;
      note.textContent = libraryText(
        `Managed runtime: ${managed.status}${managed.operationStatus ? ` · ${managed.lastOperation} ${managed.operationStatus}` : ''}`,
        `托管运行时：${managed.status}${managed.operationStatus ? ` · ${managed.lastOperation} ${managed.operationStatus}` : ''}`
      );
    }
  }

  function showAiRuntimeManagement() {
    const note = $('#aiRuntimeManagement');
    if (!note) return;
    note.hidden = !note.hidden;
    if (!note.hidden) note.textContent = libraryText(
      'TAS checks AI_CODEX_PATH first, then the product-managed runtime, a working official CLI on PATH, the global npm Codex CLI, and finally the project standalone CLI. Install or update the runtime here, use the official Codex installer, or set AI_CODEX_PATH to the executable; TAS does not copy credentials or use private Codex App paths.',
      'TAS 会依次检查 AI_CODEX_PATH、产品托管 Runtime、系统 PATH 中的 Codex CLI、全局 npm 安装和项目内置版本。你可以在这里安装或更新 Runtime、使用 Codex 官方安装方式，或将 AI_CODEX_PATH 设置为可执行文件路径；TAS 不复制凭据，也不使用 Codex App 私有临时路径。'
    );
  }

  function bytesToBase64(bytes) {
    const chunkSize = 0x8000;
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      const chunk = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
      for (let index = 0; index < chunk.length; index += 1) binary += String.fromCharCode(chunk[index]);
    }
    return btoa(binary);
  }

  async function manageAiRuntime(operation, selectedFile = null) {
    const input = $('#aiRuntimeAsset');
    if (operation !== 'update' && !selectedFile) {
      pendingAiRuntimeOperation = operation;
      input?.click();
      return;
    }
    const body = {};
    if (selectedFile) body.assetBase64 = bytesToBase64(new Uint8Array(await selectedFile.arrayBuffer()));
    const response = await fetchAiBridge(`/runtime/${operation}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Codex runtime ${operation} failed.`);
    if (result.result?.status === 'unavailable') throw new Error(result.result.reason || 'No trusted update asset is available.');
    await refreshAiDashboard();
  }

  async function refreshAiDashboard() {
    if (aiDashboardRefreshing) return;
    aiDashboardRefreshing = true;
    const refreshButton = $('#refreshAiBridge');
    const runtimeRefreshButton = $('#aiRuntimeRefresh');
    const bridgeAddress = $('#aiBridgeAddress');
    if (bridgeAddress) bridgeAddress.textContent = AI_BRIDGE_URL;
    if (refreshButton) refreshButton.disabled = true;
    if (runtimeRefreshButton) runtimeRefreshButton.disabled = true;
    setAiBridgeStatus('settings.aiChecking', 'checking');
    try {
      const settingsPayload = await fetchAiBridgeJson('/settings/ai');
      applyAiProviderSettings(settingsPayload);
      const codexSelected = $('#aiProviderSetting').value === 'codex';
      const [health, models, scenariosPayload, usage, runtimeStatus] = await Promise.all([
        fetchAiBridgeJson('/health'),
        codexSelected ? fetchAiBridgeJson('/models').catch(error => ({ ok: false, error: error.message })) : Promise.resolve(null),
        fetchAiBridgeJson('/scenarios'),
        fetchAiBridgeJson('/usage'),
        codexSelected
          ? fetchAiBridgeJson('/runtime-status').catch(error => ({ ok: false, error: error.message }))
          : Promise.resolve(null)
      ]);
      if (runtimeStatus) renderAiRuntimeStatus(runtimeStatus);
      if (codexSelected) {
        if (models?.ok !== false && Array.isArray(models?.models) && models.models.length) applyAiModelCatalog(models);
        else $('#aiCodexModelStatus').textContent = libraryText('Codex model list failed: ', 'Codex 模型列表读取失败：') + (models?.error || libraryText('No models returned', '未返回模型'));
      }
      if (geminiApiKeyConfigured) await refreshGeminiModelCatalog();
      if (agentPlatformApiKeyConfigured) await refreshAgentPlatformModelCatalog();
      applyAiScenarioCatalog(scenariosPayload);
      renderAiUsage(usage);
      if (activeAiProvider === 'codex') renderSelectedNarrativeModel();
      else $('#aiBridgeBackend').textContent = (health.backend || '—') + ' · ' + (health.defaultModel || '—') + ' / ' + (health.defaultReasoningEffort || '—');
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
      if (runtimeRefreshButton) runtimeRefreshButton.disabled = false;
    }
  }

  async function setAiBridgeEnabled(enabled) {
    setAiBridgeControls({ enabled: aiBridgeEnabled, busy: true });
    try {
      const response = await fetchAiBridge(enabled ? '/service/ai/start' : '/service/ai/stop', { method: 'POST' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `AI bridge request failed with HTTP ${response.status}.`);
      aiBridgeEnabled = result.aiEnabled;
      await refreshAiDashboard();
    } catch (error) {
      setAiBridgeStatus('settings.aiRequestFailed', 'error', error.message);
      setAiBridgeControls({ enabled: aiBridgeEnabled });
    }
  }

  function renderSelectedNarrativeModel() {
    if (activeAiProvider !== 'codex') return;
    const model = $('#aiModelSetting');
    const effort = $('#aiReasoningSetting');
    $('#aiBridgeBackend').textContent = model?.value
      ? libraryText('Next GM: ', '下一次 GM：') + model.value + ' / ' + (effort?.value || '—')
      : libraryText('Loading GM model…', '正在读取 GM 模型…');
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
    renderSelectedNarrativeModel();
  }

  function auxiliaryModelConfig(model) {
    return AI_MODEL_REASONING_LEVELS[model] || null;
  }

  function syncAuxiliaryReasoningOptions(preferredEffort) {
    const modelSelect = $('#aiAuxiliaryModel');
    const reasoningSelect = $('#aiAuxiliaryReasoning');
    const reasoningRow = $('#aiAuxiliaryReasoningRow');
    const fallbackStatus = $('#aiAuxiliaryFallbackStatus');
    if (!modelSelect || !reasoningSelect) return;
    const automatic = modelSelect.value === 'auto';
    const fallbackModel = auxiliaryModelConfig('gpt-5.6-luna')
      ? 'gpt-5.6-luna'
      : Object.keys(AI_MODEL_REASONING_LEVELS)[0];
    const model = automatic ? fallbackModel : auxiliaryModelConfig(modelSelect.value) ? modelSelect.value : fallbackModel;
    const config = auxiliaryModelConfig(model);
    if (!automatic) modelSelect.value = model;
    if (reasoningRow) reasoningRow.hidden = automatic;
    reasoningSelect.disabled = automatic;
    if (!config) return;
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
    const stored = readPreferences();
    const staleModel = stored.aiAuxiliaryModel && stored.aiAuxiliaryModel !== 'auto' && !auxiliaryModelConfig(stored.aiAuxiliaryModel);
    const staleEffort = stored.aiAuxiliaryModel && stored.aiAuxiliaryModel !== 'auto'
      && stored.aiAuxiliaryReasoningEffort
      && !config.efforts.includes(stored.aiAuxiliaryReasoningEffort);
    if (fallbackStatus) {
      const fallback = staleModel || staleEffort;
      fallbackStatus.hidden = !fallback;
      fallbackStatus.textContent = fallback
        ? libraryText(
          `Custom auxiliary selection is unavailable; using ${model} / ${reasoningSelect.value}.`,
          `自定义辅助 AI 选项不可用，已使用 ${model} / ${reasoningSelect.value}。`
        )
        : '';
    }
  }

  function getAuxiliaryRequestOptions({ profile = 'utility' } = {}) {
    if (activeAiProvider !== 'codex') return {};
    syncAiReasoningOptions();
    syncAuxiliaryReasoningOptions();
    return {
      auxiliary: {
        mode: $('#aiAuxiliaryModel')?.value === 'auto' ? 'auto' : 'custom',
        model: $('#aiAuxiliaryModel')?.value === 'auto' ? '' : $('#aiAuxiliaryModel')?.value || '',
        reasoningEffort: $('#aiAuxiliaryReasoning')?.value || '',
        profile,
        narrativeModel: $('#aiModelSetting')?.value || DEFAULT_AI_MODEL,
        narrativeReasoningEffort: $('#aiReasoningSetting')?.value || 'low'
      }
    };
  }

  async function ensureAiRequestConfiguration() {
    if (aiProviderSettingsLoaded && (activeAiProvider !== 'codex' || !$('#aiModelSetting').disabled)) return;
    if (!aiRequestConfigurationPromise) {
      aiRequestConfigurationPromise = (async () => {
        if (!aiProviderSettingsLoaded) applyAiProviderSettings(await fetchAiBridgeJson('/settings/ai'), { keepDraft: true });
        if (activeAiProvider === 'codex' && $('#aiModelSetting').disabled) {
          applyAiModelCatalog(await fetchAiBridgeJson('/models'));
          if ($('#aiModelSetting').disabled) throw new Error(libraryText('No Codex models available', '没有可用的 Codex 模型'));
        }
      })().finally(() => { aiRequestConfigurationPromise = null; });
    }
    await aiRequestConfigurationPromise;
  }

  function providerGmConfiguration(backend, payload) {
    const settings = backend === 'agent-platform' ? payload?.agentPlatform : payload?.[backend];
    if (!settings?.model) return undefined;
    const effort = backend === 'agent-platform' ? settings.thinkingLevel : settings.reasoningEffort;
    return { backend, model: settings.model, reasoningEffort: effort || null };
  }

  function currentGmConfiguration() {
    return activeAiProvider === 'codex'
      ? { backend: activeAiProvider, ...getAiRequestOptions() }
      : appliedGmConfiguration;
  }

  function narratorPreferences(stored) {
    const result = {};
    for (const { prefix } of Object.values(narratorProviders)) {
      for (const key of [prefix + 'Model', prefix + 'Effort']) {
        if (typeof stored[key] === 'string') result[key] = stored[key];
      }
    }
    return result;
  }

  function narratorModels(backend, savedModel) {
    const source = $(narratorProviders[backend].select);
    if (backend === 'codex' && source.disabled) return new Map();
    const models = new Map([...source.options].filter(option => option.value && option.value !== '__custom__')
      .map(option => [option.value, option.textContent]));
    // Loading a save without opening Settings skips Google's live model catalogs.
    const awaitingCatalog = backend === 'agent-platform' ? !agentPlatformModelCapabilities.size
      : backend === 'gemini' && !models.size;
    if (awaitingCatalog && savedModel && !models.has(savedModel)) models.set(savedModel, savedModel);
    if (backend === 'agent-platform') {
      for (const id of agentPlatformKnownModels) if (!models.has(id)) models.set(id, id);
    }
    return models;
  }

  function narratorEfforts(backend, model) {
    if (backend === 'codex') return AI_MODEL_REASONING_LEVELS[model].efforts;
    const capabilities = backend === 'agent-platform' && agentPlatformModelCapabilities.get(model);
    return ['', ...(capabilities?.reasoningEfforts || ['minimal', 'low', 'medium', 'high'])];
  }

  function narratorConfigurationFor(backend, stored = readPreferences()) {
    const prefix = narratorProviders[backend]?.prefix;
    const model = prefix && stored[prefix + 'Model'];
    if (!model || !narratorModels(backend, model).has(model)) return undefined;
    const efforts = narratorEfforts(backend, model);
    const requested = stored[prefix + 'Effort'];
    const fallback = backend === 'codex' ? AI_MODEL_REASONING_LEVELS[model].defaultEffort : '';
    return { backend, model, reasoningEffort: (efforts.includes(requested) ? requested : fallback) || null };
  }

  function renderNarratorOptions(backend = $('#aiProviderSetting').value || activeAiProvider) {
    const select = $('#aiNarratorModel');
    const reasoning = $('#aiNarratorReasoning');
    $('#aiNarratorRow').hidden = !narratorProviders[backend];
    $('#aiNarratorReasoningRow').hidden = true;
    if (!narratorProviders[backend]) return;
    const stored = readPreferences();
    const savedModel = stored[narratorProviders[backend].prefix + 'Model'];
    const models = narratorModels(backend, savedModel);
    const selected = narratorConfigurationFor(backend, stored);
    const follow = savedModel && models.size && !selected
      ? libraryText('Saved model unavailable · Follow GM', '原模型不可用，暂时跟随 GM')
      : libraryText('Follow GM', '跟随 GM');
    select.replaceChildren(new Option(follow, ''),
      ...Array.from(models, ([id, label]) => new Option(label, id)));
    select.disabled = !models.size;
    select.value = selected?.model || '';
    if (!selected) return;
    $('#aiNarratorReasoningRow').hidden = false;
    reasoning.replaceChildren(...narratorEfforts(backend, selected.model).map(value =>
      new Option(value || libraryText('Model default', '模型默认'), value)));
    reasoning.value = selected.reasoningEffort || '';
  }

  function saveNarratorChoice(modelChanged) {
    const backend = $('#aiProviderSetting').value || activeAiProvider;
    const { prefix } = narratorProviders[backend];
    if ($('#aiNarratorModel').disabled) return;
    const narrator = {
      [prefix + 'Model']: $('#aiNarratorModel').value,
      [prefix + 'Effort']: modelChanged ? '' : $('#aiNarratorReasoning').value
    };
    narrator[prefix + 'Effort'] = narratorConfigurationFor(backend, narrator)?.reasoningEffort || '';
    savePreferences({ narrator });
    renderNarratorOptions(backend);
  }

  function getAiRequestOptions() {
    if (activeAiProvider !== 'codex') return {};
    if ($('#aiModelSetting').disabled) {
      const stored = readPreferences();
      return { model: stored.aiModel || DEFAULT_AI_MODEL, reasoningEffort: stored.aiReasoningEffort || 'low' };
    }
    syncAiReasoningOptions();
    const fallbackModel = AI_MODEL_REASONING_LEVELS[DEFAULT_AI_MODEL] ? DEFAULT_AI_MODEL : Object.keys(AI_MODEL_REASONING_LEVELS)[0];
    return {
      model: $('#aiModelSetting')?.value || fallbackModel,
      reasoningEffort: $('#aiReasoningSetting')?.value || AI_MODEL_REASONING_LEVELS[fallbackModel].defaultEffort
    };
  }

  async function requestAiNarrative(payload) {
    await ensureAiRequestConfiguration();
    const response = await fetchAiBridge('/narrate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, ...getAiRequestOptions() })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `AI bridge request failed with HTTP ${response.status}.`);
    return result;
  }

  function gmTurnErrorDetail(result, status) {
    const fallback = `GM turn request failed with HTTP ${status}.`;
    if (uiLocale === 'en') return result.detail || result.error || fallback;
    const labels = {
      'narrative-structure-invalid': '叙事结构校验失败，自动修复后仍未通过。你可以重试本回合。',
      'narrative-json-invalid': '叙事服务返回了无法读取的结构化内容。你可以重试本回合。',
      'narrative-request-failed': '叙事请求未能完成。你可以重试本回合。'
    };
    return labels[result.code]
      || (status === 429 ? '当前已有叙事请求正在运行，请稍后重试。' : '叙事请求失败。你可以重试本回合。');
  }

  async function requestGmDmTurn(payload, { signal } = {}) {
    // The client owns trigger resolution. Keep large static rule tables out of each DM round trip.
    if (payload.runtimeContext?.world) {
      const {triggers,art,storyStarts,narrativeEventTemplates,resourceDescriptions,...world}=payload.runtimeContext.world;
      payload={...payload,runtimeContext:{...payload.runtimeContext,world}};
    }
    const response = await fetchAiBridge('/gm/dm-turn', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload), ...(signal ? { signal } : {})
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(gmTurnErrorDetail(result, response.status)), {
      code: result.code || 'dm-request-failed', recoverable: true
    });
    return result;
  }

  async function requestGmTurn(payload, { signal, configuration } = {}) {
    await ensureAiRequestConfiguration();
    const turnPlan = window.TextAdventureNarrativePromptCompiler.withWritingPreferences(payload.turnPlan, readPreferences());
    const response = await fetchAiBridge('/gm/turn', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, turnPlan, configuration: configuration || currentGmConfiguration() }),
      ...(signal ? { signal } : {})
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(gmTurnErrorDetail(result, response.status));
    if (payload.turnPlan && result.auxiliaryConfiguration) payload.turnPlan.triggerGenerationConfiguration ||= result.auxiliaryConfiguration;
    return result;
  }

  async function requestGmOpeningPlan(payload, { signal } = {}) {
    await ensureAiRequestConfiguration();
    const response = await fetchAiBridge('/gm/opening-plan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, ...getAiRequestOptions() }),
      ...(signal ? { signal } : {})
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Opening Director failed with HTTP ${response.status}.`);
    return result;
  }

  async function requestGmWorldAgencyPlan(payload, { signal } = {}) {
    await ensureAiRequestConfiguration();
    const response = await fetchAiBridge('/gm/world-agency-plan', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, ...getAiRequestOptions() }), ...(signal ? { signal } : {})
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `World Agency planning failed with HTTP ${response.status}.`);
    return result;
  }

  async function requestGmActionAssessment(payload, { signal } = {}) {
    await ensureAiRequestConfiguration();
    const response = await fetchAiBridge('/gm/action-assessment', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, ...getAuxiliaryRequestOptions({ profile: 'action-assessment' }) }),
      ...(signal ? { signal } : {})
    });
    const result = await response.json().catch(() => ({}));
    const usableAssessment = result?.assessment
      && typeof result.assessment === 'object'
      && !Array.isArray(result.assessment);
    if (!response.ok || result?.ok !== true || !usableAssessment) {
      const error = new Error(result.error || `Action adjudication failed with HTTP ${response.status}.`);
      error.code = result.code || (response.ok ? 'action-assessment-schema-invalid' : 'action-adjudication-recoverable');
      error.recoverable = true;
      error.audit = result.audit || null;
      error.validationErrors = result.validationErrors || [];
      throw error;
    }
    return result;
  }

  async function requestGmStateTriggerAssessment(payload, { signal, configuration, requestOptions } = {}) {
    await ensureAiRequestConfiguration();
    const response = await fetchAiBridge('/gm/state-trigger-assessment', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, ...(configuration ? { configuration } : requestOptions || getAuxiliaryRequestOptions({ profile: 'high-risk-structured-mechanics' })) }),
      ...(signal ? { signal } : {})
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `State Trigger assessment failed with HTTP ${response.status}.`);
    return result;
  }

  async function stageTurnV2WithTriggers(transaction, result, session, signal) {
    const runtime = window.TextAdventureTriggerRuntime;
    const prepared = gmRuntime.prepareTurnV2Staging(transaction, result, session);
    const assessment = runtime?.collectStateTriggerAssessment?.({
      session,
      structuralSession: prepared.candidateSession,
      triggers: transaction.stateTriggers,
      acceptedDraft: prepared.acceptedBoundDraft,
      questTemplates: transaction.triggerQuestTemplates,
      itemTemplates: transaction.triggerItemTemplates,
      narrativeEventTemplates: transaction.triggerNarrativeEventTemplates,
      storyStartTemplate: transaction.triggerStoryStartTemplate
    });
    let triggerSemanticResponse = null;
    const reviewBlocks = prepared.acceptedBoundDraft?.reviewBlocks;
    const needsReview = !!prepared.storyReview && (!Array.isArray(reviewBlocks) || reviewBlocks.length > 0);
    if (assessment?.request || needsReview) {
      try {
        const payload = { ...(assessment?.request || { conditions: [], history: [] }) };
        if (prepared.storyReview) {
          payload.storyReview = prepared.storyReview;
          payload.attempt = transaction.plan?.narrativeBrief?.playerAction;
          delete payload.currentStory; // the review contains the complete, labelled blocks
        }
        const triggerResult = await requestGmStateTriggerAssessment(payload, {
          signal, configuration: transaction.plan?.triggerGenerationConfiguration, requestOptions: transaction.plan?.triggerRequestOptions
        });
        triggerSemanticResponse = triggerResult.assessment || null;
        if (transaction.plan && triggerResult.configuration) transaction.plan.triggerGenerationConfiguration ||= triggerResult.configuration;
      }
      catch (error) {
        if (signal?.aborted) throw error;
        if (needsReview) {
          throw Object.assign(new Error(error.message || '剧情变化核对失败。', { cause: error }), {
            code: error.code, retryStoryReview: true
          });
        }
        triggerSemanticResponse = null;
      }
      if (needsReview && !Array.isArray(triggerSemanticResponse?.observations)) {
        throw Object.assign(new Error('剧情中的变化尚未核对，未提交本回合。请重试。'), { retryStoryReview: true });
      }
    }
    return gmRuntime.stageTurnV2(transaction, { ...result, triggerSemanticResponse }, sessionRuntime, session, prepared);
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

  async function checkAiConnection() {
    if (aiTestRunning) return;
    aiTestRunning = true;
    const button = $('#checkAiConnection');
    const state = $('#aiConnectionState');
    const result = $('#aiConnectionResult');
    const startedAt = performance.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    button.disabled = true;
    state.textContent = libraryText('Checking', '检测中');
    try {
      const [healthResponse, modelsResponse] = await Promise.all([
        fetch(AI_BRIDGE_URL + '/health', { headers: { accept: 'application/json' }, signal: controller.signal }),
        fetch(AI_BRIDGE_URL + '/models', { headers: { accept: 'application/json' }, signal: controller.signal })
      ]);
      const health = await healthResponse.json().catch(() => ({}));
      const models = await modelsResponse.json().catch(() => ({}));
      if (!healthResponse.ok || !modelsResponse.ok) throw new Error(health.error || models.error || '桥接服务返回错误。');
      const options = getAiRequestOptions();
      const model = models.models?.find(entry => entry.id === options.model);
      if (!model) throw new Error(libraryText('The selected model is unavailable.', '当前模型不可用。'));
      if (health.aiEnabled === false) throw new Error(libraryText('The local AI bridge is stopped.', '本地 AI 桥接已关闭。'));
      const latency = Math.round(performance.now() - startedAt);
      state.textContent = libraryText('Connected', '已连接');
      result.textContent = `${libraryText('Connected', '已连接')} · ${model.label || model.id} · ${latency} ms`;
    } catch (error) {
      state.textContent = libraryText('Unavailable', '不可用');
      result.textContent = error.name === 'AbortError' ? libraryText('Connection check timed out. Try again.', '连接检测超时，请重新检测。') : error.message;
      button.querySelector('span').textContent = libraryText('Check again', '重新检测');
    } finally {
      clearTimeout(timeout);
      aiTestRunning = false;
      button.disabled = false;
    }
  }

  function savePreferences({ sessionDefaults = null, narrator = {} } = {}) {
    const stored = readPreferences();
    const defaults = normalizeSessionRuleDefaults(stored);
    const overrides = sessionDefaults && typeof sessionDefaults === 'object' && !Array.isArray(sessionDefaults)
      ? sessionDefaults
      : {};
    const nextDefaults = { ...defaults };
    if (EXPERIENCE_FOCUS_VALUES.has(overrides.experienceFocus)) nextDefaults.experienceFocus = overrides.experienceFocus;
    if (GAME_INTENSITY_VALUES.has(overrides.gameIntensity)) nextDefaults.gameIntensity = overrides.gameIntensity;
    if (Number.isInteger(Number(overrides.readingUnitsOffset))) {
      nextDefaults.readingUnitsOffset = Math.min(4, Math.max(-2, Number(overrides.readingUnitsOffset)));
    }
    if (CONTENT_RATINGS.has(overrides.contentRating)) nextDefaults.contentRating = overrides.contentRating;
    else if (!Object.hasOwn(overrides, 'contentRating') && CONTENT_RATINGS.has(contentRatingDefault)) nextDefaults.contentRating = contentRatingDefault;
    if (typeof overrides.livingWorld === 'boolean') nextDefaults.livingWorld = overrides.livingWorld;
    const subtitleLanguage = overrides.subtitleLanguage ?? overrides.subtitleLanguageDefault;
    if (SUBTITLE_LANGUAGE_VALUES.has(subtitleLanguage)) nextDefaults.subtitleLanguage = subtitleLanguage;
    const preferences = {
      uiLocale,
      theme: document.documentElement.dataset.theme || 'warm',
      autoplay,
      aiModel: $('#aiModelSetting')?.disabled ? stored.aiModel || DEFAULT_AI_MODEL : $('#aiModelSetting')?.value || DEFAULT_AI_MODEL,
      aiReasoningEffort: $('#aiModelSetting')?.disabled ? stored.aiReasoningEffort || 'low' : $('#aiReasoningSetting')?.value || Object.values(AI_MODEL_REASONING_LEVELS)[0].defaultEffort,
      aiAuxiliaryModel: $('#aiAuxiliaryModel')?.disabled ? stored.aiAuxiliaryModel || 'auto' : $('#aiAuxiliaryModel')?.value || 'auto',
      aiAuxiliaryReasoningEffort: $('#aiAuxiliaryModel')?.disabled ? stored.aiAuxiliaryReasoningEffort || 'medium' : $('#aiAuxiliaryReasoning')?.value || 'medium',
      ...narratorPreferences({ ...stored, ...narrator }),
      writingStyle: $('#writingStyle').value.trim(),
      writingExample: $('#writingExample').value.trim(),
      aiTimeoutSeconds: aiTimeoutSeconds(),
      stageDirections: $('#stageDirectionsSetting')?.checked ?? false,
      characterColors: $('#characterColorsSetting')?.checked ?? true,
      guidance: $('#guidanceSetting')?.checked ?? true,
      reducedMotion: $('#motionSetting')?.checked ?? false,
      highContrast: $('#contrastSetting')?.checked ?? false,
      fontSize: $('#fontSizeSetting')?.value || '18',
      lineHeight: $('#lineHeightSetting')?.value || '1.75',
      measure: $('#measureSetting')?.value || '820',
      lastCheckpointAt,
      experienceFocusDefault: nextDefaults.experienceFocus,
      gameIntensityDefault: nextDefaults.gameIntensity,
      readingUnitsOffsetDefault: nextDefaults.readingUnitsOffset,
      livingWorldDefault: nextDefaults.livingWorld,
      subtitleLanguageDefault: nextDefaults.subtitleLanguage,
      ...(CONTENT_RATINGS.has(contentRatingDefault) ? { contentRatingDefault } : {}),
      ...(CONTENT_RATINGS.has(nextDefaults.contentRating) && !CONTENT_RATINGS.has(contentRatingDefault)
        ? { contentRatingDefault: nextDefaults.contentRating }
        : {})
    };
    gameSettings.setPreferences(preferences);
  }

  function restorePreferences() {
    const preferences = readPreferences();
    for (const [key, limit] of Object.entries(window.TextAdventureNarrativePromptCompiler.writingLimits)) {
      const field = $('#' + key);
      field.maxLength = limit;
      field.value = preferences[key] || '';
      field.addEventListener('change', () => savePreferences());
    }
    const defaults = normalizeSessionRuleDefaults(preferences);
    contentRatingDefault = CONTENT_RATINGS.has(preferences.contentRatingDefault) ? preferences.contentRatingDefault : null;
    contentRatingDefault = defaults.contentRating || contentRatingDefault;
    uiLocale = preferences.uiLocale === 'en' ? 'en' : 'zh-CN';
    applyReadingTheme(preferences.theme, { persist: false });
    autoplay = preferences.autoplay ?? false;
    lastCheckpointAt = preferences.lastCheckpointAt || '';
    $('#autoplaySetting').checked = autoplay;
    const sessionSettings = settingsUseActiveSession() ? uiSelectors.settings(activeSession) : defaults;
    $('#readingUnitsSetting').value = String(sessionSettings.readingUnitsOffset);
    syncSessionRuleInputs();
    $('#aiModelSetting').value = AI_MODEL_REASONING_LEVELS[preferences.aiModel] ? preferences.aiModel : DEFAULT_AI_MODEL;
    syncAiReasoningOptions(preferences.aiReasoningEffort);
    $('#aiAuxiliaryModel').value = preferences.aiAuxiliaryModel === 'auto'
      || (Object.hasOwn(preferences, 'aiAuxiliaryMode') && preferences.aiAuxiliaryMode !== 'custom')
      ? 'auto'
      : AI_MODEL_REASONING_LEVELS[preferences.aiAuxiliaryModel]
      ? preferences.aiAuxiliaryModel
      : 'auto';
    syncAuxiliaryReasoningOptions(preferences.aiAuxiliaryReasoningEffort);
    $('#aiTimeoutSetting').value = Math.min(300, Math.max(10, Number(preferences.aiTimeoutSeconds) || DEFAULT_AI_TIMEOUT_SECONDS));
    $('#livingWorldSetting').checked = sessionSettings.livingWorld === true;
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
    syncSubtitleSettings();
  }

  function updateSessionRuleSetting(event) {
    const input = event.currentTarget;
    const key = {
      gameModeSetting: 'experienceFocus',
      difficultySetting: 'gameIntensity',
      readingUnitsSetting: 'readingUnitsOffset',
      contentRatingSetting: 'contentRating',
      livingWorldSetting: 'livingWorld'
    }[input.id];
    if (!key) return;
    const inSession = settingsUseActiveSession();
    if (inSession && (committedNarrativeRetryBusy
      || sessionTurnController.getState(uiSelectors.sessionId(activeSession)).status !== 'idle')) {
      syncSessionRuleInputs();
      toast(libraryText('Turn in progress', '回合正在进行'), libraryText('Change this setting after the current operation finishes.', '请在当前操作结束后修改设置。'));
      return;
    }
    const previousSettings = inSession ? uiSelectors.settings(activeSession) : normalizeSessionRuleDefaults(readPreferences());
    const previous = previousSettings[key] ?? (key === 'readingUnitsOffset' ? 0 : '');
    const value = key === 'readingUnitsOffset'
      ? Math.min(4, Math.max(-2, Number(input.value) || 0))
      : key === 'livingWorld'
        ? input.checked === true
      : input.value;
    input.disabled = true;
    const preview = key === 'contentRating' ? $('#contentRatingPreview') : $('#sessionRulePreview');
    preview.textContent = libraryText('Saving session rule…', '正在保存会话规则…');
    try {
      if (inSession) {
        commitSessionStateOps([{ opId: `settings:${key}:${Date.now()}`, kind: 'settings.update', source: 'system', reason: 'Player updated a session rule.', evidenceRefs: [], settings: { [key]: value } }], 'settings');
      }
      if (key === 'contentRating') contentRatingDefault = value;
      savePreferences({ sessionDefaults: { [key]: value } });
      preview.textContent = key === 'contentRating'
        ? libraryText('Saved. The next generation will use this rating; existing story remains unchanged.', '已保存，下一次生成将使用新等级；已有故事保持不变。')
        : libraryText('Saved. The next turn will use this value.', '已保存，下一回合将使用新值。');
    } catch (error) {
      if (key === 'livingWorld') input.checked = previous === true;
      else input.value = String(previous);
      if (key === 'readingUnitsOffset') input.dispatchEvent(new Event('input'));
      preview.textContent = libraryText('Save failed; the previous value was restored.', '保存失败，已恢复原值。');
      toast(libraryText('Unable to save session rule', '无法保存会话规则'), error.message);
    } finally {
      input.disabled = false;
    }
  }

  function updateContentRatingSetting(event) {
    const input = event.currentTarget;
    if (!CONTENT_RATINGS.has(input.value)) return;
    if (settingsUseActiveSession()) {
      updateSessionRuleSetting(event);
      return;
    }
    contentRatingDefault = input.value;
    savePreferences({ sessionDefaults: { contentRating: input.value } });
    renderContentRatingSetting();
  }

  function checkpointLabel() {
    if (!lastCheckpointAt) return t('settings.notCreated', '尚未创建');
    return new Intl.DateTimeFormat(uiLocale === 'en' ? 'en' : 'zh-CN', { hour: '2-digit', minute: '2-digit' }).format(new Date(lastCheckpointAt));
  }

  function renderSessionTools() {
    const session = activeSession;
    const narrativeLanguage = $('#sessionNarrativeLanguage');
    if (narrativeLanguage) narrativeLanguage.value = settingsUseActiveSession() ? activeReadingLanguage() : newGameSetup.targetLanguage || 'zh-CN';
    syncSubtitleSettings();
    if (session) {
      $('#settingsSessionTurn').textContent = formatTurn(uiSelectors.turn(session));
      $('#settingsSessionLocation').textContent = preparedSessionLocation(session);
      $('#settingsSessionObjective').textContent = uiSelectors.currentQuestStep(uiSelectors.activeQuest(session)) || libraryText('No tracked objective', '无追踪目标');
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
    stopPageAiTasks();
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
      leavingGame = false;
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
  $('#profilePortrait').addEventListener('click', event => {
    if ($('#profilePortrait').getAttribute('aria-disabled') !== 'true') openPortraitEditor(event);
  });
  $$('[data-close-portrait-editor]').forEach(button => button.addEventListener('click', () => closePortraitEditor()));
  $('#portraitEditorUrl').addEventListener('input', handlePortraitEditorUrlInput);
  $('#portraitEditorFile').addEventListener('change', handlePortraitEditorFile);
  $('#portraitEditorRemove').addEventListener('click', selectPortraitRemoval);
  $('#portraitEditorSave').addEventListener('click', () => { void savePortraitEditor(); });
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
    if (!activeSession || document.body.dataset.runtime !== 'world') return;
    renderJournalTab('quests');
    openPanel('journalPanel', true);
  });
  $$('.map-node').forEach(node => node.addEventListener('click', () => renderMapDetail(node.dataset.location)));
  mapViewport.addEventListener('wheel', handleMapWheel, { passive: false });
  mapViewport.addEventListener('pointerdown', beginMapDrag);
  mapViewport.addEventListener('dragstart', event => event.preventDefault());
  mapViewport.addEventListener('auxclick', event => {
    if (activeMapMode === 'world' && event.button === 1) event.preventDefault();
  });
  mapViewport.addEventListener('pointermove', moveMapDrag);
  mapViewport.addEventListener('pointerup', endMapDrag);
  mapViewport.addEventListener('pointercancel', endMapDrag);
  mapViewport.addEventListener('lostpointercapture', cancelMapDrag);
  mapViewport.addEventListener('click', suppressDraggedMapClick, true);
  mapViewport.addEventListener('click', resetLocalMapSelection);
  window.addEventListener('blur', cancelMapDrag);
  window.addEventListener('resize', handleMapResize);
  $('#quickSave').addEventListener('click', createCheckpoint);
  $('#openSettings').addEventListener('click', event => {
    event.stopPropagation();
    if (settingsLayer.hidden) openSettings(event.currentTarget);
    else closeSettings();
  });
  $('#enterGame').addEventListener('click', enterGame);
  $('#continueSession').addEventListener('click', event => {
    if (latestSavedSessionId) void handleLibrarySaveAction(event.currentTarget);
  });
  $('#backFromWorldSelect').addEventListener('click', () => setMainMenuPage('home'));
  $$('[data-setup-back]').forEach(button => button.addEventListener('click', backNewGameSetup));
  $('#manageWorldsFromSetup').addEventListener('click', () => setMainMenuPage('library'));
  $('#openPreparationSettings')?.addEventListener('click', event => openSettings(event.currentTarget));
  $('#openReviewSettings')?.addEventListener('click', event => openSettings(event.currentTarget));
  $('#newGameWorldList').addEventListener('click', event => {
    const card = event.target.closest('[data-new-game-world]');
    if (card) selectNewGameWorld(card.dataset.newGameWorld);
  });
  $('#newGameWorldSummary').addEventListener('click', event => {
    if (event.target.closest('#continueWorldSelection')) renderNarrativeLanguageSelection();
  });
  $$('[data-narrative-language]').forEach(button => button.addEventListener('click', () => {
    newGameSetup.targetLanguage = button.dataset.narrativeLanguage;
    reconcileNewGameSubtitleLanguage();
    renderNarrativeLanguageSelection();
    button.focus();
  }));
  $('#newGameBilingualSubtitles')?.addEventListener('change', event => {
    newGameSetup.subtitleLanguage = event.currentTarget.checked ? subtitleDefaultFor(newGameSetup.targetLanguage) : '';
    renderNarrativeLanguageSelection();
    event.currentTarget.focus();
  });
  $$('[data-new-game-subtitle-language]').forEach(button => button.addEventListener('click', () => {
    if (sameLanguage(button.dataset.newGameSubtitleLanguage, newGameSetup.targetLanguage)) return;
    newGameSetup.subtitleLanguage = normalizeSubtitleLanguage(button.dataset.newGameSubtitleLanguage);
    renderNarrativeLanguageSelection();
    button.focus();
  }));
  $('#continueLanguageSelection').addEventListener('click', continueNarrativeLanguageSelection);
  $$('[data-preparation-tab]').forEach(button => button.addEventListener('click', () => {
    newGameSetup.preparationTab = button.dataset.preparationTab;
    renderPreparation();
  }));
  $$('[data-preparation-tab]').forEach(button => button.addEventListener('keydown', event => {
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tabs = [...$$('[data-preparation-tab]')];
    const current = tabs.indexOf(button);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + tabs.length) % tabs.length;
    newGameSetup.preparationTab = tabs[next]?.dataset.preparationTab || newGameSetup.preparationTab;
    renderPreparation();
    [...$$('[data-preparation-tab]')].find(entry => entry.dataset.preparationTab === newGameSetup.preparationTab)?.focus();
  }));
  $('#storyStartSearch')?.addEventListener('input', renderStoryStartBrowser);
  $('#storyStartList')?.addEventListener('click', event => {
    const button = event.target.closest('[data-story-start]');
    if (!button || button.disabled) return;
    newGameSetup.selectedStoryStartId = button.dataset.storyStart;
    renderStoryStartBrowser({ preserveScroll: true });
    renderPreparationSummary();
  });
  $('#gameModeList')?.addEventListener('click', event => {
    const card = event.target.closest('[data-game-mode]');
    if (!card) return;
    newGameSetup.selectedGameModeId = card.dataset.gameMode;
    renderGameModes({ selectionOnly: true });
    renderPreparationSummary();
  });
  $('#gameModeList')?.addEventListener('keydown', event => {
    const card = event.target.closest('[data-game-mode]');
    if (!card || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    newGameSetup.selectedGameModeId = card.dataset.gameMode;
    renderGameModes({ selectionOnly: true });
    renderPreparationSummary();
  });
  $('#startAdventure')?.addEventListener('click', startSelectedAdventure);
  $('#openJourneyReview')?.addEventListener('click', openJourneyReview);
  $('#backFromJourneyReview')?.addEventListener('click', backNewGameSetup);
  $('.journey-review-layout')?.addEventListener('click', event => {
    const edit = event.target.closest('[data-review-edit]');
    if (!edit) return;
    const target = edit.dataset.reviewEdit;
    if (target === 'world') setMainMenuPage('world-select');
    else {
      newGameSetup.preparationTab = target;
      renderPreparation();
      setMainMenuPage('character-select');
    }
  });
  $('.journey-review-layout')?.addEventListener('keydown', event => {
    if (!['Enter', ' '].includes(event.key)) return;
    const edit = event.target.closest('[data-review-edit]');
    if (!edit) return;
    event.preventDefault();
    edit.click();
  });
  $('#premadeCharacterList').addEventListener('click', event => {
    if (event.target.closest('[data-open-character-creator]')) {
      if (newGameSetup.creatorDraft?.storageId || newGameSetup.creatorDraft?.selection?.presetId) {
        cancelCharacterPreviewRequests();
        newGameSetup.creatorDraft = null;
      }
      openCharacterCreator();
      return;
    }
    const customCard = event.target.closest('[data-custom-character]');
    if (customCard) { selectCustomCharacter(customCard.dataset.customCharacter); return; }
    const card = event.target.closest('[data-premade-character]');
    if (card) selectPremadeCharacter(card.dataset.premadeCharacter);
  });
  $('#premadeCharacterDetail').addEventListener('click', event => {
    if (event.target.closest('#clearPremadeCharacterSelection')) clearPremadeCharacterSelection();
    else if (event.target.closest('#startWithPremade')) { renderPreparationSummary(); renderPremadeCharacterDetail(); }
    else if (event.target.closest('#startWithDraft')) { newGameSetup.selectedPremadeId = ''; renderPreparation(); }
    else if (event.target.closest('#editCharacterDraft')) openCharacterCreator();
    else if (event.target.closest('#customizePremade')) customizeSelectedPremade();
  });
  $('#characterCreationForm').addEventListener('input', event => {
    const field = event.target.closest('[data-creator-field]');
    const attribute = event.target.closest('[data-creator-attribute]');
    if (!field && !attribute) return;
    if (!newGameSetup.creatorDraft) return;
    if (field) newGameSetup.creatorDraft.identity[field.dataset.creatorField] = field.value;
    if (attribute) newGameSetup.creatorDraft.selection.attributeValues[attribute.dataset.creatorAttribute] = Number(attribute.value);
    newGameSetup.creatorDraft.dirty = true;
    newGameSetup.creatorDraft.saved = Boolean(newGameSetup.creatorDraft.savedCharacter);
    newGameSetup.creatorPreview = null;
    updateCharacterEditorPreview();
    scheduleCharacterPreview();
  });
  $('#characterCreationForm').addEventListener('change', event => {
    const trait = event.target.closest('[data-creator-trait]');
    if (trait) {
      const id = trait.dataset.creatorTrait;
      const selected = newGameSetup.creatorDraft.selection.selectedTraitIds;
      const categoryId = trait.name.replace(/^trait:/, '');
      const category = (characterCreationData().categories || []).find(entry => entry.id === categoryId);
      const idsInCategory = new Set(category?.traitIds || []);
      const max = Number.isInteger(category?.maxSelections) ? category.maxSelections : 0;
      const outside = selected.filter(value => !idsInCategory.has(value));
      const inside = selected.filter(value => idsInCategory.has(value));
      let nextInside = trait.checked ? (max === 1 ? [id] : [...inside, id]) : inside.filter(value => value !== id);
      nextInside = [...new Set(nextInside)];
      if (max > 0 && nextInside.length > max) {
        nextInside = inside;
        trait.checked = inside.includes(id);
      }
      newGameSetup.creatorDraft.selection.selectedTraitIds = [...outside, ...nextInside];
      newGameSetup.creatorDraft.dirty = true;
      newGameSetup.creatorDraft.saved = Boolean(newGameSetup.creatorDraft.savedCharacter);
    }
    newGameSetup.creatorPreview = null;
    updateCharacterEditorPreview();
    scheduleCharacterPreview();
  });
  $('#characterCreationForm').addEventListener('submit', submitCharacterCreation);
  $('#characterEditorTabs')?.addEventListener('click', event => {
    const tab = event.target.closest('[data-character-editor-tab]');
    if (!tab) return;
    newGameSetup.creatorTab = tab.dataset.characterEditorTab;
    renderCharacterEditor();
  });
  $('#characterEditorTabs')?.addEventListener('keydown', event => {
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    const tab = event.target.closest('[data-character-editor-tab]');
    if (!tab) return;
    event.preventDefault();
    const tabs = [...$('#characterEditorTabs').querySelectorAll('[data-character-editor-tab]')];
    const current = tabs.indexOf(tab);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + tabs.length) % tabs.length;
    newGameSetup.creatorTab = tabs[next]?.dataset.characterEditorTab || newGameSetup.creatorTab;
    renderCharacterEditor();
    [...$('#characterEditorTabs').querySelectorAll('[data-character-editor-tab]')].find(entry => entry.dataset.characterEditorTab === newGameSetup.creatorTab)?.focus();
  });
  $('#saveCharacterDraft')?.addEventListener('click', () => { void saveCharacterDraft(); });
  $('#cancelCharacterDraft')?.addEventListener('click', () => {
    newGameSetup.preparationTab = 'character';
    renderPreparation();
    setMainMenuPage('character-select');
  });
  document.addEventListener('error', event => {
    if (!event.target.matches?.('[data-remote-art]')) return;
    event.target.parentElement?.classList.add('remote-art-broken');
    event.target.remove();
  }, true);
  document.addEventListener('load', event => {
    if (!event.target.matches?.('[data-remote-art]')) return;
    event.target.parentElement?.classList.remove('portrait-placeholder', 'remote-art-broken');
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
  $('#aiProviderSetting').addEventListener('change', event => {
    setAiProviderFeedback();
    renderAiProvider(event.currentTarget.value);
  });
  $('#aiAgentPlatformMode').addEventListener('change', syncAgentPlatformMode);
  $('#aiAgentPlatformModelSelect').addEventListener('change', syncAgentPlatformModel);
  ['aiAgentPlatformCustomModel', 'aiAgentPlatformProject', 'aiAgentPlatformLocation'].forEach(id => {
    $(`#${id}`).addEventListener('input', renderAgentPlatformConfigurationState);
  });
  $('#saveAiProvider').addEventListener('click', () => saveAiProviderSettings());
  $('#clearAiGeminiKey').addEventListener('click', clearGeminiApiKey);
  $('#clearAiAgentPlatformKey').addEventListener('click', clearAgentPlatformApiKey);
  $('#aiNarratorModel').addEventListener('change', () => saveNarratorChoice(true));
  $('#aiNarratorReasoning').addEventListener('change', () => saveNarratorChoice(false));
  $('#aiModelSetting').addEventListener('change', () => { syncAiReasoningOptions(); savePreferences(); });
  $('#aiAuxiliaryModel').addEventListener('change', () => { savePreferences(); syncAuxiliaryReasoningOptions(); });
  $('#aiAuxiliaryReasoning').addEventListener('change', () => { savePreferences(); syncAuxiliaryReasoningOptions(); });
  $('#aiGeminiModelSelect').addEventListener('change', syncGeminiModel);
  $('#aiGeminiAuxiliaryModel').addEventListener('change', syncProviderAuxiliaryControls);
  $('#aiAgentPlatformAuxiliaryModel').addEventListener('change', syncProviderAuxiliaryControls);
  $('#refreshAgentPlatformModels').addEventListener('click', refreshAgentPlatformModelsFromButton);
  $('#refreshCodexModels').addEventListener('click', () => { void refreshCodexModelCatalog(true); });
  $('#gameModeSetting').addEventListener('change', updateSessionRuleSetting);
  $('#difficultySetting').addEventListener('change', updateSessionRuleSetting);
  $('#readingUnitsSetting').addEventListener('change', updateSessionRuleSetting);
  $('#contentRatingSetting').addEventListener('change', updateContentRatingSetting);
  $('#livingWorldSetting').addEventListener('change', updateSessionRuleSetting);
  $('#bilingualSubtitlesSetting')?.addEventListener('change', updateSubtitleSettings);
  $$('[data-subtitle-language]').forEach(button => button.addEventListener('click', event => updateSubtitleSettings(event)));
  $('#aiReasoningSetting').addEventListener('change', () => { savePreferences(); renderSelectedNarrativeModel(); });
  $('#aiTimeoutSetting').addEventListener('change', event => {
    event.currentTarget.value = aiTimeoutSeconds();
    savePreferences();
  });
  $('#toggleAiBridge').addEventListener('click', () => setAiBridgeEnabled(!aiBridgeEnabled));
  $('#refreshAiBridge').addEventListener('click', refreshAiDashboard);
  $('#aiRuntimeRefresh').addEventListener('click', refreshAiDashboard);
  ['install', 'repair', 'update'].forEach(operation => {
    const button = $(`#aiRuntime${operation[0].toUpperCase()}${operation.slice(1)}`);
    button?.addEventListener('click', () => manageAiRuntime(operation).catch(error => { const note = $('#aiRuntimeManagement'); if (note) { note.hidden = false; note.textContent = error.message; } }));
  });
  $('#aiRuntimeAsset')?.addEventListener('change', event => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    const operation = pendingAiRuntimeOperation;
    pendingAiRuntimeOperation = '';
    input.value = '';
    if (!file || !operation) return;
    manageAiRuntime(operation, file).catch(error => {
      const note = $('#aiRuntimeManagement');
      if (note) { note.hidden = false; note.textContent = error.message; }
    });
  });
  $('#aiRuntimeCopyPath')?.addEventListener('click', async event => {
    const button = event.currentTarget;
    const runtimePath = button.dataset.path;
    if (!runtimePath) return;
    try {
      await navigator.clipboard.writeText(runtimePath);
      toast(libraryText('Runtime path copied.', '运行时路径已复制。'));
    } catch {
      const note = $('#aiRuntimeManagement');
      if (note) note.textContent = libraryText('Could not copy the runtime path.', '无法复制运行时路径。');
    }
  });
  $('#checkAiConnection')?.addEventListener('click', checkAiConnection);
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
    const units = 6 + offset;
    const signedOffset = offset > 0 ? `+${offset}` : String(offset);
    return { label: uiLocale === 'en' ? `${signedOffset} · roughly ${units} units` : `${signedOffset} · 约 ${units} 单位` };
  });
  $('[data-range-reset="readingUnitsSetting"]')?.addEventListener('click', () => {
    updateSessionRuleSetting({ currentTarget: $('#readingUnitsSetting') });
  });
  bindRange('fontSizeSetting', 'fontSizeValue', '--story-size', value => ({ css: value + 'px', label: value + 'px' }));
  bindRange('lineHeightSetting', 'lineHeightValue', '--story-line-height', value => ({ css: value, label: Number(value).toFixed(2) }));
  bindRange('measureSetting', 'measureValue', '--story-measure', value => ({ css: value + 'px', label: value + 'px' }));
  function submitCustomAction() {
    if (storyBusy) return;
    if (document.body.dataset.runtime !== 'world' || !activeSession) return;
    const action = actionInput.value.trim();
    if (!action) return;
    actionInput.value = '';
    actionInput.dispatchEvent(new Event('input'));
    void playPreparedSessionAction(action);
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
    state: () => activeSession ? sessionTurnController.getState(uiSelectors.sessionId(activeSession)) : null,
    recovery: () => activeSession ? sessionTurnController.getRecovery(uiSelectors.sessionId(activeSession)) : null,
    retry: async () => {
      if (!activeSession) return { accepted: false, status: 'idle' };
      const sessionId = uiSelectors.sessionId(activeSession);
      const state = sessionTurnController.getState(sessionId);
      if (state.status === 'recoverable-save-error') return sessionTurnController.retrySave(sessionId);
      if (state.status === 'awaiting-presentation-retry') return sessionTurnController.retryPresentation(sessionId);
      if (state.status === 'awaiting-narrative-retry') return sessionTurnController.retryNarrative(sessionId);
      return { accepted: false, status: state.status };
    },
    abandon: () => activeSession ? abandonPendingTurn(activeSession) : false
  });
  function trapModalFocus(event) {
    if (event.key !== 'Tab') return false;
    const modal = !portraitEditorLayer.hidden ? portraitEditorModal
      : !settingsLayer.hidden ? settingsPanel
      : !quickSheet.hidden ? quickSheet
      : !detailSheet.hidden ? detailSheet
        : !dialogueLayer.hidden ? dialogueLayer
            : null;
    if (!modal) return false;
    const focusSelector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusable = [...$$(focusSelector, modal), ...$$(focusSelector, $('#translationProgress'))]
      .filter(node => !node.closest('[hidden]') && node.getClientRects().length);
    if (!focusable.length) return false;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
      return true;
    }
    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
      return true;
    }
    return false;
  }
  document.addEventListener('keydown', event => {
    if (trapModalFocus(event)) return;
    const typing = ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);
    if (event.key === 'Escape') {
      if (!portraitEditorLayer.hidden) closePortraitEditor();
      else if (!detailSheet.hidden) closeDetailSheet();
      else if (!quickSheet.hidden) closeQuickSheet();
      else if (!$('#worldDetailLayer').hidden) closeLibraryWorldDetail();
      else if (!settingsLayer.hidden) closeSettings();
      else if (!mainMenu.hidden) {
        const page = $('[data-main-menu-page].active')?.dataset.mainMenuPage;
        if (page === 'character-select' && newGameSetup.selectedPremadeId) {
          event.preventDefault();
          clearPremadeCharacterSelection();
        }
        else if (newGameStep(page)) backNewGameSetup();
        else if (page !== 'home') setMainMenuPage('home');
      }
      else if (dialogueLayer.hidden) closePanels();
    }
    if (!typing && event.code === 'Space' && !dialogueLayer.hidden) {
      event.preventDefault();
      advanceDialogue();
    }
  });

  $('.story-party', storyStage).hidden = true;
  $('.party-rail', storyStage).hidden = true;
  $('#openActiveQuest').hidden = true;
  showMainMenu('home');
  initializeDisplayTranslation();
})();
