# Runtime Task Contract

> Active contract for Runtime v2. The former long-form planner proposal is preserved at `docs/archive/TASK_GENERATION_SPEC_20260822.md`.

## Scope

The runtime represents authored story goals and free-play outcomes as structured state. A task contract covers the data needed to offer, accept, progress, complete, fail, decline, save, reload and project a Quest. It does not require a hidden planner stack or an objective graph.

## Story and free play

- Story Start compiles world/story input into `StoryStartIR`, then deterministic StateOps create the opening actors, location, party, quests and other authored state.
- Free-play turns build bounded context, assess the player intent, resolve authoritative consequences, generate a `NarrativeEvent`, validate the draft against the fixed resolution, and commit through the Reducer.
- `NarrativeEvent` is a player-facing description of an already resolved event. It may carry narrative text, choices and structured references, while permanent state remains in StateOps.
- Reducer output is the canonical commit result. Settlement and UI projections consume the Reducer’s actual `appliedOps` and current Session.

## Quest shape

A Quest instance contains its stable `id`, optional `templateId`, `title`, lifecycle `status`, optional `mainObjective`, authored `steps`, optional tracking state, `rewardApplied`, source metadata and optional data. A step has a stable `id`, `title` and lifecycle status.

- Authored steps are optional. An empty `steps` array is valid.
- A non-empty `mainObjective` is a Quest-level actionable objective and remains on the Quest instance as canonical data.
- A Quest with explicit steps accepts with the first authored step active and preserves existing sequential behavior.
- A Quest with zero steps and a non-empty `mainObjective` accepts with no `currentStepId`; its authored `completionCondition` remains separate from the Quest-level overall objective and both may be projected as objective rows.
- A Quest with zero steps and no actionable objective fails closed with a precise diagnostic. It is never given a synthetic step.

## Commands and progression

The lifecycle command boundary is `executeQuestCommand`, backed by `planQuestCommand` and the Reducer. Accept, progress and explicit-step completion use authored step identity and ordering. Decline, fail and abandon are terminal lifecycle transitions. Track/untrack changes only the active-objective shortcut and leaves Quest/step status unchanged.

Formal progression uses the existing terminal progression seam (`planQuestTerminalProgression`) with exact Quest identity and formal evidence. It may complete a zero-step Quest without inventing a completed step. The Reducer applies `status: completed`, validates any reward operations, and makes the reward idempotent through `rewardApplied`. Replaying the same committed result leaves gameplay state and reward count unchanged.

## Projection and persistence

`questProjection` exposes the current status and objective. Journal projection preserves every visible objective row and its own lifecycle status: completing one step dims and strikes only that row while the Quest remains active. For a zero-step Quest, the authored completion condition and Quest-level `mainObjective` remain distinct presentation rows. Tracked active cards use the active accent; untracked active Quests project as accepted and neutral while retaining abandon/set-active controls. After an offer resolves, its historical settlement keeps an explicit lifecycle-event label plus the Quest title and never exposes stale actions.

Session v2 normalization and the runtime schema preserve `mainObjective`, empty step arrays, tracking state, stable Quest identity and optional metadata across save/reload. Legacy v1 normalization may retain its compatibility mapping; it does not define fresh Session v2 behavior.

## Invariants

Resolver/fixed-resolution authority, StateOps, Reducer commit, Settlement `appliedOps`, exact references, deterministic movement, effective resource maxima, compound candidate resolution and Retry no-reexecution remain active boundaries. Narrative validation may reject prose that contradicts structured forbidden outcomes or fixed resolution.
