#[macro_use]
mod i18n;
mod agent_install;
mod agents;
#[cfg(test)]
mod bindings;
mod cloud;
mod diagnostics;
mod hardware;
mod jsonrpc;
mod legacy;
mod limits;
mod local;
mod mcp;
mod opendoo_mcp;
mod places;
mod process;
mod redact;
mod runs;
mod shell;
mod tools;

use tauri::{AppHandle, Manager, Runtime, webview::PageLoadEvent};

/// O que a linha de comando pede antes de qualquer janela: um MCP embutido ou o `npx` dos agentes. Esses modos saem
/// antes do `run`, então nunca passam pela trava de instância única.
#[derive(Debug, PartialEq)]
pub enum CliMode<'a> {
    Npx(&'a [String]),
    Mcp { group: &'a str, read_only: bool, lang: Option<&'a str> },
}

pub fn cli_mode(args: &[String]) -> Option<CliMode<'_>> {
    // Antes do `--mcp`: os argumentos do pacote vêm depois e podem ter qualquer nome.
    if args.first().is_some_and(|a| a == "--npx") {
        return Some(CliMode::Npx(&args[1..]));
    }
    let at = args.iter().position(|a| a == "--mcp")?;
    Some(CliMode::Mcp {
        group: args.get(at + 1).map(String::as_str).unwrap_or_default(),
        read_only: args.iter().any(|a| a == "--read-only"),
        lang: args.iter().position(|a| a == "--lang").and_then(|i| args.get(i + 1)).map(String::as_str),
    })
}

/// `opendoo --mcp <grupo> [--read-only]`: o OpenDoo vira um servidor MCP por stdio, sem abrir janela (opendoo_mcp.rs).
pub fn serve_mcp(group: &str, read_only: bool, lang: Option<&str>) -> i32 {
    if let Some(lang) = lang {
        i18n::set(lang);
    }
    opendoo_mcp::serve(group, read_only)
}

/// `opendoo --npx -y <pacote> [args]`: como os agentes rodam um MCP de pacote no Windows, sem passar pelo `cmd /c`
/// (mcp.rs).
pub fn run_npx(args: &[String]) -> i32 {
    mcp::run_npx(args)
}

/// Abrir o OpenDoo de novo traz a janela que já está aberta para a frente.
#[cfg(desktop)]
fn focus_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// A página recarregou (F5, um erro que recarrega): quem ouvia as execuções, os logins e as instalações sumiu, então
/// elas param. Os MCPs ficam: a tela nova os encontra pelo `mcp_running`.
fn stop_everything(app: &AppHandle) {
    app.state::<agents::AgentHub>().stop_all();
    app.state::<runs::Chats>().0.cancel_all();
    app.state::<agent_install::Installs>().cancel_all();
    app.state::<cloud::CloudAi>().cancel_sign_in();
}

/// Só a própria interface abre na janela; um link de fora vai para o navegador pelo `open_link`.
fn is_app_url(url: &url::Url) -> bool {
    match (url.scheme(), url.host_str(), url.port_or_known_default()) {
        ("http" | "https", Some("tauri.localhost"), _) | ("tauri", Some("localhost"), _) => true,
        // O servidor do Vite, no desenvolvimento (`devUrl`).
        ("http", Some("127.0.0.1" | "localhost"), Some(1420)) => cfg!(debug_assertions),
        _ => false,
    }
}

fn navigation_guard<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("navigation-guard").on_navigation(|_, url| is_app_url(url)).build()
}

/// Na versão instalada, os atalhos de navegador do WebView2 (F5, Ctrl+R, Ctrl+F, Ctrl+P, F12, zoom) ficam desligados:
/// recarregar no meio de uma tarefa perderia a conversa. Copiar, colar, desfazer e selecionar continuam.
#[cfg(all(windows, not(debug_assertions)))]
fn disable_browser_keys(window: &tauri::WebviewWindow) {
    let _ = window.with_webview(|webview| unsafe {
        use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings3;
        use windows::core::Interface;
        let Ok(core) = webview.controller().CoreWebView2() else { return };
        let Ok(settings) = core.Settings() else { return };
        if let Ok(settings) = settings.cast::<ICoreWebView2Settings3>() {
            let _ = settings.SetAreBrowserAcceleratorKeysEnabled(false);
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // O updater traz o reqwest com rustls sem provedor de criptografia; sem isto, criar qualquer cliente HTTP quebra.
    let _ = rustls::crypto::ring::default_provider().install_default();
    let context = tauri::generate_context!();
    // O perfil de desenvolvimento (tauri.dev.conf.json) tem outro identificador e não mexe nos dados do Doable.
    if context.config().identifier == legacy::IDENTIFIER {
        legacy::move_data_dirs();
    }
    let builder = tauri::Builder::default();
    // A instância única vem antes de tudo: a segunda cópia só acorda a primeira e sai.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| focus_main(app)));
    builder
        .plugin(diagnostics::log_plugin())
        .plugin(navigation_guard())
        .manage(local::LocalAi::new())
        .manage(cloud::CloudAi::new())
        .manage(runs::Chats::default())
        .manage(mcp::McpHub::default())
        .manage(agents::AgentHub::default())
        .manage(agent_install::Installs::default())
        .setup(|app| {
            diagnostics::log_panics();
            cloud::init(&app.config().identifier);
            agent_install::init(app.handle());
            #[cfg(desktop)]
            {
                app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
                app.handle().plugin(tauri_plugin_process::init())?;
                app.handle().plugin(tauri_plugin_notification::init())?;
            }
            #[cfg(all(windows, not(debug_assertions)))]
            if let Some(window) = app.get_webview_window("main") {
                disable_browser_keys(&window);
            }
            log::info!("OpenDoo {} iniciado", app.package_info().version);
            Ok(())
        })
        .on_page_load(|webview, payload| {
            if payload.event() == PageLoadEvent::Started {
                stop_everything(webview.app_handle());
            }
        })
        .invoke_handler(tauri::generate_handler![
            local::local_probe,
            local::local_load,
            local::local_unload,
            local::local_download,
            local::local_download_status,
            local::local_chat,
            runs::chat_cancel,
            cloud::cloud_key_save,
            cloud::cloud_key_info,
            cloud::cloud_key_delete,
            cloud::openrouter_sign_in,
            cloud::openrouter_sign_in_cancel,
            cloud::openrouter_credits,
            cloud::cloud_models,
            cloud::cloud_chat,
            cloud::public_prices,
            hardware::system_hardware,
            i18n::set_language,
            i18n::installer_language,
            mcp::mcp_start,
            mcp::mcp_call,
            mcp::mcp_stop,
            mcp::mcp_running,
            agents::agents_scan,
            agents::sign_in::agent_status,
            agents::sign_in::agent_sign_in,
            agents::sign_in::agent_sign_in_cancel,
            agents::usage::agent_usage,
            agents::agent_run,
            agents::agent_permission,
            agents::agent_cancel,
            shell::open_link,
            tools::file_show,
            agent_install::agent_install,
            agent_install::agent_install_cancel,
            agent_install::agent_uninstall,
            diagnostics::diagnostics_report,
        ])
        .build(context)
        .expect("error while building tauri application")
        .run(|app, event| {
            // Os MCPs rodam como processos filhos: fecha todos junto com o app. Os dos agentes ficam com a execução
            // que os abriu, e o job de cada um (process.rs) os encerra quando o OpenDoo acaba.
            if let tauri::RunEvent::Exit = event {
                app.state::<mcp::McpHub>().stop_all_blocking();
            }
        });
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    /// Um comando registrado no `generate_handler!` mas fora do `COMMANDS` do build.rs ou sem `allow-` em
    /// capabilities/default.json compila, mas o app o recusa ("not allowed by ACL"): foi o que aconteceu com o
    /// `file_show`, e com o `set_language` e o `installer_language`, que o front engolia em silêncio.
    #[test]
    fn every_command_is_allowed() {
        let lib = include_str!("lib.rs");
        let start = lib.find("generate_handler![").expect("generate_handler!") + "generate_handler![".len();
        let registered: BTreeSet<&str> = lib[start..][..lib[start..].find(']').unwrap()]
            .split(',')
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|s| s.rsplit("::").next().unwrap())
            .collect();

        let build = include_str!("../build.rs");
        let start = build.find("COMMANDS: &[&str] = &[").expect("COMMANDS");
        let listed: BTreeSet<&str> = build[start..][..build[start..].find("];").unwrap()].split('"').skip(1).step_by(2).collect();

        let capabilities: serde_json::Value = serde_json::from_str(include_str!("../capabilities/default.json")).unwrap();
        let allowed: BTreeSet<String> =
            capabilities["permissions"].as_array().unwrap().iter().filter_map(|p| p.as_str()?.strip_prefix("allow-")).map(|p| p.replace('-', "_")).collect();
        let allowed: BTreeSet<&str> = allowed.iter().map(String::as_str).collect();

        assert!(registered.len() > 30, "{registered:?}");
        for (name, other) in [("COMMANDS (build.rs)", &listed), ("allow-* (capabilities/default.json)", &allowed)] {
            let missing: Vec<_> = registered.difference(other).collect();
            let extra: Vec<_> = other.difference(&registered).collect();
            assert!(missing.is_empty() && extra.is_empty(), "{name}: faltam {missing:?}, sobram {extra:?}");
        }

        // E todo `invoke("x")` do front chama um comando registrado: um nome errado só falharia na hora, em silêncio.
        let src = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../src");
        let mut invoked = BTreeSet::new();
        for file in ts_files(&src) {
            let text = std::fs::read_to_string(&file).unwrap();
            invoked.extend(invoked_commands(&text).into_iter().map(|name| (name, file.display().to_string())));
        }
        assert!(invoked.len() > 30, "{invoked:?}");
        let unknown: Vec<_> = invoked.iter().filter(|(name, _)| !registered.contains(name.as_str())).collect();
        assert!(unknown.is_empty(), "invoke de comandos que não existem: {unknown:?}");
    }

    fn ts_files(dir: &std::path::Path) -> Vec<std::path::PathBuf> {
        let mut out = Vec::new();
        for entry in std::fs::read_dir(dir).unwrap().flatten() {
            let path = entry.path();
            if path.is_dir() {
                out.extend(ts_files(&path));
            } else if path.extension().is_some_and(|e| e == "ts" || e == "tsx") {
                out.push(path);
            }
        }
        out
    }

    /// Os nomes em `invoke("x"` e `invoke<Tipo<Outro>>("x"`.
    fn invoked_commands(text: &str) -> Vec<String> {
        let mut names = Vec::new();
        for (at, _) in text.match_indices("invoke") {
            if text[..at].ends_with(|c: char| c.is_ascii_alphanumeric() || c == '_' || c == '.') {
                continue;
            }
            let mut rest = &text[at + "invoke".len()..];
            if rest.starts_with('<') {
                let mut depth = 0;
                let Some(end) = rest.char_indices().find_map(|(i, c)| {
                    match c {
                        '<' => depth += 1,
                        '>' => depth -= 1,
                        _ => {}
                    }
                    (depth == 0).then_some(i)
                }) else {
                    continue;
                };
                rest = &rest[end + 1..];
            }
            let Some(rest) = rest.strip_prefix('(') else { continue };
            let rest = rest.trim_start();
            let Some(quote) = rest.chars().next().filter(|c| matches!(c, '"' | '\'' | '`')) else { continue };
            if let Some(name) = rest[1..].split(quote).next() {
                names.push(name.to_owned());
            }
        }
        names
    }

    #[test]
    fn finds_invoked_commands() {
        let text = r#"invoke<Map<string, number>>("a", {}); void invoke("b"); invoke<void>( 'c' ); x.invoke("nao"); reinvoke("nao"); invoke(name)"#;
        assert_eq!(invoked_commands(text), ["a", "b", "c"]);
    }

    /// Os modos de linha de comando saem antes do `run`: um agente que abre `OpenDoo.exe --mcp` não esbarra na
    /// instância única nem abre janela.
    #[test]
    fn command_line_modes_skip_the_window() {
        let args = |list: &[&str]| list.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(super::cli_mode(&args(&[])), None);
        assert_eq!(super::cli_mode(&args(&["--minimized"])), None);
        let npx = args(&["--npx", "-y", "pacote", "--mcp"]);
        assert_eq!(super::cli_mode(&npx), Some(super::CliMode::Npx(&npx[1..])));
        let mcp = args(&["--mcp", "pc", "--read-only", "--lang", "es"]);
        assert_eq!(super::cli_mode(&mcp), Some(super::CliMode::Mcp { group: "pc", read_only: true, lang: Some("es") }));
    }

    #[test]
    fn only_the_app_opens_in_the_window() {
        let ok = |u: &str| super::is_app_url(&url::Url::parse(u).unwrap());
        assert!(ok("http://tauri.localhost/") && ok("http://tauri.localhost/index.html#/x") && ok("tauri://localhost/"));
        assert_eq!(ok("http://127.0.0.1:1420/"), cfg!(debug_assertions));
        assert!(!ok("https://example.com/") && !ok("http://tauri.localhost.evil.com/") && !ok("http://127.0.0.1:8080/") && !ok("file:///C:/x.html"));
    }
}
