//
// Copyright 2026 DXOS.org
//

import { Paths } from '@dxos/app-toolkit';

import { Capture } from '#types';

// A Capture's plank path lives under the SPACE › content group so it sits alongside the Inbox and
// Pipeline (both also under `Paths.GroupSegments.content`) rather than the generic database subtree.
const { getObjectPath } = Paths.createTypeSectionPaths(Capture.Capture, { groupId: Paths.GroupSegments.content });

/** Canonical qualified path to a Capture's single-capture plank within a space. */
export const getCapturePath = (spaceId: string, captureId: string): string => getObjectPath(spaceId, captureId);

/**
 * The Capture's actual, fully-qualified graph-node id: space › content group › Inbox › capture —
 * the chain `GraphBuilder` builds automatically from the `sensemakingInbox`/`sensemakingCaptures`
 * connectors (children of the content nav-tree group). `LayoutOperation.Open` resolves a plank
 * subject by walking this id's ancestor prefixes (`NotFound.expandPath`) and then an exact
 * `Graph.getNode` lookup, so opening a capture MUST use this full id — not `getCapturePath` (a
 * type-section path with no matching node → blank) nor a prefix-less `inbox/<id>` (→ Not Found).
 * It doubles as the companion's `attendableId` when seeding a pending prompt. Kept in lock-step
 * with the connector nesting in `app-graph-builder.ts` (verified by `open-capture.test.ts`).
 */
export const getCaptureNodeId = (spaceId: string, captureId: string): string =>
  Paths.getSpacePath(spaceId, Paths.GroupSegments.content, 'inbox', captureId);
