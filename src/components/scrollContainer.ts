import { createContext, useContext, type RefObject } from "react";

/** Quem rola as páginas é o <main> da Shell, não a janela. */
export const ScrollContainer = createContext<RefObject<HTMLElement | null> | null>(null);

export const useScrollContainer = () => useContext(ScrollContainer);

export const isNearEnd = (scroller: HTMLElement) => scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 240;
