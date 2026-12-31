# Atualizador pelo GitHub — como ativar e publicar versões

O VRC Super já vem com o atualizador do Tauri ligado: ele verifica
atualizações ao abrir e a cada 12 horas (dá para desligar em
**Configurações → Sobre → Atualizações**) consultando o arquivo
`latest.json` da Release mais recente deste repositório:

```
https://github.com/AkinatonOsti/VRC-Super/releases/latest/download/latest.json
```

Falta **um passo único** para ele funcionar de verdade: gerar o par
de chaves de assinatura. O app só aceita atualização assinada com a
sua chave — é o que impede alguém de empurrar um update falso.

## 1. Gerar as chaves (uma vez só)

Na pasta do projeto:

```bash
npm run tauri signer generate -- -w ~/.tauri/vrc-super.key
```

Ele pede uma senha para a chave privada e mostra a **chave pública**
(um texto longo em base64). Guarde a chave privada
(`~/.tauri/vrc-super.key`) e a senha em lugar seguro: **se perder,
não dá para assinar atualizações novas** para quem já instalou o app.

## 2. Colocar a chave pública no app

Em `src-tauri/tauri.conf.json`, troque o placeholder:

```json
"plugins": {
  "updater": {
    "pubkey": "REPLACE_WITH_PUBLIC_KEY",
    ...
  }
}
```

pela chave pública gerada. Faça commit disso.

## 3. Guardar a chave privada nos segredos do GitHub

No repositório: **Settings → Secrets and variables → Actions → New
repository secret**, crie dois segredos:

| Nome | Valor |
| --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY` | conteúdo do arquivo `~/.tauri/vrc-super.key` |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | a senha que você definiu ao gerar |

Nunca coloque a chave privada no código nem no repositório.

## 4. Publicar uma versão nova

1. Suba o número da versão nos três lugares: `package.json`,
   `src-tauri/tauri.conf.json` e `src-tauri/Cargo.toml`
   (ex.: `1.1.0` → `1.2.0`). Faça commit e push.
2. Crie e envie a tag da versão:

   ```bash
   git tag v1.2.0
   git push origin v1.2.0
   ```

3. O workflow `.github/workflows/release.yml` compila no Linux e no
   Windows, assina os instaladores e publica a Release com os
   arquivos (AppImage/.deb no Linux, .msi/.exe no Windows) e o
   `latest.json` que o atualizador lê.
4. Edite as notas da Release no GitHub se quiser: é esse texto que
   aparece no aviso de atualização dentro do app.

Quem já tem o app instalado recebe o aviso na próxima verificação
(ao abrir, a cada 12 horas, ou em **Configurações → Sobre →
Verificar agora**), clica em **Atualizar agora** e o app baixa,
instala e reinicia sozinho.

## Observações

- No Linux, a atualização automática funciona com o **AppImage**.
  Quem instalou pelo `.deb` atualiza pelo gerenciador de pacotes ou
  baixando o `.deb` novo da Release.
- Enquanto a chave pública for o placeholder, a verificação
  automática fica silenciosa e a manual mostra o erro — nada quebra.
- Em modo de desenvolvimento (`npm run tauri dev`) o atualizador
  também não instala nada; ele só funciona no app compilado.
