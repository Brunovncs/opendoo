import { useState } from "react";
import { Download, Share2 } from "@keyline-icons/react";
import { Button } from "@/components/arc/button/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/arc/dialog/dialog";
import { Textarea } from "@/components/arc/textarea/textarea";
import { actionById } from "@/data/catalog";
import { locale, texts } from "@/i18n";
import { uid } from "@/lib/uid";
import { useDispatch } from "@/state/context";
import { store } from "@/state/storeRef";
import { CopyButton } from "./CopyButton";
import styles from "./ShareCollection.module.css";

const PREFIX = "opendoo-colecao:";
/** Códigos gerados quando o app se chamava Doable. */
const LEGACY_PREFIX = "doable-colecao:";

const t = texts({
  en: {
    imported: "Imported collection",
    share: "Share",
    shareTitle: (name: string) => `Share ${name}`,
    shareDescription: "Send this code to someone. In OpenDoo, they paste it in My actions, Import collection.",
    copyCode: "Copy code",
    shareNote: (n: number) => `${n} ${n === 1 ? "action" : "actions"}. The code only carries the list of actions, none of your data.`,
    invalid: "This code isn't from an OpenDoo collection, or its actions don't exist in this version.",
    importedName: (name: string) => `${name} (imported)`,
    done: (name: string, n: number) => `${name}: ${n} ${n === 1 ? "action added" : "actions added"}.`,
    importCollection: "Import collection",
    importDescription: "Paste the code someone shared with you.",
    codeLabel: "Collection code",
    ok: "Done",
    import: "Import",
  },
  "pt-BR": {
    imported: "Coleção importada",
    share: "Compartilhar",
    shareTitle: (name: string) => `Compartilhar ${name}`,
    shareDescription: "Mande este código para alguém. No OpenDoo, a pessoa cola em Minhas ações, Importar coleção.",
    copyCode: "Copiar código",
    shareNote: (n: number) => `${n} ${n === 1 ? "ação" : "ações"}. O código leva só a lista de ações, nenhum dado seu.`,
    invalid: "Este código não é de uma coleção do OpenDoo, ou as ações dele não existem nesta versão.",
    importedName: (name: string) => `${name} (importada)`,
    done: (name: string, n: number) => `${name}: ${n} ${n === 1 ? "ação adicionada" : "ações adicionadas"}.`,
    importCollection: "Importar coleção",
    importDescription: "Cole o código que alguém compartilhou com você.",
    codeLabel: "Código da coleção",
    ok: "Pronto",
    import: "Importar",
  },
  es: {
    imported: "Colección importada",
    share: "Compartir",
    shareTitle: (name: string) => `Compartir ${name}`,
    shareDescription: "Envía este código a alguien. En OpenDoo, esa persona lo pega en Mis acciones, Importar colección.",
    copyCode: "Copiar código",
    shareNote: (n: number) => `${n} ${n === 1 ? "acción" : "acciones"}. El código solo lleva la lista de acciones, ningún dato tuyo.`,
    invalid: "Este código no es de una colección de OpenDoo, o sus acciones no existen en esta versión.",
    importedName: (name: string) => `${name} (importada)`,
    done: (name: string, n: number) => `${name}: ${n} ${n === 1 ? "acción agregada" : "acciones agregadas"}.`,
    importCollection: "Importar colección",
    importDescription: "Pega el código que alguien compartió contigo.",
    codeLabel: "Código de la colección",
    ok: "Listo",
    import: "Importar",
  },
  fr: {
    imported: "Collection importée",
    share: "Partager",
    shareTitle: (name: string) => `Partager ${name}`,
    shareDescription: "Envoyez ce code à quelqu'un. Dans OpenDoo, il suffit de le coller dans Mes actions, Importer une collection.",
    copyCode: "Copier le code",
    shareNote: (n: number) => `${n} ${n === 1 ? "action" : "actions"}. Le code ne contient que la liste des actions, aucune de vos données.`,
    invalid: "Ce code ne vient pas d'une collection OpenDoo, ou ses actions n'existent pas dans cette version.",
    importedName: (name: string) => `${name} (importée)`,
    done: (name: string, n: number) => `${name} : ${n} ${n === 1 ? "action ajoutée" : "actions ajoutées"}.`,
    importCollection: "Importer une collection",
    importDescription: "Collez le code que quelqu'un vous a envoyé.",
    codeLabel: "Code de la collection",
    ok: "OK",
    import: "Importer",
  },
  "zh-CN": {
    imported: "导入的合集",
    share: "分享",
    shareTitle: (name: string) => `分享 ${name}`,
    shareDescription: "把这段代码发给别人。对方在 OpenDoo 的“我的操作”里点“导入合集”，粘贴即可。",
    copyCode: "复制代码",
    shareNote: (n: number) => `${n} 个操作。代码里只有操作列表，没有你的任何数据。`,
    invalid: "这段代码不是 OpenDoo 合集，或者其中的操作在这个版本里不存在。",
    importedName: (name: string) => `${name}（导入）`,
    done: (name: string, n: number) => `${name}：已添加 ${n} 个操作。`,
    importCollection: "导入合集",
    importDescription: "粘贴别人分享给你的代码。",
    codeLabel: "合集代码",
    ok: "完成",
    import: "导入",
  },
  ja: {
    imported: "インポートしたコレクション",
    share: "共有",
    shareTitle: (name: string) => `${name}を共有`,
    shareDescription: "このコードを相手に送ってください。相手はOpenDooの「マイアクション」で「コレクションをインポート」に貼り付けます。",
    copyCode: "コードをコピー",
    shareNote: (n: number) => `${n}個のアクション。コードに含まれるのはアクションの一覧だけで、あなたのデータは含まれません。`,
    invalid: "このコードはOpenDooのコレクションではないか、そのアクションがこのバージョンにありません。",
    importedName: (name: string) => `${name}（インポート）`,
    done: (name: string, n: number) => `${name}：${n}個のアクションを追加しました。`,
    importCollection: "コレクションをインポート",
    importDescription: "共有されたコードを貼り付けてください。",
    codeLabel: "コレクションのコード",
    ok: "完了",
    import: "インポート",
  },
});

/** Só o nome e as ações, em base64: nenhum dado da pessoa. */
function shareCode(name: string, actionIds: string[]) {
  const bytes = new TextEncoder().encode(JSON.stringify({ name, actions: actionIds }));
  return PREFIX + btoa(Array.from(bytes, b => String.fromCharCode(b)).join(""));
}

function parseShareCode(text: string): { name: string; actionIds: string[] } | null {
  const prefix = [PREFIX, LEGACY_PREFIX].find(p => text.includes(p));
  if (!prefix) return null;
  try {
    const raw = atob(text.slice(text.indexOf(prefix) + prefix.length).trim().split(/\s/)[0] ?? "");
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0)))) as { name?: unknown; actions?: unknown };
    const actionIds = (Array.isArray(data.actions) ? data.actions : []).map(String).filter(id => actionById.has(id));
    const name = typeof data.name === "string" && data.name.trim() ? data.name.trim().slice(0, 60) : t().imported;
    return actionIds.length ? { name, actionIds: [...new Set(actionIds)] } : null;
  } catch {
    return null;
  }
}

export function ShareCollectionButton({ name, actionIds }: { name: string; actionIds: string[] }) {
  const code = shareCode(name, actionIds);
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
    const parsed = parseShareCode(text);
    if (!parsed) return setForm({ status: "editing", text, error: s.invalid });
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
              placeholder={`${PREFIX}...`}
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
