import { TEAM_META } from './constants.ts';
import type { PartyAward, TeamId } from './types.ts';

export interface MatchTelemetry {
  winner: TeamId;
  leftDestructionPct: number;
  rightDestructionPct: number;
  leftSelfDamage: number;
  rightSelfDamage: number;
  leftCratesBroken: number;
  rightCratesBroken: number;
  leftSniperHits: number;
  rightSniperHits: number;
  leftDirectHits: number;
  rightDirectHits: number;
  leftSurvivors: number;
  rightSurvivors: number;
}

/**
 * Generates hilarious Post-Match Party Awards celebrating chaotic plays, precision snipes,
 * crate greed, and accidental self-sabotage!
 */
export function computePartyAwards(t: MatchTelemetry): PartyAward[] {
  const awards: PartyAward[] = [];

  // 1. Demolition Expert: team that inflicted the highest structural destruction on the rival house!
  const leftWreckedRival = t.rightDestructionPct;
  const rightWreckedRival = t.leftDestructionPct;
  const demoTeam: TeamId = leftWreckedRival >= rightWreckedRival ? 'left' : 'right';
  const demoPct = Math.max(leftWreckedRival, rightWreckedRival);
  awards.push({
    id: 'demolition_expert',
    title: 'Demolition Expert',
    recipient: TEAM_META[demoTeam].name,
    team: demoTeam,
    detail: `Flattened ${demoPct}% of the rival home`,
    accentColor: '#f97316',
  });

  // 2. Self-Saboteur: team that accidentally dealt the most self-damage / friendly fire!
  const maxSelf = Math.max(t.leftSelfDamage, t.rightSelfDamage);
  if (maxSelf >= 10) {
    const sabTeam: TeamId = t.leftSelfDamage >= t.rightSelfDamage ? 'left' : 'right';
    awards.push({
      id: 'self_saboteur',
      title: 'Self-Saboteur',
      recipient: TEAM_META[sabTeam].name,
      team: sabTeam,
      detail: `${Math.round(maxSelf)} friendly-fire HP wrecked`,
      accentColor: '#ef4444',
    });
  }

  // 3. Sniper Ace: precision direct-hit & sniper specialist
  const leftAcc = t.leftSniperHits * 2 + t.leftDirectHits;
  const rightAcc = t.rightSniperHits * 2 + t.rightDirectHits;
  if (Math.max(leftAcc, rightAcc) > 0) {
    const aceTeam: TeamId = leftAcc >= rightAcc ? 'left' : 'right';
    const hits = aceTeam === 'left' ? t.leftDirectHits : t.rightDirectHits;
    awards.push({
      id: 'sniper_ace',
      title: 'Sniper Ace',
      recipient: TEAM_META[aceTeam].name,
      team: aceTeam,
      detail: `${hits} pinpoint direct ${hits === 1 ? 'hit' : 'hits'}`,
      accentColor: '#38bdf8',
    });
  }

  // 4. Crate Goblin: greedily hoarded neutral crates & mystery boxes
  const maxCrates = Math.max(t.leftCratesBroken, t.rightCratesBroken);
  if (maxCrates > 0) {
    const gobTeam: TeamId = t.leftCratesBroken >= t.rightCratesBroken ? 'left' : 'right';
    awards.push({
      id: 'crate_goblin',
      title: 'Crate Goblin',
      recipient: TEAM_META[gobTeam].name,
      team: gobTeam,
      detail: `Looted ${maxCrates} bonus ${maxCrates === 1 ? 'crate' : 'crates'}`,
      accentColor: '#facc15',
    });
  }

  // Fallback fun award if match ended ultra-fast before secondary awards triggered
  if (awards.length < 2) {
    const surv = t.winner === 'left' ? t.leftSurvivors : t.rightSurvivors;
    awards.push({
      id: 'survivor_squad',
      title: 'Block Champions',
      recipient: TEAM_META[t.winner].name,
      team: t.winner,
      detail: `${surv} smiling ${surv === 1 ? 'survivor' : 'survivors'} left standing`,
      accentColor: '#10b981',
    });
  }

  return awards.slice(0, 4);
}
