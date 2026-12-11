import { useState } from "react";
import { ActionIcon } from "@/components/ActionIcon";
import { AgentSetup } from "@/components/agents/AgentSetup";
import type { ProviderMode } from "@/components/connect/ProviderSetup";
import { Button } from "@/components/arc/button/button";
import { actionById } from "@/data/catalog";
import { texts } from "@/i18n";
import { navigate } from "@/lib/router";
import { useCommands } from "@/state/commands";
import { useDispatch } from "@/state/context";
import page from "@/components/layout/page.module.css";
import screen from "@/components/layout/screen.module.css";
import styles from "./Welcome.module.css";
import { BrandLines, BrandMark } from "@/components/brand/Brand";

const extraModes: ProviderMode[] = ["local", "openrouter", "byok"];

const t = texts({
  en: {
    notNow: "Not now",
    ready: "All set.",
    readyLead: "How about a first test? It only looks at the computer, and nothing changes without your OK.",
    tryNow: "Find out now",
    goHome: "Go to home",
    title: "Connect the AI you already use.",
    lead: "It handles tasks on your computer.",
  },
  "pt-BR": {
    notNow: "Agora não",
    ready: "Tudo pronto.",
    readyLead: "Que tal um primeiro teste? Ele só olha o computador, e nada muda sem você confirmar.",
    tryNow: "Descobrir agora",
    goHome: "Ir para o início",
    title: "Conecte a IA que você já usa.",
    lead: "Ela resolve tarefas no seu computador.",
  },
  es: {
    notNow: "Ahora no",
    ready: "Todo listo.",
    readyLead: "¿Qué tal una primera prueba? Solo revisa la computadora, y nada cambia sin que lo confirmes.",
    tryNow: "Descubrir ahora",
    goHome: "Ir al inicio",
    title: "Conecta la IA que ya usas.",
    lead: "Resuelve tareas en tu computadora.",
  },
  fr: {
    notNow: "Pas maintenant",
    ready: "Tout est prêt.",
    readyLead: "Et si on faisait un premier test ? Il ne fait que regarder l'ordinateur, et rien ne change sans votre accord.",
    tryNow: "Découvrir",
    goHome: "Aller à l'accueil",
    title: "Connectez l'IA que vous utilisez déjà.",
    lead: "Elle règle des tâches sur votre ordinateur.",
  },
  "zh-CN": {
    notNow: "以后再说",
    ready: "一切就绪。",
    readyLead: "先来做个测试？它只查看电脑，没有你的同意什么都不会改。",
    tryNow: "马上看看",
    goHome: "前往首页",
    title: "连接你已经在用的 AI。",
    lead: "它会在你的电脑上处理任务。",
  },
  ja: {
    notNow: "今はしない",
    ready: "準備完了です。",
    readyLead: "まずはテストしてみませんか？PCを見るだけで、あなたの許可なしには何も変わりません。",
    tryNow: "今すぐ調べる",
    goHome: "ホームへ",
    title: "すでに使っているAIをつなぎましょう。",
    lead: "AIがPC上の作業をこなします。",
  },
});

const firstAction = actionById.get("analisar-pc");

export function Welcome({ onDone }: { onDone: () => void }) {
  const dispatch = useDispatch();
  const { runAction } = useCommands();
  const [connected, setConnected] = useState(false);
  const s = t();

  const goHome = () => {
    navigate({ name: "home" });
    onDone();
  };

  return (
    <main className={screen.screen}>
      <BrandLines motion="draw" corner="right" />
      <div className={screen.column}>
        <div className={styles.top}>
          <div className={screen.brand}>
            <BrandMark />
            OpenDoo
          </div>
          {!connected && (
            <button
              type="button"
              className={styles.skip}
              onClick={() => {
                dispatch({ type: "finishSetup" });
                goHome();
              }}
            >
              {s.notNow}
            </button>
          )}
        </div>

        {connected ? (
          <section className={styles.ready} aria-labelledby="ready">
            <header className={screen.hero}>
              <h1 id="ready" className={page.title}>
                {s.ready}
              </h1>
              <p className={page.lead}>{s.readyLead}</p>
            </header>
            {firstAction && (
              <div className={styles.first}>
                <ActionIcon name={firstAction.icon} size={24} className={styles.firstIcon} />
                <div className={styles.firstText}>
                  <span className={styles.firstName}>{firstAction.name}</span>
                  <span className={styles.firstSummary}>{firstAction.summary}</span>
                </div>
              </div>
            )}
            <div className={screen.actions}>
              {firstAction && (
                <Button
                  onClick={() => {
                    runAction(firstAction.id);
                    onDone();
                  }}
                >
                  {s.tryNow}
                </Button>
              )}
              <Button variant="ghost" onClick={goHome}>
                {s.goHome}
              </Button>
            </div>
          </section>
        ) : (
          <>
            <header className={screen.hero}>
              <h1 className={page.title}>{s.title}</h1>
              <p className={page.lead}>{s.lead}</p>
            </header>

            <AgentSetup onDone={() => setConnected(true)} extraModes={extraModes} />
          </>
        )}
      </div>
    </main>
  );
}
