# plugin-sensemaking — Increment 2b: triage → Tasks → Pipeline (with Inbox lifecycle)

- **Date:** 2026-07-07
- **Status:** Design approved (brainstorm complete). Next step: implementation plan.
- **Builds on:** Increment 1 (`2026-07-06-sensemaking-increment-1-design.md`) — capture → Inbox → manual triage.
- **Arc:** `2026-07-06-workbench-concept.md`. **Sole visual reference:** `2026-07-06-workbench-mockup.html` (stage 4 = the Pipeline).
- **Settles:** the backlog's open **Inbox-lifecycle question** (`2026-07-07-workbench-backlog.md` → Q) — resolved here because it defines "done".
- **Decisions locked in brainstorm:** dismiss-lifecycle (stance: explicit dismiss) · A (triage mints space-wide Tasks; `Result` retired) · B (Pipeline = items-variant Kanban) · C (todo/question flavor on `DerivedFrom`) · D (2b reaches AI Degrees 0–1).

---

## 1. Goal

Close the Inbox-emptying loop end-to-end, in-app:

> **flag → Inbox (cluster) → triage into Tasks + connections → Tasks land on the Pipeline → move Todo → Working → Done → dismiss the capture.**

All paths are manual, **plus** the ambient AI companion that is already free on every object, and a context-seeded work chat on Pipeline tasks. The Inbox becomes a workable queue (things leave it); triage output becomes real, space-wide work.

## 2. The spine (the organizing principle)

One primitive recurs at every stage: **select a unit → produce artifacts from it → by hand first, AI-in-a-chat later.** It has two bindings:

| Binding    | Unit      | Artifacts           | Surface       | Manual (2b)              | AI (later)                                                    |
| ---------- | --------- | ------------------- | ------------- | ------------------------ | ------------------------------------------------------------- |
| **Triage** | a Capture | Tasks + connections | Inbox card    | `+ result`               | seeded proposal + learning loop (2c)                          |
| **Work**   | a Task    | the worked output   | Pipeline card | you do it, move the card | ambient chat (Degree 0, 2b); seeded work chat (Degree 1 → 2c) |

The **same ambient companion chat** is the shared surface at both levels (§3, §6). 2b builds the two _manual_ paths and the _free/seeded_ AI; 2c teaches the companion to **propose and learn**. We **name** the spine here but do **not** abstract it in code yet — only manual instances exist, and 2c's AI binding is the second concrete instance that will reveal the real seam. Abstract when there are two, not one.

## 3. Reuse stance — sensemaking builds nothing generic

The Pipeline and its AI are assembled from primitives Composer already has. Sensemaking is _one instance_ of space-wide task work, not the owner of a board.

- **Tasks are space-wide.** `org.dxos.type.task` ([`packages/sdk/types/src/types/Task.ts:19`](../../../packages/sdk/types/src/types/Task.ts)) — `title · status(todo/in-progress/done) · priority · assigned · estimate · description · project`. `plugin-table` defaults a Task table per space; `plugin-linear`/`plugin-trello` sync issues _into ECHO as a Task_. Its `status` single-select **is** the board pivot. Triage mints these.
- **The board is generic.** `plugin-kanban`'s **items-variant** ([`Kanban.ts:55`](../../../packages/plugins/plugin-kanban/src/types/Kanban.ts)) owns its cards as an explicit `spec.items: Ref<Unknown>[]`, pivoting on a property path. It exists _for_ sync integrations. The Pipeline is `Kanban.makeItems({ name, pivotField: 'status' })`; triage **appends** the new Task's ref — the exact move `plugin-trello` makes at [`sync.ts:212`](../../../packages/plugins/plugin-trello/src/operations/sync.ts). No query-filter, no marker on the generic Task.
- **The companion chat is universal and free.** The `companionChat` graph extension matches `whenNonChatObject` ([`app-graph-builder.ts:135`](../../../packages/plugins/plugin-assistant/src/capabilities/app-graph-builder.ts)); a chat is auto-provisioned for any open plank via `Chat.CompanionTo`. Opening a Task or Capture already yields a ✦ chat with zero sensemaking code.

**Sensemaking owns only:** the `Capture` envelope, the `DerivedFrom`/`ConnectedTo` relations, the Inbox surface, the triage operations, and the Pipeline board's bootstrap + card renderer.

## 4. Data model (deltas from Increment 1)

- **`Capture`** — add `triagedAt?: string`. A capture is _in the Inbox_ iff this is unset. (Everything else — `source`, `referent?`, `flaggedAt`, `note?`, `tags?` — unchanged.)
- **`Result`** — **retired** (`org.dxos.type.result` deleted). Mapping: `body → Task.title`, `kind → DerivedFrom.kind`.
- **`Task`** — reuse `org.dxos.type.task`. Triage creates one with `status: 'todo'` and the body as `title`. Space-wide; also appears in the space Task table.
- **`DerivedFrom`** — retarget `source: Result → Task`; add payload `kind: 'todo' | 'question'` (the flavor the retired `Result.kind` carried). Target stays `Capture`. This is the traceability edge the Pipeline card reads for provenance and icon.
- **`ConnectedTo`** — **unchanged.** Connect stays a relation (`Capture → target`), never a Task, never on the board.
- **Pipeline board** — one items-variant `Kanban` per space, owned by the Workbench, `pivotField: 'status'`. Membership = the Task refs triage has appended.

## 5. Inbox lifecycle — the "done" semantics (settled)

The blocker from the backlog, resolved:

- **Explicit dismiss** (processing ≠ producing results). A dedicated "dismiss / triaged" gesture clears a capture from the Inbox, independent of whether it produced any results.
- **Unit = the capture.** The cluster/document is _derived_: it disappears when its last un-dismissed capture is dismissed, and reappears if a new capture later lands on the same referent (showing only the new one). No separate document-level state.
- **Dismiss is allowed on an untriaged capture** — "I looked, nothing here" is a valid outcome and needs no fake result.
- **Reversible, no auto-return** — a dismissed capture can be restored (undo + a "show dismissed" affordance), but never returns on its own.
- **Results outlive dismissal** — dismissing a capture never touches its Tasks or their board position. That decoupling is the whole point of the stance.

## 6. Surfaces & journey

- **Inbox** (existing surface, extended): each capture gains a **dismiss** control; its results box now lists the capture's **Tasks** (resolved via `DerivedFrom`), each with the ✓ to-do / ? question icon from `DerivedFrom.kind`; `+ result` mints Tasks (to-do/question) or a connect relation.
- **Pipeline** (new nav entry under **Workbench**): the items-variant Kanban, rendered with `plugin-kanban`'s board components. Cards are Tasks; columns derive from `Task.status` (stock labels **Todo / In Progress / Done** — the mockup's "To work / Working / Done" wording would require forking the Task schema, so it's a deferred nicety); dragging a card between columns sets `Task.status`. The card uses the **default Task card** (title + status): a bespoke card with the kind icon and a `↳ from <source> · <referent>` provenance line is **deferred** (a `CardContent` renderer for `Task` is owned globally by `plugin-preview`, so overriding it is out of scope here). The capture→task link stays visible in the **Inbox** results box, and the `DerivedFrom` relation remains available for 2c's work chat.
- **Companion** (Degree 0, free): opening any Task or Capture yields the ambient ✦ chat — no sensemaking code; it's auto-provisioned for any object. **Degree 1** (seeding the work chat with the task's source Capture + referent through `DerivedFrom`) is **deferred to 2c**: the plan-time spike found the only sensemaking-side seam is a fragile ~150-line duplication of `plugin-assistant`'s companion-chat provisioner, so seeding is built properly with 2c's chat work instead.

## 7. The migration (Result → Task) — the one real lift

Retire `Result`; retarget `DerivedFrom`; rewrite the `CreateResult` operation to mint a `Task` (status `todo`, title from body), write the `DerivedFrom` edge with `kind`, and **append the Task's ref to the Pipeline board**; update the Inbox to render Tasks instead of Results. **No compatibility shims** — update every call site in the same change (per repo rule). Entirely in-scope (all `plugin-sensemaking`). Existing dev-only `Result` instances are disposable; confirm at plan time whether any data migration is warranted (expected: none).

## 8. Non-goals / deferred

- **2c (AI Degrees 2–4):** the seeded **triage proposal** (`generateObject`), **approve-to-persist** (confirm gate creating results from chat), and the **learning loop**. These are the novel, precedent-less parts.
- **Inc-2+ backlog:** Inbox filters, single-document zoom under a Sources nav, the second origin link (Readwise whole-doc URL), the foot-row tag/`+result` layout fix.
- **Named sensemaking stages** — columns stay To work / Working / Done for now.

## 9. Open decisions to confirm at plan time

1. **Degree-1 seeding mechanism.** _Resolved at plan time → deferred to 2c._ The spike found no clean sensemaking-side seam (no object-context annotation the provisioner honors; the surface slot renders one candidate; the only path is duplicating ~150 lines of `plugin-assistant`'s deck-watching provisioner). 2b ships the free Degree 0 companion; Degree 1 lands with 2c's chat work.
2. **Column labels.** Relabel the `status` single-select option titles to "To work / Working / Done" (mockup), or accept the stock "Todo / In Progress / Done".
3. **Pipeline board bootstrap.** Where/when the single items-variant Kanban is created — at space init, on first triage, or under a Workbench root — and how the nav entry finds it.
4. **Pipeline nav gating.** Does the Pipeline nav entry gate on ≥1 task (mirroring the Inbox gating on ≥1 capture), or always show?
5. **Question Tasks and status.** Confirm question-flavored Tasks still use the same `status` columns (the flavor rides only on `DerivedFrom.kind`, driving the icon, not a separate lane).

## 10. Acceptance (behavior-level)

- **Triage a to-do.** Given a flagged capture, when I triage it into a to-do, then a card for it appears in the Pipeline's first column, and the capture's results box in the Inbox lists the task it produced.
- **Triage a question.** Same, in the same first column; the question flavor is recorded on the traceability relation and shown in the Inbox results box.
- **Connect is not board work.** When I connect a capture to a project, then nothing new appears on the Pipeline (the connection is a relation).
- **Dismiss frees the Inbox.** When I dismiss a capture, then it leaves the Inbox, and any tasks it produced remain on the Pipeline in their current column.
- **Dismiss an untriaged capture.** When I dismiss a capture that produced nothing, then it leaves the Inbox and no task is created.
- **Clusters empty and return.** When I dismiss the last remaining capture under a referent, then that cluster disappears from the Inbox; when a new capture later arrives on the same referent, then the cluster reappears showing only the new capture.
- **Restore.** When I restore a dismissed capture, then it returns to the Inbox; a capture I never dismissed never returns on its own.
- **Work a task.** When I move a task to the final column, then it shows as done there, and the capture it came from (if still in the Inbox) is unaffected.
- **Ambient AI (Degree 0).** When I open a Pipeline task, then a companion chat is available. (Degree 1 — the chat opening already aware of the task's source capture and referent — is deferred to 2c.)
