//
// Copyright 2026 DXOS.org
//

import { describe, test } from 'vitest';

import { Kanban } from '@dxos/plugin-kanban';
import { Task } from '@dxos/types';

import { TestLayer } from '../test/test-layer';

import { appendToPipeline, findOrCreatePipeline } from './pipeline';

describe('pipeline', () => {
  test('creates one items-variant board pivoted on status and appends tasks idempotently', async ({ expect }) => {
    const { db, close } = await TestLayer();
    try {
      const board1 = await findOrCreatePipeline(db);
      const board2 = await findOrCreatePipeline(db);
      expect(board1.id).toEqual(board2.id); // Deduped by foreign key.
      expect(Kanban.isKanbanItems(board1)).toBe(true);
      expect(board1.spec.kind === 'items' && board1.spec.pivotField).toEqual('status');
      // The items-variant board renders columns from `arrangement.columns` keys, so the board must
      // seed the three `Task.status` options up front or it displays no columns.
      expect(board1.arrangement.order).toEqual(['todo', 'in-progress', 'done']); // Column display order.
      expect(Object.keys(board1.arrangement.columns).sort()).toEqual(['done', 'in-progress', 'todo']);

      const task = db.add(Task.make({ title: 'Draft', status: 'todo' }));
      await appendToPipeline(db, task);
      await appendToPipeline(db, task); // Idempotent: no duplicate entry.
      const items = board1.spec.kind === 'items' ? board1.spec.items : [];
      expect(items.length).toEqual(1);
      expect(items[0]?.target?.id).toEqual(task.id);
    } finally {
      await close();
    }
  });
});
