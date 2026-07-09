//
// Copyright 2026 DXOS.org
//

import { Paths } from '@dxos/app-toolkit';

/**
 * The Capture's fully-qualified graph-node id: space › content group › Inbox › capture — the chain
 * `GraphBuilder` builds from the `sensemakingInbox`/`sensemakingCaptures` connectors (captures are
 * children of the Inbox node, itself under the content nav-tree group). `LayoutOperation.Open` walks
 * this id's ancestor prefixes (`NotFound.expandPath`) then does an exact `Graph.getNode` lookup, so
 * opening a capture MUST use this full id; it also doubles as the companion's `attendableId` when
 * seeding a pending prompt. Kept in lock-step with the connector nesting in `app-graph-builder.ts`
 * (verified by `open-capture.test.ts`).
 */
export const getCaptureNodeId = (spaceId: string, captureId: string): string =>
  Paths.getSpacePath(spaceId, Paths.GroupSegments.content, 'inbox', captureId);
