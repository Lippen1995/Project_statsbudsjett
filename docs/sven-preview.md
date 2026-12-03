# Preview-kontroll før lansering

Preview-testen bruker **Fjord Insight / fellestall**, prosjekt `prj_UCZp0PnkkoWMO6EJsLHW3y787ALp`. Den skal ikke flytte produksjonsdomener eller merge PR #90. Mobilen skal ligge på `/mobil/`. Bruk [den samlede pakken](sven-produksjonspakke.md), med kontrollert klientref, serverref og filinventar.

## Bekreftet oppsett 1. desember 2026

GitHub-kontrollen for `4983f65` besto: [kjøring 46689280116](https://github.com/Lippen1995/Project_statsbudsjett/actions/runs/46689280116). Den koden har også bestått den lokale pakkereisen. Dette er fortsatt ikke en gjennomført liveprøve på Vercel.

| Variabel | Preview-status | Merknad |
| --- | --- | --- |
| `SVEN_ANTHROPIC_API_KEY` | Finnes | Eksisterende Sensitive-variabel for Production/Preview. Development er ikke nødvendig. |
| `FELLESTALL_CUSTOMER_AUTH_SECRET` | Opprettet for Preview | Separat tilfeldig serverhemmelighet, lagret Sensitive uten å skrive ut verdien. |
| `FELLESTALL_SVEN_QUOTAS` | Opprettet for Preview | Midlertidig testbudsjett, beskrevet nedenfor. |
| `DATABASE_URL` | Mangler for Preview | Eksisterende variabel gjelder bare Production. Testen trenger egen database. |
| `RESEND_API_KEY` | Mangler for Preview | Må konfigureres før registrering og gjenoppretting kan prøves med levering. |
| `FELLESTALL_CUSTOMER_EMAIL_FROM` eller `FELLESTALL_EMAIL_FROM` | Mangler for Preview | Må være en faktisk verifisert avsender. |

Vercel-prosjektet har ingen direkte Git-kobling og publiseres fra CI. API-et avviste derfor grenspesifikke Preview-variabler. De to nye variablene er i stedet avgrenset til Preview-miljøet; de gjelder også andre fremtidige Preview-utrullinger i dette prosjektet. Production-variablene er ikke endret. Innstillingene tas i bruk ved en ny Preview-utrulling.

Testkvoten har en samlet grense på **2 USD per måned**, samme testgrense for gratis/betalt konto, bare Sonnet og maks **4 096 outputtokens per kall**. Dette er et midlertidig prøvingsoppsett, ikke vedtatt kundekapasitet, pris eller modelltilgang ved lansering. Grensen håndheves av det eksisterende serverregnskapet; et separat leverandørtak er ikke dokumentert her. En faglig prøve med flere spørsmål og nettverktøy trenger et avklart testbudsjett. Betaling er ikke koblet til.

## Gjenværende eksternt oppsett

Kontrollert på nytt 3. desember: Preview mangler fortsatt databasekobling, Resend-nøkkel og verifisert avsender. Vercel-prosjektet har ingen tilkoblet database-/e-postconnector tilgjengelig gjennom dagens verktøy. Ingen hemmelighet er hentet ut eller kopiert fra Production. Production har nå et uttrykkelig oppsett uten global månedsgrense og med kvotefri admin etter Simens valg; dette endrer ikke Previewens midlertidige 2 USD-budsjett. Det erstatter heller ikke ekte testmiljø eller full brukerreise.

1. Opprett en isolert, tom Neon-testdatabase eller en gren med bare skjema. Ikke kopier produksjonsdata eller gi Preview produksjonsforbindelsen. Bruk egen databasebruker. Kontroller prosjekt, gren og database før forbindelsen lagres som `DATABASE_URL` bare for Preview.
2. Legg inn Resend-nøkkel og verifisert avsender for Preview. Avklar mottaker før det sendes bekreftelses- eller gjenopprettingspost til en person.
3. Kontroller miljømetadata på nytt. En ny Development-nøkkel er ikke en del av denne listen.
4. Utrull den verifiserte samlede pakken som Preview. Registrer utrullings-ID, konkret URL, kodeversjon og digest. Ikke aktiver produksjon eller flytt domener. Køtrigger, kunde-API og Sven må inngå i samme leveranse.
5. Kjør HTTP-kontrollen nedenfor før modellprøven. Deretter prøves faktisk registrering, e-postretur, et kildebelagt spørsmål, kølevering, avregning, lagring, eksport og gjenåpning. Registrer faktiske resultater; en bestått HTTP-kontroll lukker ikke disse punktene.

Neon er allerede installert i Vercel-teamet. En direkte Neon-forbindelse i denne arbeidsøkten er foreslått, men er ennå ikke bekreftet tilkoblet. Databaseoppretting er derfor ikke utført. Den tilgjengelige Vercel-forbindelsen kan lese installasjonen, men tilbyr ikke opprettelse av Neon-grener. Resend-oppsettet er etterspurt i Vercel, uten å be om nøkkelverdier i chatten.

## Kontroller uten modellkall

```sh
node scripts/deploy/sven-preview-check.mjs metadata /privat/miljømetadata.json
node scripts/deploy/sven-preview-check.mjs http /privat/verifisert-preview.json
```

Miljøfilen skal inneholde riktig `projectId` og `envs` fra Vercel, med kun navn, type, målmiljø og eventuell gren. Verdier skal utelates. Kontrollen regner ikke en Production-variabel eller en annen grens variabel som tilgjengelig i denne Previewen. Den kontrollerer tilordning, ikke hemmelighetens gyldighet eller databaseisolasjon.

HTTP-filen er en operatørverifisert beskrivelse hentet fra Vercels faktiske utrullingsmetadata: `projectId`, `id`, `url` med full HTTPS-origin, `readyState: "READY"` og `target: "preview"`. Bekreft målmiljøet i Vercel før beskrivelsen skrives. En manuelt redigert fil er ikke et uavhengig bevis på riktig utrulling. Kontrollen avviser feil prosjekt, Production og utrygge URL-er før den gjør forespørsler.

Previewen er beskyttet av Vercel Authentication. Bruk Vercels beskyttede tilgang eller en eksisterende `VERCEL_AUTOMATION_BYPASS_SECRET` i prosessmiljøet når HTTP-verktøyet kjøres. Hemmeligheten skal ikke i argumenter, rapporter eller kildekode. En 401/403 fra forsiden stopper resten av kontrollen. Beskyttelsen skal ikke deaktiveres.

HTTP-kontrollen prøver desktopforside, telefonvideresending med parametere, iframe-unntaket, `/mobil/`, tilgjengelig kunderegistrering/gjenoppretting, avvist gjesteøkt/chat/fil/følgeoppslag og 404 for ukjent Sven-rute. Kunde-API-et kan initialisere det additive kundeskjemaet ved første forespørsel; derfor må databaseisolasjonen være kontrollert først. Verktøyet oppretter ingen konto og sender ikke e-post eller modellspørsmål. Rapporten inneholder ingen responsinnhold eller nøkkelverdier og sier uttrykkelig at modell, e-postlevering og kø ennå ikke er verifisert.

Verktøyet er prøvd med ti HTTP-kontroller mot den eksisterende lokale rene pakken fra `4983f65`; alle besto. Modell, e-post og plattformtransport var fortsatt lokale erstatninger i denne prøven. Tre nye automatiserte kontroller dekker miljøskille, feil prosjekt/Production, URL-validering, plattformbeskyttelse og utelatelse av hemmeligheter fra rapporten.
