import type { BlockBlueprint, NeutralStructureId } from '../types.ts';

export interface NeutralStructureSpec {
  id: NeutralStructureId;
  name: string;
  blocks: BlockBlueprint[];
  minClearY: number; // negative Y relative to GROUND_Y marking top clearance for sky boxes/gadgets
}

export const NEUTRAL_STRUCTURE_ORDER: ReadonlyArray<NeutralStructureId> = [
  'shed',
  'gazebo',
  'billboard',
  'treehouse_outpost',
];

/**
 * 4 handcrafted, 100% symmetrical, zero-overlap destructible center-street structures
 * housing Golden Bonus Crates (`propKind: 'bonus_crate'`) to drive intense middle-zone tug-of-war!
 */
export const NEUTRAL_STRUCTURES: Record<NeutralStructureId, NeutralStructureSpec> = {
  shed: {
    id: 'shed',
    name: 'Neighborhood Shed',
    minClearY: -265,
    blocks: [
      // Ground floor timber walls (y: 0..-108)
      { x: -112, y: -54, w: 22, h: 108, material: 'wood', style: 'half_timber' },
      { x: -38, y: -54, w: 18, h: 108, material: 'glass' },
      { x: 38, y: -54, w: 18, h: 108, material: 'glass' },
      { x: 112, y: -54, w: 22, h: 108, material: 'wood', style: 'half_timber' },
      // Golden Bonus Crate on ground floor + backyard grill hazard
      { x: 0, y: -17, w: 34, h: 34, material: 'prop', propKind: 'bonus_crate' },
      { x: -75, y: -24, w: 34, h: 48, material: 'prop', propKind: 'gas_grill' },
      { x: 75, y: -24, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      // Attic deck slab (y: -108..-128)
      { x: 0, y: -118, w: 266, h: 20, material: 'wood' },
      // Attic loft pillars & 2nd Golden Bonus Crate (y: -128..-212)
      { x: -78, y: -170, w: 20, h: 84, material: 'wood' },
      { x: 78, y: -170, w: 20, h: 84, material: 'wood' },
      { x: 0, y: -145, w: 34, h: 34, material: 'prop', propKind: 'bonus_crate' },
      // Shed roof slab (y: -212..-234)
      { x: 0, y: -223, w: 214, h: 22, material: 'roof', style: 'awning' },
    ],
  },
  gazebo: {
    id: 'gazebo',
    name: 'Park Gazebo',
    minClearY: -285,
    blocks: [
      // Elevated stone plinth (y: 0..-28)
      { x: -96, y: -14, w: 80, h: 28, material: 'brick', style: 'stone_arch' },
      { x: 0, y: -14, w: 104, h: 28, material: 'brick', style: 'stone_arch' },
      { x: 96, y: -14, w: 80, h: 28, material: 'brick', style: 'stone_arch' },
      // Gazebo deck beam (y: -28..-46)
      { x: 0, y: -37, w: 284, h: 18, material: 'wood' },
      // 4 open pavilion columns (y: -46..-162)
      { x: -120, y: -104, w: 20, h: 116, material: 'wood', style: 'marble_colonnade' },
      { x: -46, y: -104, w: 18, h: 116, material: 'glass' },
      { x: 46, y: -104, w: 18, h: 116, material: 'glass' },
      { x: 120, y: -104, w: 20, h: 116, material: 'wood', style: 'marble_colonnade' },
      // Two Golden Bonus Crates sheltered inside pavilion!
      { x: -83, y: -63, w: 34, h: 34, material: 'prop', propKind: 'bonus_crate' },
      { x: 83, y: -63, w: 34, h: 34, material: 'prop', propKind: 'bonus_crate' },
      // Lower eave canopy (y: -162..-184)
      { x: 0, y: -173, w: 296, h: 22, material: 'roof', style: 'pagoda_eave' },
      // Upper cupola lantern & bell (y: -184..-254)
      { x: -56, y: -214, w: 18, h: 60, material: 'wood' },
      { x: 56, y: -214, w: 18, h: 60, material: 'wood' },
      { x: 0, y: -212, w: 38, h: 56, material: 'prop', propKind: 'bell' },
      { x: 0, y: -254, w: 164, h: 20, material: 'roof', style: 'copper_mansard' },
    ],
  },
  billboard: {
    id: 'billboard',
    name: 'Billboard Tower',
    minClearY: -335,
    blocks: [
      // Sturdy billboard legs supporting reinforced steel upper catwalk (y: 0..-144)
      { x: -96, y: -72, w: 24, h: 144, material: 'wood', style: 'neon_arcade' },
      { x: 96, y: -72, w: 24, h: 144, material: 'wood', style: 'neon_arcade' },
      // Ground stash underneath billboard
      { x: 0, y: -17, w: 34, h: 34, material: 'prop', propKind: 'bonus_crate' },
      // Catwalk steel girder deck (y: -144..-166)
      { x: 0, y: -155, w: 276, h: 22, material: 'steel', style: 'hazard_steel' },
      // Billboard sign bay with glass display panels & Golden Crate + Fireworks stash (y: -166..-282)
      { x: -116, y: -224, w: 22, h: 116, material: 'wood', style: 'neon_arcade' },
      { x: -42, y: -224, w: 18, h: 116, material: 'glass' },
      { x: 42, y: -224, w: 18, h: 116, material: 'glass' },
      { x: 116, y: -224, w: 22, h: 116, material: 'wood', style: 'neon_arcade' },
      { x: 0, y: -183, w: 34, h: 34, material: 'prop', propKind: 'bonus_crate' },
      { x: -79, y: -191, w: 38, h: 50, material: 'prop', propKind: 'firework_stash' },
      { x: 79, y: -191, w: 38, h: 50, material: 'prop', propKind: 'firework_stash' },
      // Top billboard marquee cornice (y: -282..-304)
      { x: 0, y: -293, w: 282, h: 22, material: 'roof', style: 'neon_arcade' },
    ],
  },
  treehouse_outpost: {
    id: 'treehouse_outpost',
    name: 'Center Treehouse',
    minClearY: -330,
    blocks: [
      // Sturdy central redwood trunk pair (y: 0..-140)
      { x: -58, y: -70, w: 34, h: 140, material: 'wood', style: 'bark' },
      { x: 58, y: -70, w: 34, h: 140, material: 'wood', style: 'bark' },
      // Bouncy couch tucked beneath the treehouse!
      { x: 0, y: -20, w: 52, h: 40, material: 'prop', propKind: 'couch' },
      // Treehouse timber deck (y: -140..-162)
      { x: 0, y: -151, w: 274, h: 22, material: 'wood', style: 'alpine_log' },
      // Treehouse cabin walls & twin Golden Bonus Crates (y: -162..-268)
      { x: -110, y: -215, w: 22, h: 106, material: 'wood', style: 'alpine_log' },
      { x: 0, y: -215, w: 22, h: 106, material: 'wood', style: 'alpine_log' },
      { x: 110, y: -215, w: 22, h: 106, material: 'wood', style: 'alpine_log' },
      { x: -55, y: -179, w: 34, h: 34, material: 'prop', propKind: 'bonus_crate' },
      { x: 55, y: -179, w: 34, h: 34, material: 'prop', propKind: 'bonus_crate' },
      // Leafy canopy roof deck (y: -268..-294)
      { x: 0, y: -281, w: 288, h: 26, material: 'roof', style: 'canopy' },
    ],
  },
};

export function pickNeutralStructure(
  rng: () => number,
  override?: NeutralStructureId | null
): NeutralStructureSpec {
  if (override && NEUTRAL_STRUCTURES[override]) {
    return NEUTRAL_STRUCTURES[override];
  }
  const idx = Math.floor(rng() * NEUTRAL_STRUCTURE_ORDER.length) % NEUTRAL_STRUCTURE_ORDER.length;
  return NEUTRAL_STRUCTURES[NEUTRAL_STRUCTURE_ORDER[idx]];
}
