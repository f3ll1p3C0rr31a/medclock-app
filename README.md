# MedClock

Aplicativo local-first para controlar medicamentos, estoque, receitas e datas de reposição. Os dados ficam só no aparelho, sem conta e sem servidor.

![Tela do MedClock](docs/tela.png)

Feito com React, TypeScript e Vite, com app Android via Capacitor.

## Rodar no navegador

```bash
npm install
npm run dev
```

Os dados são persistidos no `localStorage`. O app aceita doses fracionadas com ponto ou vírgula.

## Android

O projeto Android já está configurado com Capacitor e notificações locais.

```bash
npm run android:open
```

O comando gera a versão web, sincroniza os arquivos e abre o Android Studio. Ao registrar uma
compra no Android, o app solicita permissão e agenda avisos para 7 e 3 dias antes do fim do estoque.

## Próximas integrações

- Calendário de feriados nacionais, com cache local e atualização anual.
- Exportação e backup dos dados.
- Registro por horário de cada dose, além da baixa diária já disponível.
