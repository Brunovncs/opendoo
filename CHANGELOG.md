# Changelog

## Não lançado

- Antes de abrir qualquer página da internet, a IA mostra o endereço e espera você permitir.
- "Ver meu PC agora" mostra o panorama do computador sem precisar de IA, já na primeira tela.
- Scripts que precisam de administrador rodam com um botão, pelo aviso do próprio Windows, sem colar comando.
- Páginas e legendas do YouTube agora são lidas pelo próprio OpenDoo, sem baixar nada, e endereços da sua rede local são recusados.
- A previsão do tempo agora vem direto do OpenDoo, sem baixar nada: as 5 ações de clima não pedem mais o consentimento de ferramenta da comunidade.
- O histórico de conversas agora fica em arquivos no seu computador, sem o limite de espaço de antes.
- Compartilhar uma coleção gera um link do site, que mostra as ações e como instalar o OpenDoo. O código antigo continua funcionando.
- **O Cursor não é mais instalado pelo OpenDoo.** Ele não publica um código para conferir o download; a tela agora leva direto ao site da Cursor, e o OpenDoo o encontra depois de instalado.
- Correções e melhorias de desempenho.

## 0.6.4

- O OpenDoo agora fala francês, chinês simplificado e japonês. Escolha em Configurações.
- "Relatar um problema", em Configurações ou embaixo de um erro, manda o que aconteceu direto para quem faz o OpenDoo, com o diagnóstico se você quiser.
- Uma vez por dia o OpenDoo envia um sinal anônimo: versão, idioma, Windows e quantas ações rodaram ou falharam. Nunca o que você pediu, as respostas ou seus arquivos. Dá para desligar em Configurações.
- Correções e melhorias de desempenho.

## 0.6.3

- Nenhuma ação pede mais para instalar o Node.js: o OpenDoo baixa o que precisa sozinho, na primeira vez.
- Preparar ou atualizar uma IA abre uma janela com o andamento e o botão Cancelar. O resto do app espera até a instalação terminar.
- Correções e melhorias de desempenho.

## 0.6.2

- "Encontrar arquivos duplicados" mostra as cópias em blocos para marcar e diz qual delas fica.
- "Este boleto é verdadeiro?" confere os números do boleto.
- "Organizar minhas despesas" e "Assinaturas que estou pagando" trazem o total de cada categoria e as cobranças de todo mês.
- "A operadora entrega o que eu pago?" mede três vezes e compara com a regra da Anatel.
- Correções e melhorias de desempenho.

## 0.6.1

- A barra lateral pode ser recolhida: fica só com a logo e os ícones, e o nome de cada um aparece ao passar o mouse. Abra e recolha pelo botão ao lado do nome, pela logo ou com Ctrl+B. O OpenDoo lembra a sua escolha.
- Ícones novos em todo o app, mais leves e do mesmo desenho.
- Botões, links e cartões reagem na hora ao passar o mouse, e as dicas da barra lateral aparecem quase sem espera.

## 0.6.0

- O próximo passo no fim de uma análise diz o que a outra ação acrescenta e tem o botão "Começar agora". Depois do clique, o mesmo cartão mostra o andamento e, no fim, o veredito da outra conversa, com o caminho até ela. A conversa começada assim tem no topo o link de volta.
- Os nomes longos de processador e placa de vídeo em "Analisar meu PC" não são mais cortados: o modelo aparece inteiro, e o fabricante vai para o rótulo.
- Com o Gemini, os blocos, gráficos e listas voltam a aparecer: "Liberar espaço nas minhas pastas" mostrava só um parágrafo, sem o bloco para marcar.
- Os blocos não saem mais do cartão com nomes de arquivo longos. Cada arquivo grande mostra a pasta onde está, para separar dois arquivos de mesmo nome, e os muito pequenos aparecem como "< 1 MB".
- Os maiores arquivos não mostram mais peças de programas guardadas nas suas pastas, como as DLLs de um ambiente Python ou os pacotes de um projeto. Mandar uma delas para a Lixeira quebrava o programa.
- O Gemini e os outros agentes do tipo dele recebem as ferramentas do OpenDoo só para ler até você confirmar uma mudança. Antes, um "Permitir tudo" numa leitura também liberava mandar arquivos para a Lixeira.
- O Gemini não pede mais permissão para só ler: medir as pastas, ver o disco e as outras leituras das ações passam direto. Mudanças continuam pedindo o seu sim.
- "Encontrar um arquivo perdido" procura na sua pasta de usuário inteira e na Lixeira, pelo nome, pelo tipo e pela época, sem diferenciar acento nem maiúscula. Cada arquivo achado tem os botões Mostrar na pasta e Abrir.
- "Organizar meus Downloads" virou blocos: cada tipo de arquivo aparece com o tamanho e a pasta para onde vai, um botão guarda o que você marcou e outro desfaz. Nada é apagado nem sobrescrito.
- "Backup antes de formatar" mostra as suas pastas para marcar, se cabem no HD de destino, os discos ligados e o que mora fora das pastas, como as senhas do navegador e o WhatsApp. Um botão copia o que você marcou.
- Internet: o caminho do seu PC até os sites mostra onde a conexão para (Wi-Fi, roteador, operadora ou DNS), o Wi-Fi vira um quadro com sinal, faixa e velocidade da ligação, e a velocidade medida aparece na mesma régua do seu plano.
- "Analisar meu PC" mostra o resumo da máquina (disco SSD ou HD, há quanto tempo está ligada) e um botão para a ação que resolve o que achou. Telas azuis e desligamentos aparecem numa linha do tempo, com os códigos de erro explicados.
- O check-up de segurança mostra um placar da proteção e o que não deu para conferir sem administrador. Os drivers viram uma tabela com a idade de cada um, e os apps que vieram com o Windows separam o que ninguém pediu do que talvez você use.
- Quando há passos que só você pode fazer, como reiniciar o roteador, eles aparecem como uma lista para marcar, com os botões "Sim, resolveu" e "Não resolveu".
- O OpenDoo volta a abrir no idioma escolhido no instalador, e as mensagens que vêm do próprio app seguem o idioma da tela. Desde a 0.4.0 essa escolha era ignorada.
- Parar uma conversa logo no começo, enquanto a IA ainda se prepara, agora para de verdade.
- Uma limpeza ou arrumação já feita não volta a oferecer o botão depois de reabrir o app com o histórico cheio.
- Conversas longas não deixam mais o app lento enquanto a IA escreve: cada conversa é salva separada. Uma conversa que não dá para ler fica de fora sozinha, sem levar as outras junto.
- As ferramentas de uma ação ficam prontas mais rápido, mandar muitos arquivos para a Lixeira de uma vez também, e a busca em Minhas ações e na Loja não diferencia mais acento.
- Abrir o OpenDoo de novo traz para a frente a janela que já está aberta, em vez de abrir outra. F5, Ctrl+R e F12 não recarregam mais a janela no meio de uma conversa.
- Quando algo dá errado, a conversa diz o motivo com palavras simples e mostra o botão que resolve: entrar de novo, escolher outro modelo, pôr créditos, usar outra IA ou tentar de novo.
- Com o provedor sobrecarregado ou a internet instável, o OpenDoo tenta de novo sozinho, até duas vezes, e mostra a espera na conversa.
- Uma resposta cortada no meio, interrompida ou barrada pelo provedor é avisada, e o que ela pedia para fazer não roda. Na IA local, o aviso sugere aumentar a memória da conversa.
- Um agente que passa minutos sem dar sinal, ou repete o mesmo passo que falha, é parado com o motivo, em vez de deixar a conversa presa.
- Você pode escrever enquanto a IA trabalha: a mensagem espera a resposta atual terminar. Com um cartão de confirmação aberto, escrever responde "não permitir" e manda o que você escreveu. Só o clique aprova.
- Com o OpenDoo em segundo plano, um aviso do Windows diz quando uma conversa pede a sua confirmação ou termina, e clicar nele abre a conversa. Dá para desligar em Configurações.
- Quando o plano do Claude acaba, o OpenDoo diz a que horas ele volta e oferece usar outra IA.
- Com a sua própria chave de API, aparece o gasto estimado do mês, pelo preço público do OpenRouter e sempre marcado como estimado.
- Se um agente não consegue retomar uma conversa, ele recebe um resumo do que já foi conversado, em vez de começar do zero.
- "Copiar diagnóstico", em Configurações e nos erros, monta um relatório sem senhas nem chaves para pedir ajuda. O OpenDoo guarda um registro só no seu computador, sem o conteúdo das conversas.
- Versões de agente com defeito conhecido são puladas na instalação, e um agente que você instalou numa delas ganha um aviso.
- O OpenDoo não reinicia para atualizar no meio de uma conversa, e avisa se uma atualização não terminou. Uma versão antiga aberta depois de uma mais nova não grava por cima do seu histórico.
- Os detalhes técnicos mostram quanto da memória da conversa já foi usado, e conversas longas com IAs na nuvem também são resumidas para caber. Uma ferramenta da comunidade que os modelos não aceitam fica de fora com aviso, em vez de derrubar a conversa.

## 0.5.5

- "Liberar espaço nas minhas pastas" também virou blocos: os instaladores antigos de Downloads e os seus maiores arquivos aparecem do tamanho que ocupam, e um botão manda para a Lixeira o que você marcou. Só os instaladores (.exe e .msi) vêm marcados.

## 0.5.4

- Quando você pede para liberar espaço, o OpenDoo mostra blocos do tamanho de cada coisa que pode sair: o que é seguro já vem marcado, o que custa baixar de novo fica para você escolher, e seus arquivos nunca vêm marcados. Um botão libera o que você marcou, sem precisar escrever nada.
- Privacidade, programas que abrem com o Windows, apps que vieram de fábrica e os outros ajustes viram uma lista para marcar e aplicar de uma vez. O que vale para todos aparece uma vez só, e só o que pede cuidado ganha selo.
- Ao terminar, a conversa resume numa linha o que foi feito, como "Liberados 12,1 GB · 8 mudanças feitas", e mostra o comando para rodar o que ficou como script.
- Com o Claude Code, o ChatGPT (Codex) e os outros agentes, os gráficos, as listas e os blocos aparecem do mesmo jeito que com os outros modelos, em vez de só texto.

## 0.5.3

- Depois de atualizar, o OpenDoo mostra as novidades da versão nova, e de todas as que você pulou.
- O aviso de atualização virou uma barra no topo da janela: mostra a versão nova, as novidades antes de baixar, o progresso do download e o botão para reiniciar.
- Instalar o Gemini não para mais em "O servidor do fabricante pediu para esperar um pouco": quando o GitHub limita as consultas (comum em internet de celular ou de empresa, onde muita gente divide o mesmo endereço), o OpenDoo baixa pela página do lançamento, conferindo o mesmo hash.
- Quando o login de uma IA vence (no ChatGPT aparecia "failed to refresh token: 401 Unauthorized"), a conversa avisa em português e mostra o botão "Entrar de novo". A IA fica desconectada até você entrar de novo, mesmo que o programa dela ainda diga que está conectado.

## 0.5.2

- Respostas mais fáceis de ler: a IA abre com um resumo, põe em tabela o que tem os mesmos dados, e o que pede a sua atenção aparece numa lista com selos coloridos ("Corrigir", "Atualizar", "Pode ignorar"). Links de sites viram botões que abrem o navegador.
- Os cartões de confirmação mostram cada mudança com um título curto, o efeito e avisos como "Pede reiniciar" ou "Precisa de administrador". Comandos e textos técnicos ficam guardados em "Detalhes técnicos", e a lista de mudanças não se repete mais no texto da resposta.
- Pedidos que só leem ganham o selo "Só olha". Os botões ficaram mais curtos: "Permitir os próximos iguais" e "Permitir tudo".
- Ferramentas da comunidade pedem permissão num cartão só, dizendo para que serve cada uma.
- Nos agentes, as buscas na web viram um grupo ("Pesquisou na web 10 vezes"), sem aspas nem códigos, os passos de bastidor somem e os erros técnicos em inglês viram "não respondeu".
- Enquanto a IA trabalha numa conversa, uma onda fina baunilha corre acima do campo de texto, no lugar das linhas que corriam embaixo. As linhas que apareciam ao permitir uma mudança saíram.
- As teclas e os botões ganharam bordas e sombras mais limpas.

## 0.5.1

- As versões novas e as atualizações automáticas passam a vir do repositório principal do OpenDoo no GitHub, junto com o código.

## 0.5.0

- Início novo: "Continuar de onde parou" mostra a conversa que espera por você, e dá para permitir ali mesmo quando a mudança é pequena. O acesso rápido virou teclas, e os números 1 a 9 iniciam as ações.
- A Loja começa pelo problema: conte o que está acontecendo ou escolha um dos problemas comuns. Ela também traz as ações populares e kits prontos.
- Minhas ações virou um teclado: arraste uma ação para a primeira fileira para pôr no acesso rápido.
- Configurações desceu para o pé da barra lateral. O slogan saiu da barra e da tela de boas-vindas, que agora vai direto ao ponto: conectar a IA que você já usa.

## 0.4.1

- O OpenDoo ganhou uma cor, a baunilha. Ela só aparece onde algo acontece: os botões de iniciar uma ação e de permitir uma mudança, que agora parecem teclas.
- As ações viram teclas que afundam ao apertar. Permitir uma mudança pode fazer um clique de tecla; ligue em Configurações.
- A cor de destaque padrão passa a ser neutra. Quem já tinha escolhido outra cor continua com ela.
- Linhas em paralelo: elas se desenham na tela de boas-vindas, correm enquanto a IA trabalha e viram um visto quando você permite uma mudança.
- O aviso de atualização mostra teclas apertando enquanto baixa, e o instalador ganhou linhas animadas durante a instalação.

## 0.4.0

- O Doable agora se chama OpenDoo. O ícone continua o mesmo. A atualização tira o Doable instalado e traz junto o histórico, as configurações, as ferramentas instaladas e as chaves de API. Códigos de coleção gerados antes continuam valendo.
- O app e o instalador existem em inglês, português e espanhol. O instalador começa pela escolha do idioma, e o app abre nele.
- O tema escuro é o padrão.
- O código é aberto, sob a licença MIT.

## 0.3.0

- Nada é simulado. As ações de demonstração agora rodam de verdade, com ferramentas próprias do OpenDoo para PC, rede, arquivos, documentos, impressoras, links e lembretes. Os MCPs fictícios saíram do catálogo.
- Nova ação "Conferir os drivers": mostra os aparelhos com problema, os drivers esquecidos de programas desinstalados e a idade dos drivers de vídeo, rede, áudio e Bluetooth. Para os antigos, procura a versão no site do fabricante.
- OpenRouter de verdade: entrar com a conta, ver o crédito, escolher o modelo e definir um limite de gasto por mês. As chaves de API (Anthropic, OpenAI, Google) também funcionam, guardadas no Gerenciador de Credenciais do Windows.
- A loja ganhou a seção "Recomendadas", com as ações mais úteis no dia a dia.
- Coleções são compartilhadas por um código: quem recebe cola em "Importar coleção".
- O menu de uso da sua IA abre no app (antes falhava por falta de permissão).
- Erros vindos dos agentes e MCPs escondem chaves e tokens antes de aparecer na tela.
- Aberto no navegador, o OpenDoo avisa que precisa do app.
- Confirmar uma lista de mudanças libera só o que está nela. Antes, um "sim" deixava o agente fazer qualquer coisa pelo resto da conversa. No Codex o modo só de leitura nunca é desligado, e o Claude Code não ganha mais PowerShell e gravação de arquivos por tabela.
- Novo "Permitir os próximos pedidos iguais nesta conversa": organizar 200 arquivos não pede mais 200 confirmações. "Permitir tudo" agora vale até o fim da conversa, e não só até a próxima mensagem.
- Os agentes instalados perguntam antes de abrir páginas e antes de ler pastas com senhas e chaves (.ssh, credenciais, dados dos navegadores). Ferramentas da comunidade pedem permissão também nos agentes.
- "Conferir um link" não visita mais o site: analisa o endereço, letras trocadas, encurtadores e a idade do domínio. Visitar virou um passo separado, com confirmação e sem acesso à rede de casa.
- Copiar arquivos pula pastas privadas e nunca grava na pasta Inicializar do Windows nem em pastas do sistema. Uma cópia grande não trava mais as outras ferramentas.
- Arquivos do OneDrive que estão só na nuvem voltam a aparecer nas buscas e nos duplicados, sem serem baixados.
- Planilhas e extratos trazem os totais calculados sobre todas as linhas, e a IA não soma mais à mão um trecho cortado.
- A confirmação da faxina do disco aparece em português, e só vale a prévia que o próprio OpenDoo gerou.
- 10 ações novas: Este boleto é verdadeiro?, A operadora entrega o que eu pago?, Entender um contrato, O que é este programa?, Meu PC aguenta este jogo?, Lembrar de IPVA, CNH e licenciamento, Backup antes de formatar, Assinaturas que estou pagando, Alerta de temporal e Conferir um link antes de clicar.
- "Wi-Fi lento" mede o sinal, a faixa e o canal de verdade. "Meu PC aguenta?" lê a placa de vídeo.
- As ações recomendadas e as que já vêm na biblioteca rodam sem instalar nada. As que precisam do Node.js avisam isso na página da ação.
- A faxina do disco diz com clareza o que é apagado de vez e pergunta antes de mexer na Lixeira, em Downloads e no windows.old.
- Erros aparecem em português simples, sem código.
- Um dado salvo com defeito não apaga mais favoritos, coleções e histórico: o resto é mantido e uma cópia de segurança é guardada. Com o armazenamento cheio, as conversas antigas são enxugadas em vez de pararem de ser salvas.
- A conversa não puxa mais a tela para baixo quando você subiu para ler. O app ficou mais leve enquanto a IA escreve.
- "Recomeçar do zero" também apaga as chaves de API do Gerenciador de Credenciais.
- Com o teto de gasto do OpenRouter, a conversa para assim que o teto é atingido.
- As fontes vêm junto com o app, sem chamar o Google a cada abertura.
- Um erro numa tela mostra uma página para recarregar, em vez de deixar a janela branca.

## 0.2.0

- 18 ações novas com MCPs de verdade:
  - Na internet: Pesquisar na internet, Conferir se uma notícia é verdadeira, Notícias sobre um assunto, Resumir um vídeo do YouTube, Vale a pena comprar?, Esta loja é confiável?, Apareceu um erro, e agora?, O que cozinhar com o que tenho e Montar um roteiro de passeio.
  - No Windows: Menos rastreamento no Windows, Tirar programas que vieram com o PC, Check-up de segurança do PC, Deixar o PC melhor para jogos, Posso apagar esta pasta? e Desfazer uma mudança.
  - No dia a dia: Encontrar um arquivo perdido, O que levar na mala e Dá para fazer atividade ao ar livre?
- Busca na internet pelo DuckDuckGo, sem cadastro. É um MCP da comunidade, então o OpenDoo pede permissão antes de instalar.
- "Encontrar um arquivo perdido" usa o servidor oficial de arquivos em modo só leitura: vê nomes, tamanhos e datas, e não consegue mover nem apagar.
- As ações que precisam de um link, de uma pergunta ou de uma cidade agora pedem isso numa caixa logo no começo, também com a IA local.
- A conversa mostra o que o agente está fazendo em português ("Pesquisando na internet") no lugar do nome técnico da ferramenta.
- Documentos e Área de Trabalho são encontrados mesmo quando ficam dentro do OneDrive.
- Três coleções novas: Internet sem medo, Windows em ordem e Para o dia a dia.
- O OpenDoo confere o Node.js antes de rodar um MCP. Se ele falta ou é mais antigo do que o MCP pede, a conversa diz qual versão instalar. "Organizar meus Downloads" e "Encontrar um arquivo perdido" pedem o Node.js 24 ou mais novo.
- A faxina do disco e as outras ações do agenticdisk mostram blocos visuais: o que dá para liberar, o que ocupa o disco e o que a prévia vai mudar.
- As respostas formatam blocos de código, tabelas, citações e separadores, sem crases soltas na tela.
- A conversa fica centralizada e mostra menos detalhe técnico: sem contagem de voltas, tokens ou nomes de ferramentas.
- Mais blocos: telas azuis por mês, serviços que falham ao ligar, antivírus, driver de vídeo desatualizado, privacidade, apps que vieram com o Windows, o que abre com o Windows, "posso apagar esta pasta?" e o histórico de mudanças. Os nomes que o agenticdisk manda em inglês aparecem em português.
- O marketplace mostra primeiro o que mexe no seu computador, depois internet e dia a dia, e por último as ações em demonstração. Saíram as notas e contagens de instalação.
- Previsão do tempo em bloco: um dia por linha, com o tempo, a chuva e a faixa de temperatura da semana.
- Resultados da busca no DuckDuckGo em lista, com o site de cada um. Quando o DuckDuckGo recusa a busca, a conversa avisa em vez de tentar de novo várias vezes.
- A IA local não fica mais presa repetindo a mesma leitura até o limite de voltas: o OpenDoo devolve o resultado anterior e pede a resposta.

## 0.1.1

- Boas-vindas mais simples: assinar o OpenDoo ou conectar o ChatGPT. Os outros jeitos ficam em "Ou conecte o seu próprio agente".
- As ações mostram blocos visuais na conversa: medidores do PC, a divisão do disco, listas e vereditos. Com a IA local, os números são os do seu computador.
- "Ver se minhas senhas vazaram" confere a senha de verdade numa caixa protegida, sem ela sair do computador.
- "Verificar se uma mensagem é golpe" pede a mensagem numa caixa própria.
- A janela não rola mais junto com a barra lateral: só o conteúdo tem barra de rolagem.
- Ícone novo: o D com visto, como uma tecla.
- O OpenDoo agora fica em C:\Program Files\OpenDoo, e as suas configurações continuam na sua pasta de usuário. A instalação antiga, no AppData, sai sozinha.
- Instalador novo: no fim, escolha se o OpenDoo vai para o menu Iniciar e para a área de trabalho, e se abre agora. Reinstalar atualiza no lugar e lembra dessas escolhas.
- Ao desinstalar, escolha entre manter os seus dados ou remover tudo.
- O programa agora se chama OpenDoo.exe (antes app.exe); a atualização troca o arquivo e os atalhos sozinha.
- Os MCPs fecham junto com o OpenDoo mesmo quando ele é encerrado à força, como na hora de atualizar.

## 0.1.0

- IA local de verdade no app desktop com LM Studio ou Ollama: raciocínio, ferramentas e estatísticas visíveis na conversa.
- MCPs públicos instalados e usados de verdade pelo agente (agenticdisk, Filesystem, Fetch, Open-Meteo), sempre com confirmação antes de mudar qualquer coisa.
- Ferramentas nativas de leitura do PC: visão geral, inicialização, telas azuis e travamentos, pastas grandes e rede.
- Atualização automática assinada, com aviso na barra lateral.
- Marketplace, chat e os outros modos de execução continuam simulados.
