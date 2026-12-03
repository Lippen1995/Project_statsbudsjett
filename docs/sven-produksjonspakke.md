# Samlet pakke for mobil og Sven

Dette er pakkingen for SVEN-L08 i [lanseringsplanen](sven-lansering.md). Kommandoene bygger og kontrollerer lokalt. De publiserer ikke, endrer ikke produksjonsmiljøet og gir ikke klarsignal til å merge PR #90.

## Adresse og ruting

Simen avklarte 1. desember at mobilklienten skal ligge på **`/mobil/`**. Forsiden sender mobiltelefoner dit med en midlertidig 307-videresending. Ruting bruker `Sec-CH-UA-Mobile` eller en telefonidentifikator i nettleserens User-Agent. Dette er en praktisk enhetsindikasjon, ikke en sikkerhetskontroll. Desktop beholder eksisterende forside. Offentlige sider, datasett og analyser beholder sine adresser. Innebygde sider med `Sec-Fetch-Dest: iframe` unntas fra videresendingen, slik at mobilklientens offentlige innbygginger ikke blir en ny app inni appen. Direkte åpning av `/mobil/` virker også på desktop.

Spørringsparametere beholdes ved videresending. Innlogging, bekreftelse og gjenoppretting bruker klientens faktiske sti; e-postretur fra `/mobil/` ender på `/mobil/`. Delingslenker bruker samme sti og en fast analysekopi i URL-fragmentet. Klientens offentlige data og lenker bruker nettstedets egen origin. Den klargjorte klienten trenger derfor den offentlige pakken ved siden av seg, ikke bare en isolert kopi av mobilfilene.

## Bygg fra registrerte innganger

Bruk Node 24, prosjektets låste avhengigheter, et ferdig offentlig `web/dist`-bygg og den autoriserte private klientutsjekken på `55bfa030951d4736a0c06e50eb62e35a387f7640`:

```sh
npm ci
npm --prefix web ci
npm --prefix web run build
node scripts/deploy/sven-release.mjs /sti/til/privat-klientrepo web/dist /tom/pakkemappe
node scripts/deploy/sven-release.mjs verify /tom/pakkemappe
```

Et offentlig bygg kan oppdatere generert sitemap i arbeidskopien. Avstem dette med den registrerte kildeversjonen før en ren kandidat pakkes. En kandidat krever ren, committet kode. `--allow-dirty` åpner bare lokal utviklingspakking og lokal kontroll; en slik pakke er ikke en lanseringskandidat. Output skal være tom og adskilt fra inngangsbygget. Legg private pakker utenfor det offentlige Git-repoet eller i ignorert `.vercel`-område. Privat klientkilde og pakker skal ikke lastes opp som offentlige CI-artefakter.

Pakken inneholder offentlig nettsted, klargjort mobilklient, admin- og kunde-API, samlet Sven-API, køarbeider og en liten videresendingsfunksjon. Alle kundebrukende Sven-funksjoner får SQL-skjemaet. Skrifter til eksport følger funksjonene. Lokale moduler bundles; `@vercel/nft` finner runtimeavhengigheter og datafiler under `node_modules`, som kopieres med opprinnelig pakkestruktur. Dette bevarer blant annet PDF-, Office- og WASM-ressurser som ikke trygt kan erstattes av én JavaScript-fil.

`release-manifest.json` ligger utenfor offentlig `static/`. Den registrerer klientref, serverref, dirty-status, låsefilhash, Node-versjon, funksjoner, kontrollsummer for filene og samlet innholdsdigest. Katalogtidspunkt normaliseres til kildecommitens tidspunkt, slik at samme kode, Node-versjon og offentlige inngangsbygg kan gi identiske pakker. Bygget avviser kilde-/datagrunnlag som endres under pakkingen. `verify` oppdager manglende, ekstra eller endrede filer og feil kandidatstatus. Manifestet er et integritetsgrunnlag, ikke en digital signatur eller en garanti for at registrerte kilder er betrodde.

## Funksjoner og aktivering

| Rute/funksjon | Bruk | Region |
| --- | --- | --- |
| `/api/customer/*` → `customer-api` | Konto, private data, eierskap og kvoter | `fra1` |
| `/api/sven/chat`, `/file`, `/watch` → `customer-sven` | Chat, filuttrekk/eksport og oppfølging | `fra1` |
| `/api/sven/worker` → `customer-sven-worker` | Køens Node-callback | `iad1` |
| Telefon på `/` → `mobile-entry` | Videresending til `/mobil/` med parametere | `fra1` |

Arbeiderens `.vc-config.json` registrerer `experimentalTriggers` med `queue/v2beta` og emnet `sven-preview-analyses`. SDK-klienten bruker samme eksisterende emne og køregion `iad1`. Navn/region er bevart for kompatibilitet med eksisterende køkode; faktisk databehandling i regionen og leverandøravtalen må inngå i SVEN-L09. Meldinger er kryptert, får idempotensnøkkel fra jobb og revisjon og beholdes i ett døgn. Databaselås, sjekkpunkter og kundeeierskap bestemmer om modellarbeid kan starte. Gjentatt levering er ikke en rett til et nytt modellkall.

I **preview** er Sven-rutene tilgjengelige med ordinær kunde-, origin- og kvotekontroll. I **production** er de stengt inntil `FELLESTALL_SVEN_ENABLED=true` settes eksplisitt ved lansering. Kunde og lagret innhold krever ikke dette modellbrytervalget. En deaktivert arbeider svarer 503 og kvitterer ikke meldinger som ferdige. Simen har 3. desember valgt ingen global app-/Anthropic-månedsgrense og kvotefri administratorbruk. Kundekvoter, forbruksregnskap og driftskontroller beholdes.

Kundeoppsett, e-post, kvoter og nøkler følger [kontooppsettet](sven-kundekontoer.md) og [kvoteveiledningen](sven-kvoter.md). Ingen miljøhemmelighet bygges inn. [Publiseringsløpet](sven-publisering.md) er klargjort i PR-en med valg av samlet pakke og vern mot at senere statisk publisering fjerner en utgitt mobilklient. Privat CI-kilde, konfigurasjon og faktisk kjøring gjenstår; den eksisterende publiseringen er ikke endret i drift. Faktisk plattformtrigger, runtimekonfigurasjon, migrering, kølevering og tilbakeføring verifiseres ved utrullingskontrollen før aktivering.

## Lokal kontroll

```sh
node --test scripts/deploy/sven-release.test.mjs
node scripts/deploy/release-fixture.mjs /pakkemappe 4186
# I en annen terminal med kompatibel Playwright:
node scripts/deploy/release-browser-test.mjs http://127.0.0.1:4186 /privat/kontrollmappe
```

Fixture-serveren er bare loopback og inngår ikke i utgitte funksjoner. Den bruker isolert PostgreSQL, en lokal e-postpostkasse og kontrollerte modellresponser. Sven-API-et lastes fra den faktiske bundlete pakken. Køtransporten erstattes lokalt, men den virkelige krypteringen, jobbbehandlingen, sjekkpunktene, eierskapet og avregningen brukes. Ruteoppsettet leses fra pakken. Dette er ikke en verifikasjon av Vercels kjørende ruting eller køtjeneste.

Kontrollen prøver telefonvideresending, desktop/offentlige sider og iframe, konto og e-postretur, flere modelltrinn, pakket KOSTRA-grunnlag, WASM-beregning, vedlegg før første spørsmål, lagring, PDF, gjestedeling, passordgjenoppretting og sletting av originalvedlegg med samtalen. En separat import av funksjonene utenfor repoet prøver alle seks eksportformater og leser PDF/Office/CSV tilbake. De eksisterende tre konto-/kvote-/abonnementsreisene kjøres som regresjon.

Deling bevarer diagrammer og kart som avgrenset SVG-geometri, med validerte tall, farger og faste stilregler. Aktivt innhold, hendelser, eksterne SVG-ressurser og URL-farger kopieres ikke. Kontrollen sammenligner forhåndsvisningen med gjestens tekst, åpner den nedlastede HTML-kopien og prøver et manipulert delingsinnhold. Handlingsikoner blir ikke til figurer. Originalen kan endres og slettes uten at kopien endres. PDF-figurene skaleres innenfor sidens marger; en regresjonskontroll leser teksten fra PDF-en og måler tekstgrensene. Diagram og PDF er i tillegg kontrollert visuelt.

En valgfri lokal liveprøve kan bruke fixture-serveren med `--live`, en tilgjengelig prøvenøkkel via skjult interaktiv stdin og `release-live-test.mjs`. Den tillater høyst fire faktiske modellkall, maks 4 096 outputtokens per kall og et lokalt regnskapsbudsjett på 2 USD. Nettverktøy avvises før modellkall. Dette er et testbudsjett, ikke vedtatt kundekapasitet eller et uavhengig leverandørtak. Ukjent måling beholder reservasjonen og stanser nytt arbeid. E-post og køtransport forblir lokale, og ingen betaling brukes. Rapporten inneholder offentlig testspørsmål, svar, kilder og leverandørmåling, aldri nøkkelen.

Prosjektets eksisterende Anthropic-variabel er tilgjengelig for Production/Preview, men verdien returneres ikke av Vercel fordi den er Sensitive. Ingen lokal liveprøve er gjennomført med den. Et eget Development-oppsett er ikke et teknisk krav til produktet eller lanseringen. Den vanlige livekontrollen kan bruke nøkkelen der den allerede finnes i et kjørende Preview-miljø, etter at den samlede pakken og nødvendig Preview-oppsett for konto/database er på plass.

Fysiske telefoner, faktisk e-postlevering, den kjørende Vercel-køen, live søk og den fullstendige faglige lanseringskontrollen gjenstår. Betaling tas til slutt som avtalt.
