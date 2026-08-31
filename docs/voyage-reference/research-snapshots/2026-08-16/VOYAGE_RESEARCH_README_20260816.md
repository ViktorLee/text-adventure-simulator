# Voyage Reverse-Engineering Evidence Package

**Research snapshot:** 2026-08-16

This dated package records the available Voyage behavior evidence, source provenance, bounded inferences, and unresolved questions. It describes the source corpus; it does not define product semantics or implementation policy.

## Evidence taxonomy

Every claim in the seven records uses one of these labels:

- **Observed** — directly present in an Alpha save, trace, or repository-local raw source.
- **Documented** — stated by the live Wiki or present in an authored/default world package.
- **Inference** — a bounded synthesis supported by the recorded evidence.
- **Unknown** — not established by the available evidence.

Source identity, source type, version, date, locator, hash, and availability remain in the manifest and record-specific source indexes. Authored package content describes an authoring surface; it does not by itself establish private engine behavior.

## Source and freshness boundaries

The live Wiki observation in this snapshot was V35 **2.35.0** on 2026-08-16. Claims that may have changed require re-checking the current Wiki/API. A later documented source does not silently rewrite version-scoped Alpha observations.

The raw files under [world-packages](../../world-packages/README.md), [archived-world-packages](../../archived-world-packages/README.md), and [save-references](../../save-references/README.md) are repository evidence; their JSON payloads remain unchanged by the directory split. Historical mounted paths and upload identifiers are locators only; the manifest's source identity, date, hash, and availability are the durable trace.

## Seven records

1. [Source manifest](./VOYAGE_RESEARCH_SOURCE_MANIFEST_20260816.json) — source identity, provenance, admissibility, freshness, and limitations.
2. [Behavior reference](./VOYAGE_BEHAVIOR_REFERENCE_20260816.md) — evidence-labeled behavior synthesis with bounded confidence and limits.
3. [Behavior matrix](./VOYAGE_BEHAVIOR_MATRIX_20260816.json) — machine-readable mechanism rows and evidence references.
4. [Open unknowns](./VOYAGE_OPEN_UNKNOWNS_20260816.md) — unresolved questions, current evidence, and evidence needed to resolve them.
5. [World package mechanism inventory](./VOYAGE_WORLD_PACKAGE_MECHANISM_INVENTORY_20260816.md) — authored source families, shapes, variation, and limits.
6. [Alpha save trace report](./VOYAGE_ALPHA_SAVE_TRACE_REPORT_20260816.md) — temporal observations across the supplied saves.
7. [This README](./VOYAGE_RESEARCH_README_20260816.md) — package boundary and reading route.

## Reading route

Use the manifest to establish admissibility and source provenance first. Use the behavior reference for synthesis, the matrix for row-level lookup, the unknowns register for unresolved claims, the mechanism inventory for package-shape comparisons, and the Alpha trace report for temporal evidence.

The dated package is discoverable from the [Voyage reference index](../../README.md). Current TAS authority remains routed through the current TAS documentation tree; these records remain reverse-engineering evidence.
