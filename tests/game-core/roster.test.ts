import { describe, expect, it } from "vitest";
import { FIXED_DT } from "@elemental-clash/shared";
import {
  AIR_GALE_DASH_DEF,
  CHARACTER_LIST,
  computeComboScaledDamage,
  createInitialArenaWorld,
  createPlayerInput,
  EARTH_BOULDER_TOSS_DEF,
  EMPTY_PLAYER_INPUT,
  getCharacterDefinition,
  stepArenaWorld,
  type ArenaWorldState,
} from "@elemental-clash/game-core";

describe("Four-fighter elemental roster and Earth/Air specials", () => {
  it("exposes all four distinct elemental warriors with unique stat profiles", () => {
    expect(CHARACTER_LIST.map((c) => c.id)).toEqual(["kael", "mira", "doran", "aeris"]);

    const doran = getCharacterDefinition("doran");
    const aeris = getCharacterDefinition("aeris");
    expect(doran.element).toBe("earth");
    expect(aeris.element).toBe("air");
    // Doran is tankier and slower; Aeris is faster with a higher jump
    expect(doran.stats.maxHealth).toBeGreaterThan(aeris.stats.maxHealth);
    expect(aeris.stats.moveSpeed).toBeGreaterThan(doran.stats.moveSpeed);
    expect(aeris.stats.jumpVelocity).toBeGreaterThan(doran.stats.jumpVelocity);

    // Every warrior declares accurate move list descriptions, perks, and energy costs
    for (const fighter of CHARACTER_LIST) {
      expect(fighter.perkSummary.length).toBeGreaterThan(5);
      expect(fighter.specialDescription.length).toBeGreaterThan(10);
      expect(fighter.specialEnergyCost).toBe(20);
      expect(fighter.ultimateDescription.length).toBeGreaterThan(10);
      expect(fighter.ultimateEnergyCost).toBe(100);
    }
  });

  it("spawns selected Doran (Earth) and Aeris (Air) with their respective max health and mobility", () => {
    const start = createInitialArenaWorld({
      p1CharacterId: "doran",
      p2CharacterId: "aeris",
    });

    expect(start.fighters[0].characterId).toBe("doran");
    expect(start.fighters[0].maxHealth).toBe(getCharacterDefinition("doran").stats.maxHealth);
    expect(start.fighters[1].characterId).toBe("aeris");
    expect(start.fighters[1].maxHealth).toBe(getCharacterDefinition("aeris").stats.maxHealth);

    let world = start;
    for (let i = 0; i < 15; i += 1) {
      world = stepArenaWorld(
        world,
        {
          p1: createPlayerInput({ right: true }),
          p2: createPlayerInput({ left: true }),
        },
        FIXED_DT,
      );
    }

    const doranDist = Math.abs(world.fighters[0].transform.x - start.fighters[0].transform.x);
    const aerisDist = Math.abs(world.fighters[1].transform.x - start.fighters[1].transform.x);
    expect(aerisDist).toBeGreaterThan(doranDist);
  });

  it("launches Doran's Earth Boulder Toss projectile and deals scaled Earth damage at range", () => {
    const base = createInitialArenaWorld({
      p1CharacterId: "doran",
      p2CharacterId: "aeris",
    });
    const start: ArenaWorldState = {
      ...base,
      fighters: [{ ...base.fighters[0], energy: 40 }, base.fighters[1]],
    };

    let world = stepArenaWorld(
      start,
      { p1: createPlayerInput({ special: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    expect(world.fighters[0].energy).toBe(40 - EARTH_BOULDER_TOSS_DEF.energyCost);

    let earthProjectileSpawned = false;
    let hitLanded = false;
    for (let i = 0; i < 100; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      if (world.events.some((e) => e.kind === "projectile-spawn" && e.element === "earth")) {
        earthProjectileSpawned = true;
      }
      if (world.events.some((e) => e.kind === "hit" && e.attackerSlot === "p1")) {
        hitLanded = true;
      }
    }

    expect(earthProjectileSpawned).toBe(true);
    expect(hitLanded).toBe(true);
    const expectedDamage = computeComboScaledDamage(EARTH_BOULDER_TOSS_DEF.damage, 1, "doran");
    expect(world.fighters[1].health).toBe(start.fighters[1].maxHealth - expectedDamage);
  });

  it("lunges Aeris forward with Gale Dash to close mid-range distance and strike Doran", () => {
    const base = createInitialArenaWorld({
      p1CharacterId: "aeris",
      p2CharacterId: "doran",
    });
    const centerX = base.arena.width / 2;
    // Start 280px apart — too far for normal attacks, well within Gale Dash lunge
    const start: ArenaWorldState = {
      ...base,
      fighters: [
        { ...base.fighters[0], transform: { ...base.fighters[0].transform, x: centerX - 140 }, energy: 30 },
        { ...base.fighters[1], transform: { ...base.fighters[1].transform, x: centerX + 140 } },
      ],
    };

    let world = stepArenaWorld(
      start,
      { p1: createPlayerInput({ special: true }), p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    expect(world.fighters[0].energy).toBe(30 - AIR_GALE_DASH_DEF.energyCost);

    let hitLanded = false;
    for (let i = 0; i < 40; i += 1) {
      world = stepArenaWorld(
        world,
        { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT },
        FIXED_DT,
      );
      if (world.events.some((e) => e.kind === "hit" && e.attackerSlot === "p1")) {
        hitLanded = true;
      }
    }

    expect(world.fighters[0].transform.x).toBeGreaterThan(start.fighters[0].transform.x + 80);
    expect(hitLanded).toBe(true);
    const expectedDamage = computeComboScaledDamage(AIR_GALE_DASH_DEF.damage, 1, "aeris");
    expect(world.fighters[1].health).toBe(start.fighters[1].maxHealth - expectedDamage);
  });
});
