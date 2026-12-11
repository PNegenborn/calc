# calc

Een rekenmachine die als webapp draait en te installeren is als app (PWA), ook offline.

- **Eenvoudig**: grote knoppen voor het gewone rekenwerk. ✅
- **Wetenschappelijk**: formules, functies, variabelen en recursieve reeksen in een notebook dat bewaard blijft. ✅
- **Programmeur**: gehele getallen van 8 tot 128 bit in HEX/DEC/OCT/BIN, bitpaneel, logische bewerkingen en schuiven, plus een IEEE-754-weergave voor 16, 32 en 64 bit. ✅
- **Grafiek**: functies en recursieve reeksen plotten. (volgt)

Rekent met decimalen (40 cijfers) in plaats van floats, dus `0.1 + 0.2 = 0.3`.
De invoertaal staat in [docs/syntax.md](docs/syntax.md).

## Ontwikkelen

```bash
npm install
npm run dev       # ontwikkelserver op http://localhost:5173 (ook bereikbaar via je netwerk)
npm test          # alle tests
npm run build     # typecheck + productiebuild in dist/
npm run serve     # build + productieversie op http://localhost:4173
npm run icons     # alle iconen opnieuw maken uit het ontwerp in scripts/icons.mjs
```

## Installeren als app

De productieversie is een PWA: een service worker (`sw.js`, gemaakt bij de build)
bewaart alle bestanden, zodat de geïnstalleerde app offline werkt. Installeren kan
alleen via https of vanaf `localhost`:

- **Pc**: `npm run serve`, open http://localhost:4173 in Edge of Chrome en klik op
  het installeer-icoon in de adresbalk.
- **Telefoon**: open de GitHub Pages-versie en kies *Installeren* / *Toevoegen aan
  startscherm*.

Elke push naar `main` wordt getest, gebouwd en gepubliceerd via GitHub Pages
(`.github/workflows/pages.yml`).

## Opbouw

```
src/core/   rekenkern: tokenizer → parser → evaluator (los van de UI, volledig getest)
src/ui/     interface (Svelte): toetsenborden als gegevens, stand-logica in .ts
tests/      Vitest
docs/       specificatie van de invoertaal
```
