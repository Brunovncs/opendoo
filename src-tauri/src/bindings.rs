use std::{collections::BTreeMap, path::PathBuf};

use ts_rs::{Config, TS};

use crate::{agent_install, agents, cloud, elevate, hardware, limits, local, mcp, opendoo_mcp, runs, usage};

fn out_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../src/bindings")
}

#[test]
fn export_types() {
    // u64 vira `number`: tamanhos, tokens e ms cabem com folga no número do JS.
    let cfg = Config::new().with_out_dir(out_dir()).with_large_int("number");
    let exports = [
        agents::AgentEvent::export_all,
        agents::sign_in::SignInEvent::export_all,
        agents::RunRequest::export_all,
        agents::RunOutcome::export_all,
        agents::Found::export_all,
        agents::sign_in::Status::export_all,
        agents::usage::Usage::export_all,
        agent_install::InstallEvent::export_all,
        agent_install::InstallOutcome::export_all,
        cloud::SignInEvent::export_all,
        cloud::KeyInfo::export_all,
        cloud::SavedKey::export_all,
        cloud::Credits::export_all,
        cloud::CloudModel::export_all,
        cloud::CloudChatRequest::export_all,
        usage::UsageSettings::export_all,
        elevate::AdminScript::export_all,
        usage::ProblemReport::export_all,
        cloud::PublicPrice::export_all,
        local::Probe::export_all,
        local::LoadResult::export_all,
        local::ChatRequest::export_all,
        local::ChatEvent::export_all,
        local::ChatOutcome::export_all,
        hardware::Hardware::export_all,
        mcp::McpSpec::export_all,
        mcp::StartInfo::export_all,
        runs::CmdError::export_all,
        runs::FailCause::export_all,
        opendoo_mcp::Group::export_all,
    ];
    for export in exports {
        export(&cfg).unwrap();
    }
}

#[test]
fn export_served_tools() {
    let served: BTreeMap<&str, Vec<&str>> =
        opendoo_mcp::Group::ALL.into_iter().map(|group| (group.as_str(), opendoo_mcp::served(group, false).iter().map(|t| t.name).collect())).collect();
    write_json("served-tools.json", &served);
}

#[test]
fn export_npm_packages() {
    let packages: BTreeMap<&str, &[&str]> = mcp::NPM_PACKAGES.iter().map(|p| (p.package, p.read_only)).collect();
    write_json("npm-packages.json", &packages);
}

#[test]
fn export_limits() {
    write_json("limits.json", &limits::LIMITS);
}

fn write_json(name: &str, value: &impl serde::Serialize) {
    let dir = out_dir();
    std::fs::create_dir_all(&dir).unwrap();
    let json = serde_json::to_string_pretty(value).unwrap() + "\n";
    let path = dir.join(name);
    if std::fs::read_to_string(&path).ok().as_deref() != Some(json.as_str()) {
        std::fs::write(path, json).unwrap();
    }
}
