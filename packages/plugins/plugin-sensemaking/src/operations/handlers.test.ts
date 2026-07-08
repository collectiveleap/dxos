//
// Copyright 2026 DXOS.org
//

import * as Effect from 'effect/Effect';
import { describe, test } from 'vitest';

import { Database, Filter, Ref, Relation } from '@dxos/echo';
import { EffectEx } from '@dxos/effect';
import { Task } from '@dxos/types';

import { TestLayer } from '../test/test-layer';
import { Capture, DerivedFrom } from '../types';

import { CreateResultHandler, DismissCaptureHandler } from './index';
import { findOrCreatePipeline } from './pipeline';

/**
 * Exercises the real operation handlers (not the plain triage functions they call), covering the
 * wiring the direct-call tests in `triage.test.ts` miss: `CreateResultHandler` must append the
 * minted task to the Pipeline board, and `DismissCaptureHandler` must stamp `triagedAt`.
 */
describe('Sensemaking operation handlers', () => {
  test('CreateResultHandler mints a to-do Task, traces it to the capture, and puts it on the Pipeline board', async ({
    expect,
  }) => {
    const { db, close } = await TestLayer();
    try {
      const layer = Database.layer(db);
      const source = db.add(Task.make({ title: 'src', status: 'todo' }));
      const capture = db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-07T00:00:00Z' }));

      const { task } = await CreateResultHandler.handler({
        capture: Ref.make(capture),
        kind: 'todo',
        body: 'Draft it',
      }).pipe(Effect.provide(layer), EffectEx.runAndForwardErrors);

      const resolvedTask = await Database.load(task).pipe(Effect.provide(layer), EffectEx.runAndForwardErrors);
      expect(resolvedTask.status).toEqual('todo');
      expect(resolvedTask.title).toEqual('Draft it');

      const relations = await db.query(Filter.type(DerivedFrom.DerivedFrom)).run();
      expect(relations).toHaveLength(1);
      const [relation] = relations;
      expect(Relation.getSource(relation).id).toEqual(resolvedTask.id);
      expect(Relation.getTarget(relation)).toEqual(capture);
      expect(relation.kind).toEqual('todo');

      const board = await findOrCreatePipeline(db);
      const items = board.spec.kind === 'items' ? board.spec.items : [];
      expect(items.some((ref) => ref.target?.id === resolvedTask.id)).toBe(true);
    } finally {
      await close();
    }
  });

  test('DismissCaptureHandler stamps triagedAt on the capture', async ({ expect }) => {
    const { db, close } = await TestLayer();
    try {
      const layer = Database.layer(db);
      const source = db.add(Task.make({ title: 'src', status: 'todo' }));
      const capture = db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-07T00:00:00Z' }));

      const { task } = await CreateResultHandler.handler({
        capture: Ref.make(capture),
        kind: 'todo',
        body: 'Draft it',
      }).pipe(Effect.provide(layer), EffectEx.runAndForwardErrors);

      await DismissCaptureHandler.handler({ capture: Ref.make(capture) }).pipe(
        Effect.provide(layer),
        EffectEx.runAndForwardErrors,
      );

      expect(capture.triagedAt).toBeTruthy();

      const resolvedTask = await Database.load(task).pipe(Effect.provide(layer), EffectEx.runAndForwardErrors);
      expect(resolvedTask).toBeDefined();
      expect(resolvedTask.title).toEqual('Draft it');
    } finally {
      await close();
    }
  });
});
