//
// Copyright 2026 DXOS.org
//

import * as Effect from 'effect/Effect';

import { Capabilities } from '@dxos/app-framework';
import { LayoutOperation } from '@dxos/app-toolkit';
import { Operation, OperationHandlerSet } from '@dxos/compute';
import { Database, Obj, Ref } from '@dxos/echo';
import { ASSISTANT_COMPANION_VARIANT, AssistantCapabilities, AssistantOperation } from '@dxos/plugin-assistant';
import { linkedSegment } from '@dxos/react-ui-attention';

import { DatabaseNotFoundError } from '../errors';
import { getCapturePath } from '../paths';
import { SensemakingOperation } from '../types';
import { appendToPipeline } from './pipeline';
import { connect, createResult, dismiss, restore } from './triage';

/**
 * The proposal prompt seeded into the triage companion chat — mirrors the instructions previously
 * passed to `RunPromptInNewChat` from `CaptureRow`'s `✦ AI triage` button.
 */
const AI_TRIAGE_PROPOSAL_PROMPT =
  'Propose a triage of this capture into to-dos, questions, and connections. Show the split and ask me to approve or adjust before creating anything.';

export * from './cluster';
export * from './pipeline';
export * from './triage';

/**
 * Resolves the `db` reachable from a preloaded capture, failing with a typed {@link DatabaseNotFoundError}
 * when the ref has not been resolved (mirrors `plugin-readwise`'s `sync.ts` guard, but as a recoverable
 * domain error rather than a defect).
 */
export const CreateResultHandler: Operation.WithHandler<typeof SensemakingOperation.CreateResult> =
  SensemakingOperation.CreateResult.pipe(
    Operation.withHandler(
      Effect.fnUntraced(function* (input) {
        const capture = yield* Database.load(input.capture);
        const db = Obj.getDatabase(capture);
        if (!db) {
          return yield* Effect.fail(new DatabaseNotFoundError());
        }
        const { task } = createResult(db, capture, input.kind, input.body);
        yield* Effect.promise(() => appendToPipeline(db, task));
        return { task: Ref.make(task) };
      }),
    ),
  );

const ConnectHandler = SensemakingOperation.Connect.pipe(
  Operation.withHandler(
    Effect.fnUntraced(function* (input) {
      const capture = yield* Database.load(input.capture);
      const db = Obj.getDatabase(capture);
      if (!db) {
        return yield* Effect.fail(new DatabaseNotFoundError());
      }
      const target = yield* Database.load(input.target);
      connect(db, capture, target);
      return {};
    }),
  ),
);

export const DismissCaptureHandler: Operation.WithHandler<typeof SensemakingOperation.DismissCapture> =
  SensemakingOperation.DismissCapture.pipe(
    Operation.withHandler(
      Effect.fnUntraced(function* (input) {
        const capture = yield* Database.load(input.capture);
        const db = Obj.getDatabase(capture);
        if (!db) {
          return yield* Effect.fail(new DatabaseNotFoundError());
        }
        dismiss(db, capture, new Date().toISOString());
        return {};
      }),
    ),
  );

const RestoreCaptureHandler = SensemakingOperation.RestoreCapture.pipe(
  Operation.withHandler(
    Effect.fnUntraced(function* (input) {
      const capture = yield* Database.load(input.capture);
      const db = Obj.getDatabase(capture);
      if (!db) {
        return yield* Effect.fail(new DatabaseNotFoundError());
      }
      restore(db, capture);
      return {};
    }),
  ),
);

/**
 * Opens the capture as the primary plank and its triage chat as a side companion, seeded with the
 * proposal prompt. The prompt is keyed by the capture's plank path — a companion's `attendableId`
 * is its primary plank's path, not the chat's own path — so `ChatArticle` picks it up once the
 * companion chat mounts. The triage skill auto-binds via the Capture's `SkillsAnnotation`.
 */
const OpenAiTriageHandler = SensemakingOperation.OpenAiTriage.pipe(
  Operation.withHandler(
    Effect.fnUntraced(function* (input) {
      const capture = yield* Database.load(input.capture);
      const db = Obj.getDatabase(capture);
      if (!db) {
        return yield* Effect.fail(new DatabaseNotFoundError());
      }
      yield* Operation.invoke(AssistantOperation.EnsureCompanionChat, { db, companionTo: capture });
      const capturePath = getCapturePath(db.spaceId, capture.id);
      yield* Capabilities.updateAtomValue(AssistantCapabilities.State, (current) => ({
        ...current,
        pendingPrompts: { ...current.pendingPrompts, [capturePath]: AI_TRIAGE_PROPOSAL_PROMPT },
      }));
      yield* Operation.invoke(LayoutOperation.Open, { subject: [capturePath] });
      yield* Operation.invoke(LayoutOperation.UpdateCompanion, { subject: linkedSegment(ASSISTANT_COMPANION_VARIANT) });
      return {};
    }),
  ),
);

/**
 * Lazily-loaded handler set contributed to `Capabilities.OperationHandler` (see
 * `capabilities/operation-handler.ts`).
 */
export const SensemakingOperationHandlerSet = OperationHandlerSet.make(
  CreateResultHandler,
  ConnectHandler,
  DismissCaptureHandler,
  RestoreCaptureHandler,
  OpenAiTriageHandler,
);
