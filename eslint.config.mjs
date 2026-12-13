import nextEslint from "@next/eslint-plugin-next";
import tseslint from "typescript-eslint";

export default tseslint.config(
  nextEslint.createConfig({
    dir: "./src",
    type: "app",
  }),
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "dist/**",
      "my-app/**",
    ],
  }
);