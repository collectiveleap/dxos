//
// Copyright 2026 DXOS.org
//

import { describe, test } from 'vitest';

import { Ref, Relation } from '@dxos/echo';
import { Task } from '@dxos/types';

import { TestLayer } from '../test/test-layer';
import { Capture } from '../types';

import { clusterByReferent } from './cluster';
import { appendToPipeline, findOrCreatePipeline } from './pipeline';
import { connect, createResult, dismiss, restore } from './triage';

describe('triage operations', () => {
  test('createResult mints a to-do Task and traces it to the capture with kind', async ({ expect }) => {
    const { db, close } = await TestLayer();
    try {
      const source = db.add(Task.make({ title: 'src', status: 'todo' }));
      const capture = db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-07T00:00:00Z' }));

      const { task, relation } = createResult(db, capture, 'todo', 'Draft a post');

      expect(task.title).toEqual('Draft a post');
      expect(task.status).toEqual('todo');
      expect(relation.kind).toEqual('todo');
      expect(Relation.getSource(relation)).toEqual(task);
      expect(Relation.getTarget(relation)).toEqual(capture);
    } finally {
      await close();
    }
  });

  test('connect creates a ConnectedTo relation from the capture to the target', async ({ expect }) => {
    const { db, close } = await TestLayer();
    try {
      const source = db.add(Task.make({ title: 'src', status: 'todo' }));
      const capture = db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-06T00:00:00Z' }));
      const target = db.add(Task.make({ title: 'What is this about?', status: 'todo' }));

      const { relation } = connect(db, capture, target);

      expect(Relation.getSource(relation)).to.eq(capture);
      expect(Relation.getTarget(relation)).to.eq(target);
    } finally {
      await close();
    }
  });

  test('dismiss sets triagedAt; restore clears it; results are untouched', async ({ expect }) => {
    const { db, close } = await TestLayer();
    try {
      const source = db.add(Task.make({ title: 's', status: 'todo' }));
      const capture = db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-07T00:00:00Z' }));
      const { task } = createResult(db, capture, 'todo', 'Do it');

      dismiss(db, capture, '2026-07-07T02:00:00Z');
      expect(capture.triagedAt).toEqual('2026-07-07T02:00:00Z');
      expect(task.status).toEqual('todo'); // Result survives dismissal.

      restore(db, capture);
      expect(capture.triagedAt).toBeUndefined();
    } finally {
      await close();
    }
  });
});

describe('whole-flow acceptance (Increment 2b)', () => {
  test('connect is not board work: the Pipeline board gains no item for the connected capture/target', async ({
    expect,
  }) => {
    const { db, close } = await TestLayer();
    try {
      const source = db.add(Task.make({ title: 'src', status: 'todo' }));
      const capture = db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-07T00:00:00Z' }));
      const target = db.add(Task.make({ title: 'Project X', status: 'todo' }));

      connect(db, capture, target);

      const board = await findOrCreatePipeline(db);
      const items = board.spec.kind === 'items' ? board.spec.items : [];
      expect(items.some((ref) => ref.target?.id === capture.id)).toBe(false);
      expect(items.some((ref) => ref.target?.id === target.id)).toBe(false);
      expect(items).toHaveLength(0);
    } finally {
      await close();
    }
  });

  test('dismiss frees the Inbox but keeps the task on the Pipeline board', async ({ expect }) => {
    const { db, close } = await TestLayer();
    try {
      const source = db.add(Task.make({ title: 'src', status: 'todo' }));
      const capture = db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-07T00:00:00Z' }));
      const { task } = createResult(db, capture, 'todo', 'Draft a post');

      // Simulates appendToPipeline, which the CreateResult handler performs alongside createResult.
      await appendToPipeline(db, task);

      dismiss(db, capture, '2026-07-07T02:00:00Z');

      const captures = [capture];
      const inboxView = captures.filter((c) => !c.triagedAt);
      expect(inboxView).toHaveLength(0);

      const board = await findOrCreatePipeline(db);
      const items = board.spec.kind === 'items' ? board.spec.items : [];
      expect(items.some((ref) => ref.target?.id === task.id)).toBe(true);
    } finally {
      await close();
    }
  });

  test('cluster empties on dismiss and restore returns the capture to it', async ({ expect }) => {
    const { db, close } = await TestLayer();
    try {
      const referent = db.add(Task.make({ title: 'The Great Reorg', status: 'todo' }));
      const source = db.add(Task.make({ title: 'src', status: 'todo' }));
      const capture = db.add(
        Capture.make({ source: Ref.make(source), referent: Ref.make(referent), flaggedAt: '2026-07-07T00:00:00Z' }),
      );

      const beforeDismiss = clusterByReferent([capture].filter((c) => !c.triagedAt));
      expect(beforeDismiss).toHaveLength(1);
      expect(beforeDismiss[0]?.referent?.id).toEqual(referent.id);

      dismiss(db, capture, '2026-07-07T02:00:00Z');
      const afterDismiss = clusterByReferent([capture].filter((c) => !c.triagedAt));
      expect(afterDismiss).toHaveLength(0);

      restore(db, capture);
      const afterRestore = clusterByReferent([capture].filter((c) => !c.triagedAt));
      expect(afterRestore).toHaveLength(1);
      expect(afterRestore[0]?.captures).toEqual([capture]);
    } finally {
      await close();
    }
  });
});
