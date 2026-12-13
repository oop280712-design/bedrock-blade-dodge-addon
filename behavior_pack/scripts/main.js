import { EquipmentSlot, system, world } from "@minecraft/server";

const NAMESPACE = "blade_dodge";
const BLADE_ID = `${NAMESPACE}:blade_fist`;
const DODGE_GEAR_ID = `${NAMESPACE}:dodge_chestplate`;
const BLADE_BONUS_DAMAGE = 2;
const DODGE_RANGE = 6;
const DODGE_DISTANCE = 2.4;
const DODGE_COOLDOWN_TICKS = 32;
const THREAT_SCAN_INTERVAL = 4;
const DODGE_LOCK_TICKS = 12;

const lastDodgeTick = new Map();
const dodgeLockUntil = new Map();
const PROJECTILE_PARTS = [
  "arrow",
  "fireball",
  "projectile",
  "trident",
  "wind_charge",
  "shulker_bullet",
  "dragon_fireball",
  "wither_skull",
];

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  itemComponentRegistry.registerCustomComponent(`${NAMESPACE}:blade_fist`, {
    onHitEntity(event) {
      const attacker = event.attackingEntity;
      const target = event.hitEntity;
      if (attacker.typeId !== "minecraft:player" || !target.isValid) return;

      try {
        target.applyDamage(BLADE_BONUS_DAMAGE, {
          cause: "entityAttack",
          damagingEntity: attacker,
        });
      } catch (error) {
        console.warn(`[${NAMESPACE}] Could not apply Blade Fist bonus damage: ${error}`);
      }
    },
  });
});

world.afterEvents.entityHurt.subscribe((event) => {
  const player = event.hurtEntity;
  if (player.typeId !== "minecraft:player" || !isWearingDodgeGear(player)) return;

  const attacker = event.damageSource.damagingEntity;
  if (attacker?.isValid) {
    const away = horizontalDirection(player.location, attacker.location, player);
    attemptDodge(player, away);
  } else {
    attemptDodge(player, null);
  }
});

system.runInterval(() => {
  const now = system.currentTick;
  for (const player of world.getAllPlayers()) {
    if (!isWearingDodgeGear(player) || isDodgeLocked(player, now)) continue;

    const threat = findNearbyThreat(player);
    if (threat) {
      attemptDodge(player, horizontalDirection(player.location, threat.location, player));
      continue;
    }

    const obstacle = findNearbyObstacle(player);
    if (obstacle) {
      attemptDodge(player, obstacle);
    }
  }
}, THREAT_SCAN_INTERVAL);

function isWearingDodgeGear(player) {
  const equipment = player.getComponent("minecraft:equippable");
  return equipment?.getEquipment(EquipmentSlot.Chest)?.typeId === DODGE_GEAR_ID;
}

function isDodgeLocked(player, now) {
  const lock = dodgeLockUntil.get(player.id) ?? 0;
  const last = lastDodgeTick.get(player.id) ?? -DODGE_COOLDOWN_TICKS;
  return now < lock || now - last < DODGE_COOLDOWN_TICKS;
}

function findNearbyThreat(player) {
  const dimension = player.dimension;
  const origin = player.location;
  let closest = null;
  let closestDistance = DODGE_RANGE;

  for (const entity of dimension.getEntities({ location: origin, maxDistance: DODGE_RANGE })) {
    if (entity.id === player.id || !entity.isValid) continue;

    const typeId = entity.typeId.toLowerCase();
    const isProjectile = PROJECTILE_PARTS.some((part) => typeId.includes(part));
    const hasHealth = entity.getComponent("minecraft:health") !== undefined;
    if (!isProjectile && !hasHealth) continue;
    if (hasHealth && !isLikelyHostile(entity)) continue;

    const distance = distanceSquared(origin, entity.location);
    if (distance < closestDistance * closestDistance) {
      closestDistance = Math.sqrt(distance);
      closest = entity;
    }
  }

  return closest;
}

function isLikelyHostile(entity) {
  const id = entity.typeId;
  if (id === "minecraft:player" || id === "minecraft:villager" || id === "minecraft:wandering_trader") {
    return false;
  }

  const hostileNames = [
    "blaze", "bogged", "breeze", "cave_spider", "creeper", "drowned", "elder_guardian",
    "endermite", "evoker", "ghast", "guardian", "hoglin", "husk", "magma_cube",
    "phantom", "piglin_brute", "pillager", "ravager", "shulker", "silverfish",
    "skeleton", "slime", "spider", "stray", "vex", "vindicator", "warden",
    "witch", "wither", "zoglin", "zombie",
  ];
  return hostileNames.some((name) => id.endsWith(`:${name}`));
}

function findNearbyObstacle(player) {
  const view = player.getViewDirection();
  const forward = normalize2(view.x, view.z);
  const origin = player.location;
  const probeDistance = 1.5;

  try {
    const hit = player.dimension.getBlockFromRay(
      { x: origin.x, y: origin.y + 0.8, z: origin.z },
      { x: forward.x, y: 0, z: forward.z },
      { maxDistance: probeDistance, includePassableBlocks: false, includeLiquidBlocks: false },
    );
    if (hit) return { x: forward.x, z: forward.z };
  } catch (error) {
    console.warn(`[${NAMESPACE}] Obstacle raycast failed: ${error}`);
  }
  return null;
}

function attemptDodge(player, threatDirection) {
  if (!player.isValid || !isWearingDodgeGear(player)) return;

  const now = system.currentTick;
  if (isDodgeLocked(player, now)) return;

  const candidates = buildEscapeDirections(player, threatDirection);
  for (const direction of candidates) {
    const destination = {
      x: player.location.x + direction.x * DODGE_DISTANCE,
      y: player.location.y,
      z: player.location.z + direction.z * DODGE_DISTANCE,
    };
    if (!isSafeDestination(player.dimension, destination)) continue;

    try {
      player.teleport(destination, {
        dimension: player.dimension,
        rotation: player.getRotation(),
        checkForBlocks: true,
      });
      lastDodgeTick.set(player.id, now);
      dodgeLockUntil.set(player.id, now + DODGE_LOCK_TICKS);
      return;
    } catch (error) {
      console.warn(`[${NAMESPACE}] Dodge teleport failed for ${player.name}: ${error}`);
      return;
    }
  }
}

function buildEscapeDirections(player, threatDirection) {
  const forward = normalize2(player.getViewDirection().x, player.getViewDirection().z);
  const base = threatDirection
    ? normalize2(-threatDirection.x, -threatDirection.z)
    : { x: -forward.x, z: -forward.z };
  const left = { x: -base.z, z: base.x };
  const right = { x: base.z, z: -base.x };
  const directions = [base, left, right, forward, { x: -forward.x, z: -forward.z }];
  return directions.filter((direction, index) =>
    directions.findIndex((candidate) =>
      Math.abs(candidate.x - direction.x) < 0.01 && Math.abs(candidate.z - direction.z) < 0.01,
    ) === index,
  );
}

function isSafeDestination(dimension, destination) {
  const feet = dimension.getBlock({
    x: Math.floor(destination.x),
    y: Math.floor(destination.y),
    z: Math.floor(destination.z),
  });
  const head = dimension.getBlock({
    x: Math.floor(destination.x),
    y: Math.floor(destination.y + 1),
    z: Math.floor(destination.z),
  });
  const ground = dimension.getBlock({
    x: Math.floor(destination.x),
    y: Math.floor(destination.y - 1),
    z: Math.floor(destination.z),
  });
  if (!feet || !head || !ground) return false;
  if (!feet.isAir && !feet.isLiquid) return false;
  if (!head.isAir && !head.isLiquid) return false;
  if (ground.isAir || ground.isLiquid) return false;

  const dangerBlocks = new Set([
    "minecraft:lava",
    "minecraft:flowing_lava",
    "minecraft:fire",
    "minecraft:soul_fire",
    "minecraft:magma",
    "minecraft:cactus",
    "minecraft:powder_snow",
  ]);
  return ![feet, head, ground].some((block) => dangerBlocks.has(block.typeId));
}

function horizontalDirection(from, to, fallbackEntity) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const direction = normalize2(dx, dz);
  if (Math.abs(direction.x) + Math.abs(direction.z) > 0) return direction;
  const view = fallbackEntity.getViewDirection();
  return normalize2(view.x, view.z);
}

function normalize2(x, z) {
  const length = Math.hypot(x, z);
  if (length < 0.0001) return { x: 0, z: 1 };
  return { x: x / length, z: z / length };
}

function distanceSquared(a, b) {
  const x = a.x - b.x;
  const y = a.y - b.y;
  const z = a.z - b.z;
  return x * x + y * y + z * z;
}
