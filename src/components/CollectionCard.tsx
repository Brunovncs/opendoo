import { Button } from "@/components/arc/button/button";
import { actionById } from "@/data/catalog";
import type { Action, Collection } from "@/data/types";
import { texts } from "@/i18n";
import { href } from "@/lib/router";
import { useStoreSelector } from "@/state/context";
import { store } from "@/state/storeRef";
import { ActionIcon } from "./ActionIcon";
import styles from "./CollectionCard.module.css";

const t = texts({
  en: {
    count: (n: number) => (n === 1 ? "1 action" : `${n} actions`),
    listLabel: (name: string) => `Actions in ${name}`,
    added: "Collection added",
    add: "Add collection",
    addMissing: (n: number) => `Add the ${n} missing`,
  },
  "pt-BR": {
    count: (n: number) => (n === 1 ? "1 ação" : `${n} ações`),
    listLabel: (name: string) => `Ações de ${name}`,
    added: "Coleção adicionada",
    add: "Adicionar coleção",
    addMissing: (n: number) => `Adicionar ${n} que faltam`,
  },
  es: {
    count: (n: number) => (n === 1 ? "1 acción" : `${n} acciones`),
    listLabel: (name: string) => `Acciones de ${name}`,
    added: "Colección agregada",
    add: "Agregar colección",
    addMissing: (n: number) => `Agregar las ${n} que faltan`,
  },
  fr: {
    count: (n: number) => (n === 1 ? "1 action" : `${n} actions`),
    listLabel: (name: string) => `Actions de ${name}`,
    added: "Collection ajoutée",
    add: "Ajouter la collection",
    addMissing: (n: number) => (n === 1 ? "Ajouter celle qui manque" : `Ajouter les ${n} manquantes`),
  },
  "zh-CN": {
    count: (n: number) => `${n} 个操作`,
    listLabel: (name: string) => `${name} 中的操作`,
    added: "已添加合集",
    add: "添加合集",
    addMissing: (n: number) => `添加缺少的 ${n} 个`,
  },
  ja: {
    count: (n: number) => `${n}個のアクション`,
    listLabel: (name: string) => `${name}のアクション`,
    added: "追加済み",
    add: "コレクションを追加",
    addMissing: (n: number) => `足りない${n}個を追加`,
  },
});

const collectionActions = (collection: Collection) => collection.actionIds.map(id => actionById.get(id)).filter((a): a is Action => a !== undefined);

export function AddCollectionButton({ collection, variant = "primary", size }: { collection: Collection; variant?: "primary" | "secondary"; size?: "sm" }) {
  const installedById = useStoreSelector(s => s.installed);
  const items = collectionActions(collection);
  const missing = items.filter(a => !installedById[a.id]).map(a => a.id);
  const s = t();
  return (
    <Button variant={variant} size={size} disabled={missing.length === 0} onClick={() => store().dispatch({ type: "install", ids: missing })}>
      {missing.length === 0 ? s.added : missing.length === items.length ? s.add : s.addMissing(missing.length)}
    </Button>
  );
}

export function CollectionCard({ collection }: { collection: Collection }) {
  const items = collectionActions(collection);
  const s = t();

  return (
    <article className={styles.card}>
      <a className={styles.link} href={href({ name: "collection", id: collection.id })}>
        <span className={styles.name}>{collection.name}</span>
        <span className={styles.description}>{collection.description}</span>
        <span className={styles.meta}>{s.count(items.length)}</span>
      </a>
      <ul className={styles.list} aria-label={s.listLabel(collection.name)}>
        {items.map(action => (
          <li key={action.id} className={styles.item}>
            <ActionIcon name={action.icon} size={16} className={styles.icon} />
            {action.name}
          </li>
        ))}
      </ul>
      <div className={styles.footer}>
        <AddCollectionButton collection={collection} variant="secondary" size="sm" />
      </div>
    </article>
  );
}
