import globals from "globals";
import { config as baseConfig } from "./base.js";

/**
 * Shared ESLint configuration for Node.js and universal TypeScript packages.
 * Uses Babel TS parser alongside TypeScript 7 (`tsc`) for type & unused-symbol checks.
 *
 * @type {import("eslint").Linter.Config[]}
 * */
export const nodeConfig = [
  ...baseConfig,
  {
    files: ["**/*.ts", "**/*.tsx", "**/*.js", "**/*.mjs"],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      "no-undef": "off",
      "no-unused-vars": "off",
    },
  },
];
