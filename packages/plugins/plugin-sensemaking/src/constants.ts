//
// Copyright 2026 DXOS.org
//

import { meta } from '#meta';

/** App-graph node `type` for a space's Inbox view. */
export const INBOX_NODE_TYPE = `${meta.profile.key}.inbox`;

/** Sentinel `data` for the Inbox view node (non-null so the nav tree can select it). */
export const INBOX_NODE_DATA = `${meta.profile.key}.inbox-view` as const;

/** Foreign key source for the space's single sensemaking Pipeline board. */
export const SENSEMAKING_PIPELINE = `${meta.profile.key}.pipeline`;

/** App-graph node `type` for the space's Pipeline board nav entry. */
export const PIPELINE_NODE_TYPE = `${meta.profile.key}.pipeline-view`;

/** App-graph node `type` for a single Capture's plank nav entry (child of the Inbox node). */
export const CAPTURE_NODE_TYPE = `${meta.profile.key}.capture-view`;
