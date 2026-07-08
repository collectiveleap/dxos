//
// Copyright 2026 DXOS.org
//

import { describe, test } from 'vitest';

import { DXN, Obj } from '@dxos/echo';

import { SensemakingOperation } from '../types';

import { SENSEMAKING_SKILL_KEY } from './keys';
import SensemakingSkill from './sensemaking-skill';

describe('SensemakingSkill', () => {
  test('is registered under the sensemaking key and exposes CreateResult + Connect as tools', ({ expect }) => {
    const skill = SensemakingSkill.make();
    expect(Obj.getMeta(skill).key).toEqual(SENSEMAKING_SKILL_KEY);
    expect(skill.instructions).toBeDefined();
    const toolNames = skill.tools.map((t) => String(t));
    expect(toolNames).toContain(DXN.getName(SensemakingOperation.CreateResult.meta.key));
    expect(toolNames).toContain(DXN.getName(SensemakingOperation.Connect.meta.key));
  });
});
