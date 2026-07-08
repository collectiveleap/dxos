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
