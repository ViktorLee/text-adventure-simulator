# Voyage Open Unknowns Register

**Research snapshot:** 2026-08-16

> **Live Wiki freshness policy**
>
> This research is a **2026-08-16 evidence snapshot**. Any claim about the *current* Voyage Beta Wiki, schema, field semantics, numeric rules, task contracts, or other behavior that may have changed must be re-verified against the live source at `https://wiki.unofficial.voyage/` (prefer its current page/API data).
> The version observed during this research pass was **2.35.0 on 2026-08-16**; that version number is historical evidence, not a permanent current fact.
> Newer live Wiki evidence overrides Beta-documented statements in this snapshot. Alpha authored/observed evidence remains version-scoped evidence and must not be silently replaced by Beta documentation.


This register keeps missing Voyage knowledge separate from established behavior.

> **2026-08-17 source corpus correction:** Sarva / Overboard / tick 0 is unavailable and excluded from Observed evidence. Cyran / Overboard / ticks 0–4 is directly available at `../../save-references/alpha-save-overboard-cyran-ticks-0-4.json` with SHA-256 `8f29d45ad911cf0fb5ced353fc9f762d879153e400c98d0d602e16ab84bcccf8`. This provenance correction does not change the Unknown register below.

---

# 1. Private backend source

## Status
**Unknown**

No Latitude/Voyage private server source code is available in the research corpus.

## What we do know
The observable/exported contracts are rich enough to identify phase responsibilities and persistent results.

## Evidence needed

A targeted source, controlled trace, or implementation-level artifact that directly exposes the unresolved behavior would be needed to change this status.

---

# 2. Exact Alpha base damage derivation

## Status
**Unknown**

Alpha logs expose the downstream multiplication pipeline but not a fully proven formula for how `baseDamage` itself is produced in every case.

## Known observed stages

- baseDamage
- multiple-action modifier
- item multiplier
- impact modifier
- random factor
- damage reduction
- type modifier
- difficulty modifier
- armor reduction
- optional flat combat-attribute bonus
- later conflict/damageEffects

## Evidence needed

A targeted source, controlled trace, or implementation-level artifact that directly exposes the unresolved behavior would be needed to change this status.

---

# 3. Alpha vs current Beta numeric parity

## Status
**Unknown**

Current Wiki provides exact Beta numbers for:

- NPC tier HP multipliers
- NPC tier damage multipliers
- NPC success RNG
- difficulty health/damage multipliers
- current skill/check mechanics

The supplied Alpha saves show compatible concepts but do not prove identical constants.

## Evidence needed

A targeted source, controlled trace, or implementation-level artifact that directly exposes the unresolved behavior would be needed to change this status.

---

# 4. Complete combat conflict priority graph

## Status
**Unknown**

Observed:

- evade can reduce damage;
- defend can alter attack outcome;
- preventAttack participates in conflict;
- subdue can reduce an attack from raw damage to zero.

Unknown:

- exact ordering of all simultaneous conflict types;
- stacking rules in every multi-target/multi-defense case;
- all tie-breaking rules.

## Evidence needed

A targeted source, controlled trace, or implementation-level artifact that directly exposes the unresolved behavior would be needed to change this status.

---

# 5. Exact model-call orchestration

## Status
**Unknown**

Current Wiki documents Planning before Story/State for trigger semantics.

Alpha export exposes:

- intent
- planning
- story
- state
- memory

Unknown:

- exact provider call count on every turn;
- hidden retries;
- hidden fallback models;
- whether every exported bucket equals one provider call.

## Evidence needed

A targeted source, controlled trace, or implementation-level artifact that directly exposes the unresolved behavior would be needed to change this status.

---

# 6. Memory ranking / retention algorithm

## Status
**Unknown**

Observed:

- memory types;
- gameTick;
- lastUsedTick;
- score;
- summary streams;
- tier1 summaries;
- referenceEntities.

Unknown:

- complete scoring formula;
- pruning/retention thresholds;
- all retrieval features.

## Evidence needed

A targeted source, controlled trace, or implementation-level artifact that directly exposes the unresolved behavior would be needed to change this status.

---

# 7. Dynamic NPC identity / dedupe

## Status
**Unknown**

Observed:

- NPCs can become formally active later in a session;
- current Beta docs describe some detail/level generation behavior.

Unknown:

- complete identity dedupe rules;
- whether prose-mentioned incidental NPCs are always materialized;
- collision/rename edge cases.

## Evidence needed

A targeted source, controlled trace, or implementation-level artifact that directly exposes the unresolved behavior would be needed to change this status.

---

# 8. Travel-time formula and mobility shortcuts

## Status
**Unknown**

Current docs distinguish move/travel/teleport/fastTravel.

Unknown:

- exact Alpha travel-time formula in every world;
- complete interaction with custom abilities;
- encounter interruption timing.

## Evidence needed

A targeted source, controlled trace, or implementation-level artifact that directly exposes the unresolved behavior would be needed to change this status.

---

# 9. Player death / revival edge cases

## Status
**Unknown**

Current docs explain world death configuration and current Beta NPC mortality behavior.

Alpha saves provide Near Death and recovery examples.

Unknown:

- all Alpha player death transitions;
- revival priority and exact world-death interaction;
- multiplayer edge cases.

---

# 10. Semantic trigger quality

## Status
**Unknown**

Voyage clearly supports semantic `action`, `action-text`, `story`, and `story-text` conditions.

Unknown:

- false-positive rate;
- false-negative rate;
- embedding/model thresholds;
- retrial behavior.

## Evidence needed

A targeted source, controlled trace, or implementation-level artifact that directly exposes the unresolved behavior would be needed to change this status.

---

# 11. Exact narrator payload

## Status
**Unknown**

Current default authored instructions describe `Player Actions`, `NPC Actions`, `Combat Results`, travel/encounter payloads, Recent Story and Past Story Summary.

Alpha exports show story aligned with structured mechanics.

Unknown:

- exact hidden wrapper/schema sent to the private narrator;
- exact ordering and token budgeting.

## Evidence needed

A targeted source, controlled trace, or implementation-level artifact that directly exposes the unresolved behavior would be needed to change this status.

---

# 12. What would justify further Voyage excavation

Further excavation is warranted when a specific unresolved question needs direct evidence.

Preferred evidence order:

1. new direct Alpha/Beta save with a targeted action;
2. current Wiki/API section;
3. current documented default instruction;
4. controlled differential save before/after action;
5. custom package examples;
6. inference.

Broad excavation is unnecessary when no targeted question depends on the Unknown. Update this register when new evidence changes a status.
