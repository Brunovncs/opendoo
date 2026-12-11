import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { Cpu, History, House, KeyRound, LayoutBento, PanelLeftClose, PanelLeftOpen, Plug, Route as RouteIcon, Settings, Store, TriangleAlert } from "@keyline-icons/react";
import { AgentLogo } from "@/components/agents/AgentLogo";
import { BrandMark } from "@/components/brand/Brand";
import { UsageMenu } from "@/components/agents/UsageMenu";
import { ScrollContainer } from "@/components/scrollContainer";
import { ThemeSwitch } from "@/components/arc/theme-switch/theme-switch";
import { Hint } from "@/components/Hint";
import { texts } from "@/i18n";
import { href, type Route } from "@/lib/router";
import { modeStatus } from "@/state/connection";
import { useDispatch, useStoreSelector } from "@/state/context";
import { isActive } from "@/state/runMachine";
import { useStorageWarning } from "@/state/persist";
import { agentById } from "@/data/agents";
import { shortVia } from "@/state/metering";
import type { Connection } from "@/state/types";
import { UpdateBar } from "@/update/UpdateBar";
import styles from "./Shell.module.css";

const t = texts({
  en: {
    home: "Home",
    store: "Store",
    library: "My actions",
    libraryShort: "Actions",
    history: "History",
    settings: "Settings",
    settingsShort: "Settings",
    main: "Main",
    running: (n: number) => `${n} in progress`,
    notConnected: "Not connected",
    toggleTheme: "Switch theme",
    collapse: "Collapse sidebar",
    expand: "Expand sidebar",
  },
  "pt-BR": {
    home: "Início",
    store: "Loja",
    library: "Minhas ações",
    libraryShort: "Ações",
    history: "Histórico",
    settings: "Configurações",
    settingsShort: "Ajustes",
    main: "Principal",
    running: (n: number) => `${n} em andamento`,
    notConnected: "Não conectado",
    toggleTheme: "Alternar tema",
    collapse: "Recolher a barra lateral",
    expand: "Abrir a barra lateral",
  },
  es: {
    home: "Inicio",
    store: "Tienda",
    library: "Mis acciones",
    libraryShort: "Acciones",
    history: "Historial",
    settings: "Configuración",
    settingsShort: "Ajustes",
    main: "Principal",
    running: (n: number) => `${n} en curso`,
    notConnected: "Sin conexión",
    toggleTheme: "Cambiar tema",
    collapse: "Contraer la barra lateral",
    expand: "Expandir la barra lateral",
  },
  fr: {
    home: "Accueil",
    store: "Boutique",
    library: "Mes actions",
    libraryShort: "Actions",
    history: "Historique",
    settings: "Paramètres",
    settingsShort: "Réglages",
    main: "Principal",
    running: (n: number) => `${n} en cours`,
    notConnected: "Non connecté",
    toggleTheme: "Changer de thème",
    collapse: "Réduire la barre latérale",
    expand: "Ouvrir la barre latérale",
  },
  "zh-CN": {
    home: "首页",
    store: "商店",
    library: "我的操作",
    libraryShort: "操作",
    history: "历史记录",
    settings: "设置",
    settingsShort: "设置",
    main: "主导航",
    running: (n: number) => `${n} 个进行中`,
    notConnected: "未连接",
    toggleTheme: "切换主题",
    collapse: "收起侧边栏",
    expand: "展开侧边栏",
  },
  ja: {
    home: "ホーム",
    store: "ストア",
    library: "マイアクション",
    libraryShort: "アクション",
    history: "履歴",
    settings: "設定",
    settingsShort: "設定",
    main: "メイン",
    running: (n: number) => `${n}件実行中`,
    notConnected: "未接続",
    toggleTheme: "テーマを切り替え",
    collapse: "サイドバーを閉じる",
    expand: "サイドバーを開く",
  },
});

const SHORTCUT = "Ctrl+B";

const navItems = () => {
  const s = t();
  return [
    { route: { name: "home" } as Route, label: s.home, short: s.home, icon: House, match: ["home"] },
    { route: { name: "marketplace", tab: "acoes" } as Route, label: s.store, short: s.store, icon: Store, match: ["marketplace", "action", "collection"] },
    { route: { name: "library" } as Route, label: s.library, short: s.libraryShort, icon: LayoutBento, match: ["library"] },
    { route: { name: "history" } as Route, label: s.history, short: s.history, icon: History, match: ["history", "run"] },
  ];
};

const settingsItem = () => {
  const s = t();
  return { route: { name: "settings" } as Route, label: s.settings, short: s.settingsShort, icon: Settings, match: ["settings", "connect"] };
};

export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const connection = useStoreSelector(s => s.connection);
  const theme = useStoreSelector(s => s.settings.theme);
  const collapsed = useStoreSelector(s => s.settings.sidebarCollapsed);
  const running = useStoreSelector(s => s.runs.filter(r => isActive(r.status)).length);
  const dispatch = useDispatch();
  const storageWarning = useStorageWarning();
  const main = useRef<HTMLElement>(null);
  const toggleButton = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const s = t();
  const settings = settingsItem();
  const mark = <BrandMark className={styles.mark} />;
  const agent = connection.mode === "external" && modeStatus(connection) === "ready" ? agentById.get(connection.external.agent) : undefined;

  const routeKey = `${route.name}:${"id" in route ? route.id : ""}`;
  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
  }, [routeKey]);

  const toggleFromButton = (event: MouseEvent<HTMLButtonElement>) => {
    // Pelo teclado (detail 0) o foco passa ao botão novo; pelo mouse não, ou a dica abriria sozinha.
    refocus.current = event.detail === 0;
    dispatch({ type: "updateSettings", settings: { sidebarCollapsed: !collapsed } });
  };

  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    toggleButton.current?.focus();
  }, [collapsed]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.repeat || event.key.toLowerCase() !== "b") return;
      event.preventDefault();
      dispatch({ type: "updateSettings", settings: { sidebarCollapsed: !collapsed } });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [collapsed, dispatch]);

  return (
    <div className={styles.frame}>
      <UpdateBar />
      <div className={styles.shell} data-sidebar={collapsed ? "collapsed" : "open"}>
        <aside className={styles.sidebar}>
          {collapsed ? (
            <Hint content={`${s.expand} · ${SHORTCUT}`} side="right">
              <button ref={toggleButton} type="button" className={styles.expand} onClick={toggleFromButton} aria-label={s.expand} aria-keyshortcuts="Control+B">
                {mark}
                <PanelLeftOpen className={styles.expandIcon} size={20} strokeWidth={1.75} />
              </button>
            </Hint>
          ) : (
            <div className={styles.brandRow}>
              <a className={styles.brand} href={href({ name: "home" })}>
                {mark}
                <span className={styles.brandName}>OpenDoo</span>
              </a>
              <Hint content={`${s.collapse} · ${SHORTCUT}`} side="bottom">
                <button ref={toggleButton} type="button" className={styles.collapse} onClick={toggleFromButton} aria-label={s.collapse} aria-keyshortcuts="Control+B">
                  <PanelLeftClose size={18} strokeWidth={1.75} />
                </button>
              </Hint>
            </div>
          )}

          <nav className={styles.nav} aria-label={s.main}>
            {navItems().map(item => {
              const busy = item.route.name === "history" && running > 0;
              return (
                <NavLink key={item.label} item={item} active={item.match.includes(route.name)} collapsed={collapsed} tip={busy ? `${item.label} · ${s.running(running)}` : item.label}>
                  {busy && (
                    <span className={styles.count} aria-label={s.running(running)}>
                      {running}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className={styles.bottom}>
            {storageWarning &&
              (collapsed ? (
                <Hint content={storageWarning} side="right">
                  <span className={styles.storageIcon} role="status" tabIndex={0}>
                    <TriangleAlert size={18} strokeWidth={1.75} />
                    <span className="sr-only">{storageWarning}</span>
                  </span>
                </Hint>
              ) : (
                <p className={styles.storageWarning} role="status">
                  {storageWarning}
                </p>
              ))}

            <NavLink item={settings} active={settings.match.includes(route.name)} collapsed={collapsed} tip={settings.label} />

            <div className={styles.footer}>
              {agent ? (
                <UsageMenu key={agent.id} agent={agent} className={styles.agent}>
                  <ViaIcon connection={connection} />
                  <span className={styles.agentName}>{shortVia(connection)}</span>
                </UsageMenu>
              ) : (
                <a
                  className={styles.agent}
                  href={href({ name: "connect" })}
                  aria-current={route.name === "connect" ? "page" : undefined}
                  data-ready={modeStatus(connection) === "ready"}
                  title={modeStatus(connection) === "ready" ? undefined : s.notConnected}
                >
                  <ViaIcon connection={connection} />
                  <span className={styles.agentName}>{shortVia(connection)}</span>
                </a>
              )}
              <ThemeSwitch
                theme={theme}
                iconOnly
                label={s.toggleTheme}
                onThemeChange={next => dispatch({ type: "updateSettings", settings: { theme: next } })}
              />
            </div>
          </div>
        </aside>

        <main ref={main} className={styles.main}>
          <ScrollContainer.Provider value={main}>
            <div className={styles.page}>{children}</div>
          </ScrollContainer.Provider>
        </main>
      </div>
    </div>
  );
}

type NavItem = ReturnType<typeof settingsItem>;

function NavLink({ item, active, collapsed, tip, children }: { item: NavItem; active: boolean; collapsed: boolean; tip: string; children?: ReactNode }) {
  const Icon = item.icon;
  const link = (
    <a href={href(item.route)} className={styles.navItem} aria-current={active ? "page" : undefined}>
      <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
      <span className={styles.navLabel}>{item.label}</span>
      <span className={styles.navShort} aria-hidden="true">
        {item.short}
      </span>
      {children}
    </a>
  );
  return collapsed ? (
    <Hint content={tip} side="right">
      {link}
    </Hint>
  ) : (
    link
  );
}

function ViaIcon({ connection }: { connection: Connection }) {
  const props = { size: 18, strokeWidth: 1.75, "aria-hidden": true } as const;
  switch (connection.mode) {
    case "external":
      return <AgentLogo agent={agentById.get(connection.external.agent)!} size={22} />;
    case "local":
      return <Cpu {...props} />;
    case "openrouter":
      return <RouteIcon {...props} />;
    case "byok":
      return <KeyRound {...props} />;
    case null:
      return <Plug {...props} />;
  }
}
