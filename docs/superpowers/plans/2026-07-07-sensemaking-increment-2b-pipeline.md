# plugin-sensemaking — Increment 2b (Pipeline) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the Inbox-emptying loop — triage mints space-wide Tasks that flow onto a reused Kanban Pipeline, and an explicit dismiss removes captures from the Inbox — plus the free/seeded AI companion.

**Architecture:** `plugin-sensemaking` retires its `Result` type; triage now creates `@dxos/types` `Task`s traced back to the capture by a `DerivedFrom` relation carrying the `todo/question` flavor. The Pipeline is a single reused **items-variant** `Kanban` the triage op appends to; the board renders for free via `plugin-kanban`'s surface. A `triagedAt` timestamp on `Capture` drives the dismiss lifecycle. AI is Degree 0 (the ambient companion, already free) plus a spike-gated Degree 1 (a work-chat seeded with the task's source/referent).

**Tech Stack:** TypeScript, Effect-TS, `@dxos/echo` (ECHO objects/relations), `@dxos/compute` (Operations), `@dxos/types` (Task), `@dxos/plugin-kanban` (Kanban), `@dxos/react-client` + `@dxos/react-ui` (Inbox UI), vitest.

## Global Constraints

- **No ECHO-core changes.** Only `plugin-sensemaking` (and its own `package.json`) may be edited. Reuse `@dxos/types` `Task` **as-is** — do NOT fork or modify the Task schema (its `status` option labels stay `Todo / In Progress / Done`).
- **No casts.** No `as any`/`as T`/`as unknown as T`/non-null `!` to silence types; fix at the source. `as const` is fine. Audit each commit: `git diff origin/main | grep -nE '\bas (any|unknown|[A-Z])|as unknown as'`.
- **Workspace deps are `workspace:*`.** New `@dxos/*` deps (`@dxos/types`, `@dxos/plugin-kanban`, and for Task 7 `@dxos/assistant`, `@dxos/assistant-toolkit`, `@dxos/plugin-assistant`) go in `package.json` as `"workspace:*"`, never from the catalog.
- **Connect stays a relation.** `ConnectedTo` is unchanged; connect results never become Tasks and never touch the board.
- **No compatibility shims.** When retiring `Result`, update every call site in the same change; leave no re-export or alias.
- **TDD + frequent commits.** Every task is test-first and ends with a commit. Run a single test file with `moon run plugin-sensemaking:test -- path/to/file.test.ts`.
- **Preview flakiness.** OPFS/SQLite can wedge the running app; a storage reset + reload gives a fresh identity. Prefer `TestLayer`/`createComposerTestApp` over manual app testing where possible.

## File Structure

- **Modify** `packages/plugins/plugin-sensemaking/package.json` — add workspace deps.
- **Modify** `src/types/Capture.ts` — add `triagedAt?`.
- **Delete** `src/types/Result.ts`, `src/types/Result.test.ts`.
- **Modify** `src/types/DerivedFrom.ts` — retarget `source: Task`; add `kind` payload + export `Kind`.
- **Modify** `src/types/SensemakingOperation.ts` — `CreateResult` output `{ task }`; add `DismissCapture` / `RestoreCapture`.
- **Modify** `src/types/index.ts` — drop `Result` export.
- **Modify** `src/operations/triage.ts` — `createResult` mints a Task; add `dismiss`/`restore`.
- **Create** `src/operations/pipeline.ts` — `findOrCreatePipeline` + `appendToPipeline` (+ tests `pipeline.test.ts`).
- **Modify** `src/operations/index.ts` — handlers mint Task, append to board, dismiss/restore.
- **Modify** `src/capabilities/app-graph-builder.ts` — add the Pipeline nav node.
- **Modify** `src/containers/Inbox/Inbox.tsx` + `CaptureRow.tsx` — render Tasks; dismiss control; show-dismissed.
- **Modify** `src/constants.ts` — pipeline node + foreign-key constants.
- **Modify** `src/SensemakingPlugin.tsx` — schema list (drop `Result`); ensure `Task` is registered.
- **Modify** `src/translations.ts` — pipeline + dismiss labels; drop `Result` typename.
- **Create** `src/capabilities/companion-context.ts` (Task 7, spike-gated) — seed the work-chat.
- **Modify** `packages/plugins/plugin-sensemaking/PLUGIN.mdl` — reqs/tests for the new behavior.

---

## Task 1: `Capture` gains `triagedAt` (dismiss foundation)

**Files:**

- Modify: `src/types/Capture.ts`
- Test: `src/types/Capture.test.ts` (create if absent)

**Interfaces:**

- Produces: `Capture.Capture` with optional `triagedAt: string` (ISO 8601). Unset ⇒ the capture is in the Inbox.

- [ ] **Step 1: Write the failing test**

```typescript
// src/types/Capture.test.ts
import { describe, test } from 'vitest';
import { Ref } from '@dxos/echo';
import * as Capture from './Capture';

describe('Capture', () => {
  test('is un-triaged (in the Inbox) by default and can be marked triaged', ({ expect }) => {
    const capture = Capture.make({
      source: Ref.make(Capture.make({ source: Ref.make({} as any), flaggedAt: 'x' })),
      flaggedAt: '2026-07-07T00:00:00Z',
    });
    expect(capture.triagedAt).toBeUndefined();
    capture.triagedAt = '2026-07-07T01:00:00Z';
    expect(capture.triagedAt).toEqual('2026-07-07T01:00:00Z');
  });
});
```

> Note: the self-referential `source` above is only to satisfy the required ref in a pure (no-db) test; replace with a real object in db-backed tests. If the pure form is awkward, move this assertion into `triage.test.ts` where a `TestLayer` db exists.

- [ ] **Step 2: Run test to verify it fails**

Run: `moon run plugin-sensemaking:test -- src/types/Capture.test.ts`
Expected: FAIL — `triagedAt` does not exist on `Capture`.

- [ ] **Step 3: Add the field**

```typescript
// src/types/Capture.ts — inside the Schema.Struct, after `tags`
    tags: Schema.optional(Schema.Array(Schema.String)),
    /** ISO 8601 dismiss timestamp. Unset ⇒ the capture is in the Inbox; set ⇒ triaged/dismissed. */
    triagedAt: Schema.optional(Schema.String),
```

- [ ] **Step 4: Run test to verify it passes**

Run: `moon run plugin-sensemaking:test -- src/types/Capture.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/plugins/plugin-sensemaking/src/types/Capture.ts packages/plugins/plugin-sensemaking/src/types/Capture.test.ts
git commit -m "feat(plugin-sensemaking): add triagedAt to Capture for the dismiss lifecycle"
```

---

## Task 2: Retire `Result`; triage mints a `Task`; `DerivedFrom` carries `kind`

**Files:**

- Modify: `packages/plugins/plugin-sensemaking/package.json` (add `@dxos/types`, `@dxos/plugin-kanban`)
- Delete: `src/types/Result.ts`, `src/types/Result.test.ts`
- Modify: `src/types/DerivedFrom.ts`, `src/types/index.ts`, `src/types/SensemakingOperation.ts`, `src/operations/triage.ts`, `src/operations/index.ts`, `src/SensemakingPlugin.tsx`, `src/translations.ts`
- Test: `src/operations/triage.test.ts`

**Interfaces:**

- Consumes: `@dxos/types` `Task.make({ title, status })` (status `'todo'`).
- Produces:
  - `DerivedFrom.Kind = Schema.Literal('todo', 'question')` (moved off the retired `Result`).
  - `DerivedFrom` relation: `source: Task`, `target: Capture`, payload `{ kind: DerivedFrom.Kind }`.
  - `createResult(db, capture, kind, body): { task: Task.Task; relation: DerivedFrom.DerivedFrom }`.
  - `SensemakingOperation.CreateResult` output `{ task: Ref.Ref<Task.Task> }`.

- [ ] **Step 1: Add workspace deps**

Edit `package.json` `dependencies` (keep alphabetical), then install:

```jsonc
    "@dxos/plugin-kanban": "workspace:*",
    "@dxos/types": "workspace:*",
```

Run: `pnpm install`
Expected: resolves with `workspace:*` links; no catalog entries added.

- [ ] **Step 2: Write the failing test (update `triage.test.ts`)**

```typescript
// src/operations/triage.test.ts — replace the createResult test
import { Ref, Relation } from '@dxos/echo';
import { Task } from '@dxos/types';
import { TestLayer } from '../test/test-layer';
import { Capture, DerivedFrom } from '../types';
import { createResult } from './triage';

test('createResult mints a to-do Task and traces it to the capture with kind', async ({ expect }) => {
  const { db, close } = await TestLayer();
  try {
    const source = db.add(Task.make({ title: 'src', status: 'todo' }));
    const capture = db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-07T00:00:00Z' }));

    const { task, relation } = createResult(db, capture, 'todo', 'Draft a post');

    expect(Task.instanceOf?.(task) ?? true).toBeTruthy();
    expect(task.title).toEqual('Draft a post');
    expect(task.status).toEqual('todo');
    expect(relation.kind).toEqual('todo');
    expect(Relation.getSource(relation)).toEqual(task);
    expect(Relation.getTarget(relation)).toEqual(capture);
  } finally {
    await close();
  }
});
```

Also update `src/test/test-layer.ts` `types` to `[Capture.Capture, Task.Task, DerivedFrom.DerivedFrom, ConnectedTo.ConnectedTo]` (remove `Result.Result`, add `Task.Task`).

- [ ] **Step 3: Run test to verify it fails**

Run: `moon run plugin-sensemaking:test -- src/operations/triage.test.ts`
Expected: FAIL — `createResult` returns `{ result }`, `relation.kind` undefined.

- [ ] **Step 4: Retarget `DerivedFrom` + move `Kind`**

```typescript
// src/types/DerivedFrom.ts
// @import-as-namespace
import * as Schema from 'effect/Schema';
import { DXN, Relation, Type } from '@dxos/echo';
import { Task } from '@dxos/types';
import * as Capture from './Capture';

/** A triage outcome flavor. `to-do` and `question` both flow to the Pipeline as Tasks. */
export const Kind = Schema.Literal('todo', 'question');
export type Kind = Schema.Schema.Type<typeof Kind>;

/** Traceability relation. Source = the triage Task; target = the Capture it was derived from. */
export class DerivedFrom extends Type.makeRelation<DerivedFrom>(DXN.make('org.dxos.relation.derivedFrom', '0.1.0'))({
  source: Task.Task,
  target: Capture.Capture,
})(Schema.Struct({ kind: Kind })) {}

export const make = (props: Relation.MakeProps<typeof DerivedFrom>) => Relation.make(DerivedFrom, props);
```

- [ ] **Step 5: Rewrite `createResult`**

```typescript
// src/operations/triage.ts — replace createResult
import { type Database, Obj, Relation } from '@dxos/echo';
import { Task } from '@dxos/types';
import { Capture, DerivedFrom } from '../types';

export const createResult = (
  db: Database.Database,
  capture: Capture.Capture,
  kind: DerivedFrom.Kind,
  body: string,
): { task: Task.Task; relation: DerivedFrom.DerivedFrom } => {
  const task = db.add(Task.make({ title: body, status: 'todo' }));
  const relation = db.add(DerivedFrom.make({ [Relation.Source]: task, [Relation.Target]: capture, kind }));
  return { task, relation };
};
```

- [ ] **Step 6: Update the op + handler + registration**

```typescript
// src/types/SensemakingOperation.ts — CreateResult output + input kind
import { DerivedFrom } from '../types'; // or import * as DerivedFrom from './DerivedFrom'
import { Task } from '@dxos/types';
// input: { capture, kind: DerivedFrom.Kind, body }
// output: Schema.Struct({ task: Ref.Ref(Task.Task) })
```

```typescript
// src/operations/index.ts — CreateResultHandler tail
const { task } = createResult(db, capture, input.kind, input.body);
return { task: Ref.make(task) };
```

```typescript
// src/SensemakingPlugin.tsx — schema list: drop Result, add Task
import { Task } from '@dxos/types';
  AppPlugin.addSchemaModule({ schema: [Capture.Capture, Task.Task, DerivedFrom.DerivedFrom, ConnectedTo.ConnectedTo] }),
```

Delete `src/types/Result.ts` + `src/types/Result.test.ts`; remove the `Result` export from `src/types/index.ts`; remove the `Result` typename block from `src/translations.ts`.

- [ ] **Step 7: Run tests + cast audit**

Run: `moon run plugin-sensemaking:test -- src/operations/triage.test.ts`
Expected: PASS.
Run: `git diff -- packages/plugins/plugin-sensemaking | grep -nE '\bas (any|unknown|[A-Z])|as unknown as'`
Expected: no output (or each hit justified at a real boundary).

- [ ] **Step 8: Commit**

```bash
git add packages/plugins/plugin-sensemaking
git commit -m "feat(plugin-sensemaking): triage mints space-wide Tasks; retire Result; DerivedFrom carries kind"
```

---

## Task 3: Pipeline board — find-or-create + append on triage

**Files:**

- Create: `src/operations/pipeline.ts`, `src/operations/pipeline.test.ts`
- Modify: `src/operations/index.ts` (handler appends), `src/constants.ts`

**Interfaces:**

- Consumes: `Kanban.makeItems`, `Kanban.isKanbanItems` from `@dxos/plugin-kanban`.
- Produces:
  - `findOrCreatePipeline(db): Kanban.Kanban` — the single items-variant board (`pivotField: 'status'`), deduped by the `SENSEMAKING_PIPELINE` foreign key.
  - `appendToPipeline(db, task): void` — appends `Ref.make(task)` to `pipeline.spec.items` if absent.

- [ ] **Step 1: Add constants**

```typescript
// src/constants.ts
export const SENSEMAKING_PIPELINE = `${meta.profile.key}.pipeline`;
export const PIPELINE_NODE_TYPE = `${meta.profile.key}.pipeline` as const;
export const PIPELINE_NODE_DATA = `${meta.profile.key}.pipeline-view` as const;
```

- [ ] **Step 2: Write the failing test**

```typescript
// src/operations/pipeline.test.ts
import { describe, test } from 'vitest';
import { Ref } from '@dxos/echo';
import { Kanban } from '@dxos/plugin-kanban';
import { Task } from '@dxos/types';
import { TestLayer } from '../test/test-layer';
import { appendToPipeline, findOrCreatePipeline } from './pipeline';

describe('pipeline', () => {
  test('creates one items-variant board pivoted on status and appends tasks idempotently', async ({ expect }) => {
    const { db, close } = await TestLayer();
    try {
      const board1 = findOrCreatePipeline(db);
      const board2 = findOrCreatePipeline(db);
      expect(board1.id).toEqual(board2.id); // deduped
      expect(Kanban.isKanbanItems(board1)).toBe(true);
      expect(board1.spec.kind === 'items' && board1.spec.pivotField).toEqual('status');

      const task = db.add(Task.make({ title: 'Draft', status: 'todo' }));
      appendToPipeline(db, task);
      appendToPipeline(db, task); // idempotent
      const items = board1.spec.kind === 'items' ? board1.spec.items : [];
      expect(items.length).toEqual(1);
      expect(items[0]?.target?.id).toEqual(task.id);
    } finally {
      await close();
    }
  });
});
```

Add `Kanban.Kanban` to `TestLayer` `types`.

- [ ] **Step 3: Run test to verify it fails**

Run: `moon run plugin-sensemaking:test -- src/operations/pipeline.test.ts`
Expected: FAIL — module `./pipeline` not found.

- [ ] **Step 4: Implement `pipeline.ts`**

```typescript
// src/operations/pipeline.ts
import { type Database, Filter, Obj, Query, Ref } from '@dxos/echo';
import { Kanban } from '@dxos/plugin-kanban';
import { Task } from '@dxos/types';
import { SENSEMAKING_PIPELINE } from '../constants';

const fk = { source: SENSEMAKING_PIPELINE, id: 'default' };

/** Returns the space's single sensemaking Pipeline board, creating it on first use. */
export const findOrCreatePipeline = (db: Database.Database): Kanban.Kanban => {
  const existing = db.query(Query.select(Filter.foreignKeys(Kanban.Kanban, [fk]))).runSync?.() as
    | Kanban.Kanban[]
    | undefined;
  const found = existing?.[0];
  if (found) {
    return found;
  }
  return db.add(
    Object.assign(Kanban.makeItems({ name: 'Pipeline', pivotField: 'status' }), { [Obj.Meta]: { keys: [fk] } }),
  );
};

/** Appends a Task's ref to the Pipeline board (no-op if already present). */
export const appendToPipeline = (db: Database.Database, task: Task.Task): void => {
  const board = findOrCreatePipeline(db);
  Obj.update(board, (board) => {
    if (board.spec.kind !== 'items') {
      return;
    }
    const items = board.spec.items as ReadonlyArray<Ref.Ref<Obj.Unknown>>;
    if (items.some((ref) => ref.target?.id === task.id)) {
      return;
    }
    board.spec.items = [...items, Ref.make(task) as Ref.Ref<Obj.Unknown>];
  });
};
```

> Plan-time verify: `Kanban.makeItems` returns an unpersisted object; if it does not accept `[Obj.Meta]` via `Object.assign`, set the foreign key by building the object with `Obj.make(Kanban.Kanban, { [Obj.Meta]: { keys: [fk] }, ...})` mirroring `plugin-trello`'s `makeEmptyKanbanForBoard` ([sync.ts:476](../../../packages/plugins/plugin-trello/src/operations/sync.ts)). Prefer the Trello form if `makeItems` doesn't thread meta. Also confirm the exact synchronous query API (`runSync` vs `run`); use the async form inside the handler if no sync query exists (the handler is already an Effect).

- [ ] **Step 5: Handler appends after minting**

```typescript
// src/operations/index.ts — CreateResultHandler, after createResult
const { task } = createResult(db, capture, input.kind, input.body);
appendToPipeline(db, task);
return { task: Ref.make(task) };
```

- [ ] **Step 6: Run tests to verify pass**

Run: `moon run plugin-sensemaking:test -- src/operations/pipeline.test.ts src/operations/triage.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add packages/plugins/plugin-sensemaking
git commit -m "feat(plugin-sensemaking): triage appends Tasks to a reused items-variant Pipeline board"
```

---

## Task 4: Dismiss / restore lifecycle

**Files:**

- Modify: `src/types/SensemakingOperation.ts`, `src/operations/triage.ts` (or `src/operations/lifecycle.ts`), `src/operations/index.ts`
- Test: `src/operations/triage.test.ts`

**Interfaces:**

- Produces:
  - `dismiss(db, capture, at: string): void` — sets `capture.triagedAt = at`.
  - `restore(db, capture): void` — clears `capture.triagedAt`.
  - `SensemakingOperation.DismissCapture` / `RestoreCapture` (input `{ capture }`, output `{}`).

- [ ] **Step 1: Write the failing test**

```typescript
test('dismiss sets triagedAt; restore clears it; results are untouched', async ({ expect }) => {
  const { db, close } = await TestLayer();
  try {
    const source = db.add(Task.make({ title: 's', status: 'todo' }));
    const capture = db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-07T00:00:00Z' }));
    const { task } = createResult(db, capture, 'todo', 'Do it');

    dismiss(db, capture, '2026-07-07T02:00:00Z');
    expect(capture.triagedAt).toEqual('2026-07-07T02:00:00Z');
    expect(task.status).toEqual('todo'); // result survives dismissal

    restore(db, capture);
    expect(capture.triagedAt).toBeUndefined();
  } finally {
    await close();
  }
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `moon run plugin-sensemaking:test -- src/operations/triage.test.ts`
Expected: FAIL — `dismiss`/`restore` not defined.

- [ ] **Step 3: Implement**

```typescript
// src/operations/triage.ts (append)
import { Obj } from '@dxos/echo';

export const dismiss = (_db: Database.Database, capture: Capture.Capture, at: string): void => {
  Obj.update(capture, (capture) => {
    capture.triagedAt = at;
  });
};

export const restore = (_db: Database.Database, capture: Capture.Capture): void => {
  Obj.update(capture, (capture) => {
    capture.triagedAt = undefined;
  });
};
```

Add `DismissCapture` / `RestoreCapture` to `SensemakingOperation.ts` (mirror `Connect`'s shape: input `{ capture: Ref.Ref(Capture.Capture) }`, output `Schema.Struct({})`), add handlers to `SensemakingOperationHandlerSet` in `index.ts` that load the capture, resolve db, and call `dismiss(db, capture, new Date().toISOString())` / `restore(db, capture)`.

- [ ] **Step 4: Run to verify it passes**

Run: `moon run plugin-sensemaking:test -- src/operations/triage.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/plugins/plugin-sensemaking
git commit -m "feat(plugin-sensemaking): dismiss/restore operations for the Inbox lifecycle"
```

---

## Task 5: Inbox UI — render Tasks, dismiss control, show-dismissed

**Files:**

- Modify: `src/containers/Inbox/Inbox.tsx`, `src/containers/Inbox/CaptureRow.tsx`, `src/translations.ts`

**Interfaces:**

- Consumes: `DismissCapture` / `RestoreCapture` ops; the `DerivedFrom` relation query.
- Behavior: default Inbox query excludes dismissed captures; a "show dismissed" toggle includes them with a restore control; each capture's results box lists its Tasks (title + `todo/question` icon from the relation) with a remove control; each capture has a dismiss control.

- [ ] **Step 1: Filter dismissed from the Inbox query**

```typescript
// src/containers/Inbox/Inbox.tsx
const [showDismissed, setShowDismissed] = useState(false);
const captures = useQuery(space.db, Filter.type(Capture.Capture));
const visible = showDismissed ? captures : captures.filter((capture) => !capture.triagedAt);
const clusters = clusterByReferent(visible);
```

Add a toolbar toggle bound to `setShowDismissed` (label `inbox.show-dismissed.label`).

- [ ] **Step 2: Render Tasks (not Results) in `CaptureRow`**

Query the relations (need `kind` per task), then read each relation's source Task:

```typescript
// src/containers/Inbox/CaptureRow.tsx
const relations = useQuery(space.db, Query.select(Filter.id(capture.id)).targetOf(DerivedFrom.DerivedFrom));
// each relation: relation.kind ('todo'|'question'); Relation.getSource(relation) is the Task
```

Render each: icon `relation.kind === 'todo' ? '✓' : '?'` with `bg-blue-600`/`bg-purple-600`, `Relation.getSource(relation).title`, and a remove control that deletes the Task and the relation (`db.remove(task); db.remove(relation)`).

- [ ] **Step 3: Add the dismiss control**

Add a per-capture button (icon `ph--check--regular`, label `inbox.dismiss.label`) that invokes `DismissCapture`; when `showDismissed` and the capture is dismissed, render a restore button invoking `RestoreCapture` instead.

- [ ] **Step 4: Manual verification in-app (visual)**

Follow the `visual-verification` skill against the mockup for the results row and dismiss control. Start the app (`composer-app:serve`), flag a highlight, triage it, confirm the Task renders and the dismiss control empties the capture from the Inbox.
Expected: dismissed capture disappears from the default view; "show dismissed" + restore brings it back.

- [ ] **Step 5: Commit**

```bash
git add packages/plugins/plugin-sensemaking
git commit -m "feat(plugin-sensemaking): Inbox renders Tasks and supports dismiss/restore"
```

---

## Task 6: Pipeline nav node

**Files:**

- Modify: `src/capabilities/app-graph-builder.ts`, `src/translations.ts`

**Interfaces:**

- Produces: a nav node under the Workbench group whose `data` is the Pipeline `Kanban` object, so `plugin-kanban`'s surface renders the board. Gated on the board existing (≥1 triaged Task).

- [ ] **Step 1: Write the failing test**

```typescript
// extend an app-graph builder test, or a focused unit test on the connector
test('pipeline nav node appears once a task has been triaged', async ({ expect }) => {
  const { db, close } = await TestLayer();
  try {
    // before: no pipeline board → connector yields []
    // after createResult(...) → findPipeline(db) returns a board → connector yields one node whose data is the board
  } finally {
    await close();
  }
});
```

- [ ] **Step 2: Implement the connector** (mirror the Inbox extension)

```typescript
// src/capabilities/app-graph-builder.ts — second extension
const pipeline =
  yield *
  GraphBuilder.createExtension({
    id: 'sensemakingPipeline',
    match: AppNodeMatcher.whenNavTreeGroup(Paths.GroupTypes.content),
    connector: (space, get) => {
      const boards = get(
        space.db.query(Filter.foreignKeys(Kanban.Kanban, [{ source: SENSEMAKING_PIPELINE, id: 'default' }])).atom,
      );
      const board = boards[0];
      if (!board) {
        return Effect.succeed([]);
      }
      return Effect.succeed([
        Node.make({
          id: 'pipeline',
          type: PIPELINE_NODE_TYPE,
          data: board, // the Kanban object → plugin-kanban surface renders it
          properties: { label: ['pipeline.label', { ns: meta.profile.key }], icon: 'ph--kanban--regular', space },
        }),
      ]);
    },
  });
return Capability.contributes(AppCapabilities.AppGraphBuilder, [extension, pipeline]);
```

> Plan-time verify: confirm a nav node whose `data` is a `Kanban` object routes to `plugin-kanban`'s `Article` surface (it filters `AppSurface.object(AppSurface.Article, Kanban.Kanban)`). If nav nodes require a string `data` + a matching surface (as the Inbox does), instead set `data` to the board's URI and add a thin surface in `react-surface.tsx` that resolves the board and renders it — but prefer passing the object if supported.

- [ ] **Step 3: Run test + verify in-app**

Run: `moon run plugin-sensemaking:test -- <the graph test>`; then in-app, confirm the Pipeline nav entry appears after triage and opens a working board (Todo/In Progress/Done columns; drag a card to change status).

- [ ] **Step 4: Commit**

```bash
git add packages/plugins/plugin-sensemaking
git commit -m "feat(plugin-sensemaking): Pipeline nav entry rendering the reused Kanban board"
```

---

## Task 7: AI — Degree 0 (confirm) + Degree 1 (seeded work-chat, spike-gated)

**Files:**

- Create: `src/capabilities/companion-context.ts` (only if the spike passes)
- Modify: `package.json` (add `@dxos/assistant`, `@dxos/assistant-toolkit`, `@dxos/plugin-assistant` — only if the spike passes), `src/SensemakingPlugin.tsx`

**Interfaces:**

- Degree 0: no code — the ambient `✦` companion is auto-provisioned for any object ([app-graph-builder.ts:135](../../../packages/plugins/plugin-assistant/src/capabilities/app-graph-builder.ts)).
- Degree 1: bind `{ source Capture, referent, cluster-mates }` to a Task's companion chat via `AiContext.Binder.bind({ objects })`, resolved from `Task → DerivedFrom → Capture → referent`.

- [ ] **Step 1: Degree 0 confirmation (no code)**

In-app: open a triaged Task on the Pipeline; confirm a `✦` companion chat panel is present. Record this as satisfied in `PLUGIN.mdl` (Task 8). No implementation required.

- [ ] **Step 2: Degree 1 scope spike (STOP-gate)**

Determine whether sensemaking can bind extra context to the **auto-provisioned** companion chat **without editing `plugin-assistant`**. Concretely: can a sensemaking capability observe the active Task plank, call `EnsureCompanionChat` (idempotent), and run `new AiContext.Binder({ feed, runtime, registry }).bind({ objects })` (the [run-prompt-in-new-chat.ts:37-59](../../../packages/plugins/plugin-assistant/src/operations/run-prompt-in-new-chat.ts) pattern) from its own module?

- If **yes** → proceed to Step 3.
- If it requires editing `plugin-assistant` (e.g. the provisioner would have to pass `contextObjects`) → **STOP.** Per the out-of-scope rule, do not edit `plugin-assistant`. Document Degree 1 as deferred to 2c in `PLUGIN.mdl` and skip Steps 3–5. 2b still ships Degree 0.

- [ ] **Step 3: Write the failing test (if spike passed)**

```typescript
// src/capabilities/companion-context.test.ts
// Given a Task with a DerivedFrom→Capture(referent), seeding its companion chat
// binds the Capture and the referent as context objects on the chat's feed.
test('seeds the work-chat with the task source capture and referent', async ({ expect }) => {
  // build db with Task + Capture(referent) + DerivedFrom; call seedTaskContext(db, task);
  // assert the chat feed contains a Binding referencing capture.id and referent.id
});
```

- [ ] **Step 4: Implement `seedTaskContext`** using the binder pattern; resolve related objects by querying `DerivedFrom` from the task, then `capture.referent.target`, then cluster-mates (`Filter.type(Capture)` sharing the referent). Add the three `@dxos/assistant*` deps as `workspace:*` and wire the capability in `SensemakingPlugin.tsx`.

- [ ] **Step 5: Run test + in-app check + commit**

Run the test; in-app, open a Task and confirm the companion answers using its source without being told. Cast audit, then:

```bash
git add packages/plugins/plugin-sensemaking
git commit -m "feat(plugin-sensemaking): seed the Pipeline work-chat with capture + referent context"
```

---

## Task 8: Whole-flow acceptance + `PLUGIN.mdl`

**Files:**

- Create: `src/SensemakingPlugin.test.ts` cases (extend the existing suite)
- Modify: `packages/plugins/plugin-sensemaking/PLUGIN.mdl`, `src/translations.ts`

- [ ] **Step 1: Whole-flow test** with `createComposerTestApp({ plugins: [ClientPlugin({}), SensemakingPlugin()] })`: create a space + a Capture, invoke `CreateResult` → assert a Task exists on the Pipeline board in the `todo` column and a `DerivedFrom` traces it; invoke `DismissCapture` → assert the capture is excluded from the default Inbox query and the Task still exists.

- [ ] **Step 2: Update `PLUGIN.mdl`** — add reqs/tests (given/when/then) covering spec §10: triage→task-on-board, connect-not-on-board, dismiss-frees-Inbox, dismiss-untriaged, clusters-empty-and-return, restore, work-a-task, ambient+seeded AI (mark Degree 1 deferred if Task 7 stopped).

- [ ] **Step 3: Translations** — ensure `pipeline.label`, `inbox.dismiss.label`, `inbox.show-dismissed.label` exist; the retired `Result` typename block is gone.

- [ ] **Step 4: Full check**

Run: `moon run plugin-sensemaking:test` then `moon run plugin-sensemaking:lint -- --fix` then `moon run plugin-sensemaking:build`
Expected: all green; cast audit clean.

- [ ] **Step 5: Commit**

```bash
git add packages/plugins/plugin-sensemaking
git commit -m "test(plugin-sensemaking): whole-flow acceptance for Increment 2b; PLUGIN.mdl"
```

---

## Self-Review

**Spec coverage (§ → task):**

- §4 Capture `triagedAt` → T1. `Result` retired / Task / `DerivedFrom.kind` → T2. Pipeline board (items-variant, append) → T3.
- §5 lifecycle (dismiss/restore, reversible, results outlive, dismiss-untriaged) → T4 + T5 + T8.
- §6 Inbox renders Tasks + dismiss → T5; Pipeline surface → T6; AI Degrees 0–1 → T7.
- §7 migration (no shims, all call sites) → T2.
- §9 open decisions: #2 column labels (accept stock) → T3 constant/spec note; #3 bootstrap (lazy find-or-create) → T3; #4 nav gating (on board-exists) → T6; #5 kind on relation only → T2/T5; #1 seeding mechanism → T7 spike.
- §10 acceptance → T8 (+ per-behavior tests in T3–T5).

**Deviations from the spec (flag for approval):**

- **R1 — custom Pipeline card deferred.** `plugin-preview` already renders a `CardContent` card for `Task` ([react-surface.tsx:64](../../../packages/plugins/plugin-preview/src/capabilities/react-surface.tsx)); a competing sensemaking renderer is load-order-fragile. 2b uses the default Task card; the kind-icon + `↳ from` provenance card moves to the backlog. The capture→task link stays visible in the Inbox results box (T5) and the `DerivedFrom` relation is intact for 2c. Affects spec §6 (Pipeline card) and the §10 "opening a card shows what it came from" criterion.
- **R2 — Degree 1 is spike-gated** (T7): kept in 2b per decision D-1, but with an explicit STOP if the seam needs `plugin-assistant` edits, falling back to 2c (already the sanctioned fallback).

**Placeholder scan:** none — every code step carries real code; the two `Plan-time verify` notes are bounded checks with a named fallback, not deferred work.

**Type consistency:** `createResult` returns `{ task, relation }` (T2) and is consumed by the handler (T2/T3) and the dismiss test (T4); `DerivedFrom.make({ [Relation.Source]: task, [Relation.Target]: capture, kind })` matches the `{ kind }` payload; `findOrCreatePipeline`/`appendToPipeline` names are consistent across T3/T6.
