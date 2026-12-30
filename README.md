# TimeWeave

**[Live interactive demo](https://bsse23-060.github.io/timeweave/)** · [GitHub repository](https://github.com/bsse23-060/timeweave/)

A browser-native constraint programming lab for building small, conflict-free course timetables. Explore how local first-fit decisions differ from an exact branch-and-bound search.

![TimeWeave campus scenario](docs/campus.png)

## Try the lab

Run `npm start` (Node.js 20+) from the repository root and open [http://localhost:4178](http://localhost:4178). No build, API key, database, or runtime dependency is needed. For GitHub Pages, publish the repository root on the default branch.

- Pick Campus week, Greedy trap, or Impossible clash.
- Adjust room capacities, close or reopen multiple time slots independently (including imported closures), or lock a session to one of its available times.
- Run both solvers, toggle result calendars, and inspect assignments or rejection reasons.
- Set the exact search budget to one state to observe the distinction between an unknown outcome and a proven infeasible problem.
- **See the impact of a change.** In “Which sessions would move?”, pin a complete exact or greedy schedule. Close a slot or adjust a capacity, rerun, and inspect old → new time and room for every moved session. Download the change list as plain text. Unapplied edits and incomplete results never produce a change list; the baseline stays intact until you clear it, reset, import a valid problem, switch scenarios, or leave the page. This compares two feasible schedules; the solver does **not** optimize for the fewest moves.
- Export the current solved problem and both results as JSON. Unapplied edits label the old result and disable export until both solvers rerun; the export records the exact node budget as well as the problem and results.
- Import an exported JSON file or its problem object to solve a custom timetable with up to 15 sessions and eight rooms. Invalid files leave the current timetable intact; a newer constraint edit also cancels an older file read so it cannot replace the draft. The result inspector keeps keyboard focus when selecting a session. Saved results are ignored; both solvers recompute from the imported constraints. Files never leave the browser.

## Model

Each course has one session, a cohort, instructor, size, available slots and preferred slots. Each room has a capacity. The discrete week has 5 days × 4 independent times. Assign each course to exactly one room and slot.

Hard constraints: room capacity, allowed/open slot, exclusive room at a time, exclusive instructor at a time, exclusive cohort at a time. Soft objective: minimize one-point penalties for assignments outside preferred times. The solver returns only hard-conflict-free placements, including in incomplete results.

| Method | Implementation | Guarantees |
|---|---|---|
| Greedy | Sequential first-fit in declared course order, preferring lower penalty, then earlier slot, then room ID. | Fast, but can miss feasible timetables or find suboptimal ones. |
| Exact | Depth-first branch-and-bound, dynamic minimum-remaining-values variable ordering, forward checking, sum of independent remaining minimum penalties as an admissible bound. | Optimal if complete search or a zero-cost feasible solution; infeasible only after exhausting possibilities without a feasible assignment. |

A search node is an entered recursive state. A candidate check is a test against all assigned courses; neither is a wall-clock performance measure. The node cap is deterministic and limits states, not candidate checks. If exceeded, status is budget-incomplete or budget-feasible (incumbent, no optimality proof). The displayed partial schedule is simply the deepest visited branch, **not** an optimized maximum-cardinality schedule. Reasons counted in the inspector describe candidate rejection against the displayed partial/complete assignment; they may overlap and are not a minimal global infeasibility certificate.

### Reproducible baseline (default budgets)

| Scenario | Greedy placed | Exact placed | Exact status | Exact penalty | Exact states / checks |
|---|---:|---:|---|---:|---:|
| Campus week | 9/9 | 9/9 | optimal | 0 | 10 / 2280 |
| Greedy trap | 2/3 | 3/3 | optimal | 1 | 4 / 11 |
| Impossible clash | 2/3 | 1/3 (partial) | infeasible | — | 3 / 14 |

![Greedy trap](docs/greedy-trap.png)

## Verify

- `npm test` — automated tests: known optimum, greedy trap, infeasible clash, budget distinction, hard constraints, audit, plus 50 seeded tiny instances independently checked by exhaustive enumeration.
- Install Python Playwright: `python -m pip install playwright==1.62.0` then `python -m playwright install chromium`.
- Start the server and in another terminal run `python tests/smoke.py`. Use `PLAYWRIGHT_CHANNEL=chrome` (or `CHROMIUM_EXECUTABLE`) for an installed browser. Pass `--capture` to refresh screenshots.
- Browser smoke verified on desktop and 390px mobile: preset switching, actual agenda, greedy failure, infeasibility, budget exhaustion, inspector, lock/closure edits, download, import roundtrip and invalid-file recovery, no external requests or script errors.

## Architecture

- `src/solver.mjs`: pure deterministic model validation, domain construction, conflict detection, greedy/exact solving, explanations and independent audit.
- `app.mjs`: DOM view, separate draft and solved snapshots, JSON export.
- `index.html`, `style.css`: original calendar-inspired responsive visual system.
- `tests/`: executable algorithm and browser checks.
- `docs/`: genuine screenshots generated from the browser smoke tests.

## Limits and provenance

All people, rooms, and schedules are fictional. This is educational software, not a university-wide scheduling service. No multi-slot lengths, recurring sessions, linked curriculum groups, accessibility allocation, contractual workloads, room equipment, time-zone handling, or fairness objective. The exact problem is exponential and intentionally bounded; this demo restricts instances to at most 15 courses and eight rooms. The bounded search runs in a dedicated local browser worker; edits cancel the pending run and stale data cannot be exported. Production use still needs a more sophisticated solver, time budgets, and human review.

Calendar conventions are inspired by familiar week-view scheduling applications; design, code and synthetic datasets are original AI-assisted portfolio work. The project was generated and verified with OpenAI assistance; personal implementation contributions should be described accurately in applications or interviews.

### Professional background and interpretation
Google's [OR-Tools constraint optimization overview](https://developers.google.com/optimization/cp) and [CP-SAT status guide](https://developers.google.com/optimization/cp/cp_solver) explain feasibility, optimality and unknown outcomes in practical scheduling systems. This independent educational solver is not OR-Tools: it uses discrete assignment search, and its deterministic node budget is distinct from a solver time limit. The three-minute walkthrough demonstrates that a complete feasible result need not be optimal, a greedy partial result is not a proof of infeasibility, and an interrupted exact search must distinguish unknown from proven infeasibility.

QA boundary: local browser workers keep the page responsive during search. Cancelling, changing constraints or switching scenarios terminates the old worker, and late results cannot replace a newer draft. See [MDN Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API). The app does not transmit problem data externally.

The local server binds loopback and serves only the browser application assets, not Git metadata or arbitrary repository files.

**Schedule CSV:** export the displayed solver result as a spreadsheet-ready list of course, instructor, room, day, time, and solver status. The CSV button is enabled only for complete, audited, conflict-free assignments on the current solved draft; partial/unknown results remain available through the diagnostic JSON export. CSV text beginning with a spreadsheet formula prefix is neutralized.
