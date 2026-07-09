//
// Copyright 2026 DXOS.org
//

import { describe, test } from 'vitest';

import { qualifyId } from '@dxos/app-graph';
import { setupGraphBuilder } from '@dxos/app-graph/testing';
import { AppActivationEvents, AppCapabilities } from '@dxos/app-toolkit';
import { Ref } from '@dxos/echo';
import { EffectEx } from '@dxos/effect';
import { AttentionEvents } from '@dxos/plugin-attention';
import { ClientCapabilities, ClientEvents } from '@dxos/plugin-client';
import { ClientPlugin, initializeIdentity } from '@dxos/plugin-client/testing';
import { Graph } from '@dxos/plugin-graph';
import { createComposerTestApp } from '@dxos/plugin-testing/harness';
import { Task } from '@dxos/types';

import { SensemakingPlugin } from '#plugin';
import { Capture } from '#types';

import { INBOX_NODE_TYPE } from '../constants';

describe('sensemakingCaptures connector', () => {
  test('produces a bare-id node for a live capture, resolvable through the real GraphBuilder', async ({ expect }) => {
    const types = [Capture.Capture, Task.Task];
    await using harness = await createComposerTestApp({ plugins: [ClientPlugin({ types }), SensemakingPlugin()] });

    const { personalSpace } = await EffectEx.runAndForwardErrors(
      initializeIdentity(harness.get(ClientCapabilities.Client)),
    );
    await harness.waitForEvent(ClientEvents.SpacesReady);

    const source = personalSpace.db.add(Task.make({ title: 'src', status: 'todo' }));
    const capture = personalSpace.db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-08T00:00:00Z' }));
    await personalSpace.db.flush();

    // SensemakingPlugin's AppGraphBuilder module activates on `allOf(SetupAppGraph, AttentionReady)`
    // (SensemakingPlugin.tsx) — neither fires as part of the harness's default startup sequence, so
    // both are fired explicitly here.
    await harness.fire(AppActivationEvents.SetupAppGraph);
    await harness.fire(AttentionEvents.AttentionReady);
    const extensions = harness.getAll(AppCapabilities.AppGraphBuilder);
    const { expand, getConnections, graph } = setupGraphBuilder({ extensions });

    // The Inbox node the `sensemakingCaptures` connector matches on — added directly (bypassing the
    // sibling `sensemakingInbox` extension's nav-tree-group matching) so this test exercises only the
    // connector under review.
    // `setupGraphBuilder`'s `graph` field is typed as the narrower `ExpandableGraph`; the concrete
    // instance it wraps is always the writable `GraphBuilder`-owned graph, matching the same cast used
    // throughout `@dxos/app-graph`'s own `graph-builder.test.ts`.
    Graph.addNode(graph as Graph.WritableGraph, {
      id: 'inbox',
      type: INBOX_NODE_TYPE,
      data: null,
      properties: { space: personalSpace },
    });

    // This is the exact call that previously crashed: the connector returned a node whose `id` was
    // the capture's full qualified path (containing '/'), which `qualifyNodeArgs`/`validateSegmentId`
    // (packages/sdk/app-graph/src/util.ts) rejects. A bare id must not throw here.
    await expect(expand('inbox')).resolves.not.toThrow();

    // The connector's `space.db.query(...).atom` subscription may lag the just-flushed write by a tick;
    // poll (as the codebase's own reverse-index-latency tests do) rather than assert on the first read.
    await expect.poll(() => getConnections('inbox'), { timeout: 5_000 }).toHaveLength(1);

    const children = getConnections('inbox');
    // Bare id, auto-qualified under the parent — not a '/'-containing path.
    expect(children[0].id).toEqual(qualifyId('inbox', capture.id));
    expect(children[0].id.split('/')).toEqual(['inbox', capture.id]);
    expect(children[0].data).toEqual(capture);
  });
});
