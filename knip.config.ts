import type { KnipConfig } from "knip";

// Código morto: arquivos, exports e dependências que ninguém usa. src/bindings é gerado pelo Rust (decisão 15) e
// src/components/arc é o Arc vendorizado, que não se edita: os dois ficam de fora.
const config: KnipConfig = {
  entry: ["src/main.tsx", "scripts/*.mjs"],
  project: ["src/**/*.{ts,tsx}", "scripts/**/*.mjs"],
  ignore: ["src/bindings/**", "src/components/arc/**"],
  // O cygpath vem com o Git Bash do runner Windows (workflows), não do npm.
  ignoreBinaries: ["cygpath"],
};

export default config;
