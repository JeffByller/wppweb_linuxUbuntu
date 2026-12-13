# Social Hub Desktop (Linux / Ubuntu)

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Aplicativo desktop open-source em **Electron** para Ubuntu, Debian, Linux Mint, Pop!\_OS e derivados que reúne **WhatsApp, Telegram, Facebook e LinkedIn** em uma única janela leve com barra lateral, bandeja do sistema e atualização em 1 clique.

## Instalação rápida (1 comando)

Execute no terminal para baixar a última versão `.deb`, instalar e abrir o app automaticamente:

```bash
wget -qO- https://raw.githubusercontent.com/JeffByller/wppweb_linuxUbuntu/main/instalar.sh | bash
```

> Também é possível baixar o pacote `.deb` manualmente na aba [Releases](https://github.com/JeffByller/wppweb_linuxUbuntu/releases/latest) e instalar com `sudo apt install ./social-hub-desktop_amd64.deb`.

## Redes incluídas

| Rede | Atalho |
| :--- | :--- |
| **WhatsApp** | `Ctrl + 1` |
| **Telegram** | `Ctrl + 2` |
| **Facebook** | `Ctrl + 3` |
| **LinkedIn** | `Ctrl + 4` |

## Recursos

- **Barra lateral fixa** com troca instantânea e contador de mensagens não lidas
- **Sessões persistentes e isoladas** (faça login uma única vez em cada rede)
- **Carregamento sob demanda** para economizar memória RAM
- **Bandeja do sistema (System Tray)** — fechar no `X` minimiza mantendo notificações ativas (`Ctrl + Q` encerra)
- **Notificações nativas, microfone e câmera** liberados
- **Corretor ortográfico** em `pt-BR` e `en-US` + menu de contexto em português
- **Links externos** abrem automaticamente no navegador padrão do sistema
- **Navegação interna** (`Alt + ←` / `Alt + →`, zoom com `Ctrl + +` / `Ctrl + -` / `Ctrl + 0`)
- **Atualização em 1 clique** direto do GitHub pelo botão **Atualizar** na barra lateral ou `Ctrl + U`

## Desenvolvimento e build local

```bash
git clone https://github.com/JeffByller/wppweb_linuxUbuntu.git
cd wppweb_linuxUbuntu
npm install
npm start          # roda em modo desenvolvimento
npm run build:deb  # gera dist/social-hub-desktop_amd64.deb
```

## Licença

Distribuído sob a licença **MIT**. Veja [LICENSE](LICENSE) para mais detalhes.
