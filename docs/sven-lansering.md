# Lansering av Fellestall og Sven

Målet er å lansere mobilløsningen med Sven **torsdag 10. desember 2026**, med både gratisversjon og betalt versjon. Arbeidet gjøres på `feat/sven-grunnmur` i [PR #90](https://github.com/Lippen1995/Project_statsbudsjett/pull/90). PR-en beholdes som utkast til hele leveransen er klar for lansering. Alle datoer følger Europe/Oslo.

Dette er arbeidslisten for lanseringen. [Kjøringsveiledningen](sven-kjoring.md) beskriver dagens implementering. Å være med i lanseringsomfanget betyr at funksjonen skal ferdigstilles og kontrolleres; det betyr ikke at den allerede er klar.

**Prioritering avklart 1. desember:** Betalingskoblingen tas til slutt. Først ferdigstilles abonnementssiden, øvrige synlige funksjoner, hele brukerreisen med ekte modellkall, drift/personvern og pilot. Deretter kobles og testes abonnementskjøp, påfyll, fornyelse og oppsigelse før endelig lanseringsbeslutning. Stripe-tilkobling blokkerer ikke dette øvrige arbeidet. Betaling inngår fortsatt i første lansering.

## Plan og milepæler

| Steg | Dato i 2026 | Leveranse | Ferdigkriterium |
| --- | --- | --- | --- |
| 1 | 26. november | Avgrensning og arbeidsliste | Synlige funksjoner er kartlagt; oppgavene har avhengigheter og kontrollerbare ferdigkriterier. |
| 2 | 27. november | Kundekontoer og tilgangskontroll | To brukere kan arbeide samtidig uten tilgang til hverandres data, også via API. |
| 3 | 30. november | Varig lagring | Arbeid finnes igjen på en annen enhet, etter utlogging og etter utløpt cache. |
| 4 | 1. desember | Kvoter og abonnementsside | Serverens avregning er riktig; abonnementssiden viser gratis/betalt tilbud, pris, tilgang og kapasitet. Betalingskoblingen ferdigstilles til slutt. |
| 5 | 2. desember | Samtidighetsvern og repeterbar utrulling | Samme jobb starter ikke doble samtidige modellkall; klient, API og køarbeider kan bygges fra kjente versjoner. |
| 6 | 3. desember | Komplett brukerflyt og drift | Registrering, chat, lagring, eksport og begge kontotypene fungerer med ekte modellkall; overvåking og tilbakeføring er prøvd. |
| 7 | 4. desember | Første lanseringskandidat | Mobilflyter og faktiske Sven-svar er kontrollert; feil, kvalitet, svartid og kostnad er dokumentert. |
| 8 | 7.–8. desember | Pilot og feilretting | Brukerne løser faktiske oppgaver uten veiledning; ingen alvorlige feil står åpne. |
| 9 | 9. desember | Endelig lanseringsbeslutning | Alle krav nedenfor er bestått for den eksakte kodeversjonen som skal lanseres. |
| 10 | 10. desember | Merge og lansering | Godkjent versjon er publisert og kontrollert på produksjonsdomenet; drift følges gjennom dagen. |

Kontoer, lagring og avregning er den største tidsrisikoen. Hvis den komplette brukerflyten ikke fungerer 3. desember, må lanseringsdatoen vurderes på nytt. Testuken skal bevares. Datoene er arbeidsfrister, ikke planlagte automatiske kjøringer.

## Første lansering

Hovedreisen er å åpne Fellestall på mobilen, opprette en konto, få en kildebelagt analyse fra Sven, følge opp spørsmålet, lagre arbeidet og bruke resultatet videre. Gratis og betalt tilgang skal bygge på den samme sikre konto- og forbruksplattformen.

| Område | Krav ved lansering | Arbeid |
| --- | --- | --- |
| Offentlige sider og mobilnavigasjon | Eksisterende gratis innhold, analyser, kommunetall og direkte lenker fungerer sammen med mobilklienten. | SVEN-L01, SVEN-L08 |
| Kunde og konto | Registrering, innlogging, utlogging, kontogjenoppretting og sletting har reell serverfunksjonalitet. | SVEN-L03, SVEN-L04, SVEN-L09 |
| Gratisversjon | Egen serverstyrt tilgang og begrenset kapasitet; brukeren ser grensen og kan oppgradere. | SVEN-L02, SVEN-L05, SVEN-L06 |
| Betalt versjon | Reelt abonnement, tydelig pris og kapasitet, betalingsstatus og oppsigelse; tilgangen følger bekreftede betalingshendelser. | SVEN-L02, SVEN-L05, SVEN-L06 |
| Kapasitet og modellvalg | Måleren viser avregnet bruk og riktig periode. Tilgang til modeller og resonneringsnivåer håndheves på serveren. | SVEN-L02, SVEN-L05 |
| Chat og undersøkelser | Samtalekontekst, arbeidsstatus, datagap, feil og gjenopptak fungerer med ekte modeller og kilder. | SVEN-L07, SVEN-L08, SVEN-L10 |
| Kommunesammenligning | År, regnskapsomfang, enhet, utvalg, median og kilde fremgår. Kostnadsavvik er grunnlag for undersøkelse; dokumenterte innsparinger krever eget grunnlag. | SVEN-L08, SVEN-L10 |
| Prosjekter og historikk | Samtaler, prosjektvedlegg, svar og leveranseversjoner er private, varige og tilgjengelige på tvers av enheter. | SVEN-L03, SVEN-L04 |
| Vedlegg og dokumentredigering | Dagens støttede filtyper, størrelsesgrenser og leseavgrensninger oppgis. Originalfiler og nye versjoner håndteres riktig. | SVEN-L04, SVEN-L08, SVEN-L10 |
| Leveranser | Synlige tabeller, grafer, kart, scenarioer og nedlastingsvalg virker. Dagens eksportformater er CSV, XLSX, PPTX, DOCX, PDF og SVG. | SVEN-L08, SVEN-L10 |
| Delte analyser | En valgt analyseversjon kan forhåndsvises, deles som en fast kopi og åpnes av mottakeren. Mottakerkrets, innhold i lenken og virkningen av sletting forklares presist. | SVEN-L08, SVEN-L09, SVEN-L10 |
| Følger og varsler | Lagrede valg og endringer vises korrekt. Dagens kontroll ved åpning og under aktiv bruk beskrives presist. Bakgrunnsvarsling og push inngår ikke som nytt løfte. | SVEN-L04, SVEN-L08, SVEN-L10 |
| Google Drive | Hvis importen aktiveres i lanseringsklienten, må filvalg, autorisasjon og import være prøvd på lanseringsdomenet. | SVEN-L01, SVEN-L08, SVEN-L10 |
| Personvern og drift | Vilkår og personverntekst beskriver faktisk behandling, lagring og sletting; chat, kø, feil og kostnader overvåkes. | SVEN-L09 |

Ingen synlig konto-, kapasitets- eller betalingsfunksjon kan leveres med simulert bekreftelse. En eksisterende synlig funksjon kan bare tas ut av lanseringsomfanget etter en uttrykkelig avklaring med Simen; fristen alene er ikke grunnlag for å skjule en uferdig funksjon.

Autonom læring i produksjon, en komplett historisk kildekatalog, ny generell analyseeditor utover dagens prosjekt- og versjonsfunksjoner og markedsføring som hevder generell overlegenhet over andre AI-produkter legges etter første lansering. Eksisterende avgrensede scenarioer erstatter ikke kommunens formelle budsjettverktøy. Nye integrasjoner, nye filformater og nye funksjonsområder tas ikke inn i denne perioden.

## Beslutninger og åpne produktvalg

| Valg | Status | Ansvar og frist |
| --- | --- | --- |
| Både gratis og betalt versjon | Bekreftet av Simen 26. november. | Inngår i alle relevante konto-, kvote- og betalingstester. |
| Pris, valuta, faktureringsperiode og visning av eventuell merverdiavgift | Simen bekreftet 26. november: 314 NOK eks. mva. per måned. Avgiftsberegning og endelig totalpris skal fremgå ved kjøp. | Inngår i SVEN-L06. |
| Inkludert kapasitet, periode og funksjons-/modelltilgang for hvert nivå | Godkjent av Simen 2. desember: gratis én ramme per Oslo-måned/Sonnet; betalt åtte rammer per abonnementsperiode/Sonnet og Opus. Internt tilsvarer én ramme 1 USD modellkostnad. Ubrukt inkludert kapasitet overføres ikke. | Fastsatt; faktisk kvoteaktivering kontrolleres i SVEN-L05/SVEN-L08. |
| Kjøp av ekstra kapasitet, pris, utløp og overføring til ny periode | Godkjent 2. desember: 49 NOK eks. mva. per ramme uten utløp; kan kjøpe flere rammer samtidig. Ekstrasaldo beholdes ved nedgradering, med kontotypens modelltilgang. | Antallsvalg og serverberegning er klargjort; betaling følger SVEN-L06. |
| Globalt driftsbudsjett og administratorbruk | Avklart 3. desember: ingen global app-/Anthropic-månedsgrense; administrator bruker Sven uten kvote. Kundegrensene beholdes. | Uttrykkelig `globalMonthlyNano: null` og `adminUnlimited: true`; serverbekreftet, aktiv adminrolle kreves. |
| Mobilklientens kilde og funksjonsinventar | Bekreftet 26. november: privat Sites-repo, `preview/sven-cost`, commit `55bfa030951d4736a0c06e50eb62e35a387f7640`, rot `dist/`. Se [inventaret](sven-mobilinventar.md). | SVEN-L01 lukket; samlet produksjonspakke gjenstår i SVEN-L08. |
| Mobiladresse og forside | Simen bekreftet 1. desember: mobilklienten på `/mobil/`, med automatisk videresending når forsiden åpnes fra en mobiltelefon. Desktop beholder dagens forside. | Inngår i SVEN-L08 og mobilkontroll før lansering. |

Demoens 100 000 tokens og påfyll på 25 % er ikke vedtatte lanseringskvoter. Priser og produktvilkår skal ikke utledes fra disse tallene. Åpne prisvalg stopper ikke arbeid med kontoer, lagring og konfigurerbare kvoter.

## Arbeidsliste

Status 3. desember: Konto, privat lagring, avregning, køvern, samlet pakking, abonnementsside og driftskontroll er implementert og lokalt prøvd. Kapasitet, modelltilgang og kjøp av flere påfyllsrammer er godkjent. Simen har valgt ingen global månedsgrense og kvotefri administratorbruk. Kvotemotoren støtter nå dette uten å fjerne kundekvoter, måling eller vern mot dobbeltstart og uavklart forbruk. Produksjonsaktivering, faktisk kundebackup, ekte modell-/e-post-/køflyt, fysisk mobilkontroll og faglig pilot gjenstår. Betalingskoblingen i SVEN-L06 tas fortsatt til slutt og krever et tilkoblet Stripe-testmiljø. Ingen reell betalingsflyt er implementert eller utgitt ennå. Grønn GitHub-kontroll for `5767cea` er bekreftet 3. desember; nye kontroller kjøres for den oppdaterte kvotemotoren.

Codex utfører implementering og automatiserte kontroller i aktive arbeidsøkter. Simen avklarer kommersielle vilkår og organiserer faglig vurdering og pilotbruk. Hver ferdig oppgave skal ha dato, kodeversjon og kontrollbevis; en avkryssing alene erstatter ikke beviset. Kundeopplysninger og private testdialoger lagres utenfor det offentlige repoet.

### SVEN-L01 Mobilkilde og lanseringsinventar

**Frist:** 27. november. **Avhengigheter:** Tilgang til mobilklientens kanoniske kilde. **Status:** Ferdig 26. november, kontrollert mot `55bfa030951d4736a0c06e50eb62e35a387f7640`.

- [x] Registrer repo, ref og commit for mobilklienten, og dokumenter bygg og kobling til serveren.
- [x] Kartlegg skjermene, handlingene og funksjonsbetingelsene; avstem inventaret over mot klientkilden og representative nettleserkontroller.
- [x] Registrer integrasjoner og miljøavhengigheter uten hemmelige verdier; skill mellom kildebetingelser og bekreftet produksjonsaktivering.
- [x] Bekreft at klientartefakten kan pakkes fra den registrerte commiten, uten en udokumentert lokal `dist`-mappe. Samlet produksjonspakke kontrolleres i SVEN-L08.

Bevis: [klientgrunnlag, funksjonsinventar og kontroller](sven-mobilinventar.md). Deling og visningene for offentlige finanser er eksisterende funksjoner som inngår i ferdigstillingen.

### SVEN-L02 Vilkår for gratis og betalt versjon

**Frist:** Før SVEN-L05 og SVEN-L06 ferdigstilles. **Avhengigheter:** Simens produktvalg og målt kostnadsgrunnlag. **Status:** Kapasitet, modelltilgang og påfyllsvilkår godkjent 2. desember. Kjøps-/refusjonsvilkår fullføres med betalingskoblingen.

2. desember har Simen godkjent forslaget og bedt om flere rammer i samme kjøp. Vilkårene er samlet i én kilde og abonnementssiden viser gratis én kapasitetsramme/Sonnet, betalt åtte rammer/Sonnet og Opus til 314 kr eks. mva., og påfyll 49 kr eks. mva. per ramme uten utløp. Antallsvalg 1–100 viser totalpris; serveren beregner pris og kapasitet fra antallet. Kjøp er fortsatt stengt. Fjord Insight AS, org.nr. 938 411 247, er bekreftet som juridisk tilbyder. Den 3. desember valgte Simen bort global app-/Anthropic-månedsgrense og ba om kvotefri administratorbruk. Tilbudsdefinisjonen aktiverer ikke modellkjøring eller betaling.

- [x] Registrer pris, faktureringsperiode og valuta: 314 NOK eks. mva. per måned, bekreftet 26. november. Avgiftsvisning verifiseres i kjøpsflyten.
- [x] Definer kvoteperiode, inkludert kapasitet, modellvekting og funksjonstilgang per nivå.
- [x] Avklar om ekstra kapasitet selges ved lansering, og hvilke saldo-/utløpsvilkår som gjelder.
- [ ] Definer virkningen av oppgradering, oppsigelse, mislykket betaling og eventuell refusjon på tilgang og saldo.

### SVEN-L03 Kundekontoer og tilgangsskille

**Frist:** 27. november. **Avhengigheter:** Kan bygges mens SVEN-L01 og SVEN-L02 avklares. **Status:** Implementert og lokalt verifisert 26. november; produksjonsaktivering kontrolleres i SVEN-L08.

- [x] Registrering, e-postbekreftelse, innlogging, utlogging og kontogjenoppretting fungerer mot en kundetjeneste, adskilt fra administratortilgang.
- [x] Serveren kontrollerer eierskap til samtale-, prosjekt-, fil- og jobbregistre samt Svens resultater/status, også ved gjenopptak. Selve innholdet lagres i SVEN-L04.
- [x] To kontoer, utlogget bruker og utløpt økt er testet direkte mot API-et; kunnskap om en annen brukers ID gir ikke tilgang.
- [x] Kontotypen leses fra serveren og kan ikke settes til betalt av klienten. Serverkvoter er koblet inn i SVEN-L05; faktisk betalingsaktivering gjenstår i SVEN-L06.

Bevis: [kundekontoer, oppsett og kontroller](sven-kundekontoer.md). Testene bruker ekte økter og passordhashing; e-postlevering og modellrespons er kontrollert erstattet. Ingen produksjonsaktivering er utført.

### SVEN-L04 Varig lagring og sletting

**Frist:** 30. november. **Avhengigheter:** SVEN-L03. **Status:** Implementert og lokalt verifisert 26. november; produksjonsaktivering og driftsbackup følger SVEN-L08/SVEN-L09.

- [x] Samtaler, prosjekter, vedlegg, leveranseversjoner og følgevalg lagres med eierskap og hentes på en annen enhet.
- [x] Jobblageret er uten cache-TTL; nye serverinstanser og tømt offentlig cache mister ikke lagrede eller pågående kundeoppdrag. En faktisk produksjonsutrulling verifiseres i SVEN-L08.
- [x] Lokal testkonto importeres ikke automatisk; klienten forklarer eksport og bevaring i gammel preview. Domeneovergang krever ny innlogging, samme serverlager og fullført/eksportert lokal utboks.
- [x] Sletting av innhold og konto er prøvd, også under arbeid; kømeldinger og gamle nettleserversjoner kan ikke gjenopprette slettet kundeinnhold.
- [x] Kryptert sikkerhetskopi og gjenoppretting er prøvd i separat testdatabase; en nyere slettelogg håndheves på en eldre kopi. Daglig produksjonskopi og oppbevaring aktiveres i driftssteget.

Bevis: [lagringsformat, synkronisering, sletting, backup og kontroller](sven-lagring.md). Nettleserkontrollen omfatter to enheter for samme konto og en separat fremmed kunde; modell og e-post er kontrollert erstattet.

### SVEN-L05 Forbruksregnskap og kvoter

**Frist:** 1. desember. **Avhengigheter:** SVEN-L03; sluttverdier fra SVEN-L02. **Status:** Kvotemotor og mobilkobling implementert og lokalt prøvd 26. november. Kommersiell konfigurasjon, reell oppgradering og produksjonskontroll gjenstår.

- [x] Serveren reserverer før fakturerbart arbeid og avstemmer faktisk modell-, cache-, søke- og visuelt filforbruk. Serververktøyenes inputreserve er et estimat; uventet overforbruk registreres fullt og stanser nye kall.
- [x] Konfigurerbare gratis-/betalingsgrenser, modellvalg, abonnementsperiode og ekstrasaldo håndheves mellom enheter og samtidige forespørsler. Faktiske produktverdier er ikke aktivert.
- [x] Gjenopptak, avbrudd, avvisning og ukjent forbruk er prøvd med reell SSE-parser og kontrollert transport. Ukjent måling beholder reservasjonen og leverandør-ID når den finnes; samme registrerte forbruk belastes én gang.
- [ ] Mobilen viser kvotestopp, reservasjoner og samme jobb etter intern testoppgradering. Gjenopptak etter et faktisk abonnementskjøp gjenstår i SVEN-L06.
- [x] Kundegrenser og valgfri global grense er prøvd mellom instanser og kunder; mobilmåleren henter serverdata. Valget 3. desember er ingen global grense og kvotefri admin. Live kalibrering inngår i SVEN-L10.

Bevis og begrensninger: [forbruk, perioder, prisforslag og kontroller](sven-kvoter.md). Testbudsjett og intern tilgangsendring er ikke et betalingsbevis.

### SVEN-L06 Betaling og abonnement

**Frist:** Etter øvrig produktarbeid og før SVEN-L12 den 9. desember. **Avhengigheter:** SVEN-L02, SVEN-L03 og SVEN-L05. **Status:** Abonnementssiden er implementert og lokalt kontrollert 1. desember. Betalingskoblingen tas fortsatt til slutt etter Simens prioritering. Månedlig pris, kapasitet, modelltilgang og påfyllsvilkår er bekreftet 2. desember; antallsvalg og serverberegning er klargjort før kjøp åpner. Checkout, produktpris og betalingswebhook er ikke opprettet.

- [x] Abonnementssiden sammenligner gratis og betalt versjon og viser 314 NOK eks. mva. per måned. Innloggede kunder ser faktisk tilgang, modeller, forbruk, reservasjoner, ekstrasaldo og periode fra serveren. Kjøp og administrasjon er tydelig utilgjengelig frem til betalingskoblingen er klar.
- [x] Legg inn fastsatt inkludert kapasitet, modelltilgang og påfyllsvilkår, med antallsvalg og serverberegnet pris/kapasitet for flere rammer. Kjøp venter fortsatt på betalingskoblingen.
- [x] Klargjør separate Sensitive-felt for `STRIPE_SECRET_KEY` i Vercel Preview og Production. Opprettet og kontrollert 4. desember; begge er tomme og avventer test-/produksjonsnøkkel. Dette er ikke et ferdig betalingsoppsett.
- [ ] En gratiskonto kan kjøpe abonnement og få riktig tilgang etter en bekreftet hendelse fra betalingsleverandøren.
- [ ] Signaturkontroll og idempotent behandling dekker duplikate, forsinkede og omordnede betalingshendelser.
- [ ] Oppsigelse, fornyelse og betalingsfeil gir riktig tilgang og kapasitetsperiode.
- [ ] Dersom påfyll tilbys, krediteres faktisk kjøpt kapasitet én gang og synkroniseres mellom enheter.
- [ ] Testbetaling og produksjonsoppsett er kontrollert; klientretur fra betaling alene kan ikke aktivere abonnement.

Bevis: [abonnementsside og nettleserkontroll](sven-kvoter.md#abonnementsside). Konto-/tilgangsendringer i testoppsettet er ikke betalingsbevis. Neste produktarbeid er SVEN-L08: samlet pakke og komplett brukerreise, med betaling til slutt.

### SVEN-L07 Kø og samtidige modellkall

**Frist:** 2. desember. **Avhengigheter:** Eierskap fra SVEN-L03 ved integrasjon. **Status:** Køvern og forbruksbehandling implementert/lokalt prøvd 26. november; faktisk køutrulling følger SVEN-L08.

- [x] Reserver jobber atomisk på tvers av serverinstanser med databaselease og tokenkontroll ved skriving.
- [x] Gjenta reproduksjonen fra gjennomgangen: To instanser behandler samme jobb samtidig. Før retting startet begge modellkallet; etter retting starter bare én. Prøvd i lagringskontrollen 26. november.
- [x] Gjentatt kølevering, lease-utløp, avbrudd, gjenopptak og allerede fullført jobb er testet med samme jobb-ID og kontrollerte feil.
- [x] Uavklart kundemodellkall gjentas ikke automatisk. Reservasjon og tilgjengelig delmåling bevares til bekreftet avstemming; køgjenlevering starter ikke et nytt betalt kall.

Grunnlag: [forespørselslageret](../server/sven/preview-requests.mjs) og [køarbeideren](../scripts/sven/queued-preview.mjs).

### SVEN-L08 Komplett mobilflyt og produksjonspakke

**Frist:** 3. desember. **Avhengigheter:** SVEN-L01, SVEN-L03 til SVEN-L05 og SVEN-L07. Øvrig produktarbeid kan ferdigstilles før betalingskoblingen i SVEN-L06. **Status:** Samlet pakking og lokal brukerreise implementert 1. desember; live modell, ekte e-post og faktisk plattformutrulling gjenstår.

- [x] Klient, chat-, fil-, følge- og arbeidsruter inngår i én repeterbar pakke med registrerte refs og filkontrollsummer. `/mobil/`, telefonvideresending og retur fra konto/e-post er prøvd lokalt. Produksjonsruter krever eksplisitt aktivering og ordinær kundetilgangskontroll.
- [ ] Koble den verifiserte samlede pakken til publiseringsløpet, og kontroller faktisk runtime, køtrigger, migrering, leveranse og tilbakeføring før produksjonsaktivering. Senere datapublisering må bevare mobil og Sven.
- [ ] Hele reisen registrering → spørsmål → kilder → oppfølging → prosjekt → eksport → gjenåpning fungerer med ekte modellkall.
- [ ] Alle synlige funksjoner i inventaret er koblet til reell serverfunksjonalitet; modellvalg og kontotype er konsistente.
- [ ] Tastatur, kildeåpning, venting, nettverksbrudd, bakgrunnsmodus og avbrudd gir forståelig status uten utilsiktet ny innsending.
- [ ] Alle synlige eksportformater og dokumentredigering er prøvd; original og endret versjon kan åpnes i relevant filprogram.
- [x] Deling viser en fast, valgt analyseversjon, og forhåndsvisningen viser innholdet som mottakeren faktisk får. Lokalt prøvd med figur, gjesteøkt, nedlastet HTML og endring/sletting av originalen.

Bevis, kommandoer og begrensninger: [samlet produksjonspakke](sven-produksjonspakke.md). Alle 195 backendtester og 245 frontendtester består. Lokal komplett brukerreise og de tre eksisterende mobilreisene består med kontrollert modell og lokal køtransport. Delte figurer og PDF-marger er også kontrollert visuelt; dette erstatter ikke live modell/e-post eller faktisk Vercel-kø.

[Preview-oppsettet](sven-preview.md) er kontrollert 1. desember: eksisterende modellnøkkel kan brukes, og separat kundehemmelighet og midlertidig testkvote er lagret bare for Preview. Egen testdatabase og Resend-oppsett mangler. Kontrollen av miljømetadata og HTTP kan kjøres før fakturerbare modellkall. Development er ikke et krav. GitHub-kontrollen for `4983f65` er grønn.

[Publiseringsløpet](sven-publisering.md) er klargjort for samlet pakke, privat CI-kilde og kontroll før domener flyttes. Manuell Preview kan kontrolleres fra PR-grenen før merge, med eget beskyttet miljø og uten produksjonsdatabase eller domeneflytting. En sperre avviser statisk publisering når mobil allerede finnes i produksjon. Backendkontrollen, fem nye publiseringsprøver, actionlint og hele HTTP-verifikatoren mot lokal pakke består. Privat kilde/lesetilgang, Preview-miljøets beskyttelse og faktisk plattformkjøring gjenstår; dette lukker ikke utrullingspunktet over.

### SVEN-L09 Personvern, drift og tilbakeføring

**Frist:** 3. desember. **Avhengigheter:** SVEN-L03 til SVEN-L08. **Status:** Driftskontroll, privat backup og personvernendringer implementert 1. desember; kontofakta og faktisk produksjonsaktivering gjenstår. Se [driftsrutine og kontrollbevis](sven-drift.md).

- [ ] Personvern og vilkår dekker kundekonto, samtaler, vedlegg, AI-leverandør, betaling, lagringstid og faktisk sletting.
- [x] Klienten og personvernteksten beskriver private vedlegg. Tillatte loggfelter utelater privat dialog, filnavn og rå feiltekst; kontrollert med injisert privat testinnhold.
- [x] Delingsdialogen forklarer mottakerkrets og faste kopier. Frivillige politiske profilfelt krever eget samtykke med versjon og servertidspunkt. Tilbaketrekking tømmer feltene atomisk og håndheves også ved gjenoppretting.
- [x] Chat-/køhelse, fastlåste jobber, modellfeil, kostnader og fersk backup inngår i den nye overvåkingen. Kømålingen bruker samme krypterte konsument uten modellkall. Faktisk utrulling og alarmkontroll følger produksjonsaktiveringen.
- [x] Administrator kan bruke jobb-ID og databasebasert nødstopp, med passordbekreftelse og revisjonslogg. Egen kostnadssperre og uavklarte reservasjoner overlever gjenåpning.
- [x] Lokal tilbakeføringsøvelse mellom to samlede pakker bevarer innhold, originalfil, saldo og uavklart forbruk. Gammel kode prøves med sin egen modellaktivering av; arbeideren svarer 503 uten kvittering. Faktisk beredskapsdeployment og produksjonskontroll gjenstår ved utrulling.

Privat Blob-mål er opprettet og prøvd mot den faktiske tjenesten med syntetisk kopi, kontrollert utløp, nektet anonym tilgang og isolert gjenoppretting. Daglig cron, tilbakelesing, konto-/kvotegjenoppretting, retensjon og gjenoppretting med fersk slettelogg er implementert. Juridisk tilbyder/behandlingsansvarlig er Fjord Insight AS, org.nr. 938 411 247, bekreftet 2. desember. Standardavtaler og overføringsbestemmelser er dokumentert. Global app-/Anthropic-grense er valgt bort av Simen 3. desember og er ikke et lanseringskrav. Betalingsvilkår fullføres sammen med betaling til slutt. Første produksjonskopi og faktisk driftsaktivering skal kontrolleres på godkjent leveranse.

2. desember er [leverandørgrunnlag og faktisk produksjonsstatus](sven-leverandorer.md) dokumentert. Standard-DPA-ene inngår i tjenestevilkårene; det er ikke lagt inn krav om en ekstra generell signeringsrunde. Juridisk tilbyder er bekreftet av kontoeier. Faktisk leverandørgrense er ikke satt. Produksjonens gamle `/api/health` svarer 200, mens de nye Sven-driftsrutene fortsatt svarer 404. Derfor er første produksjonskopi og ny alarmkjede fortsatt utrullingskontroller, ikke ferdigmeldt drift.

**Presisering om testmiljø:** Et bestemt GitHub Preview-miljø, en Development-nøkkel eller en bestemt isolert database er ikke selvstendige lanseringskrav. Den nødvendige kontrollen er en avgrenset, dokumentert full brukerreise med ekte modell, e-post, runtime og kø før lansering. Oppsettet over er ett mulig gjennomføringsløp og kan forenkles uten å fjerne selve kontrollen.

### SVEN-L10 Lanseringskandidat og kvalitetskontroll

**Frist:** 4. desember. **Avhengigheter:** SVEN-L08 og SVEN-L09. **Status:** Åpen.

- [ ] Backend-, frontend-, bygg- og relevante ende-til-ende-kontroller består på registrert kodeversjon.
- [ ] Gratis og betalt brukerreise er prøvd i Safari på iPhone og Chrome på Android, med enhet og nettleserversjon registrert.
- [ ] Tastatur, fokus, skjermleserens viktigste kontroller, redusert bevegelse og smal mobilbredde er kontrollert.
- [ ] Faktiske Sven-svar fra et på forhånd fastsatt spørsmålssett er fagvurdert mot originalkilder. Bruk eksisterende utviklingssaker og pilotens kommuneoppgaver; dokumenter utvalg og modell.
- [ ] Det er ingen åpne kritiske tall-/kildefeil, datalekkasjer eller feil i tilgang/belastning. Datagap og manglende verdier behandles korrekt.
- [ ] Faktisk svartid, feilrate og leverandørkostnad er registrert, også for avbrutte oppdrag og begge modellvalg dersom begge tilbys.
- [ ] En delt versjon er prøvd i en ny gjesteøkt; den endres ikke med originalen og gir ikke tilgang til andre samtaler eller prosjektfiler. Filtrering av aktivt innhold og kildeprotokoller er kontrollert.

Det eksisterende [utviklingssettet](../evaluation/sven/README.md) er ikke et uavhengig grunnlag for generelle konkurransepåstander. Bruk eksisterende [nettlesertest](../web/browser-tests/startup-intro.mjs) som kontroll av forsiden; den erstatter ikke tester av Sven-flyten.

### SVEN-L11 Pilot og retting

**Frist:** 8. desember. **Avhengigheter:** SVEN-L10. **Status:** Åpen.

- [ ] Noen få brukere prøver den registrerte lanseringskandidaten uten løpende veiledning; Simen organiserer deltakelsen.
- [ ] Pilotoppgaven gjennomføres: Finn relevante kommunale kostnadsavvik, etterprøv sammenligningen, undersøk forklaringer, formuler spørsmål til administrasjonen og lagre eller eksporter resultatet.
- [ ] Prøv også en gratiskonto som når kvoten og oppgraderer uten å miste historikk eller starte analysen dobbelt.
- [ ] Registrer fullføring, misforståelser og feil. Rett alvorlige feil og kontroller berørte flyter på nytt.

### SVEN-L12 Endelig kontroll før merge

**Frist:** 9. desember. **Avhengigheter:** SVEN-L01 til SVEN-L11. **Status:** Åpen.

- [ ] Alle påkrevde oppgaver har kontrollbevis for versjonen som skal lanseres; ingen alvorlige feil er åpne.
- [ ] Produktvilkårene er fastsatt, og gratis og betalt funksjonalitet stemmer med dem.
- [ ] Utrullingsartefakt, konfigurasjon og klient-/serverversjoner er registrert; tilbakeføring og overvåking er klare.
- [ ] Lanseringsbeslutningen er registrert før PR-en gjøres klar og merges. Kalenderdato og grønn CI alene er ikke ferdigkriterier.

### SVEN-L13 Lansering og produksjonskontroll

**Frist:** 10. desember. **Avhengigheter:** SVEN-L12. **Status:** Åpen.

- [ ] Merge og publiser versjonen som besto SVEN-L12.
- [ ] Kontroller offentlig side, registrering, innlogging, chat, kilder, lagring og eksport på produksjonsdomenet.
- [ ] Kontroller gratisgrenser, betalingsoppsett og abonnementstilgang med avklart testmetode.
- [ ] Følg feil, kø, ventetider og kostnader gjennom lanseringsdagen; registrer og håndter avvik.

## Kontrollbevis

Fyll inn dato, eksakt kodeversjon, metode/enhet, resultat og lenke eller privat referanse før en oppgave lukkes. Ved nye kodeendringer skal relevante berørte kontroller gjentas. Dokumentendringer alene krever kontroll av tekst, oppgavereferanser og lenker.

| Oppgave | Dato og kodeversjon | Kontroll og resultat | Bevis |
| --- | --- | --- | --- |
| SVEN-L01 | 26. november 2026; klient `55bfa030951d4736a0c06e50eb62e35a387f7640` | Kilde og arkiv bekreftet; 13 skript, 20 ressurslenker, 27 ruter og fast delingskopi kontrollert lokalt. | [Kontrollgrunnlag](sven-mobilinventar.md) |
| SVEN-L03 | 26. november 2026; klientbaselinen klargjort med kundekobling fra denne PR-en | Konto-API, e-postbekreftelse/gjenoppretting, to kundeøkter, eierskap, Sven-ruter, migrering og mobilreise kontrollert i isolert PostgreSQL. Produksjonsaktivering gjenstår i SVEN-L08. | [Kontrollgrunnlag](sven-kundekontoer.md) |
