# Carve-out: `composer-sensemaking` — feed + initial-sensemaking plugins to their own repo

- **Date:** 2026-07-10
- **Status:** Design approved; ready for implementation plan.
- **Scope:** Extract `plugin-sensemaking` and `plugin-readwise` from the `dxos/dxos` monorepo
  into a single new repo, `composer-sensemaking`, that builds against a **stock** DXOS with none
  of the in-monorepo modifications. Carry forward all known-to-be-done work as resume-plans so the
  effort continues in the new repo.

## Goal & constraints

These two plugins are the **intake + initial triage** front-stage of a knowledge workbench — the
Readwise feed and the sensemaking Inbox/Pipeline/AI — not the whole Workbench vision. They should
live in their own repo as close to standalone community plugins as possible.

Hard constraints:

1. **Builds/tests against stock DXOS with zero dependence on my monorepo edits.** Audit already
   confirms my branch changed **no `@dxos/*` library package** — only additive plugin dirs plus
   host wiring (`composer-app` registration), monorepo bookkeeping (`tsconfig.all.json`,
   `release-please-config.json`), and the in-repo `visual-verification` skill. So the library-level
   carve is clean.
2. **As close to separate plugins as possible** — genuine external community-plugin model, not a
   fork that needs the monorepo.
3. **Cannot publish `@dxos/plugin-bookmarks`** (it is `private: true`; only 1 of the 29 required
   `@dxos/*` deps is unpublished). The DXOS team will be asked, in parallel, to make it public;
   until then it is the **sole** dep linked from a local stock checkout, while the other 28 come
   from published npm.

## Decisions

| Decision | Choice | Why |
| --- | --- | --- |
| Repo topology | **One repo**, both plugins as workspace packages | `plugin-readwise` hard-depends on `plugin-sensemaking`'s `Capture` type; a `workspace:*` link avoids cross-repo publish/versioning. |
| Repo name | **`composer-sensemaking`** | Names the substrate (the star); readwise is its feeder. |
| DXOS consumption (dev/build) | **Published npm at released `0.10.0`** for all deps + **local link for only `@dxos/plugin-bookmarks`** | Verified on registry.npmjs.org: 34 of 35 `@dxos/*` deps are on npm at `0.10.0` (matches this monorepo); only private `plugin-bookmarks` is absent. `-main.<sha>` builds lag at 0.9.1 — do not use them. Flip to fully-published = drop the one override once bookmarks is public. |
| Local DXOS source | **Fresh clone at `origin/main` HEAD (= 0.10.0)** (`~/sandbox/dxos-stock`, `pnpm install`ed) | Sole purpose: supply `plugin-bookmarks` at the matching version. Zero risk of worktree edits. |
| Published-plugin model | **`composerPlugin` external bundle** per plugin | Host `@dxos/*` externalized; every `@dxos/plugin-*` bundled (safe — see below). Enables `devPluginUrl` load + `dx registry publish`. |
| Monorepo retirement | **Included** — final phase removes the plugins from the monorepo | After the external repo builds/tests/loads green, remove the two plugin dirs, revert host wiring + monorepo bookkeeping, and move the carried docs + skill out. |

## Precedent (do not reinvent)

- **`~/sandbox/plugin-bramble`** — the prior carve-out. Mirror its scaffold: single `src/` tree per
  plugin, `#`-subpath `imports`, `composerPlugin` `vite.config.ts`, `PLUGIN.mdl` + `CONCEPTS.md` +
  `docs/`, `.github` CI, `tsconfig`/`vitest`/`playwright`, `README`. Bramble pins `@dxos/*` to
  published `main`-dist-tag SHA builds (`0.8.4-main.<sha>`) — the target end-state once
  `plugin-bookmarks` is public.
- **`packages/plugins/plugin-readwise/EXTRACTION.md`** — an already-authored, source-verified
  runbook for extracting readwise. Its findings are load-bearing for this design and must be
  carried into the repo.

## Architecture

### Repo layout

```
composer-sensemaking/
  packages/
    plugin-sensemaking/     # substrate: Capture, triage, Pipeline, AI triage
      src/  PLUGIN.mdl  vite.config.ts  dx.config.ts  tsconfig.json  package.json
    plugin-readwise/        # feeder: syncs Readwise highlights → Captures (workspace:* → sensemaking)
      src/  PLUGIN.mdl  vite.config.ts  dx.config.ts  tsconfig.json  package.json
  docs/                     # carried-forward specs + mockup + EXTRACTION runbook
  ROADMAP.md                # consolidated known-to-be-done (see below)
  README.md                 # build / dev (devPluginUrl) / publish, from EXTRACTION.md §2–5
  pnpm-workspace.yaml       # packages/* ; pnpm.overrides → local DXOS checkout
  package.json  tsconfig.json  vitest.workspace.ts  .github/  LICENSE
```

### Dependency model

- The published `@dxos/*` deps are pinned to released **`0.10.0`** (matches this monorepo; verified
  present on registry.npmjs.org). Not a `-main.<sha>` build — those lag at 0.9.1.
- **`@dxos/plugin-bookmarks` is the sole override**: a root **`pnpm.overrides`** entry maps it to
  `link:` the sibling stock DXOS checkout's `packages/plugins/plugin-bookmarks`. The checkout is at
  the **same SHA** as the pinned published deps and is itself `pnpm install`ed, so the linked package
  resolves its own `@dxos/*` deps at the matching versions (no skew). Flip-to-fully-published later =
  delete this one override.
- `@dxos/plugin-sensemaking` inside readwise stays `workspace:*`.
- `@dxos/plugin-client` moves to **`devDependencies`** in readwise (test-only, per EXTRACTION.md §1).
- `@dxos/assistant-toolkit` is a **runtime** dep of sensemaking (added for `Chat.CompanionTo` in the
  triage-persistence fix).

### Build / dev / publish model (from EXTRACTION.md)

- **`composerPlugin({ entry, meta })`** from `@dxos/app-framework/vite-plugin` produces the standalone
  bundle. It **externalizes** the host-provided `@dxos/*` set (`DEFAULT_PACKAGES`) and **bundles**
  everything else — including every `@dxos/plugin-*` — into `dist/index.mjs`.
- **Bundling duplicate ECHO types is safe**: ECHO resolves type identity by **typename string**, not
  class identity (`isInstanceOf`/`Filter.type()` compare `DXN.getName(...)`), and
  Capability/Operation register by string `identifier`/`meta.key`. So a bundled copy of `Bookmark`,
  `SyncBinding`, `SpaceCapabilities`, `plugin-assistant`, `plugin-kanban`, etc. interoperates with
  the host's copies. The only residual risk is **version skew** (pin close to the host SDK version).
- **Entry is the direct `*Plugin.tsx`** (browser variant), not the `#plugin` lazy wrapper — an
  external bundle has no host chunk to lazy-load into.
- **`vite.config.ts` must set `resolve: { conditions: ['source', …] }`** so `#`-subpath imports
  resolve to `src/**` (a real `composerPlugin` gap; flag upstream, do not fix here).
- **Dev load**: `vite` dev server (serves `manifest.json`) + a running Composer's Settings → Plugins
  → Plugin Registry `devPluginUrl`. **Publish**: `dx registry publish` (ATProto-based).
- A **per-plugin host-availability audit** (the EXTRACTION.md §1 table) must be produced for
  `plugin-sensemaking` too — it has more `@dxos/plugin-*` deps (assistant, kanban, routine,
  attention, graph, space, client) plus `@dxos/assistant-toolkit`; confirm each is either
  host-externalized or safe-to-bundle.

## What carries forward (resume-plans)

Into the new repo:

- **Both `PLUGIN.mdl`** operational specs (incl. their deferred `req` blocks).
- **Workbench design material** → `docs/`: `2026-07-06-workbench-concept.md`,
  `2026-07-06-workbench-mockup.html`, `2026-07-07-workbench-backlog.md`, and the three increment
  design docs + plans (Inc-1, 2b-pipeline, 2c-ai).
- **`EXTRACTION.md`** → repo build/extraction docs.
- **`.agents/skills/visual-verification`** (+ its `workbench-inbox` computed-style mapping) → the new
  repo's tooling, for verifying Inbox visual work.
- A new root **`ROADMAP.md`** consolidating the known-to-be-done:
  - **Backlog features** (from the workbench backlog, minus items shipped in 2b/2c):
    Inbox **filter** (with-note / by-source multi-select / with-results / no-results);
    **single-document Inbox view** (click a Source → its captures, Inbox-style);
    **second origin link** (open the whole doc in Readwise Reader);
    **B-1 foot-row polish** (tag chips share the `+ result` row) — verify with `visual-verification`.
  - **Deferred AI depth** (2c): **triage learning loop** (`F-7.6`); **cluster-mate binding** (`F-7.7`).
  - **Test debt**: record the memoized-LLM fixture (`triage-skill.node.test.ts`, `it.effect.skip`) —
    now recordable directly against Anthropic (no 1Password creds needed), then flip `.skip` off.
  - **Upstream flags** (in code as `TODO(dxos)` / here): elevate the transient-companion-chat
    persistence into plugin-assistant's pending-prompt auto-fire (drops the `ChatCompanion.handleSubmit`
    duplication); default `composerPlugin`'s `resolve.conditions` to include `'source'`.
  - **Migration task**: once `@dxos/plugin-bookmarks` is published, flip `pnpm.overrides` → published
    npm ranges (bramble model) and re-verify.

## Verification plan

1. `pnpm install` resolves the 28 `@dxos/*` from npm + `plugin-bookmarks` from the linked stock
   clone; `pnpm -r build` green (proves no dependence on monorepo edits).
2. `pnpm -r test` green (existing suites move over intact: 21 sensemaking + readwise's ~20).
3. `pnpm --filter plugin-readwise build` and `--filter plugin-sensemaking build` each emit a valid
   `composerPlugin` bundle (`dist/index.mjs` + `dist/manifest.json`, correct `key`).
4. Manual: `devPluginUrl` load of each bundle into a running Composer — schema activates, Readwise
   sync works, `✦ AI triage` works (the full flow just fixed).

## Phases (writing-plans will detail)

1. Scaffold `composer-sensemaking` (workspace, tsconfig, CI, README) + fresh stock DXOS clone + pnpm
   overrides.
2. Move `plugin-sensemaking` in; make it build/test standalone; produce its host-availability audit +
   `vite.config.ts`/`dx.config.ts`.
3. Move `plugin-readwise` in (workspace-linked to sensemaking); apply EXTRACTION.md; build/test.
4. Carry forward docs + author `ROADMAP.md`.
5. Verify (build/test/bundle/devPluginUrl).
6. Retire from the monorepo: remove `packages/plugins/plugin-sensemaking` + `plugin-readwise`;
   revert the `composer-app` registration (`plugin-defs.tsx`, `package.json`, `tsconfig.json`),
   `tsconfig.all.json`, and `release-please-config.json` additions; and remove the carried
   `docs/superpowers/*` workbench docs + `.agents/skills/visual-verification` (now homed in the new
   repo). Land as its own commit once the external repo is proven green.

## Out of scope

- Publishing `@dxos/plugin-bookmarks` (DXOS-side release action; tracked as a migration task).
- Any change to shared `@dxos/*` infrastructure (the two upstream flags are documented, not fixed).
- The broader "knowledge workbench" vision beyond intake + initial triage.
