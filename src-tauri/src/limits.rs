//! Os tetos de tamanho do que entra pelos processos filhos e do que vai ao webview. Um programa que escreve uma linha
//! sem fim (ou um MCP que devolve um disco inteiro) não pode levar o OpenDoo a reservar memória até cair. Os números
//! vão também para o TS em `src/bindings/limits.json` (bindings.rs).

#[cfg(test)]
use serde::Serialize;
use serde_json::{Value, json};

/// A maior linha lida do stdout/stderr de um agente ou MCP. Uma linha maior é cortada com `LINE_CUT_MARK` e o resto,
/// até o `\n`, descartado. Folgada: um resultado de MCP de 1 MB vira mais que isso de JSON escapado dentro da linha do
/// agente.
pub const MAX_STDIO_LINE: usize = 8 * 1024 * 1024;

/// O que fica no fim de uma linha cortada. Um JSON cortado não é lido; um texto cortado mostra que faltou o resto.
pub const LINE_CUT_MARK: &str = "…";

/// O maior resultado de MCP que um agente repassa à tela (para desenhar os blocos). Um `pc_disk` de um disco inteiro
/// passa de 100 KB; mais que isto não vira bloco.
pub const MAX_MCP_OUTPUT: usize = 1_000_000;

/// O maior resultado de uma ferramenta (`mcp_call`) entregue ao webview, medido no JSON.
pub const MAX_TOOL_RESULT: usize = 4 * 1024 * 1024;

/// Os números para o TS (`src/bindings/limits.json`, exportado pelos testes).
#[cfg(test)]
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Limits {
    pub max_stdio_line: usize,
    pub max_mcp_output: usize,
    pub max_tool_result: usize,
}

#[cfg(test)]
pub const LIMITS: Limits = Limits { max_stdio_line: MAX_STDIO_LINE, max_mcp_output: MAX_MCP_OUTPUT, max_tool_result: MAX_TOOL_RESULT };

/// O resultado de uma ferramenta, ou um erro da ferramenta no lugar dele quando passa de `MAX_TOOL_RESULT`.
pub fn cap_tool_result(result: Value) -> Value {
    let size = serde_json::to_string(&result).map(|s| s.len()).unwrap_or(0);
    if size <= MAX_TOOL_RESULT {
        return result;
    }
    let mb = MAX_TOOL_RESULT / (1024 * 1024);
    let text = tr!(
        format!("The tool's result was too large ({} MB, the limit is {mb} MB). Ask for something narrower.", size / (1024 * 1024)),
        format!("O resultado da ferramenta ficou grande demais ({} MB, o limite é {mb} MB). Peça algo mais restrito.", size / (1024 * 1024)),
        format!("El resultado de la herramienta fue demasiado grande ({} MB, el límite es {mb} MB). Pide algo más acotado.", size / (1024 * 1024))
    );
    json!({ "content": [{ "type": "text", "text": text }], "isError": true })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn big_results_become_errors() {
        let small = json!({ "content": [{ "type": "text", "text": "oi" }] });
        assert_eq!(cap_tool_result(small.clone()), small);
        let big = json!({ "content": [{ "type": "text", "text": "x".repeat(MAX_TOOL_RESULT + 1) }] });
        let capped = cap_tool_result(big);
        assert_eq!(capped["isError"], true);
        assert!(capped["content"][0]["text"].as_str().unwrap().len() < 300);
    }

    #[test]
    fn a_line_holds_a_whole_mcp_result() {
        const { assert!(MAX_STDIO_LINE > 4 * MAX_MCP_OUTPUT) };
    }
}
