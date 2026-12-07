import { createContext, useContext, type RefObject } from "react";

/** Quem rola as páginas: o <main> da Shell, não a janela. */
export const ScrollContainer = createContext<RefObject<HTMLElement | null> | null>(null);

export const useScrollContainer = () => useContext(ScrollContainer);

/** A pessoa está a menos de 240 px do fim: ainda conta como "no fim". */
export const isNearEnd = (scroller: HTMLElement) => scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 240;
