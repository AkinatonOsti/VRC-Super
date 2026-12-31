# VRC Super

Painel desktop do **VRChat** com gerenciador de projetos Unity/VPM
(estilo **ALCOM**) **integrado ao próprio app** — sem depender do ALCOM
externo. Feito com **Tauri v2 + Rust + React/TypeScript**, pensado
primeiro para Linux (CachyOS) e também para Windows.

> Projeto não-oficial, sem afiliação com o VRChat Inc. A API usada é a
> não-oficial (`api.vrchat.cloud`), a mesma do site.

## O que tem dentro

- **Login** com usuário/senha e verificação em duas etapas (TOTP ou
  código por e-mail). A sessão (cookies) fica salva localmente; a senha
  nunca é guardada.
- **Início**: seu perfil, amigos online, avatares e mundos recentes,
  atalho para abrir o VRChat e sino de **notificações** (pedidos de
  amizade e convites, com aceitar/ocultar).
- **Perfil completo** (página própria, para você e para qualquer
  pessoa): ícone com **moldura na cor do trust rank**, status, bio,
  plataforma, data de entrada, último login, localização com botão
  para entrar na instância, grupos, abas de avatares e mundos públicos
  da pessoa e informações extras (links, pronomes, idiomas). No seu
  perfil dá para editar status, descrição e bio; no dos outros, enviar
  pedido de amizade, desfazer amizade e favoritar.
- **Amigos**: lista com busca e filtros, mais **busca de pessoas** no
  VRChat inteiro. Clicar em qualquer pessoa, em qualquer lugar do app,
  abre a página de perfil dela.
- **Avatares** como no site: abas **Meus / Favoritos / Buscar**
  (busca pública com ordenação), cards com autor, visibilidade,
  plataformas (PC/Quest) e data; detalhe completo com descrição, tags,
  versão, pacotes Unity e performance; **Equipar**, favoritar e, nos
  seus, **editar** (nome, descrição, visibilidade, tags) e **excluir**.
- **Mundos** como no site: abas **Descobrir mundos** (primeira e
  padrão: públicos populares, com busca integrada) / **Meus mundos** /
  **Favoritos**, detalhe
  com capacidade, visitas, favoritos e tags; **criar instância**
  (pública, amigos+, amigos ou convite) e entrar; favoritar; editar e
  excluir os seus.
- **ALCOM completo e integrado** (página própria com abas):
  - **Projetos**: descobre projetos Unity em `~/ALCOM/Projects`, nas
    pastas do ALCOM/VCC e nas pastas que você adicionar; criar projeto
    novo (Avatar, Mundo ou Vazio), duplicar, renomear e excluir;
    badge de atualizações disponíveis; abrir no Unity (com editor
    preferido por projeto) e abrir pasta.
  - **Pacotes**: busca em todos os repositórios ativados e instala no
    projeto escolhido; no detalhe do projeto, atualizar/remover um a
    um ou **atualizar tudo**, com autor, licença e site do pacote.
    Instalar baixa o zip do repositório, extrai em `Packages/<nome>` e
    atualiza o `vpm-manifest.json`, incluindo `vpmDependencies`.
  - **Repositórios recomendados** já cadastrados e ativados, com
    interruptor para ligar/desligar cada um (desligado sai da busca e
    das atualizações): Official e Curated do VRChat, lilxyzw (lilToon),
    VRCFury, bd_ (Modular Avatar), d4rkpl4y3r, anatawa12 (AAO) e
    GoGoLoco. Dá para adicionar repositórios personalizados pela URL.
  - **Configurações do ALCOM**: pastas de projetos, editores Unity
    detectados e caminho manual, importar pastas/repositórios das
    configurações do ALCOM/VCC existentes e limpar o cache de índices.
- **Notícias**: aba com os posts do blog oficial do VRChat e o status
  dos serviços (com os componentes), buscados sem login e com cache de
  30 minutos; se uma fonte falhar, as outras continuam aparecendo.
- **Favoritos**: página própria reunindo amigos, avatares e mundos
  favoritados.
- **Configurações** simples: conta, tema (sistema, claro ou escuro),
  cor de destaque, contato do User-Agent e sobre. Nada de configuração
  complicada.
- **Ctrl+K**: paleta de comandos para navegar e buscar amigos,
  avatares, mundos e projetos.
- Design premium claro/escuro, responsivo, skeletons, toasts e estados
  vazios. Toda a interface em pt-BR. Sem modo de demonstração: é o app
  de verdade, com a sua conta.

### Novidades da v3

- Aba **Notícias** (blog + status do VRChat) e página de **Favoritos**.
- **Tema claro, escuro ou do sistema**, além da cor de destaque; no
  perfil, o tema/cor da própria pessoa aparece na página dela.
- **Indicador de VRC+** e badges no perfil, **nome do mundo** junto da
  localização dos amigos e **notas privadas** por usuário, salvas só
  neste computador.

### Novidades da v4

- Correções: coroa do VRC+ fora da foto (só o selo ao lado do nome),
  padding/tamanhos uniformes, tags legíveis (sem `author_tag_...`),
  estatísticas do mundo em blocos, bio e foto do perfil que não somem,
  badges visíveis e erro de índice do lilxyzw resolvido (o arquivo
  deles começa com BOM; o parser agora tolera).
- **Instâncias do mundo** no detalhe, com entrar direto em cada uma.
- **Vínculo avatar ↔ projeto ALCOM**: associe um avatar a um ou mais
  projetos (PC, Android, iOS...); o projeto passa a mostrar a foto e
  o nome do avatar, e a página do avatar ganha **Editar no ALCOM**.
- **Projetos**: foto/nome do avatar vinculado, criado/modificado,
  estrela de favorito, menu com backup (zip em `~/VRCHubBackups`),
  abrir pasta e copiar projeto.
- **Repositórios recomendados** com adicionar/remover do catálogo;
  dentro do projeto dá para gerenciar repositórios, reinstalar pacote
  e mudar a versão instalada. A aba Pacotes global é só consulta
  (changelog/documentação), sem instalar dali.
- **Editores Unity** editáveis: manuais, editor padrão (automático por
  padrão) e substituição por projeto. **Barra lateral recolhível**.

### Novidades da v6

- **Tela inicial em blocos reordenáveis**: perfil, amigos online (agora
  em lista de uma coluna), notícias compactas, mundos fixados, avatares,
  mundos e projetos — ordem e visibilidade em **Configurações →
  Aparência → Blocos da tela inicial**. O botão de atualizar virou só
  ícone.
- **Mundos fixados**: fixe até 4 mundos (botão **Fixar** na página do
  mundo ou alfinete no card) para entrar numa instância pública nova,
  ver ou desfixar direto da tela inicial.
- **Barra lateral**: expandida, seu nome fica em cima com largura toda e
  as opções (notificações, recolher, tema, sair) embaixo; o painel de
  notificações ancora ao lado da barra, recolhida ou não.
- Nova página **RV** na navegação e no Ctrl+K.

### Novidades da v7

- **Steam Link sem fio no Linux**: a página RV abre com o cartão Steam
  Link. A sessão é detectada pelos processos do SteamVR
  (`vrserver`/`vrmonitor`/`vrcompositor`) e pelos logs da Steam
  (`logs/driver_vrlink.txt`, `vrserver.txt`, `vrcompositor.txt`,
  `remote_connections.txt` e logs de remote play), com apoio da config
  (`config/steamvr.vrsettings` e `~/.config/openvr/openvrpaths.vrpath`).
  O SteamVR também é procurado nas bibliotecas do
  `steamapps/libraryfolders.vdf`.
- **Headset conectado não depende de USB**: sessão Steam Link ativa
  conta como headset conectado (sem fio), mesmo sem modelo
  conhecido; o USB vira só uma fonte adicional. Com o SteamVR aberto
  e nenhum cliente detectável, a página mostra “SteamVR aberto,
  aguardando headset”.

> **Limite da detecção Steam Link:** não há uma API pública local do
> Steam Link para consultar o modelo do headset, e esta versão
> não usa uma crate OpenVR (arriscada sem necessidade). Modelo e IP do
> cliente só aparecem quando o SteamVR os registra nos logs
> ou na config — nunca são chutados. Se o SteamVR fechar de forma
> anormal sem registrar a desconexão, o último evento do log pode
> ficar desatualizado até a próxima sessão.

> **Sobre os temas de perfil do VRChat:** a API não-oficial nem sempre
> expõe o tema/banner decorativo completo que o site mostra. O VRC Super
> usa o que a API entrega (banner e cores quando presentes) e, quando
> não vem nada, monta um gradiente a partir da cor do trust rank. Se o
> tema de alguém não aparecer igual ao site, é limitação da API, não
> do app.

### Novidades da v8

- **Tela inicial em linhas horizontais**: amigos online, notícias,
  mundos fixados, avatares, mundos e projetos são cards lado a lado,
  no máximo uma linha por bloco (rola para o lado quando não cabe).
  A ordem/visibilidade dos blocos continua em **Configurações →
  Aparência**.
- **Página RV reorganizada**: o topo mostra o status do dispositivo —
  conectado (e por onde: Steam Link sem fio, USB, WiVRn…), aguardando
  ou desconectado — com ilustração própria por família de aparelho
  (Quest, Index, Vive, Pico ou genérico). Abaixo, só ações rápidas,
  runtime OpenXR, serviços quando existem e sistema.
- **Descobrir mundos**: primeira aba da página de Mundos e a que abre
  por padrão — fileiras horizontais por categoria (Em destaque,
  Populares, Ativos agora, Novos e notáveis, Mundos de avatar, Jogos,
  Relaxar e socializar), cada uma com rolagem lateral e jogadores
  online no card, e a busca integrada na mesma aba (popularidade,
  heat, visitas, favoritos ou atualizados). Categorias sazonais do
  site são curadoria interna e não são expostas pela API.
- **Último dispositivo gravado**: quando um headset conecta, ele fica
  salvo nas configurações (modelo, método, IP e última vez visto) e
  continua aparecendo no topo da página RV mesmo desconectado.

### Novidades da v9

- Blocos da tela inicial **arrastáveis** nas configurações, tela
  inicial atualizando sozinha a cada 30s (só visível), fundo liso,
  cards de amigos online mais altos e sino de notificações embaixo na
  barra recolhida.
- **Bio corrigida** nos dois sentidos (puxa do perfil e salva),
  indicador **VRC+** com o ícone oficial amarelo e créditos completos
  em **Configurações → Sobre** ("Criado por Akaos").
- **Editar avatar** completo: público/privado, nome, descrição,
  estilos primário/secundário, tags (até 10), acknowledgements,
  Content Warnings, troca de imagem e aba Galeria — estes dois últimos
  dependem de endpoints não documentados e avisam honestamente se a
  API recusar. Detalhe do avatar com classificação de performance
  simplificada por plataforma (Windows/Android/iOS) quando a API traz.
- **Bibliotecas de favoritos**: filtrar por biblioteca, criar,
  renomear, excluir e mover itens entre bibliotecas (tolerante à API
  não-oficial de grupos de favoritos).
- **Criar projeto ALCOM**: pasta padrão detectada (`~/ALCOM/Projects`
  ou a dos seus ajustes), prévia do caminho final e instalação
  automática dos pacotes oficiais mais recentes (Avatar:
  `com.vrchat.base` + `com.vrchat.avatars`; Mundo: base + worlds),
  com botão de tentar de novo se a instalação falhar.

### Novidades da v10

- **Novo nome: VRC Super** (antes VRCHub). O identificador do app
  (`com.akinaton.vrchub`), as pastas de configuração/cache
  (`~/.config/vrchub`, `~/.cache/vrchub`), a pasta de backups
  (`~/VRCHubBackups`) e o nome do repositório continuam os mesmos,
  então login, configurações e projetos são preservados. Ícone novo
  e original (headset VR + “+” sobre gradiente violeta→azul).
- **Bio de verdade corrigida**: o VRChat moveu bio, links, ícone,
  badges e tema do perfil para `GET`/`PUT /profile/{id}` (o
  `PUT /users/{id}` ignorava esses campos respondendo 200). Ler e
  salvar bio/links/ícone agora usa o endpoint certo; status,
  descrição e pronomes continuam no endpoint de usuário.
- **Seletor de Unity ao criar projeto ALCOM**: dá para escolher a
  versão/editor na criação — a versão vai para
  `ProjectSettings/ProjectVersion.txt` e o editor vira o preferido
  do projeto. Sem escolher, vale o padrão de sempre.

## Idiomas

O VRC Super é localizado nos **15 idiomas do VRChat na Steam**:
English, Français, Italiano, Deutsch, Español, 日本語, Polski,
Português (Brasil), Русский, 简体中文, 繁體中文, Українська,
Bahasa Indonesia, 한국어 e ไทย.

O idioma é escolhido em **Configurações → Aparência → Idioma**
(padrão: seguir o sistema, mapeado para o idioma suportado mais
próximo) e fica salvo nas configurações. Datas, números e tempo
relativo seguem o idioma ativo. Conteúdo de usuários (nomes, bios,
nomes/descrições de mundos e avatares, notícias) não é traduzido.

### Corrigir ou adicionar uma tradução

As strings ficam em `src/i18n/fragments/<grupo>.<idioma>.ts`
(grupos: `core`, `home`, `content`, `system`), com o português
brasileiro como fonte (`*.pt-BR.ts`, 890 chaves). Para corrigir uma
tradução, edite o valor da chave no fragmento do idioma — mantenha os
placeholders (`{name}`, `{count}`, …) e os pares de plural
(`_one`/`_other`). Para adicionar um idioma novo: crie os 4 fragmentos,
registre o código em `LANGUAGES`/`DICTS` em `src/i18n/index.ts` e
garanta o mesmo conjunto de chaves do pt-BR (fallback:
idioma ativo → pt-BR → en → chave).

## Rodar em desenvolvimento

### Linux (CachyOS / Arch)

Dependências do sistema para o Tauri:

```bash
sudo pacman -S --needed webkit2gtk-4.1 base-devel curl wget file openssl appmenu-gtk-module libappindicator-gtk3 librsvg
```

Você também precisa de **Node.js** e **Rust** (`rustup`). Depois:

```bash
npm install
npm run tauri dev
```

### Windows

Precisa de Node.js, Rust (MSVC) e do **Microsoft C++ Build Tools** com a
carga "Desenvolvimento para desktop com C++" (o linker `link.exe`).
O WebView2 já vem no Windows 10/11 atualizado.

```powershell
npm install
npm run tauri dev
```

> Rodar só `npm run dev` abre a interface no navegador, sem o backend:
> ela só mostra um aviso para abrir o aplicativo desktop. Não há modo
> de demonstração nem dados fictícios.

## Gerar o instalador

```bash
npm run tauri build
```

Os instaladores saem em `src-tauri/target/release/bundle/`:
`.AppImage` e `.deb` no Linux, `.msi` e `.exe` (NSIS) no Windows.

Os ícones em `src-tauri/icons/` são o ícone original do VRC Super
(headset VR branco com acento “+” sobre gradiente violeta→azul).
Para gerar todos os tamanhos a partir de uma imagem sua:

```bash
npm run tauri icon caminho/para/icone.png
```

## GitHub Actions e Releases

O workflow em `.github/workflows/build.yml` compila para Linux e
Windows a cada push na `main`. Os instaladores são enviados como
artefatos com retenção de 7 dias (artefatos consomem a cota de
armazenamento do Actions — 0,5 GB no plano gratuito).

Para publicar de verdade, crie uma tag de versão: os instaladores vão
para a **Release** do GitHub, que **não** consome a cota de artefatos:

```bash
git tag v0.1.0
git push origin v0.1.0
```

## Enviar para o repositório existente

Se você já tem o repositório `VRCHub` no GitHub e quer substituir o
conteúdo por este projeto, dentro da pasta do projeto:

```bash
git init -b main
git add .
git commit -m "VRC Super: painel VRChat com ALCOM integrado"
git remote add origin https://github.com/AkinatonOsti/VRCHub.git
git push -u origin main --force
```

O `--force` só é necessário se o repositório já tiver commits que você
quer descartar. Se preferir manter o histórico, use `git pull` antes e
resolva os conflitos.

## Sobre a API do VRChat

- É a API **não-oficial** do site. Use com moderação: a única atualização
  automática é a tela inicial a cada 30s com a janela visível; o resto
  só busca quando você abre/atualiza as páginas.
- As requisições vão com User-Agent identificável
  (`VRC-Super/0.1.0` + contato configurável em Configurações), como a
  comunidade recomenda.
- A sessão é guardada em cookies (`auth` e `twoFactorAuth`) num arquivo
  JSON na pasta de configuração do app
  (`~/.config/vrchub/session.json` no Linux). Apagar esse arquivo ou
  clicar em **Sair** encerra a sessão local.
- Baixar pacotes compilados de avatares/mundos (`.vrca`/`.vrcw`) não é
  objetivo do app e pode violar os termos do VRChat — o VRC Super só
  trabalha com metadados, como o site.

## Sobre a integração ALCOM

O gerenciador é interno: ele lê e escreve os mesmos arquivos que o
ALCOM/VCC usam (`Packages/vpm-manifest.json` e `Packages/<pacote>/`),
então um projeto aberto aqui continua funcionando lá e vice-versa.
Instalar um pacote baixa o zip oficial do repositório VPM, extrai em
`Packages/<nome>` (substituindo a versão anterior só depois do download
dar certo) e atualiza `dependencies`/`locked` no manifest. Dependências
declaradas em `vpmDependencies` são instaladas junto quando faltam ou
estão desatualizadas.

Limitações conhecidas:

- Não instala o Unity — ele detecta os editores que você já tem e abre
  os projetos neles. Projeto novo já instala os pacotes oficiais do template
  (base + avatars/worlds) na criação; se falhar, o projeto fica criado
  e dá para tentar de novo pelo diálogo ou pela aba de pacotes.
- A resolução de dependências é simples (versão pedida ou mais recente),
  sem o solver completo do VPM; conflitos complexos podem precisar de
  ajuste manual.
- Índices de repositório ficam em cache na pasta de cache do app
  (`~/.cache/vrchub/`); use **Atualizar todos** na aba Repositórios
  para forçar, ou limpe o cache nas Configurações do ALCOM.
