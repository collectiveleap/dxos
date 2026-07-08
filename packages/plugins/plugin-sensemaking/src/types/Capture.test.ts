//
// Copyright 2026 DXOS.org
//

import { describe, test } from 'vitest';

import * as Option from 'effect/Option';

import { AppAnnotation } from '@dxos/app-toolkit';
import { Obj, Ref, Type } from '@dxos/echo';
import { Task } from '@dxos/types';

import { SENSEMAKING_SKILL_KEY } from '../skills/keys';
import { TestLayer } from '../test/test-layer';

import * as Capture from './Capture';

describe('Capture', () => {
  test('is un-triaged (in the Inbox) by default and can be marked triaged', async ({ expect }) => {
    const { db, close } = await TestLayer();
    try {
      const source = db.add(Task.make({ title: 'Source', status: 'todo' }));
      const capture = db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-07T00:00:00Z' }));

      expect(capture.triagedAt).toBeUndefined();

      Obj.update(capture, (capture) => {
        capture.triagedAt = '2026-07-07T01:00:00Z';
      });

      expect(capture.triagedAt).toEqual('2026-07-07T01:00:00Z');
    } finally {
      await close();
    }
  });

  test('carries the sensemaking skill annotation for the AI companion', ({ expect }) => {
    const keys = Option.getOrElse(() => [] as string[])(
      AppAnnotation.SkillsAnnotation.get(Type.getSchema(Capture.Capture)),
    );
    expect(keys).toContain(SENSEMAKING_SKILL_KEY);
  });
});
