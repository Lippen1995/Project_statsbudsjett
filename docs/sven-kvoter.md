# Forbruksregnskap og kapasitet i Sven

Arbeidet hører til steg 4 i [lanseringsplanen](sven-lansering.md). Kontokvoter og måling er implementert på PR-grenen. Betalingskoblingen er ikke ferdig; ingen kunde kan kjøpe eller aktivere betalt tilgang gjennom denne leveransen alene. PR #90 forblir utkast uten utrulling.

## Avklarte priser og kapasitet

Simen bekreftet 26. november 2026 **314 NOK eks. mva. per måned** og at ekstra kapasitet skal kunne kjøpes ved lansering. **2. desember godkjente han kapasitetsforslaget og ba om kjøp av flere rammer samtidig.** Endelig avgift og totalbeløp skal fremgå av betalingsflyten.

Følgende er fastsatte lanseringsvilkår. Produksjonskvote og betaling er ikke aktivert av denne definisjonen:

Vilkårene er samlet i `server/customer/offering.mjs`, med Simens bekreftelse datert 2. desember. Mobilklargjøringen lager abonnementssidens opplysninger fra denne kilden. Kjøp er fortsatt stengt til betalingskoblingen er klar. Definisjonen oppretter ingen kunde-, kreditt- eller betalingsrettighet. `node scripts/customer/offer.mjs show` viser vilkårene. Den 3. desember valgte Simen ingen global app-/Anthropic-månedsgrense og kvotefri administratorbruk. `node scripts/customer/offer.mjs quota --no-global-limit --admin-unlimited` lager det uttrykkelig valgte oppsettet. Verktøyet endrer ingen Vercel-verdi.

| Tilgang | Kundepris | Vektet kapasitet | Modeller og periode |
| --- | --- | --- | --- |
| Gratis | 0 kr | API-kost tilsvarende 1 USD per måned | Sonnet; kalenderperioder i Europe/Oslo |
| Betalt | 314 kr eks. mva. per måned, bekreftet pris | API-kost tilsvarende 8 USD per abonnementsperiode | Sonnet og Opus; perioden fra betalingsleverandøren |
| Påfyll | 49 kr eks. mva. per ramme | API-kost tilsvarende 1 USD ekstra per ramme | Følger kontoens modelltilgang; uten utløp, til saldoen er brukt |

Kunden kan velge **1–100 rammer per kjøp** og ser totalprisen fortløpende. Tre rammer koster 147 kr eks. mva. og gir 3 USD intern kostnadsramme; ti koster 490 kr eks. mva. og gir 10 USD. Antallet beholdes ved navigasjon og oppdatering av kontostatus, men en ny sideoppstart begynner med én ramme. Null, negative tall, desimaltall og antall over grensen avvises.

`topupQuote(quantity)` beregner autoritativ pris i øre og samlet kapasitet på serveren fra den godkjente definisjonen. Nettleserens pris eller saldo er ikke autoritet. Betalingsintegrasjonen skal bruke denne beregningen og kreditere samlet kapasitet én gang etter bekreftet betaling. Ingen faktisk checkout eller betalingshendelse er implementert i denne leveransen. Den interne kredittprøven med tre rammer er et syntetisk operatøroppsett, ikke en testbetaling.

Dette er interne kostnadsbudsjetter. Kunden ser prosent, reservasjoner og neste periode, uten å måtte regne tokens eller dollar. Beløpene er ikke et løfte om et bestemt antall analyser. En oppgradering starter en betalt kapasitetsperiode uten å slette historikk. En avsluttet betalt periode går tilbake til gratis modelltilgang. Eventuell gyldig ekstrasaldo kan beholdes uten at den alene gir tilgang til betalingsmodellene.

Som **regneeksempel**, ikke målt gjennomsnitt: 10 000 ordinære inputtokens, 2 000 outputtokens, 100 000 cachelesinger, 2 000 femminutters cacheskrivinger og to søk koster 0,075 USD med Sonnet eller 0,13 USD med Opus etter prislisten nedenfor. Et budsjett på 8 USD rommer omtrent 106 slike Sonnet-eksempler. En faktisk analyse kan ha flere modelltrinn og et helt annet forbruk. Reelle pilottall og valuta-/driftskostnader skal kontrolleres før kapasiteten aktiveres.

**Driftsvalg 3. desember:** Ingen fast global månedsgrense og ingen kvote for administratorbruk. Abonnement og påfyll finansierer kundebruk etter Simens beslutning; dette endrer ikke kundenes kjøpte kapasitet eller gratisramme. Faktisk kostnad registreres fortsatt. Gratisbruk, administrasjon og øvrige driftskostnader er ikke dekket av et automatisk løfte om fortjeneste fra kvotemotoren.

## Prisgrunnlag

Claude API-priser kontrollert 26. november mot [Anthropics prisliste](https://platform.claude.com/docs/en/about-claude/pricing). Alle tall i tabellen er USD per million tokens, unntatt søk:

| Modell | Input | Output | Cachelesing | Cacheskriving, 5 minutter | Nettsøk |
| --- | --- | --- | --- | --- | --- |
| Claude Sonnet 5.5 | 2 | 10 | 0,10 | 2,50 | 0,01 USD per søk |
| Claude Opus 5.5 | 4 | 20 | 0,20 | 5 | 0,01 USD per søk |

Programmet bruker heltall i nanodollar, slik at cachevekting ikke rundes ned per token. Hver reservasjon lagrer prisskjema og prisversjon. Målingen avregnes med dette skjemaet, også hvis priskoden senere endres. Runtime bruker ikke fast mode, US-only inference eller én times cache; aktivering av slike prisvalg krever et oppdatert skjema.

## Reservasjon og avregning

Før en betalt modellforespørsel beregnes input med leverandørens [kostnadsfrie tokenendepunkt](https://platform.claude.com/docs/en/build-with-claude/token-counting). Det støtter tekst, base64-bilder og PDF-er, men avviser serververktøy. Derfor utelates serververktøy i selve tellekallet, og deres instruksjons-/resultatkostnad reserveres separat. Det gjelder også visuell filanalyse; vanlig tekst-/Office-uttrekk uten modellkall bruker ingen modellkapasitet.

En databasetransaksjon låser den globale perioden og kunden, kontrollerer modelltilgang og fordeler reservasjonen mellom inkludert kapasitet og gyldige ekstrasaldoer. Brukeren kan ikke velge kontonivå eller gi seg selv saldo i klienten. Et eget atomisk arbeidstoken starter hver leverandørforespørsel høyst én gang. To enheter kan ikke reservere samme resterende kapasitet samtidig.

Den endelige `max_tokens`-grensen tilpasses ledig kapasitet før forespørselen sendes. Telleresultatet får reserve for overhead og variasjon. For serververktøy reserveres også estimert nytt og gjentatt input per tillatt verktøybruk. **Dette siste er et estimat, ikke et hardt kostnadstak hos leverandøren.** Faktisk input, output, cachelesing, cacheskriving og søk avregnes fra leverandørmålingen. Ubrukt reservasjon frigis.

Et uventet faktisk forbruk over reservasjonen registreres i sin helhet; det kuttes ikke til kundens grense. Den globale sperren stanser deretter nye analyser for operatørkontroll. En bekreftet måling med samme leverandør-ID belastes ikke to ganger. En HTTP-avvisning før arbeid starter gir ingen modellbelastning.

Kontrollert 2. desember: det opprinnelige forslaget kunne reservere mer for et mulig søke-/hentetrinn enn gratisrammen tillot. Reservasjonen tilpasser nå de største verktøygrensene til faktisk ledig kapasitet, med minst én bruk av hvert valgt verktøy. De godkjente grensene sendes til leverandøren og registreres sammen med reservasjonen. Inputreserven, avregningen, uavklart forbruk og den globale sperren beholdes. Hvis selv minste kildearbeid og svar ikke får plass, stanses kallet før leverandørstart. Dette er kontrollert uten fakturerbare kall, og er ikke en live kalibrering av analysepris eller kvalitet.

Simen har uttrykkelig valgt bort den tidligere foreslåtte leverandørgrensen. Den er derfor ikke et lanseringskrav. Appen endrer ingen eksisterende kontobegrensning hos Anthropic. Teknisk maksutdata per kall, vern mot dobbeltstart, avregning, ukjent forbruk og operatørens nødstopp beholdes. Live kalibrering av verktøyreserven gjenstår i SVEN-L10.

## Avbrudd, kvotestopp og gjenopptak

Ved ufullstendig eller manglende måling beholdes reservasjonen. Tilgjengelig delmåling og leverandør-ID lagres når de finnes; ukjent forbruk erstattes ikke med null. Nye analyser stanses globalt til forbruket er bekreftet. Arbeid som ikke har avsluttet innen lease-vinduet, oppdages før ny reservasjon. Reservasjoner fra en slettet konto som aldri rakk å starte kan frigis; allerede startet arbeid avventes og avregnes globalt også etter kontosletting.

Køarbeideren gjentar ikke et uavklart kundemodellkall automatisk. Den gamle avgrensede retryen beholdes bare i eksplisitte utviklingstester uten kundelager. Dette er ikke et løfte om nøyaktig én fakturering hos en ekstern leverandør; det er vern mot at applikasjonen starter samme kundekall på nytt.

Hvis neste trinn mangler kapasitet eller modelltilgang, bevares oppdraget som pauset med samme ID og fullførte sjekkpunkter. «Hent status» kan uttrykkelig gjenoppta det etter en faktisk tilgangs-/saldoendring. Køens revisjon økes, og fullførte modelltrinn gjenbrukes. Polling av status aktiverer ikke en slik ny runde av seg selv.

Bekreftet faktisk forbruk kan registreres gjennom den interne `quota.record`-operasjonen. Den kontrollerer leverandør-ID, uforanderlig avregning og tidligere målinger før en eventuell rest frigis. Det finnes ikke et offentlig HTTP-endepunkt som kan godkjenne forbruk, oppgradere en konto, opprette kreditt eller oppheve sperren. Operativ oppfølging mot leverandørens faktiske forbruksdata må ferdigstilles før produksjon.

## Perioder, påfyll og sletting

Gratisbruk bruker måned i Europe/Oslo. Betalt tilgang krever både `paid_from` og `paid_until`, og bruker denne abonnementsperioden som kvotenøkkel. Et kalendermånedsskifte gir ikke en ny betalt kvote midt i den samme perioden. Hvert arbeid husker hvilken periode og saldo som finansierte det. Den globale kostnadsperioden er separat og følger måned i Oslo.

Ekstrakreditt er separate saldoer med unik serverkilde, beløp, start og valgfritt utløp. En gjentatt kilde kan ikke kreditere på nytt eller endre vilkårene. Inkludert kapasitet brukes først, deretter gyldig ekstra kapasitet med tidligste utløp. Reserverte beløp avregnes mot sin opprinnelige saldo selv om den i mellomtiden har utløpt. Ingen klienthandling oppretter slike kreditter.

Kontosletting fjerner personens kvotebøtter og ubrukt kreditt. Globalt kostnadsregnskap og modellmålinger beholdes med eier-ID satt til null. En nøkkelavledet eierhash, tilfeldige innsendings-ID-er, prisskjema og målinger inneholder ingen spørsmål eller filinnhold. Dette er pseudonymiserte regnskapsdata, og oppbevaringen må inngå i den faktiske personvern-/driftsbeskrivelsen i SVEN-L09.

Den automatiske driftskopien omfatter fra 1. desember også konto-, tilgangs-, kreditt- og forbruksgrunnlaget. `verify-recovery` prøver dette i en ny isolert base, med modellarbeid og globale kvoter stanset for avstemming. Den eldre `verify-restore`-modusen gir fortsatt testidentiteter uten å importere tilgang/regnskap. Begge avviser et brukt mål og krever fersk slettelogg. En gjenoppretting skal ikke refundere eller gjenta leverandørforbruk. Se [driftsrutinen](sven-drift.md).

## Konfigurasjon og mobilklient

`FELLESTALL_SVEN_QUOTAS` er et JSON-objekt i servermiljøet. Det inneholder `version: 1`, `plans.free.monthlyNano`, `plans.free.models`, tilsvarende `plans.paid`, og `globalMonthlyNano`. Globalgrensen er et positivt heltall eller uttrykkelig `null` for ingen grense; manglende felt, null kroner, tekst og ugyldige tall avvises. `adminUnlimited: true` åpner kvotefri bruk bare for en e-postbekreftet kundekonto med samme adresse som en aktiv, ikke sperret `admin` i serverens administratortabell. Rolle, adresse og bekreftelse leses fra databasen ved reservasjon; fritaket kontrolleres på nytt før leverandørstart. Klientens rolle-/planfelt gir ingen slik rettighet, og fritaket gir ikke tilgang til administrator-API-er. Hvis administratortabellen mangler, gis ingen fritak.

Administratorbruk måles i en egen månedsbøtte, belaster ikke kundens tidligere gratis-/abonnementsbøtte eller ekstrasaldo, og har tilgang til de konfigurerte betalte modellene. Rollen vises som «Administrator uten kvote» uten en villedende prosentmåler. Ved tilbakekalt rolle gjelder vanlig kundetilgang på nytt; ubrukt ekstrasaldo er bevart. Valgfrie felt er `maxOutputTokens` (standard 128 000), `minOutputTokens` (1 024) og `toolInputReserveTokens` (16 000). Modellene må ha et kjent prisskjema. Manglende konfigurasjon stenger modellarbeid, mens konto og lagret innhold fortsatt er tilgjengelig. Det finnes ingen produksjonsfallback til demoens tokenverdier.

3. desember er det godkjente oppsettet lagret som Config/plain `FELLESTALL_SVEN_QUOTAS` bare for **Production** i Fjord Insight / fellestall og lest tilbake med identisk innhold. Preview-verdien er uendret. `FELLESTALL_SVEN_ENABLED` er fortsatt ikke konfigurert for Production; ingen ny utrulling eller modellaktivering er utført. Miljøoppsettet krever den nye kodeversjonen som støtter uttrykkelig `null` og administratorfritak.

`GET /api/customer/usage` og kontoens øktsvar returnerer kundens egen periode, avregnet bruk, reservasjoner, ekstrasaldo og modelltilgang. Mobilen oppdaterer etter arbeid, ved fokus og under aktiv bruk. Måleren viser brukt og reservert kapasitet; en lokal `svenCapacity`-verdi er uten økonomisk virkning. Den gamle gratis påfyllsbekreftelsen er sperret. Kjøpsknappen forklarer at betaling ennå ikke er koblet til previewen og gir ingen kunstig kreditt.

## Abonnementsside

`#innstillinger/abonnement` viser gratis og betalt tilbud, bekreftet pris på 314 NOK eks. mva. per måned og kontoens faktiske kapasitet. Gjest kan opprette konto eller logge inn. En innlogget kunde ser gjeldende plan, bruk, reservasjoner, ekstra kapasitet, tilgjengelige modeller og dato fra `GET /api/customer/usage`. Gratis viser neste kalenderperiode; betalt viser tilgangens sluttdato uten å påstå automatisk fornyelse. Siden oppdateres ved fokus, under aktiv bruk og med «Oppdater status». Ved nettverksfeil merkes opplysningene som sist bekreftet. Oppdatering beholder tastaturfokus.

«Kjøp åpner snart», påfyll og abonnementsadministrasjon er deaktivert med en synlig forklaring. Ingen klikk oppretter saldo eller betalt tilgang. Inkludert kapasitet, modelltilgang og påfyllsvilkår er godkjent 2. desember og vises på abonnementssiden. Kapasitetsdialogen lenker til antallsvalget. Både skript og `customer-subscription.css` følger den deterministiske mobilklargjøringen; det private klientgrunnlaget endres ikke.

`scripts/customer/subscription-browser-test.mjs` kontrollerer gjesteregistrering, virkelig servermålt bruk, lokal manipulasjon uten oppgradering, faktisk servertilgang etter en intern testoperatørs endring og tilbakefall til gratis etter utløpt betalt periode. Historikken beholdes. Skriptet prøver også tom/manglende kapasitet, feil, reservasjoner og ekstrasaldo med kontrollerte lesesvar, samt tastatur og 320/390/760 piksler i lyst og mørkt tema. Disse lesesvarene oppretter ingen regnskaps- eller betalingshendelse.

Kontrollert 1. desember 2026: abonnementstesten, den eksisterende kvotereisen og hele konto-/lagringsreisen består i Chromium. Alle 190 backendtester, 245 frontendtester, bygg/SEO og pakking av 1 380 statiske filer består. Fysiske telefoner, ekte modell/e-post, endelige produktverdier og betaling verifiseres i de øvrige lanseringsoppgavene.

## Tilkobling når betalingsarbeidet starter

**Klargjort 4. desember:** `STRIPE_SECRET_KEY` er opprettet som to separate **Sensitive**-variabler i Fjord Insight / fellestall: én for Preview og én for Production. Begge har tom verdi og avventer faktisk nøkkel. Preview-feltet skal ha Stripe-testnøkkelen (`sk_test_…`); Production-feltet skal ha en separat produksjonsnøkkel (`sk_live_…`). Navn/type/målmiljø er kontrollert ved tilbakelesing; feltenes tilstedeværelse er ikke bevis for en gyldig eller konfigurert Stripe-konto. Ingen nøkkel er generert, hentet ut eller lagt inn her.

Feltene kan redigeres fra mobil i [prosjektets miljøvariabler](https://vercel.com/fjord-insight/fellestall/settings/environment-variables). Ikke send nøkkelverdien i chatten. Ingen klienteksponert `VITE_`-/`NEXT_PUBLIC_`-variabel opprettes for denne hemmeligheten. `.env.example` viser bare det tomme serverfeltet; den skal aldri inneholde en faktisk nøkkel. En lagret nøkkel må verifiseres før betalingsflyten kan brukes, og miljøendringer tas først i bruk ved en ny utrulling.

Vercel-kontoen har en Stripe Marketplace-installasjon, men den er ikke koblet til Fellestall-prosjektet. CLI 67.0.0 er installert og undersøkt. Både CLI-status og Marketplace-discovery krever innlogging i dette arbeidsmiljøet. Den tilkoblede Vercel-appens tilgjengelige verktøy kan lese installasjonen, men tilbyr ikke oppretting av Stripe-ressursen. Ingen Stripe-konto, produkt, pris eller webhook er opprettet her. Den tomme variabelen aktiverer ikke betaling.

Betalingskoblingen tas til slutt, etter øvrig produktarbeid og pilot, etter Simens prioritering 1. desember. Stripe-testkontoen må være tilgjengelig før checkout og betalingshendelser implementeres. Den kan kobles via [Vercel Marketplace](https://vercel.com/marketplace/stripe), eller med testnøkkel fra en eksisterende Stripe-konto i det klargjorte feltet. Deretter følger abonnement, påfyll, webhook-signaturkontroll, idempotens og oppsigelse mot den faktiske kontoen. Webhook-hemmelighet legges inn etter at et konkret endepunkt er opprettet; den er ikke det samme som API-nøkkelen. Betaling skal testes før endelig lanseringsbeslutning; den blokkerer ikke det øvrige produktarbeidet.

## Verifikasjon

3. desember består alle **225 backendtester og 245 frontendtester**, samt bygg/SEO. `scripts/customer/unlimited.test.mjs` består med fem nye kontroller av eksplisitt ingen global grense, fortsatt atomisk kundekvote/kreditt, serverbekreftet administrator, tilbakekalt/sperret tilgang og fortsatt avregning/nødstopp/ukjent forbruk. Abonnementssidens nettleserprøve består også med faktisk serverbekreftet adminrolle, begge modeller, «Administrator uten kvote», ingen prosentmåler og tilbakefall til gratis når rollen fjernes. Modell og e-post er kontrollerte testresponser; ingen fakturerbare kall eller kjøp er utført.

`scripts/customer/quota.test.mjs` bruker isolert PostgreSQL/PGlite og kontrollerte leverandørresponser. Den dekker prisvekting, to instanser, arbeidstoken, leverandørduplikater, global grense, konto-/modellegenskaper, avbrudd, delmåling, periodeskifte, betalt periode over månedsskifte, utløp, ekstra kreditt, sletting, faktisk chatguard og visuell fillesing. Regnskapsmålinger og ukjent status testes også med en faktisk SSE-parser og en avbrutt modellstrøm.

`scripts/customer/quota-browser-test.mjs` åpner den klargjorte mobilklienten, viser servermåleren, forsøker lokal påfyllsmanipulasjon, når en kvotestopp og gjenopptar samme jobb etter at en **intern testoperatør** endrer tilgang. Denne operatørendringen tester kvoteintegrasjonen; den dokumenterer ikke Stripe, checkout, avgift eller betalingswebhook. Den ordinære lagrings-/kontoreisen gjentas separat. Ingen live modell-, telle- eller e-postforespørsel og ingen betaling brukes i disse testene.

Kontrollert 26. november 2026: alle 190 backendtester og 245 frontendtester består, sammen med frontendbygg, SEO-kontroll og pakking av 1 379 statiske filer. Både kvotereisen og hele mobilreisen for kontoer og lagring består i Chromium. Produksjon og faktiske kjøp er ikke verifisert av disse kontrollene.
