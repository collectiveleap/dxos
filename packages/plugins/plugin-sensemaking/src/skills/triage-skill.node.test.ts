//
// Copyright 2026 DXOS.org
//

import { describe, expect, it } from '@effect/vitest';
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
  // Skipped until the memoized fixture is recorded (needs ALLOW_LLM_GENERATION=1 + credentials).
  it.effect.skip(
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
