//
// Copyright 2026 DXOS.org
//

import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';

import { Capability } from '@dxos/app-framework';
import { AppCapabilities, AppNodeMatcher, Paths } from '@dxos/app-toolkit';
import { Operation } from '@dxos/compute';
import { Filter, Obj, Query, Relation } from '@dxos/echo';
import { GraphBuilder, Node } from '@dxos/plugin-graph';
import { Kanban } from '@dxos/plugin-kanban';
import { RoutineOperation } from '@dxos/plugin-routine';
import { Task } from '@dxos/types';

import { meta } from '#meta';
import { Capture, DerivedFrom } from '#types';

import { INBOX_NODE_DATA, INBOX_NODE_TYPE, PIPELINE_NODE_TYPE, SENSEMAKING_PIPELINE } from '../constants';

export default Capability.makeModule(
  Effect.fnUntraced(function* () {
    const extension = yield* GraphBuilder.createExtension({
      id: 'sensemakingInbox',
      match: AppNodeMatcher.whenNavTreeGroup(Paths.GroupTypes.content),
      connector: (space, get) => {
        const captures = get(space.db.query(Filter.type(Capture.Capture)).atom);
        if (captures.length === 0) {
          return Effect.succeed([]);
        }
        return Effect.succeed([
          Node.make({
            id: 'inbox',
            type: INBOX_NODE_TYPE,
            data: INBOX_NODE_DATA,
            properties: {
              label: ['inbox.label', { ns: meta.profile.key }],
              icon: 'ph--tray--regular',
              space,
            },
          }),
        ]);
      },
    });

    // Read-only: gates on the Pipeline board already existing (created by triage); never creates one.
    const pipeline = yield* GraphBuilder.createExtension({
      id: 'sensemakingPipeline',
      match: AppNodeMatcher.whenNavTreeGroup(Paths.GroupTypes.content),
      connector: (space, get) => {
        const boards = get(
          space.db.query(Filter.foreignKeys(Kanban.Kanban, [{ source: SENSEMAKING_PIPELINE, id: 'default' }])).atom,
        );
        const board = boards[0];
        if (!board) {
          return Effect.succeed([]);
        }
        return Effect.succeed([
          Node.make({
            id: 'pipeline',
            type: PIPELINE_NODE_TYPE,
            data: board,
            properties: {
              label: ['pipeline.label', { ns: meta.profile.key }],
              icon: 'ph--kanban--regular',
              space,
            },
          }),
        ]);
      },
    });

    // Only surfaces the action for tasks that trace back to a Capture via a `DerivedFrom` edge.
    const workWithAi = yield* GraphBuilder.createExtension({
      id: 'sensemakingWorkWithAi',
      match: (node) => (Obj.instanceOf(Task.Task, node.data) ? Option.some(node.data) : Option.none()),
      actions: (task, get) => {
        const db = Obj.getDatabase(task);
        if (!db) {
          return Effect.succeed([]);
        }
        const relations = get(db.query(Query.select(Filter.id(task.id)).sourceOf(DerivedFrom.DerivedFrom)).atom);
        const relation = relations[0];
        if (!relation) {
          return Effect.succeed([]); // not a capture-derived task
        }
        const capture = Relation.getTarget(relation);
        const referent = capture.referent?.target;
        return Effect.succeed([
          {
            id: 'sensemakingWorkWithAi',
            data: () =>
              Operation.invoke(
                RoutineOperation.RunPromptInNewChat,
                {
                  db,
                  objects: referent ? [task, capture, referent] : [task, capture],
                  instructions:
                    'Help me work this task. Its source capture and the thing it refers to are in context — use them. Ask what I want (draft, answer, outline) if unclear.',
                },
                { spaceId: db.spaceId },
              ),
            properties: {
              label: ['pipeline.work-with-ai.label', { ns: meta.profile.key }],
              icon: 'ph--sparkle--regular',
              disposition: 'list-item',
            },
          },
        ]);
      },
    });

    return Capability.contributes(AppCapabilities.AppGraphBuilder, [extension, pipeline, workWithAi]);
  }),
);
