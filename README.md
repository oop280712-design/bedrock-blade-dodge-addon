# Blade & Dodge Gear

A Minecraft Bedrock Edition add-on project containing a Behavior Pack and a Resource Pack.

## Features

- **Blade Fist**: a melee weapon with a folded hand-mounted model. Its attachable unfolds during the player's swing and folds back when the swing ends. The item component applies a small bonus hit on contact.
- **Back-Mounted Dodge Gear**: a chest armor item with a back-mounted visual model. While it is worn, the script watches for nearby hostile entities and projectiles, and for incoming damage. It attempts a short, collision-checked sidestep or retreat and observes a cooldown before trying again.

The add-on uses the Bedrock Script API. Dodge is an evasive movement after a threat is detected; it does not cancel damage already delivered by the game. It does not claim to predict every possible attack or obstacle.

## Install

1. Copy `behavior_pack` and `resource_pack` into the world's `behavior_packs` and `resource_packs` folders, respectively.
2. Enable **Blade & Dodge Gear BP** and **Blade & Dodge Gear RP** in the world.
3. Enable the **Beta APIs / Script API** experiment if your Bedrock version requires it.
4. Ensure the Bedrock version supports `@minecraft/server` 2.0.0.
5. Obtain the items with:

   ```mcfunction
   /give @s blade_dodge:blade_fist
   /give @s blade_dodge:dodge_chestplate
   ```

The dodge system is automatic while the custom chestplate is worn. The blade unfolds on ordinary melee swings while held in the main hand.

## Pack layout

```text
behavior_pack/
  items/                 Item definitions and script custom components
  recipes/               Crafting recipes
  scripts/main.js        Blade hit effects and gear threat/dodge controller
resource_pack/
  animations/            Attachables' deploy, strike, dodge, and recovery animations
  attachables/           First-person/third-person item visuals
  models/entity/         Bedrock geometry models
  render_controllers/    Geometry, material, and texture bindings
  textures/              Item icons and atlas registration
```

## Tuning

Change `BLADE_BONUS_DAMAGE`, `DODGE_RANGE`, `DODGE_DISTANCE`, `DODGE_COOLDOWN_TICKS`, and `THREAT_SCAN_INTERVAL` near the top of `behavior_pack/scripts/main.js` to tune gameplay. The dodge chooses a clear direction from several candidates, checks the destination blocks, and uses `checkForBlocks` during teleportation as a final collision guard.

## Compatibility notes

- This is a starter implementation for modern Bedrock Edition and is not a Java Edition mod.
- The server-side script cannot prevent damage that has already occurred. Incoming damage triggers an evasive move afterward; nearby threats are also checked periodically so the move may happen before contact.
- The pack uses a custom attachable animation for the held weapon. Bedrock animation playback can vary slightly by first-person/third-person view and game version.
- The resource pack includes simple original pixel-art icons; the 3D geometry is defined independently in the geometry files.
