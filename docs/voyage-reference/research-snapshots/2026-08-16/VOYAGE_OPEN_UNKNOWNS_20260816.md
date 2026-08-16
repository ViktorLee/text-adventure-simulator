# Voyage Open Unknowns and Verification Backlog

**Research snapshot:** 2026-08-16

> **Live Wiki freshness policy**
>
> This research is a **2026-08-16 evidence snapshot**. Any claim about the *current* Voyage Beta Wiki, schema, field semantics, numeric rules, task contracts, or other behavior that may have changed must be re-verified against the live source at `https://wiki.unofficial.voyage/` (prefer its current page/API data).
> The version observed during this research pass was **2.35.0 on 2026-08-16**; that version number is historical evidence, not a permanent current fact.
> Newer live Wiki evidence overrides Beta-documented statements in this snapshot. Alpha authored/observed evidence remains version-scoped evidence and must not be silently replaced by Beta documentation.


This document prevents future TAS work from silently converting missing Voyage knowledge into invented facts.

> **2026-08-17 source corpus correction:** Sarva / Overboard / tick 0 is unavailable and excluded from Alpha observed evidence. Cyran / Overboard / ticks 0–4 is directly available at `../../source-samples/alpha-save-overboard-cyran-ticks-0-4.json` with SHA-256 `8f29d45ad911cf0fb5ced353fc9f762d879153e400c98d0d602e16ab84bcccf8`. This provenance correction does not change the Unknown register below.

---

# 1. Private backend source

## Status
**Unknown / unavailable**

No Latitude/Voyage private server source code is available in the research corpus.

## What we do know
The observable/exported contracts are rich enough to identify phase responsibilities and persistent results.

## TAS rule
Do not wait for source parity. Design TAS from the observable contract and its own product goals.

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

## TAS rule
Do not copy guessed Alpha formulas.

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

## TAS rule
Label these numbers `Beta documented`.

---

# 4. Complete combat conflict priority graph

## Status
**Partially known**

Observed:

- evade can reduce damage;
- defend can alter attack outcome;
- preventAttack participates in conflict;
- subdue can reduce an attack from raw damage to zero.

Unknown:

- exact ordering of all simultaneous conflict types;
- stacking rules in every multi-target/multi-defense case;
- all tie-breaking rules.

## TAS rule
If TAS needs a conflict model, define a clean TAS-native ordering and test it explicitly.

---

# 5. Exact model-call orchestration

## Status
**Partially known**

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

## TAS rule
Use responsibility stages as the reference, not a guessed provider-call count.

---

# 6. Memory ranking / retention algorithm

## Status
**Partially known**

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

## TAS rule
Use the architectural lesson: compact summary + relevant memory + structured facts.

---

# 7. Dynamic NPC identity / dedupe

## Status
**Partially known**

Observed:

- NPCs can become formally active later in a session;
- current Beta docs describe some detail/level generation behavior.

Unknown:

- complete identity dedupe rules;
- whether prose-mentioned incidental NPCs are always materialized;
- collision/rename edge cases.

## TAS rule
TAS should materialize formal actors at a clear mechanical/persistence boundary.

---

# 8. Travel-time formula and mobility shortcuts

## Status
**Partially known**

Current docs distinguish move/travel/teleport/fastTravel.

Unknown:

- exact Alpha travel-time formula in every world;
- complete interaction with custom abilities;
- encounter interruption timing.

## TAS rule
Keep geographic mutation deterministic in TAS and treat mobility abilities as modifiers to movement resolution.

---

# 9. Player death / revival edge cases

## Status
**Partially known**

Current docs explain world death configuration and current Beta NPC mortality behavior.

Alpha saves provide Near Death and recovery examples.

Unknown:

- all Alpha player death transitions;
- revival priority and exact world-death interaction;
- multiplayer edge cases.

---

# 10. Semantic trigger quality

## Status
**Unknown in accuracy terms**

Voyage clearly supports semantic `action`, `action-text`, `story`, and `story-text` conditions.

Unknown:

- false-positive rate;
- false-negative rate;
- embedding/model thresholds;
- retrial behavior.

## TAS rule
Use semantic conditions where meaning truly requires them, while durable facts stay structured.

---

# 11. Exact narrator payload

## Status
**Partially known**

Current default authored instructions describe `Player Actions`, `NPC Actions`, `Combat Results`, travel/encounter payloads, Recent Story and Past Story Summary.

Alpha exports show story aligned with structured mechanics.

Unknown:

- exact hidden wrapper/schema sent to the private narrator;
- exact ordering and token budgeting.

## TAS rule
A TAS narrator brief should be explicit, compact and testable rather than trying to imitate the hidden envelope.

---

# 12. What would justify further Voyage excavation

Further work is worth doing when a TAS design decision depends on one of the Unknowns.

Preferred evidence order:

1. new direct Alpha/Beta save with a targeted action;
2. current Wiki/API section;
3. current Alpha/Beta default authored instruction;
4. controlled differential save before/after action;
5. custom package examples;
6. inference.

Do not perform broad speculative reverse engineering just to fill every Unknown. The current observable contract is already sufficient to guide the broad TAS architecture.
