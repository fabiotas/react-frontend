# Testes do frontend

Use Node.js 20. Na raiz do repositório:

```sh
npm ci
npx playwright install chromium
npm run build
npm run test:e2e
```

A suíte usa o build local, dados sintéticos e respostas simuladas da API. Cobre a edição da imagem no celular e desktop, Reservas Recebidas e agenda de visitas. Para investigar uma falha, abra `playwright-report/index.html` ou execute `npx playwright show-report`. O CI publica o relatório e o trace quando falhar.

O check `pilot-checks` roda nas PRs para o piloto e `main`. Para uma mudança apenas no frontend, depois que a imagem de `main` estiver publicada, execute **Promote tested ÁreaHub images** no repositório do backend e informe os SHAs de `main` dos dois repositórios. A VPS só instala o par depois da validação integrada.
