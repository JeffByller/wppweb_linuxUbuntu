# Social Hub Desktop (Ubuntu)

Aplicativo desktop em Electron para reunir suas principais redes sociais e mensageiros no Ubuntu, empacotado como `.deb`.

## Apps incluídos na barra lateral

- **WhatsApp** (`Ctrl+1`)
- **Telegram** (`Ctrl+2`)
- **Facebook** (`Ctrl+3`)
- **LinkedIn** (`Ctrl+4`)

## Recursos

- **Barra lateral fixa** com troca instantânea, indicador ativo e contador de mensagens não lidas
- **Sessões persistentes** e isoladas (mantém login do WhatsApp, Telegram, Facebook e LinkedIn)
- **Carregamento sob demanda** (economiza RAM até você abrir cada rede)
- **Bandeja do sistema** com atalhos diretos para cada rede (minimiza ao fechar no `X`)
- **Notificações, microfone e câmera** liberados
- **Corretor ortográfico** em `pt-BR` e `en-US` + menu de contexto em português (com Voltar/Avançar)
- **Links externos** abrem no navegador padrão do Ubuntu
- **Atualização em 1 clique** direto no app (botão **Atualizar** na barra lateral, bandeja ou `Ctrl+U`) sem precisar reinstalar `.deb`

## Como gerar o `.deb` e instalar (primeira vez)

```bash
npm install
npm run build:deb
./instalar.sh
```
