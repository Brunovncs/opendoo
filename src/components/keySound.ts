import { playKeySound } from "@/lib/keySound";
import { store } from "@/state/storeRef";

export function pressKeySound() {
  if (store().get().settings.keySound) playKeySound();
}
