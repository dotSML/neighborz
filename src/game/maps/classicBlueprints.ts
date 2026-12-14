import type { HouseMapSpec, TemplateMapId } from '../types.ts';

export const CLASSIC_PARTY_MAP_IDS: ReadonlyArray<TemplateMapId> = [
  'suburban_classic',
  'brownstone_towers',
  'bunker_attic',
  'mansion_courtyard',
];

/**
 * 4 crisp, competitively balanced Classic Party House Blueprints featuring:
 * - Zero overlapping blocks & zero open-seam load paths (100% Frame-1 stable!)
 * - Distinct Wood, Glass, Brick, Roof & Reinforced Steel structural roles
 * - Comedic interactive room hazards (Gas Grill, Bouncy Couch, Short-Circuit TV, Chandelier, TNT)
 */
export const CLASSIC_PARTY_MAPS: Record<
  'suburban_classic' | 'brownstone_towers' | 'bunker_attic' | 'mansion_courtyard',
  HouseMapSpec
> = {
  suburban_classic: {
    id: 'suburban_classic',
    name: 'Suburban Classic',
    tagline: 'Cozy 3-story family home with garage gas grill, bouncy sofa & attic den',
    stories: '3 Stories',
    foundationWidth: 560,
    footprintWidth: 560,
    footprintHeight: 460,
    wallpaperTint: '#fff5e4',
    wallpaperPattern: 'stripes',
    wallpaperRects: [
      { x: 0, y: -124, w: 500, h: 124 },
      { x: 0, y: -266, w: 460, h: 120 },
      { x: 0, y: -396, w: 340, h: 108 },
    ],
    ornaments: [
      {
        kind: 'gable_roof',
        x: 0,
        y: -418,
        supportX: 0,
        supportY: -407,
        supportHalfW: 190,
        supportHalfH: 18,
        width: 380,
        height: 78,
        accent: '#b9382c',
      },
      {
        kind: 'chimney_smoke',
        x: -120,
        y: -470,
        supportX: -120,
        supportY: -407,
        supportHalfW: 80,
        supportHalfH: 20,
      },
    ],
    blocks: [
      // === STORY 1: GARAGE & LIVING ROOM (y: 0..-124) ===
      { x: -244, y: -62, w: 26, h: 124, material: 'brick' },
      { x: -82, y: -62, w: 22, h: 124, material: 'wood' },
      { x: 82, y: -62, w: 22, h: 124, material: 'wood' },
      { x: 244, y: -62, w: 20, h: 124, material: 'glass' },
      // Interactive room hazards: Gas Grill in garage, Bouncy Couch + Short-Circuit TV in living room!
      { x: -196, y: -24, w: 34, h: 48, material: 'prop', propKind: 'gas_grill' },
      { x: -16, y: -20, w: 52, h: 40, material: 'prop', propKind: 'couch' },
      { x: 42, y: -22, w: 40, h: 44, material: 'prop', propKind: 'tv' },
      // Story 1 ceiling deck (y: -124..-146)
      { x: 0, y: -135, w: 536, h: 22, material: 'wood' },

      // === STORY 2: BEDROOMS & ARCADE HALL (y: -146..-266) ===
      { x: -224, y: -206, w: 24, h: 120, material: 'brick' },
      { x: -74, y: -206, w: 22, h: 120, material: 'wood' },
      { x: 74, y: -206, w: 22, h: 120, material: 'wood' },
      { x: 224, y: -206, w: 20, h: 120, material: 'glass' },
      { x: -184, y: -174, w: 36, h: 56, material: 'prop', propKind: 'arcade' },
      { x: 0, y: -174, w: 36, h: 56, material: 'prop', propKind: 'bookshelf' },
      // Story 2 ceiling deck (y: -266..-288)
      { x: 0, y: -277, w: 492, h: 22, material: 'wood' },

      // === STORY 3: ATTIC PENTHOUSE (y: -288..-396) ===
      { x: -166, y: -342, w: 22, h: 108, material: 'wood' },
      { x: 0, y: -342, w: 22, h: 108, material: 'wood' },
      { x: 166, y: -342, w: 20, h: 108, material: 'glass' },
      { x: -126, y: -312, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      // Pitched attic roof deck (y: -396..-418)
      { x: 0, y: -407, w: 404, h: 22, material: 'roof' },
    ],
    neighborSpots: [
      { x: 162, y: -24 },
      { x: 148, y: -170 },
      { x: 84, y: -312 },
      { x: -124, y: -170 },
      { x: -134, y: -24 },
      { x: -56, y: -312 },
    ],
  },

  brownstone_towers: {
    id: 'brownstone_towers',
    name: 'Tall Brownstone Towers',
    tagline: 'Narrow 5-story brick & steel-girder city walkup with glass bay windows',
    stories: '5 Stories',
    foundationWidth: 420,
    footprintWidth: 420,
    footprintHeight: 685,
    wallpaperTint: '#f7ece0',
    wallpaperPattern: 'brick_interior',
    wallpaperRects: [
      { x: 0, y: -120, w: 360, h: 120 },
      { x: 0, y: -258, w: 360, h: 116 },
      { x: 0, y: -396, w: 360, h: 116 },
      { x: 0, y: -534, w: 340, h: 116 },
      { x: 0, y: -662, w: 300, h: 106 },
    ],
    ornaments: [
      {
        kind: 'water_tower',
        x: -76,
        y: -684,
        supportX: -76,
        supportY: -673,
        supportHalfW: 90,
        supportHalfH: 18,
      },
      {
        kind: 'balcony_railing',
        x: 166,
        y: -280,
        supportX: 160,
        supportY: -269,
        supportHalfW: 50,
        supportHalfH: 18,
        width: 58,
      },
    ],
    blocks: [
      // === STORY 1: MASONRY BASE & STEEL FLOOR GIRDER (y: 0..-120) ===
      { x: -176, y: -60, w: 28, h: 120, material: 'brick', style: 'brick_deco' },
      { x: 0, y: -60, w: 24, h: 120, material: 'brick', style: 'brick_deco' },
      { x: 176, y: -60, w: 24, h: 120, material: 'brick', style: 'brick_deco' },
      { x: -92, y: -26, w: 36, h: 52, material: 'prop', propKind: 'steam_boiler' },
      // Story 1 reinforced steel transfer girder (y: -120..-142)
      { x: 0, y: -131, w: 404, h: 22, material: 'steel', style: 'steel' },

      // === STORY 2 (y: -142..-258) ===
      { x: -176, y: -200, w: 26, h: 116, material: 'brick' },
      { x: 0, y: -200, w: 22, h: 116, material: 'wood' },
      { x: 176, y: -200, w: 20, h: 116, material: 'glass' },
      { x: -88, y: -162, w: 52, h: 40, material: 'prop', propKind: 'couch' },
      // Story 2 slab (y: -258..-280)
      { x: 0, y: -269, w: 404, h: 22, material: 'wood' },

      // === STORY 3 (y: -280..-396) ===
      { x: -176, y: -338, w: 26, h: 116, material: 'brick' },
      { x: 0, y: -338, w: 22, h: 116, material: 'wood' },
      { x: 176, y: -338, w: 20, h: 116, material: 'glass' },
      { x: -88, y: -302, w: 40, h: 44, material: 'prop', propKind: 'tv' },
      // Story 3 slab (y: -396..-418)
      { x: 0, y: -407, w: 396, h: 22, material: 'wood' },

      // === STORY 4 (y: -418..-534) ===
      { x: -166, y: -476, w: 24, h: 116, material: 'brick' },
      { x: 0, y: -476, w: 22, h: 116, material: 'wood' },
      { x: 166, y: -476, w: 20, h: 116, material: 'glass' },
      { x: -122, y: -442, w: 34, h: 48, material: 'prop', propKind: 'gas_grill' },
      // Story 4 slab (y: -534..-556)
      { x: 0, y: -545, w: 376, h: 22, material: 'wood' },

      // === STORY 5: ROOFTOP STUDIO (y: -556..-662) ===
      { x: -146, y: -609, w: 24, h: 106, material: 'brick' },
      { x: 0, y: -609, w: 20, h: 106, material: 'wood' },
      { x: 146, y: -609, w: 20, h: 106, material: 'glass' },
      { x: -72, y: -581, w: 38, h: 50, material: 'prop', propKind: 'firework_stash' },
      // Rooftop cornice (y: -662..-684)
      { x: 0, y: -673, w: 344, h: 22, material: 'roof', style: 'brick_deco' },
    ],
    neighborSpots: [
      { x: 88, y: -24 },
      { x: 88, y: -166 },
      { x: 88, y: -304 },
      { x: 82, y: -442 },
      { x: 74, y: -580 },
      { x: -56, y: -442 },
    ],
  },

  bunker_attic: {
    id: 'bunker_attic',
    name: 'Bunker & Attic',
    tagline: 'Steel-armored lower bunker under a fragile glass-and-timber penthouse — lob high!',
    stories: '4 Stories',
    foundationWidth: 580,
    footprintWidth: 580,
    footprintHeight: 540,
    wallpaperTint: '#e8eef5',
    wallpaperPattern: 'grid_tile',
    wallpaperRects: [
      { x: 0, y: -124, w: 520, h: 124 },
      { x: 0, y: -266, w: 480, h: 120 },
      { x: 0, y: -396, w: 420, h: 108 },
      { x: 0, y: -518, w: 320, h: 100 },
    ],
    ornaments: [
      {
        kind: 'radar',
        x: -96,
        y: -540,
        supportX: -96,
        supportY: -529,
        supportHalfW: 80,
        supportHalfH: 18,
      },
    ],
    blocks: [
      // === STORY 1: REINFORCED STEEL BUNKER (y: 0..-124) ===
      { x: -252, y: -62, w: 28, h: 124, material: 'steel', style: 'steel' },
      { x: -84, y: -62, w: 24, h: 124, material: 'brick' },
      { x: 84, y: -62, w: 24, h: 124, material: 'brick' },
      { x: 252, y: -62, w: 28, h: 124, material: 'steel', style: 'hazard_steel' },
      { x: -198, y: -22, w: 40, h: 44, material: 'prop', propKind: 'tv' },
      { x: 0, y: -24, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      // Steel bunker roof slab (y: -124..-146) — forces creative angled, lob, mole, or boomerang shots!
      { x: 0, y: -135, w: 556, h: 22, material: 'steel', style: 'hazard_steel' },

      // === STORY 2: LIVING QUARTERS (y: -146..-266) ===
      { x: -232, y: -206, w: 24, h: 120, material: 'brick' },
      { x: -76, y: -206, w: 22, h: 120, material: 'wood' },
      { x: 76, y: -206, w: 22, h: 120, material: 'wood' },
      { x: 232, y: -206, w: 20, h: 120, material: 'glass' },
      { x: -154, y: -166, w: 52, h: 40, material: 'prop', propKind: 'couch' },
      { x: 0, y: -170, w: 34, h: 48, material: 'prop', propKind: 'gas_grill' },
      // Story 2 wood floor (y: -266..-288)
      { x: 0, y: -277, w: 504, h: 22, material: 'wood' },

      // === STORY 3: GLASS SUNROOM (y: -288..-396) ===
      { x: -202, y: -342, w: 22, h: 108, material: 'wood' },
      { x: -66, y: -342, w: 20, h: 108, material: 'glass' },
      { x: 66, y: -342, w: 20, h: 108, material: 'glass' },
      { x: 202, y: -342, w: 20, h: 108, material: 'glass' },
      { x: 0, y: -369, w: 44, h: 54, material: 'prop', propKind: 'chandelier' },
      // Story 3 ceiling (y: -396..-418)
      { x: 0, y: -407, w: 444, h: 22, material: 'wood' },

      // === STORY 4: FRAGILE ATTIC LOOKOUT (y: -418..-518) ===
      { x: -152, y: -468, w: 20, h: 100, material: 'wood' },
      { x: 0, y: -468, w: 20, h: 100, material: 'wood' },
      { x: 152, y: -468, w: 18, h: 100, material: 'glass' },
      { x: -76, y: -443, w: 38, h: 50, material: 'prop', propKind: 'firework_stash' },
      // Fragile attic roof (y: -518..-540)
      { x: 0, y: -529, w: 348, h: 22, material: 'roof' },
    ],
    neighborSpots: [
      { x: 168, y: -24 },
      { x: 154, y: -170 },
      { x: 134, y: -312 },
      { x: 76, y: -442 },
      { x: -134, y: -312 },
      { x: -134, y: -24 },
    ],
  },

  mansion_courtyard: {
    id: 'mansion_courtyard',
    name: 'Mansion Courtyard',
    tagline: 'Twin-wing estate with grand chandelier foyer, BBQ courtyard & plush lounges',
    stories: '4 Stories',
    foundationWidth: 720,
    footprintWidth: 720,
    footprintHeight: 544,
    wallpaperTint: '#fbf2e4',
    wallpaperPattern: 'chevron',
    wallpaperRects: [
      { x: 0, y: -126, w: 660, h: 126 },
      { x: 0, y: -272, w: 620, h: 124 },
      { x: -200, y: -404, w: 220, h: 110 },
      { x: 200, y: -404, w: 220, h: 110 },
      { x: 0, y: -522, w: 260, h: 96 },
    ],
    ornaments: [
      {
        kind: 'arch_portico',
        x: 0,
        y: -126,
        supportX: 0,
        supportY: -137,
        supportHalfW: 160,
        supportHalfH: 18,
        width: 148,
        height: 126,
      },
      {
        kind: 'balcony_railing',
        x: 0,
        y: -294,
        supportX: 0,
        supportY: -283,
        supportHalfW: 100,
        supportHalfH: 18,
        width: 160,
      },
      {
        kind: 'mansard_dormer',
        x: -200,
        y: -426,
        supportX: -200,
        supportY: -415,
        supportHalfW: 100,
        supportHalfH: 18,
        width: 170,
        height: 52,
      },
      {
        kind: 'mansard_dormer',
        x: 200,
        y: -426,
        supportX: 200,
        supportY: -415,
        supportHalfW: 100,
        supportHalfH: 18,
        width: 170,
        height: 52,
      },
    ],
    blocks: [
      // === STORY 1: GRAND FOYER & COURTYARD WINGS (y: 0..-126) ===
      { x: -326, y: -63, w: 26, h: 126, material: 'brick', style: 'stone_arch' },
      { x: -164, y: -63, w: 24, h: 126, material: 'brick', style: 'marble_colonnade' },
      { x: 164, y: -63, w: 24, h: 126, material: 'brick', style: 'marble_colonnade' },
      { x: 326, y: -63, w: 22, h: 126, material: 'glass' },
      { x: -245, y: -20, w: 52, h: 40, material: 'prop', propKind: 'couch' },
      { x: -36, y: -99, w: 44, h: 54, material: 'prop', propKind: 'chandelier' },
      { x: 80, y: -24, w: 34, h: 48, material: 'prop', propKind: 'gas_grill' },
      // Story 1 twin slabs with tight 2px seam (y: -126..-148)
      { x: -176, y: -137, w: 350, h: 22, material: 'wood' },
      { x: 176, y: -137, w: 350, h: 22, material: 'wood' },

      // === STORY 2: BALLROOM & ARCADE SUITE (y: -148..-272) ===
      { x: -306, y: -210, w: 24, h: 124, material: 'brick' },
      { x: -124, y: -210, w: 22, h: 124, material: 'wood' },
      { x: 124, y: -210, w: 22, h: 124, material: 'wood' },
      { x: 306, y: -210, w: 20, h: 124, material: 'glass' },
      { x: -254, y: -176, w: 36, h: 56, material: 'prop', propKind: 'arcade' },
      { x: 0, y: -170, w: 40, h: 44, material: 'prop', propKind: 'tv' },
      // Story 2 continuous deck (y: -272..-294)
      { x: -164, y: -283, w: 326, h: 22, material: 'wood' },
      { x: 164, y: -283, w: 326, h: 22, material: 'wood' },

      // === STORY 3: TWIN COURTYARD WINGS + CENTRAL BBQ ARCHWAY (y: -294..-404) ===
      // Left wing
      { x: -300, y: -349, w: 22, h: 110, material: 'brick' },
      { x: -102, y: -349, w: 24, h: 110, material: 'wood' },
      { x: -201, y: -318, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      // Central courtyard BBQ grill!
      { x: 0, y: -318, w: 34, h: 48, material: 'prop', propKind: 'gas_grill' },
      // Right wing
      { x: 102, y: -349, w: 24, h: 110, material: 'wood' },
      { x: 300, y: -349, w: 20, h: 110, material: 'glass' },
      // Story 3 wing eaves + central skybridge deck spanning courtyard (y: -404..-426)
      { x: -209, y: -415, w: 208, h: 22, material: 'roof', style: 'copper_mansard' },
      { x: 0, y: -415, w: 206, h: 22, material: 'wood' },
      { x: 209, y: -415, w: 208, h: 22, material: 'roof', style: 'copper_mansard' },

      // === STORY 4: SKYBRIDGE BELVEDERE (y: -426..-522) ===
      { x: -92, y: -474, w: 22, h: 96, material: 'wood' },
      { x: 92, y: -474, w: 22, h: 96, material: 'wood' },
      { x: 0, y: -454, w: 38, h: 56, material: 'prop', propKind: 'bell' },
      { x: 0, y: -533, w: 248, h: 22, material: 'roof', style: 'copper_mansard' },
    ],
    neighborSpots: [
      { x: 245, y: -24 },
      { x: 215, y: -172 },
      { x: 201, y: -318 },
      { x: -84, y: -24 },
      { x: -182, y: -172 },
      { x: -50, y: -450 },
    ],
  },
};
