# plugin-sensemaking — Increment 2c: AI triage + AI work

- **Date:** 2026-07-08
- **Status:** Design approved (brainstorm complete). Next step: implementation plan.
- **Builds on:** Increment 2b (`2026-07-07-sensemaking-increment-2b-pipeline-design.md`) — triage → Tasks → Pipeline, dismiss lifecycle, and the free Degree-0 ambient companion.
- **Arc:** `2026-07-06-workbench-concept.md` §2.7 ("two AI chats"). **Visual reference:** `2026-07-06-workbench-mockup.html` (stages 3–4).
- **Decisions locked in brainstorm:** scope = both chats, **learning loop deferred** · **triage is declarative** (a Skill auto-bound on `Capture`) · **work is an imperative seed** (an explicit action binds the source) · the Capture↔Task link stays the **`DerivedFrom` relation** (no Task subclass, no edge-object) · the work control is a **plank action**, not an on-card button (Design 1).

---

## 1. Goal

Give the two sensemaking surfaces their AI:

> **On a capture — `✦ AI triage`:** the AI proposes a to-do/question/connect split, you refine it in conversation, and on your approval it creates the results.
> **On a Pipeline task — `✦ Work with AI`:** a chat opens already holding the task's _source_ (the Capture it came from + that Capture's referent), so the AI does the work using the original material.

Both are the _same_ companion-chat primitive; they differ only in how they enter and how they get context — an asymmetry that follows directly from ownership (we own `Capture`, we do not own `@dxos/types` `Task`).

## 2. The spine — one chat primitive, two bindings (asymmetric by ownership)

|                   | **Triage** (on a `Capture`)                                                                                     | **Work** (on a `Task`)                                                                                                                 |
| ----------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Entry control     | **Button on the capture row** (`✦ AI triage`) — we render the Inbox row                                         | **Action in the task's plank header/menu** (`✦ Work with AI`) — we do _not_ render the Task card (`plugin-preview` owns it, per 2b R1) |
| How it gets smart | **Declarative** — a sensemaking Skill is auto-bound whenever a `Capture`'s companion opens (`SkillsAnnotation`) | **Imperative** — the action binds `[task, capture, referent]` into the chat explicitly                                                 |
| What the AI does  | proposes results; on approval calls `CreateResult`/`Connect` (the skill's tools)                                | drafts/answers using the bound source; the generic assistant suffices                                                                  |

The mockup's on-card `✦ work` button is intentionally _not_ built (would require owning the Task card — Design 2's board rework); `✦ Work with AI` is a plank action instead.

## 3. Reuse stance & the hard constraints (why the asymmetry is forced)

Grounded in a precedent sweep of the merged codebase:

- **A `Skill` is the native "AI capability" unit** (`org.dxos.type.skill`, `packages/core/compute/compute/src/Skill.ts`): `instructions` (system-prompt text) + `tools` (operations, via `Skill.toolDefinitions({ operations })`). Registered by a plugin via `AppCapabilities.SkillDefinition` + `AppPlugin.addSkillDefinitionModule`; published to the resolver by `plugin-routine`'s `registry-sync`. ("Blueprint" is the retired name for `Skill`.)
- **`SkillsAnnotation` is the only auto-by-type mechanism** (`packages/sdk/app-toolkit/src/echo/AppAnnotation.ts:17`): annotate a schema with skill keys and `plugin-assistant`'s companion auto-binds them whenever you open the ✦ chat for that type ([ChatCompanion.tsx:86,121-125](../../../packages/plugins/plugin-assistant/src/containers/ChatCompanion/ChatCompanion.tsx)). It carries **skills only**, and only for **types you own** (annotations are baked into the schema's `.pipe(...)` at class definition — there is no runtime "annotate a type you don't own").
- **There is no automatic way to pull a _related_ object into a chat.** The companion binds only the object itself; there is **no relation-following `Filter`** (only `childOf`/`type`/`foreignKeys`/`tag`/`text`); and the system prompt lists bound objects as **DXN+typename stubs, never expanding their fields or refs** ([format.ts:53-64](../../../packages/core/compute/assistant/src/request/format.ts)). So related context must be **bound explicitly**.
- **The precedented way to bind explicit context** is `RunPromptInNewChat({ objects, skills, ... })` ([run-prompt-in-new-chat.ts](../../../packages/plugins/plugin-assistant/src/operations/run-prompt-in-new-chat.ts)) or an `Instructions` bundle (`{ text, skills, objects }`); both feed `AiContext.Binder.bind({ objects })`.
- **Extending `Task` is unprecedented and off-direction.** No plugin subclasses/wraps a shared SDK type; sync connectors (linear/github/trello) use `Task` directly with `Obj.Meta.keys`, and DXOS's stated direction for "link a derived object back to another" is a **relation** ([linear sync.ts:56-63](../../../packages/plugins/plugin-linear/src/operations/sync.ts)). We keep `DerivedFrom`.

**Consequence:** triage can be declarative (Capture is ours → annotate it); work cannot (Task isn't ours → seed it imperatively). No `plugin-assistant` or `@dxos/types` edits in either path.

## 4. Data model (deltas from 2b)

- **New: a `SensemakingTriage` Skill** — key `org.dxos.skill.sensemaking.triage`; `instructions` describing the to-do/question/connect split and "propose, then on approval create the results"; `tools` = the existing `CreateResult` and `Connect` operations exposed via `Skill.toolDefinitions`. Registered via `addSkillDefinitionModule`.
- **`Capture` gains a `SkillsAnnotation`** listing the triage skill key (added to its schema `.pipe(...)`). No other field change.
- **`DerivedFrom` — unchanged** (source `Task`, target `Capture`, `{ kind }`). It is the edge the work action queries to find a task's source. No subclass, no promotion to an object.
- **`Task` — untouched** (reused as-is from `@dxos/types`).
- **(Optional) a `SensemakingWork` Skill** — only if work needs guidance beyond the generic assistant; the default assumption is **no work skill** (the generic assistant drafts/answers; the value is the _bound source_, not a skill). Flagged as a plan-time call.

## 5. Surfaces & journey

- **Inbox — `✦ AI triage` (new control on the capture row):** sits beside `+ result` / `Dismiss` (rows we render). Clicking it opens the capture's ✦ companion — where the triage skill is already bound — and elicits the proposal. You converse ("drop the question," "make the to-do about teams"); on your approval the AI calls `CreateResult`/`Connect`, so the results appear in the capture's results box and on the Pipeline. The **conversation is the confirm** — no separate approve-before-persist machinery.
- **Pipeline — `✦ Work with AI` (new plank action on a task):** opening a task plank exposes the action in its header/`…` menu (contributed via the graph-builder, the `plugin-trello` action pattern). It resolves the task's `DerivedFrom` → its source `Capture` (+ that capture's `referent`) and opens a chat with all of them bound. You say "draft it" and the AI works from the actual source passage.
- **Degree-0 ambient companion** (from 2b) is unchanged and remains available on every object; on a `Capture` it is now triage-capable even without the button (the annotation binds the skill).

## 6. Decisions log

1. **Both chats; learning loop deferred.** The edit-trains-future-proposals loop is the most novel/precedent-less piece; ship propose→approve→create first.
2. **Triage declarative, work imperative.** Forced by ownership (see §3): `Capture` is annotatable, `Task` is not.
3. **Keep `DerivedFrom` as a relation.** Subclassing/extending `Task` has no precedent and cuts against DXOS's relation-based direction; promoting the edge to an object wouldn't improve context-binding anyway (bound objects are stubs, not expanded).
4. **Conversation is the confirm.** The triage skill creates results via its tools when you approve in chat; no bespoke confirm-before-persist surface (there's no precedent for one, and the chat turn already gates it).
5. **Work control is a plank action, not an on-card button.** Accepted the reduced prominence to avoid owning the Task card (Design 2's board rework).

## 7. Non-goals / deferred

- **Learning loop** (edits train future triage proposals) — its own later increment.
- **Cluster-mates in the work seed** (other captures under the same referent) — the work seed binds the _direct_ source Capture + referent; binding cluster-mates is a flagged stretch (needs a small extra query), included only if cheap.
- **On-card `✦ work` button / Design 2** (Pipeline over sensemaking-owned result-objects) — not this increment.
- **A dedicated `SensemakingWork` skill** — assumed unnecessary; revisit only if plain-assistant work proves weak.

## 8. Open decisions to confirm at plan time

1. **Triage first-proposal seeding.** Does `✦ AI triage` open the companion and _auto-send_ a "propose a triage" first message (mockup behavior, needs a seeded prompt), or open it and let you type? Confirm the mechanism (companion + seeded message vs `RunPromptInNewChat`).
2. **Work chat vehicle.** `✦ Work with AI` via `RunPromptInNewChat` (fresh seeded chat) vs the task's ambient companion + an explicit `Binder.bind([capture, referent])`. Confirm which, and whether any work skill is bound.
3. **Cluster-mates:** in or out of the work seed.
4. **Triage tools:** confirm `CreateResult`/`Connect` are directly exposable as skill tools (`Skill.toolDefinitions({ operations })`) and that the model calling them produces the same Task+DerivedFrom+Pipeline-append as the manual path.
5. **Testing AI:** memoized-conversation fixtures via `AssistantTestLayer` (per the `testing-assistant-conversations` skill) for the triage propose→create flow.

## 9. Acceptance (behavior-level)

- **Triage proposes and creates.** Given a flagged capture, when I open `✦ AI triage` and approve the proposal, then the proposed to-dos/questions appear as results on the capture and on the Pipeline, and any connection is made — the same outcome as manual triage.
- **Triage is conversational.** When I tell the AI to change its proposal before approving, then only what I approved is created.
- **Triage needs no extra wiring per capture.** Given any capture, opening its ✦ chat makes triage available without a per-capture setup step.
- **Work opens with its source.** When I invoke `✦ Work with AI` on a Pipeline task, then the chat can draft/answer using the passage from the capture the task came from, without my pasting it in.
- **Work is reachable from the Pipeline.** The `✦ Work with AI` action is available on a task opened from the Pipeline.
- **No regression to 2b.** Manual triage, dismiss, and the board behave exactly as before; the ambient companion still opens on every object.
