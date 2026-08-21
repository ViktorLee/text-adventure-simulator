# Known-failure harness retirement

> Historical record, 2026-08-22. The active test suite and live call chains are authoritative.

The Runtime v2 red-baseline manifest had zero active scenarios and recorded five retired scenario IDs: `potion-use`, `bark-opening`, `chinese-narrative`, `npc-departure` and `custom-archetype`. Its retirement marker was `14-final-migration-and-release-gate`; the last structural sentinel was `custom-archetype`, replaced by the Session v2 and migration behavior tests.

The executable harness was consumed only by its two tests and the retired manifest. The release builder carried a stale developer allowlist entry for the harness directory; that entry was removed while player/developer packaging policy stayed otherwise unchanged. Focused runtime, opening, narrative, actor, migration and release tests remain the regression signal for those behaviors.
