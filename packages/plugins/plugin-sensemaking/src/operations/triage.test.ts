//
// Copyright 2026 DXOS.org
//

import { describe, test } from 'vitest';

import { Ref, Relation } from '@dxos/echo';
import { Task } from '@dxos/types';

import { TestLayer } from '../test/test-layer';
import { Capture } from '../types';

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
