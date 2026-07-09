//
// Copyright 2026 DXOS.org
//

import { Atom, Registry } from '@effect-atom/atom-react';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import { describe, test } from 'vitest';

import { Capabilities, Capability, CapabilityManager } from '@dxos/app-framework';
import { LayoutOperation } from '@dxos/app-toolkit';
import { Operation } from '@dxos/compute';
import { Database, DXN, Ref } from '@dxos/echo';
import { EffectEx } from '@dxos/effect';
import { ASSISTANT_COMPANION_VARIANT, AssistantCapabilities, AssistantOperation } from '@dxos/plugin-assistant';
import { linkedSegment } from '@dxos/react-ui-attention';
import { Task } from '@dxos/types';

import { OpenAiTriageHandler } from './index';
import { TestLayer } from '../test/test-layer';
import { getCaptureNodeId } from '../paths';
import { Capture } from '../types';

const AI_TRIAGE_PROPOSAL_PROMPT =
  'Propose a triage of this capture into to-dos, questions, and connections. Show the split and ask me to approve or adjust before creating anything.';

// Unit-tests the OpenAiTriage orchestration in isolation: which operations it invokes (with which
// args) and the prompt it seeds. A recording `Operation.Service` captures the nested `Operation.invoke`
// calls (EnsureCompanionChat / LayoutOperation.Open / UpdateCompanion — whose real handlers live in
// other plugins), and a `Capability.Service` provides the `AssistantCapabilities.State` atom so the
// pending-prompt seed is observable. This deterministically pins the behavior the ✦ AI triage flow
// depends on — the prompt keyed by the capture's plank id (so the companion `ChatArticle` fires it),
// and the capture plank + assistant companion opened by that same id.
describe('OpenAiTriageHandler', () => {
  test('ensures the companion chat, seeds the prompt by the capture plank id, and opens the capture + companion', async ({
    expect,
  }) => {
    const { db, close } = await TestLayer();
    try {
      const source = db.add(Task.make({ title: 'src', status: 'todo' }));
      const capture = db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-08T00:00:00Z' }));
      const captureNodeId = getCaptureNodeId(db.spaceId, capture.id);

      // A recording Operation.Service — captures each nested invoke and returns a benign value (the
      // handler discards the results). `undefined` satisfies every op's output at runtime; the cast is
      // confined to this test stub, mirroring `plugin-trello`'s `stubOperationService`.
      const calls: Array<{ key: string; input: unknown }> = [];
      const recordingOps = Effect.provideService(Operation.Service, {
        invoke: (op, ...args) => {
          calls.push({ key: DXN.getName(op.meta.key), input: args[0] });
          return Effect.succeed(undefined as never);
        },
        schedule: () => Effect.succeed(undefined),
        invokePromise: () => Promise.resolve({ data: undefined as never }),
      });

      // A Capability.Service exposing the AssistantCapabilities.State atom so `updateAtomValue` works.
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

      // Prompt seeded, keyed by the capture's plank id (== the companion's attendableId).
      expect(registry.get(stateAtom).pendingPrompts[captureNodeId]).toEqual(AI_TRIAGE_PROPOSAL_PROMPT);

      // The three operations the flow orchestrates, with the right args + order.
      expect(calls.map((c) => c.key)).toEqual([
        DXN.getName(AssistantOperation.EnsureCompanionChat.meta.key),
        DXN.getName(LayoutOperation.Open.meta.key),
        DXN.getName(LayoutOperation.UpdateCompanion.meta.key),
      ]);
      const [ensure, open, updateCompanion] = calls;
      expect((ensure.input as { companionTo: unknown }).companionTo).toEqual(capture);
      expect(open.input).toEqual({ subject: [captureNodeId] });
      expect(updateCompanion.input).toEqual({ subject: linkedSegment(ASSISTANT_COMPANION_VARIANT) });
    } finally {
      await close();
    }
  });
});
