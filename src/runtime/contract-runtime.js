(function attachContractRuntime(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureContracts = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createContractRuntime() {
  'use strict';

  const SUPPORTED_SCHEMA_KEYWORDS = Object.freeze([
    '$schema', '$id', '$ref', '$defs', '$comment', 'title', 'description',
    'type', 'const', 'enum', 'required', 'properties', 'additionalProperties',
    'items', 'minItems', 'maxItems', 'uniqueItems', 'minLength', 'minimum',
    'maximum', 'oneOf', 'allOf', 'not', 'if', 'then', 'else', 'format'
  ]);
  const SUPPORTED_KEYWORDS = new Set(SUPPORTED_SCHEMA_KEYWORDS);
  const CONTRACT_VERSIONS = Object.freeze({
    session: 2,
    stateOp: 1,
    turnIntent: 1,
    turnResolution: 2,
    turnCommitResult: 2,
    compatibilityReport: 1
  });
  const OP_SOURCES = ['rule', 'story-start', 'migration', 'system'];
  const RULING_STATUSES = ['allowed', 'blocked', 'needs-check', 'partial', 'needs-clarification'];
  const EXECUTION_STATUSES = ['resolved', 'needs-clarification', 'unsupported-resolution'];
  const HANDLING_STATUSES = ['deterministic', 'checked', 'narrative-only', 'diegetic-blocked'];
  const GAMEPLAY_OUTCOMES = ['automatic-success', 'success', 'partial', 'failure', 'critical-failure', 'critical-success', 'none', 'diegetic-blocked'];

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function deepEqual(left, right) {
    if (Object.is(left, right)) return true;
    if (Array.isArray(left) && Array.isArray(right)) {
      return left.length === right.length && left.every((value, index) => deepEqual(value, right[index]));
    }
    if (isObject(left) && isObject(right)) {
      const leftKeys = Object.keys(left);
      const rightKeys = Object.keys(right);
      return leftKeys.length === rightKeys.length
        && leftKeys.every(key => Object.hasOwn(right, key) && deepEqual(left[key], right[key]));
    }
    return false;
  }

  function error(code, path, keyword, message, schemaPath = '') {
    return { code, path, keyword, message, schemaPath };
  }

  function result(errors) {
    return { ok: errors.length === 0, errors };
  }

  function escapePath(segment) {
    return String(segment).replace(/~/g, '~0').replace(/\//g, '~1');
  }

  function valueType(value) {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'array';
    if (Number.isInteger(value)) return 'integer';
    return typeof value === 'number' && Number.isFinite(value) ? 'number' : typeof value;
  }

  function matchesType(value, expected) {
    if (expected === 'number') return typeof value === 'number' && Number.isFinite(value);
    if (expected === 'integer') return Number.isInteger(value);
    if (expected === 'object') return isObject(value);
    if (expected === 'array') return Array.isArray(value);
    if (expected === 'null') return value === null;
    return typeof value === expected;
  }

  function schemaChildren(schema) {
    const children = [];
    if (!isObject(schema)) return children;
    for (const keyword of ['$defs', 'properties']) {
      if (isObject(schema[keyword])) {
        for (const [name, child] of Object.entries(schema[keyword])) children.push([`${keyword}/${escapePath(name)}`, child]);
      }
    }
    for (const keyword of ['items', 'additionalProperties', 'not', 'if', 'then', 'else']) {
      if (isObject(schema[keyword]) || typeof schema[keyword] === 'boolean') children.push([keyword, schema[keyword]]);
    }
    for (const keyword of ['oneOf', 'allOf']) {
      if (Array.isArray(schema[keyword])) schema[keyword].forEach((child, index) => children.push([`${keyword}/${index}`, child]));
    }
    return children;
  }

  function auditSchemaKeywords(schema) {
    const errors = [];
    const visit = (node, path) => {
      if (typeof node === 'boolean') return;
      if (!isObject(node)) {
        errors.push(error('invalid-schema', path, 'schema', 'Schema nodes must be objects or booleans.', path));
        return;
      }
      for (const keyword of Object.keys(node)) {
        if (!SUPPORTED_KEYWORDS.has(keyword)) {
          errors.push(error('unsupported-keyword', path, keyword, `Unsupported stable-core schema keyword: ${keyword}.`, `${path}/${escapePath(keyword)}`));
        }
      }
      if (Object.hasOwn(node, 'format')) {
        if (typeof node.format !== 'string') {
          errors.push(error('invalid-format-declaration', path, 'format', 'Schema format must be a string.', `${path}/format`));
        } else if (node.format !== 'date-time') {
          errors.push(error('unsupported-format', path, 'format', `Unsupported schema format: ${node.format}.`, `${path}/format`));
        }
      }
      for (const [suffix, child] of schemaChildren(node)) visit(child, `${path}/${suffix}`);
    };
    visit(schema, '#');
    return result(errors);
  }

  function isRfc3339DateTime(value) {
    if (typeof value !== 'string') return false;
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:[Zz]|([+-])(\d{2}):(\d{2}))$/);
    if (!match) return false;
    const [, yearText, monthText, dayText, hourText, minuteText, secondText, , offsetHourText, offsetMinuteText] = match;
    const year = Number(yearText);
    const month = Number(monthText);
    const day = Number(dayText);
    const hour = Number(hourText);
    const minute = Number(minuteText);
    const second = Number(secondText);
    if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return false;
    if (offsetHourText !== undefined && (Number(offsetHourText) > 23 || Number(offsetMinuteText) > 59)) return false;
    const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return day >= 1 && day <= daysInMonth[month - 1];
  }

  function pointerGet(document, pointer) {
    if (pointer === '' || pointer === '#') return document;
    const fragment = pointer.startsWith('#') ? pointer.slice(1) : pointer;
    if (!fragment.startsWith('/')) return undefined;
    return fragment.slice(1).split('/').reduce((current, part) => {
      if (current === undefined || current === null) return undefined;
      const key = decodeURIComponent(part).replace(/~1/g, '/').replace(/~0/g, '~');
      return Object.hasOwn(Object(current), key) ? current[key] : undefined;
    }, document);
  }

  function normalizeSchemaBundle(schemas) {
    const documents = new Map();
    for (const [name, schema] of Object.entries(schemas || {})) {
      documents.set(name.replace(/\\/g, '/'), schema);
      if (typeof schema?.$id === 'string') documents.set(schema.$id, schema);
      const fileName = name.replace(/\\/g, '/').split('/').pop();
      documents.set(fileName, schema);
    }
    return documents;
  }

  function resolveReference(ref, rootSchema, baseId, documents) {
    const hashIndex = ref.indexOf('#');
    const documentRef = hashIndex >= 0 ? ref.slice(0, hashIndex) : ref;
    const fragment = hashIndex >= 0 ? ref.slice(hashIndex) : '#';
    let document = rootSchema;
    let resolvedId = baseId;
    if (documentRef) {
      const direct = documents.get(documentRef) || documents.get(documentRef.replace(/^.*\//, ''));
      if (direct) {
        document = direct;
        resolvedId = document.$id || documentRef;
      } else if (baseId) {
        try {
          const absolute = new URL(documentRef, baseId).href;
          document = documents.get(absolute) || documents.get(absolute.replace(/^.*\//, ''));
          resolvedId = absolute;
        } catch {}
      }
    }
    if (!document) return null;
    const target = pointerGet(document, fragment);
    return target === undefined ? null : { schema: target, rootSchema: document, baseId: resolvedId };
  }

  function validateSchema(schema, value, options = {}) {
    const audit = auditSchemaKeywords(schema);
    if (!audit.ok) return audit;
    const errors = [];
    const documents = normalizeSchemaBundle(options.schemas || {});
    const rootSchema = options.rootSchema || schema;
    const baseId = options.baseId || rootSchema.$id || '';

    const check = (node, current, path, schemaPath, context) => {
      if (node === true) return;
      if (node === false) {
        errors.push(error('false-schema', path, 'schema', 'Value is rejected by a false schema.', schemaPath));
        return;
      }
      if (node.$ref) {
        const resolved = resolveReference(node.$ref, context.rootSchema, context.baseId, documents);
        if (!resolved) {
          errors.push(error('unresolved-ref', path, '$ref', `Unable to resolve schema reference ${node.$ref}.`, `${schemaPath}/$ref`));
          return;
        }
        const referencedAudit = auditSchemaKeywords(resolved.schema);
        if (!referencedAudit.ok) {
          errors.push(...referencedAudit.errors.map(entry => ({ ...entry, path, schemaPath: `${schemaPath}/$ref${entry.schemaPath.slice(1)}` })));
          return;
        }
        check(resolved.schema, current, path, `${schemaPath}/$ref`, resolved);
      }
      if (node.type) {
        const expected = Array.isArray(node.type) ? node.type : [node.type];
        if (!expected.some(type => matchesType(current, type))) {
          errors.push(error('type', path, 'type', `Expected ${expected.join(' or ')}, received ${valueType(current)}.`, `${schemaPath}/type`));
          return;
        }
      }
      if (Object.hasOwn(node, 'const') && !deepEqual(current, node.const)) {
        errors.push(error('const', path, 'const', 'Value does not match the required constant.', `${schemaPath}/const`));
      }
      if (Array.isArray(node.enum) && !node.enum.some(candidate => deepEqual(candidate, current))) {
        errors.push(error('enum', path, 'enum', 'Value is not in the allowed set.', `${schemaPath}/enum`));
      }
      if (typeof current === 'string' && Number.isInteger(node.minLength) && current.length < node.minLength) {
        errors.push(error('min-length', path, 'minLength', `String must contain at least ${node.minLength} character(s).`, `${schemaPath}/minLength`));
      }
      if (node.format === 'date-time' && typeof current === 'string' && !isRfc3339DateTime(current)) {
        errors.push(error('invalid-date-time', path, 'format', 'String must be a valid RFC 3339 date-time.', `${schemaPath}/format`));
      }
      if (typeof current === 'number' && Number.isFinite(node.minimum) && current < node.minimum) {
        errors.push(error('minimum', path, 'minimum', `Number must be at least ${node.minimum}.`, `${schemaPath}/minimum`));
      }
      if (typeof current === 'number' && Number.isFinite(node.maximum) && current > node.maximum) {
        errors.push(error('maximum', path, 'maximum', `Number must be at most ${node.maximum}.`, `${schemaPath}/maximum`));
      }
      if (Array.isArray(current)) {
        if (Number.isInteger(node.minItems) && current.length < node.minItems) errors.push(error('min-items', path, 'minItems', `Array must contain at least ${node.minItems} item(s).`, `${schemaPath}/minItems`));
        if (Number.isInteger(node.maxItems) && current.length > node.maxItems) errors.push(error('max-items', path, 'maxItems', `Array must contain at most ${node.maxItems} item(s).`, `${schemaPath}/maxItems`));
        if (node.uniqueItems && current.some((item, index) => current.slice(0, index).some(previous => deepEqual(previous, item)))) {
          errors.push(error('unique-items', path, 'uniqueItems', 'Array items must be unique.', `${schemaPath}/uniqueItems`));
        }
        if (node.items) current.forEach((item, index) => check(node.items, item, `${path}/${index}`, `${schemaPath}/items`, context));
      }
      if (isObject(current)) {
        if (Array.isArray(node.required)) {
          for (const key of node.required) {
            if (!Object.hasOwn(current, key)) errors.push(error('required', path, 'required', `Missing required property ${key}.`, `${schemaPath}/required`));
          }
        }
        const properties = isObject(node.properties) ? node.properties : {};
        for (const [key, child] of Object.entries(properties)) {
          if (Object.hasOwn(current, key)) check(child, current[key], `${path}/${escapePath(key)}`, `${schemaPath}/properties/${escapePath(key)}`, context);
        }
        const unknown = Object.keys(current).filter(key => !Object.hasOwn(properties, key));
        if (node.additionalProperties === false) {
          for (const key of unknown) errors.push(error('unknown-property', `${path}/${escapePath(key)}`, 'additionalProperties', `Unknown property ${key}.`, `${schemaPath}/additionalProperties`));
        } else if (isObject(node.additionalProperties)) {
          for (const key of unknown) check(node.additionalProperties, current[key], `${path}/${escapePath(key)}`, `${schemaPath}/additionalProperties`, context);
        }
      }
      if (Array.isArray(node.oneOf)) {
        const matches = node.oneOf.filter(branch => validateSchemaInternal(branch, current, context));
        if (matches.length !== 1) errors.push(error('one-of', path, 'oneOf', `Value must match exactly one branch; matched ${matches.length}.`, `${schemaPath}/oneOf`));
      }
      if (Array.isArray(node.allOf)) node.allOf.forEach((branch, index) => check(branch, current, path, `${schemaPath}/allOf/${index}`, context));
      if (node.not && validateSchemaInternal(node.not, current, context)) errors.push(error('not', path, 'not', 'Value matches a forbidden schema.', `${schemaPath}/not`));
      if (node.if && validateSchemaInternal(node.if, current, context)) {
        if (node.then) check(node.then, current, path, `${schemaPath}/then`, context);
      } else if (node.else) {
        check(node.else, current, path, `${schemaPath}/else`, context);
      }
    };

    function validateSchemaInternal(node, current, context) {
      const before = errors.length;
      check(node, current, '$', '#', context);
      const valid = errors.length === before;
      errors.splice(before);
      return valid;
    }

    check(schema, value, '$', '#', { rootSchema, baseId });
    return result(errors);
  }

  const id = { type: 'string', minLength: 1 };
  const stringList = { type: 'array', items: id, uniqueItems: true };
  const commonOpProperties = {
    opId: id,
    kind: { type: 'string', minLength: 1 },
    source: { enum: OP_SOURCES },
    reason: { type: 'string', minLength: 1 },
    evidenceRefs: stringList,
    actorId: id
  };
  const commonOpRequired = ['opId', 'kind', 'source', 'reason', 'evidenceRefs', 'actorId'];
  const resourceAdjust = {
    type: 'object', additionalProperties: false,
    required: [...commonOpRequired, 'resourceId', 'delta'],
    properties: { ...commonOpProperties, kind: { const: 'resource.adjust' }, resourceId: id, delta: { type: 'number' }, clamp: { type: 'boolean' } }
  };
  const inventoryAdjust = {
    type: 'object', additionalProperties: false,
    required: [...commonOpRequired, 'itemTemplateId', 'quantityDelta'],
    properties: {
      ...commonOpProperties,
      kind: { const: 'inventory.adjust' },
      itemTemplateId: id,
      quantityDelta: { type: 'integer', not: { const: 0 } },
      stackId: id
    }
  };
  const requiredFact = {
    type: 'object', additionalProperties: false, required: ['id', 'text'],
    properties: { id, text: id, sourceRefs: stringList }
  };
  const compatibilityReport = {
    $id: 'urn:tas:experimental:compatibility-report', type: 'object', additionalProperties: false,
    required: ['contractVersion', 'worldId', 'status', 'generatedAt', 'sourceHash', 'summary', 'diagnostics', 'checks'],
    properties: {
      contractVersion: { const: 1 }, worldId: id,
      status: { enum: ['imported', 'compiled', 'needs-review', 'playable', 'rejected'] },
      generatedAt: id, sourceHash: id,
      summary: {
        type: 'object', additionalProperties: false, required: ['errors', 'warnings'],
        properties: { errors: { type: 'integer', minimum: 0 }, warnings: { type: 'integer', minimum: 0 } }
      },
      diagnostics: {
        type: 'array', items: {
          type: 'object', additionalProperties: false,
          required: ['code', 'severity', 'message', 'sourceRefs', 'interpretationStatus', 'blocksPlayable'],
          properties: {
            code: id, severity: { enum: ['info', 'warning', 'error'] }, message: id,
            sourceRefs: { type: 'array', minItems: 1, items: id },
            suggestedResolution: { type: 'string' }, interpretationStatus: { enum: ['explicit', 'inferred', 'unresolved'] },
            confidence: { type: 'number', minimum: 0, maximum: 1 }, blocksPlayable: { type: 'boolean' }, interpretationNotes: id
          }
        }
      },
      checks: {
        type: 'array', items: {
          type: 'object', additionalProperties: false, required: ['id', 'status', 'blocksPlayable'],
          properties: {
            id, status: { enum: ['passed', 'failed', 'not-run'] }, blocksPlayable: { type: 'boolean' },
            message: { type: 'string' }, sourceRefs: stringList
          }
        }
      },
      sourceRefs: { type: 'array', items: id }
    }
  };

  const STABLE_SCHEMAS = Object.freeze({
    session: {
      $id: 'urn:tas:stable:session', type: 'object', additionalProperties: false,
      required: ['format', 'formatVersion', 'sessionId', 'revision', 'transactions'],
      properties: {
        format: { const: 'tas-session' }, formatVersion: { const: 2 }, sessionId: id,
        revision: { type: 'integer', minimum: 0 }, transactions: {
          type: 'object', additionalProperties: false,
          required: ['lastTransactionId', 'appliedOpIds'],
          properties: { lastTransactionId: { type: ['string', 'null'], minLength: 1 }, appliedOpIds: stringList, auditRecords: {} }
        },
        source: {}, createdAt: {}, updatedAt: {}, worldRef: {}, settings: {}, player: {}, actorInstances: {},
        locationState: {}, scene: {}, quests: {}, canon: {}, narrative: {}, migration: {}
      }
    },
    stateOp: { $id: 'urn:tas:stable:state-op', oneOf: [resourceAdjust, inventoryAdjust] },
    turnIntent: {
      $id: 'urn:tas:stable:turn-intent', type: 'object', additionalProperties: false,
      required: ['contractVersion', 'rawText', 'kind', 'actorId', 'targetIds', 'parameters', 'confidence'],
      properties: {
        contractVersion: { const: 1 }, rawText: id,
        kind: { enum: ['free-action', 'use-item', 'travel', 'interact', 'simple-check', 'opening', 'clarification'] },
        actorId: id, targetIds: stringList, parameters: { type: 'object' }, confidence: { type: 'number', minimum: 0, maximum: 1 }
      }
    },
    turnResolution: {
      $id: 'urn:tas:stable:turn-resolution', type: 'object', additionalProperties: false,
      required: ['contractVersion', 'transactionId', 'baseRevision', 'ruling', 'approvedOps', 'narrativeContract'],
      properties: {
        contractVersion: { const: 2 }, transactionId: id, baseRevision: { type: 'integer', minimum: 0 },
        ruling: { type: 'object', additionalProperties: false, required: ['status', 'reason'], properties: { status: { enum: RULING_STATUSES }, reason: id } },
        semantics: {
          type: 'object', additionalProperties: false, required: ['execution', 'handling', 'outcome'],
          properties: { execution: { enum: EXECUTION_STATUSES }, handling: { enum: HANDLING_STATUSES }, outcome: { enum: GAMEPLAY_OUTCOMES } }
        },
        actionScope: {
          type: 'object', additionalProperties: false,
          required: ['originalAction', 'normalizedIntent', 'confirmedFacts', 'unsupportedClaims', 'allowedNarrativeScope', 'forbiddenAuthoritativeOutcomes'],
          properties: {
            originalAction: { type: 'string' }, normalizedIntent: { type: 'object' },
            confirmedFacts: stringList, unsupportedClaims: stringList, allowedNarrativeScope: stringList, forbiddenAuthoritativeOutcomes: stringList
          }
        },
        approvedOps: { type: 'array', items: { oneOf: [resourceAdjust, inventoryAdjust] } },
        narrativeContract: {
          type: 'object', additionalProperties: false,
          required: ['language', 'requiredFacts', 'forbiddenFacts', 'allowedSpeakerInstanceIds', 'requiredEvidenceIds', 'stopCondition'],
          properties: {
            language: id, requiredFacts: { type: 'array', items: requiredFact }, forbiddenFacts: stringList,
            allowedSpeakerInstanceIds: stringList, requiredEvidenceIds: stringList,
            stylePolicies: { type: 'array' }, stopCondition: id
          }
        },
        turn: {}, intent: {}, checks: {}, settlementPreview: {}, diagnostics: {}
      }
    },
    turnCommitResult: {
      $id: 'urn:tas:stable:turn-commit-result', type: 'object', additionalProperties: false,
      required: ['contractVersion', 'transactionId', 'status', 'baseRevision', 'persistence'],
      properties: {
        contractVersion: { const: 2 }, transactionId: id,
        status: { enum: ['committed', 'clarification', 'conflict', 'rejected', 'recoverable-save-error', 'aborted'] },
        baseRevision: { type: 'integer', minimum: 0 }, nextRevision: { type: 'integer', minimum: 0 },
        persistence: {
          type: 'object', additionalProperties: false, required: ['status'],
          properties: { status: { enum: ['not-attempted', 'saved', 'failed'] }, saveId: id, retryable: { type: 'boolean' } }
        },
        clarification: {
          type: 'object', additionalProperties: false, required: ['prompt'],
          properties: { prompt: id }
        },
        error: {
          type: 'object', additionalProperties: false, required: ['code', 'message', 'phase'],
          properties: {
            code: id, message: id,
            phase: { enum: ['hydrate', 'plan', 'resolve', 'clarifying', 'narrate', 'validate', 'present', 'commit', 'persist'] }
          }
        }
      }
    }
  });

  const CONTRACT_ALIASES = Object.freeze({
    session: 'session', 'session-envelope': 'session',
    stateOp: 'stateOp', 'state-op': 'stateOp',
    turnIntent: 'turnIntent', 'turn-intent': 'turnIntent',
    turnResolution: 'turnResolution', 'turn-resolution': 'turnResolution',
    turnCommitResult: 'turnCommitResult', 'turn-commit-result': 'turnCommitResult'
  });

  function validateCommitSemantics(value) {
    const errors = [];
    if (!isObject(value)) return result(errors);
    const persistence = value.persistence;
    const hasError = Object.hasOwn(value, 'error');
    const hasNextRevision = Object.hasOwn(value, 'nextRevision');
    const expect = (condition, code, path, message) => { if (!condition) errors.push(error(code, path, 'semantic', message)); };
    if (value.status === 'committed') {
      expect(persistence?.status === 'saved', 'commit-persistence', '$/persistence/status', 'Committed results must be saved.');
      expect(hasNextRevision && value.nextRevision === value.baseRevision + 1, 'commit-revision', '$/nextRevision', 'Committed results must advance revision exactly once.');
      expect(!hasError, 'commit-error', '$/error', 'Committed results cannot contain an error.');
    } else if (value.status === 'clarification') {
      expect(persistence?.status === 'not-attempted', 'clarification-persistence', '$/persistence/status', 'Clarification results cannot claim persistence.');
      expect(!hasNextRevision, 'clarification-revision', '$/nextRevision', 'Clarification results cannot advance revision.');
      expect(!hasError, 'clarification-error', '$/error', 'Clarification results cannot contain an error.');
      expect(Boolean(value.clarification?.prompt), 'clarification-prompt', '$/clarification/prompt', 'Clarification results must provide a prompt.');
    } else if (value.status === 'recoverable-save-error') {
      expect(persistence?.status === 'failed', 'save-persistence', '$/persistence/status', 'Recoverable save errors must report failed persistence.');
      expect(persistence?.retryable === true, 'save-retryable', '$/persistence/retryable', 'Recoverable save errors must be retryable.');
      expect(hasNextRevision && value.nextRevision === value.baseRevision + 1, 'save-revision', '$/nextRevision', 'Recoverable save errors must retain the once-advanced candidate revision.');
      expect(hasError && value.error?.phase === 'persist', 'save-error-phase', '$/error/phase', 'Recoverable save errors must be classified as persist errors.');
    } else if (['conflict', 'rejected', 'aborted'].includes(value.status)) {
      expect(persistence?.status === 'not-attempted', 'failed-commit-persistence', '$/persistence/status', `${value.status} results cannot claim persistence.`);
      expect(!hasNextRevision, 'failed-commit-revision', '$/nextRevision', `${value.status} results cannot advance revision.`);
      expect(hasError, 'failed-commit-error', '$/error', `${value.status} results must include a classified error.`);
      if (value.status === 'conflict') expect(value.error?.phase === 'commit', 'conflict-phase', '$/error/phase', 'Conflicts must be classified as commit errors.');
    }
    return result(errors);
  }

  function compatibilityBlockers(report) {
    const blockers = [];
    for (const diagnostic of Array.isArray(report?.diagnostics) ? report.diagnostics : []) {
      if (diagnostic?.blocksPlayable === true) blockers.push(`diagnostic:${diagnostic?.code || 'unknown'}`);
    }
    for (const check of Array.isArray(report?.checks) ? report.checks : []) {
      if (check?.blocksPlayable === true && check?.status !== 'passed') blockers.push(`check:${check?.id || 'unknown'}`);
    }
    return blockers;
  }

  function computeCompatibilityStatus(report) {
    const blockers = compatibilityBlockers(report);
    if (blockers.length) return 'needs-review';
    const diagnostics = Array.isArray(report?.diagnostics) ? report.diagnostics : [];
    const checks = Array.isArray(report?.checks) ? report.checks : [];
    if (Number(report?.summary?.warnings) > 0 || diagnostics.length > 0 || checks.some(check => check?.status !== 'passed')) return 'needs-review';
    return 'playable';
  }

  function validateCompatibilityReportSemantics(report, { requirePlayable = false, requireMountable = false } = {}) {
    const structural = validateSchema(compatibilityReport, report);
    if (!structural.ok) return structural;
    const errors = [];
    const actualErrors = report.diagnostics.filter(diagnostic => diagnostic.severity === 'error').length;
    const actualWarnings = report.diagnostics.filter(diagnostic => diagnostic.severity === 'warning').length;
    if (report.summary.errors !== actualErrors) errors.push(error('summary-mismatch', '$/summary/errors', 'semantic', 'Error summary does not match diagnostics.'));
    if (report.summary.warnings !== actualWarnings) errors.push(error('summary-mismatch', '$/summary/warnings', 'semantic', 'Warning summary does not match diagnostics.'));
    report.diagnostics.forEach((diagnostic, index) => {
      if (diagnostic.interpretationStatus === 'inferred' && (!Number.isFinite(diagnostic.confidence) || !diagnostic.interpretationNotes)) {
        errors.push(error('inference-metadata', `$/diagnostics/${index}`, 'semantic', 'Inferred diagnostics require confidence and interpretation notes.'));
      }
      if (diagnostic.interpretationStatus === 'unresolved' && !diagnostic.interpretationNotes) {
        errors.push(error('unresolved-metadata', `$/diagnostics/${index}`, 'semantic', 'Unresolved diagnostics require interpretation notes.'));
      }
    });
    const computed = computeCompatibilityStatus(report);
    if (report.status !== computed) errors.push(error('status-mismatch', '$/status', 'semantic', `Declared status ${report.status} does not match computed status ${computed}.`));
    if (requirePlayable && report.status !== 'playable') errors.push(error('playable-status', '$/status', 'semantic', 'CompatibilityReport does not declare playable status.'));
    if (requireMountable || requirePlayable) {
      for (const blocker of compatibilityBlockers(report)) errors.push(error('playable-blocked', '$/status', 'semantic', `Compatibility report is blocked by ${blocker}.`));
    }
    return result(errors);
  }

  function assertPlayableCompatibilityReport(report) {
    return validateCompatibilityReportSemantics(report, { requirePlayable: true, requireMountable: true });
  }

  function assertMountableCompatibilityReport(report) {
    return validateCompatibilityReportSemantics(report, { requireMountable: true });
  }

  function validateContract(name, value) {
    const canonicalName = CONTRACT_ALIASES[name];
    if (!canonicalName) return result([error('unknown-contract', '$', 'contract', `Unknown stable contract ${name}.`)]);
    const structural = validateSchema(STABLE_SCHEMAS[canonicalName], value);
    if (!structural.ok) return structural;
    if (canonicalName === 'turnCommitResult') {
      const semantics = validateCommitSemantics(value);
      return result([...structural.errors, ...semantics.errors]);
    }
    return structural;
  }

  function auditSchemaReferences(schemas) {
    const errors = [];
    const documents = normalizeSchemaBundle(schemas);
    for (const [name, schema] of Object.entries(schemas || {})) {
      const visit = (node, path, rootSchema, baseId) => {
        if (!isObject(node)) return;
        if (typeof node.$ref === 'string' && !resolveReference(node.$ref, rootSchema, baseId, documents)) {
          errors.push(error('unresolved-ref', '$', '$ref', `Unable to resolve ${node.$ref} from ${name}.`, `${path}/$ref`));
        }
        for (const [suffix, child] of schemaChildren(node)) visit(child, `${path}/${suffix}`, rootSchema, baseId);
      };
      visit(schema, '#', schema, schema.$id || name);
    }
    return result(errors);
  }

  function createContractValidator() {
    return Object.freeze({ validateContract, assertPlayableCompatibilityReport, assertMountableCompatibilityReport, computeCompatibilityStatus });
  }

  return Object.freeze({
    SUPPORTED_SCHEMA_KEYWORDS,
    CONTRACT_VERSIONS,
    STABLE_SCHEMAS,
    auditSchemaKeywords,
    auditSchemaReferences,
    validateSchema,
    validateContract,
    validateCommitSemantics,
    computeCompatibilityStatus,
    assertPlayableCompatibilityReport,
    assertMountableCompatibilityReport,
    createContractValidator
  });
});
