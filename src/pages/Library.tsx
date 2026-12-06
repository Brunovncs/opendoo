import { useMemo, useState, type DragEvent, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Check, FolderPlus, Plus, Star } from "lucide-react";
import { ActionIcon } from "@/components/ActionIcon";
import { ConfirmButton } from "@/components/ConfirmButton";
import { TitleWithInfo } from "@/components/InfoTip";
import { ImportCollectionButton, ShareCollectionButton } from "@/components/ShareCollection";
import { Button } from "@/components/arc/button/button";
import key from "@/components/brand/keycap.module.css";
import { DropdownMenu } from "@/components/arc/dropdown-menu/dropdown-menu";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Input } from "@/components/arc/input/input";
import { SearchField } from "@/components/arc/search-field/search-field";
import { Switch } from "@/components/arc/switch/switch";
import { actionById, actions, categories, categoryById } from "@/data/catalog";
import type { Action } from "@/data/types";
import { locale, texts } from "@/i18n";
import { href, navigate } from "@/lib/router";
import { uid } from "@/lib/uid";
import { useCommands } from "@/state/commands";
import { useDispatch, useStoreSelector } from "@/state/context";
import page from "./page.module.css";
import styles from "./Library.module.css";

const t = texts({
  en: {
    nameRequired: "Give the category a name.",
    nameTaken: "There's already a category with that name.",
    title: "My actions",
    lead: (n: number) => `${n === 1 ? "1 action" : `${n} actions`} · the first row is quick access, in the order shown on home`,
    search: "Search your actions",
    nothingFound: "Nothing found",
    nothingFoundDetail: "Try another word or look in the store.",
    openStore: "Open the store",
    addMore: "Add more",
    keyboard: "Your actions keyboard",
    quick: "Quick access",
    quickEmpty: "Drag a key here",
    hint: "Drag a key to the first row to put it in quick access, or out of it to take it off. A faded key is turned off.",
    chosen: "Chosen action",
    on: "On",
    offNote: "Turned off: hidden from home and from quick access.",
    inQuick: "In quick access",
    toQuick: "Add to quick access",
    moveLeft: "Move left in quick access",
    moveRight: "Move right in quick access",
    start: "Start",
    details: "Details",
    categoriesOf: (name: string) => `Categories for ${name}`,
    categories: "Categories",
    remove: "Remove",
    removePrompt: "Remove?",
    removed: "Removed",
    noActions: "No actions yet",
    noActionsDetail: "The store has ready-made actions for the most common problems.",
    yourCategories: "Your categories",
    categoriesInfo: "A category with actions can be shared with a code, like a collection. Whoever gets it pastes the code in Import collection.",
    newCategory: "New category",
    newCategoryPlaceholder: "E.g.: Office PC",
    create: "Create",
    emptyCategory: "Empty. Use the Categories menu of an action to add some.",
    delete: "Delete",
    deletePrompt: "Delete category?",
    deleted: "Deleted",
  },
  "pt-BR": {
    nameRequired: "Dê um nome para a categoria.",
    nameTaken: "Já existe uma categoria com esse nome.",
    title: "Minhas ações",
    lead: (n: number) => `${n === 1 ? "1 ação" : `${n} ações`} · a primeira fileira é o acesso rápido, na ordem do início`,
    search: "Buscar nas suas ações",
    nothingFound: "Nada encontrado",
    nothingFoundDetail: "Tente outra palavra ou procure na loja.",
    openStore: "Abrir a loja",
    addMore: "Adicionar mais",
    keyboard: "Teclado das suas ações",
    quick: "Acesso rápido",
    quickEmpty: "Arraste uma tecla para cá",
    hint: "Arraste uma tecla para a primeira fileira para pôr no acesso rápido, ou para fora dela para tirar. Tecla apagada está desligada.",
    chosen: "Ação escolhida",
    on: "Ligada",
    offNote: "Desligada: não aparece no início nem no acesso rápido.",
    inQuick: "No acesso rápido",
    toQuick: "Pôr no acesso rápido",
    moveLeft: "Mover para a esquerda no acesso rápido",
    moveRight: "Mover para a direita no acesso rápido",
    start: "Iniciar",
    details: "Detalhes",
    categoriesOf: (name: string) => `Categorias de ${name}`,
    categories: "Categorias",
    remove: "Remover",
    removePrompt: "Remover?",
    removed: "Removida",
    noActions: "Nenhuma ação ainda",
    noActionsDetail: "A loja tem ações prontas para os problemas mais comuns.",
    yourCategories: "Suas categorias",
    categoriesInfo: "Uma categoria com ações pode ser compartilhada por um código, como uma coleção. Quem recebe cola o código em Importar coleção.",
    newCategory: "Nova categoria",
    newCategoryPlaceholder: "Ex.: PC do escritório",
    create: "Criar",
    emptyCategory: "Vazia. Use o menu Categorias de uma ação para adicionar.",
    delete: "Apagar",
    deletePrompt: "Apagar categoria?",
    deleted: "Apagada",
  },
  es: {
    nameRequired: "Ponle un nombre a la categoría.",
    nameTaken: "Ya existe una categoría con ese nombre.",
    title: "Mis acciones",
    lead: (n: number) => `${n === 1 ? "1 acción" : `${n} acciones`} · la primera fila es el acceso rápido, en el orden del inicio`,
    search: "Buscar en tus acciones",
    nothingFound: "No se encontró nada",
    nothingFoundDetail: "Prueba otra palabra o busca en la tienda.",
    openStore: "Abrir la tienda",
    addMore: "Agregar más",
    keyboard: "Teclado de tus acciones",
    quick: "Acceso rápido",
    quickEmpty: "Arrastra una tecla aquí",
    hint: "Arrastra una tecla a la primera fila para ponerla en el acceso rápido, o fuera de ella para quitarla. Una tecla apagada está desactivada.",
    chosen: "Acción elegida",
    on: "Activada",
    offNote: "Desactivada: no aparece en el inicio ni en el acceso rápido.",
    inQuick: "En el acceso rápido",
    toQuick: "Poner en el acceso rápido",
    moveLeft: "Mover a la izquierda en el acceso rápido",
    moveRight: "Mover a la derecha en el acceso rápido",
    start: "Iniciar",
    details: "Detalles",
    categoriesOf: (name: string) => `Categorías de ${name}`,
    categories: "Categorías",
    remove: "Quitar",
    removePrompt: "¿Quitar?",
    removed: "Quitada",
    noActions: "Ninguna acción todavía",
    noActionsDetail: "La tienda tiene acciones listas para los problemas más comunes.",
    yourCategories: "Tus categorías",
    categoriesInfo: "Una categoría con acciones se puede compartir con un código, como una colección. Quien la recibe pega el código en Importar colección.",
    newCategory: "Nueva categoría",
    newCategoryPlaceholder: "Ej.: PC de la oficina",
    create: "Crear",
    emptyCategory: "Vacía. Usa el menú Categorías de una acción para agregar.",
    delete: "Borrar",
    deletePrompt: "¿Borrar la categoría?",
    deleted: "Borrada",
  },
});

const DRAG_TYPE = "application/x-opendoo-action";
const dragged = (event: DragEvent) => event.dataTransfer.getData(DRAG_TYPE);

/**
 * Minhas ações como um teclado (D-021): a primeira fileira é o acesso rápido, na ordem do início, e as outras são as
 * categorias. Clicar escolhe a tecla e o painel ao lado mostra o que dá para fazer com ela; arrastar para a primeira
 * fileira, ou para fora dela, põe e tira do acesso rápido. O painel também move a tecla, para quem não arrasta.
 */
export function Library() {
  const installedById = useStoreSelector(s => s.installed);
  const favoriteIds = useStoreSelector(s => s.favorites);
  const customCategories = useStoreSelector(s => s.customCategories);
  const dispatch = useDispatch();
  const { runAction } = useCommands();
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string>();
  const [dropTarget, setDropTarget] = useState<string>();
  const s = t();

  const installed = useMemo(() => actions.filter(a => installedById[a.id]), [installedById]);
  // Desligada some do início, então também não entra na fileira do acesso rápido (mas continua favorita).
  const quick = favoriteIds.map(id => actionById.get(id)).filter((a): a is Action => Boolean(a && installedById[a.id]?.enabled));
  const inQuick = new Set(quick.map(a => a.id));

  const q = query.trim().toLocaleLowerCase(locale());
  const matches = (a: Action) => !q || [a.name, a.summary, ...a.tags].join(" ").toLocaleLowerCase(locale()).includes(q);
  const rows = [
    { id: "quick", label: s.quick, keys: quick.filter(matches) },
    ...categories.map(c => ({ id: c.id, label: c.name, keys: installed.filter(a => a.category === c.id && !inQuick.has(a.id) && matches(a)) })),
  ].filter(row => row.id === "quick" || row.keys.length);
  const anyKey = rows.some(row => row.keys.length);

  const selected = (picked && installedById[picked] ? actionById.get(picked) : undefined) ?? quick[0] ?? installed[0];

  function placeInQuick(id: string, index: number) {
    const visible = quick.map(a => a.id).filter(x => x !== id);
    visible.splice(Math.max(0, Math.min(index, visible.length)), 0, id);
    if (!installedById[id]?.enabled) dispatch({ type: "setEnabled", id, enabled: true });
    dispatch({ type: "reorderFavorites", ids: [...visible, ...favoriteIds.filter(x => !visible.includes(x))] });
  }

  function takeFromQuick(id: string) {
    if (favoriteIds.includes(id)) dispatch({ type: "toggleFavorite", id });
  }

  const allowDrop = (target: string) => (event: DragEvent) => {
    if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (dropTarget !== target) setDropTarget(target);
  };

  function createCategory(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError(s.nameRequired);
    if (customCategories.some(c => c.name.toLocaleLowerCase(locale()) === trimmed.toLocaleLowerCase(locale()))) return setError(s.nameTaken);
    dispatch({ type: "addCategory", category: { id: uid("cat"), name: trimmed, actionIds: [] } });
    setName("");
    setError(undefined);
  }

  return (
    <div className={page.stack}>
      <header className={page.headerRow}>
        <div className={page.header}>
          <h1 className={page.title}>{s.title}</h1>
          {installed.length > 0 && <p className={page.sectionHint}>{s.lead(installed.length)}</p>}
        </div>
        <div className={styles.headerTools}>
          {installed.length > 0 && <SearchField wrapperClassName={styles.search} hideLabel label={s.search} placeholder={s.search} value={query} onValueChange={setQuery} />}
          <Button variant="secondary" onClick={() => navigate({ name: "marketplace", tab: "acoes" })}>
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            {s.addMore}
          </Button>
        </div>
      </header>

      {!installed.length || !selected ? (
        <EmptyState
          title={s.noActions}
          description={s.noActionsDetail}
          action={<Button onClick={() => navigate({ name: "marketplace", tab: "acoes" })}>{s.openStore}</Button>}
        />
      ) : (
        <div className={styles.workspace}>
          <section className={styles.board} aria-label={s.keyboard} onDragEnd={() => setDropTarget(undefined)}>
            {anyKey || !q ? (
              rows.map(row => {
                const isQuick = row.id === "quick";
                return (
                  <div
                    key={row.id}
                    className={styles.row}
                    data-drop={dropTarget === row.id || undefined}
                    onDragOver={allowDrop(row.id)}
                    onDragLeave={event => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(undefined);
                    }}
                    onDrop={event => {
                      event.preventDefault();
                      setDropTarget(undefined);
                      const id = dragged(event);
                      if (!id) return;
                      if (isQuick) placeInQuick(id, quick.length);
                      else takeFromQuick(id);
                    }}
                  >
                    <div className={styles.rowLabel} data-quick={isQuick || undefined}>
                      {row.label}
                    </div>
                    <div className={styles.keys}>
                      {row.keys.map((action, i) => (
                        <button
                          key={action.id}
                          type="button"
                          draggable
                          className={`${key.key} ${styles.key}`}
                          data-off={!installedById[action.id]?.enabled || undefined}
                          aria-pressed={action.id === selected.id}
                          title={action.summary}
                          onClick={() => setPicked(action.id)}
                          onDragStart={event => {
                            event.dataTransfer.setData(DRAG_TYPE, action.id);
                            event.dataTransfer.effectAllowed = "move";
                          }}
                          onDrop={
                            isQuick
                              ? event => {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  setDropTarget(undefined);
                                  const id = dragged(event);
                                  if (id) placeInQuick(id, i);
                                }
                              : undefined
                          }
                        >
                          <ActionIcon name={action.icon} size={20} />
                          <span className={styles.keyName}>{action.name}</span>
                          {isQuick && i < 9 && (
                            <kbd className={styles.keyNumber} aria-hidden="true">
                              {i + 1}
                            </kbd>
                          )}
                        </button>
                      ))}
                      {isQuick && !row.keys.length && <span className={styles.quickEmpty}>{s.quickEmpty}</span>}
                    </div>
                  </div>
                );
              })
            ) : (
              <EmptyState title={s.nothingFound} description={s.nothingFoundDetail} />
            )}
            <p className={styles.hint}>{s.hint}</p>
          </section>

          <ActionPanel
            key={selected.id}
            action={selected}
            enabled={Boolean(installedById[selected.id]?.enabled)}
            favorite={favoriteIds.includes(selected.id)}
            position={quick.findIndex(a => a.id === selected.id)}
            quickLength={quick.length}
            onMove={delta => placeInQuick(selected.id, quick.findIndex(a => a.id === selected.id) + delta)}
            onStart={() => runAction(selected.id)}
          />
        </div>
      )}

      <section className={page.section} aria-labelledby="categories">
        <TitleWithInfo id="categories" className={page.sectionTitle} title={s.yourCategories} info={s.categoriesInfo} />
        <form className={styles.form} onSubmit={createCategory}>
          <Input
            label={s.newCategory}
            placeholder={s.newCategoryPlaceholder}
            value={name}
            error={error}
            onChange={event => {
              setName(event.target.value);
              if (error) setError(undefined);
            }}
          />
          <Button type="submit" variant="secondary">
            <FolderPlus size={16} strokeWidth={1.75} aria-hidden="true" />
            {s.create}
          </Button>
          <ImportCollectionButton />
        </form>
        {customCategories.length > 0 && (
          <div className={page.group}>
            {customCategories.map(category => (
              <div key={category.id} className={page.row}>
                <div className={page.rowMain}>
                  <span className={page.rowTitle}>{category.name}</span>
                  <span className={page.rowDetail}>
                    {category.actionIds.length
                      ? category.actionIds
                          .map(id => actionById.get(id)?.name)
                          .filter(Boolean)
                          .join(", ")
                      : s.emptyCategory}
                  </span>
                </div>
                <div className={page.rowActions}>
                  {category.actionIds.length > 0 && <ShareCollectionButton name={category.name} actionIds={category.actionIds} />}
                  <ConfirmButton
                    label={s.delete}
                    prompt={s.deletePrompt}
                    confirmLabel={s.delete}
                    doneLabel={s.deleted}
                    onConfirm={() => dispatch({ type: "removeCategory", id: category.id })}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function ActionPanel({
  action,
  enabled,
  favorite,
  position,
  quickLength,
  onMove,
  onStart,
}: {
  action: Action;
  enabled: boolean;
  favorite: boolean;
  position: number;
  quickLength: number;
  onMove: (delta: number) => void;
  onStart: () => void;
}) {
  const customCategories = useStoreSelector(s => s.customCategories);
  const dispatch = useDispatch();
  const s = t();
  const switchId = `enabled-${action.id}`;

  return (
    <aside className={styles.panel} aria-label={s.chosen}>
      <ActionIcon name={action.icon} size={28} keycap className={styles.panelIcon} />
      <div className={styles.panelText}>
        <h2 className={styles.panelName}>{action.name}</h2>
        <p className={styles.panelSummary}>{enabled ? action.summary : s.offNote}</p>
        <p className={styles.panelCategory}>{categoryById.get(action.category)?.name}</p>
      </div>

      <div className={styles.panelControls}>
        <label className={styles.panelRow} htmlFor={switchId}>
          <span>{s.on}</span>
          <Switch id={switchId} checked={enabled} onCheckedChange={on => dispatch({ type: "setEnabled", id: action.id, enabled: on })} />
        </label>
        <div className={styles.panelRow}>
          <Button variant="ghost" size="sm" aria-pressed={favorite} onClick={() => dispatch({ type: "toggleFavorite", id: action.id })}>
            <Star size={16} strokeWidth={1.75} fill={favorite ? "currentColor" : "none"} aria-hidden="true" />
            {favorite ? s.inQuick : s.toQuick}
          </Button>
          {position >= 0 && (
            <span className={styles.move}>
              <Button variant="ghost" size="sm" aria-label={s.moveLeft} disabled={position === 0} onClick={() => onMove(-1)}>
                <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
              </Button>
              <Button variant="ghost" size="sm" aria-label={s.moveRight} disabled={position === quickLength - 1} onClick={() => onMove(1)}>
                <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </span>
          )}
        </div>
        {customCategories.length > 0 && (
          // O menu do Arc só aceita o texto visível: o grupo diz de qual ação são estas categorias.
          <div role="group" aria-label={s.categoriesOf(action.name)}>
            <DropdownMenu
              label={s.categories}
              items={customCategories.map(c => ({
                label: c.name,
                icon: c.actionIds.includes(action.id) ? <Check size={15} strokeWidth={2} /> : <span />,
                onSelect: () => dispatch({ type: "toggleInCategory", categoryId: c.id, actionId: action.id }),
              }))}
            />
          </div>
        )}
      </div>

      <div className={styles.panelActions}>
        <Button variant="key" disabled={!enabled} onClick={onStart}>
          {s.start}
        </Button>
        <a className={page.link} href={href({ name: "action", id: action.id })}>
          {s.details}
        </a>
        <span className={styles.panelRemove}>
          <ConfirmButton label={s.remove} prompt={s.removePrompt} confirmLabel={s.remove} doneLabel={s.removed} onConfirm={() => dispatch({ type: "uninstall", id: action.id })} />
        </span>
      </div>
    </aside>
  );
}
