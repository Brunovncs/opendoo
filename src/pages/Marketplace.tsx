import { useMemo, useState } from "react";
import { ArrowLeft, BadgeCheck, Server } from "lucide-react";
import { ActionCard } from "@/components/ActionCard";
import { ActionIcon } from "@/components/ActionIcon";
import { TitleWithInfo } from "@/components/InfoTip";
import { CollectionCard } from "@/components/CollectionCard";
import { TechDetails } from "@/components/TechDetails";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { ChipGroup } from "@/components/arc/chip-group/chip-group";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { SearchField } from "@/components/arc/search-field/search-field";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { actionById, categories, collectionById, collections, mcps, rankedActions, recommendedActions } from "@/data/catalog";
import type { Action } from "@/data/types";
import { installLine } from "@/data/prompt";
import { lang, locale, texts } from "@/i18n";
import { href, navigate } from "@/lib/router";
import { useStoreSelector } from "@/state/context";
import { store } from "@/state/storeRef";
import page from "./page.module.css";
import styles from "./Marketplace.module.css";

type Tab = "acoes" | "colecoes" | "mcps";

const t = texts({
  en: {
    actions: "Actions",
    collections: "Collections",
    tools: "Tools",
    title: "Store",
    titleInfo: "Adding an action only puts it in your actions. It doesn't install anything on the computer.",
    question: "What's going on?",
    searchHint: "E.g.: printer won't print, weird invoice, slow Wi-Fi",
    view: "View",
    searchStore: "Search the store",
    searchCollections: "Search collections",
    searchTools: "Search tools",
    problems: "Common problems",
    popular: "Popular",
    kits: "Ready-made kits",
    seeCollections: "See all collections",
    allActions: "All actions",
    categories: "Categories",
    back: "Back to the store",
    results: (n: number) => (n === 1 ? "1 result" : `${n} results`),
    noActions: "No actions found",
    noActionsDetail: "Try another word or another category.",
    noCollections: "No collections found",
    tryAnotherWord: "Try another word.",
    toolsTitle: "Tools the actions use",
    toolsInfo: "The AI sets each one up when an action needs it. You don't need to install anything from here.",
    verified: "Verified",
    actionCount: (n: number) => (n === 1 ? "1 action" : `${n} actions`),
    used: "Already used",
    noTools: "No tools found",
    add: "Add",
    added: "Added",
  },
  "pt-BR": {
    actions: "Ações",
    collections: "Coleções",
    tools: "Ferramentas",
    title: "Loja",
    titleInfo: "Adicionar uma ação só a coloca nas suas ações. Ela não instala nada no computador.",
    question: "O que está acontecendo?",
    searchHint: "Ex.: impressora não imprime, boleto estranho, Wi-Fi lento",
    view: "Ver",
    searchStore: "Buscar na loja",
    searchCollections: "Buscar coleções",
    searchTools: "Buscar ferramentas",
    problems: "Problemas comuns",
    popular: "Populares",
    kits: "Kits prontos",
    seeCollections: "Ver todas as coleções",
    allActions: "Todas as ações",
    categories: "Categorias",
    back: "Voltar para a loja",
    results: (n: number) => `${n} ${n === 1 ? "resultado" : "resultados"}`,
    noActions: "Nenhuma ação encontrada",
    noActionsDetail: "Tente outra palavra ou outra categoria.",
    noCollections: "Nenhuma coleção encontrada",
    tryAnotherWord: "Tente outra palavra.",
    toolsTitle: "Ferramentas que as ações usam",
    toolsInfo: "A IA prepara cada uma quando uma ação precisa. Não é preciso instalar nada daqui.",
    verified: "Verificado",
    actionCount: (n: number) => `${n} ${n === 1 ? "ação" : "ações"}`,
    used: "Já usada",
    noTools: "Nenhuma ferramenta encontrada",
    add: "Adicionar",
    added: "Adicionada",
  },
  es: {
    actions: "Acciones",
    collections: "Colecciones",
    tools: "Herramientas",
    title: "Tienda",
    titleInfo: "Agregar una acción solo la pone en tus acciones. No instala nada en la computadora.",
    question: "¿Qué está pasando?",
    searchHint: "Ej.: la impresora no imprime, boleta rara, Wi-Fi lento",
    view: "Ver",
    searchStore: "Buscar en la tienda",
    searchCollections: "Buscar colecciones",
    searchTools: "Buscar herramientas",
    problems: "Problemas comunes",
    popular: "Populares",
    kits: "Kits listos",
    seeCollections: "Ver todas las colecciones",
    allActions: "Todas las acciones",
    categories: "Categorías",
    back: "Volver a la tienda",
    results: (n: number) => `${n} ${n === 1 ? "resultado" : "resultados"}`,
    noActions: "No se encontró ninguna acción",
    noActionsDetail: "Prueba otra palabra u otra categoría.",
    noCollections: "No se encontró ninguna colección",
    tryAnotherWord: "Prueba otra palabra.",
    toolsTitle: "Herramientas que usan las acciones",
    toolsInfo: "La IA prepara cada una cuando una acción la necesita. No hace falta instalar nada desde aquí.",
    verified: "Verificado",
    actionCount: (n: number) => `${n} ${n === 1 ? "acción" : "acciones"}`,
    used: "Ya usada",
    noTools: "No se encontró ninguna herramienta",
    add: "Agregar",
    added: "Agregada",
  },
});

type Words = { en: string; "pt-BR": string; es: string };

/**
 * A loja começa pelo problema, não pela categoria (D-021): quem abre chega com algo dando errado. Cada problema
 * junta as ações que resolvem; as que não existirem no catálogo somem sozinhas.
 */
const problems: { id: string; icon: string; title: Words; actionIds: string[] }[] = [
  {
    id: "lento",
    icon: "gauge",
    title: { "pt-BR": "O PC está lento ou travando", en: "My PC is slow or freezing", es: "La PC está lenta o se traba" },
    actionIds: ["pc-lento-real", "analisar-pc", "telas-azuis", "tirar-bloatware", "drivers"],
  },
  {
    id: "internet",
    icon: "wifi",
    title: { "pt-BR": "A internet caiu ou está lenta", en: "The internet is down or slow", es: "Internet se cayó o está lenta" },
    actionIds: ["diagnosticar-internet", "wifi-lento", "operadora-velocidade"],
  },
  {
    id: "suspeito",
    icon: "shield-alert",
    title: { "pt-BR": "Recebi algo suspeito", en: "I got something suspicious", es: "Recibí algo sospechoso" },
    actionIds: ["golpe", "boleto-verdadeiro", "conferir-link", "loja-confiavel", "checar-noticia"],
  },
  {
    id: "espaco",
    icon: "hard-drive",
    title: { "pt-BR": "Falta espaço no disco", en: "I'm running out of disk space", es: "Me falta espacio en el disco" },
    actionIds: ["faxina-disco", "liberar-espaco", "posso-apagar", "duplicados"],
  },
  {
    id: "erro",
    icon: "circle-alert",
    title: { "pt-BR": "Apareceu um erro", en: "An error showed up", es: "Apareció un error" },
    actionIds: ["resolver-erro", "drivers", "o-que-e-programa", "desfazer-mudanca"],
  },
  {
    id: "contas",
    icon: "calendar-clock",
    title: { "pt-BR": "Não quero esquecer contas", en: "I don't want to forget bills", es: "No quiero olvidar cuentas" },
    actionIds: ["contas-casa", "lembrar-ipva", "assinaturas", "despesas"],
  },
];

/** Os kits em destaque: a contagem vem da coleção, e o texto diz para que ela serve. */
const kits: { id: string; purpose: Words }[] = [
  {
    id: "seguranca-familia",
    purpose: { "pt-BR": "para a sua segurança e de seus familiares", en: "for your safety and your family's", es: "para tu seguridad y la de tu familia" },
  },
  {
    id: "windows-em-ordem",
    purpose: {
      "pt-BR": "para cuidar do Windows: drivers, privacidade e programas que vieram com o PC",
      en: "to look after Windows: drivers, privacy and the programs that came with the PC",
      es: "para cuidar Windows: drivers, privacidad y los programas que vinieron con la PC",
    },
  },
];

const listOf = (ids: string[]) => ids.map(id => actionById.get(id)).filter((a): a is Action => Boolean(a));

const normalize = (text: string) => text.toLocaleLowerCase(locale()).normalize("NFD").replace(/[̀-ͯ]/g, "");

export function Marketplace({ tab }: { tab: Tab }) {
  const installedMcps = useStoreSelector(s => s.installedMcps);
  const [query, setQuery] = useState("");
  const [problemId, setProblemId] = useState<string>();
  const [category, setCategory] = useState<string[]>([]);
  const q = normalize(query.trim());
  const s = t();
  const tabs = [
    { value: "acoes", label: s.actions },
    { value: "colecoes", label: s.collections },
    { value: "mcps", label: s.tools },
  ];
  const problem = problems.find(p => p.id === problemId);

  const searched = useMemo(() => rankedActions.filter(a => normalize([a.name, a.summary, a.description, ...a.tags].join(" ")).includes(q)), [q]);
  const byCategory = category[0] ? rankedActions.filter(a => a.category === category[0]) : rankedActions;
  const filteredCollections = collections.filter(c => !q || normalize([c.name, c.description].join(" ")).includes(q));
  // As ferramentas embutidas no OpenDoo primeiro; as baixadas do npm depois.
  const filteredMcps = mcps.filter(m => !q || normalize([m.name, m.description, m.publisher, ...m.tools].join(" ")).includes(q));

  const switcher = <SegmentedControl label={s.view} options={tabs} value={tab} onValueChange={value => navigate({ name: "marketplace", tab: value as Tab })} />;

  if (tab === "acoes") {
    return (
      <div className={page.stack}>
        <header className={styles.hero}>
          <div className={styles.topRow}>
            <TitleWithInfo as="p" className={styles.eyebrow} title={s.title} info={s.titleInfo} />
            {switcher}
          </div>
          <h1 className={styles.question}>{s.question}</h1>
          <SearchField
            wrapperClassName={styles.bigSearch}
            hideLabel
            label={s.searchStore}
            placeholder={s.searchHint}
            value={query}
            onValueChange={value => {
              setQuery(value);
              setProblemId(undefined);
            }}
          />
        </header>

        {q ? (
          <ActionResults title={s.results(searched.length)} list={searched} />
        ) : problem ? (
          <section className={page.section} aria-labelledby="problem">
            <button type="button" className={page.back} onClick={() => setProblemId(undefined)}>
              <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
              {s.back}
            </button>
            <h2 id="problem" className={page.sectionTitle}>
              {problem.title[lang()]}
            </h2>
            <div className={page.grid}>
              {listOf(problem.actionIds).map(action => (
                <ActionCard key={action.id} action={action} />
              ))}
            </div>
          </section>
        ) : (
          <>
            <section className={styles.problems} aria-label={s.problems}>
              {problems.map(p => {
                const list = listOf(p.actionIds);
                return (
                  <button key={p.id} type="button" className={styles.problem} onClick={() => setProblemId(p.id)}>
                    <ActionIcon name={p.icon} size={28} keycap />
                    <span className={styles.problemTitle}>{p.title[lang()]}</span>
                    <span className={styles.chips}>
                      {list.slice(0, 2).map(a => (
                        <span key={a.id} className={styles.chip}>
                          {a.name}
                        </span>
                      ))}
                      {list.length > 2 && <span className={styles.chip}>+{list.length - 2}</span>}
                    </span>
                  </button>
                );
              })}
            </section>

            <div className={styles.split}>
              <section className={styles.popular} aria-labelledby="popular">
                <h2 id="popular" className={page.sectionTitle}>
                  {s.popular}
                </h2>
                <ol className={styles.ranking}>
                  {recommendedActions.slice(0, 5).map((action, i) => (
                    <PopularRow key={action.id} action={action} position={i + 1} />
                  ))}
                </ol>
              </section>

              <section className={styles.kits} aria-labelledby="kits">
                <h2 id="kits" className={page.sectionTitle}>
                  {s.kits}
                </h2>
                {kits.map(kit => {
                  const collection = collectionById.get(kit.id);
                  if (!collection) return null;
                  const list = listOf(collection.actionIds);
                  return (
                    <a key={kit.id} className={styles.kit} href={href({ name: "collection", id: kit.id })}>
                      <span className={styles.kitKeys} aria-hidden="true">
                        {list.slice(0, 4).map(a => (
                          <ActionIcon key={a.id} name={a.icon} size={16} keycap />
                        ))}
                      </span>
                      <span className={styles.kitName}>{collection.name}</span>
                      <span className={styles.kitText}>
                        {s.actionCount(list.length)} {kit.purpose[lang()]}
                      </span>
                    </a>
                  );
                })}
                <a className={page.link} href={href({ name: "marketplace", tab: "colecoes" })}>
                  {s.seeCollections}
                </a>
              </section>
            </div>

            <section className={page.section} aria-labelledby="all">
              <h2 id="all" className={page.sectionTitle}>
                {s.allActions}
              </h2>
              <ChipGroup label={s.categories} options={categories.map(c => ({ value: c.id, label: c.name }))} value={category} onValueChange={setCategory} multiple={false} />
              <div className={page.grid}>
                {byCategory.map(action => (
                  <ActionCard key={action.id} action={action} />
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    );
  }

  return (
    <div className={page.stack}>
      <header className={page.header}>
        <TitleWithInfo as="h1" className={page.title} title={s.title} info={s.titleInfo} />
      </header>

      <div className={styles.controls}>
        {switcher}
        <SearchField
          wrapperClassName={styles.search}
          hideLabel
          label={s.searchStore}
          placeholder={tab === "colecoes" ? s.searchCollections : s.searchTools}
          value={query}
          onValueChange={setQuery}
        />
      </div>

      {tab === "colecoes" &&
        (filteredCollections.length ? (
          <div className={page.gridWide}>
            {filteredCollections.map(collection => (
              <CollectionCard key={collection.id} collection={collection} />
            ))}
          </div>
        ) : (
          <EmptyState title={s.noCollections} description={s.tryAnotherWord} />
        ))}

      {tab === "mcps" && (
        <section className={page.section} aria-labelledby="mcps">
          <TitleWithInfo id="mcps" className={page.sectionTitle} title={s.toolsTitle} info={s.toolsInfo} />
          {filteredMcps.length ? (
            <div className={page.group}>
              {filteredMcps.map(mcp => {
                const usedBy = rankedActions.filter(a => a.mcps.includes(mcp.id)).length;
                const installed = installedMcps.includes(mcp.id);
                return (
                  <div key={mcp.id} className={page.row}>
                    <Server size={20} strokeWidth={1.75} className={page.rowIcon} aria-hidden="true" />
                    <div className={page.rowMain}>
                      <span className={styles.mcpName}>
                        {mcp.name}
                        {mcp.verified && <BadgeCheck size={14} strokeWidth={1.75} className={styles.verified} aria-label={s.verified} />}
                        <span className={styles.publisher}>{mcp.publisher}</span>
                      </span>
                      <span className={page.rowDetail}>{mcp.description}</span>
                      <TechDetails>
                        <code>{installLine(mcp)}</code>
                      </TechDetails>
                    </div>
                    <div className={page.rowActions}>
                      <Badge tone="neutral" size="sm">
                        {s.actionCount(usedBy)}
                      </Badge>
                      {installed && (
                        <Badge tone="success" size="sm" dot>
                          {s.used}
                        </Badge>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState title={s.noTools} description={s.tryAnotherWord} />
          )}
        </section>
      )}
    </div>
  );
}

function ActionResults({ title, list }: { title: string; list: Action[] }) {
  const s = t();
  return (
    <section className={page.section} aria-labelledby="results">
      <h2 id="results" className={page.sectionTitle}>
        {title}
      </h2>
      {list.length ? (
        <div className={page.grid}>
          {list.map(action => (
            <ActionCard key={action.id} action={action} />
          ))}
        </div>
      ) : (
        <EmptyState title={s.noActions} description={s.noActionsDetail} />
      )}
    </section>
  );
}

function PopularRow({ action, position }: { action: Action; position: number }) {
  const installed = useStoreSelector(state => Boolean(state.installed[action.id]));
  const s = t();
  return (
    <li className={styles.rank}>
      <span className={styles.rankNumber} aria-hidden="true">
        {position}
      </span>
      <span className={styles.rankMain}>
        <a className={styles.rankName} href={href({ name: "action", id: action.id })}>
          {action.name}
        </a>
        <span className={styles.rankSummary}>{action.summary}</span>
      </span>
      {installed ? (
        <span className={styles.rankAdded}>{s.added}</span>
      ) : (
        <Button variant="secondary" size="sm" onClick={() => store().dispatch({ type: "install", ids: [action.id] })}>
          {s.add}
        </Button>
      )}
    </li>
  );
}
