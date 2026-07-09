//
// Copyright 2026 DXOS.org
//

import { describe, test } from 'vitest';

import { qualifyId } from '@dxos/app-graph';
import { setupGraphBuilder } from '@dxos/app-graph/testing';
import { AppActivationEvents, AppCapabilities, Paths } from '@dxos/app-toolkit';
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
import { getCaptureNodeId, getCapturePath } from '../paths';

// Guards the "✦ AI triage → Not Found / blank plank" bug deterministically (no live app).
// `LayoutOperation.Open` renders a plank by looking the subject up as an exact graph-node id. A
// capture node is registered at `root/<spaceId>/content/inbox/<captureId>` (the Inbox node — under
// the space's content nav-tree group — with the capture as a bare-id child). So opening a capture
// must use exactly that id: `getCaptureNodeId`. A prefix-less `inbox/<id>` → Not Found; the
// type-section `getCapturePath` → blank (validates but has no graph node).
describe('open a capture as a plank', () => {
  test('getCaptureNodeId equals the capture node the connector actually produces (space › content › inbox › capture)', async ({
    expect,
  }) => {
    const types = [Capture.Capture, Task.Task];
    await using harness = await createComposerTestApp({ plugins: [ClientPlugin({ types }), SensemakingPlugin()] });

    const { personalSpace } = await EffectEx.runAndForwardErrors(
      initializeIdentity(harness.get(ClientCapabilities.Client)),
    );
    await harness.waitForEvent(ClientEvents.SpacesReady);

    const source = personalSpace.db.add(Task.make({ title: 'src', status: 'todo' }));
    const capture = personalSpace.db.add(Capture.make({ source: Ref.make(source), flaggedAt: '2026-07-08T00:00:00Z' }));
    await personalSpace.db.flush();

    await harness.fire(AppActivationEvents.SetupAppGraph);
    await harness.fire(AttentionEvents.AttentionReady);
    const extensions = harness.getAll(AppCapabilities.AppGraphBuilder);
    const { expand, getConnections, graph } = setupGraphBuilder({ extensions });

    const spaceId = personalSpace.db.spaceId;
    // The Inbox node at its REAL fully-qualified id (space › content group › inbox), so its capture
    // children qualify to `root/<spaceId>/content/inbox/<captureId>` — the id the Open flow must use.
    const inboxNodeId = Paths.getSpacePath(spaceId, Paths.GroupSegments.content, 'inbox');
    Graph.addNode(graph as Graph.WritableGraph, {
      id: inboxNodeId,
      type: INBOX_NODE_TYPE,
      data: null,
      properties: { space: personalSpace },
    });

    await expect(expand(inboxNodeId)).resolves.not.toThrow();
    await expect.poll(() => getConnections(inboxNodeId), { timeout: 5_000 }).toHaveLength(1);

    const captureNode = getConnections(inboxNodeId)[0];

    // The bug: `getCaptureNodeId` must equal the id the connector actually registered for the capture.
    expect(getCaptureNodeId(spaceId, capture.id)).toEqual(captureNode.id);
    expect(getCaptureNodeId(spaceId, capture.id)).toEqual(qualifyId(inboxNodeId, capture.id));
    expect(captureNode.data).toEqual(capture);

    // Regression guards for the two earlier wrong ids: neither addresses the real node.
    expect(getCaptureNodeId(spaceId, capture.id)).not.toEqual(`inbox/${capture.id}`); // → Not Found
    expect(getCaptureNodeId(spaceId, capture.id)).not.toEqual(getCapturePath(spaceId, capture.id)); // → blank
  });
});
