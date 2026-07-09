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
 * The Capture's actual graph-node id: its bare ECHO id qualified under the `inbox` node (captures are
 * registered as children of the Inbox node in `app-graph-builder`). `LayoutOperation.Open` resolves a
 * plank subject by exact graph-node id (`Graph.getNode`), so opening a capture uses THIS id — not
 * `getCapturePath` (a type-section path with no matching node) — and it doubles as the companion's
 * `attendableId` when seeding a pending prompt. Must match the Inbox node id + the capture children.
 */
export const getCaptureNodeId = (captureId: string): string => `inbox/${captureId}`;
