# Contributing to Crab Farm

Thanks for stopping by. Crab Farm is a fun little side project: a pixel farm that sits beside Claude Code and turns
its work into crabs doing chores. Nothing here is serious, so don't worry about getting things perfect. Ideas, fixes,
new routines, new art and new builds are all welcome.

## Ways to help

- **Suggest something.** Open an issue with an idea: a new thing for the crabs to do, a critter, a build, a bug you
  saw. A sentence is enough.
- **Fix a bug.** If something looks wrong on the farm, a screenshot and what Claude was doing at the time help a lot.
- **Add life.** The easiest place to start is [hooks/model/ambient.ts](hooks/model/ambient.ts): the idle routines
  (`tend`, `wander`, `tag`, `visit`, `dance` …) and the animals. A new routine is a new case in `idleActor` and a row
  in one of the weighted tables.
- **Add a build.** The ladder lives in [hooks/model/progress.ts](hooks/model/progress.ts) (`LADDER`). Builds past the
  first twelve need art first: see [scripts/build_art.py](scripts/build_art.py).

## Getting set up

You need [Claude Code](https://claude.com/claude-code) and Python 3 (for the art build check). Then:

```bash
git clone https://github.com/Adiezc/crab-farm.git
cd crab-farm
scripts/check.sh          # validation, tests, purity and promise checks, art check
claude --plugin-dir .     # try your changes in a real session
```

`scripts/check.sh` is what CI runs, so if it says `check: all good` you're in good shape.

## How the code fits together

- [hooks/register.tsx](hooks/register.tsx) is the wiring: Claude Code events in, farm events out.
- [hooks/model/world.ts](hooks/model/world.ts) is the one reducer: every event turns the farm's state into the next.
- [hooks/model/](hooks/model) holds the farm's rules (jobs, plan, coins, layout, idle life).
- [hooks/render/](hooks/render) draws it: SVG for the desktop app and VS Code, pixel cells for the terminal.

## A few house rules

These keep the farm light and kind. Please keep to them:

1. **Pure model and renderers.** Code in `hooks/model` and `hooks/render` never reads the clock or `Math.random`:
   time comes in as an argument, and chance comes from the seeded helpers in `rng.ts`. The check script enforces it.
2. **The promise.** No model calls, no tools for the model, no network, no sounds, no toasts. Crab Farm only watches
   and draws.
3. **No guilt.** Nothing withers, dies or is taken away. No streaks, no timers to come back for. Rewards are nice
   surprises, never something to lose.
4. **Tests for new behaviour.** Tests sit next to the code (`*.test.ts`). The idle routines must start and end at
   the crab's home and fill their slot exactly; [hooks/model/life.test.ts](hooks/model/life.test.ts) checks that for
   every routine.

## Sending a change

1. Fork the repo and make a branch.
2. Make your change and run `scripts/check.sh`.
3. Open a pull request saying what you changed and, if it's visual, add a screenshot.

That's it. Have fun with it.
