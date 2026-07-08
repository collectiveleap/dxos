//
// Copyright 2026 DXOS.org
//

import { Type } from '@dxos/echo';
import { type Resource } from '@dxos/react-ui';

import { meta } from '#meta';
import { Capture } from '#types';

export const translations = [
  {
    'en-US': {
      [Type.getTypename(Capture.Capture)]: {
        'typename.label': 'Capture',
        'typename.label_other': 'Captures',
      },
      [meta.profile.key]: {
        'plugin.name': 'Sensemaking',
        'inbox.label': 'Inbox',
        'uncategorized.label': 'Uncategorized',
        'inbox-empty.message': 'No captures yet — sync a source to fill your Inbox.',
        'result-body.placeholder': 'Add a to-do or question…',
        'result-todo.label': 'To-do',
        'result-question.label': 'Question',
        'result-add.label': '＋ result',
        'result-remove.label': 'Remove result',
        'result-cancel.label': 'Cancel',
        'result-trace.label': '↳ from this capture',
        'your-results.label': 'Your results',
        'captures-count.label': '{{count}} captures',
        'cluster-captures.label': '{{count}} capture',
        'cluster-captures.label_other': '{{count}} captures',
        'connect.label': 'Connect',
        'connect-to.label': 'Connect to {{name}}…',
        'open-original.label': '↗ Original',
        'no-projects.message': 'No projects to connect to',
        'inbox.dismiss.label': 'Dismiss',
        'inbox.restore.label': 'Restore',
        'inbox.ai-triage.label': '✦ AI triage',
        'inbox.show-dismissed.label': 'Show dismissed',
        'pipeline.label': 'Pipeline',
        'pipeline.work-with-ai.label': '✦ Work with AI',
      },
    },
  },
] as const satisfies Resource[];
