//
// Copyright 2026 DXOS.org
//

// @import-as-namespace

import * as Schema from 'effect/Schema';

import { Operation } from '@dxos/compute';
import { DXN, Obj, Ref } from '@dxos/echo';
import { Task } from '@dxos/types';

import { meta } from '#meta';

import * as Capture from './Capture';
import * as DerivedFrom from './DerivedFrom';

const makeKey = (name: string) => DXN.make(`${meta.profile.key}.operation.${name}`);

/**
 * Triage a {@link Capture.Capture} into a {@link Task.Task}: creates the Task and a
 * `DerivedFrom` traceability relation linking it back to the capture, carrying the triage `kind`.
 */
export const CreateResult = Operation.make({
  meta: {
    key: makeKey('createResult'),
    name: 'Create Result',
    description: 'Create a triage result from a flagged capture and trace it back to the capture.',
    icon: 'ph--check-square--regular',
  },
  input: Schema.Struct({
    capture: Ref.Ref(Capture.Capture),
    kind: DerivedFrom.Kind,
    body: Schema.String,
  }),
  output: Schema.Struct({
    task: Ref.Ref(Task.Task),
  }),
}).pipe(Operation.visible);

/**
 * Connect a {@link Capture.Capture} to an arbitrary target object via a `ConnectedTo` relation
 * (the thing the capture belongs with).
 */
export const Connect = Operation.make({
  meta: {
    key: makeKey('connect'),
    name: 'Connect',
    description: 'Connect a flagged capture to a target object.',
    icon: 'ph--link--regular',
  },
  input: Schema.Struct({
    capture: Ref.Ref(Capture.Capture),
    target: Ref.Ref(Obj.Unknown),
  }),
  output: Schema.Struct({}),
}).pipe(Operation.visible);
