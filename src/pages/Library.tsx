import { useMemo, useState, type DragEvent, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Check, FolderPlus, Plus, Star } from "@keyline-icons/react";
import { ActionIcon } from "@/components/ActionIcon";
import { ConfirmButton } from "@/components/ConfirmButton";
import { TitleWithInfo } from "@/components/InfoTip";
import { ImportCollectionButton, ShareCollectionButton } from "@/components/ShareCollection";
import { Button } from "@/components/arc/button/button";
import keycap from "@/components/brand/keycap.module.css";
import { DropdownMenu } from "@/components/arc/dropdown-menu/dropdown-menu";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Input } from "@/components/arc/input/input";
import { SearchField } from "@/components/arc/search-field/search-field";
import { Switch } from "@/components/arc/switch/switch";
import { actionById, actions, categories, categoryById } from "@/data/catalog";
import type { Action } from "@/data/types";
import { locale, texts } from "@/i18n";
import { href, navigate } from "@/lib/router";
import { matchesQuery } from "@/lib/text";
import { uid } from "@/lib/uid";
import { useCommands } from "@/state/commands";
import { useDispatch, useStoreSelector } from "@/state/context";
import page from "@/components/layout/page.module.css";
import rows from "@/components/layout/rows.module.css";
import styles from "./Library.module.css";

const t = texts({
  en: {
    nameRequired: "Give the category a name.",
    nameTaken: "There's already a category with that name.",
    title: "My actions",
    lead: (n: number) => (n === 1 ? "1 action" : `${n} actions`),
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
    lead: (n: number) => (n === 1 ? "1 ação" : `${n} ações`),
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
    lead: (n: number) => (n === 1 ? "1 acción" : `${n} acciones`),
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
  fr: {
    nameRequired: "Donnez un nom à la catégorie.",
    nameTaken: "Il y a déjà une catégorie avec ce nom.",
    title: "Mes actions",
    lead: (n: number) => (n === 1 ? "1 action" : `${n} actions`),
    search: "Chercher dans vos actions",
    nothingFound: "Aucun résultat",
    nothingFoundDetail: "Essayez un autre mot ou regardez dans la boutique.",
    openStore: "Ouvrir la boutique",
    addMore: "En ajouter",
    keyboard: "Le clavier de vos actions",
    quick: "Accès rapide",
    quickEmpty: "Glissez une touche ici",
    hint: "Glissez une touche sur la première rangée pour la mettre en accès rapide, ou hors de celle-ci pour l'en retirer. Une touche pâle est désactivée.",
    chosen: "Action choisie",
    on: "Activée",
    offNote: "Désactivée : masquée de l'accueil et de l'accès rapide.",
    inQuick: "En accès rapide",
    toQuick: "Mettre en accès rapide",
    moveLeft: "Déplacer à gauche dans l'accès rapide",
    moveRight: "Déplacer à droite dans l'accès rapide",
    start: "Lancer",
    details: "Détails",
    categoriesOf: (name: string) => `Catégories de ${name}`,
    categories: "Catégories",
    remove: "Retirer",
    removePrompt: "Retirer ?",
    removed: "Retirée",
    noActions: "Aucune action pour l'instant",
    noActionsDetail: "La boutique propose des actions prêtes pour les problèmes les plus courants.",
    yourCategories: "Vos catégories",
    categoriesInfo: "Une catégorie avec des actions peut être partagée avec un code, comme une collection. La personne qui la reçoit colle le code dans Importer une collection.",
    newCategory: "Nouvelle catégorie",
    newCategoryPlaceholder: "Ex. : PC du bureau",
    create: "Créer",
    emptyCategory: "Vide. Utilisez le menu Catégories d'une action pour en ajouter.",
    delete: "Supprimer",
    deletePrompt: "Supprimer la catégorie ?",
    deleted: "Supprimée",
  },
  "zh-CN": {
    nameRequired: "给分类起个名字。",
    nameTaken: "已经有同名的分类了。",
    title: "我的操作",
    lead: (n: number) => `${n} 个操作`,
    search: "搜索你的操作",
    nothingFound: "没有找到",
    nothingFoundDetail: "换个词试试，或者去商店看看。",
    openStore: "打开商店",
    addMore: "添加更多",
    keyboard: "你的操作键盘",
    quick: "快速访问",
    quickEmpty: "把按键拖到这里",
    hint: "把按键拖到第一排即可加入快速访问，拖出去即可移除。颜色变淡的按键表示已关闭。",
    chosen: "已选操作",
    on: "已开启",
    offNote: "已关闭：不会在首页和快速访问中显示。",
    inQuick: "在快速访问中",
    toQuick: "加入快速访问",
    moveLeft: "在快速访问中左移",
    moveRight: "在快速访问中右移",
    start: "开始",
    details: "详情",
    categoriesOf: (name: string) => `${name} 的分类`,
    categories: "分类",
    remove: "移除",
    removePrompt: "要移除吗？",
    removed: "已移除",
    noActions: "还没有操作",
    noActionsDetail: "商店里有针对最常见问题的现成操作。",
    yourCategories: "你的分类",
    categoriesInfo: "包含操作的分类可以像合集一样用代码分享。收到的人把代码粘贴到“导入合集”即可。",
    newCategory: "新建分类",
    newCategoryPlaceholder: "例如：办公室电脑",
    create: "创建",
    emptyCategory: "空的。用操作的“分类”菜单来添加。",
    delete: "删除",
    deletePrompt: "删除分类？",
    deleted: "已删除",
  },
  ja: {
    nameRequired: "カテゴリーに名前を付けてください。",
    nameTaken: "同じ名前のカテゴリーがすでにあります。",
    title: "マイアクション",
    lead: (n: number) => `${n}個のアクション`,
    search: "アクションを検索",
    nothingFound: "見つかりませんでした",
    nothingFoundDetail: "別の言葉で試すか、ストアを見てください。",
    openStore: "ストアを開く",
    addMore: "さらに追加",
    keyboard: "アクションのキーボード",
    quick: "クイックアクセス",
    quickEmpty: "ここにキーをドラッグ",
    hint: "キーを1列目にドラッグするとクイックアクセスに入り、外に出すと外れます。薄いキーはオフになっています。",
    chosen: "選んだアクション",
    on: "オン",
    offNote: "オフ：ホームとクイックアクセスに表示されません。",
    inQuick: "クイックアクセスにあります",
    toQuick: "クイックアクセスに追加",
    moveLeft: "クイックアクセスで左へ移動",
    moveRight: "クイックアクセスで右へ移動",
    start: "開始",
    details: "詳細",
    categoriesOf: (name: string) => `${name}のカテゴリー`,
    categories: "カテゴリー",
    remove: "削除",
    removePrompt: "削除しますか？",
    removed: "削除しました",
    noActions: "アクションはまだありません",
    noActionsDetail: "ストアには、よくある問題向けのアクションがそろっています。",
    yourCategories: "あなたのカテゴリー",
    categoriesInfo: "アクションの入ったカテゴリーは、コレクションと同じようにコードで共有できます。受け取った人は「コレクションをインポート」にコードを貼り付けます。",
    newCategory: "新しいカテゴリー",
    newCategoryPlaceholder: "例：事務所のPC",
    create: "作成",
    emptyCategory: "空です。アクションの「カテゴリー」メニューから追加してください。",
    delete: "削除",
    deletePrompt: "カテゴリーを削除しますか？",
    deleted: "削除しました",
  },
});

const DRAG_TYPE = "application/x-opendoo-action";
const dragged = (event: DragEvent) => event.dataTransfer.getData(DRAG_TYPE);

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

  const installedActions = useMemo(() => actions.filter(a => installedById[a.id]), [installedById]);
  const quick = favoriteIds.map(id => actionById.get(id)).filter((a): a is Action => Boolean(a && installedById[a.id]?.enabled));
  const inQuick = new Set(quick.map(a => a.id));

  const q = query.trim();
  const matches = (a: Action) => matchesQuery(q, a.name, a.summary, ...a.tags);
  const keyRows = [
    { id: "quick", label: s.quick, keys: quick.filter(matches) },
    ...categories.map(c => ({ id: c.id, label: c.name, keys: installedActions.filter(a => a.category === c.id && !inQuick.has(a.id) && matches(a)) })),
  ].filter(row => row.id === "quick" || row.keys.length);
  const anyKey = keyRows.some(row => row.keys.length);

  const selected = (picked && installedById[picked] ? actionById.get(picked) : undefined) ?? quick[0] ?? installedActions[0];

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
          {installedActions.length > 0 && <p className={page.sectionHint}>{s.lead(installedActions.length)}</p>}
        </div>
        <div className={styles.headerTools}>
          {installedActions.length > 0 && <SearchField wrapperClassName={styles.search} hideLabel label={s.search} placeholder={s.search} value={query} onValueChange={setQuery} />}
          <Button variant="secondary" onClick={() => navigate({ name: "marketplace", tab: "acoes" })}>
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            {s.addMore}
          </Button>
        </div>
      </header>

      {!installedActions.length || !selected ? (
        <EmptyState
          title={s.noActions}
          description={s.noActionsDetail}
          action={<Button onClick={() => navigate({ name: "marketplace", tab: "acoes" })}>{s.openStore}</Button>}
        />
      ) : (
        <div className={styles.workspace}>
          <section className={styles.board} aria-label={s.keyboard} onDragEnd={() => setDropTarget(undefined)}>
            {anyKey || !q ? (
              keyRows.map(row => {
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
                          className={`${keycap.key} ${styles.key}`}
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
          <div className={rows.group}>
            {customCategories.map(category => (
              <div key={category.id} className={rows.row}>
                <div className={rows.rowMain}>
                  <span className={rows.rowTitle}>{category.name}</span>
                  <span className={rows.rowDetail}>
                    {category.actionIds.length
                      ? category.actionIds
                          .map(id => actionById.get(id)?.name)
                          .filter(Boolean)
                          .join(", ")
                      : s.emptyCategory}
                  </span>
                </div>
                <div className={rows.rowActions}>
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
