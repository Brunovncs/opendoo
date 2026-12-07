import { playKeySound } from "@/lib/keySound";
import { store } from "@/state/storeRef";

/** O clique de uma tecla que a pessoa apertou (Permitir, aplicar um bloco), se o som das teclas estiver ligado. */
export function pressKeySound() {
  if (store().get().settings.keySound) playKeySound();
}
