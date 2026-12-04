# Project Specification — Isometric Open-World Developer Portfolio

## 1. Vision & Core Concept
An interactive, Zelda-inspired 2.5D/3D isometric open-world developer portfolio built with **React**, **Three.js**, **`@react-three/fiber`**, and **`@react-three/drei`**.

Instead of a traditional scrollable webpage, visitors explore a large, lush, sunlit pastoral island with stylized puffy trees, swaying grass, wildflowers, rocky cliff ridges, a stream crossed by a wooden footbridge, golden-hour sky/clouds, friendly animals, and interactive mini-activities—where each landmark and mechanic maps directly to a section of the portfolio.

All visual styling, proportions, materials, and island geography are grounded in the 5 reference sheets located in `docs/references/`.

---

## 2. World Layout & Portfolio Mappings

Based on the master island diorama (`docs/references/Gemini_Generated_Image_9s5vgi9s5vgi9s5v.png`), the island is organized into distinct, connected geographic zones:

| Zone / Asset | Portfolio Mapping | Location & Visual / Interactive Details |
| :--- | :--- | :--- |
| **Explorer Hero & Hang Glider** (`src/models/characters/ExplorerHero.jsx`) | **Player Avatar** | Stylized young adventurer in a teal tunic with pale chevron trim, olive-taupe hooded travel cloak with gold clasp & diamond back trim, cross-body leather satchel & belt pouch, dark slate-teal trousers, and cuffed brown boots. Supports **standing/idle**, **walking/running**, **petting/interacting**, **swimming/diving** (with diving goggles), and **flying/gliding** with a collapsible lashed-wood & patched-blue-canvas hang glider (deployed mid-air or from high vantage points, collapsed into a lashed pole bundle on land). |
| **Central Meadow & Campfire Area** (`src/models/landmarks/CampfireZone.jsx`) | **About Me** | Center of the island meadow. Cozy stone-ring campfire with flickering flames/embers, 3 notched sitting logs, stacked firewood, chopping stump with embedded axe, branch tripod with hanging cooking pot, roasting fish spit, glowing oil lantern on mossy rocks, 3 tin mugs, leather backpack, and a friendly golden puppy (red collar + gold tag) that can be petted. Sitting at the campfire reveals personal story and background. |
| **Fishing Pier & Underwater Dive Zone** (`src/models/landmarks/FishingAndDiveZone.jsx`) | **Projects** | South-East turquoise coastline & ocean cross-section.<br>**Surface Fishing View:** Wooden pier over crystal-clear turquoise water where the player casts a fishing rod; **each swimming fish represents a specific portfolio project** (with subtle glowing emblems/silhouettes) that can be caught and inspected.<br>**Underwater Diving View ("Explore / Dive"):** Transitions player (wearing diving goggles) and camera into a vertical ocean cross-section with bioluminescent coral, kelp, sunken stone arch/ruins, and glowing cyan pedestals. **As the character dives deeper, portfolio project cards/bubbles scroll vertically into view** in sequence. |
| **Vegetable Crop Farm Area** (`src/models/landmarks/CropFarmZone.jsx`) | **Interactive Mini-Game** | Western meadow. Dedicated wooden-fenced vegetable garden with rows of dark tilled soil, leafy greens/cabbages, orange pumpkins, a wooden tool shed, watering can, rake/shovel, and harvest basket for light farming gameplay. |
| **Chicken Farm Area** (`src/models/landmarks/ChickenFarmZone.jsx`) | **Interactive Mini-Game** | Eastern meadow (separate dedicated yard from the crop farm). Wooden-fenced yard with a raised wooden chicken coop and slatted ramp, hay bales, feed trough, waterer, and animated white and brown chickens pecking and hopping around. |
| **Ancient Rune Shrine** (`src/models/landmarks/RuneShrineZone.jsx`) | **Skills** | North-West rocky cliff backdrop. Mossy stone ruin arch and stepped pedestal with glowing cyan carved runes, twin stone lanterns, lush vines/ferns, and orbiting/floating cyan crystals representing technical skills and tools. |
| **Lookout Tower & Trail** (`src/models/landmarks/LookoutTowerZone.jsx`) | **Experience** | North-East elevated rocky grassy hill. Tall braced timber watchtower with dual ladders, beige canvas roof canopy, hanging warm lantern, brass telescope on tripod, barrels/crates, and multi-arrow wooden trail signposts representing career journey and education (also serves as a high launch point for hang-gliding). |

---

## 3. Color Palette (Extracted from `docs/references/`)

- **Sunlit Pastoral Greens:** `#7BC24B` (meadow highlights), `#549E3B` (mid grass), `#35712A` (shaded foliage/bushes)
- **Earth, Timber & Stone:** `#7D5333` (cliff soil / dark bark), `#A87444` (warm timber / planks / logs), `#C8A06B` (light wood / hay / canvas highlights), `#8D948B` (mossy stone), `#636B63` (ruin shadow stone)
- **Hero & Glider Palette:** `#1D8A8A` (teal tunic), `#786D54` (olive-taupe hooded cloak), `#6D452B` (leather satchel/boots), `#4A89B8` / `#64A4D4` (glider blue canvas)
- **Water & Bioluminescence:** `#3FD4E6` (shallow turquoise water), `#137A9C` (deep ocean cross-section), `#2EE8FF` (glowing runes & crystals), `#FF6FA5` / `#9E6BFF` (underwater coral accents)
- **Warm Accents & Sky:** `#FFB347` / `#FF6E30` (campfire flames & lantern glow), `#F3B749` (golden puppy & pumpkins `#E87A24`), `#FFE3B3` / `#A8D8F0` (golden-hour clouds & sky)

---

## 4. Standard 3D Asset Conventions

1. **Ground Pivot (`y = 0`):**
   - Every grounded model MUST have its local origin at `(0, 0, 0)` with its bottom-most resting surface sitting cleanly on `y = 0` (zero floating or sinking).
   - Components are horizontally centered around `x = 0, z = 0` unless an explicit sub-assembly offset is documented, with their primary front facing `+Z`.
2. **Consistent World Scale (`1 unit = 1 meter`):**
   - Explorer Hero: ~`1.6m` tall
   - Golden Puppy / Chickens: ~`0.4m–0.55m` tall
   - Campfire logs / fences / crops / barrels: ~`0.4m–0.9m` tall
   - Stylized puffy trees: ~`3.5m–5.0m` tall
   - Ancient Rune Shrine: ~`4.0m` tall; Lookout Tower: ~`6.0m–6.5m` tall
3. **Reusable Modular Components (`src/models/`):**
   - Every asset is a self-contained `.jsx` React Three Fiber component returning a root `<group>` that spreads `...props` (`position`, `rotation`, `scale`) plus clean variant/state props (e.g., `pose`, `gliderOpen`, `isDiving`, `phaseOffset`).
   - Components must have zero dependency on global HUD state, router state, or camera rigs so they render identically in `AssetShowcase.jsx` and the final open world.
   - Configure `castShadow` and `receiveShadow` intentionally on meshes.
4. **Idle & State Animations via `useFrame`:**
   - Animate swaying grass/foliage, flickering campfire flames/embers, swimming project-fish, pecking/hopping chickens, tail-wagging puppy, bobbing pier water/kelp, and orbiting rune crystals via `useFrame`.
   - Never allocate `new THREE.Vector3()`, `Color()`, or arrays inside `useFrame`; mutate refs directly and support `phaseOffset` for repeated props.

---

## 5. Planned `src/models/` Folder Structure

```text
src/
├── App.jsx
├── main.jsx
├── index.css
└── models/
    ├── AssetShowcase.jsx                  # Isolated Phase 2 inspection gallery (orbit + state toggles)
    ├── world/                             # Reusable nature, terrain & underwater environment props
    │   ├── StylizedTree.jsx               # Puffy multi-canopy tree
    │   ├── GrassAndWildflowers.jsx        # Swaying grass blades & colorful flower tufts
    │   ├── RockCluster.jsx                # Mossy boulders & cliff rock formations
    │   ├── WoodenFootbridge.jsx           # Arched stream bridge with rope-post railings
    │   ├── SkyCloud.jsx                   # Stylized golden-hour puffy cloud
    │   └── UnderwaterProps.jsx            # Bioluminescent corals, kelp, sunken ruin arch/pillars
    ├── characters/                        # Player & animated companion/wildlife models
    │   ├── ExplorerHero.jsx               # Hero + idle/run/pet/dive(goggles)/glide(collapsible glider)
    │   ├── GoldenPuppy.jsx                # Friendly puppy with red collar & wagging tail
    │   ├── Chicken.jsx                    # White & brown chickens with pecking/hopping animation
    │   └── ProjectFish.jsx                # Swimming fish with subtle glowing project emblem/silhouette
    └── landmarks/                         # Dedicated interactive portfolio zone assemblies
        ├── CampfireZone.jsx               # "About Me" — stone fire, logs, pot tripod, spit, axe stump, lantern, mugs, pack
        ├── FishingAndDiveZone.jsx         # "Projects" — pier, water block, surface fish & underwater ruin pedestals
        ├── CropFarmZone.jsx               # Western fenced vegetable garden, shed, pumpkins, watering can, rake, basket
        ├── ChickenFarmZone.jsx            # Eastern fenced chicken yard, raised coop + ramp, hay, trough, waterer
        ├── RuneShrineZone.jsx             # "Skills" — mossy rune arch, stepped pedestal, stone lanterns, glowing crystals
        └── LookoutTowerZone.jsx           # "Experience" — hilltop braced timber tower, telescope, canopy, lantern, signposts
```

---

## 6. Phased Build Plan

- **Phase 1 (Complete):** Clean React + Vite + Three.js (`three`, `@react-three/fiber`, `@react-three/drei`) workspace scaffold, visual reference verification (`docs/references/`), and `PROJECT_SPEC.md`.
- **Phase 2 (Next — via `/swarm`):** Build ONLY the reusable, modular 3D models, animated sub-assemblies (collapsible glider open/closed, flickering fire, swimming project-fish, pecking chickens, swaying grass/trees), and `src/models/AssetShowcase.jsx` to visually inspect every asset before wiring gameplay, HUDs, or modals.
- **Phase 3:** Assemble the full island terrain, stream, cobblestone paths, zone placement, isometric camera controller, and player movement/gliding/diving physics.
- **Phase 4:** Wire interactive mechanics (campfire story modal, petting puppy, fishing & vertical underwater project card diving, crop/chicken mini-games, rune shrine skills, lookout telescope/beacons) and polished UI/HUD.
