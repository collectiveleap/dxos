//
// Copyright 2026 DXOS.org
//

import { describe, test } from 'vitest';

import { Paths } from '@dxos/app-toolkit';
import { Type } from '@dxos/echo';
import { SpaceId } from '@dxos/keys';

import { Capture } from '#types';

import { getCapturePath } from './paths';

describe('getCapturePath', () => {
  test('derives a stable, qualified plank path under the space content group', ({ expect }) => {
    const spaceId = SpaceId.random();
    const captureId = 'capture-1';

    const path = getCapturePath(spaceId, captureId);

    expect(path).toEqual(
      Paths.getSpacePath(spaceId, Paths.GroupSegments.content, Type.getTypename(Capture.Capture), captureId),
    );
    // Every ancestor prefix must itself be a resolvable segment: `root/<spaceId>/content/Capture/<id>`.
    expect(path.split('/')).toEqual(['root', spaceId, 'content', Type.getTypename(Capture.Capture), captureId]);
  });

  test('is stable for the same inputs and distinct across captures', ({ expect }) => {
    const spaceId = SpaceId.random();

    expect(getCapturePath(spaceId, 'capture-1')).toEqual(getCapturePath(spaceId, 'capture-1'));
    expect(getCapturePath(spaceId, 'capture-1')).not.toEqual(getCapturePath(spaceId, 'capture-2'));
  });
});
