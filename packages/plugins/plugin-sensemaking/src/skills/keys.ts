//
// Copyright 2026 DXOS.org
//

// Lives apart from the skill module so `Capture.ts` can reference it via `SkillsAnnotation` without
// importing the skill (skill → operations → Capture would cycle). Must be a dotted reverse-DNS key.
export const SENSEMAKING_SKILL_KEY = 'org.dxos.skill.sensemaking';
