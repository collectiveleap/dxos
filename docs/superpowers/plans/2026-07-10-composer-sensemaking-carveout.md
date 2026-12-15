# composer-sensemaking Carve-out Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract `plugin-sensemaking` + `plugin-readwise` from the `dxos/dxos` monorepo into a standalone repo `composer-sensemaking` that builds/tests/loads against a stock DXOS, then retire them from the monorepo.

**Architecture:** One pnpm-workspace repo with two packages. The 28 published `@dxos/*` deps come from npm pinned to one `main`-dist-tag SHA; the single unpublished dep `@dxos/plugin-bookmarks` is `link:`-overridden to a fresh stock DXOS clone at that same SHA. Each plugin also ships a `composerPlugin` (from `@dxos/app-framework/vite-plugin`) external-bundle build for `devPluginUrl` load / `dx registry publish`.

**Tech Stack:** pnpm workspaces, Vite + `@dxos/app-framework/vite-plugin` (`composerPlugin`), Vitest, TypeScript, Effect-TS, DXOS ECHO/app-framework.

## Global Constraints

- Repo name: **`composer-sensemaking`**; path **`~/sandbox/composer-sensemaking`**. Packages under `packages/`.
- The **34 published** `@dxos/*` deps are pinned to released **`0.10.0`** (matches this monorepo; verified present on registry.npmjs.org). Not a `-main.<sha>` build — those lag at 0.9.1.
- **`@dxos/plugin-bookmarks` is the ONLY unpublished dep and the ONLY `pnpm.overrides` entry** → `link:` the stock clone's dir. Never add other overrides.
- Stock DXOS clone at **`~/sandbox/dxos-stock`**, checked out at **`origin/main` HEAD (= 0.10.0)**, and `pnpm install`ed — its sole purpose is to supply `@dxos/plugin-bookmarks` for the link.
- `plugin-readwise` → `plugin-sensemaking` dependency stays **`workspace:*`**.
- Each package keeps **`"private": true`** (published via `dx registry publish`, not npm).
- Plugin entry for the external bundle is the direct **`*Plugin.tsx`**, not `#plugin`. Every `vite.config.ts` sets **`resolve: { conditions: ['source', 'module', 'browser', 'development', 'production', 'import'] }`**.
- No edits to any `@dxos/*` library source. No `as any`/`as unknown`/widening casts. Commits authored **Steve Sanderson <296+Steve@users.noreply.github.com>** + `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`.
- Templates to copy verbatim: `~/sandbox/plugin-bramble/{vite.config.ts,tsconfig.json,.github,README.md}`; `packages/plugins/plugin-readwise/EXTRACTION.md` §2 (vite.config) and §5 (dx.config).
- Do NOT run Task 7 (monorepo retirement) until Task 6 verification is fully green.

---

### Task 1: Fresh stock DXOS clone at the pinned SHA

**Files:**
- Create: `~/sandbox/dxos-stock/` (git clone)
- Create: `~/sandbox/composer-sensemaking/.dxos-sha` (records the chosen version + SHA for later tasks)

**Interfaces:**
- Produces: the pinned version `0.10.0` (released; matches this monorepo) used by Tasks 2–4 for dep versions, and the bookmarks link path `~/sandbox/dxos-stock/packages/plugins/plugin-bookmarks`.

- [ ] **Step 1: Confirm `0.10.0` resolves on npm for all deps**

The pinned version is **`0.10.0`** (released, under the `latest` tag — NOT a `-main.<sha>` build, which lags at 0.9.1). Verify a spread of deps — including ones that lack a `main` tag — resolve at `0.10.0`:
```bash
for p in app-framework echo plugin-assistant assistant-toolkit plugin-kanban plugin-routine \
         plugin-space plugin-connector plugin-testing functions-runtime echo-client app-graph types; do
  node -e "fetch('https://registry.npmjs.org/@dxos%2f'+process.argv[1]+'/0.10.0').then(r=>console.log(process.argv[1], r.status))" "$p";
done
```
Expected: every line prints `200`. (Direct registry check — `npm view` rate-limits under rapid calls.) Only `@dxos/plugin-bookmarks` is absent — it is linked in Step 3.

- [ ] **Step 2: Clone stock DXOS at `origin/main` HEAD (= 0.10.0)**

Run:
```bash
git clone https://github.com/dxos/dxos.git ~/sandbox/dxos-stock
cd ~/sandbox/dxos-stock && git log --oneline -1
node -e "console.log('version:', require('./packages/sdk/app-framework/package.json').version)"
```
Expected: HEAD on `main`; version prints `0.10.0` (matching the pinned npm version). (Use the `collectiveleap/dxos` remote if that is where the plugins' host is cut.)

- [ ] **Step 3: Install the bookmarks subtree in the stock clone (so the link resolves its deps)**

A full monorepo install is unnecessary — the linked `plugin-bookmarks` declares its own deps as
`workspace:*`, so install only it and its dependency subtree:
```bash
cd ~/sandbox/dxos-stock && CI=true HUSKY=0 pnpm install --filter "@dxos/plugin-bookmarks..."
ls packages/plugins/plugin-bookmarks/src/index.ts
```
Expected: a scoped install completes (far lighter than the full monorepo); bookmarks `src/index.ts`
exists (the `link:` target). If the filtered install errors on workspace-protocol resolution, fall
back to a full `CI=true HUSKY=0 pnpm install`.

- [ ] **Step 4: Record the pin for later tasks**

Run:
```bash
mkdir -p ~/sandbox/composer-sensemaking
printf 'DXOS_VER=0.10.0\nSTOCK_HEAD=%s\n' "$(git -C ~/sandbox/dxos-stock rev-parse --short HEAD)" > ~/sandbox/composer-sensemaking/.dxos-sha
cat ~/sandbox/composer-sensemaking/.dxos-sha
```
Expected: prints `DXOS_VER=0.10.0` and the stock clone's HEAD SHA. (This file is git-ignored in Task 2.)

---

### Task 2: Scaffold the `composer-sensemaking` workspace

**Files:**
- Create: `~/sandbox/composer-sensemaking/{package.json,pnpm-workspace.yaml,tsconfig.json,.gitignore,LICENSE,README.md,.github/workflows/check.yml}`
- Create: `~/sandbox/composer-sensemaking/vitest.workspace.ts`

**Interfaces:**
- Produces: a workspace where `packages/*` are members; root `pnpm.overrides."@dxos/plugin-bookmarks"` → the stock clone; a `check` CI job. Consumed by Tasks 3–6.

- [ ] **Step 1: git init + `.gitignore`**

Run: `cd ~/sandbox/composer-sensemaking && git init -q`

Create `.gitignore`:
```
node_modules
dist
.dxos-sha
*.tsbuildinfo
```

- [ ] **Step 2: `pnpm-workspace.yaml`**

Create:
```yaml
packages:
  - 'packages/*'
```

- [ ] **Step 3: Root `package.json` with the single bookmarks override**

Create (replace `<DXOS_VER>` with the value from `.dxos-sha`; `<STOCK>` = `../dxos-stock` relative to the repo root):
```json
{
  "name": "composer-sensemaking",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "pnpm -r build",
    "test": "pnpm -r test",
    "lint": "pnpm -r lint"
  },
  "pnpm": {
    "overrides": {
      "@dxos/plugin-bookmarks": "link:../dxos-stock/packages/plugins/plugin-bookmarks"
    }
  },
  "devDependencies": {
    "typescript": "catalog:",
    "vite": "catalog:",
    "vitest": "catalog:"
  }
}
```
Note: if the repo has no pnpm catalog, replace each `"catalog:"` with the concrete versions used by `~/sandbox/plugin-bramble/package.json`.

- [ ] **Step 4: Copy `tsconfig.json`, `README.md` skeleton, `.github/workflows/check.yml`, `LICENSE` from bramble**

Run:
```bash
cp ~/sandbox/plugin-bramble/tsconfig.json .
cp ~/sandbox/plugin-bramble/LICENSE .
cp -r ~/sandbox/plugin-bramble/.github .
```
Then edit `.github/workflows/check.yml` so its job runs `pnpm install`, `pnpm -r build`, `pnpm -r test` at the workspace root (bramble's is single-package — adjust the working paths). Write a short `README.md` stub titled `# composer-sensemaking` (fleshed out in Task 5).

- [ ] **Step 5: `vitest.workspace.ts`**

Create:
```ts
export default ['packages/*/vitest.config.ts'];
```

- [ ] **Step 6: Verify the empty workspace installs**

Run:
```bash
cd ~/sandbox/composer-sensemaking && CI=true pnpm install
```
Expected: install succeeds with 0 workspace packages built (no `packages/*` yet) and the `@dxos/plugin-bookmarks` override registered (grep the lockfile: `grep -A1 'plugin-bookmarks' pnpm-lock.yaml` shows the `link:` target).

- [ ] **Step 7: Commit**

```bash
git add -A && git commit -m "chore: scaffold composer-sensemaking workspace"
```

---

### Task 3: Move `plugin-sensemaking` and make it build/test standalone

**Files:**
- Create: `packages/plugin-sensemaking/**` (copied from monorepo `packages/plugins/plugin-sensemaking/**`, minus `dist/`, `moon.yml`, `test.log`)
- Create: `packages/plugin-sensemaking/vite.config.ts`, `packages/plugin-sensemaking/HOST-AUDIT.md`
- Modify: `packages/plugin-sensemaking/package.json` (dep rewrite), `packages/plugin-sensemaking/tsconfig.json`

**Interfaces:**
- Consumes: `DXOS_VER` (Task 1); workspace overrides (Task 2).
- Produces: `@dxos/plugin-sensemaking` resolvable as `workspace:*` by Task 4; a green build + test suite (21 pass / 1 skip).

- [ ] **Step 1: Copy the plugin source**

Run (from the monorepo worktree root `MONO=/Users/san/sandbox/dxos/.claude/worktrees/friendly-hawking-a5a2b3`):
```bash
mkdir -p ~/sandbox/composer-sensemaking/packages/plugin-sensemaking
rsync -a --exclude dist --exclude moon.yml --exclude test.log --exclude '*.tsbuildinfo' \
  "$MONO/packages/plugins/plugin-sensemaking/" ~/sandbox/composer-sensemaking/packages/plugin-sensemaking/
```
Expected: `src/`, `package.json`, `PLUGIN.mdl`, `dx.config.ts`, `tsconfig.json`, `vitest.config.ts` present.

- [ ] **Step 2: Rewrite `@dxos/*` deps npm-ward**

In `packages/plugin-sensemaking/package.json`, replace every `@dxos/* : "workspace:*"` in `dependencies`/`devDependencies` with `"0.10.0"` — EXCEPT keep none as workspace (sensemaking depends on no sibling package). Leave `"@effect-atom/atom-react"`/`"effect"` as-is. Keep `"private": true`. Verify no `workspace:*` remains:
```bash
grep -n "workspace:\*" packages/plugin-sensemaking/package.json || echo "clean"
```
Expected: `clean`.

- [ ] **Step 3: Add the `composerPlugin` `vite.config.ts`**

Create `packages/plugin-sensemaking/vite.config.ts`:
```ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import wasm from 'vite-plugin-wasm';

import { composerPlugin } from '@dxos/app-framework/vite-plugin';

export default defineConfig({
  resolve: {
    conditions: ['source', 'module', 'browser', 'development', 'production', 'import'],
  },
  plugins: [wasm(), composerPlugin({ entry: 'src/SensemakingPlugin.tsx' }), react()],
});
```
Add `@vitejs/plugin-react` and `vite-plugin-wasm` to `devDependencies` (versions from bramble's package.json). Confirm `dx.config.ts` has a `publish: { buildCommand: 'vite build', outputDirectory: 'dist' }` block (add it, matching EXTRACTION.md §5, if absent).

- [ ] **Step 4: Point `tsconfig.json` at a standalone base**

Replace any `extends` pointing at monorepo-relative paths with the repo-local `../../tsconfig.json`. Remove monorepo `references`. Verify it no longer references paths outside the repo:
```bash
grep -nE "\.\./\.\./\.\./|packages/" packages/plugin-sensemaking/tsconfig.json || echo "clean"
```
Expected: `clean` (only `../../tsconfig.json` remains).

- [ ] **Step 5: Install + typecheck-build**

Run:
```bash
cd ~/sandbox/composer-sensemaking && CI=true pnpm install
pnpm --filter @dxos/plugin-sensemaking exec tsc --noEmit
```
Expected: install resolves all `@dxos/*` (28 from npm, `plugin-bookmarks` — not a sensemaking dep — irrelevant here); `tsc` reports 0 errors. Fix any resolution error by confirming the dep exists at `DXOS_VER` (Task 1 Step 1).

- [ ] **Step 6: Run the test suite**

Run: `pnpm --filter @dxos/plugin-sensemaking test`
Expected: **21 passed, 1 skipped** (the `triage-skill.node.test.ts` memoized fixture stays skipped here).

- [ ] **Step 7: Build the external bundle**

Run: `pnpm --filter @dxos/plugin-sensemaking exec vite build`
Expected: `dist/index.mjs` + `dist/manifest.json` emitted; `manifest.json` `"key": "org.dxos.plugin.sensemaking"`.

- [ ] **Step 8: Write the host-availability audit**

Create `packages/plugin-sensemaking/HOST-AUDIT.md` modelled on readwise's `EXTRACTION.md` §1: one table row per `@dxos/*` runtime import, marking host-provided (externalized) vs bundled. Confirm every `@dxos/plugin-*` (assistant, kanban, routine, attention, graph, space, client) and `@dxos/assistant-toolkit` is either in `DEFAULT_PACKAGES` (check `~/sandbox/dxos-stock/packages/sdk/app-framework/src/vite-plugin/packages.ts`) or safe-to-bundle (typename-based identity per EXTRACTION.md §1 risk analysis).

- [ ] **Step 9: Commit**

```bash
git add -A && git commit -m "feat: add plugin-sensemaking as a standalone package"
```

---

### Task 4: Move `plugin-readwise` (workspace-linked to sensemaking)

**Files:**
- Create: `packages/plugin-readwise/**` (copied, minus `dist/`, `moon.yml`, `test.log`)
- Modify: `packages/plugin-readwise/package.json` (dep rewrite; `plugin-client`→devDep; sensemaking→workspace)
- Reuse: `packages/plugin-readwise/vite.config.ts`, `dx.config.ts` (already authored in-repo per EXTRACTION.md)

**Interfaces:**
- Consumes: `@dxos/plugin-sensemaking` (`workspace:*`, Task 3); `@dxos/plugin-bookmarks` (override, Task 2); `DXOS_VER`.
- Produces: a green readwise build + test suite (~20 pass) and a valid `org.dxos.plugin.readwise` bundle.

- [ ] **Step 1: Copy the plugin source**

Run:
```bash
mkdir -p ~/sandbox/composer-sensemaking/packages/plugin-readwise
rsync -a --exclude dist --exclude moon.yml --exclude test.log --exclude '*.tsbuildinfo' \
  "$MONO/packages/plugins/plugin-readwise/" ~/sandbox/composer-sensemaking/packages/plugin-readwise/
```
Expected: `src/`, `package.json`, `PLUGIN.mdl`, `EXTRACTION.md`, `dx.config.ts`, `vite.config.ts` (if already present) present.

- [ ] **Step 2: Rewrite deps per EXTRACTION.md §4.2**

In `packages/plugin-readwise/package.json`:
- Every `@dxos/* : "workspace:*"` → `"0.10.0"`, EXCEPT `"@dxos/plugin-sensemaking": "workspace:*"` (keep) and `"@dxos/plugin-bookmarks": "0.10.0"` (kept as a version — the root override redirects it to the link).
- Move `"@dxos/plugin-client"` from `dependencies` to `devDependencies` (test-only, EXTRACTION.md §1).
Verify:
```bash
grep -n "workspace:\*" packages/plugin-readwise/package.json
# expect ONLY the @dxos/plugin-sensemaking line
```

- [ ] **Step 3: Ensure `vite.config.ts` matches EXTRACTION.md §2**

If absent, create `packages/plugin-readwise/vite.config.ts`:
```ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import wasm from 'vite-plugin-wasm';

import { composerPlugin } from '@dxos/app-framework/vite-plugin';

export default defineConfig({
  resolve: {
    conditions: ['source', 'module', 'browser', 'development', 'production', 'import'],
  },
  plugins: [wasm(), composerPlugin({ entry: 'src/ReadwisePlugin.tsx' }), react()],
});
```
Add `@vitejs/plugin-react`, `vite-plugin-wasm` to `devDependencies` if missing. Fix `tsconfig.json` `extends`/`references` as in Task 3 Step 4.

- [ ] **Step 4: Install + typecheck-build**

Run:
```bash
cd ~/sandbox/composer-sensemaking && CI=true pnpm install
pnpm --filter @dxos/plugin-readwise exec tsc --noEmit
```
Expected: install links `@dxos/plugin-sensemaking` (workspace) + `@dxos/plugin-bookmarks` (stock link) + 28 npm deps; `tsc` 0 errors. If `Bookmark` fails to resolve, confirm the override lockfile entry (Task 2 Step 6) and that the stock clone is installed (Task 1 Step 3).

- [ ] **Step 5: Run the test suite**

Run: `pnpm --filter @dxos/plugin-readwise test`
Expected: readwise's suite green (~20 tests, per EXTRACTION.md verification).

- [ ] **Step 6: Build the external bundle**

Run: `pnpm --filter @dxos/plugin-readwise exec vite build`
Expected: `dist/index.mjs` + `dist/manifest.json`; `"key": "org.dxos.plugin.readwise"`; `manifest.json` lists the bundled `@dxos/plugin-bookmarks`.

- [ ] **Step 7: Commit**

```bash
git add -A && git commit -m "feat: add plugin-readwise as a standalone package"
```

---

### Task 5: Carry forward docs + author ROADMAP.md

**Files:**
- Create: `~/sandbox/composer-sensemaking/docs/**` (copied workbench specs/plans/mockup + this carve-out spec)
- Create: `~/sandbox/composer-sensemaking/.agents/skills/visual-verification/**` (copied)
- Create: `~/sandbox/composer-sensemaking/ROADMAP.md`
- Modify: `~/sandbox/composer-sensemaking/README.md` (build/dev/publish, from EXTRACTION.md §2–5)

**Interfaces:**
- Produces: the resume-plan surface a future session reads to continue work.

- [ ] **Step 1: Copy the workbench design material**

Run:
```bash
cd ~/sandbox/composer-sensemaking && mkdir -p docs
for f in 2026-07-06-workbench-concept.md 2026-07-06-workbench-mockup.html \
         2026-07-07-workbench-backlog.md 2026-07-06-sensemaking-increment-1-design.md \
         2026-07-07-sensemaking-increment-2b-pipeline-design.md \
         2026-07-08-sensemaking-increment-2c-ai-design.md \
         2026-07-10-composer-sensemaking-carveout-design.md; do
  cp "$MONO/docs/superpowers/specs/$f" docs/;
done
mkdir -p docs/plans
for f in 2026-07-06-sensemaking-increment-1.md 2026-07-07-sensemaking-increment-2b-pipeline.md \
         2026-07-08-sensemaking-increment-2c-ai.md 2026-07-10-composer-sensemaking-carveout.md; do
  cp "$MONO/docs/superpowers/plans/$f" docs/plans/;
done
```
Expected: `docs/` holds the 7 specs + 4 plans (incl. this carve-out plan) + mockup. The carve-out
spec + plan are committed HERE (Task 5 Step 5), never to the monorepo.

- [ ] **Step 2: Copy the visual-verification skill**

Run:
```bash
mkdir -p ~/sandbox/composer-sensemaking/.agents/skills
cp -r "$MONO/.agents/skills/visual-verification" ~/sandbox/composer-sensemaking/.agents/skills/
```
Expected: `SKILL.md`, `diff-styles.mjs`, `harvest-styles.js`, `mappings/workbench-inbox.json` present.

- [ ] **Step 3: Author `ROADMAP.md`**

Create `ROADMAP.md` with these exact sections (content, not placeholders):
```markdown
# composer-sensemaking — Roadmap

Two plugins: `plugin-sensemaking` (Capture substrate + Inbox/Pipeline/AI triage) and
`plugin-readwise` (feeds Readwise highlights → Captures). Operational specs live in each package's
`PLUGIN.mdl`; design history in `docs/`.

## Backlog features
- **Inbox filter** — filter chips: with-note / by-source (multi-select) / with-results / no-results.
  See `docs/2026-07-07-workbench-backlog.md` §Features.
- **Single-document Inbox view** — clicking a Source opens that document's captures Inbox-style.
- **Second origin link** — open the whole document in Readwise Reader (per-doc reader URL captured on sync).
- **Foot-row polish (B-1)** — tag chips share the `+ result` row (`CaptureRow.tsx`); verify with the
  visual-verification skill against `docs/2026-07-06-workbench-mockup.html`.

## Deferred AI depth (from Increment 2c)
- **Triage learning loop (F-7.6)** — learn from approve/adjust/reject history to improve proposals.
- **Cluster-mate binding (F-7.7)** — bind sibling captures (same source doc) into the work chat.

## Test debt
- Record the memoized-LLM fixture: `plugin-sensemaking/src/skills/triage-skill.node.test.ts` is
  `it.effect.skip`. Recordable directly against Anthropic (no 1Password creds). Record, commit the
  `.conversations.json`, flip `.skip` off.

## Upstream flags (report to DXOS; do not fix here)
- Elevate the transient-companion-chat persistence into plugin-assistant's pending-prompt auto-fire
  (`ChatArticle` should run `onSubmit` before `processor.request`), dropping the
  `ChatCompanion.handleSubmit` duplication now inlined in `plugin-sensemaking` `OpenAiTriage`.
- Default `composerPlugin`'s `resolve.conditions` to include `'source'` (see EXTRACTION.md §2).

## Dependency migration
- When `@dxos/plugin-bookmarks` is published, delete the sole `pnpm.overrides` entry and re-verify;
  the repo then consumes DXOS entirely from published npm (bramble model).
```

- [ ] **Step 4: Write `README.md`**

Flesh out `README.md`: what the repo is; `pnpm install` (needs the sibling `~/sandbox/dxos-stock` clone for the bookmarks link — reference `.dxos-sha`); `pnpm -r build` / `pnpm -r test`; per-plugin `vite build` + `vite` dev server + `devPluginUrl` load steps (verbatim from `packages/plugin-readwise/EXTRACTION.md` §4 Step 5); `dx registry publish` (§4 Step 6). Link `ROADMAP.md` and `docs/`.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "docs: carry forward specs, skill, and author ROADMAP"
```

---

### Task 6: End-to-end verification

**Files:** none (verification only).

**Interfaces:**
- Consumes: Tasks 2–5. Produces: the green signal that gates Task 7.

- [ ] **Step 1: Clean install + full build/test**

Run:
```bash
cd ~/sandbox/composer-sensemaking && rm -rf node_modules packages/*/node_modules packages/*/dist
CI=true pnpm install && pnpm -r build && pnpm -r test
```
Expected: install (28 npm + 1 link + 1 workspace), both builds, both suites green (sensemaking 21/1-skip; readwise ~20).

- [ ] **Step 2: Both external bundles build clean from scratch**

Run:
```bash
pnpm --filter @dxos/plugin-sensemaking exec vite build && \
pnpm --filter @dxos/plugin-readwise exec vite build
```
Expected: each emits `dist/index.mjs` + `dist/manifest.json` with the correct `key`. (Guards the EXTRACTION.md §2 `resolve.conditions` gap — must succeed twice in a row.)

- [ ] **Step 3: Manual `devPluginUrl` smoke test (human step)**

Start each plugin's dev server (`pnpm --filter <name> exec vite`, note the port); in a running Composer (`moon run composer-app:serve` from the monorepo, or the deployed app) open Settings → Plugins → Plugin Registry, set `devPluginUrl` to each `http://localhost:<port>/manifest.json`, enable `devPluginEnabled`. Confirm: Readwise schema activates; a Readwise container syncs highlights → Inbox; **`✦ AI triage` opens the capture + seeded companion and streams a proposal with no error** (the flow fixed in `bfb32a89ec`).

- [ ] **Step 4: Record the result** in `README.md` (a short "Verified against DXOS `<DXOS_VER>`" line). Commit:
```bash
git add -A && git commit -m "docs: record carve-out verification"
```

---

### Task 7: Retire the plugins from the monorepo

**Files (in the monorepo worktree `$MONO`):**
- Delete: `packages/plugins/plugin-sensemaking/`, `packages/plugins/plugin-readwise/`
- Delete: the carried `docs/superpowers/specs/2026-07-0*-{workbench,sensemaking}*`, `.../plans/2026-07-0*-sensemaking*`, `docs/superpowers/specs/2026-07-10-composer-sensemaking-carveout-design.md`, `docs/superpowers/plans/2026-07-10-composer-sensemaking-carveout.md`, `.agents/skills/visual-verification/`
- Modify (revert my additions): `packages/apps/composer-app/src/plugin-defs.tsx`, `packages/apps/composer-app/package.json`, `packages/apps/composer-app/tsconfig.json`, `tsconfig.all.json`, `release-please-config.json`

**Interfaces:**
- Consumes: Task 6 green. Produces: a monorepo branch with the two plugins gone and the composer-app building without them.

- [ ] **Step 1: Remove the plugin dirs + carried docs/skill**

Run (in `$MONO`):
```bash
cd "$MONO"
git rm -r packages/plugins/plugin-sensemaking packages/plugins/plugin-readwise .agents/skills/visual-verification
# Committed (on-branch) workbench docs:
git rm docs/superpowers/specs/2026-07-06-workbench-concept.md docs/superpowers/specs/2026-07-06-workbench-mockup.html \
  docs/superpowers/specs/2026-07-07-workbench-backlog.md docs/superpowers/specs/2026-07-06-sensemaking-increment-1-design.md \
  docs/superpowers/specs/2026-07-07-sensemaking-increment-2b-pipeline-design.md \
  docs/superpowers/specs/2026-07-08-sensemaking-increment-2c-ai-design.md \
  docs/superpowers/plans/2026-07-06-sensemaking-increment-1.md \
  docs/superpowers/plans/2026-07-07-sensemaking-increment-2b-pipeline.md \
  docs/superpowers/plans/2026-07-08-sensemaking-increment-2c-ai.md
# The carve-out spec + plan are UNCOMMITTED in the monorepo (they live in the new repo only) — plain rm:
rm -f docs/superpowers/specs/2026-07-10-composer-sensemaking-carveout-design.md \
  docs/superpowers/plans/2026-07-10-composer-sensemaking-carveout.md
```

- [ ] **Step 2: Revert the host wiring**

In `packages/apps/composer-app/src/plugin-defs.tsx` remove the sensemaking + readwise imports and their registry entries. In `packages/apps/composer-app/package.json` remove the two `@dxos/plugin-{sensemaking,readwise}` deps. In `packages/apps/composer-app/tsconfig.json`, `tsconfig.all.json`, and `release-please-config.json` remove the two package entries. Confirm no stragglers:
```bash
grep -rn "plugin-sensemaking\|plugin-readwise" packages/apps/composer-app tsconfig.all.json release-please-config.json || echo "clean"
```
Expected: `clean`.

- [ ] **Step 3: Reinstall + verify the monorepo builds without them**

Run:
```bash
cd "$MONO" && CI=true HUSKY=0 pnpm install --no-frozen-lockfile
moon run composer-app:build
```
Expected: install drops the two packages from the lockfile; composer-app builds green (no unresolved plugin imports).

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "chore: retire plugin-sensemaking + plugin-readwise (moved to composer-sensemaking repo)"
```

---

## Self-Review

**Spec coverage:** repo/topology (T2) · name `composer-sensemaking` (Global Constraints, T2) · 28-npm+1-link deps (T1–T4, root override T2) · fresh stock clone at SHA (T1) · `composerPlugin` bundle model + `resolve.conditions`/entry/`plugin-client`→devDep (T3–T4) · host-availability audit for sensemaking (T3.8) · carry-forward docs + skill + ROADMAP (T5) · verification incl. devPluginUrl + AI-triage (T6) · monorepo retirement (T7) · bookmarks-publish migration + upstream flags (ROADMAP, T5.3). No spec section is unmapped.

**Placeholder scan:** `<DXOS_VER>`/`<DXOS_SHA>`/`<STOCK>`/`<port>` are intentional per-run values resolved in T1 and recorded in `.dxos-sha`, not plan gaps; every config/ROADMAP body is given in full.

**Type/name consistency:** package names `@dxos/plugin-sensemaking`/`@dxos/plugin-readwise`; plugin keys `org.dxos.plugin.sensemaking`/`org.dxos.plugin.readwise`; entries `SensemakingPlugin.tsx`/`ReadwisePlugin.tsx`; the single override key `@dxos/plugin-bookmarks` — consistent across tasks.
