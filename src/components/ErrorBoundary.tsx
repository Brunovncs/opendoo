import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/arc/button/button";
import { texts } from "@/i18n";
import page from "@/components/layout/page.module.css";
import screen from "@/components/layout/screen.module.css";
import { BrandMark } from "./brand/Brand";

const t = texts({
  en: {
    title: "Something went wrong on this screen",
    lead: "OpenDoo ran into a problem showing this page. Your actions, collections and history are still saved.",
    reload: "Reload",
    home: "Back to home",
  },
  "pt-BR": {
    title: "Algo deu errado nesta tela",
    lead: "O OpenDoo encontrou um problema para mostrar esta página. Suas ações, coleções e o histórico continuam guardados.",
    reload: "Recarregar",
    home: "Voltar ao início",
  },
  es: {
    title: "Algo salió mal en esta pantalla",
    lead: "OpenDoo tuvo un problema para mostrar esta página. Tus acciones, colecciones y el historial siguen guardados.",
    reload: "Recargar",
    home: "Volver al inicio",
  },
});

/**
 * Um erro ao desenhar qualquer tela deixaria a janela inteira em branco. Aqui ele vira uma tela com saída: recarregar
 * ou voltar ao início. Trocar de página (o endereço muda) também tenta de novo, porque o erro pode ser só daquela tela.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Erro ao desenhar a tela", error, info.componentStack);
  }

  override componentDidMount() {
    window.addEventListener("hashchange", this.retry);
  }

  override componentWillUnmount() {
    window.removeEventListener("hashchange", this.retry);
  }

  retry = () => {
    if (this.state.failed) this.setState({ failed: false });
  };

  home = () => {
    if (window.location.hash === "#/") this.retry();
    else window.location.hash = "#/";
  };

  override render() {
    if (!this.state.failed) return this.props.children;
    const s = t();
    return (
      <main className={screen.screen}>
        <div className={screen.column}>
          <div className={screen.brand}>
            <BrandMark />
            OpenDoo
          </div>
          <header className={screen.hero} role="alert">
            <h1 className={page.title}>{s.title}</h1>
            <p className={page.lead}>{s.lead}</p>
          </header>
          <div className={screen.actions}>
            <Button onClick={() => window.location.reload()}>{s.reload}</Button>
            <Button variant="secondary" onClick={this.home}>
              {s.home}
            </Button>
          </div>
        </div>
      </main>
    );
  }
}
