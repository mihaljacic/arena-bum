# Arena Bum

Online 3D party igra za do 4 igrača u stvarnom vremenu. Svaki igrač bira jednog od 20 likova, ima 100 života i iz svog prstena brani svoju stranu arene od hrpe loptica (do 18 odjednom). Kad ostaneš bez života, tvoja strana postaje zid, a zadnji igrač koji ostane pobjeđuje.

## Igre

Domaćin sobe bira igru (ili 🎲 Nasumično, svaki put druga). Sve igre su za 2-4 igrača, prazna mjesta popune botovi (lagan, srednji, težak).

| | Igra | Cilj | Akcija |
|---|---|---|---|
| 🛡️ | **Obrana** | brani svoj gol od hrpe loptica iz svog prstena (100 života) | udarni val |
| 🥋 | **Sumo** | izguraj protivnike s okrugle platforme koja se smanjuje (3 života) | trzaj |
| 💎 | **Lov na kristale** | skupi najviše kristala u 60 s; trzajem protivniku izbiješ do 3 kristala | trzaj |
| 💣 | **Vruća bomba** | bomba prelazi dodirom; kad eksplodira, njezin držač ispada | trzaj |
| 🧱 | **Pod koji se ruši** | pločice pucaju pod nogama; rupe se vraćaju sve sporije; zadnji na nogama pobjeđuje | skok |
| 🎨 | **Oboji arenu** | oboji najviše poda svojom bojom u 60 s | mrlja boje |

**Upravljanje u novim igrama:** mišem ili prstom pokažeš kamo lik ide, ili WASD/strelice; razmaknica ili gumb dolje desno je akcija.

## Obrana: kako se igra

- Svaki igrač stoji u svom **prstenu** i brani svoju stranu arene. Loptica koja prođe kroz tvoju stranu oduzima život (kreće se sa 100).
- **Fizika:** loptica se odbija od prstena kao od pravog tijela. Brzina i smjer prstena u trenutku udarca prenose se na lopticu, pa brz zamah mijenja i izlazni kut i brzinu.
- **Udarni val** (razmaknica ili gumb VAL): energija se puni sama i sa svakim odbijanjem. Kad je puna, val odbaci sve loptice oko tebe od tvog gola i one postanu tvoje.

## Power-upovi (37)

Povremeno se pojave u areni (svakih 3-6 s, do 4 odjednom). Loptica poprimi boju igrača koji ju je zadnji odbio, a power-up koji ta loptica pogodi dobiva taj igrač.

**Za tebe**

| | Power-up | Učinak |
|---|---|---|
| 📏 | Veliki prsten | tvoj prsten je 40 % veći (8 s) |
| ⚡ | Brzi prsten | tvoj prsten se miče brže (8 s) |
| 🛡️ | Štit | zid preko tvog gola (6 s) |
| 🧲 | Magnet | loptice koje idu u tvoj gol skreću prema prstenu (7 s) |
| 👯 | Dvostruki prsten | dobiješ drugi prsten (8 s) |
| 🍯 | Ljepilo | loptica se zalijepi za prsten i poleti prema protivniku (8 s) |
| 🎯 | Snajper | svaka tvoja odbijena loptica ide ravno u gol vođe (8 s) |
| 🧛 | Vampir | svaki gol tvojom lopticom tebi vraća život (10 s) |
| 🔋 | Nabijač | udarni val se puni 3x brže (6 s) |
| 🏛️ | Stupovi | dva stupa čuvaju tvoj gol (8 s) |
| 🐢 | Kornjača | loptice blizu tvog gola su upola sporije (7 s) |
| 🤖 | Autopilot | prsten brani sam (5 s) |
| 🌀 | Portal | loptice iz tvog gola izlaze iz sredine prema protivniku (5 s) |
| 👻 | Nevidljive loptice | protivnici ne vide tvoje loptice (6 s) |

**Odmah**

| | Power-up | Učinak |
|---|---|---|
| ❤️ | +5 života | odmah dobiješ 5 života |
| ✨ | Dodatne loptice | četiri nove loptice prema protivnicima |
| 💖 | Veliko srce | odmah dobiješ 15 života |
| 🎆 | Rafal | tri vruće loptice iz tvog prstena prema protivnicima |
| 💣 | Bomba | velika loptica prema protivniku, gol = −5 života |
| 🦹 | Lopov | ukradeš 3 života vođi |
| 🌧️ | Kiša loptica | šest novih loptica odjednom |
| 🧹 | Čišćenje | nestanu loptice na tvojoj polovici koje idu prema tebi |

**Protiv protivnika**

| | Power-up | Učinak |
|---|---|---|
| 🔻 | Mali protivnici | prstenovi protivnika se smanje (6 s) |
| ❄️ | Zamrzavanje | protivnici su upola sporiji (4 s) |
| 🔄 | Obrnute kontrole | protivnicima lijevo je desno (5 s) |
| 😵 | Ošamućenost | protivnici se ne mogu micati (1,5 s) |
| 🌑 | Mrak | protivnicima se smrači ekran (5 s) |
| 🏋️ | Teški prsten | prstenovi protivnika sporo kreću i koče (6 s) |
| 🎲 | Ludi odskoci | od prstenova protivnika loptica odskače nasumično (6 s) |

**Cijela arena**

| | Power-up | Učinak |
|---|---|---|
| 🏐 | Divovske loptice | sve loptice su velike (8 s) |
| 🔹 | Mini loptice | sve loptice su sitne (8 s) |
| 🚀 | Turbo | sve loptice 50 % brže (6 s) |
| ⏳ | Usporeno vrijeme | sve loptice su sporije (6 s) |
| 🕳️ | Crna rupa | sredina arene privlači loptice (6 s) |
| 🌬️ | Vjetar | vjetar gura loptice prema golu protivnika (6 s) |
| 🔵 | Odbojnici | tri odbojnika u areni ubrzavaju loptice (10 s) |
| 🧊 | Stani! | sve loptice stanu na trenutak (1,2 s) |

## Pokretanje na svom računalu

Potreban je [Node.js](https://nodejs.org) 18 ili noviji.

```bash
npm install
```

```bash
ADMIN_PASSWORD=tvoja-tajna-lozinka npm start
```

- Igra: http://localhost:3000
- Admin panel: http://localhost:3000/admin

## Postavke (varijable okruženja)

| Varijabla | Opis | Zadano |
|---|---|---|
| `ADMIN_PASSWORD` | lozinka za admin panel | `admin123` (**obavezno promijeni**) |
| `PORT` | port poslužitelja | `3000` |
| `DATA_DIR` | mapa za bazu (`db.json`) | `./data` |

## Objava na internetu

Aplikacija treba poslužitelj koji podržava WebSocket i stalno radi, npr. Render, Railway, Fly.io ili vlastiti VPS.

1. Postavi kod na GitHub.
2. Kod pružatelja usluge napravi novi „Web Service” iz repozitorija.
3. Build naredba: `npm install`, start naredba: `npm start`.
4. Postavi varijablu `ADMIN_PASSWORD`.
5. Za trajno spremanje rezultata dodaj trajni disk (persistent volume) i usmjeri `DATA_DIR` na njega.

## Struktura

- `server.js`: HTTP poslužitelj, Socket.IO, sobe i admin API
- `modes/`: pravila igara (`base2d.js` zajednička osnova, `sumo.js`, `crystals.js`, `bomb.js`, `tiles.js`, `paint.js`, popis u `index.js`)
- `game.js`: logika Obrane (fizika, botovi, power-upovi), izvodi se na poslužitelju
- `db.js`: spremanje igrača i rezultata u JSON datoteku
- `public/index.html`, `client.js`, `style.css`: igra (3D prikaz pomoću Three.js)
- `public/characters.json`: popis 20 likova (ime, boje, dijelovi)
- `public/chars3d.js`: gradnja i animacija 3D likova
- `public/powerups.js`: ikone, nazivi i opisi power-upova
- `public/modes.js`, `public/minigames.js`: opisi igara i 3D prikaz novih igara
- `public/admin.html`: admin panel
