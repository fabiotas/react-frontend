# Testes do frontend

Use Node.js 20. Na raiz do repositório:

```sh
npm ci
npx playwright install chromium
npm run build
npm run test:e2e
```

A suíte usa o build local, dados sintéticos e respostas simuladas da API. Cobre a edição da imagem no celular e desktop, Reservas Recebidas e agenda de visitas. Para investigar uma falha, abra `playwright-report/index.html` ou execute `npx playwright show-report`. O CI publica o relatório e o trace quando falhar.

O check `pilot-checks` roda nas PRs para o piloto e `main`. Mudanças apenas no frontend também são verificadas automaticamente. O workflow **Promote tested ÁreaHub images**, no backend, procura novos pares oficiais a cada 10 minutos e só então libera a VPS para publicar as imagens testadas.
