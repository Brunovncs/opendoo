import { ConfirmButton } from "@/components/ConfirmButton";
import { CopyButton } from "@/components/CopyButton";
import { McpRow } from "@/components/McpRow";
import { TechDetails } from "@/components/TechDetails";
import { TitleWithInfo } from "@/components/InfoTip";
import { UsageCard } from "@/components/UsageCard";
import { LocalSetup } from "@/components/local/LocalSetup";
import { UpdateSettings } from "@/update/UpdateSettings";
import { useEffect, useState } from "react";
import { cloudKeyDelete, desktop, diagnosticsReport, setUsage, usageSettings } from "@/agent/bridge";
import { ReportDialog } from "@/components/ReportDialog";
import { Button } from "@/components/arc/button/button";
import { stopAllMcps, stopMcp } from "@/agent/mcps";
import { Input } from "@/components/arc/input/input";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Switch } from "@/components/arc/switch/switch";
import { ThemeSwitch } from "@/components/arc/theme-switch/theme-switch";
import { mcpById } from "@/data/catalog";
import { byokProviders, type CloudProvider } from "@/data/connections";
import { languages, lang, texts, type Lang } from "@/i18n";
import { playKeySound } from "@/lib/keySound";
import { chooseLanguage } from "@/i18n/language";
import { useDispatch, useStoreSelector } from "@/state/context";
import type { Settings as SettingsType } from "@/state/types";
import page from "@/components/layout/page.module.css";
import rows from "@/components/layout/rows.module.css";
import styles from "./Settings.module.css";

const t = texts({
  en: {
    title: "Settings",
    yourAi: "Your AI",
    localAi: "Local AI",
    tools: "Tools",
    toolsInfo: "The tools your actions have already used. Removing one doesn't remove any action: it sets the tool up again when needed.",
    remove: "Remove",
    removePrompt: "Remove the tool?",
    removed: "Removed",
    noTools: "None yet. They show up here when an action uses them.",
    language: "Language",
    languageDetail: "The language of the app, the actions and the AI's answers.",
    appearance: "Appearance",
    theme: "Theme",
    dark: "Dark",
    light: "Light",
    useLight: "Use light theme",
    useDark: "Use dark theme",
    accent: "Accent color",
    violet: "Violet",
    blue: "Blue",
    green: "Green",
    coral: "Coral",
    neutral: "Neutral",
    keySound: "Key sound",
    keySoundDetail: "A short keyboard click when you allow a change.",
    notify: "Windows notifications",
    notifyDetail: "When OpenDoo is in the background: a conversation needs your OK or finishes.",
    copyDiagnostics: "Copy diagnostics",
    diagnosticsNote: "App and Windows versions, the AIs found and the end of the log, without keys or passwords. It only goes to your clipboard: nothing leaves your computer unless you paste it somewhere.",
    help: "Help and privacy",
    reportTitle: "Report a problem",
    reportDetail: "Tell us what went wrong. It goes straight to the people who make OpenDoo.",
    report: "Report",
    usage: "Send anonymous usage",
    usageDetail: "Once a day: version, language, Windows and how many actions ran or failed. Never what you asked, the answers or your files.",
    you: "You",
    nameLabel: "What should we call you",
    nameDetail: "Shows up in the greeting on the home screen.",
    namePlaceholder: "Your name",
    reset: "Start over",
    resetDetail: "Disconnects the AI, deletes the API keys saved in Windows, the history and your categories, and resets the actions and settings.",
    resetButton: "Start over",
    resetPrompt: "Delete everything, even the API keys?",
    done: "Done",
  },
  "pt-BR": {
    title: "Configurações",
    yourAi: "Sua IA",
    localAi: "IA local",
    tools: "Ferramentas",
    toolsInfo: "As ferramentas que as suas ações já usaram. Remover não tira nenhuma ação: ela prepara a ferramenta de novo quando precisar.",
    remove: "Remover",
    removePrompt: "Remover a ferramenta?",
    removed: "Removido",
    noTools: "Nenhuma ainda. Elas aparecem aqui quando uma ação usa.",
    language: "Idioma",
    languageDetail: "O idioma do app, das ações e das respostas da IA.",
    appearance: "Aparência",
    theme: "Tema",
    dark: "Escuro",
    light: "Claro",
    useLight: "Usar tema claro",
    useDark: "Usar tema escuro",
    accent: "Cor de destaque",
    violet: "Violeta",
    blue: "Azul",
    green: "Verde",
    coral: "Coral",
    neutral: "Neutro",
    keySound: "Som de tecla",
    keySoundDetail: "Um clique curto de teclado quando você permite uma mudança.",
    notify: "Avisos do Windows",
    notifyDetail: "Com o OpenDoo em segundo plano: uma conversa pede a sua confirmação ou termina.",
    copyDiagnostics: "Copiar diagnóstico",
    diagnosticsNote: "Versões do app e do Windows, as IAs encontradas e o fim do log, sem chaves nem senhas. Vai só para a área de transferência: nada sai do computador, a não ser que você cole em algum lugar.",
    help: "Ajuda e privacidade",
    reportTitle: "Relatar um problema",
    reportDetail: "Conte o que deu errado. Chega direto para quem faz o OpenDoo.",
    report: "Relatar",
    usage: "Enviar uso anônimo",
    usageDetail: "Uma vez por dia: versão, idioma, Windows e quantas ações rodaram ou falharam. Nunca o que você pediu, as respostas ou seus arquivos.",
    you: "Você",
    nameLabel: "Como devemos te chamar",
    nameDetail: "Aparece na saudação do início.",
    namePlaceholder: "Seu nome",
    reset: "Recomeçar do zero",
    resetDetail: "Desconecta a IA, apaga as chaves de API guardadas no Windows, o histórico e as suas categorias, e volta as ações e as configurações ao início.",
    resetButton: "Recomeçar",
    resetPrompt: "Apagar tudo, até as chaves de API?",
    done: "Pronto",
  },
  es: {
    title: "Configuración",
    yourAi: "Tu IA",
    localAi: "IA local",
    tools: "Herramientas",
    toolsInfo: "Las herramientas que tus acciones ya usaron. Quitar una no quita ninguna acción: la acción vuelve a preparar la herramienta cuando la necesite.",
    remove: "Quitar",
    removePrompt: "¿Quitar la herramienta?",
    removed: "Quitada",
    noTools: "Ninguna todavía. Aparecen aquí cuando una acción las usa.",
    language: "Idioma",
    languageDetail: "El idioma de la app, de las acciones y de las respuestas de la IA.",
    appearance: "Apariencia",
    theme: "Tema",
    dark: "Oscuro",
    light: "Claro",
    useLight: "Usar tema claro",
    useDark: "Usar tema oscuro",
    accent: "Color de acento",
    violet: "Violeta",
    blue: "Azul",
    green: "Verde",
    coral: "Coral",
    neutral: "Neutro",
    keySound: "Sonido de tecla",
    keySoundDetail: "Un clic corto de teclado cuando permites un cambio.",
    notify: "Avisos de Windows",
    notifyDetail: "Con OpenDoo en segundo plano: una conversación pide tu confirmación o termina.",
    copyDiagnostics: "Copiar diagnóstico",
    diagnosticsNote: "Versiones de la app y de Windows, las IA encontradas y el final del registro, sin claves ni contraseñas. Solo va al portapapeles: nada sale de tu computadora a menos que lo pegues en algún lugar.",
    help: "Ayuda y privacidad",
    reportTitle: "Informar un problema",
    reportDetail: "Cuéntanos qué salió mal. Llega directo a quienes hacen OpenDoo.",
    report: "Informar",
    usage: "Enviar uso anónimo",
    usageDetail: "Una vez al día: versión, idioma, Windows y cuántas acciones se ejecutaron o fallaron. Nunca lo que pediste, las respuestas ni tus archivos.",
    you: "Tú",
    nameLabel: "Cómo debemos llamarte",
    nameDetail: "Aparece en el saludo del inicio.",
    namePlaceholder: "Tu nombre",
    reset: "Empezar de cero",
    resetDetail: "Desconecta la IA, borra las claves de API guardadas en Windows, el historial y tus categorías, y devuelve las acciones y la configuración al inicio.",
    resetButton: "Empezar de cero",
    resetPrompt: "¿Borrar todo, incluso las claves de API?",
    done: "Listo",
  },
  fr: {
    title: "Paramètres",
    yourAi: "Votre IA",
    localAi: "IA locale",
    tools: "Outils",
    toolsInfo: "Les outils que vos actions ont déjà utilisés. En retirer un ne retire aucune action : l'outil sera préparé de nouveau si besoin.",
    remove: "Retirer",
    removePrompt: "Retirer l'outil ?",
    removed: "Retiré",
    noTools: "Aucun pour l'instant. Ils apparaissent ici quand une action les utilise.",
    language: "Langue",
    languageDetail: "La langue de l'application, des actions et des réponses de l'IA.",
    appearance: "Apparence",
    theme: "Thème",
    dark: "Sombre",
    light: "Clair",
    useLight: "Utiliser le thème clair",
    useDark: "Utiliser le thème sombre",
    accent: "Couleur d'accent",
    violet: "Violet",
    blue: "Bleu",
    green: "Vert",
    coral: "Corail",
    neutral: "Neutre",
    keySound: "Son des touches",
    keySoundDetail: "Un petit clic de clavier quand vous autorisez un changement.",
    notify: "Notifications Windows",
    notifyDetail: "Quand OpenDoo est en arrière-plan : une conversation attend votre accord ou se termine.",
    copyDiagnostics: "Copier le diagnostic",
    diagnosticsNote: "Versions de l'application et de Windows, les IA trouvées et la fin du journal, sans clés ni mots de passe. Il va seulement dans le presse-papiers : rien ne quitte votre ordinateur, sauf si vous le collez quelque part.",
    help: "Aide et confidentialité",
    reportTitle: "Signaler un problème",
    reportDetail: "Dites-nous ce qui n'a pas marché. Le message arrive directement à l'équipe d'OpenDoo.",
    report: "Signaler",
    usage: "Envoyer l'usage anonyme",
    usageDetail: "Une fois par jour : version, langue, Windows et combien d'actions ont tourné ou échoué. Jamais ce que vous avez demandé, les réponses ou vos fichiers.",
    you: "Vous",
    nameLabel: "Comment vous appeler",
    nameDetail: "Apparaît dans le message d'accueil.",
    namePlaceholder: "Votre prénom",
    reset: "Tout recommencer",
    resetDetail: "Déconnecte l'IA, supprime les clés d'API enregistrées dans Windows, l'historique et vos catégories, et réinitialise les actions et les paramètres.",
    resetButton: "Tout recommencer",
    resetPrompt: "Tout supprimer, même les clés d'API ?",
    done: "Terminé",
  },
  "zh-CN": {
    title: "设置",
    yourAi: "你的 AI",
    localAi: "本地 AI",
    tools: "工具",
    toolsInfo: "你的操作已经用过的工具。移除工具不会移除任何操作：需要时会重新准备。",
    remove: "移除",
    removePrompt: "移除这个工具？",
    removed: "已移除",
    noTools: "还没有。操作用到工具时，它们会显示在这里。",
    language: "语言",
    languageDetail: "应用、操作和 AI 回答所用的语言。",
    appearance: "外观",
    theme: "主题",
    dark: "深色",
    light: "浅色",
    useLight: "使用浅色主题",
    useDark: "使用深色主题",
    accent: "强调色",
    violet: "紫色",
    blue: "蓝色",
    green: "绿色",
    coral: "珊瑚色",
    neutral: "中性",
    keySound: "按键声音",
    keySoundDetail: "允许更改时发出一声短促的键盘音。",
    notify: "Windows 通知",
    notifyDetail: "OpenDoo 在后台时：对话需要你确认或已经完成。",
    copyDiagnostics: "复制诊断信息",
    diagnosticsNote: "应用和 Windows 的版本、找到的 AI 以及日志末尾，不含密钥和密码。只会复制到剪贴板：除非你把它粘贴到别处，否则什么都不会离开你的电脑。",
    help: "帮助与隐私",
    reportTitle: "报告问题",
    reportDetail: "告诉我们哪里出了问题。消息会直接发给 OpenDoo 的开发者。",
    report: "报告",
    usage: "发送匿名使用情况",
    usageDetail: "每天一次：版本、语言、Windows 以及运行或失败了多少个操作。绝不包括你的请求、回答或你的文件。",
    you: "你",
    nameLabel: "怎么称呼你",
    nameDetail: "显示在首页的问候语中。",
    namePlaceholder: "你的名字",
    reset: "从头开始",
    resetDetail: "断开 AI 连接，删除保存在 Windows 中的 API 密钥、历史记录和你的分类，并重置操作和设置。",
    resetButton: "从头开始",
    resetPrompt: "全部删除，包括 API 密钥？",
    done: "完成",
  },
  ja: {
    title: "設定",
    yourAi: "あなたのAI",
    localAi: "ローカルAI",
    tools: "ツール",
    toolsInfo: "アクションがこれまでに使ったツールです。ツールを削除してもアクションは消えません。必要になったらまた準備されます。",
    remove: "削除",
    removePrompt: "ツールを削除しますか？",
    removed: "削除しました",
    noTools: "まだありません。アクションがツールを使うと、ここに表示されます。",
    language: "言語",
    languageDetail: "アプリ、アクション、AIの回答の言語です。",
    appearance: "外観",
    theme: "テーマ",
    dark: "ダーク",
    light: "ライト",
    useLight: "ライトテーマを使う",
    useDark: "ダークテーマを使う",
    accent: "アクセントカラー",
    violet: "バイオレット",
    blue: "ブルー",
    green: "グリーン",
    coral: "コーラル",
    neutral: "ニュートラル",
    keySound: "キーの音",
    keySoundDetail: "変更を許可したときに、短いキーボードのクリック音を鳴らします。",
    notify: "Windowsの通知",
    notifyDetail: "OpenDooがバックグラウンドにあるとき、会話があなたの確認を必要とするか、完了したときに通知します。",
    copyDiagnostics: "診断情報をコピー",
    diagnosticsNote: "アプリとWindowsのバージョン、見つかったAI、ログの末尾です。キーやパスワードは含みません。クリップボードにコピーされるだけで、どこかに貼り付けない限りPCの外には出ません。",
    help: "ヘルプとプライバシー",
    reportTitle: "問題を報告",
    reportDetail: "うまくいかなかったことを教えてください。OpenDooの開発者に直接届きます。",
    report: "報告",
    usage: "匿名の利用状況を送信",
    usageDetail: "1日1回：バージョン、言語、Windows、実行・失敗したアクションの数。依頼内容、回答、ファイルは送りません。",
    you: "あなた",
    nameLabel: "なんとお呼びしますか",
    nameDetail: "ホーム画面のあいさつに表示されます。",
    namePlaceholder: "あなたの名前",
    reset: "最初からやり直す",
    resetDetail: "AIの接続を解除し、Windowsに保存したAPIキー、履歴、カテゴリーを削除して、アクションと設定をリセットします。",
    resetButton: "やり直す",
    resetPrompt: "APIキーも含めて、すべて削除しますか？",
    done: "完了",
  },
});

const accents = (): { value: SettingsType["accent"]; label: string }[] => [
  { value: "neutral", label: t().neutral },
  { value: "violet", label: t().violet },
  { value: "blue", label: t().blue },
  { value: "green", label: t().green },
  { value: "coral", label: t().coral },
];

const cloudProviders: CloudProvider[] = ["openrouter", ...byokProviders.map(p => p.value)];

export function Settings() {
  const mode = useStoreSelector(s => s.connection.mode);
  const installedMcps = useStoreSelector(s => s.installedMcps);
  const settings = useStoreSelector(s => s.settings);
  const dispatch = useDispatch();
  const diagnostics = desktop ? diagnosticsReport : null;
  const s = t();

  return (
    <div className={`${page.stack} ${page.narrow}`}>
      <header className={page.header}>
        <h1 className={page.title}>{s.title}</h1>
      </header>

      <section className={page.section} aria-labelledby="exec">
        <h2 id="exec" className={page.sectionTitle}>
          {s.yourAi}
        </h2>
        <UsageCard />
      </section>

      {mode === "local" && (
        <section className={page.section} aria-label={s.localAi}>
          <LocalSetup />
        </section>
      )}

      <section className={page.section} aria-labelledby="mcps">
        <TitleWithInfo
          id="mcps"
          className={page.sectionTitle}
          title={s.tools}
          info={s.toolsInfo}
        />
        {installedMcps.length ? (
          <div className={rows.group}>
            {installedMcps.map(id => {
              const mcp = mcpById.get(id);
              if (!mcp) return null;
              return (
                <McpRow
                  key={id}
                  mcp={mcp}
                  trailing={
                    <ConfirmButton
                      label={s.remove}
                      prompt={s.removePrompt}
                      confirmLabel={s.remove}
                      doneLabel={s.removed}
                      onConfirm={() => {
                        dispatch({ type: "removeMcp", id });
                        void stopMcp(id);
                      }}
                    />
                  }
                />
              );
            })}
          </div>
        ) : (
          <p className={page.sectionHint}>{s.noTools}</p>
        )}
      </section>

      <section className={page.section} aria-labelledby="language">
        <TitleWithInfo id="language" className={page.sectionTitle} title={s.language} info={s.languageDetail} />
        <div className={rows.group}>
          <div className={rows.row}>
            <SegmentedControl
              label={s.language}
              options={languages}
              value={lang()}
              onValueChange={value => void chooseLanguage(value as Lang)}
            />
          </div>
        </div>
      </section>

      <UpdateSettings />

      <section className={page.section} aria-labelledby="appearance">
        <h2 id="appearance" className={page.sectionTitle}>
          {s.appearance}
        </h2>
        <div className={rows.group}>
          <div className={rows.row}>
            <div className={rows.rowMain}>
              <span id="theme-label" className={rows.rowTitle}>
                {s.theme}
              </span>
              <span className={rows.rowDetail}>{settings.theme === "dark" ? s.dark : s.light}</span>
            </div>
            <ThemeSwitch
              theme={settings.theme}
              iconOnly
              label={settings.theme === "dark" ? s.useLight : s.useDark}
              onThemeChange={next => dispatch({ type: "updateSettings", settings: { theme: next } })}
            />
          </div>
          <div className={rows.row}>
            <div className={rows.rowMain}>
              <span className={rows.rowTitle}>{s.accent}</span>
            </div>
            <SegmentedControl
              label={s.accent}
              options={accents()}
              value={settings.accent}
              onValueChange={value => dispatch({ type: "updateSettings", settings: { accent: value as SettingsType["accent"] } })}
            />
          </div>
          <div className={rows.row}>
            <div className={rows.rowMain}>
              <span className={rows.rowTitle}>{s.keySound}</span>
              <span className={rows.rowDetail}>{s.keySoundDetail}</span>
            </div>
            <Switch
              checked={settings.keySound}
              onCheckedChange={on => {
                dispatch({ type: "updateSettings", settings: { keySound: on } });
                if (on) playKeySound();
              }}
              aria-label={s.keySound}
            />
          </div>
          <div className={rows.row}>
            <div className={rows.rowMain}>
              <span className={rows.rowTitle}>{s.notify}</span>
              <span className={rows.rowDetail}>{s.notifyDetail}</span>
            </div>
            <Switch checked={settings.notify} onCheckedChange={on => dispatch({ type: "updateSettings", settings: { notify: on } })} aria-label={s.notify} />
          </div>
        </div>
      </section>

      <section className={page.section} aria-labelledby="you">
        <h2 id="you" className={page.sectionTitle}>
          {s.you}
        </h2>
        <div className={styles.field}>
          <Input
            label={s.nameLabel}
            description={s.nameDetail}
            placeholder={s.namePlaceholder}
            value={settings.name}
            onChange={event => dispatch({ type: "updateSettings", settings: { name: event.target.value } })}
          />
        </div>
      </section>

      {desktop && <HelpSection />}

      {diagnostics && (
        <TechDetails>
          <p className={page.sectionHint}>{s.diagnosticsNote}</p>
          <div>
            <CopyButton value={diagnostics} label={s.copyDiagnostics} />
          </div>
        </TechDetails>
      )}

      <section className={page.section} aria-labelledby="reset">
        <div className={page.header}>
          <h2 id="reset" className={page.sectionTitle}>
            {s.reset}
          </h2>
          <p className={page.sectionHint}>
            {s.resetDetail}
          </p>
        </div>
        <div>
          <ConfirmButton
            label={s.resetButton}
            prompt={s.resetPrompt}
            confirmLabel={s.resetButton}
            doneLabel={s.done}
            onConfirm={() => {
              dispatch({ type: "reset" });
              // As chaves ficam no cofre do Windows, fora do estado: sem apagar lá, "do zero" deixaria a chave.
              if (desktop) {
                void stopAllMcps();
                for (const provider of cloudProviders) void cloudKeyDelete(provider).catch(() => undefined);
              }
            }}
          />
        </div>
      </section>
    </div>
  );
}

/** Relatar um problema e a chave do sinal diário anônimo (`usage.rs`, decisão 32). Só no app: no navegador não há Rust. */
function HelpSection() {
  const [reporting, setReporting] = useState(false);
  const [usageOn, setUsageOn] = useState<boolean | null>(null);
  const s = t();

  useEffect(() => {
    usageSettings().then(
      settings => setUsageOn(settings.on),
      () => setUsageOn(null),
    );
  }, []);

  return (
    <section className={page.section} aria-labelledby="help">
      <h2 id="help" className={page.sectionTitle}>
        {s.help}
      </h2>
      <div className={rows.group}>
        <div className={rows.row}>
          <div className={rows.rowMain}>
            <span className={rows.rowTitle}>{s.reportTitle}</span>
            <span className={rows.rowDetail}>{s.reportDetail}</span>
          </div>
          <Button variant="secondary" onClick={() => setReporting(true)}>
            {s.report}
          </Button>
        </div>
        {usageOn !== null && (
          <div className={rows.row}>
            <div className={rows.rowMain}>
              <span className={rows.rowTitle}>{s.usage}</span>
              <span className={rows.rowDetail}>{s.usageDetail}</span>
            </div>
            <Switch
              checked={usageOn}
              onCheckedChange={on => {
                setUsageOn(on);
                void setUsage(on).catch(() => setUsageOn(!on));
              }}
              aria-label={s.usage}
            />
          </div>
        )}
      </div>
      <ReportDialog open={reporting} onClose={() => setReporting(false)} />
    </section>
  );
}
