import { texts } from "@/i18n";
import type { LocalRuntimeId } from "./connections";

const t = texts({
  en: {
    lmstudioRequires: "LM Studio with the local server turned on.",
    lmstudioHow: "OpenDoo talks to the LM Studio server on this computer. You can download, load and unload models right from here.",
    lmstudioStart: "Open LM Studio and turn on the server in the Developer tab, or run lms server start.",
    ollamaRequires: "Ollama installed, with a model downloaded.",
    ollamaHow: "OpenDoo uses the Ollama API on this computer. Models are downloaded by Ollama itself (ollama pull).",
    ollamaStart: "Install Ollama and download a model with ollama pull qwen3.5:9b.",
    qwen36Why: "The best with tools. Got them all right in OpenDoo's test.",
    gemma26Why: "Fast and the best at Portuguese.",
    gptOssWhy: "Fast, but weaker at Portuguese.",
    qwen35Why: "Fits on 8 GB cards.",
    gemma12Why: "Fits on 8 GB cards, good at Portuguese.",
    fitsGpu: "Fits on the graphics card",
    usesRam: "Uses RAM too, slower",
    tooHeavy: "Too heavy for this PC",
    context8: "8K",
    context16: "16K",
    context32: "32K",
    context64: "64K",
    precise: "Precise",
    balanced: "Balanced",
    loose: "Loose",
  },
  "pt-BR": {
    lmstudioRequires: "LM Studio com o servidor local ligado.",
    lmstudioHow: "O OpenDoo fala com o servidor do LM Studio neste computador. Dá para baixar, carregar e descarregar modelos daqui mesmo.",
    lmstudioStart: "Abra o LM Studio e ligue o servidor na aba Developer, ou rode lms server start.",
    ollamaRequires: "Ollama instalado, com um modelo baixado.",
    ollamaHow: "O OpenDoo usa a API do Ollama neste computador. Os modelos são baixados pelo próprio Ollama (ollama pull).",
    ollamaStart: "Instale o Ollama e baixe um modelo com ollama pull qwen3.5:9b.",
    qwen36Why: "O melhor em ferramentas. Acertou todas no teste do OpenDoo.",
    gemma26Why: "Rápido e o melhor em português.",
    gptOssWhy: "Rápido, mas mais fraco em português.",
    qwen35Why: "Cabe em placas de 8 GB.",
    gemma12Why: "Cabe em placas de 8 GB, bom em português.",
    fitsGpu: "Cabe na placa de vídeo",
    usesRam: "Usa a RAM também, mais lento",
    tooHeavy: "Pesado demais para este PC",
    context8: "8 mil",
    context16: "16 mil",
    context32: "32 mil",
    context64: "64 mil",
    precise: "Precisa",
    balanced: "Equilibrada",
    loose: "Solta",
  },
  es: {
    lmstudioRequires: "LM Studio con el servidor local encendido.",
    lmstudioHow: "OpenDoo habla con el servidor de LM Studio en esta computadora. Puedes descargar, cargar y descargar de memoria modelos desde aquí mismo.",
    lmstudioStart: "Abre LM Studio y enciende el servidor en la pestaña Developer, o ejecuta lms server start.",
    ollamaRequires: "Ollama instalado, con un modelo descargado.",
    ollamaHow: "OpenDoo usa la API de Ollama en esta computadora. Los modelos los descarga el propio Ollama (ollama pull).",
    ollamaStart: "Instala Ollama y descarga un modelo con ollama pull qwen3.5:9b.",
    qwen36Why: "El mejor con herramientas. Acertó todas en la prueba de OpenDoo.",
    gemma26Why: "Rápido y el mejor en portugués.",
    gptOssWhy: "Rápido, pero más flojo en portugués.",
    qwen35Why: "Cabe en tarjetas de 8 GB.",
    gemma12Why: "Cabe en tarjetas de 8 GB, bueno en portugués.",
    fitsGpu: "Cabe en la tarjeta de video",
    usesRam: "Usa también la RAM, más lento",
    tooHeavy: "Demasiado pesado para esta PC",
    context8: "8 mil",
    context16: "16 mil",
    context32: "32 mil",
    context64: "64 mil",
    precise: "Precisa",
    balanced: "Equilibrada",
    loose: "Suelta",
  },
  fr: {
    lmstudioRequires: "LM Studio avec le serveur local activé.",
    lmstudioHow: "OpenDoo parle au serveur de LM Studio sur cet ordinateur. Vous pouvez télécharger, charger et décharger des modèles directement d'ici.",
    lmstudioStart: "Ouvrez LM Studio et activez le serveur dans l'onglet Developer, ou lancez lms server start.",
    ollamaRequires: "Ollama installé, avec un modèle téléchargé.",
    ollamaHow: "OpenDoo utilise l'API d'Ollama sur cet ordinateur. Les modèles sont téléchargés par Ollama lui-même (ollama pull).",
    ollamaStart: "Installez Ollama et téléchargez un modèle avec ollama pull qwen3.5:9b.",
    qwen36Why: "Le meilleur avec les outils. Il a tout réussi au test d'OpenDoo.",
    gemma26Why: "Rapide et le meilleur en portugais.",
    gptOssWhy: "Rapide, mais moins bon en portugais.",
    qwen35Why: "Tient sur les cartes de 8 Go.",
    gemma12Why: "Tient sur les cartes de 8 Go, bon en portugais.",
    fitsGpu: "Tient sur la carte graphique",
    usesRam: "Utilise aussi la RAM, plus lent",
    tooHeavy: "Trop lourd pour ce PC",
    context8: "8K",
    context16: "16K",
    context32: "32K",
    context64: "64K",
    precise: "Précise",
    balanced: "Équilibrée",
    loose: "Libre",
  },
  "zh-CN": {
    lmstudioRequires: "LM Studio，并已打开本地服务器。",
    lmstudioHow: "OpenDoo 与这台电脑上的 LM Studio 服务器通信。你可以直接在这里下载、加载和卸载模型。",
    lmstudioStart: "打开 LM Studio，在 Developer 标签页里打开服务器，或者运行 lms server start。",
    ollamaRequires: "已安装 Ollama，并下载了一个模型。",
    ollamaHow: "OpenDoo 使用这台电脑上的 Ollama API。模型由 Ollama 自己下载（ollama pull）。",
    ollamaStart: "安装 Ollama，然后用 ollama pull qwen3.5:9b 下载一个模型。",
    qwen36Why: "用工具最好。在 OpenDoo 的测试中全部正确。",
    gemma26Why: "速度快，葡萄牙语最好。",
    gptOssWhy: "速度快，但葡萄牙语较弱。",
    qwen35Why: "8 GB 显卡就能装下。",
    gemma12Why: "8 GB 显卡就能装下，葡萄牙语不错。",
    fitsGpu: "显卡装得下",
    usesRam: "也会用内存，较慢",
    tooHeavy: "这台电脑带不动",
    context8: "8K",
    context16: "16K",
    context32: "32K",
    context64: "64K",
    precise: "精确",
    balanced: "均衡",
    loose: "自由",
  },
  ja: {
    lmstudioRequires: "ローカルサーバーをオンにしたLM Studio。",
    lmstudioHow: "OpenDooはこのPCのLM Studioサーバーと通信します。モデルのダウンロード、読み込み、解放はここから直接できます。",
    lmstudioStart: "LM Studioを開いてDeveloperタブでサーバーをオンにするか、lms server startを実行してください。",
    ollamaRequires: "Ollamaがインストールされ、モデルがダウンロード済みであること。",
    ollamaHow: "OpenDooはこのPCのOllama APIを使います。モデルはOllama自身がダウンロードします（ollama pull）。",
    ollamaStart: "Ollamaをインストールし、ollama pull qwen3.5:9bでモデルをダウンロードしてください。",
    qwen36Why: "ツールの扱いが一番。OpenDooのテストで全問正解。",
    gemma26Why: "速くて、ポルトガル語が一番得意。",
    gptOssWhy: "速いが、ポルトガル語は弱め。",
    qwen35Why: "8 GBのカードに収まります。",
    gemma12Why: "8 GBのカードに収まり、ポルトガル語も得意。",
    fitsGpu: "グラフィックカードに収まる",
    usesRam: "RAMも使うため遅め",
    tooHeavy: "このPCには重すぎます",
    context8: "8K",
    context16: "16K",
    context32: "32K",
    context64: "64K",
    precise: "正確",
    balanced: "バランス",
    loose: "自由",
  },
});

type Key = keyof ReturnType<typeof t>;

const option = (value: string, key: Key) => ({
  value,
  get label() {
    return t()[key];
  },
});

export interface LocalRuntime {
  id: LocalRuntimeId;
  name: string;
  defaultUrl: string;
  requires: string;
  how: string;
  start: string;
}

export const localRuntimes: [LocalRuntime, ...LocalRuntime[]] = [
  {
    id: "lmstudio",
    name: "LM Studio",
    defaultUrl: "http://127.0.0.1:1234",
    get requires() {
      return t().lmstudioRequires;
    },
    get how() {
      return t().lmstudioHow;
    },
    get start() {
      return t().lmstudioStart;
    },
  },
  {
    id: "ollama",
    name: "Ollama",
    defaultUrl: "http://127.0.0.1:11434",
    get requires() {
      return t().ollamaRequires;
    },
    get how() {
      return t().ollamaHow;
    },
    get start() {
      return t().ollamaStart;
    },
  },
];

export const localById = new Map(localRuntimes.map(r => [r.id, r]));

export interface RecommendedModel {
  download: string;
  match: string;
  name: string;
  sizeGb: number;
  why: string;
}

/** Do mais forte ao mais leve. Pesquisa de 08/11/2026. */
export const recommendedModels: RecommendedModel[] = [
  { download: "qwen/qwen3.6-35b-a3b", match: "qwen3.6-35b-a3b", name: "Qwen3.6 35B A3B", sizeGb: 20.4, get why() { return t().qwen36Why; } },
  { download: "google/gemma-4-26b-a4b-qat", match: "gemma-4-26b-a4b", name: "Gemma 4 26B A4B QAT", sizeGb: 15.6, get why() { return t().gemma26Why; } },
  { download: "openai/gpt-oss-20b", match: "gpt-oss-20b", name: "gpt-oss 20B", sizeGb: 12, get why() { return t().gptOssWhy; } },
  { download: "qwen/qwen3.5-9b", match: "qwen3.5-9b", name: "Qwen3.5 9B", sizeGb: 7, get why() { return t().qwen35Why; } },
  { download: "google/gemma-4-12b-qat", match: "gemma-4-12b", name: "Gemma 4 12B QAT", sizeGb: 7.4, get why() { return t().gemma12Why; } },
];

export type Fit = { tone: "success" | "warning" | "danger"; label: string };

const GB = 1024 ** 3;

export function fitFor(sizeBytes: number, vramBytes: number, ramBytes: number): Fit {
  const needs = sizeBytes + 1.5 * GB;
  if (vramBytes > 0 && needs <= vramBytes * 0.95) return { tone: "success", label: t().fitsGpu };
  if (needs <= vramBytes + ramBytes * 0.6) return { tone: "warning", label: t().usesRam };
  return { tone: "danger", label: t().tooHeavy };
}

export const contextOptions = [option("8192", "context8"), option("16384", "context16"), option("32768", "context32"), option("65536", "context64")];

export const temperatureOptions = [option("0.2", "precise"), option("0.6", "balanced"), option("1", "loose")];

export const turnOptions = [
  { value: "6", label: "6" },
  { value: "10", label: "10" },
  { value: "16", label: "16" },
];
