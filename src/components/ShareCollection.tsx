import { useState } from "react";
import { Download, Share2 } from "@keyline-icons/react";
import { Button } from "@/components/arc/button/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/arc/dialog/dialog";
import { Textarea } from "@/components/arc/textarea/textarea";
import { actionById } from "@/data/catalog";
import { lang, locale, texts } from "@/i18n";
import { collectionLink, readCollection } from "@/lib/collectionLink";
import { uid } from "@/lib/uid";
import { useDispatch } from "@/state/context";
import { store } from "@/state/storeRef";
import { CopyButton } from "./CopyButton";
import styles from "./ShareCollection.module.css";

const t = texts({
  en: {
    imported: "Imported collection",
    share: "Share",
    shareTitle: (name: string) => `Share ${name}`,
    shareDescription: "Send this link to someone. Whoever opens it sees the actions and how to install OpenDoo.",
    copyCode: "Copy link",
    shareNote: (n: number) => `${n} ${n === 1 ? "action" : "actions"}. The link only carries the list of actions, none of your data.`,
    invalid: "This isn't a link or code from an OpenDoo collection, or its actions don't exist in this version.",
    importedName: (name: string) => `${name} (imported)`,
    done: (name: string, n: number) => `${name}: ${n} ${n === 1 ? "action added" : "actions added"}.`,
    importCollection: "Import collection",
    importDescription: "Paste the link or code someone shared with you.",
    codeLabel: "Collection link or code",
    ok: "Done",
    import: "Import",
  },
  "pt-BR": {
    imported: "Coleção importada",
    share: "Compartilhar",
    shareTitle: (name: string) => `Compartilhar ${name}`,
    shareDescription: "Mande este link para alguém. Quem abrir vê as ações e como instalar o OpenDoo.",
    copyCode: "Copiar link",
    shareNote: (n: number) => `${n} ${n === 1 ? "ação" : "ações"}. O link leva só a lista de ações, nenhum dado seu.`,
    invalid: "Este não é um link ou código de uma coleção do OpenDoo, ou as ações dele não existem nesta versão.",
    importedName: (name: string) => `${name} (importada)`,
    done: (name: string, n: number) => `${name}: ${n} ${n === 1 ? "ação adicionada" : "ações adicionadas"}.`,
    importCollection: "Importar coleção",
    importDescription: "Cole o link ou o código que alguém compartilhou com você.",
    codeLabel: "Link ou código da coleção",
    ok: "Pronto",
    import: "Importar",
  },
  es: {
    imported: "Colección importada",
    share: "Compartir",
    shareTitle: (name: string) => `Compartir ${name}`,
    shareDescription: "Envía este enlace a alguien. Quien lo abra verá las acciones y cómo instalar OpenDoo.",
    copyCode: "Copiar enlace",
    shareNote: (n: number) => `${n} ${n === 1 ? "acción" : "acciones"}. El enlace solo lleva la lista de acciones, ningún dato tuyo.`,
    invalid: "Esto no es un enlace ni un código de una colección de OpenDoo, o sus acciones no existen en esta versión.",
    importedName: (name: string) => `${name} (importada)`,
    done: (name: string, n: number) => `${name}: ${n} ${n === 1 ? "acción agregada" : "acciones agregadas"}.`,
    importCollection: "Importar colección",
    importDescription: "Pega el enlace o el código que alguien compartió contigo.",
    codeLabel: "Enlace o código de la colección",
    ok: "Listo",
    import: "Importar",
  },
  fr: {
    imported: "Collection importée",
    share: "Partager",
    shareTitle: (name: string) => `Partager ${name}`,
    shareDescription: "Envoyez ce lien à quelqu'un. En l'ouvrant, il verra les actions et comment installer OpenDoo.",
    copyCode: "Copier le lien",
    shareNote: (n: number) => `${n} ${n === 1 ? "action" : "actions"}. Le lien ne contient que la liste des actions, aucune de vos données.`,
    invalid: "Ce n'est pas un lien ou un code de collection OpenDoo, ou ses actions n'existent pas dans cette version.",
    importedName: (name: string) => `${name} (importée)`,
    done: (name: string, n: number) => `${name} : ${n} ${n === 1 ? "action ajoutée" : "actions ajoutées"}.`,
    importCollection: "Importer une collection",
    importDescription: "Collez le lien ou le code que quelqu'un vous a envoyé.",
    codeLabel: "Lien ou code de la collection",
    ok: "OK",
    import: "Importer",
  },
  "zh-CN": {
    imported: "导入的合集",
    share: "分享",
    shareTitle: (name: string) => `分享 ${name}`,
    shareDescription: "把这个链接发给别人。对方打开后能看到这些操作，以及怎么安装 OpenDoo。",
    copyCode: "复制链接",
    shareNote: (n: number) => `${n} 个操作。链接里只有操作列表，没有你的任何数据。`,
    invalid: "这不是 OpenDoo 合集的链接或代码，或者其中的操作在这个版本里不存在。",
    importedName: (name: string) => `${name}（导入）`,
    done: (name: string, n: number) => `${name}：已添加 ${n} 个操作。`,
    importCollection: "导入合集",
    importDescription: "粘贴别人分享给你的链接或代码。",
    codeLabel: "合集链接或代码",
    ok: "完成",
    import: "导入",
  },
  ja: {
    imported: "インポートしたコレクション",
    share: "共有",
    shareTitle: (name: string) => `${name}を共有`,
    shareDescription: "このリンクを相手に送ってください。開くとアクションの一覧とOpenDooのインストール方法が表示されます。",
    copyCode: "リンクをコピー",
    shareNote: (n: number) => `${n}個のアクション。リンクに含まれるのはアクションの一覧だけで、あなたのデータは含まれません。`,
    invalid: "OpenDooのコレクションのリンクやコードではないか、そのアクションがこのバージョンにありません。",
    importedName: (name: string) => `${name}（インポート）`,
    done: (name: string, n: number) => `${name}：${n}個のアクションを追加しました。`,
    importCollection: "コレクションをインポート",
    importDescription: "共有されたリンクかコードを貼り付けてください。",
    codeLabel: "コレクションのリンクまたはコード",
    ok: "完了",
    import: "インポート",
  },
});

export function ShareCollectionButton({ name, actionIds }: { name: string; actionIds: string[] }) {
  const code = collectionLink(lang(), name, actionIds);
  const s = t();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary">
          <Share2 size={16} strokeWidth={1.75} aria-hidden="true" />
          {s.share}
        </Button>
      </DialogTrigger>
      <DialogContent title={s.shareTitle(name)} description={s.shareDescription}>
        <div className={styles.body}>
          <code className={styles.link}>{code}</code>
          <div className={styles.actions}>
            <CopyButton value={code} label={s.copyCode} />
          </div>
          <p className={styles.note}>
            {s.shareNote(actionIds.length)}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type ImportForm = { status: "editing"; text: string; error?: string } | { status: "done"; message: string };

const blankForm: ImportForm = { status: "editing", text: "" };

export function ImportCollectionButton() {
  const dispatch = useDispatch();
  const [form, setForm] = useState<ImportForm>(blankForm);
  const s = t();

  const importCode = (text: string) => {
    const read = readCollection(text, id => actionById.has(id));
    if (!read) return setForm({ status: "editing", text, error: s.invalid });
    const parsed = { name: read.name ?? s.imported, actionIds: read.actionIds };
    const taken = store().get().customCategories.some(c => c.name.toLocaleLowerCase(locale()) === parsed.name.toLocaleLowerCase(locale()));
    const name = taken ? s.importedName(parsed.name) : parsed.name;
    dispatch({ type: "install", ids: parsed.actionIds });
    dispatch({ type: "addCategory", category: { id: uid("cat"), name, actionIds: parsed.actionIds } });
    setForm({ status: "done", message: s.done(name, parsed.actionIds.length) });
  };

  return (
    <Dialog
      onOpenChange={open => {
        if (!open) setForm(blankForm);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="secondary">
          <Download size={16} strokeWidth={1.75} aria-hidden="true" />
          {s.importCollection}
        </Button>
      </DialogTrigger>
      <DialogContent title={s.importCollection} description={s.importDescription}>
        <div className={styles.body}>
          {form.status === "done" ? (
            <p className={styles.note}>{form.message}</p>
          ) : (
            <Textarea
              label={s.codeLabel}
              placeholder="https://opendoo.app/c/#…"
              value={form.text}
              error={form.error}
              rows={4}
              onChange={event => setForm({ status: "editing", text: event.target.value })}
            />
          )}
          <div className={styles.actions}>
            {form.status === "done" ? (
              <DialogClose asChild>
                <Button>{s.ok}</Button>
              </DialogClose>
            ) : (
              <Button disabled={!form.text.trim()} onClick={() => importCode(form.text)}>
                {s.import}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
