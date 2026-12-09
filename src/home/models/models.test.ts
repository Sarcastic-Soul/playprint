import { describe, expect, it } from 'vitest';
import { ROLES } from '../../pixel/palette';
import { PICKABLE, type HouseKitId, type HouseSpec, type ItemModel } from '../types';
import { CHARACTER, FURNITURE, HOUSE_KITS, ITEMS, PROPS, buildHouse, itemById } from './index';

const ALL_ITEMS: ItemModel[] = [...PROPS, ...FURNITURE];
const VALID_ITEM_ROLES = new Set<string>([...ROLES, 'accent']);
const KEBAB = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

describe('items', () => {
  it('has the expected number of props and furniture', () => {
    expect(PROPS.length).toBeGreaterThanOrEqual(24);
    expect(FURNITURE.length).toBeGreaterThanOrEqual(26);
    expect(PROPS.every((p) => p.kind === 'prop')).toBe(true);
    expect(FURNITURE.every((p) => p.kind === 'furniture')).toBe(true);
  });

  it('has unique kebab-case ids and a lookup that matches', () => {
    const ids = ALL_ITEMS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(KEBAB);
      expect(itemById(id)?.id).toBe(id);
      expect(ITEMS[id]).toBeDefined();
    }
    expect(itemById('nope')).toBeUndefined();
    expect(itemById('constructor')).toBeUndefined();
    expect(Object.keys(ITEMS).length).toBe(ids.length);
  });

  for (const item of ALL_ITEMS) {
    describe(item.id, () => {
      it('keeps every voxel inside its size, once, with valid roles', () => {
        const seen = new Set<string>();
        for (const v of item.voxels) {
          expect(Number.isInteger(v.x) && Number.isInteger(v.y) && Number.isInteger(v.z)).toBe(true);
          expect(v.x).toBeGreaterThanOrEqual(0);
          expect(v.y).toBeGreaterThanOrEqual(0);
          expect(v.z).toBeGreaterThanOrEqual(0);
          expect(v.x).toBeLessThan(item.w);
          expect(v.y).toBeLessThan(item.h);
          expect(v.z).toBeLessThan(item.d);
          expect(VALID_ITEM_ROLES.has(v.role)).toBe(true);
          const k = `${v.x},${v.y},${v.z}`;
          expect(seen.has(k), `duplicate voxel ${k}`).toBe(false);
          seen.add(k);
        }
      });

      it('has a tight size and matching cell footprint', () => {
        expect(Math.max(...item.voxels.map((v) => v.x)) + 1).toBe(item.w);
        expect(Math.max(...item.voxels.map((v) => v.y)) + 1).toBe(item.h);
        expect(Math.max(...item.voxels.map((v) => v.z)) + 1).toBe(item.d);
        expect(Math.min(...item.voxels.map((v) => v.x))).toBe(0);
        expect(Math.min(...item.voxels.map((v) => v.z))).toBe(0);
        expect(item.cw).toBe(Math.ceil(item.w / 2));
        expect(item.cd).toBe(Math.ceil(item.d / 2));
      });

      it('stays in budget and has a name and group', () => {
        expect(item.voxels.length).toBeLessThanOrEqual(400);
        expect(item.name.length).toBeGreaterThan(0);
        expect(item.name).not.toContain('—');
        expect(item.group.length).toBeGreaterThan(0);
      });

      it('sets an accent color only if it uses the accent slot', () => {
        const uses = item.voxels.some((v) => v.role === 'accent');
        expect(item.accent !== undefined).toBe(uses);
        if (item.accent) expect(PICKABLE).toContain(item.accent);
      });
    });
  }

  it('keeps furniture under the ceiling', () => {
    for (const f of FURNITURE) expect(f.h, f.id).toBeLessThanOrEqual(8);
  });

  it('marks only flat things as walkable', () => {
    const walkable = ALL_ITEMS.filter((i) => i.walkable);
    expect(walkable.length).toBeGreaterThanOrEqual(3);
    for (const w of walkable) expect(w.h, w.id).toBeLessThanOrEqual(2);
    for (const i of ALL_ITEMS.filter((i) => i.h <= 1)) expect(i.walkable, i.id).toBe(true);
  });

  it('keeps furniture and props to a sensible footprint', () => {
    for (const i of ALL_ITEMS) {
      expect(i.cw, i.id).toBeLessThanOrEqual(4);
      expect(i.cd, i.id).toBeLessThanOrEqual(4);
    }
  });
});

const SPECS: Array<Omit<HouseSpec, 'kit'>> = [
  { wall: 'cream', roof: 'clay', trim: 'umber' },
  { wall: 'honey', roof: 'sage', trim: 'moss' },
  { wall: 'sea', roof: 'umber', trim: 'cream' },
  { wall: 'umber', roof: 'cream', trim: 'umber' },
  { wall: 'clay', roof: 'honey', trim: 'sea' },
];
const KITS = HOUSE_KITS.map((k) => k.id);

describe('house kits', () => {
  it('lists the five kits once each with a blurb and biomes', () => {
    expect([...KITS].sort()).toEqual(['adobe', 'cabin', 'cottage', 'dome', 'stilt']);
    for (const k of HOUSE_KITS) {
      expect(k.name.length).toBeGreaterThan(0);
      expect(k.blurb.length).toBeGreaterThan(0);
      expect(k.blurb).not.toContain('—');
      expect(k.biomes.length).toBeGreaterThan(0);
    }
  });

  for (const kit of KITS as HouseKitId[]) {
    for (const base of SPECS) {
      const spec: HouseSpec = { kit, ...base };
      describe(`${kit} ${base.wall}/${base.roof}/${base.trim}`, () => {
        const h = buildHouse(spec);
        const fw = h.cw * 2;
        const fd = h.cd * 2;

        it('has only resolved roles, no duplicates, and stays inside the footprint', () => {
          const roles = new Set<string>(ROLES);
          for (const list of [h.body, h.roof]) {
            const seen = new Set<string>();
            for (const v of list) {
              expect(roles.has(v.role), `role ${v.role}`).toBe(true);
              expect(v.x).toBeGreaterThanOrEqual(0);
              expect(v.x).toBeLessThan(fw);
              expect(v.z).toBeGreaterThanOrEqual(0);
              expect(v.z).toBeLessThan(fd);
              expect(v.y).toBeGreaterThanOrEqual(0);
              const k = `${v.x},${v.y},${v.z}`;
              expect(seen.has(k), `duplicate ${k}`).toBe(false);
              seen.add(k);
            }
          }
          const body = new Set(h.body.map((v) => `${v.x},${v.y},${v.z}`));
          for (const v of h.roof) expect(body.has(`${v.x},${v.y},${v.z}`), 'roof overlaps body').toBe(false);
        });

        it('fits the footprint and the voxel budget', () => {
          expect(h.cw).toBeLessThanOrEqual(8);
          expect(h.cd).toBeLessThanOrEqual(8);
          expect(h.body.length).toBeGreaterThan(0);
          expect(h.roof.length).toBeGreaterThan(0);
          expect(h.body.length + h.roof.length).toBeLessThanOrEqual(2500);
        });

        it('has a clean interior of whole cells', () => {
          const { x, z, w, d } = h.interior;
          expect(w).toBeGreaterThanOrEqual(5);
          expect(d).toBeGreaterThanOrEqual(5);
          expect(x).toBeGreaterThanOrEqual(0);
          expect(z).toBeGreaterThanOrEqual(0);
          expect(x + w).toBeLessThanOrEqual(h.cw);
          expect(z + d).toBeLessThanOrEqual(h.cd);
          for (const v of h.body) {
            if (v.y < h.floorY) continue;
            const inside = v.x >= x * 2 && v.x < (x + w) * 2 && v.z >= z * 2 && v.z < (z + d) * 2;
            expect(inside, `body voxel in the interior at ${v.x},${v.y},${v.z}`).toBe(false);
          }
          // the floor is there under every interior cell
          const floor = new Set(h.body.map((v) => `${v.x},${v.y},${v.z}`));
          for (let fx = x * 2; fx < (x + w) * 2; fx++)
            for (let fz = z * 2; fz < (z + d) * 2; fz++) expect(floor.has(`${fx},${h.floorY - 1},${fz}`), `floor at ${fx},${fz}`).toBe(true);
        });

        it('has walls about 9 voxels tall, one voxel thick', () => {
          const top = Math.max(...h.body.map((v) => v.y));
          expect(top - h.floorY + 1).toBeGreaterThanOrEqual(8);
          expect(top - h.floorY + 1).toBeLessThanOrEqual(10);
          // the voxel just inside each interior edge is empty and the wall is right outside it
          const { x, z, w } = h.interior;
          const wallX = x * 2 - 1;
          const wallY = h.floorY + 4;
          const midZ = (z + h.interior.d / 2) * 2;
          const col = (px: number, pz: number) => h.body.some((v) => v.x === px && v.z === pz && v.y === wallY);
          expect(col(wallX, Math.floor(midZ) + 3) || col(wallX, Math.floor(midZ) - 4)).toBe(true);
          expect(col(wallX - 1, Math.floor(midZ) + 3)).toBe(false);
          expect(col((x + w) * 2, Math.floor(midZ) + 3) || col((x + w) * 2, Math.floor(midZ) - 4)).toBe(true);
        });

        it('has the door in the middle of the front wall with a clear way in', () => {
          const { outside, inside } = h.door;
          const { x, z, w, d } = h.interior;
          // outside is outside the footprint and in line with the inside cell
          expect(outside.z).toBeGreaterThanOrEqual(h.cd);
          expect(outside.x).toBeGreaterThanOrEqual(0);
          expect(outside.x).toBeLessThan(h.cw);
          // inside is an interior cell, in the front row, next to the door
          expect(inside.x).toBeGreaterThanOrEqual(x);
          expect(inside.x).toBeLessThan(x + w);
          expect(inside.z).toBe(z + d - 1);
          expect(inside.x).toBe(outside.x);
          expect(inside.x).toBe(Math.floor(h.cw / 2));
          // 2 fine wide, 7 tall, clear all the way from outside to inside
          const fx0 = inside.x * 2;
          const body = new Set(h.body.map((v) => `${v.x},${v.y},${v.z}`));
          for (let fz = inside.z * 2; fz < outside.z * 2; fz++)
            for (const fxx of [fx0, fx0 + 1])
              for (let y = h.floorY; y < h.floorY + 7; y++) expect(body.has(`${fxx},${y},${fz}`), `door blocked at ${fxx},${y},${fz}`).toBe(false);
          // there is a frame: trim just beside the opening and above it
          expect(h.body.some((v) => v.x === fx0 - 1 && v.y === h.floorY + 3 && v.z === inside.z * 2 + 2)).toBe(true);
          expect(h.body.some((v) => v.x === fx0 + 2 && v.y === h.floorY + 3 && v.z === inside.z * 2 + 2)).toBe(true);
          expect(body.has(`${fx0},${h.floorY + 7},${inside.z * 2 + 2}`)).toBe(true);
          // walking up: the ground rises at most 2 voxels per step from outside to the floor
          const top = (fz: number) => {
            let t = 0;
            for (const v of h.body) if (v.x === fx0 && v.z === fz && v.y < h.floorY) t = Math.max(t, v.y + 1);
            return t;
          };
          let prev = 0;
          for (let fz = outside.z * 2 - 1; fz >= inside.z * 2; fz--) {
            const t = top(fz);
            expect(t - prev, `step at z ${fz}`).toBeGreaterThanOrEqual(0);
            expect(t - prev, `step at z ${fz}`).toBeLessThanOrEqual(2);
            prev = t;
          }
          expect(prev).toBe(h.floorY);
        });

        it('has windows on the side walls and the back wall', () => {
          const glass = base.wall === 'sea' || base.trim === 'sea' ? 'cream' : 'sea';
          const hasGlass = (pick: (v: { x: number; z: number }) => boolean) => h.body.some((v) => v.role === glass && v.y >= h.floorY && pick(v));
          const lastZ = (h.interior.z + h.interior.d) * 2;
          expect(hasGlass((v) => v.x === h.interior.x * 2 - 1)).toBe(true);
          expect(hasGlass((v) => v.x === (h.interior.x + h.interior.w) * 2)).toBe(true);
          expect(hasGlass((v) => v.z === h.interior.z * 2 - 1)).toBe(true);
          expect(lastZ).toBeGreaterThan(0);
        });
      });
    }
  }

  it('keeps every kit within budget at its largest', () => {
    for (const kit of KITS) {
      const h = buildHouse({ kit, wall: 'cream', roof: 'clay', trim: 'umber' });
      expect(h.body.length + h.roof.length, kit).toBeLessThanOrEqual(2500);
    }
  });

  it('changes colors with the spec', () => {
    const a = buildHouse({ kit: 'cottage', wall: 'cream', roof: 'clay', trim: 'umber' });
    const b = buildHouse({ kit: 'cottage', wall: 'sage', roof: 'honey', trim: 'moss' });
    expect(a.body.length).toBe(b.body.length);
    expect(a.roof.some((v) => v.role === 'clay')).toBe(true);
    expect(b.roof.some((v) => v.role === 'honey')).toBe(true);
    expect(b.roof.some((v) => v.role === 'clay')).toBe(false);
    expect(b.body.some((v) => v.role === 'sage')).toBe(true);
  });
});

describe('character', () => {
  const names = ['head', 'body', 'armL', 'armR', 'legL', 'legR'];
  it('has the six parts, once each', () => {
    expect(CHARACTER.parts.map((p) => p.name).sort()).toEqual([...names].sort());
  });

  it('is 6 tall, small, and its parts do not overlap or leave the box', () => {
    expect(CHARACTER.h).toBe(6);
    expect(CHARACTER.w).toBeGreaterThanOrEqual(4);
    expect(CHARACTER.w).toBeLessThanOrEqual(5);
    expect(CHARACTER.d).toBeGreaterThanOrEqual(2);
    expect(CHARACTER.d).toBeLessThanOrEqual(3);
    const seen = new Set<string>();
    const roles = new Set<string>([...ROLES, 'accent']);
    for (const p of CHARACTER.parts) {
      expect(p.voxels.length).toBeGreaterThan(0);
      for (const v of p.voxels) {
        expect(v.x).toBeGreaterThanOrEqual(0);
        expect(v.x).toBeLessThan(CHARACTER.w);
        expect(v.y).toBeGreaterThanOrEqual(0);
        expect(v.y).toBeLessThan(CHARACTER.h);
        expect(v.z).toBeGreaterThanOrEqual(0);
        expect(v.z).toBeLessThan(CHARACTER.d);
        expect(roles.has(v.role)).toBe(true);
        const k = `${v.x},${v.y},${v.z}`;
        expect(seen.has(k), `overlap ${k}`).toBe(false);
        seen.add(k);
      }
      expect(p.pivot.y).toBeGreaterThanOrEqual(0);
      expect(p.pivot.y).toBeLessThanOrEqual(CHARACTER.h);
    }
    const maxY = Math.max(...CHARACTER.parts.flatMap((p) => p.voxels.map((v) => v.y)));
    expect(maxY + 1).toBe(CHARACTER.h);
  });

  it('colors the shirt with the accent slot and has no other slots', () => {
    const roles = CHARACTER.parts.flatMap((p) => p.voxels.map((v) => v.role));
    expect(roles).toContain('accent');
    for (const r of roles) expect(['wall', 'roof', 'trim']).not.toContain(r);
  });
});
