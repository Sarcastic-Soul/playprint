# Home builder design

Playprint has two halves:

1. **Play** (about 90 s): four tiny games. Each one builds a part of a Pocket World, with a research-backed card.
2. **Build**: your play picks the land. You choose one of the 3 lands that suit you, then build and decorate a home on it, and share it. Friends visit it and walk around as a small character.

## Flow

home → say → 4 games and cards → **choose your land** → **build** (house, outside, inside) → name it and share → `?w=<id>` opens **visit** mode.

## How play shapes the land

The four portrait params from the games (`src/engine/profile.ts`) still drive the land, in the same way they drive the Pocket World:

| Game | Param | On the land |
|---|---|---|
| Pump It | shape | Relief: gentle hills or steep peaks and cliffs |
| Bomb Squad | texture | Plants: tidy rows and gardens, or a wild scatter |
| Split the Pot | warmth | Light: cool dawn to warm sunset, and the second islet with a bridge |
| The Stuck Lock | motion | Weather and movement: windmill, clouds, water |

The params also rank the six biomes (meadow, beach, desert, jungle, mountain, snow). The top 3 are offered with a short reason each. The player picks one.

## Units

- Land cell = 1 unit, land voxels are 1 unit.
- Built things (house, props, furniture, character) use fine voxels of 0.5 units, so they have more detail than the land.
- Items snap to whole cells and turn in quarter turns.

## Files

| File | What |
|---|---|
| `src/home/types.ts` | Shared contract: land, house, items, saved design |
| `src/home/biomes.ts` | Biome palettes, names, and `suggestBiomes(params)` |
| `src/home/land.ts` | `generateLand(params, biome, seed)`: land data plus a render world |
| `src/home/models/` | House kits (`buildHouse`), prop and furniture catalogs, the character |
| `src/home/design.ts` | Placement rules and `validateDesign` (shared with the Lambda) |
| `src/home/HomeStage.ts` | Renderer: land, house, items, picking, visit mode |
| `src/home/*.tsx` | Builder and visit screens |

## Saved design

`HomeDesign` in `src/home/types.ts`: biome, house kit and colors, and two lists of placed items (outside on land cells, inside on interior cells). It is a few KB at most. The submit-run Lambda checks it (known ids, limits, in bounds, biome is one of the 3 offered for that run) before saving it with the run.

## Visitors

A visitor walks a small character around the land and into the house (tap to move on phones, WASD or arrows on laptops). The roof fades when they step inside. Visitors can leave a stamp from a fixed set (no free text, so nothing needs moderating).

## Dev previews

Run `npm run dev`, then open:

- `/?dev=builder`: the land pick and builder without playing the games. `&biome=snow` skips the pick, `&p=60,40,70,50,60` sets shape, texture, warmth, edge and motion (0 to 100).
- `/?dev=land`: every biome with sliders, the plot outline, door cell and spawn.
- `/?dev=models`: every house kit, prop, piece of furniture and the character.
