# PLAN: no active plan

Plan: none
Goal: -
Backlog: -
Out of scope: -
Stack: monorepo; active work in sketches/theatre: TypeScript 5.9, React 19, Vite 7, Theatre.js 0.7.2, pnpm
Verify command: pnpm -C sketches/theatre typecheck && pnpm -C sketches/theatre build
Constraints: no new npm dependencies without asking; sketches follow sketches/theatre/README.md (draw() deterministic via tools/random.ts, output Pt[][] in mm); shared helpers go in src/tools/
Commit per phase: yes

<!--
Header lines. Plan, Goal, Backlog and Out of scope belong to ONE plan: the
phase-planner sets them, /close-plan archives them and resets them to "none"/"-".
Stack, Verify command, Constraints and Commit per phase belong to the project
and survive every close-out.

Plan id: YYYY-MM-DD-<slug>. Phase commits are "<slug>/NN: <title>", review
fixes "<slug>/NN: fix review", decisions in STATE.md are tagged (<slug>/NN).

Phases are written by the phase-planner agent, one block per phase:

## Phase 01 — <short title>   [status: …]
Deliverable: <what exists when done>
Files: <paths likely created/changed>
Depends on: none
Done when: <Verify command> passes, and <objective check for this phase>
Notes: <decisions, pitfalls>
Review: -

Status values: pending | in-progress | done | blocked
The Review line is filled in by run-plan: PASS, or FAIL -> fixed -> PASS.
Only the run-plan orchestrator changes status tags. You can edit them by hand
(e.g. set a blocked phase back to pending after answering its question).
-->
