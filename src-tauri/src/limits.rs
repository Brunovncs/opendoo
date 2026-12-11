#[cfg(test)]
use serde::Serialize;
use serde_json::{Value, json};

/// Folgada: 1 MB de resultado de MCP vira mais que isso de JSON escapado na linha do agente.
pub const MAX_STDIO_LINE: usize = 8 * 1024 * 1024;

pub const LINE_CUT_MARK: &str = "…";

pub const MAX_MCP_OUTPUT: usize = 1_000_000;

pub const MAX_TOOL_RESULT: usize = 4 * 1024 * 1024;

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

pub fn cap_tool_result(result: Value) -> Value {
    let size = serde_json::to_string(&result).map(|s| s.len()).unwrap_or(0);
    if size <= MAX_TOOL_RESULT {
        return result;
    }
    let mb = MAX_TOOL_RESULT / (1024 * 1024);
    let text = tr!(
        format!("The tool's result was too large ({} MB, the limit is {mb} MB). Ask for something narrower.", size / (1024 * 1024)),
        format!("O resultado da ferramenta ficou grande demais ({} MB, o limite é {mb} MB). Peça algo mais restrito.", size / (1024 * 1024)),
        format!("El resultado de la herramienta fue demasiado grande ({} MB, el límite es {mb} MB). Pide algo más acotado.", size / (1024 * 1024)),
        format!("Le résultat de l'outil était trop volumineux ({} Mo, la limite est de {mb} Mo). Demandez quelque chose de plus précis.", size / (1024 * 1024)),
        format!("工具的结果太大（{} MB，上限是 {mb} MB）。请提出范围更小的请求。", size / (1024 * 1024)),
        format!("ツールの結果が大きすぎます（{} MB、上限は {mb} MB）。もっと絞り込んで依頼してください。", size / (1024 * 1024))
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
