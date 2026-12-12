import { ArrowLeft, BadgeCheck, Ban, Check } from "@keyline-icons/react";
import { ActionIcon } from "@/components/ActionIcon";
import { ConfirmButton } from "@/components/ConfirmButton";
import { McpRow } from "@/components/McpRow";
import { TitleWithInfo } from "@/components/InfoTip";
import { PromptBlock } from "@/components/PromptBlock";
import { TechDetails } from "@/components/TechDetails";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { actionById, categoryById, mcpById } from "@/data/catalog";
import { buildPrompt } from "@/agent/prompts";
import type { Mcp } from "@/data/types";
import { lang, texts, type Lang } from "@/i18n";
import { href, navigate } from "@/lib/router";
import { useCommands } from "@/state/commands";
import { useDispatch, useStoreSelector } from "@/state/context";
import page from "@/components/layout/page.module.css";
import rows from "@/components/layout/rows.module.css";
import styles from "./ActionDetail.module.css";

const t = texts({
  en: {
    notFound: "Action not found",
    notFoundDetail: "It may have been removed from the store.",
    backToStore: "Back to the store",
    neverWithout: "Change or delete anything without your OK",
    store: "Store",
    verified: "Verified",
    start: "Start",
    remove: "Remove",
    removePrompt: "Remove from your actions?",
    removed: "Removed",
    add: "Add",
    disabledHint: "This action is turned off. Turn it on in My actions to use it.",
    community: "Community tools",
    communityDetail: (names: string) =>
      `The AI will use ${names}, made by other people, not by the OpenDoo team. The first time, OpenDoo asks whether you want to use them.`,
    and: " and ",
    can: "What this action can do",
    never: "What it never does",
    tools: "Tools it uses",
    toolsInfo: "This action connects only these tools.",
    by: (publisher: string) => `by ${publisher}`,
    verifiedTool: "Verified",
    communityTool: "Community",
    ready: "Ready",
    firstUse: "Sets up on first use",
    prompt: "See the instructions the AI gets",
  },
  "pt-BR": {
    notFound: "Ação não encontrada",
    notFoundDetail: "Ela pode ter sido removida da loja.",
    backToStore: "Voltar à loja",
    neverWithout: "Mudar ou apagar algo sem a sua confirmação",
    store: "Loja",
    verified: "Verificado",
    start: "Começar",
    remove: "Remover",
    removePrompt: "Remover das suas ações?",
    removed: "Removida",
    add: "Adicionar",
    disabledHint: "Esta ação está desativada. Ative em Minhas ações para usar.",
    community: "Ferramentas da comunidade",
    communityDetail: (names: string) =>
      `A IA vai usar ${names}, feitas por outras pessoas, não pela equipe do OpenDoo. Na primeira vez, o OpenDoo pergunta se você quer usar.`,
    and: " e ",
    can: "O que esta ação pode fazer",
    never: "O que ela nunca faz",
    tools: "Ferramentas que ela usa",
    toolsInfo: "Esta ação conecta só estas ferramentas.",
    by: (publisher: string) => `por ${publisher}`,
    verifiedTool: "Verificada",
    communityTool: "Comunidade",
    ready: "Pronta",
    firstUse: "Prepara no 1º uso",
    prompt: "Ver as instruções que a IA recebe",
  },
  es: {
    notFound: "No se encontró la acción",
    notFoundDetail: "Puede que la hayan quitado de la tienda.",
    backToStore: "Volver a la tienda",
    neverWithout: "Cambiar o borrar algo sin tu confirmación",
    store: "Tienda",
    verified: "Verificado",
    start: "Empezar",
    remove: "Quitar",
    removePrompt: "¿Quitar de tus acciones?",
    removed: "Quitada",
    add: "Agregar",
    disabledHint: "Esta acción está desactivada. Actívala en Mis acciones para usarla.",
    community: "Herramientas de la comunidad",
    communityDetail: (names: string) =>
      `La IA va a usar ${names}, hechas por otras personas, no por el equipo de OpenDoo. La primera vez, OpenDoo te pregunta si quieres usarlas.`,
    and: " y ",
    can: "Lo que esta acción puede hacer",
    never: "Lo que nunca hace",
    tools: "Herramientas que usa",
    toolsInfo: "Esta acción conecta solo estas herramientas.",
    by: (publisher: string) => `de ${publisher}`,
    verifiedTool: "Verificada",
    communityTool: "Comunidad",
    ready: "Lista",
    firstUse: "Se prepara al primer uso",
    prompt: "Ver las instrucciones que recibe la IA",
  },
  fr: {
    notFound: "Action introuvable",
    notFoundDetail: "Elle a peut-être été retirée de la boutique.",
    backToStore: "Retour à la boutique",
    neverWithout: "Modifier ou supprimer quoi que ce soit sans votre accord",
    store: "Boutique",
    verified: "Vérifiée",
    start: "Lancer",
    remove: "Retirer",
    removePrompt: "Retirer de vos actions ?",
    removed: "Retirée",
    add: "Ajouter",
    disabledHint: "Cette action est désactivée. Activez-la dans Mes actions pour l'utiliser.",
    community: "Outils de la communauté",
    communityDetail: (names: string) =>
      `L'IA va utiliser ${names}, créés par d'autres personnes, pas par l'équipe d'OpenDoo. La première fois, OpenDoo vous demande si vous voulez les utiliser.`,
    and: " et ",
    can: "Ce que cette action peut faire",
    never: "Ce qu'elle ne fait jamais",
    tools: "Outils utilisés",
    toolsInfo: "Cette action ne branche que ces outils.",
    by: (publisher: string) => `par ${publisher}`,
    verifiedTool: "Vérifié",
    communityTool: "Communauté",
    ready: "Prêt",
    firstUse: "Se prépare à la première utilisation",
    prompt: "Voir les instructions que reçoit l'IA",
  },
  "zh-CN": {
    notFound: "找不到这个操作",
    notFoundDetail: "它可能已从商店移除。",
    backToStore: "返回商店",
    neverWithout: "未经你同意就更改或删除任何东西",
    store: "商店",
    verified: "已验证",
    start: "开始",
    remove: "移除",
    removePrompt: "要从你的操作中移除吗？",
    removed: "已移除",
    add: "添加",
    disabledHint: "这个操作已关闭。在“我的操作”中打开后即可使用。",
    community: "社区工具",
    communityDetail: (names: string) =>
      `AI 会使用 ${names}，它们由其他人制作，不是 OpenDoo 团队做的。第一次使用前，OpenDoo 会问你要不要用。`,
    and: "和",
    can: "这个操作能做什么",
    never: "它绝不会做什么",
    tools: "使用的工具",
    toolsInfo: "这个操作只连接这些工具。",
    by: (publisher: string) => `来自 ${publisher}`,
    verifiedTool: "已验证",
    communityTool: "社区",
    ready: "就绪",
    firstUse: "首次使用时准备",
    prompt: "查看 AI 收到的指令",
  },
  ja: {
    notFound: "アクションが見つかりません",
    notFoundDetail: "ストアから削除された可能性があります。",
    backToStore: "ストアに戻る",
    neverWithout: "あなたの許可なしに何かを変更・削除すること",
    store: "ストア",
    verified: "確認済み",
    start: "開始",
    remove: "削除",
    removePrompt: "マイアクションから削除しますか？",
    removed: "削除しました",
    add: "追加",
    disabledHint: "このアクションはオフになっています。使うには「マイアクション」でオンにしてください。",
    community: "コミュニティのツール",
    communityDetail: (names: string) =>
      `AIは${names}を使います。OpenDooのチームではなく、ほかの人が作ったツールです。初めて使うときに、使うかどうかをOpenDooが確認します。`,
    and: "と",
    can: "このアクションができること",
    never: "絶対にしないこと",
    tools: "使うツール",
    toolsInfo: "このアクションはこれらのツールだけに接続します。",
    by: (publisher: string) => `提供：${publisher}`,
    verifiedTool: "確認済み",
    communityTool: "コミュニティ",
    ready: "準備完了",
    firstUse: "初回使用時に準備",
    prompt: "AIが受け取る指示を見る",
  },
});

const strongNever: Record<Lang, RegExp> = {
  en: /^(Change|Delete|Create|Modify)/,
  "pt-BR": /^(Mudar|Apagar|Criar)/,
  es: /^(Cambiar|Borrar|Eliminar|Crear|Modificar)/,
  fr: /^(Changer|Modifier|Supprimer|Effacer|Créer)/,
  "zh-CN": /^(更改|修改|删除|创建)/,
  ja: /(を変更|を削除|を作成|を書き換え)/,
};

export function ActionDetail({ id }: { id: string }) {
  const installedById = useStoreSelector(s => s.installed);
  const installedMcps = useStoreSelector(s => s.installedMcps);
  const dispatch = useDispatch();
  const { runAction } = useCommands();
  const action = actionById.get(id);
  const s = t();

  if (!action) {
    return (
      <EmptyState
        title={s.notFound}
        description={s.notFoundDetail}
        action={
          <Button variant="secondary" onClick={() => navigate({ name: "marketplace", tab: "acoes" })}>
            {s.backToStore}
          </Button>
        }
      />
    );
  }

  const entry = installedById[action.id];
  const servers = action.mcps.map(m => mcpById.get(m)).filter((m): m is Mcp => Boolean(m));
  const unverified = servers.filter(m => !m.verified);
  const notAccepted = unverified.filter(m => !installedMcps.includes(m.id));
  const never = action.never.some(item => strongNever[lang()].test(item)) ? action.never : [s.neverWithout, ...action.never];

  return (
    <div className={page.stack}>
      <div className={styles.top}>
        <a className={page.back} href={href({ name: "marketplace", tab: "acoes" })}>
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          {s.store}
        </a>
        <header className={styles.header}>
          <ActionIcon name={action.icon} size={24} className={styles.icon} keycap />
          <div className={styles.headText}>
            <h1 className={page.title}>{action.name}</h1>
            <p className={styles.meta}>
              <span className={styles.publisher}>
                {action.publisher}
                {action.verified && <BadgeCheck size={15} strokeWidth={1.75} className={styles.verified} aria-label={s.verified} />}
              </span>
              <span aria-hidden="true">·</span>
              <span>{categoryById.get(action.category)?.name}</span>
            </p>
          </div>
          <div className={styles.cta}>
            {entry ? (
              <>
                <Button variant="key" onClick={() => runAction(action.id)} disabled={!entry.enabled}>
                  {s.start}
                </Button>
                <ConfirmButton
                  label={s.remove}
                  prompt={s.removePrompt}
                  confirmLabel={s.remove}
                  doneLabel={s.removed}
                  onConfirm={() => dispatch({ type: "uninstall", id: action.id })}
                />
              </>
            ) : (
              <Button onClick={() => dispatch({ type: "install", ids: [action.id] })}>{s.add}</Button>
            )}
          </div>
        </header>
        {entry && !entry.enabled && <p className={page.sectionHint}>{s.disabledHint}</p>}
      </div>

      <p className={styles.description}>{action.description}</p>


      {notAccepted.length > 0 && (
        <Alert tone="info" title={s.community}>
          {s.communityDetail(notAccepted.map(m => m.name).join(s.and))}
        </Alert>
      )}

      <div className={styles.permissions}>
        <section className={page.section} aria-labelledby="can">
          <h2 id="can" className={page.sectionTitle}>
            {s.can}
          </h2>
          <ul className={styles.access}>
            {action.can.map(item => (
              <li key={item}>
                <Check size={16} strokeWidth={1.75} className={styles.check} aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section className={page.section} aria-labelledby="never">
          <h2 id="never" className={page.sectionTitle}>
            {s.never}
          </h2>
          <ul className={styles.access}>
            {never.map(item => (
              <li key={item}>
                <Ban size={16} strokeWidth={1.75} className={styles.never} aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className={page.section} aria-labelledby="tools">
        <TitleWithInfo
          id="tools"
          className={page.sectionTitle}
          title={s.tools}
          info={s.toolsInfo}
        />
        <div className={rows.group}>
          {servers.map(mcp => {
            const ready = installedMcps.includes(mcp.id);
            return (
              <McpRow
                key={mcp.id}
                mcp={mcp}
                title={
                  <span className={rows.rowTitle}>
                    {mcp.name} <span className={styles.by}>{s.by(mcp.publisher)}</span>
                  </span>
                }
                trailing={
                  <div className={rows.rowActions}>
                    {mcp.verified ? (
                      <Badge tone="info" size="sm" icon={<BadgeCheck size={12} strokeWidth={2} />}>
                        {s.verifiedTool}
                      </Badge>
                    ) : (
                      <Badge tone="warning" size="sm" dot>
                        {s.communityTool}
                      </Badge>
                    )}
                    <Badge tone={ready ? "success" : "neutral"} size="sm">
                      {ready ? s.ready : s.firstUse}
                    </Badge>
                  </div>
                }
              />
            );
          })}
        </div>
      </section>

      <TechDetails label={s.prompt}>
        <PromptBlock text={buildPrompt(action)} maxLines={14} />
      </TechDetails>
    </div>
  );
}
