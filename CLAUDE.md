# Lunchcafé Zus & Zo, website

Statische site op GitHub Pages. React zonder framework; pagina's wisselen via
`#hash` (zie `src/app.jsx`).

## Belangrijk: na elke wijziging bouwen

De bezoeker laadt **niet** de bestanden in `src/`, maar het gebouwde bestand
`js/site.js`. Na een wijziging in `src/`, `styles.css`, `index.html` of `assets/`:

```
npm install      # eenmalig
npm run build
```

Commit daarna ook `js/site.js`, `index.html` en eventuele nieuwe `.webp`-foto's.
Vergeet je dit, dan bouwt de workflow `.github/workflows/build.yml` het na een
push naar `main` alsnog.

- Nieuwe foto: zet de `.png`/`.jpg` in `assets/` en verwijs ernaar in de code;
  de build maakt er automatisch een lichte `.webp` van en gebruikt die.
- Nieuw `.jsx`-bestand: voeg het toe aan `SOURCES` in `tools/build.js`.
- `beheer.html` (beheeromgeving) gebruikt nog de losse bestanden met Babel in
  de browser en hoeft niet gebouwd te worden.

## Oude links

De vorige WordPress-site had adressen als `/lunch/` en `/contact/`. Die mappen
(`lunch/`, `contact/`, `bezorgen/`, `reserveren/`, `vrijdagavondproeverij/`,
`vacatures/`, `agenda/`, `high-tea/`, `feesten-en-partijen/`) sturen door naar de nieuwe pagina's; `404.html` vangt
de rest op. Niet verwijderen.
