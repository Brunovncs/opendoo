import { setLang } from "@/i18n";

// Testes herméticos: o mesmo resultado em qualquer máquina e na CI. Fuso e idioma fixos, e nenhuma chave de quem roda
// chega a um teste. O tsconfig do app não carrega os tipos do Node, daí o `process` tipado à mão.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;
if (env) {
  for (const name of Object.keys(env)) {
    if (/(_API_KEY|_TOKEN|_SECRET|_PASSWORD|_PRIVATE_KEY)$/.test(name) || /^(ANTHROPIC|OPENAI|OPENROUTER|GEMINI|GOOGLE)_/.test(name)) {
      delete env[name];
    }
  }
  env.TZ = "UTC";
  env.LANG = "C.UTF-8";
  env.LC_ALL = "C.UTF-8";
}

// Os testes conferem os textos em português, a língua em que o catálogo é escrito. Os outros idiomas têm testes
// próprios (i18n.test.ts), que trocam o idioma e voltam.
setLang("pt-BR");
