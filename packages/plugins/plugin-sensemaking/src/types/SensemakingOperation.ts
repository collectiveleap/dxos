//
// Copyright 2026 DXOS.org
//

// @import-as-namespace

import * as Schema from 'effect/Schema';

import { Capability } from '@dxos/app-framework';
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

/**
 * Dismiss a {@link Capture.Capture} from the Inbox by stamping `triagedAt`.
 */
export const DismissCapture = Operation.make({
  meta: {
    key: makeKey('dismissCapture'),
    name: 'Dismiss Capture',
    description: 'Dismiss a flagged capture from the Inbox.',
    icon: 'ph--check--regular',
  },
  input: Schema.Struct({
    capture: Ref.Ref(Capture.Capture),
  }),
  output: Schema.Struct({}),
}).pipe(Operation.visible);

/**
 * Restore a dismissed {@link Capture.Capture} back to the Inbox by clearing `triagedAt`.
 */
export const RestoreCapture = Operation.make({
  meta: {
    key: makeKey('restoreCapture'),
    name: 'Restore Capture',
    description: 'Restore a dismissed capture to the Inbox.',
    icon: 'ph--arrow-counter-clockwise--regular',
  },
  input: Schema.Struct({
    capture: Ref.Ref(Capture.Capture),
  }),
  output: Schema.Struct({}),
}).pipe(Operation.visible);

/**
 * Open a {@link Capture.Capture} as its own plank with a seeded triage chat as a side companion,
 * so the capture stays visible while the assistant proposes a split (rather than navigating away
 * to a standalone chat).
 */
export const OpenAiTriage = Operation.make({
  meta: {
    key: makeKey('openAiTriage'),
    name: 'Open AI Triage',
    description: 'Open a flagged capture beside a seeded triage companion chat.',
    icon: 'ph--sparkle--regular',
  },
  services: [Capability.Service],
  input: Schema.Struct({
    capture: Ref.Ref(Capture.Capture),
  }),
  output: Schema.Struct({}),
}).pipe(Operation.visible);
