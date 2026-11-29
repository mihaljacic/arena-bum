# Arena Bum

Online 3D party igra za do 4 igrača u stvarnom vremenu. Svaki igrač bira jednog od 20 likova, ima 100 života i zakrivljenim reketom brani svoju stranu arene od hrpe loptica (do 18 odjednom). Kad ostaneš bez života, tvoja strana postaje zid, a zadnji igrač koji ostane pobjeđuje.

## Power-upovi

Povremeno se pojave u areni. Loptica poprimi boju igrača koji ju je zadnji udario, a power-up koji ta loptica pogodi dobiva taj igrač.

| | Power-up | Učinak |
|---|---|---|
| 📏 | Veliki reket | tvoj reket je 50 % duži (8 s) |
| 🔻 | Mali protivnici | reketi protivnika se smanje (6 s) |
| 🛡️ | Štit | zid preko tvog gola (6 s) |
| ❤️ | +5 života | (najviše 120) |
| ✨ | Dodatne loptice | četiri nove loptice prema protivnicima |
| ❄️ | Zamrzavanje | protivnici su upola sporiji (4 s) |
| ⚡ | Brzi reket | tvoj reket je brži (8 s) |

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
- `game.js`: logika igre (fizika, botovi, životi), izvodi se na poslužitelju
- `db.js`: spremanje igrača i rezultata u JSON datoteku
- `public/index.html`, `client.js`, `style.css`: igra (3D prikaz pomoću Three.js)
- `public/characters.json`: popis 20 likova (ime, boje, dijelovi)
- `public/chars3d.js`: gradnja i animacija 3D likova
- `public/admin.html`: admin panel
