//
// Copyright 2026 DXOS.org
//

import { EchoTestBuilder } from '@dxos/echo-client/testing';
import { Kanban } from '@dxos/plugin-kanban';
import { Task } from '@dxos/types';

import { Capture, ConnectedTo, DerivedFrom } from '../types';

/**
 * A fresh in-memory ECHO space registering the sensemaking types, for tests that exercise the plain
 * triage functions directly against a real database.
 */
export const TestLayer = async () => {
  const builder = await new EchoTestBuilder().open();
  const { db } = await builder.createDatabase({
    types: [Capture.Capture, Task.Task, DerivedFrom.DerivedFrom, ConnectedTo.ConnectedTo, Kanban.Kanban],
  });

  return {
    db,
    close: () => builder.close(),
  };
};
