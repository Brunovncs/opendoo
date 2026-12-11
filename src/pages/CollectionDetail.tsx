import { ArrowLeft } from "@keyline-icons/react";
import { ActionCard } from "@/components/ActionCard";
import { AddCollectionButton } from "@/components/CollectionCard";
import { ShareCollectionButton } from "@/components/ShareCollection";
import { Button } from "@/components/arc/button/button";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { actionById, collectionById } from "@/data/catalog";
import { texts } from "@/i18n";
import { href, navigate } from "@/lib/router";
import page from "@/components/layout/page.module.css";
import rows from "@/components/layout/rows.module.css";

const t = texts({
  en: {
    notFound: "Collection not found",
    notFoundDetail: "The link may be incomplete.",
    seeCollections: "See collections",
    collections: "Collections",
    count: (n: number) => (n === 1 ? "1 action" : `${n} actions`),
  },
  "pt-BR": {
    notFound: "Coleção não encontrada",
    notFoundDetail: "O link pode estar incompleto.",
    seeCollections: "Ver coleções",
    collections: "Coleções",
    count: (n: number) => (n === 1 ? "1 ação" : `${n} ações`),
  },
  es: {
    notFound: "No se encontró la colección",
    notFoundDetail: "Puede que el enlace esté incompleto.",
    seeCollections: "Ver colecciones",
    collections: "Colecciones",
    count: (n: number) => (n === 1 ? "1 acción" : `${n} acciones`),
  },
  fr: {
    notFound: "Collection introuvable",
    notFoundDetail: "Le lien est peut-être incomplet.",
    seeCollections: "Voir les collections",
    collections: "Collections",
    count: (n: number) => (n === 1 ? "1 action" : `${n} actions`),
  },
  "zh-CN": {
    notFound: "找不到这个合集",
    notFoundDetail: "链接可能不完整。",
    seeCollections: "查看合集",
    collections: "合集",
    count: (n: number) => `${n} 个操作`,
  },
  ja: {
    notFound: "コレクションが見つかりません",
    notFoundDetail: "リンクが不完全かもしれません。",
    seeCollections: "コレクションを見る",
    collections: "コレクション",
    count: (n: number) => `${n}個のアクション`,
  },
});

export function CollectionDetail({ id }: { id: string }) {
  const collection = collectionById.get(id);
  const s = t();

  if (!collection) {
    return (
      <EmptyState
        title={s.notFound}
        description={s.notFoundDetail}
        action={
          <Button variant="secondary" onClick={() => navigate({ name: "marketplace", tab: "colecoes" })}>
            {s.seeCollections}
          </Button>
        }
      />
    );
  }

  const items = collection.actionIds.map(a => actionById.get(a)).filter(a => a !== undefined);

  return (
    <div className={page.stack}>
      <div className={page.header}>
        <a className={page.back} href={href({ name: "marketplace", tab: "colecoes" })}>
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          {s.collections}
        </a>
        <div className={page.headerRow}>
          <div className={page.header}>
            <h1 className={page.title}>{collection.name}</h1>
            <p className={page.lead}>{collection.description}</p>
            <p className={page.sectionHint}>{s.count(items.length)}</p>
          </div>
          <div className={rows.rowActions}>
            <ShareCollectionButton name={collection.name} actionIds={items.map(a => a.id)} />
            <AddCollectionButton collection={collection} />
          </div>
        </div>
      </div>
      <div className={page.grid}>
        {items.map(action => (
          <ActionCard key={action.id} action={action} />
        ))}
      </div>
    </div>
  );
}
