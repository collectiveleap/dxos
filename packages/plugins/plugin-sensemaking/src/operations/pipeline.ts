//
// Copyright 2026 DXOS.org
//

import { type Database, Filter, Obj, Query, Ref } from '@dxos/echo';
import { Kanban } from '@dxos/plugin-kanban';
import { Task } from '@dxos/types';

import { SENSEMAKING_PIPELINE } from '../constants';

const fk = { source: SENSEMAKING_PIPELINE, id: 'default' };

// `Task.status` single-select option ids. Seeded as the items-variant board's columns because that
// projection derives columns from `arrangement.columns` keys (not from the Task schema), so an empty
// arrangement renders no columns.
const STATUS_COLUMNS = ['todo', 'in-progress', 'done'] as const;

/**
 * Returns the space's single sensemaking Pipeline board (an items-variant Kanban pivoted on
 * `status`), creating it on first use. Deduped by the {@link SENSEMAKING_PIPELINE} foreign key so
 * repeated calls within the same space return the same board.
 */
export const findOrCreatePipeline = async (db: Database.Database): Promise<Kanban.Kanban> => {
  const existing = await db.query(Query.select(Filter.foreignKeys(Kanban.Kanban, [fk]))).run();
  const found = existing[0];
  if (found) {
    return found;
  }
  return db.add(
    Obj.make(Kanban.Kanban, {
      [Obj.Meta]: { keys: [fk] },
      name: 'Pipeline',
      // Seed only the `Task.status` columns; the kanban's built-in "Uncategorized" column is left
      // visible on purpose (not hidden) as a monitor — a card landing there means a Task was created
      // with a missing or unexpected status, which should be caught rather than hidden.
      arrangement: {
        order: [...STATUS_COLUMNS],
        columns: Object.fromEntries(STATUS_COLUMNS.map((id) => [id, { ids: [] }])),
      },
      spec: { kind: 'items', pivotField: 'status', items: [] },
    }),
  );
};

/**
 * Appends a Task's ref to the Pipeline board's items, finding or creating the board first.
 * No-op if the task is already present.
 */
export const appendToPipeline = async (db: Database.Database, task: Task.Task): Promise<void> => {
  const board = await findOrCreatePipeline(db);
  Obj.update(board, (board) => {
    if (board.spec.kind !== 'items') {
      return;
    }
    const items = board.spec.items;
    if (items.some((ref) => ref.target?.id === task.id)) {
      return;
    }
    // `Ref.make(task)` is a `Ref<Task.Task>`; assigning through this `Ref.Ref<Obj.Unknown>`-typed
    // const widens it without a cast, since `Task.Task` is assignable to `Obj.Unknown`.
    const ref: Ref.Ref<Obj.Unknown> = Ref.make(task);
    board.spec.items = [...items, ref];
  });
};
