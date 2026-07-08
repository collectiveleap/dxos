//
// Copyright 2026 DXOS.org
//

import { Skill, Template } from '@dxos/compute';
import { trim } from '@dxos/util';

import { SensemakingOperation } from '../types';

import { SENSEMAKING_SKILL_KEY } from './keys';

const make = (): Skill.Skill =>
  Skill.make({
    key: SENSEMAKING_SKILL_KEY,
    name: 'Sensemaking triage',
    description: 'Triage a flagged capture into to-dos, questions, and connections.',
    tools: Skill.toolDefinitions({
      operations: [SensemakingOperation.CreateResult, SensemakingOperation.Connect],
    }),
    instructions: Template.make({
      source: trim`
        You help triage a flagged "capture" (a highlight, note, or post the user saved) into results.
        Propose splitting it into any of:
          - to-do — a concrete action to take (create with the create-result tool, kind "todo");
          - question — something to answer (create-result tool, kind "question");
          - connect — the capture belongs with a project/topic (use the connect tool to relate it).
        First propose a short, specific split and ask the user to approve or adjust. Only call the
        tools once the user approves. Keep each to-do/question to one line. Do not invent content.
      `,
    }),
  });

const skill: Skill.Definition = { key: SENSEMAKING_SKILL_KEY, make };

export default skill;
