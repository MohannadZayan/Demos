# Scene assets

## car.glb (optional drop-in)

The drift sequence renders a **procedural low-poly performance car** built in
code (`src/three/buildCar.ts`) — no asset required, nothing to license.

To swap in a real model, drop a GLTF binary here as **`car.glb`**. It is picked
up automatically on next load; no code change needed. On load the scene:

- auto-scales the model to a ~4.5 unit wheelbase footprint
- drops it so its lowest point sits on the road
- enables shadow casting/receiving on every mesh
- spins any node whose name matches `wheel` / `tire` / `tyre` / `rim`

If the file is absent or fails to parse, the procedural car stays. That is a
handled case, not an error.

**Name your wheel nodes** (e.g. `wheel_FL`, `wheel_RR`) or they won't rotate.

## builds/

Photography for the horizontal Builds gallery — see `builds/CREDITS.md`.
