import { useState } from "react";
import { ModePicker } from "@/components/ModePicker";
import { ModeSetup } from "@/components/ModeSetup";
import type { ExecMode } from "@/data/connections";
import { texts } from "@/i18n";
import { store } from "@/state/storeRef";
import page from "@/components/layout/page.module.css";

const t = texts({
  en: { title: "Your AI", configure: "Set up the chosen option" },
  "pt-BR": { title: "Sua IA", configure: "Configurar a opção escolhida" },
  es: { title: "Tu IA", configure: "Configurar la opción elegida" },
  fr: { title: "Votre IA", configure: "Configurer l'option choisie" },
  "zh-CN": { title: "你的 AI", configure: "设置所选选项" },
  ja: { title: "あなたのAI", configure: "選んだオプションを設定" },
});

export function Connect() {
  const [mode, setMode] = useState<ExecMode>(() => store().get().connection.mode ?? "external");
  const s = t();

  return (
    <div className={`${page.stack} ${page.narrow}`}>
      <header className={page.header}>
        <h1 className={page.title}>{s.title}</h1>
      </header>

      <ModePicker value={mode} onChange={setMode} />

      <section className={page.section} aria-label={s.configure}>
        <ModeSetup key={mode} mode={mode} />
      </section>
    </div>
  );
}
