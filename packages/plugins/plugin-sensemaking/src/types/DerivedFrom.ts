//
// Copyright 2026 DXOS.org
//

// @import-as-namespace

import * as Schema from 'effect/Schema';

import { DXN, Relation, Type } from '@dxos/echo';
import { Task } from '@dxos/types';

import * as Capture from './Capture';

/** A triage outcome flavor. `todo` and `question` both flow to the Pipeline as Tasks. */
export const Kind = Schema.Literal('todo', 'question');
export type Kind = Schema.Schema.Type<typeof Kind>;

/** Traceability relation. Source = the triage Task; target = the Capture it was derived from. */
export class DerivedFrom extends Type.makeRelation<DerivedFrom>(DXN.make('org.dxos.relation.derivedFrom', '0.1.0'))({
  source: Task.Task,
  target: Capture.Capture,
})(Schema.Struct({ kind: Kind })) {}

export const make = (props: Relation.MakeProps<typeof DerivedFrom>) => Relation.make(DerivedFrom, props);
