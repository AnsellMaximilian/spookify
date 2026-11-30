// Devpost pages wiring. Scripts are concatenated into one scope: list this file last in site.json.
// This package is styles plus the hanging chains, which live in chains.js.
function startSite(context) {
  startCobwebs(context);
  startChains(context);
}
