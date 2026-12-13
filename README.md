# WhatsApp Web Desktop (Ubuntu)

Aplicativo desktop em Electron para rodar o WhatsApp Web no Ubuntu empacotado como `.deb`.

## Recursos

- Sessão persistente (não precisa escanear QR Code toda vez)
- Ícone nativo na barra/Dock e na bandeja do sistema (minimiza para a bandeja ao fechar no `X`)
- Notificações, microfone e câmera habilitados
- Corretor ortográfico em `pt-BR` e `en-US` com menu de contexto em português
- Links externos abrem no navegador padrão do Ubuntu
- Instância única (evita janelas duplicadas)
- Atualização rápida em 1 clique dentro do próprio app (**Atualizar** na barra superior, na bandeja ou `Ctrl+U`) sem precisar reinstalar `.deb`

## Como gerar o `.deb` e instalar

```bash
npm install
npm run build:deb
./instalar.sh
```

O pacote gerado fica em `dist/whatsapp-web-desktop_<versao>_amd64.deb`.
