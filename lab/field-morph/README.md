# Field morph

Two layouts of the same shapes. A spring drives morph progress `t` from 0 to 1. Every pixel's scene follows `t`.

Two formulas share the host and the page switcher.

- **field-blend** (default). For each shape, lerp its signed distance and color by `t`, then composite.
- **param-lerp**. Lerp the shape parameters by `t`, then one rounded-box distance.

This is the parked "field morph" idea from `lab/status.md`: the distance field itself moves with the UI state. It is not generative-fields (layout validity search), not the learned gallery (trained weights), and not the static SDF shapes demo.

## Run

```sh
bun run start:field-morph
bun test lab/field-morph
```

## Files

| File | Role |
| --- | --- |
| `layouts.ts` | Layout A and B |
| `morph-sdf.ts` | Rounded-box distance helpers |
| `morph-circuit.ts` | Both formula circuits |
| `morph-reference.ts` | Float64 reference |
| `morph-machine.ts` | Spring host + instance renderer |
| `demo.html` | Page |
