//
// Copyright 2026 DXOS.org
//

import { Atom, Registry } from '@effect-atom/atom-react';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import { describe, test } from 'vitest';

import { Capabilities, Capability, CapabilityManager } from '@dxos/app-framework';
import { LayoutOperation } from '@dxos/app-toolkit';
import { Chat } from '@dxos/assistant-toolkit';
import { Operation } from '@dxos/compute';
import { Database, DXN, Feed, Ref } from '@dxos/echo';
import { EffectEx } from '@dxos/effect';
import { ASSISTANT_COMPANION_VARIANT, AssistantCapabilities, AssistantOperation } from '@dxos/plugin-assistant';
import { SpaceOperation } from '@dxos/plugin-space';
import { linkedSegment } from '@dxos/react-ui-attention';
import { Task } from '@dxos/types';

import { OpenAiTriageHandler } from './index';
import { TestLayer } from '../test/test-layer';
import { getCaptureNodeId } from '../paths';
import { Capture } from '../types';

const AI_TRIAGE_PROPOSAL_PROMPT =
  'Propose a triage of this capture into to-dos, questions, and connections. Show the split and ask me to approve or adjust before creating anything.';

const keyOf = (op: { meta: { key: unknown } }): string => DXN.getName(op.meta.key as any);

/**
 * Runs the `OpenAiTriage` handler against an in-memory db with a recording `Operation.Service`
 * (captures nested `Operation.invoke` calls) and a `Capability.Service` exposing the assistant
 * `State` atom. `EnsureCompanionChat` is stubbed to return the given `chat`/`persisted`, so the
 * handler's downstream behaviour is observable without standing up plugin-assistant/plugin-deck.
 */
const runTriage = async ({ persisted }: { persisted: boolean }) => {
  const { db, close } = await TestLayer();
  const source = db.add(Task.make({ title: 'src', status: 'todo' }));
  const capture = db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-08T00:00:00Z' }));
  const captureNodeId = getCaptureNodeId(db.spaceId, capture.id);

  // The transient companion chat that `EnsureCompanionChat` "returns" — unpersisted, since the
  // recording `Operation.Service` only captures it by identity (never adds it to the db).
  const chat = Chat.make({ feed: Ref.make(Feed.make()) });

  const calls: Array<{ key: string; input: unknown }> = [];
  const recordingOps = Effect.provideService(Operation.Service, {
    invoke: (op, ...args) => {
      const key = keyOf(op);
      calls.push({ key, input: args[0] });
      // Only `EnsureCompanionChat` has an output the handler reads; the rest are fire-and-forget.
      if (key === keyOf(AssistantOperation.EnsureCompanionChat)) {
        return Effect.succeed({ chat, persisted } as never);
      }
      return Effect.succeed(undefined as never);
    },
    schedule: () => Effect.succeed(undefined),
    invokePromise: () => Promise.resolve({ data: undefined as never }),
  });

  const registry = Registry.make();
  const stateAtom = Atom.make<AssistantCapabilities.AssistantState>({ currentChat: {}, pendingPrompts: {} }).pipe(
    Atom.keepAlive,
  );
  const manager = CapabilityManager.make({ registry });
  manager.contribute({ module: 'test', interface: Capabilities.AtomRegistry, implementation: registry });
  manager.contribute({ module: 'test', interface: AssistantCapabilities.State, implementation: stateAtom });

  await OpenAiTriageHandler.handler({ capture: Ref.make(capture) }).pipe(
    Effect.provide(Database.layer(db)),
    recordingOps,
    Effect.provide(Layer.succeed(Capability.Service, manager)),
    EffectEx.runAndForwardErrors,
  );

  return { calls, registry, stateAtom, capture, captureNodeId, chat, db, close };
};

// Unit-tests the OpenAiTriage orchestration in isolation: which operations it invokes (with which
// args) and the prompt it seeds. This deterministically pins the behavior the ✦ AI triage flow
// depends on — the prompt keyed by the capture's plank id (so the companion `ChatArticle` fires it),
// the capture plank + assistant companion opened by that same id, and (the regression this guards)
// persisting the transient companion chat so its conversation feed is resolvable before the prompt
// auto-fires. A transient chat's feed lives under an unpersisted chat; firing a request at it throws
// `EntityNotFoundError` on the feed (mirrors plugin-assistant's `ChatCompanion.handleSubmit`, which
// persists on manual submit — the auto-fire path skips it).
describe('OpenAiTriageHandler', () => {
  test('persists the transient companion chat, then seeds the prompt and opens the capture + companion', async ({
    expect,
  }) => {
    const { calls, registry, stateAtom, capture, captureNodeId, chat, close } = await runTriage({ persisted: false });
    try {
      // Prompt seeded, keyed by the capture's plank id (== the companion's attendableId).
      expect(registry.get(stateAtom).pendingPrompts[captureNodeId]).toEqual(AI_TRIAGE_PROPOSAL_PROMPT);

      // The full orchestration, in order: ensure the companion chat, persist it (add + relate +
      // select) so its feed is durable, then open the capture plank + assistant companion.
      expect(calls.map((call) => call.key)).toEqual([
        keyOf(AssistantOperation.EnsureCompanionChat),
        keyOf(SpaceOperation.AddObject),
        keyOf(SpaceOperation.AddRelation),
        keyOf(AssistantOperation.SetCurrentChat),
        keyOf(LayoutOperation.Open),
        keyOf(LayoutOperation.UpdateCompanion),
      ]);

      const call = (op: Parameters<typeof keyOf>[0]) => calls.find((entry) => entry.key === keyOf(op))!.input as any;
      expect(call(AssistantOperation.EnsureCompanionChat).companionTo).toEqual(capture);
      // The chat is persisted into the same space db and linked back to the capture it companions.
      expect(call(SpaceOperation.AddObject).object).toEqual(chat);
      expect(call(SpaceOperation.AddRelation)).toMatchObject({
        schema: Chat.CompanionTo,
        source: chat,
        target: capture,
      });
      expect(call(AssistantOperation.SetCurrentChat)).toMatchObject({ companionTo: capture, chat });
      expect(call(LayoutOperation.Open)).toEqual({ subject: [captureNodeId] });
      expect(call(LayoutOperation.UpdateCompanion)).toEqual({
        subject: linkedSegment(ASSISTANT_COMPANION_VARIANT),
      });
    } finally {
      await close();
    }
  });

  test('does not re-persist a companion chat that is already persisted', async ({ expect }) => {
    const { calls, close } = await runTriage({ persisted: true });
    try {
      const keys = calls.map((call) => call.key);
      // No add/relate/select when the chat already lives in the space; just open the plank + companion.
      expect(keys).not.toContain(keyOf(SpaceOperation.AddObject));
      expect(keys).not.toContain(keyOf(SpaceOperation.AddRelation));
      expect(keys).not.toContain(keyOf(AssistantOperation.SetCurrentChat));
      expect(keys).toEqual([
        keyOf(AssistantOperation.EnsureCompanionChat),
        keyOf(LayoutOperation.Open),
        keyOf(LayoutOperation.UpdateCompanion),
      ]);
    } finally {
      await close();
    }
  });
});
