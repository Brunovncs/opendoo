import { texts } from "@/i18n";
import page from "@/components/layout/page.module.css";
import screen from "@/components/layout/screen.module.css";
import { BrandMark } from "@/components/brand/Brand";

const t = texts({
  en: {
    title: "Open the OpenDoo app",
    lead: "OpenDoo handles tasks on your computer, so it only works in the Windows app. This browser page doesn't run any actions.",
  },
  "pt-BR": {
    title: "Abra o app do OpenDoo",
    lead: "O OpenDoo resolve tarefas no seu computador, então ele só funciona no app para Windows. Esta página do navegador não roda nenhuma ação.",
  },
  es: {
    title: "Abre la app de OpenDoo",
    lead: "OpenDoo resuelve tareas en tu computadora, así que solo funciona en la app para Windows. Esta página del navegador no ejecuta ninguna acción.",
  },
  fr: {
    title: "Ouvrez l'application OpenDoo",
    lead: "OpenDoo règle des tâches sur votre ordinateur, il ne fonctionne donc que dans l'application pour Windows. Cette page du navigateur ne lance aucune action.",
  },
  "zh-CN": {
    title: "请打开 OpenDoo 应用",
    lead: "OpenDoo 在你的电脑上处理任务，所以只能在 Windows 应用里使用。这个浏览器页面不会运行任何操作。",
  },
  ja: {
    title: "OpenDooアプリを開いてください",
    lead: "OpenDooはPC上で作業するため、Windowsアプリでしか動きません。このブラウザーのページではアクションは実行されません。",
  },
});

export function DesktopOnly() {
  const s = t();
  return (
    <main className={screen.screen}>
      <div className={screen.column}>
        <div className={screen.brand}>
          <BrandMark />
          OpenDoo
        </div>
        <header className={screen.hero}>
          <h1 className={page.title}>{s.title}</h1>
          <p className={page.lead}>{s.lead}</p>
        </header>
      </div>
    </main>
  );
}
