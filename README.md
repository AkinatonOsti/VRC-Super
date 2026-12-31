<div align="center">

<img src="src/assets/app-icon.png" width="120" alt="Ícone do VRC Super" />

# VRC Super

**Tudo do VRChat num app só: perfil, amigos, avatares, mundos, favoritos,
notícias, RV e um gerenciador de projetos Unity/VPM estilo ALCOM integrado.**

[![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white)](https://tauri.app)
[![Rust](https://img.shields.io/badge/Rust-backend-000000?logo=rust&logoColor=white)](https://www.rust-lang.org)
[![React](https://img.shields.io/badge/React-TypeScript-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Licença](https://img.shields.io/badge/licença-MIT-green.svg)](LICENSE)
[![Plataformas](https://img.shields.io/badge/Linux%20%7C%20Windows-suportado-blue)](#instalação)

> **English summary:** VRC Super is a desktop companion app for VRChat
> (Linux & Windows) built with Tauri v2, Rust and React. It brings your
> profile, friends, avatars, worlds, favorites, news and VR headset status
> together, plus a built-in ALCOM-style Unity/VPM project manager — no
> external tools needed. The interface is localized in all 15 languages
> VRChat supports on Steam. Unofficial project, not affiliated with
> VRChat Inc.

</div>

---

## O que é

O **VRC Super** é um painel desktop para quem vive no VRChat e também cria
para ele. De um lado, tudo da sua conta como no site — perfil, amigos,
avatares, mundos, favoritos e notícias. Do outro, um gerenciador de
projetos Unity/VPM completo, no espírito do ALCOM, **dentro do próprio
app**: criar projeto, instalar pacotes dos repositórios, atualizar,
fazer backup e abrir no Unity, sem depender de ferramenta externa.

Pensado primeiro para **Linux** (desenvolvido no CachyOS) e também para
**Windows**.

## Capturas de tela

<!-- Adicione capturas em docs/screenshots/ e referencie aqui, ex.:
![Tela inicial](docs/screenshots/inicio.png)
![Descobrir mundos](docs/screenshots/mundos.png)
![ALCOM integrado](docs/screenshots/alcom.png)
-->

*Capturas em breve.*

## Funções

### 🔐 Conta

- Login com usuário e senha da conta VRChat.
- Verificação em duas etapas: código de aplicativo autenticador (TOTP),
  código por e-mail ou código de recuperação.
- Sessão salva **só neste computador**; a senha nunca é guardada.
  Dá para desligar em **Configurações → Conta → Manter login salvo
  neste computador** (aí o login é pedido a cada abertura).
- **Iniciar junto com o sistema** (Linux e Windows), ligável em
  **Configurações → Conta**.
- **Notificações** no sino da barra lateral: pedidos de amizade e
  convites, com aceitar ou ocultar.

### 🏠 Início

- Blocos em fileiras horizontais de uma linha: seu perfil, amigos
  online, notícias, mundos fixados, meus avatares, meus mundos e
  projetos.
- Blocos **arrastáveis** para reordenar e com mostrar/ocultar nas
  configurações.
- Atualização automática a cada 30 segundos e botão de atualizar.
- **Mudar seu status** direto da tela inicial ou da barra lateral
  (Ativo, Pode entrar, Pergunte antes, Não perturbe, Offline + descrição).
- Até **4 mundos fixados** para acesso rápido, com entrar direto.

### 👤 Perfil

- Página completa, a sua e a de qualquer pessoa: foto com **moldura na
  cor do trust rank**, selo **VRC+**, maior de 18, grupo representado,
  pronomes e idiomas pelo nome.
- **Bio e links** reais do perfil (lidos e gravados pelo endpoint atual
  do VRChat), conquistas e grupos em formato compacto.
- **Cor do perfil extraída da foto** da pessoa.
- Onde a pessoa está agora: mundo, **nome da instância**, tipo, região
  e botão para entrar.
- Avatar atual, abas de avatares e mundos públicos da pessoa.
- No seu perfil: editar status, descrição e bio. No dos outros: pedir
  amizade, desfazer amizade, favoritar e **nota privada** salva só
  localmente.

### 👥 Amigos

- Separados por presença: **Jogando agora**, **Online na web** e
  **Offline**, com contagens.
- Busca e filtros, mundo atual de cada um e status.
- Clicar em qualquer pessoa, em qualquer lugar do app, abre o perfil dela.

### 🧍 Avatares

- Abas **Descobrir / Meus / Favoritos**, busca pública com ordenação.
- Cards com autor, plataformas (PC/Quest/iOS), visibilidade, data e
  ícone de equipado no canto.
- Detalhe completo: descrição, tags legíveis, **performance por
  plataforma** simplificada (Excelente → Muito ruim, com ícone e cor).
- **Equipar** e favoritar pelo coração, escolhendo a biblioteca.
- **Editar o seu avatar por completo**: nome, descrição, público/privado
  (fazer público), imagem, galeria, estilos primário/secundário, até 10
  tags, reconhecimentos e **Content Warnings**. Excluir também.
- **Vínculo com projetos do ALCOM**: associe um avatar a vários projetos
  (PC, Android, iOS...), veja a foto dele no projeto e use **Editar no
  ALCOM** / abrir no Unity direto da página do avatar.

### 🌍 Mundos

- Primeira aba: **Descobrir mundos**, com categorias em fileiras como no
  site — Em destaque, Populares, Ativos agora, Novos e notáveis, Mundos
  de avatar, Jogos e Relaxar e socializar — cada card com jogadores
  online. Busca integrada com ordenação.
- Abas **Meus mundos** e **Favoritos**; fixar até 4 mundos na tela inicial.
- Detalhe com capacidade, visitas, favoritos, tags legíveis e autor.
- **Lista de instâncias** limpa: nome da instância ou do grupo, tipo,
  região e pessoas — sem códigos complicados — com entrar direto.
- **Criar instância** (pública, amigos+, amigos, convite, grupo) e entrar.
- Editar e excluir os seus mundos.

### ❤️ Favoritos

- Página própria com abas de avatares, mundos e amigos.
- **Bibliotecas de favoritos** como no site: filtrar por biblioteca,
  criar, renomear e excluir pelo menu ao lado da busca.
- Coração em avatares, mundos e amigos: tocar abre o menu para remover,
  mover de biblioteca, criar uma nova ou adicionar.

### 📰 Notícias

- Posts do blog oficial do VRChat e status dos serviços, com cache e
  atualização manual. Se uma fonte falhar, as outras continuam.

### 🛠️ ALCOM integrado

Gerenciador de projetos Unity/VPM completo, sem precisar do ALCOM externo:

- **Projetos**: descoberta automática em `~/ALCOM/Projects` e nas pastas
  do ALCOM/VCC, foto e nome do avatar vinculado, ícones de plataforma,
  versão da Unity, pacotes e datas, estrela de favorito e menu com
  **backup em zip**, abrir pasta, copiar, renomear e excluir.
- **Criar projeto** Avatar, Mundo ou Vazio já na pasta padrão detectada,
  com **escolha da versão/editor Unity** e instalação automática dos
  **pacotes oficiais** (Avatar: SDK Base + Avatars; Mundo: SDK Base +
  Worlds), com dependências.
- **Dentro do projeto, só os pacotes instalados**: atualizar, reinstalar,
  mudar versão, remover, changelog, documentação e atualizar tudo.
  Adicionar pacote com lista navegável de todos os repositórios
  ativados, sem precisar pesquisar antes.
- **Pacotes** (consulta global): versões, autor, licença, changelog e
  documentação, e em quais projetos está instalado.
- **Repositórios**: os 8 recomendados já cadastrados — Official e
  Curated do VRChat, lilxyzw (lilToon), VRCFury, bd_ (Modular Avatar),
  d4rkpl4y3r, anatawa12 (AAO) e GoGoLoco — com adicionar/remover,
  ligar/desligar e repositórios personalizados por URL.
- **Configurações do ALCOM** em aba própria nas configurações do app:
  pastas de projetos, editores Unity detectados e manuais, editor padrão
  automático ou fixo, importar configurações do ALCOM/VCC e limpar cache.

### 🥽 RV

- Topo da página com o **status do dispositivo**: conectado ou não, como
  está conectado (**Steam Link sem fio**, USB, WiVRn...), modelo, IP na
  rede e imagem do óculos por família.
- **Último dispositivo conectado gravado**, exibido mesmo desconectado,
  com quando foi visto pela última vez.
- Ações rápidas: abrir SteamVR, abrir VRChat em RV ou no desktop.
- **Runtimes OpenXR**: ver o ativo e trocar, com confirmação e backup da
  configuração anterior.
- Status de **Monado** e **WiVRn** quando presentes, e informações do
  sistema. Atualiza sozinha a cada 30 segundos com a janela visível.
- **Aplicativos recomendados**: **Standable: Full Body Estimation**
  (estima o corpo inteiro a partir do headset e dos controles, sem
  trackers — full-body tracking barato pro VRChat, com link pra Steam)
  e **OVR Advanced Settings** (overlay do SteamVR com space drag, girar
  o playspace, corrigir o chão, push-to-talk/mute, brilho e bindings;
  link pra apoiar na Steam e link grátis no GitHub). Se o aplicativo
  já estiver instalado na Steam, o card mostra o selo **Instalado** e
  um botão para abrir.

### ✨ E mais

- **Busca global** com `Ctrl+K`: pessoas, avatares, mundos, projetos e
  páginas.
- **15 idiomas**, todos os que o VRChat tem na Steam: English, Français,
  Italiano, Deutsch, Español, 日本語, Polski, Português (Brasil),
  Русский, 简体中文, 繁體中文, Українська, Bahasa Indonesia, 한국어 e
  ไทย. Padrão seguindo o sistema, com datas e números localizados.
- **Tema claro, escuro ou do sistema**, cor de destaque e barra lateral
  recolhível e responsiva.
- Atalhos: `Ctrl+K` busca global, `Ctrl+R` atualizar, `Alt+←` voltar.
- **Atualizações pelo GitHub**: o app verifica ao abrir e a cada
  12 horas se saiu versão nova nas Releases deste repositório, avisa
  com as notas da versão e atualiza sozinho (baixar, instalar e
  reiniciar). Verificação manual e liga/desliga em
  **Configurações → Sobre → Atualizações**. Como publicar uma versão:
  [docs/ATUALIZADOR.md](docs/ATUALIZADOR.md).
- Skeletons, toasts e estados vazios honestos: quando a API não entrega
  algo, o app avisa em vez de fingir.

## Instalação

### Baixar pronto

Veja a página de **Releases** deste repositório para instaladores de
Linux (AppImage/.deb) e Windows (.msi/.exe), quando publicados.

### Compilar do código

Pré-requisitos: [Node.js](https://nodejs.org) 20+, [Rust](https://rustup.rs)
estável e as dependências de sistema do Tauri.

**Linux (Arch/CachyOS):**

```bash
sudo pacman -S --needed webkit2gtk-4.1 base-devel curl wget file openssl \
  appmenu-gtk-module libappindicator-gtk3 librsvg
```

**Linux (Debian/Ubuntu):**

```bash
sudo apt install libwebkit2gtk-4.1-dev libayatana-appindicator3-dev \
  librsvg2-dev patchelf libxdo-dev libssl-dev libgtk-3-dev file
```

**Windows:** Microsoft C++ Build Tools (workload "Desenvolvimento para
desktop com C++") e WebView2, que já vem no Windows 10/11 atualizados.

Depois:

```bash
git clone https://github.com/AkinatonOsti/VRC-Super.git
cd VRC-Super
npm install

# Rodar em desenvolvimento
npm run tauri dev

# Gerar o executável/instaladores
npm run tauri build
```

Os instaladores saem em `src-tauri/target/release/bundle/`
(`appimage/`, `deb/`, `msi/`, `nsis/`, conforme o sistema) e o binário
puro em `src-tauri/target/release/`.

> Conta só de plataforma (Google, Steam, Meta...) não tem usuário e
> senha para a API. Para usar o VRC Super, transforme-a em conta completa
> do VRChat em **Configurações → Upgrade Account** dentro do jogo; você
> continua entrando pela plataforma normalmente.

## Arquitetura

- **Tauri v2** — janela desktop leve, sem Electron.
- **Backend em Rust** (`src-tauri/src/`): cliente da API do VRChat,
  gerenciador VPM/ALCOM, sondas de RV (Steam Link, OpenXR, Monado/WiVRn),
  notícias, sessão e configurações locais.
- **Frontend em React + TypeScript** (`src/`): páginas por área,
  componentes compartilhados e i18n em `src/i18n/` (890 textos × 15
  idiomas, verificados chave a chave).
- **GitHub Actions** (`.github/workflows/build.yml`): build Linux e
  Windows a cada push; tags `v*` publicam os instaladores em Releases.

## Privacidade e segurança

- A senha é usada só no login e **nunca é salva**; a sessão (cookies)
  fica apenas no seu computador, na pasta de configuração do app.
- Notas privadas, mundos fixados, último dispositivo de RV e
  configurações são locais. Nada é enviado para servidor do projeto —
  o app fala direto com o VRChat, com os repositórios VPM que você
  ativar e com as fontes de notícias.
- A API usada é a **não-oficial** do VRChat (`api.vrchat.cloud`, a mesma
  do site). Use com moderação: automação abusiva pode violar os termos
  do VRChat.
- Projeto **não-oficial, sem afiliação com o VRChat Inc.** VRChat e VRC+
  são marcas dos seus respectivos donos.

## Limitações honestas

- Categorias sazonais do Descobrir (ex.: "New Year's 2027") são
  curadoria interna do site e não saem na API; as demais categorias
  estão todas aqui.
- Galeria de avatar, troca de imagem e bibliotecas de favoritos dependem
  de partes não documentadas da API: se ela recusar, o app mostra o erro.
- Modelo/IP do headset via Steam Link dependem do que o SteamVR registra
  nos logs; não há API local pública do Steam Link.
- O tema decorativo completo do perfil nem sempre vem na API; a cor é
  extraída da foto como alternativa.
- Traduções foram feitas com ajuda de máquina: correções de nativos são
  muito bem-vindas (veja abaixo).

## Contribuindo

Issues e pull requests são bem-vindos.

- **Traduções**: os textos ficam em `src/i18n/fragments/` por grupo e
  idioma. Corrija o valor da chave no seu idioma e abra um PR — toda
  chave existe nos 15 idiomas, então é só ajustar a frase.
- **Código**: `npm install && npm run tauri dev` para desenvolver;
  `npm run build` valida o frontend. Mantenha os textos novos no i18n
  (nada de string solta na interface).

## Créditos

**Criado por Akaos.**

- API do VRChat — VRChat/comunidade (vrchatapi)
- Blog e status do VRChat — VRChat
- SteamVR/Steam Link — Valve
- OpenXR — Khronos Group
- Monado — Monado contributors
- WiVRn — WiVRn contributors
- Standable: Full Body Estimation — Standable
- OVR Advanced Settings — OpenVR Advanced Settings contributors
- ALCOM — vrc-get/ALCOM contributors
- lilToon — lilxyzw
- VRCFury — VRCFury team
- Modular Avatar — bd_
- AAO — anatawa12
- d4rkAvatarOptimizer — d4rkpl4y3r
- GoGoLoco — Spokeek
- Repositórios Official/Curated — VRChat
- Tauri — Tauri Programme
- React — Meta
- Lucide — Lucide contributors
- Vite — Vite contributors
- TypeScript — Microsoft
- Rust — Rust Foundation
- reqwest — Sean McArthur
- tokio — Tokio contributors
- serde / serde_json — David Tolnay
- zip — zip-rs contributors

## Licença

[MIT](LICENSE) © Akaos
