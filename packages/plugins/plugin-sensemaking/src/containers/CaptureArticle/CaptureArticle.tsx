//
// Copyright 2026 DXOS.org
//

import React from 'react';

import { type Space } from '@dxos/react-client/echo';
import { Panel, ScrollArea } from '@dxos/react-ui';

import { Capture } from '#types';

import { CaptureRow } from '../Inbox/CaptureRow';

export type CaptureArticleProps = {
  readonly role?: string;
  readonly capture: Capture.Capture;
  readonly space?: Space;
};

/** A single capture shown as its own plank — the "zoom into a capture" view. Reuses `CaptureRow` so the
 * source card, results, and controls (`+ result` / dismiss / AI triage) render identically to the Inbox. */
export const CaptureArticle = ({ role, capture, space }: CaptureArticleProps) => {
  if (!space) {
    return null;
  }

  return (
    <Panel.Root role={role}>
      <Panel.Content asChild>
        <ScrollArea.Root orientation='vertical'>
          <ScrollArea.Viewport classNames='p-4'>
            <CaptureRow capture={capture} space={space} />
          </ScrollArea.Viewport>
        </ScrollArea.Root>
      </Panel.Content>
    </Panel.Root>
  );
};
