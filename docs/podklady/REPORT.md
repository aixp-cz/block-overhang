# REPORT — Převis

## Co jsem si vybral a proč

Hru **„Převis“**: z n kostek postav věž, která co nejdál přečnívá přes hranu útesu nad propast a nespadne. Pod hrou je skutečná matematická úloha, *block-stacking / overhang problem*.

Proč zrovna tohle:
- Doplňující zadání: má to bavit devítiletého kluka, který má rád hry a LEGO a nesnáší sport. Stavění z kostek s „rekordem počítače“, který jde vyrovnat, tomu odpovídá přímo. Žádný pohyb, žádné soutěžení s jinými dětmi, jen kostky a fyzika.
- V `_experiments` zatím nebylo nic o statice ani o stavění z kostek.
- Úloha má překvapivé jádro, které se dá ukázat i dítěti. Klasická harmonická věž (jedna kostka na patro) **není** nejlepší. Když dovolíte protizávaží vedle sebe, dosáhne věž dál. Dítě to objeví samo tak, že „Rekord počítače“ leží za čarou harmonické věže.
- Šlo o ověřitelnou otázku, ne jen o demo: *trefí jednoduché počítačové hledání optimální věže známé z literatury?*

## Co vzniklo

| Soubor | Co to je |
|---|---|
| `docs/index.html`, `game.js`, `style.css` | hra v prohlížeči: 2–8 kostek, tahání myší i prstem, „držíš to rukama“ → tlačítko **PUSTIT!** → buď oslava, nebo pád do propasti; medaile bronz / stříbro (≥ harmonická věž) / zlato (≥ rekord počítače); nápověda s průhledným obrysem počítačové věže po 3 pokusech; sekce „Pro rodiče a zvídavé“ |
| `docs/physics.js` | stabilita jako lineární program (vlastní simplex fáze 1 v JS), funguje v prohlížeči i v node |
| `docs/rigid.js`, `rigidtest.mjs` | engine tuhých těles pro animaci pádu (port Box2D-Lite) a jeho testy včetně srovnání s LP |
| `docs/selftest.mjs` | 12 testů fyziky (`node docs/selftest.mjs`) |
| `docs/records.js` | spojité rekordy n = 1–13 (ze solveru) |
| `docs/grid-records.js` | herní rekordy na mřížce 1/64 kostky, n = 2–8 |
| `solver/stability.py`, `optimize.py`, `export.py` | Python solver: LP stabilita (scipy linprog), náhodné starty + SLSQP přes polohy i síly |
| `solver/seed_from_paper.py` | oprava n = 5 startem z topologie v článku |
| `solver/topo_search.py` | obecný generátor startů (dvojice kostek v patrech + sloupek), n = 5, 11, 12, 13 |
| `solver/crosscheck.mjs` | křížová kontrola Python LP ↔ JS simplex |
| `solver/gridcheck.mjs` | nejlepší stohy na herní mřížce + kontrola, že jdou postavit „gravitací“ |
| `solver/results.md` | tabulka výsledků včetně srovnání s literaturou |

Spuštění: `cd docs && python -m http.server`, pak otevřít `index.html`. Funguje to i přes `file://`, protože data se načítají jako `<script>`, ne přes fetch.

## Výsledky (doložené)

Model: kostka délky 1 a váhy 1. Na koncích každé styčné plochy působí nezáporné svislé síly. Věž je stabilní, když existují síly, při kterých je každá kostka v rovnováze sil i momentů. Stejný model používá Paterson & Zwick.

| n | harmonická | náš solver | Paterson & Zwick (obr. 3–4) |
|---|---|---|---|
| 3 | 0,9167 | 1,000000 | 1 |
| 4 | 1,0417 | 1,167893 | 1,16789 = (15−4√2)/8 |
| 5 | 1,1417 | 1,267893 → **1,304554** (po opravě) | 1,30455 |
| 6 | 1,2250 | 1,436700 | 1,4367 |
| 7 | 1,2964 | 1,530045 | 1,53005 |
| 8 | 1,3589 | 1,631506 | 1,63151 |
| 9 | 1,4145 | 1,715272 | 1,71527 |
| 10 | 1,4645 | 1,787122 | 1,78713 |
| 11 | 1,5099 | 1,849751 → **1,858779** | 1,85878 |
| 12 | 1,5516 | 1,905045 → **1,925088** | 1,92509 |
| 13 | 1,5901 | **1,974737** | — (v článku není) |

- **Shoda s literaturou** na všechna uvedená místa: n = 2, 3, 4, 6, 7, 8, 9, 10 rovnou, n = 5, 11 a 12 po opravě generátoru startů.
- **Původní selhání:** n = 5, 11 a 12. U n = 5 bylo selhání vidět z čísla samotného. Rekord(5) vyšel přesně jako rekord(4) + 0,1, tedy čtyřková věž podložená jednou kostkou (kostka pod tíhou 4 smí vyčnívat o 1/10). Druhý běh s jiným semínkem dal totéž číslo, takže shoda dvou běhů nic nedokazovala.
- **Příčina selhání u n = 5** nebyla v numerice, ale v generátoru startů. Ten nikdy nevytvořil topologii „dvě kostky vedle sebe na dvou patrech nad sebou“. Jakmile tu topologii dostal (odečtenou z obrázku v článku), našlo SLSQP 1,304555 během 18 náhodných pokusů.
- **Zobecnění opravy:** `solver/topo_search.py` generuje starty z obecné rodiny tvarů: počet kostek v patře 1 nebo 2 a volitelně sloupek protizávaží nahoře. Nic se v ní neodečítá z článku. Bez ruční nápovědy našla n = 5 za 6 s, n = 11 za 30 s a n = 12 za 36 s. Hodnoty pro 11 a 12 potvrdilo druhé semínko. Pro n = 13 dala 1,974737; to v článku není, je to jen náš nejlepší nález.
- **Křížová kontrola:** všech 12 stohů prošlo i JS simplexem ve hře. Každý spadne, když se krajní kostka posune o 0,01, takže rekordy jsou opravdu na hraně.
- **Hra:** zlato jde skutečně dosáhnout. Ověřeno v Playwrightu syntetickým tažením myší: postavené herní rekordy pro n = 3, 4 a 8 vyšly jako „Vyrovnal jsi počítač!“.

## Co nefungovalo nebo bylo špatně

1. **Zlatá medaile byla v první verzi nedosažitelná.** Hra posouvá kostky po 1/64, ale rekordy počítače leží mimo tuto mřížku. Pro n ≥ 4 chybělo 0,006–0,018 kostky při toleranci 0,001. Opraveno tak, že počítač ve hře soutěží na stejné mřížce (`grid-records.js`). Stříbro má toleranci 1/64. Kdybych to nezkontroloval, hra by dítě systematicky trestala za to, že staví dobře.
2. **Solver uvízl** u n = 5, 11 a 12 (viz výše). Opraveno, ale až porovnáním s literaturou. Sám solver nemá jak poznat, že je pod optimem.
3. **Herní rekordy na mřížce jsou dolní odhad.** Prohledává se jen okolí ±1 bodu mřížky kolem spojitého rekordu. Dítě teoreticky může na mřížce najít o kousek lepší věž než „počítač“. To je v pořádku, hra pak napíše „Porazil jsi počítač!“.
4. **Neověřeno na reálném tabletu.** Dotyk jsem testoval jen syntetickými pointer událostmi. Na šířce 400 px je hra hratelná, ale kostky jsou malé.
5. **Připomínky zadavatele k první verzi (opraveno):**
   - *Kostky s výstupky* svádějí k představě, že jsou zacvaknuté. Model přitom počítá s kostkami, které volně leží a jen tlačí. Kostky jsou teď hladké dřevěné hranoly a převis se místo „výstupků“ ukazuje v cm (kostka = 10 cm). Text pro rodiče to vysvětluje.
   - *Jemné posouvání nefungovalo.* Zvednutí kostky hned „usadilo“ celou věž gravitací a puštění ignorovalo výšku kurzoru. Kostka tak skákala do jiné řady a posun šipkami mohl kostku přehodit na vršek. Teď kostka padá z řady pod kurzorem jen na nejbližší oporu, posun šipkami zůstává ve stejné řadě a zvednutí kostky s ostatními nehýbe. Ověřeno v Playwrightu: prostřední kostka věže posunutá o 0,06 zůstala ve 2. řadě a herní rekordy pro 4, 5 a 8 kostek jdou dál postavit na zlato.
   - *Posun kostky ve vrstvě N má vzít i kostky nad ní.* Teď se posouvá celá skupina: všechno, co na kostce leží, přímo i přes další kostky, včetně „mostů“ na dvou kostkách. Když by skupina narazila, ukáže se šedočervený obrys a všechno se vrátí.
   - Poučení: test syntetickým tažením „z krabice na místo“ prošel, ale opravu postavené věže netestoval. Na to přišel až člověk.
   - *Věž se hroutila „naráz“.* Původní animace dávala kostkám náhodné rychlosti a s fyzikou nesouvisela. Nově se pád počítá vlastním enginem tuhých těles (`docs/rigid.js`, port Box2D-Lite). Spadne jen to, co opravdu přepadne, a kostky se kloní přes hrany a narážejí do sebe. O verdiktu dál rozhoduje LP. Na 273 nehraničních náhodných věžích se simulace s LP shodla ve všech případech (`docs/rigidtest.mjs`).
6. **Drobnosti:** knihovnu Planck.js nešlo stáhnout do repozitáře (bezpečnostní kontrola zamítla cizí kód), proto vlastní engine. Padající kostky mizí za krabicí ve spodní části obrazovky.
7. **Proces:** další běh solveru přepsal `raw_results.json` jen pro n ≤ 8 a soubor jsem musel obnovit ze zálohy.

## Kdybych měl další hodinu

- **Hratelnost s dítětem.** Nechat to hrát skutečného devítiletého hráče. Tuhle otázku nejde ověřit simulací: najde dítě protizávaží samo, nebo až s nápovědou?
- **Výzva „Porazíš počítač?“** Úroveň s n = 5, kde herní rekord odpovídá původnímu uvíznutí solveru (1,2679), takže dítě může opravdu vyhrát. Jako příběh: „počítač si myslel, že tohle je nejlepší“.
- **Solver obecně:** ověřit `topo_search.py` pro n = 13–19 proti obrázku 4 v článku. Od n = 20 jsou optimální věže podle článku „nespinální“ (nemonotónní obrys), tam rodina tvarů z `topo_search.py` nestačí.
- **3D tisk:** kostky 1 : 1 a podložka s hranou. Změřit, jak moc tření a nepřesnost tisku posunou skutečný převis proti modelu.
