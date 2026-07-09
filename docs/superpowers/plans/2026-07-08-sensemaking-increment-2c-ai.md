# plugin-sensemaking — Increment 2c (AI) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add AI triage (declarative skill on `Capture` + `✦ AI triage` button) and AI work (`✦ Work with AI` plank action seeding the task's source) to the Workbench.

**Architecture:** A `SensemakingTriage` Skill exposes the existing `CreateResult`/`Connect` operations as tools; annotating `Capture` with `SkillsAnnotation` auto-binds it to a capture's companion. Both AI entry points reuse `plugin-routine`'s `RunPromptInNewChat` operation to open a chat seeded with context objects — triage seeds `[capture]` + the skill; work seeds `[task, capture, referent]` resolved by walking the `DerivedFrom` relation. No `plugin-assistant`/`@dxos/types` edits.

**Tech Stack:** `@dxos/compute` (`Skill`, `Template`), `@dxos/app-toolkit` (`AppAnnotation.SkillsAnnotation`, `AppCapabilities.SkillDefinition`), `@dxos/plugin-routine` (`RunPromptInNewChat`), `@dxos/echo` (relations/queries), `@dxos/functions-runtime/testing` (`AssistantTestLayer`, memoized LLM), vitest.

## Global Constraints

- **Scope:** only `packages/plugins/plugin-sensemaking/` (+ its `package.json`/`moon.yml`). **No edits to `plugin-assistant` or `@dxos/types`.**
- **Reuse, don't rebuild:** the triage skill's tools are the _existing_ `CreateResult`/`Connect` operations — their handlers are already wired via `addOperationHandlerModule`; the skill needs **no** handler wiring of its own. Registry publication is automatic via `plugin-routine`'s `registry-sync` (no manual registry write, no composer-app change).
- **Cycle rule:** `Capture.ts` must reference the skill key from a `src/skills/keys.ts` sidecar, **never** import the skill module (skill → operations → `Capture` would cycle).
- **`RunPromptInNewChat` `objects` are unwrapped** `Obj.Unknown` (pass the object, not a `Ref` — the handler wraps them).
- **No casts** (`as any`/`as T`/`as unknown as T`/`!`; `as const` ok; grep false-positives on `import * as X`). **ECHO mutation via `Obj.update`.**
- **Tests:** Tier-A (deterministic, no LLM) is the CI coverage — written test-first per task. **Tier-B** (the memoized live-LLM skill test, Task 5) is **credential-gated and non-blocking**: recording its fixture needs `eval "$(pnpm -ws 1p-credentials)"` + `ALLOW_LLM_GENERATION=1`; it lands `.skip`-able and does not gate CI. That credential step is the one human/env dependency.
- Commit per task.

## File Structure

- **Create** `src/skills/keys.ts` — `SENSEMAKING_SKILL_KEY`.
- **Create** `src/skills/sensemaking-skill.ts` — the `Skill.Definition`.
- **Create** `src/skills/index.ts` — barrel.
- **Create** `src/skills/sensemaking-skill.test.ts` — Tier-A skill-definition test.
- **Create** `src/capabilities/skill-definition.ts` — contributes `AppCapabilities.SkillDefinition`.
- **Create** `src/skills/triage-skill.node.test.ts` — Tier-B memoized skill test (+ `.conversations.json` fixture).
- **Modify** `src/capabilities/index.ts` — add `SkillDefinition` lazy capability.
- **Modify** `src/SensemakingPlugin.tsx` — `addSkillDefinitionModule`.
- **Modify** `src/types/Capture.ts` — `SkillsAnnotation`.
- **Modify** `src/containers/Inbox/CaptureRow.tsx` — `✦ AI triage` button.
- **Modify** `src/capabilities/app-graph-builder.ts` — `✦ Work with AI` action.
- **Modify** `package.json` (`@dxos/plugin-routine`; dev `@dxos/functions-runtime`, `@dxos/keys`, `@dxos/assistant-toolkit`), `moon.yml` (`memoized-llm` tag), `src/translations.ts`, `PLUGIN.mdl`.

---

## Task 1: The `SensemakingTriage` Skill (define + register)

**Files:**

- Create: `src/skills/keys.ts`, `src/skills/sensemaking-skill.ts`, `src/skills/index.ts`, `src/capabilities/skill-definition.ts`, `src/skills/sensemaking-skill.test.ts`
- Modify: `src/capabilities/index.ts`, `src/SensemakingPlugin.tsx`

**Interfaces:**

- Produces: `SENSEMAKING_SKILL_KEY = 'org.dxos.skill.sensemaking'`; a default-exported `Skill.Definition` `{ key, make }` whose `make()` yields a `Skill` with tools `[CreateResult, Connect]`.

- [ ] **Step 1: Write the failing test**

```typescript
// src/skills/sensemaking-skill.test.ts
import { describe, test } from 'vitest';
import { DXN, Obj } from '@dxos/echo';
import { SensemakingOperation } from '../types';
import SensemakingSkill from './sensemaking-skill';
import { SENSEMAKING_SKILL_KEY } from './keys';

describe('SensemakingSkill', () => {
  test('is registered under the sensemaking key and exposes CreateResult + Connect as tools', ({ expect }) => {
    const skill = SensemakingSkill.make();
    expect(Obj.getMeta(skill).key).toEqual(SENSEMAKING_SKILL_KEY);
    expect(skill.instructions).toBeDefined();
    const toolNames = skill.tools.map((t) => String(t));
    expect(toolNames).toContain(DXN.getName(SensemakingOperation.CreateResult.meta.key));
    expect(toolNames).toContain(DXN.getName(SensemakingOperation.Connect.meta.key));
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `moon run plugin-sensemaking:test -- src/skills/sensemaking-skill.test.ts`
Expected: FAIL — modules `./sensemaking-skill` / `./keys` not found.

- [ ] **Step 3: Create the key + skill + barrel**

```typescript
// src/skills/keys.ts
//
// Copyright 2026 DXOS.org
//

// Lives apart from the skill module so `Capture.ts` can reference it via `SkillsAnnotation` without
// importing the skill (skill → operations → Capture would cycle). Must be a dotted reverse-DNS key.
export const SENSEMAKING_SKILL_KEY = 'org.dxos.skill.sensemaking';
```

```typescript
// src/skills/sensemaking-skill.ts
//
// Copyright 2026 DXOS.org
//

import { Skill, Template } from '@dxos/compute';
import { trim } from '@dxos/util';

import { SensemakingOperation } from '../types';

import { SENSEMAKING_SKILL_KEY } from './keys';

const make = (): Skill.Skill =>
  Skill.make({
    key: SENSEMAKING_SKILL_KEY,
    name: 'Sensemaking triage',
    description: 'Triage a flagged capture into to-dos, questions, and connections.',
    tools: Skill.toolDefinitions({
      operations: [SensemakingOperation.CreateResult, SensemakingOperation.Connect],
    }),
    instructions: Template.make({
      source: trim`
        You help triage a flagged "capture" (a highlight, note, or post the user saved) into results.
        Propose splitting it into any of:
          - to-do — a concrete action to take (create with the create-result tool, kind "todo");
          - question — something to answer (create-result tool, kind "question");
          - connect — the capture belongs with a project/topic (use the connect tool to relate it).
        First propose a short, specific split and ask the user to approve or adjust. Only call the
        tools once the user approves. Keep each to-do/question to one line. Do not invent content.
      `,
    }),
  });

const skill: Skill.Definition = { key: SENSEMAKING_SKILL_KEY, make };

export default skill;
```

```typescript
// src/skills/index.ts
//
// Copyright 2026 DXOS.org
//

export { default as SensemakingSkill } from './sensemaking-skill';
export { SENSEMAKING_SKILL_KEY } from './keys';
```

- [ ] **Step 4: Register the skill capability + plugin module**

```typescript
// src/capabilities/skill-definition.ts
//
// Copyright 2026 DXOS.org
//

import * as Effect from 'effect/Effect';
import { Capability } from '@dxos/app-framework';
import { AppCapabilities } from '@dxos/app-toolkit';
import { SensemakingSkill } from '../skills';

export default Capability.makeModule(
  Effect.fnUntraced(function* () {
    return Capability.contributes(AppCapabilities.SkillDefinition, SensemakingSkill);
  }),
);
```

In `src/capabilities/index.ts` add:

```typescript
export const SkillDefinition = Capability.lazy('SkillDefinition', () => import('./skill-definition'));
```

In `src/SensemakingPlugin.tsx`: import `SkillDefinition` from `#capabilities` (extend the existing destructure) and add to the `.pipe(...)`:

```typescript
  AppPlugin.addSkillDefinitionModule({ activate: SkillDefinition }),
```

- [ ] **Step 5: Run test + full check**

Run: `moon run plugin-sensemaking:test -- src/skills/sensemaking-skill.test.ts` → PASS.
Run: `moon run plugin-sensemaking:lint -- --fix` and `moon run plugin-sensemaking:build` → green. Cast audit clean.

- [ ] **Step 6: Commit**

```bash
git add packages/plugins/plugin-sensemaking
git commit -m "feat(plugin-sensemaking): SensemakingTriage skill exposing CreateResult/Connect as tools"
```

---

## Task 2: Annotate `Capture` with `SkillsAnnotation`

**Files:**

- Modify: `src/types/Capture.ts`
- Test: `src/types/Capture.test.ts`

**Interfaces:**

- Consumes: `SENSEMAKING_SKILL_KEY` (from `../skills/keys`).
- Behavior: opening a `Capture`'s ✦ companion auto-binds the triage skill (`plugin-assistant`'s `ChatCompanion` reads this annotation).

- [ ] **Step 1: Write the failing test** (add to `Capture.test.ts`)

```typescript
import { AppAnnotation } from '@dxos/app-toolkit';
import { Type } from '@dxos/echo';
import * as Option from 'effect/Option';
import { SENSEMAKING_SKILL_KEY } from '../skills/keys';
import * as Capture from './Capture';

test('Capture carries the sensemaking skill annotation for the AI companion', ({ expect }) => {
  const keys = Option.getOrElse(() => [] as string[])(
    AppAnnotation.SkillsAnnotation.get(Type.getSchema(Capture.Capture)),
  );
  expect(keys).toContain(SENSEMAKING_SKILL_KEY);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `moon run plugin-sensemaking:test -- src/types/Capture.test.ts`
Expected: FAIL — annotation absent.

- [ ] **Step 3: Add the annotation**

In `src/types/Capture.ts`, import and extend the `.pipe(...)`:

```typescript
import { AppAnnotation } from '@dxos/app-toolkit';
import { SENSEMAKING_SKILL_KEY } from '../skills/keys';
// ...inside the schema .pipe(...), after the IconAnnotation:
    AppAnnotation.SkillsAnnotation.set([SENSEMAKING_SKILL_KEY]),
```

- [ ] **Step 4: Run to verify it passes** — `moon run plugin-sensemaking:test -- src/types/Capture.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/plugins/plugin-sensemaking
git commit -m "feat(plugin-sensemaking): annotate Capture so its companion auto-binds the triage skill"
```

---

## Task 3: `✦ AI triage` button in the Inbox

**Files:**

- Modify: `package.json` (+`@dxos/plugin-routine`), `src/containers/Inbox/CaptureRow.tsx`, `src/translations.ts`

**Interfaces:**

- Consumes: `RoutineOperation.RunPromptInNewChat` (`@dxos/plugin-routine`), `SENSEMAKING_SKILL_KEY`.

- [ ] **Step 1: Add the dependency**

Add `"@dxos/plugin-routine": "workspace:*"` to `package.json` dependencies (alphabetical); run `pnpm install`.

- [ ] **Step 2: Add the button** (mirror the existing `addResult`/`connectTo` `useOperationInvoker` pattern already in `CaptureRow.tsx`)

```typescript
import { RoutineOperation } from '@dxos/plugin-routine';
import { SENSEMAKING_SKILL_KEY } from '../../skills/keys';

// alongside addResult/connectTo:
const aiTriage = useCallback(async () => {
  await invokePromise(
    RoutineOperation.RunPromptInNewChat,
    {
      db: space.db,
      objects: [capture], // unwrapped; the handler wraps in Ref.make
      skills: [SENSEMAKING_SKILL_KEY],
      instructions:
        'Propose a triage of this capture into to-dos, questions, and connections. Show the split and ask me to approve or adjust before creating anything.',
    },
    { spaceId: space.db?.spaceId },
  );
}, [capture, invokePromise, space]);
```

Render a control in the capture's foot row beside `+ result` / `Dismiss` (reuse the same `Button` styling as `+ result`): label `inbox.ai-triage.label`, icon `ph--sparkle--regular`, `onClick={aiTriage}`.

- [ ] **Step 3: Translations** — add `'inbox.ai-triage.label': '✦ AI triage'` (match existing key style in `translations.ts`).

- [ ] **Step 4: Verify** — `moon run plugin-sensemaking:lint -- --fix`, `moon run plugin-sensemaking:build`, `moon run plugin-sensemaking:test` green; cast audit clean. (In-app confirmation happens in the consolidated visual pass; do NOT start the dev server here.)

- [ ] **Step 5: Commit**

```bash
git add packages/plugins/plugin-sensemaking
git commit -m "feat(plugin-sensemaking): ✦ AI triage button opens a skill-seeded triage chat"
```

---

## Task 4: `✦ Work with AI` action on Pipeline tasks

**Files:**

- Modify: `src/capabilities/app-graph-builder.ts`, `src/translations.ts`

**Interfaces:**

- Consumes: `RoutineOperation.RunPromptInNewChat`, `DerivedFrom` (task→capture), `Task` (`@dxos/types`).
- Behavior: a `✦ Work with AI` action appears on a Task plank **iff** the task has a `DerivedFrom` edge to a Capture; invoking it opens a chat seeded with `[task, capture, referent]`.

- [ ] **Step 1: Add the extension** (mirror `plugin-trello`'s action extension shape)

Add a third `GraphBuilder.createExtension` (contributed alongside the existing Inbox + Pipeline extensions):

```typescript
import { Filter, Obj, Query, Ref, Relation } from '@dxos/echo';
import { Task } from '@dxos/types';
import { RoutineOperation } from '@dxos/plugin-routine';
import { Operation } from '@dxos/compute';
import { DerivedFrom } from '#types';

const workWithAi =
  yield *
  GraphBuilder.createExtension({
    id: 'sensemakingWorkWithAi',
    match: (node) => (Obj.instanceOf(Task.Task, node.data) ? Option.some(node.data) : Option.none()),
    actions: (task, get) => {
      const db = Obj.getDatabase(task);
      if (!db) {
        return Effect.succeed([]);
      }
      const relations = get(db.query(Query.select(Filter.id(task.id)).sourceOf(DerivedFrom.DerivedFrom)).atom);
      const relation = relations[0];
      if (!relation) {
        return Effect.succeed([]); // not a capture-derived task
      }
      const capture = Relation.getTarget(relation);
      const referent = capture.referent?.target;
      return Effect.succeed([
        {
          id: 'sensemakingWorkWithAi',
          data: () =>
            Operation.invoke(
              RoutineOperation.RunPromptInNewChat,
              {
                db,
                objects: referent ? [task, capture, referent] : [task, capture],
                instructions:
                  'Help me work this task. Its source capture and the thing it refers to are in context — use them. Ask what I want (draft, answer, outline) if unclear.',
              },
              { spaceId: db.spaceId },
            ),
          properties: {
            label: ['pipeline.work-with-ai.label', { ns: meta.profile.key }],
            icon: 'ph--sparkle--regular',
            disposition: 'list-item',
          },
        },
      ]);
    },
  });
// contribute [extension, pipeline, workWithAi]
```

> Plan-time note: confirm the reactive `.sourceOf(DerivedFrom).atom` query resolves the relation's target synchronously enough for `Relation.getTarget`; if `capture.referent` isn't hydrated, omit it (the `referent ? ... : ...` guard already handles the unresolved case by binding just `[task, capture]`).

- [ ] **Step 2: Translations** — add `'pipeline.work-with-ai.label': '✦ Work with AI'`.

- [ ] **Step 3: Verify** — lint/build/test green; cast audit clean. (No graph-builder unit test — matches the package precedent; verified in the consolidated in-app pass.)

- [ ] **Step 4: Commit**

```bash
git add packages/plugins/plugin-sensemaking
git commit -m "feat(plugin-sensemaking): ✦ Work with AI action seeds a task's source into a chat"
```

---

## Task 5: Tier-B memoized skill test (credential-gated, non-blocking)

**Files:**

- Modify: `package.json` (dev `@dxos/functions-runtime`, `@dxos/keys`, `@dxos/assistant-toolkit`), `moon.yml` (add `memoized-llm` tag)
- Create: `src/skills/triage-skill.node.test.ts` (+ `triage-skill.node.conversations.json` fixture, recorded)

**Interfaces:**

- Consumes: `AssistantTestLayer`, `AgentService` (`@dxos/functions-runtime[/testing]`), `SensemakingSkill`, `DatabaseSkill` (`@dxos/assistant-toolkit`).

- [ ] **Step 1: Add dev deps + moon tag**

Add dev deps `@dxos/functions-runtime`, `@dxos/keys`, `@dxos/assistant-toolkit` (`workspace:*`); `pnpm install`. In `moon.yml` add `memoized-llm` to `tags` (mirror `packages/plugins/plugin-commerce/moon.yml`).

- [ ] **Step 2: Write the test** (per the confirmed `database/skill.test.ts` pattern; bind `DatabaseSkill` so the model can `Load` the capture)

```typescript
// src/skills/triage-skill.node.test.ts
import { describe, it, expect } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import { DatabaseSkill } from '@dxos/assistant-toolkit';
import { Skill } from '@dxos/compute';
import { Database, Feed, Filter, Ref, Relation } from '@dxos/echo';
import { TestHelpers } from '@dxos/effect/testing';
import { AgentService } from '@dxos/functions-runtime';
import { AssistantTestLayer } from '@dxos/functions-runtime/testing';
import { EntityId } from '@dxos/keys';
import { Task } from '@dxos/types';
import { SensemakingOperationHandlerSet } from '../operations';
import { Capture, DerivedFrom } from '../types';
import SensemakingSkill from './sensemaking-skill';

EntityId.dangerouslyDisableRandomness();

const TestLayer = AssistantTestLayer({
  operationHandlers: SensemakingOperationHandlerSet,
  types: [Capture.Capture, DerivedFrom.DerivedFrom, Task.Task, Skill.Skill, Feed.Feed],
  skills: [SensemakingSkill.make(), DatabaseSkill.make()],
  tracing: 'pretty',
  aiServicePreset: 'edge-remote',
});

describe('Sensemaking triage skill', () => {
  it.effect(
    'proposes and, on approval, creates a to-do Task derived from the capture',
    Effect.fnUntraced(
      function* (_) {
        const source = yield* Database.add(Task.make({ title: 'src', status: 'todo' }));
        const capture = yield* Database.add(
          Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-07T00:00:00Z', note: 'Draft the Q3 recap' }),
        );
        yield* Database.flush();
        const agent = yield* AgentService.createSession({ skills: [SensemakingSkill.make(), DatabaseSkill.make()] });
        yield* agent.submitPrompt(
          `Triage this capture and, if actionable, create a to-do. Capture: ${Ref.make(capture).dxn.toString()}. Yes, create it.`,
        );
        yield* agent.waitForCompletion();
        const relations = yield* Database.query(Filter.type(DerivedFrom.DerivedFrom)).run;
        expect(relations).toHaveLength(1);
        expect(relations[0].kind).toEqual('todo');
        expect(Relation.getTarget(relations[0]).id).toEqual(capture.id);
      },
      Effect.provide(TestLayer),
      TestHelpers.provideTestContext,
    ),
    { timeout: 120_000 },
  );
});
```

- [ ] **Step 3: Record the fixture (CREDENTIAL-GATED — human/env step)**

Run:

```bash
eval "$(pnpm -ws 1p-credentials)"
ALLOW_LLM_GENERATION=1 moon run plugin-sensemaking:test -- src/skills/triage-skill.node.test.ts
```

This records `src/skills/triage-skill.node.conversations.json`. **If credentials are unavailable, stop here and report:** commit the test + deps + moon tag, leave the fixture unrecorded, and flag that the Tier-B test is pending a fixture (it will "No memoized conversation found" until recorded — mark `it.skip` if it would otherwise red CI). Do NOT block the increment on this.

- [ ] **Step 4: Verify + commit**

Run `moon run plugin-sensemaking:test` (Tier-A stays green; Tier-B green if fixture recorded, else skipped). Commit the test, deps, moon tag, and the fixture if recorded:

```bash
git add packages/plugins/plugin-sensemaking
git commit -m "test(plugin-sensemaking): memoized triage-skill conversation (propose→create)"
```

---

## Task 6: PLUGIN.mdl + translations + whole-flow check

**Files:**

- Modify: `packages/plugins/plugin-sensemaking/PLUGIN.mdl`, `src/translations.ts`

- [ ] **Step 1: PLUGIN.mdl** — add `req`/`test` entries (given/when/then, user-behavior altitude) for: AI triage proposes and, on approval, creates results (same outcome as manual); triage is conversational; the `✦ AI triage` control sits on the capture row; `✦ Work with AI` is available on a capture-derived Pipeline task and opens a chat aware of the source; and note the **learning loop is deferred** and **cluster-mates are not bound** (only the direct source Capture + referent). Follow the existing entry style.

- [ ] **Step 2: Translations** — confirm `inbox.ai-triage.label` and `pipeline.work-with-ai.label` exist and read well.

- [ ] **Step 3: Full check** — `moon run plugin-sensemaking:test`, `moon run plugin-sensemaking:lint -- --fix`, `moon run plugin-sensemaking:build`; cast audit clean.

- [ ] **Step 4: Commit**

```bash
git add packages/plugins/plugin-sensemaking
git commit -m "docs(plugin-sensemaking): PLUGIN.mdl for Increment 2c (AI triage + work)"
```

---

## Self-Review

**Spec coverage (§ → task):**

- §2/§5 triage declarative (skill + annotation + `✦ AI triage`) → T1 + T2 + T3. Work imperative (`✦ Work with AI` seed) → T4.
- §4 data model: `SensemakingTriage` skill (tools CreateResult/Connect) → T1; `SkillsAnnotation` on Capture → T2; `DerivedFrom` unchanged (queried, not modified) → T4; `Task` untouched; no work skill → (correctly absent).
- §3 constraints honored: skill tools = existing ops (no handler rewire, T1); annotation only on Capture (T2); both buttons via `RunPromptInNewChat` (T3/T4); no `plugin-assistant`/`@dxos/types` edits.
- §8 resolutions: Q1/Q2 vehicle = `RunPromptInNewChat` (T3/T4) + declarative annotation (T2); Q3 cluster-mates = out (T4 binds direct source only); Q4 ops-as-tools confirmed (T1); Q5 testing = Tier-A deterministic (T1/T2) + Tier-B memoized (T5).
- §9 acceptance → T5 (behavioral) + T6 (PLUGIN.mdl) + the consolidated in-app pass.

**Deviations to flag:**

- **Triage has two entry points, not one:** the `SkillsAnnotation` (T2) makes the _ambient_ companion triage-capable, while the `✦ AI triage` button (T3) opens a _fresh_ `RunPromptInNewChat` chat with the skill explicitly bound + a proposal prompt. Complementary (freeform tab vs guided proposal), but worth confirming with the human that two surfaces is acceptable vs. seeding the ambient companion directly (which would need `plugin-assistant` internals — out of scope).
- **Tier-B test is credential-gated** (T5) — the one non-autonomous step; non-blocking by design.

**Placeholder scan:** none — every code step carries real code; instructions/prompts are final copy; the two `Plan-time note`s are bounded checks with in-line fallbacks.

**Type consistency:** `SENSEMAKING_SKILL_KEY` consistent across keys.ts/skill/annotation/button; `RunPromptInNewChat` input shape (`{ db, objects, skills?, instructions }`) consistent in T3/T4; `DerivedFrom` reverse query (`Filter.id(task.id).sourceOf(DerivedFrom)` → `Relation.getTarget` → `capture.referent?.target`) consistent with the 2b forward query.

---

## Addendum — Increment 2c.1: capture-plank + side-by-side triage companion

**Why:** in-app testing of Task 3 showed `✦ AI triage` (via `RunPromptInNewChat`) opens the chat as its own plank and **navigates away from the capture** — the user loses the capture's context. The intended flow is the capture visible with the triage chat as a **side-panel companion**. Companions attach to a primary plank, but a `Capture` currently can't be a plank (no graph node, no article surface). These two tasks make a `Capture` openable and rewire the button to open it + its seeded triage companion. Also delivers the backlog "zoom into a single capture" view.

**Mechanism (verified):** companions render beside a primary plank via the deck's `assistant-chat` companion variant; `LayoutOperation.UpdateCompanion({ subject: linkedSegment('assistant-chat') })` opens the companion pane for the attended plank; the provisioner calls `EnsureCompanionChat({ companionTo })` to materialise the chat; the triage skill auto-binds because `Capture` carries `SkillsAnnotation`. A pending prompt is consumed by `ChatArticle` keyed on `attendableId` — which for a companion equals the **primary plank's path** (the capture's path), NOT the chat's path.

### Task 7: Make a `Capture` openable as a plank (single-capture view)

**Files:** Create `src/paths.ts` (or add to constants); Modify `src/capabilities/app-graph-builder.ts`, `src/capabilities/react-surface.tsx`; Create `src/containers/CaptureArticle/CaptureArticle.tsx` (thin single-capture view). Test: graph node + surface resolve.

- [ ] **Path helper.** Add `getCapturePath(spaceId, captureId)` via `Paths.createTypeSectionPaths(Capture.Capture, { groupId: Paths.GroupSegments.content })` (mirror how other plugins derive object paths). Export it.
- [ ] **Graph nodes per capture.** Add a `GraphBuilder.createExtension` (contributed alongside the existing extensions) whose `connector` lists one `Node.make({ id: getCapturePath(space.db.spaceId, capture.id), type: <capture node type>, data: capture, properties: { label: <source/referent label>, icon: 'ph--flag--regular', space } })` per live (`!triagedAt`) capture, as **children of the Inbox node** so they're navigable. (If navtree clutter proves undesirable in-app, revisit — but children-of-Inbox matches the "navigate captures" backlog intent.)
- [ ] **Single-capture Article surface.** In `react-surface.tsx` add `Surface.create({ id: 'sensemakingCapture', filter: AppSurface.object(AppSurface.Article, Capture.Capture), component: ({ data }) => <CaptureArticle capture={data.subject} space={getSpace(data.subject)} /> })`. `CaptureArticle` renders the single capture — reuse the existing `CaptureRow` (source card + results + `+ result`/dismiss controls) inside a `Panel.Root`/article wrapper so the capture is fully visible as a plank.
- [ ] **Test + verify:** a focused test that the connector yields a node whose `data` is the capture and whose id is `getCapturePath(...)`; build/lint green; then in-app confirm a capture opens as its own plank and its ✦ companion tab is available (skill-bound).
- [ ] Commit: `feat(plugin-sensemaking): open a Capture as a single-capture plank`.

### Task 8: Rewire `✦ AI triage` to open the capture plank + seeded companion

**Files:** Modify `package.json` (add `@dxos/plugin-assistant`, `@dxos/react-ui-attention` if not present), `src/types/SensemakingOperation.ts` (+`OpenAiTriage`), `src/operations/index.ts` (+handler), `src/containers/Inbox/CaptureRow.tsx` (button invokes the new op instead of `RunPromptInNewChat`).

- [ ] **New op `SensemakingOperation.OpenAiTriage`** (input `{ capture: Ref<Capture> }`). Handler orchestration:
  1. `const { chat } = yield* Operation.invoke(AssistantOperation.EnsureCompanionChat, { db, companionTo: capture })`.
  2. Seed the proposal prompt keyed by the **capture's plank path** (its companion `attendableId`): `yield* Capabilities.updateAtomValue(AssistantCapabilities.State, (s) => ({ ...s, pendingPrompts: { ...s.pendingPrompts, [getCapturePath(db.spaceId, capture.id)]: '<the proposal prompt from Task 3>' } }))`.
  3. `yield* Operation.invoke(LayoutOperation.Open, { subject: [getCapturePath(db.spaceId, capture.id)] })` — capture becomes the primary plank.
  4. `yield* Operation.invoke(LayoutOperation.UpdateCompanion, { subject: linkedSegment(ASSISTANT_COMPANION_VARIANT) })` — opens the assistant companion beside it.
     The triage skill auto-binds via `Capture`'s `SkillsAnnotation` (no explicit skill bind needed); `ChatArticle` consumes the pending prompt (now keyed correctly) and auto-sends the proposal.
- [ ] **Rewire the button:** `CaptureRow.tsx`'s `aiTriage` invokes `SensemakingOperation.OpenAiTriage` `{ capture: Ref.make(capture) }` instead of `RunPromptInNewChat`. Drop the now-unused `RoutineOperation`/`SENSEMAKING_SKILL_KEY` imports there if they become unused (skill binds via annotation now).
- [ ] **Verify in-app (the whole point):** click `✦ AI triage` → the capture opens as a plank on the left, the triage chat opens as a companion on the right, and the proposal auto-appears — the capture stays visible. Screenshot for the user.
- [ ] Commit: `feat(plugin-sensemaking): ✦ AI triage opens the capture beside a seeded triage companion`.

**Deps note:** `@dxos/plugin-assistant` (EnsureCompanionChat, AssistantCapabilities.State, AssistantOperation, ASSISTANT_COMPANION_VARIANT) and `@dxos/react-ui-attention` (linkedSegment) are new deps; `LayoutOperation` is already in `@dxos/app-toolkit`. No cycle (plugin-assistant does not depend on plugin-sensemaking).
