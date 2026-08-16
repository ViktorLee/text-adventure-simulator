# Voyage Research Pack — 2026-08-16

> **Live Wiki freshness policy**
>
> This research is a **2026-08-16 evidence snapshot**. Any claim about the *current* Voyage Beta Wiki, schema, field semantics, numeric rules, task contracts, or other behavior that may have changed must be re-verified against the live source at `https://wiki.unofficial.voyage/` (prefer its current page/API data).
> The version observed during this research pass was **2.35.0 on 2026-08-16**; that version number is historical evidence, not a permanent current fact.
> Newer live Wiki evidence overrides Beta-documented statements in this snapshot. Alpha authored/observed evidence remains version-scoped evidence and must not be silently replaced by Beta documentation.


This folder-level research pack is designed to be referenced by future TAS/Codex tasks.

## Repository integration note

This directory is the dated synthesis layer under `docs/voyage-reference/`. Raw source locators such as `/mnt/data/...`, upload `file_id`, or connector paths below describe the 2026-08-16 research run. The manifest now adds normalized `repo_path` values for raw files retained by Git; `repo_path: null` means the raw artifact remains unavailable. Use source title, date, hash, provenance, and [`source-samples/README.md`](../../source-samples/README.md) together for tracing.

## 2026-08-17 source corpus correction

The active dated Alpha observed corpus has five independent sources: Tavio/Copperstone, Tavio/Ronansay, Senna, Cyran, and Magnus. Sarva / Overboard / tick 0 is unavailable and excluded; it cannot be counted or cited as evidence. Cyran is a current repo-local raw source at `../../source-samples/alpha-save-overboard-cyran-ticks-0-4.json`, SHA-256 `8f29d45ad911cf0fb5ced353fc9f762d879153e400c98d0d602e16ab84bcccf8`. The manifest's `repo_path` is the current Git locator; any retained dated locator is historical provenance only.

## Read order

1. `VOYAGE_BEHAVIOR_REFERENCE_20260816.md`
   - canonical human-readable behavior reference
   - broad turn architecture
   - Beta documented vs Alpha observed distinctions
   - TAS implications

2. `VOYAGE_ALPHA_SAVE_TRACE_REPORT_20260816.md`
   - the five active independent Alpha observed sources
   - per-turn traces
   - concrete runtime evidence

3. `VOYAGE_WORLD_PACKAGE_MECHANISM_INVENTORY_20260816.md`
   - current Alpha/Beta default packs
   - authored-world structural inventories
   - what the package system can express

4. `VOYAGE_BEHAVIOR_MATRIX_20260816.json`
   - machine-readable mechanism-by-mechanism matrix
   - good input for automated review/Codex prompts

5. `VOYAGE_RESEARCH_SOURCE_MANIFEST_20260816.json`
   - exact source provenance
   - current default hashes
   - repo-local source paths and explicit exclusions
   - exclusions and limitations

6. `VOYAGE_OPEN_UNKNOWNS_20260816.md`
   - unresolved private-engine questions
   - what should remain explicitly Unknown

## Evidence labels

- Beta documented
- Beta default authored
- Alpha default authored
- Alpha observed
- Custom authored
- Inference
- Unknown

Do not collapse these labels.

## Current Wiki rule

`Beta documented` means documentation retrieved from the **live** `https://wiki.unofficial.voyage/` source at research or task time.

During this research pass, the live Wiki reported V35 **2.35.0** and Beta-build alignment. Future work must re-check the live Wiki before treating those details as current.

Do not rely on local/cached Wiki copies as current Voyage documentation.


## Current default rule

Use:

- `Default Alpha World Pack - 20260816.json`
- `Default Beta World Pack - 20260816.json`

They are byte-identical but retain separate provenance labels.

Do not use `Default World -20260722.json` for current behavior conclusions.

## Codex use

A future Codex task may cite this research pack to:

- update TAS design/reference docs;
- remove outdated Voyage assumptions;
- refine Runtime responsibility boundaries;
- create regression cases based on observed Voyage contracts.

The research pack itself does not authorize code changes, version changes, release work, or product-semantic decisions.

When a Codex task relies on an exact current TAS implementation fact, it must still inspect the live TAS repository. These Voyage documents are behavior reference, not TAS code authority.
