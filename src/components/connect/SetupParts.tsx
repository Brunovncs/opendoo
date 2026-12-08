import type { ReactNode } from "react";
import { Check } from "@keyline-icons/react";
import { TitleWithInfo } from "../InfoTip";
import setup from "./setup.module.css";

export function SetupTitle({ title, info }: { title: string; info: string }) {
  return <TitleWithInfo as="h3" className={setup.title} title={title} info={info} />;
}

export function ActiveNote({ children }: { children: ReactNode }) {
  return (
    <p className={setup.activeNote}>
      <Check size={16} strokeWidth={2} aria-hidden="true" />
      {children}
    </p>
  );
}
