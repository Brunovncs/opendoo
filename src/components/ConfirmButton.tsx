import { ConfirmMorph, type ConfirmMorphProps } from "@/components/arc/confirm-morph/confirm-morph";
import { texts } from "@/i18n";

const t = texts({
  en: { cancel: "Cancel", pending: "One moment", error: "That didn't work", retry: "Try again", undo: "Undo", undoing: "Undoing" },
  "pt-BR": { cancel: "Cancelar", pending: "Um momento", error: "Não deu certo", retry: "Tentar de novo", undo: "Desfazer", undoing: "Desfazendo" },
  es: { cancel: "Cancelar", pending: "Un momento", error: "No funcionó", retry: "Intentar de nuevo", undo: "Deshacer", undoing: "Deshaciendo" },
  fr: { cancel: "Annuler", pending: "Un instant", error: "Ça n'a pas marché", retry: "Réessayer", undo: "Annuler", undoing: "Annulation" },
  "zh-CN": { cancel: "取消", pending: "请稍候", error: "没有成功", retry: "重试", undo: "撤销", undoing: "正在撤销" },
  ja: { cancel: "キャンセル", pending: "少々お待ちください", error: "うまくいきませんでした", retry: "もう一度", undo: "元に戻す", undoing: "元に戻しています" },
});

/** Os textos padrão do ConfirmMorph do Arc são fixos em inglês. */
export function ConfirmButton(props: ConfirmMorphProps) {
  const s = t();
  return <ConfirmMorph cancelLabel={s.cancel} pendingLabel={s.pending} errorLabel={s.error} retryLabel={s.retry} undoLabel={s.undo} undoingLabel={s.undoing} {...props} />;
}
