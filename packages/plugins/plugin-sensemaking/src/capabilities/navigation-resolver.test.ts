//
// Copyright 2026 DXOS.org
//

import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import { describe, test } from 'vitest';

import { AppCapabilities } from '@dxos/app-toolkit';
import { Ref } from '@dxos/echo';
import { EffectEx } from '@dxos/effect';
import { EID } from '@dxos/keys';
import { ClientCapabilities, ClientEvents } from '@dxos/plugin-client';
import { ClientPlugin, initializeIdentity } from '@dxos/plugin-client/testing';
import { createComposerTestApp } from '@dxos/plugin-testing/harness';
import { Task } from '@dxos/types';

import { SensemakingPlugin } from '#plugin';
import { Capture } from '#types';

import { getCapturePath } from '../paths';

describe('sensemaking NavigationPathResolver', () => {
  test('resolves a capture plank path (getCapturePath) to the capture EID', async ({ expect }) => {
    const types = [Capture.Capture, Task.Task];
    await using harness = await createComposerTestApp({ plugins: [ClientPlugin({ types }), SensemakingPlugin()] });

    const { personalSpace } = await EffectEx.runAndForwardErrors(
      initializeIdentity(harness.get(ClientCapabilities.Client)),
    );
    await harness.waitForEvent(ClientEvents.SpacesReady);

    const source = personalSpace.db.add(Task.make({ title: 'src', status: 'todo' }));
    const capture = personalSpace.db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-08T00:00:00Z' }));
    await personalSpace.db.flush();

    await harness.waitForCapability(AppCapabilities.NavigationPathResolver);
    const resolvers = harness.getAll(AppCapabilities.NavigationPathResolver);

    const path = getCapturePath(personalSpace.db.spaceId, capture.id);
    const results = await EffectEx.runPromise(
      Effect.reduce(resolvers, Option.none<EID.EID>(), (found, resolver) =>
        Option.isSome(found) ? Effect.succeed(found) : resolver(path),
      ),
    );

    expect(Option.isSome(results)).toBe(true);
    expect(Option.getOrThrow(results)).toEqual(EID.make({ spaceId: personalSpace.db.spaceId, entityId: capture.id }));
  });

  test('does not resolve an unrelated path', async ({ expect }) => {
    await using harness = await createComposerTestApp({ plugins: [ClientPlugin({}), SensemakingPlugin()] });

    await harness.waitForCapability(AppCapabilities.NavigationPathResolver);
    const resolvers = harness.getAll(AppCapabilities.NavigationPathResolver);

    const results = await EffectEx.runPromise(
      Effect.reduce(resolvers, Option.none<EID.EID>(), (found, resolver) =>
        Option.isSome(found) ? Effect.succeed(found) : resolver('root/not-a-capture-path'),
      ),
    );

    expect(Option.isNone(results)).toBe(true);
  });
});
