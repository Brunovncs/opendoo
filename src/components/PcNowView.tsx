import { useEffect, useState } from "react";
import { LoaderCircle } from "@keyline-icons/react";
import { friendlyError } from "@/agent/errors";
import { readPcNow, type PcNowPart } from "@/agent/pcNow";
import { Button } from "@/components/arc/button/button";
import { texts } from "@/i18n";
import page from "@/components/layout/page.module.css";
import { VisualView } from "./blocks/Blocks";
import styles from "./PcNowView.module.css";

const t = texts({
  en: {
    title: "Your PC right now",
    reading: "Reading your PC…",
    readHeading: "What OpenDoo read",
    read: "Read just now, without AI. Nothing was changed.",
    inviteTitle: "Want the AI to explain and fix this?",
    inviteText: "It reads the same things you saw here and asks before changing anything.",
    connect: "Connect an AI",
    analyze: "Analyze with the AI",
    notNow: "Not now",
  },
  "pt-BR": {
    title: "Seu PC agora",
    reading: "Lendo o seu PC…",
    readHeading: "O que o OpenDoo leu",
    read: "Lido agora mesmo, sem IA. Nada foi mudado.",
    inviteTitle: "Quer que a IA explique e resolva isso?",
    inviteText: "Ela lê o mesmo que você viu aqui e pergunta antes de mudar qualquer coisa.",
    connect: "Conectar uma IA",
    analyze: "Analisar com a IA",
    notNow: "Agora não",
  },
  es: {
    title: "Tu PC ahora",
    reading: "Leyendo tu PC…",
    readHeading: "Lo que OpenDoo leyó",
    read: "Leído ahora mismo, sin IA. No se cambió nada.",
    inviteTitle: "¿Quieres que la IA lo explique y lo resuelva?",
    inviteText: "Lee lo mismo que viste aquí y pregunta antes de cambiar cualquier cosa.",
    connect: "Conectar una IA",
    analyze: "Analizar con la IA",
    notNow: "Ahora no",
  },
  fr: {
    title: "Votre PC en ce moment",
    reading: "Lecture de votre PC…",
    readHeading: "Ce qu'OpenDoo a lu",
    read: "Lu à l'instant, sans IA. Rien n'a été modifié.",
    inviteTitle: "Vous voulez que l'IA explique et règle ça ?",
    inviteText: "Elle lit la même chose que vous avez vue ici et demande avant de changer quoi que ce soit.",
    connect: "Connecter une IA",
    analyze: "Analyser avec l'IA",
    notNow: "Pas maintenant",
  },
  "zh-CN": {
    title: "你的电脑现在的状态",
    reading: "正在读取你的电脑…",
    readHeading: "OpenDoo 读到的内容",
    read: "刚刚读取，没有用 AI。什么都没改。",
    inviteTitle: "想让 AI 解释并解决这些问题吗？",
    inviteText: "它读取的就是你在这里看到的内容，改动任何东西之前都会先问你。",
    connect: "连接 AI",
    analyze: "用 AI 分析",
    notNow: "暂不",
  },
  ja: {
    title: "今のあなたのPC",
    reading: "PCを読み取っています…",
    readHeading: "OpenDooが読み取った内容",
    read: "たった今、AIなしで読み取りました。何も変更していません。",
    inviteTitle: "AIに説明して解決してもらいますか？",
    inviteText: "ここで見たのと同じ内容を読み、何かを変える前に必ず確認します。",
    connect: "AIをつなぐ",
    analyze: "AIで分析する",
    notNow: "今はしない",
  },
});

/** O panorama do PC sem IA. `aiReady`: o convite vira "Analisar com a IA" em vez de "Conectar". */
export function PcNowView({ aiReady, onConnect, onAnalyze, onNotNow }: { aiReady: boolean; onConnect: () => void; onAnalyze: () => void; onNotNow?: () => void }) {
  const [parts, setParts] = useState<PcNowPart[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const s = t();

  useEffect(() => {
    let live = true;
    readPcNow().then(
      result => live && setParts(result),
      (error: unknown) => live && setFailed(friendlyError(error)),
    );
    return () => {
      live = false;
    };
  }, []);

  const visuals = parts?.flatMap(part => part.visuals) ?? [];
  const errors = parts?.filter(part => part.error) ?? [];

  return (
    <section className={styles.view} aria-labelledby="pc-now" aria-busy={parts === null && failed === null}>
      <header className={page.header}>
        <h1 id="pc-now" className={page.title}>
          {s.title}
        </h1>
        <p className={page.lead}>{parts ? s.read : failed ? "" : s.reading}</p>
      </header>

      {parts === null && failed === null && (
        <ul className={styles.reading}>
          <li>
            <LoaderCircle size={16} strokeWidth={1.75} className={styles.spinner} aria-hidden="true" />
            {s.reading}
          </li>
        </ul>
      )}

      {visuals.length > 0 && <h2 className="sr-only">{s.readHeading}</h2>}
      {visuals.map((visual, i) => (
        <VisualView key={`${visual.type}-${i}`} visual={visual} />
      ))}

      {failed && <p className={styles.failed}>{failed}</p>}
      {errors.map(part => (
        <p key={part.tool} className={styles.failed}>
          {part.label}: {part.error}
        </p>
      ))}

      {(parts || failed) && (
        <div className={styles.invite}>
          <span className={styles.inviteTitle}>{s.inviteTitle}</span>
          <span className={styles.inviteText}>{s.inviteText}</span>
          <div className={styles.actions}>
            {aiReady ? <Button onClick={onAnalyze}>{s.analyze}</Button> : <Button onClick={onConnect}>{s.connect}</Button>}
            {onNotNow && (
              <Button variant="secondary" onClick={onNotNow}>
                {s.notNow}
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
