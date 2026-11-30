# Yapland Skikerst (PoC)

Eindejaarscampagne 2026: elke klant maakt een eigen versie van de ski-out-of-office,
met logo, kleuren en kerstwens, via één link voor iedereen (`/maak`). Yappa kan ook zelf spellen
opzetten in een kleine admin.

## Lokaal opstarten

Symfony CLI + Docker voor de database.

```bash
cp .env.example .env          # .env gaat nooit mee in git
docker compose up -d          # MySQL 8.4, de Symfony CLI vult DATABASE_URL zelf in
symfony composer install
symfony console doctrine:migrations:migrate -n
symfony console doctrine:fixtures:load -n   # testaccount + twee voorbeeldklanten
symfony server:start -d
```

Admin: `/login`. Het lokale testaccount staat in `src/DataFixtures/AppFixtures.php`.
Een echt account (alleen `@yappa.be`): `symfony console app:user:create naam@yappa.be`.

## Hoe het werkt

- **Klant** (`App\Entity\Client`): naam, logo, drie kleuren, kerstwens, online of niet.
  De URL is `/ski/{token}` met 12 willekeurige tekens: geen klantnaam in URL's of bestandsnamen.
- **Spel** (`templates/ski/play.html.twig`, `assets/ski/game.js`): Twig geeft de instellingen
  door via een `data-config`-attribuut (automatisch ge-escaped). De piste zelf (wereld, fysica,
  tekenen) staat in `assets/ski/slope.js`, de wintervariant van Jeroens Zomerski Hallenberg:
  poortjes, schansen, tuck en remmen, koeien, collega's en de yeti. Het spel bewaart niets in de
  browser, dus spellen van verschillende klanten delen geen gegevens. Salto: tik ↓ in de lucht.
- **Skiërs op de piste** (`App\Entity\Skier`, `assets/skiers.js`): een character creator op
  `/maak` en in de admin, max. 6 skiërs met naam, gezicht, haar, kleding en extra's. De opties
  staan in `Skier::OPTIONS`; `drawSkier` in `slope.js` tekent ze. De server houdt alleen bekende
  waarden over, dus een nieuwe optie vraagt een waarde in `OPTIONS` én een tekening in `drawSkier`.
- **Scorebord** (`App\Entity\Score`): de server kiest een willekeurige naam per bezoeker
  (`App\Service\PlayerNames`), dus geen persoonsgegevens en geen filter nodig.
  Een score wordt geweigerd als hij sneller is dan het spel kan (max. 500 punten per seconde
  sinds het laden) en er gelden max. 20 scores per 10 minuten per IP-adres.
- **Einde campagne** (`app.campaign_ends_at` in `config/services.yaml`): vanaf 1 februari 2027
  geeft elk spel een 404. `symfony console app:scores:purge` wist dan alle scores
  (dagelijks via cron draaien; vóór die datum doet het niets).
- **Handtekening**: op de pagina van een klant staat een kant-en-klaar blok om te kopiëren
  en naar de klant te sturen.
- **Vindbaarheid**: elke spelpagina stuurt `X-Robots-Tag: noindex, nofollow`.

## Eén link: `/maak`

Iedereen krijgt dezelfde link (of QR-code) naar `/maak`. We bewaren geen instellingen, alleen scores.

1. De klant vult logo (een https-link naar een afbeelding op de eigen site, geen upload), kleuren,
   kerstwens en skiërs in, met een live voorbeeld.
2. `App\Service\GameToken` zet alles gecomprimeerd en ondertekend (HMAC met de app secret) in
   één token. De klant krijgt `/spel/{token}` en een iframe-code. Wie aan het token knoeit, krijgt een 404.
3. Scores hangen aan een willekeurig game-id in dat token (`Score::$game`). Aanpassen via
   `/maak?van={token}` houdt het id, dus de nieuwe link heeft hetzelfde scorebord; de oude blijft werken.
4. Het spel staat meestal in een iframe op een ander domein, waar browsers onze cookie niet meesturen.
   Daarom geen sessie: de pagina krijgt een ondertekend ticket (spelernaam + laadmoment) dat met de
   score terugkomt. Elke herlaadbeurt geeft een nieuwe spelernaam.
5. De browser onthoudt het laatst gemaakte spel in localStorage, zodat `/maak` de link en
   "aanpassen" opnieuw toont. Dat is gemak, geen beveiliging.
6. Maken en aanpassen kan tot en met 31 januari 2027 (`app.claim_ends_at`), zolang de spellen online staan.

De cronjobs staan in `etc/crontab`. Elke deploy zet ze tussen markeringen in de crontab van het
Combell-account (`~/.crontab`, gecontroleerd met `crontab -T`), zonder de jobs van andere sites te raken; de vorige staat
daarna in `crontab.before-deploy` naast `www/`. Een `.crontab`-bestand in de subsite leest Combell niet.

Op de server in `deploy/shared/.env`:

```dotenv
DEFAULT_URI=https://skigame.yappa.be
```

De basic auth geldt op de server alleen voor `/admin`, `/login` en `/logout`.

## Huisstijl

Yapland-tokens in `assets/styles/tokens.css` (kleuren, Unbounded + Epilogue), gedeeld door
admin en spel. De kleuren van de klant kleuren enkel wat van de klant is: skiër, vlaggen, knoppen.
