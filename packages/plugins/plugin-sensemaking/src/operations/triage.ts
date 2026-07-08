//
// Copyright 2026 DXOS.org
//

import { type Database, Obj, Relation } from '@dxos/echo';
import { Task } from '@dxos/types';

import { Capture, ConnectedTo, DerivedFrom } from '../types';

/**
 * Create a triage {@link Task.Task} from a {@link Capture.Capture} and a {@link DerivedFrom.DerivedFrom}
 * traceability relation linking the new Task back to the Capture it was derived from, carrying the
 * triage `kind` (to-do vs question). Synchronous: `db.add` persists eagerly and returns the live object.
 */
export const createResult = (
  db: Database.Database,
  capture: Capture.Capture,
  kind: DerivedFrom.Kind,
  body: string,
): { task: Task.Task; relation: DerivedFrom.DerivedFrom } => {
  const task = db.add(Task.make({ title: body, status: 'todo' }));
  const relation = db.add(DerivedFrom.make({ [Relation.Source]: task, [Relation.Target]: capture, kind }));
  return { task, relation };
};

/**
 * Create a {@link ConnectedTo.ConnectedTo} relation from a {@link Capture.Capture} to an arbitrary target
 * object (the thing the capture belongs with). Synchronous.
 */
export const connect = (
  db: Database.Database,
  capture: Capture.Capture,
  target: Obj.Unknown,
): { relation: ConnectedTo.ConnectedTo } => {
  const relation = db.add(ConnectedTo.make({ [Relation.Source]: capture, [Relation.Target]: target }));
  return { relation };
};

/**
 * Dismiss a {@link Capture.Capture} from the Inbox by stamping `triagedAt`. Results already derived
 * from the capture (via `createResult`) are untouched — dismissal only affects Inbox visibility.
 */
export const dismiss = (_db: Database.Database, capture: Capture.Capture, at: string): void => {
  Obj.update(capture, (capture) => {
    capture.triagedAt = at;
  });
};

/**
 * Restore a dismissed {@link Capture.Capture} to the Inbox by clearing `triagedAt`.
 */
export const restore = (_db: Database.Database, capture: Capture.Capture): void => {
  Obj.update(capture, (capture) => {
    capture.triagedAt = undefined;
  });
};
