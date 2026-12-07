// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Os MCPs embutidos: quem abre o OpenDoo assim (o próprio app ou um agente) liga os pipes, então o stdio funciona
    // mesmo sem console.
    let args: Vec<String> = std::env::args().skip(1).collect();
    match app_lib::cli_mode(&args) {
        Some(app_lib::CliMode::Npx(rest)) => std::process::exit(app_lib::run_npx(rest)),
        Some(app_lib::CliMode::Mcp { group, read_only, lang }) => std::process::exit(app_lib::serve_mcp(group, read_only, lang)),
        None => app_lib::run(),
    }
}
