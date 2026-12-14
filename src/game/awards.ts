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
  leftComeback?: boolean;
  rightComeback?: boolean;
  leftMaxCollapseBlocks?: number;
  rightMaxCollapseBlocks?: number;
  leftCrushKos?: number;
  rightCrushKos?: number;
  leftTrickShots?: number;
  rightTrickShots?: number;
}

/**
 * Generates hilarious Post-Match Party Awards celebrating chaotic plays, precision snipes,
 * comebacks, domino collapses, pancake crushes, trick shots, crate greed, and accidental self-sabotage!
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

  // 2. Comeback Kid: won after trailing by 2+ survivors (or surviving Last Stand!)
  if (
    (t.winner === 'left' && t.leftComeback) ||
    (t.winner === 'right' && t.rightComeback)
  ) {
    awards.push({
      id: 'comeback_kid',
      title: 'Comeback Kid',
      recipient: TEAM_META[t.winner].name,
      team: t.winner,
      detail: 'Rallied back from the brink to steal the street',
      accentColor: '#f59e0b',
    });
  }

  // 3. Self-Saboteur: team that accidentally dealt the most self-damage / friendly fire!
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

  // 4. Sniper Ace: precision direct-hit & sniper specialist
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

  // 5. Crate Goblin: greedily hoarded neutral crates & mystery boxes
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

  // 6. Domino Master: largest single-turn structural collapse chain!
  const leftCollapse = t.leftMaxCollapseBlocks ?? 0;
  const rightCollapse = t.rightMaxCollapseBlocks ?? 0;
  const maxCollapse = Math.max(leftCollapse, rightCollapse);
  if (maxCollapse >= 6) {
    const domTeam: TeamId = leftCollapse >= rightCollapse ? 'left' : 'right';
    awards.push({
      id: 'domino_master',
      title: 'Domino Master',
      recipient: TEAM_META[domTeam].name,
      team: domTeam,
      detail: `Dropped ${maxCollapse} blocks in one cascade`,
      accentColor: '#a855f7',
    });
  }

  // 7. Pancake Chef: falling-roof / beam crush KOs!
  const leftCrushes = t.leftCrushKos ?? 0;
  const rightCrushes = t.rightCrushKos ?? 0;
  const maxCrushes = Math.max(leftCrushes, rightCrushes);
  if (maxCrushes > 0) {
    const chefTeam: TeamId = leftCrushes >= rightCrushes ? 'left' : 'right';
    awards.push({
      id: 'pancake_chef',
      title: 'Pancake Chef',
      recipient: TEAM_META[chefTeam].name,
      team: chefTeam,
      detail: `Flattened ${maxCrushes} rival${maxCrushes === 1 ? '' : 's'} under falling roofs`,
      accentColor: '#fb7185',
    });
  }

  // 8. Trickshot Legend: portals, bumpers, couch bounces, backstabs, bank shots!
  const leftTricks = t.leftTrickShots ?? 0;
  const rightTricks = t.rightTrickShots ?? 0;
  const maxTricks = Math.max(leftTricks, rightTricks);
  if (maxTricks > 0) {
    const trickTeam: TeamId = leftTricks >= rightTricks ? 'left' : 'right';
    awards.push({
      id: 'trickshot_legend',
      title: 'Trickshot Legend',
      recipient: TEAM_META[trickTeam].name,
      team: trickTeam,
      detail: `Landed ${maxTricks} crowd-pleasing trick ${maxTricks === 1 ? 'shot' : 'shots'}`,
      accentColor: '#2dd4bf',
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
