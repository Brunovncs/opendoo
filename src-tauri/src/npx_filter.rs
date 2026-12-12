//! Entre um agente e um MCP do npm, antes de a pessoa aprovar uma mudança: o agente só vê e só chama as ferramentas
//! de leitura do pacote (`NpmPackage::read_only`). O ACP não diz qual ferramenta pede permissão, então a trava fica aqui.

use std::{
    collections::HashSet,
    io::{BufRead, BufReader, Write},
    process::Command,
    sync::{Arc, Mutex},
};

use serde_json::{Value, json};

use crate::process;

#[derive(Debug, PartialEq)]
enum Request {
    Forward(String),
    Answer(String),
}

/// Um `tools/call` fora da lista volta como erro sem chegar ao pacote; um lote JSON-RPC nunca passa.
fn request(line: &str, allowed: &[&str], listing: &mut HashSet<String>) -> Request {
    let Ok(message) = serde_json::from_str::<Value>(line) else { return Request::Forward(line.to_owned()) };
    if message.is_array() {
        return Request::Answer(error(&Value::Null, -32600, "Lotes JSON-RPC não são aceitos."));
    }
    match message["method"].as_str() {
        Some("tools/call") => {
            let name = message["params"]["name"].as_str().unwrap_or_default();
            if allowed.contains(&name) {
                Request::Forward(line.to_owned())
            } else {
                Request::Answer(error(&message["id"], -32602, &format!("Ferramenta indisponível antes da confirmação no OpenDoo: {name}")))
            }
        }
        Some("tools/list") => {
            listing.insert(message["id"].to_string());
            Request::Forward(line.to_owned())
        }
        _ => Request::Forward(line.to_owned()),
    }
}

fn response(line: &str, allowed: &[&str], listing: &mut HashSet<String>) -> String {
    let Ok(mut message) = serde_json::from_str::<Value>(line) else { return line.to_owned() };
    if message.get("method").is_some() || !listing.remove(&message["id"].to_string()) {
        return line.to_owned();
    }
    if let Some(tools) = message.pointer_mut("/result/tools").and_then(Value::as_array_mut) {
        tools.retain(|t| t["name"].as_str().is_some_and(|name| allowed.contains(&name)));
    }
    message.to_string()
}

fn error(id: &Value, code: i64, message: &str) -> String {
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } }).to_string()
}

fn send(out: &Mutex<std::io::Stdout>, line: &str) -> bool {
    let Ok(mut out) = out.lock() else { return false };
    writeln!(out, "{line}").and_then(|()| out.flush()).is_ok()
}

pub fn run(cmd: Command, allowed: &'static [&'static str]) -> std::io::Result<i32> {
    let mut piped = process::spawn_piped(cmd)?;
    let child = &mut piped.child;
    let (Some(mut to_server), Some(from_server)) = (child.stdin.take(), child.stdout.take()) else {
        let _ = child.kill();
        return Ok(1);
    };
    let out = Arc::new(Mutex::new(std::io::stdout()));
    let listing = Arc::new(Mutex::new(HashSet::new()));

    let replies = {
        let (out, listing) = (out.clone(), listing.clone());
        std::thread::spawn(move || {
            for line in BufReader::new(from_server).lines() {
                let Ok(line) = line else { break };
                let line = match listing.lock() {
                    Ok(mut listing) => response(&line, allowed, &mut listing),
                    Err(_) => break,
                };
                if !send(&out, &line) {
                    break;
                }
            }
        })
    };

    for line in std::io::stdin().lock().lines() {
        let Ok(line) = line else { break };
        let decided = match listing.lock() {
            Ok(mut listing) => request(&line, allowed, &mut listing),
            Err(_) => break,
        };
        let ok = match decided {
            Request::Forward(line) => writeln!(to_server, "{line}").and_then(|()| to_server.flush()).is_ok(),
            Request::Answer(reply) => send(&out, &reply),
        };
        if !ok {
            break;
        }
    }
    drop(to_server);
    let code = child.wait()?.code().unwrap_or(1);
    let _ = replies.join();
    Ok(code)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ALLOWED: &[&str] = &["ler"];

    #[test]
    fn only_listed_tools_are_called() {
        let mut listing = HashSet::new();
        let ok = r#"{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"ler","arguments":{}}}"#;
        assert_eq!(request(ok, ALLOWED, &mut listing), Request::Forward(ok.to_owned()));

        let write = r#"{"jsonrpc":"2.0","id":"a","method":"tools/call","params":{"name":"apagar","arguments":{}}}"#;
        let Request::Answer(reply) = request(write, ALLOWED, &mut listing) else { panic!("chegou ao pacote") };
        let reply: Value = serde_json::from_str(&reply).unwrap();
        assert_eq!(reply["id"], "a");
        assert_eq!(reply["error"]["code"], -32602);

        let batch = format!("[{write}]");
        assert!(matches!(request(&batch, ALLOWED, &mut listing), Request::Answer(_)), "um lote esconderia o tools/call");
        let other = r#"{"jsonrpc":"2.0","id":2,"method":"initialize","params":{}}"#;
        assert_eq!(request(other, ALLOWED, &mut listing), Request::Forward(other.to_owned()));
        assert!(listing.is_empty());
    }

    #[test]
    fn the_list_shows_only_reads() {
        let mut listing = HashSet::new();
        request(r#"{"jsonrpc":"2.0","id":7,"method":"tools/list"}"#, ALLOWED, &mut listing);
        let answer = r#"{"jsonrpc":"2.0","id":7,"result":{"tools":[{"name":"ler"},{"name":"apagar"}]}}"#;
        let filtered: Value = serde_json::from_str(&response(answer, ALLOWED, &mut listing)).unwrap();
        assert_eq!(filtered["result"]["tools"], json!([{ "name": "ler" }]));
        assert!(listing.is_empty());

        let unrelated = r#"{"jsonrpc":"2.0","id":8,"result":{"tools":[{"name":"apagar"}]}}"#;
        assert_eq!(response(unrelated, ALLOWED, &mut listing), unrelated, "só a resposta de um tools/list");
        let from_server = r#"{"jsonrpc":"2.0","id":7,"method":"roots/list"}"#;
        assert_eq!(response(from_server, ALLOWED, &mut listing), from_server);
    }

    #[test]
    fn nothing_writes_when_nothing_is_read_only() {
        let mut listing = HashSet::new();
        let fetch = r#"{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"fetch_readable","arguments":{"url":"https://x"}}}"#;
        assert!(matches!(request(fetch, &[], &mut listing), Request::Answer(_)));
    }
}
