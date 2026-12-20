import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // react-hooks' React Compiler ruleset (purity/immutability/refs) flags
    // idiomatic react-three-fiber code: mutating Object3D refs and scene
    // graph properties inside useFrame every tick is the whole point of R3F
    // (it's how you animate a WebGL scene at 60fps without React re-renders).
    // That's a different contract than plain DOM components, so scope these
    // rules off for the three.js layer rather than fighting a valid pattern.
    files: ["src/three/**/*.{ts,tsx}"],
    rules: {
      "react-hooks/immutability": "off",
      "react-hooks/purity": "off",
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
