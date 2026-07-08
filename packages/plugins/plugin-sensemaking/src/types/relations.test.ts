//
// Copyright 2026 DXOS.org
//

import { describe, test } from 'vitest';

import { Ref, Relation } from '@dxos/echo';
import { Task } from '@dxos/types';

import * as Capture from './Capture';
import * as ConnectedTo from './ConnectedTo';
import * as DerivedFrom from './DerivedFrom';

describe('sensemaking relations', () => {
  test('DerivedFrom traces a Task back to its Capture with a kind', ({ expect }) => {
    const referent = Task.make({ title: 'Referent', status: 'todo' });
    const capture = Capture.make({ source: Ref.make(referent), flaggedAt: '2026-07-06T00:00:00Z' });
    const task = Task.make({ title: 'Do it', status: 'todo' });

    const derivedFrom = DerivedFrom.make({ [Relation.Source]: task, [Relation.Target]: capture, kind: 'todo' });

    expect(Relation.isRelation(derivedFrom)).to.be.true;
    expect(Relation.getSource(derivedFrom)).to.eq(task);
    expect(Relation.getTarget(derivedFrom)).to.eq(capture);
    expect(derivedFrom.kind).to.eq('todo');
  });

  test('ConnectedTo connects a Capture to any target object', ({ expect }) => {
    const referent = Task.make({ title: 'Referent', status: 'todo' });
    const capture = Capture.make({ source: Ref.make(referent), flaggedAt: '2026-07-06T00:00:00Z' });
    const target = Task.make({ title: 'What is this about?', status: 'todo' });

    const connectedTo = ConnectedTo.make({ [Relation.Source]: capture, [Relation.Target]: target });

    expect(Relation.isRelation(connectedTo)).to.be.true;
    expect(Relation.getSource(connectedTo)).to.eq(capture);
    expect(Relation.getTarget(connectedTo)).to.eq(target);
  });
});
