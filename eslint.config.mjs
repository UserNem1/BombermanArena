// Analyse statique du backend. TypeScript 5.9 est installé à la racine pour
// typescript-eslint ; la compilation du backend garde sa propre version.
import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "frontend/**",
      "**/node_modules/**",
      "**/dist/**",
      "**/coverage/**",
      "**/*.d.ts",
      "backend/Tile.js",
      "backend/TileMap.js",
      "backend/TileSet.js",
      // Ancien fichier mort, à supprimer lors du nettoyage.
      "backend/gameManager.js",
    ],
  },
  js.configs.recommended,
  {
    files: ["backend/**/*.ts"],
    extends: [...tseslint.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["backend/**/*.test.js"],
    languageOptions: {
      sourceType: "commonjs",
      globals: { ...globals.node, ...globals.jest },
    },
  },
  prettier,
);
