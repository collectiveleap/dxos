//
// Copyright 2026 DXOS.org
//

import React, { useCallback, useState } from 'react';

import { Surface, useOperationInvoker } from '@dxos/app-framework/ui';
import { AppSurface } from '@dxos/app-toolkit/ui';
import { Collection, Entity, Filter, Query, Ref, Relation } from '@dxos/echo';
import { RoutineOperation } from '@dxos/plugin-routine';
import { type Space, useQuery } from '@dxos/react-client/echo';
import { Button, DropdownMenu, IconButton, Input, useTranslation } from '@dxos/react-ui';

import { meta } from '#meta';
import { Capture, DerivedFrom, SensemakingOperation } from '#types';

import { SENSEMAKING_SKILL_KEY } from '../../skills/keys';

export type CaptureRowProps = {
  readonly capture: Capture.Capture;
  readonly space: Space;
};

export const CaptureRow = ({ capture, space }: CaptureRowProps) => {
  const { t } = useTranslation(meta.profile.key);
  const { invokePromise } = useOperationInvoker();
  const [body, setBody] = useState('');
  // When set, the inline body input is revealed and its commit creates a Task of this kind. The
  // `+ result ▾` menu items (To-do / Question) set it; committing or cancelling clears it.
  const [pendingKind, setPendingKind] = useState<DerivedFrom.Kind | undefined>(undefined);
  const source = capture.source.target;
  const collections = useQuery(space.db, Filter.type(Collection.Collection));
  // Every `DerivedFrom` relation targeting this capture. `kind` lives on the relation; the Task
  // (the triage result) is reached via `Relation.getSource`.
  const derivedFromRelations = useQuery(
    space.db,
    Query.select(Filter.id(capture.id)).targetOf(DerivedFrom.DerivedFrom),
  );

  const addResult = useCallback(
    async (kind: DerivedFrom.Kind) => {
      if (body.trim().length === 0) {
        return;
      }
      await invokePromise(
        SensemakingOperation.CreateResult,
        { capture: Ref.make(capture), kind, body: body.trim() },
        { spaceId: space.db?.spaceId },
      );
      setBody('');
      setPendingKind(undefined);
    },
    [body, capture, invokePromise, space],
  );

  const connectTo = useCallback(
    async (collection: Collection.Collection) => {
      await invokePromise(
        SensemakingOperation.Connect,
        { capture: Ref.make(capture), target: Ref.make(collection) },
        { spaceId: space.db?.spaceId },
      );
    },
    [capture, invokePromise, space],
  );

  // Opens an AI chat seeded with this capture and the triage skill, prompted to propose a split.
  const aiTriage = useCallback(async () => {
    await invokePromise(
      RoutineOperation.RunPromptInNewChat,
      {
        db: space.db,
        objects: [capture],
        skills: [SENSEMAKING_SKILL_KEY],
        instructions:
          'Propose a triage of this capture into to-dos, questions, and connections. Show the split and ask me to approve or adjust before creating anything.',
      },
      { spaceId: space.db?.spaceId },
    );
  }, [capture, invokePromise, space]);

  const removeResult = useCallback(
    (relation: DerivedFrom.DerivedFrom) => {
      // Deletes the Task and the traceability relation together; neither is meaningful without the other.
      space.db.remove(Relation.getSource(relation));
      space.db.remove(relation);
    },
    [space],
  );

  const dismiss = useCallback(async () => {
    await invokePromise(SensemakingOperation.DismissCapture, { capture: Ref.make(capture) }, { spaceId: space.db?.spaceId });
  }, [capture, invokePromise, space]);

  const restore = useCallback(async () => {
    await invokePromise(SensemakingOperation.RestoreCapture, { capture: Ref.make(capture) }, { spaceId: space.db?.spaceId });
  }, [capture, invokePromise, space]);

  if (!source) {
    return null;
  }

  return (
    <div
      data-testid='inbox.capture'
      className='pbs-2 pbe-2 border-bs border-dashed border-separator first:border-bs-0 first:pbs-0 grid grid-cols-[16px_1fr] gap-2.5 items-start'
    >
      {/* Processing-state gutter dot, shared by the whole capture so the source card, results, and
          controls align in one body column. Inert in Inc 1 — Inc 2 drives its fill/colour. */}
      <div
        aria-hidden
        data-testid='inbox.capture-dot'
        className='w-[11px] h-[11px] mbs-1 rounded-full border-[1.5px] border-separator'
      />
      <div className='min-is-0'>
        <Surface.Surface type={AppSurface.CardContent} data={{ subject: source }} limit={1} />
        {derivedFromRelations.length > 0 && (
          <div
            data-testid='inbox.results-block'
            className='mbs-1.5 pbs-1.5 border-bs border-dashed border-subdued-separator'
          >
            <p
              data-testid='inbox.results-label'
              className='mbe-1 text-[9px] font-semibold uppercase tracking-[0.09em] text-[#a8a29a] dark:text-neutral-500'
            >
              {t('your-results.label')}
            </p>
            <div className='flex flex-col gap-1.5'>
              {derivedFromRelations.map((relation) => {
                const task = Relation.getSource(relation);
                return (
                  <div key={relation.id} className='grid grid-cols-[17px_1fr_auto] gap-2 items-start text-xs'>
                    <span
                      aria-hidden
                      data-testid={relation.kind === 'todo' ? 'inbox.result-icon-todo' : undefined}
                      className={`w-[15px] h-[15px] mbs-0.5 rounded-[5px] grid place-items-center text-[9px] text-white ${
                        relation.kind === 'todo' ? 'bg-blue-600' : 'bg-purple-600'
                      }`}
                    >
                      {relation.kind === 'todo' ? '✓' : '?'}
                    </span>
                    <span className='min-is-0'>
                      {task.title}
                      <span className='block text-[10px] text-description'>{t('result-trace.label')}</span>
                    </span>
                    <IconButton
                      iconOnly
                      variant='ghost'
                      density='sm'
                      icon='ph--x--regular'
                      size={3}
                      label={t('result-remove.label')}
                      classNames='text-subdued'
                      onClick={() => removeResult(relation)}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <div className='flex items-center gap-2 flex-wrap mbs-1.5'>
          {pendingKind ? (
            <div className='flex items-center gap-2 flex-wrap'>
              <Input.Root>
                <Input.TextInput
                  autoFocus
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  placeholder={t('result-body.placeholder')}
                  classNames='is-64'
                />
              </Input.Root>
              <Button density='sm' variant='primary' onClick={() => addResult(pendingKind)}>
                {pendingKind === 'todo' ? t('result-todo.label') : t('result-question.label')}
              </Button>
              <Button
                density='sm'
                onClick={() => {
                  setBody('');
                  setPendingKind(undefined);
                }}
              >
                {t('result-cancel.label')}
              </Button>
            </div>
          ) : (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button
                data-testid='inbox.add-result'
                density='sm'
                variant='outline'
                classNames='text-[11px] rounded-[7px]! border-[#d9d3c8]! text-[#4b463f] dark:text-neutral-300'
              >
                {`${t('result-add.label')} ▾`}
              </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content>
                  <DropdownMenu.Viewport>
                    <DropdownMenu.Item onClick={() => setPendingKind('todo')}>
                      {t('result-todo.label')}
                    </DropdownMenu.Item>
                    <DropdownMenu.Item onClick={() => setPendingKind('question')}>
                      {t('result-question.label')}
                    </DropdownMenu.Item>
                    <DropdownMenu.Separator />
                    {collections.length === 0 ? (
                      <DropdownMenu.Item disabled>{t('no-projects.message')}</DropdownMenu.Item>
                    ) : (
                      collections.map((collection) => (
                        <DropdownMenu.Item key={collection.id} onClick={() => connectTo(collection)}>
                          {t('connect-to.label', {
                            name: Entity.getLabel(collection) ?? t('uncategorized.label'),
                          })}
                        </DropdownMenu.Item>
                      ))
                    )}
                  </DropdownMenu.Viewport>
                  <DropdownMenu.Arrow />
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          )}
          <Button
            data-testid='inbox.ai-triage'
            density='sm'
            variant='outline'
            classNames='text-[11px] rounded-[7px]! border-[#d9d3c8]! text-[#4b463f] dark:text-neutral-300'
            onClick={aiTriage}
          >
            {t('inbox.ai-triage.label')}
          </Button>
          {capture.triagedAt ? (
            <Button
              data-testid='inbox.restore'
              density='sm'
              variant='outline'
              classNames='text-[11px] rounded-[7px]! border-[#d9d3c8]! text-[#4b463f] dark:text-neutral-300'
              onClick={restore}
            >
              {t('inbox.restore.label')}
            </Button>
          ) : (
            <Button
              data-testid='inbox.dismiss'
              density='sm'
              variant='outline'
              classNames='text-[11px] rounded-[7px]! border-[#d9d3c8]! text-[#4b463f] dark:text-neutral-300'
              onClick={dismiss}
            >
              {t('inbox.dismiss.label')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
