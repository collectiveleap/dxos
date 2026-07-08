//
// Copyright 2026 DXOS.org
//

import * as Effect from 'effect/Effect';

import { Operation, OperationHandlerSet } from '@dxos/compute';
import { Database, Obj, Ref } from '@dxos/echo';

import { DatabaseNotFoundError } from '../errors';
import { SensemakingOperation } from '../types';
import { appendToPipeline } from './pipeline';
import { connect, createResult, dismiss, restore } from './triage';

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
 * Lazily-loaded handler set contributed to `Capabilities.OperationHandler` (see
 * `capabilities/operation-handler.ts`).
 */
export const SensemakingOperationHandlerSet = OperationHandlerSet.make(
  CreateResultHandler,
  ConnectHandler,
  DismissCaptureHandler,
  RestoreCaptureHandler,
);
