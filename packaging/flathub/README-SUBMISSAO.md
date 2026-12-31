# Publicar o VRC Super no Flathub — passo a passo

## ⚠️ Leia antes: política de IA generativa do Flathub

A política atual do Flathub (docs.flathub.org → Requirements →
Generative AI policy) diz, em resumo:

- **O manifesto do Flathub não pode conter conteúdo gerado ou
  assistido por IA.** O arquivo `.yml` desta pasta é um rascunho de
  referência: você precisa escrever o manifesto final pessoalmente,
  entendendo cada linha, antes de enviar.
- **Ferramentas/agentes de IA não podem abrir nem automatizar o PR**
  de submissão, nem escrever a descrição, mensagens de commit ou
  respostas da revisão. Isso é trabalho seu, na interface web do
  GitHub.
- **Material gerado por IA no aplicativo precisa ser divulgado** no
  PR: quais partes e em que extensão aproximada. A divulgação não
  garante aceite; os revisores podem recusar pela extensão do
  material gerado ou por dúvidas de qualidade/manutenção.
- A interface precisa ter **localização completa em inglês**
  (o VRC Super já tem, são 15 idiomas).

Ou seja: o caminho existe, mas a submissão é pessoal e a divulgação
é obrigatória. Não esconda a origem do código.

## O que tem nesta pasta

| Arquivo | Para quê |
|---|---|
| `io.github.AkinatonOsti.VRC-Super.yml` | Manifesto Flatpak (referência) |
| `io.github.AkinatonOsti.VRC-Super.desktop` | Entrada de menu |
| `io.github.AkinatonOsti.VRC-Super.metainfo.xml` | Metadados AppStream da loja |
| `io.github.AkinatonOsti.VRC-Super.png` | Ícone 512×512 |
| `scripts/gerar-fontes-offline.sh` | Gera as fontes offline (Cargo + npm) |
| `screenshots/README.md` | Quais capturas tirar e onde salvar |

O App ID do Flathub é `io.github.AkinatonOsti.VRC-Super`. O
identificador interno do app continua `com.akinaton.vrchub` de
propósito, para não perder login/configurações de quem já usa; se um
revisor perguntar, explique isso. A janela pode precisar de
`StartupWMClass` conferido no teste local.

## Pré-requisitos (bloqueios atuais)

1. **Tag e release no GitHub**: publique a tag `v1.1.0` no
   repositório VRC-Super e coloque o commit real dela no manifesto
   (hoje está um placeholder de zeros).
2. **`src-tauri/Cargo.lock` commitado**: sem ele não dá para gerar
   as fontes offline do Cargo.
3. **Capturas reais**: 3–5 imagens conforme `screenshots/README.md`,
   commitadas no `main`.
4. **Fontes offline geradas**: rode
   `packaging/flathub/scripts/gerar-fontes-offline.sh` na raiz do
   repositório; ele produz `cargo-sources.json` e
   `node-sources.json` nesta pasta. Confira os binários linux
   x64/arm64 de `@tauri-apps/cli`, esbuild e rollup no
   `node-sources.json`.
5. **2FA ativado no GitHub** (exigido para aceitar o convite do
   repositório do app depois do aceite, em até uma semana).

## Testar localmente (no CachyOS)

```bash
flatpak remote-add --if-not-exists --user flathub https://dl.flathub.org/repo/flathub.flatpakrepo
flatpak install -y --user flathub org.flatpak.Builder

cd packaging/flathub
flatpak run --command=flathub-build org.flatpak.Builder --install io.github.AkinatonOsti.VRC-Super.yml
flatpak run io.github.AkinatonOsti.VRC-Super
```

Teste de verdade: login com 2FA, amigos, Descobrir mundos, ALCOM
(listar e criar projeto), página de RV. Lembre que no sandbox:

- Só as pastas declaradas no manifesto são visíveis
  (`~/ALCOM`, `~/VRCHubBackups`, config do ALCOM, Steam e OpenXR
  somente leitura). Projeto Unity fora dessas pastas não aparece.
- Abrir o Unity/ALCOM externo e iniciar SteamVR/Monado/WiVRn de
  dentro do sandbox é limitado ou impossível; o portal abre links e
  pastas no app padrão, mas não executa programas arbitrários do
  host. Documente isso na descrição se for o caso e considere
  esconder/desabilitar essas ações quando rodando em Flatpak
  (variável `FLATPAK_ID` presente).
- Processos do host (vrserver etc.) não são visíveis de dentro do
  sandbox; a detecção de RV passa a depender dos logs acessíveis.


## Limitações dentro do sandbox (v1.1.0)

- **Atualizador interno**: no Flatpak ele não deve instalar nada; quem
  atualiza é o Flathub (GNOME Software/Discover/`flatpak update`).
  A verificação a cada 12 horas pode até avisar, mas a instalação
  assinada via GitHub Releases só vale para AppImage/Windows. Ideal:
  detectar `FLATPAK_ID` e esconder/desabilitar o botão de atualizar,
  mostrando "atualizações pelo Flathub".
- **Iniciar junto com o sistema**: o plugin de autostart grava em
  `~/.config/autostart`, que o sandbox não alcança sem permissão
  extra (e o Flathub prefere o portal Background). Sem isso, a opção
  pode não funcionar na versão Flatpak; documente ou desabilite com
  `FLATPAK_ID` presente.
- **Manter login salvo**: funciona, a sessão fica na pasta de dados
  do próprio Flatpak (`~/.var/app/io.github.AkinatonOsti.VRC-Super/`).

## Lint (obrigatório antes do PR)

```bash
flatpak run --command=flatpak-builder-lint org.flatpak.Builder manifest io.github.AkinatonOsti.VRC-Super.yml
flatpak run --command=flatpak-builder-lint org.flatpak.Builder repo repo
```

Corrija erros **e** avisos. Permissões são revisadas separadamente:
explique cada uma no PR.

### Justificativa das permissões (para o PR, reescreva com suas palavras)

- `wayland`, `fallback-x11`, `ipc`, `dri`: janela e webview.
- `network`: API do VRChat, notícias/status e download de pacotes VPM.
- `~/ALCOM`, `~/VRCHubBackups`: projetos Unity do usuário e backups
  criados pelo próprio app.
- `xdg-config/ALCOM:ro`: importar configurações existentes do ALCOM.
- `~/.steam:ro`, `xdg-data/Steam:ro`: ler logs/config do SteamVR
  para detectar headset e sessão Steam Link.
- `xdg-config/openxr:ro`, `xdg-config/openvr:ro`: runtime ativo e
  caminhos do OpenVR.

Nada de `--filesystem=home` nem `--filesystem=host`: acesso amplo é
motivo comum de recusa. Se precisar de outra pasta, peça caminho
específico e justifique.

## Abrir a submissão

1. Fork de `flathub/flathub` pela interface web (desmarque copiar só
   o branch padrão, você precisa do branch `new-pr`).
2. Clone o fork no branch `new-pr` e crie um branch seu a partir dele:
   ```bash
   git clone --branch=new-pr git@github.com:AkinatonOsti/flathub.git
   cd flathub
   git checkout -b vrc-super new-pr
   ```
3. Copie para a **raiz** desse checkout: o manifesto (escrito por
   você), `cargo-sources.json`, `node-sources.json`, o `.desktop`, o
   `.metainfo.xml` e o ícone. Não vai subpasta por app na submissão.
4. Commit, push e abra o PR **contra o branch `new-pr`** (nunca
   `master`), título no formato `Add io.github.AkinatonOsti.VRC-Super`,
   preenchendo o template inteiro, com suas palavras.
5. No corpo do PR, inclua: o que o app faz, justificativa das
   permissões, que usa a API não-oficial do VRChat sem afiliação com
   a VRChat Inc., e a **divulgação do material gerado por IA** no
   aplicativo (partes afetadas e extensão aproximada).
6. A CI do Flathub compila no PR; itere nas falhas até ficar verde e
   responda aos revisores pessoalmente.

## O que os revisores costumam pedir

- Runtime atual (sem runtime EOL) e build 100% a partir do código,
  sem binário pré-compilado e sem rede durante a compilação.
- Metainfo completo: summary curto, descrição, screenshots reais e
  acessíveis, releases, content rating, licença.
- Permissões mínimas e justificadas; portais em vez de acesso amplo.
- Ícone de qualidade nos tamanhos certos e desktop file válido.
- Que você seja o autor/mantenedor e responda à revisão.

## Depois do aceite: manutenção

- Os revisores criam `flathub/io.github.AkinatonOsti.VRC-Super` e te
  convidam como colaborador (aceite em até uma semana, com 2FA).
- Atualizações são PRs nesse repositório do app, não no
  `flathub/flathub`: bump de tag/commit no manifesto, regenerar
  fontes offline se as dependências mudarem, nova entrada em
  `<releases>` no metainfo.
- Opcional: `x-checker-data` nas fontes (já incluído no manifesto
  para a tag do GitHub) faz o External Data Checker abrir PRs de
  atualização automaticamente a cada poucas horas; você revisa e
  mergeia.
