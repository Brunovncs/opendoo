import { describe, expect, it } from "vitest";
import { matchesApproved, matchesApprovedUrls, readOnlyAgain, scopedGrant } from "@/agent/agentRunner";
import { approvalFor } from "@/agent/tools";

const ask = (kind: "move" | "delete" | "edit" | "execute" | "fetch", title: string, detail: string | null = null) => ({ type: "permission" as const, request: 1, kind, title, detail });

describe("matchesApproved", () => {
  const approved = ["Mover a foto: `C:\\Users\\ana\\Downloads\\a.jpg` para `C:\\Users\\ana\\Pictures\\Imagens`"];

  it("libera o mesmo tipo de mudança nos caminhos escritos entre crases", () => {
    expect(matchesApproved(approved, ask("move", "Move C:\\Users\\ana\\Downloads\\a.jpg to C:\\Users\\ana\\Pictures\\Imagens"))).toBe(true);
    expect(matchesApproved(approved, ask("move", "Move C:\\Users\\ana\\Downloads\\a.jpg to C:\\Users\\ana\\Pictures\\Imagens\\a.jpg"))).toBe(true);
  });

  it("pergunta para outro arquivo, outro tipo de mudança, pasta inteira ou destino fora do item", () => {
    expect(matchesApproved(approved, ask("move", "Move C:\\Users\\ana\\Downloads\\b.jpg to C:\\Users\\ana\\Pictures\\Imagens"))).toBe(false);
    expect(matchesApproved(approved, ask("delete", "Delete C:\\Users\\ana\\Downloads\\a.jpg"))).toBe(false);
    expect(matchesApproved(approved, ask("move", "Move C:\\Users\\ana\\Downloads to C:\\Users\\ana\\Pictures\\Imagens"))).toBe(false);
    expect(matchesApproved(approved, ask("move", "Move C:\\Users\\ana\\Downloads\\a.jpg to C:\\Users\\ana\\Imagens"))).toBe(false);
  });

  it("um nome solto ou um caminho fora das crases não libera nada", () => {
    expect(matchesApproved(["Mover C:\\Users\\ana\\Downloads\\a.jpg para Imagens"], ask("move", "Move C:\\Users\\ana\\Downloads\\a.jpg to C:\\Users\\ana\\Pictures\\Imagens"))).toBe(false);
    expect(matchesApproved(["Mover `a.jpg` para `Imagens`"], ask("move", "Move C:\\Users\\ana\\Downloads\\a.jpg to C:\\Users\\ana\\Pictures\\Imagens"))).toBe(false);
  });

  it("o verbo conta só fora das crases", () => {
    expect(matchesApproved(["Arrumar: `C:\\Users\\ana\\remover\\a.jpg`"], ask("delete", "Delete C:\\Users\\ana\\remover\\a.jpg"))).toBe(false);
  });

  it("nunca libera curinga, comando encadeado ou pedido sem caminho", () => {
    expect(matchesApproved(approved, ask("execute", "Move-Item", "Move-Item C:\\Users\\ana\\Downloads\\*.jpg C:\\Users\\ana\\Imagens"))).toBe(false);
    expect(matchesApproved(approved, ask("execute", "Move-Item", "Move-Item a.jpg Imagens; Remove-Item C:\\tmp"))).toBe(false);
    expect(matchesApproved(approved, ask("fetch", "https://exemplo.com"))).toBe(false);
    expect(matchesApproved([], ask("move", "Move a.jpg to Imagens"))).toBe(false);
  });
});

describe("approvalFor", () => {
  it("mostra cada origem e avisa quando é uma pasta inteira", () => {
    const card = approvalFor("files_copy", { arquivos: ["C:\\Users\\ana\\Fotos", "C:\\Users\\ana\\nota.txt"], destino: "E:\\Backup" }, "opendoo-files");
    expect(card?.title).toBe("Copiar 2 itens para Backup");
    expect(card?.detail).toContain("Destino: E:\\Backup.");
    expect(card?.detail).toContain("pasta inteira");
    expect(card?.items?.map(i => i.label)).toEqual(["Pasta Fotos", "nota.txt"]);
    expect(card?.same?.key).toBe("mcp:opendoo-files:files_copy");
  });

  it("descreve o lembrete com data, hora e repetição", () => {
    const card = approvalFor("calendar_reminder", { titulo: "IPVA", data: "2027-01-15", hora: "09:00", repetir: "anual" });
    expect(card?.items).toEqual([{ label: "IPVA", meta: "2027-01-15 às 09:00, todo ano" }]);
  });
});

describe("a permissão de um agente vale só para o turno aprovado", () => {
  it("o turno seguinte volta a só leitura, e uma conversa salva antiga também", () => {
    expect(readOnlyAgain({ id: "codex", session: "s", grant: ["mcp__agenticdisk__pc_apply"], elevated: true })).toEqual({ id: "codex", session: "s" });
  });

  it("nunca Bash, PowerShell, Write ou Edit inteiros: só o comando ou o arquivo exato", () => {
    expect(scopedGrant({ tool: "Bash", detail: "x" })).toBeNull();
    expect(scopedGrant({ tool: "PowerShell", detail: "x" })).toBeNull();
    expect(scopedGrant({ tool: "Write", detail: "x" })).toBeNull();
    expect(scopedGrant({ tool: "WebFetch", detail: "x", target: "https://x" })).toBeNull();
    expect(scopedGrant({ tool: "PowerShell", detail: "x", target: "Remove-Item C:/x.zip" })).toBe("PowerShell(Remove-Item C:/x.zip)");
    expect(scopedGrant({ tool: "Write", detail: "x", target: "C:\\Users\\Ana\\nota.txt" })).toBe("Edit(//c/Users/Ana/nota.txt)");
    expect(scopedGrant({ tool: "mcp__agenticdisk__pc_apply", detail: "x" })).toBe("mcp__agenticdisk__pc_apply");
  });
});

describe("matchesApprovedUrls", () => {
  const approved = ["Abrir a página: `https://www.gov.br/receita`"];

  it("libera só o endereço inteiro que a pessoa viu entre crases", () => {
    expect(matchesApprovedUrls(approved, ask("fetch", "Lendo a página", "https://www.gov.br/receita"))).toBe(true);
    expect(matchesApprovedUrls(approved, ask("fetch", "Lendo a página", "https://www.gov.br/receita?d=segredo"))).toBe(false);
    expect(matchesApprovedUrls(approved, ask("fetch", "Lendo a página", "https://outro.com"))).toBe(false);
    expect(matchesApprovedUrls(["Abrir https://www.gov.br/receita"], ask("fetch", "x", "https://www.gov.br/receita"))).toBe(false);
    expect(matchesApprovedUrls(approved, ask("fetch", "Lendo a página"))).toBe(false);
  });
});

describe("approvalFor fetch", () => {
  it("mostra o endereço inteiro e não oferece o mesmo de novo", () => {
    const card = approvalFor("web_read", { url: "https://x.com/?q=1" }, "web-fetch");
    expect(card?.items).toEqual([{ label: "https://x.com/?q=1" }]);
    expect(card?.same).toBeUndefined();
  });
});
