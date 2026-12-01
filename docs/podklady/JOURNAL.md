# JOURNAL

## 19:56 — start

Zadání: KICKOFF.md (60 minut volnosti) + doplněk od zadavatele: výsledek má bavit devítiletého kluka, který má rád hry a LEGO a nesnáší sport.

Prošel jsem `_experiments` (17 položek): sedmisegmentovky, 6502, piškvorky, čtyřstěny, fronty, rytmy… Nic o statice / stavění z kostek.

## 19:58 — rozhodnutí: „Převis“

Hra + skutečná otázka. Klasický problém *block-stacking / overhang*: jak daleko přes hranu stolu dosáhne věž z n stejných kostek, aby nespadla?

- Jedna kostka na patro → harmonická věž, dosah H_n / 2 (pro 4 kostky 1,042 délky kostky).
- Když smí být víc kostek vedle sebe v jednom patře (protizávaží!), jde to dál. Paterson & Zwick (Overhang, Amer. Math. Monthly 2009) — pro 4 kostky (15 − 4√2)/8 ≈ 1,168. Tohle číslo si chci sám spočítat, ne převzít.

Proč to pro devítiletého kluka:
- Je to stavění z kostek (LEGO), ne sport. Hraje se tahání kostek myší / prstem.
- Má to „rekord počítače“, který se dá zkusit porazit — a otázka, jestli to jde, je opravdu otevřená do té míry, do jaké počítačové hledání nenajde optimum.
- Fyzika je poctivá: stabilita = existence nezáporných svislých sil v rozích styčných ploch (lineární program), ne „těžiště nad hranou“, které u víc kostek v patře neplatí.

Hypotéza k ověření: jednoduché lokální hledání (náhodné posuny + LP kontrola) najde pro n ≤ 8 věže lepší než harmonická a pro n = 3, 4 trefí známá optima (1 a 1,168).

Rozdělení práce (subagenti s menším modelem):
1. `solver/` — Python, LP stabilita + optimalizace, výstup `docs/records.json`.
2. `docs/index.html` — hra „Převis“ v prohlížeči, stejná stabilita v JS, cíle z `records.json`.

## 20:00 — delegace

Spuštěni dva subagenti (Sonnet) paralelně:
- solver: `solver/stability.py`, `solver/optimize.py`, výstup `docs/records.js` + `solver/results.md`.
- hra: `docs/index.html` (+ JS), vlastní mini-simplex v JS, self-test v node.

Sdílená specifikace fyziky je v obou zadáních doslova stejná (kontaktní intervaly, dvě síly na koncích, LP). Riziko: dvě nezávislé implementace se mohou lišit v hraničních případech → ověřím křížově: stohy ze solveru musí projít JS kontrolou a naopak.

## 20:02 — hra hotová (první verze)

Subagent hry odevzdal `docs/index.html`, `physics.js` (vlastní fáze-1 simplex), `game.js`, `style.css`, `selftest.mjs`. Self-test v node 12/12 OK (jedna kostka −0,5 drží / −0,49 padá, harmonické věže 2, 3, 8 drží na hraně a padají po posunu o 0,01).
Mezery dle subagenta: dotyk netestován na reálném zařízení; vytažení kostky ze středu věže nechá horní kostky „spadnout“ místo aby šly s ní; animace pádu bez kolizí kostek mezi sebou.
Čekám na solver.

## 20:09 — solver hotový, křížová kontrola

Solver (Sonnet, ~12 min): n = 1..12, SLSQP přes polohy i síly s pevnou topologií kontaktů + náhodné starty + hill-climbing.
Trefil literaturu: n=3 → 1,000, n=4 → 1,167893 (přesně (15−4√2)/8 = 1,1678932). Zlepšení proti harmonické věži roste: 9 % (n=3), 20 % (n=8), 23 % (n=12).

`solver/crosscheck.mjs`: všech 12 rekordů projde JS simplexem ze hry a každý padne po posunu krajní kostky o 0,01 → dvě nezávislé implementace LP se shodují a rekordy jsou opravdu „na hraně“.

Podezření: n=5 = 1,267893 = rekord(4) + 0,1 přesně. To je „podlož celou čtyřku jednou kostkou“ (kostka pod tíhou 4 smí vyčnívat o 1/(2·5)). Platné, ale nejspíš lokální optimum. Spuštěn další běh (seed 7, 200 s, n ≤ 8).

## 20:11 — nalezená chyba návrhu hry: zlato je nedosažitelné

Hra zarovnává x na 1/64 kostky, rekordy počítače jsou spojité. `solver/gridcheck.mjs` prohledá okolí rekordu na mřížce:
n=4: 1,1679 → na mřížce max 1,1563 (−0,0116); n=5 −0,0179; n=6 −0,0148; n=7 −0,0144; n=8 −0,0065. S tolerancí 0,001 by dítě zlato nikdy nedostalo.
Oprava: hra bere „rekord počítače“ z `docs/grid-records.js` (počítač hraje se stejnou mřížkou); stříbro = harmonická − 1/64. Spojitý rekord zůstává jako vědecký výsledek ve výkladu.
Pozn.: gridcheck hledá jen v okolí ±1 bodu mřížky kolem spojitého rekordu — je to dolní odhad nejlepšího mřížkového stohu, ne důkaz.

## 20:13 — další běh solveru nic nezlepšil

Seed 7, 200 s, n ≤ 8: identické hodnoty. (Pozor: běh přepsal raw_results.json jen pro n ≤ 8 — obnoveno ze zálohy.)
Dvě nezávislá semínka se shodla na n=5 = 1,2679, přesto jsem podezření nezahodil.

## 20:14 — gridcheck + test skutečným tažením

`docs/grid-records.js`: rekordy na mřížce 1/64 pro n=2..8. Každý stoh jde postavit gravitačním pouštěním odspodu (ověřeno `dropLevel`).
Playwright: syntetické pointer události, postaveny rekordy n=3, 4, 8 → „Drží to! … Vyrovnal jsi počítač!“, medaile zlato. Mobil 400 px: hratelné, kostky malé.

## 20:15 — literatura: podezření potvrzeno

Stáhl jsem Paterson & Zwick (arXiv:0710.2357). Obr. 3 a 4 uvádějí optimální převisy pro 2–19 kostek.
Shoda na 6 desetinných míst pro n = 2, 3, 4, 6, 7, 8, 9, 10. Miss: n=5 (1,26789 vs 1,30455), n=11 (−0,009), n=12 (−0,020).
Tzn. hypotéza „lokální hledání trefí optima“ platí jen částečně: pro n ≤ 10 až na jedinou výjimku, a ta výjimka nebyla poznat z toho, že by výsledek vypadal divně — jen z toho, že rekord(5) = rekord(4) + 0,1 přesně.

Oprava n=5: topologii jsem odečetl z obrázku (3 patra: 1 + 2 + 2 kostky), 400 náhodných odchylek ±0,2 + SLSQP → 1,304555 = článek. Za 18 pokusů.
Ponaučení: slabina nebyla v numerice, ale v tom, že náhodné starty nikdy nevygenerovaly topologii „dvě kostky vedle sebe na dvou patrech nad sebou“.

Doplněna sekce „Pro rodiče a zvídavé“ v docs/index.html.

## 20:18–20:25 — obecný generátor startů

Subagent (Sonnet) napsal `solver/topo_search.py`: starty z rodiny tvarů (1–2 kostky na patro, 2–6 pater, 0–3 kostky sloupku nahoře), nic odečteného z článku.
Výsledky (ověřil jsem znovu `is_stable` v Pythonu i JS): n=5 1,304555 (6 s), n=11 1,858780, n=12 1,925088 — obojí = článek, potvrzeno druhým semínkem; n=13 1,974737 (článek neuvádí).
Export musel povolit plnou přesnost pro n=11–13 (zaokrouhlení na 6 míst rozbíjelo kontakty kostek těsně u sebe).

## 20:20 — připomínky zadavatele

1. Výstupky svádějí k představě zacvaknutí → kostky překresleny jako hladké dřevěné hranoly, jednotka „výstupky“ nahrazena cm, pozadí místo puntíků čtverečkový papír, vysvětlení v textu pro rodiče.
2. Posouvání: kostka z 2. řady skočí do 1. → příčiny v kódu: `settle()` při zvednutí, puštění ignorovalo výšku kurzoru (vždy gravitace shora), nudge přes `dropLevel` (mohl kostku hodit na vršek). Nově `landLevel(others, x, row)`: kostka padá z řady pod kurzorem na nejbližší oporu; nudge drží řadu; zvednutí nic nepřeskládá.
Ověřeno Playwrightem (posun prostřední kostky o 0,06 zůstal ve 2. řadě; zlato pro 4, 5, 8 dál postavitelné), selftest 12/12.
Poučení: můj test „z krabice na místo“ prošel, ale nezkoušel opravu hotové věže — to je přesně to, co hráč dělá nejčastěji.

## 20:35 — připomínka: posun kostky ve vrstvě N má vzít i kostky nad ní

`carriedBy(base)`: tranzitivní uzávěr nahoru. Do skupiny patří každá kostka o řadu výš, která se překrývá s některou kostkou skupiny, takže i „most“ ležící na dvou kostkách jede s tou, kterou posouvám.
Tažení i šipky posouvají celou skupinu se zachovanými relativními polohami. Náhled ukazuje obrys celé skupiny (šedočervený, když by náklad narazil do jiné kostky; pak se po puštění všechno vrátí).
Když jde základní kostka do krabice nebo do propasti, náklad zůstane na místě a po puštění spadne gravitací.
Ověřeno: schody ze 3 kostek, posun spodní o 0,1 → celá věž +0,1; posun prostřední o −4/64 → horní jede s ní, rozestup 0,2 zachován. Rekordy 4, 5, 8 jdou dál postavit na zlato, selftest OK.

## 20:45 — připomínka: věž se hroutí „naráz“, má padat realisticky

Původní animace: každá kostka dostala náhodnou rychlost a zpoždění podle patra — s fyzikou neměla nic společného.
Pokus stáhnout Planck.js do repozitáře zamítla bezpečnostní kontrola (cizí kód) → napsal jsem vlastní `docs/rigid.js`:
port algoritmu Box2D-Lite (SAT pro otočené kvádry + ořezání dopadající hrany, sekvenční impulzy s akumulací,
warm starting podle hran, Coulombovo tření), ~200 řádků, bez závislostí.

Rozdělení rolí: verdikt „drží / nedrží“ dál dává LP (přesný, rekordy leží přesně na hraně);
simulace se spouští jen při „nedrží“ a určuje, *co* a *jak* spadne. Po dopadu zůstávají ležet kostky, které se udržely.

`docs/rigidtest.mjs`:
- jednotlivé případy OK (kostka na stole stojí / za hranou padá; ze dvou kostek padá jen horní; harmonická věž s přesahy 80 % stojí; rekordy 4 a 8 posunuté dovnitř stojí; rekordy posunuté o 0,05 ven padají),
- srovnání s LP na 300 náhodných věžích: shoda 273/273, 11 hraničních vynecháno (verdikt LP se mění posunem kostky o ±0,03).
- Poznámka: rekordy n = 3 a 5 mají kostky vyvážené přesně na hraně i *uvnitř* věže; v simulaci je stačí šťouchnout — stejně jako skutečné kostky. Proto se simulace pro verdikt nepoužívá.
Playwright: spodní sloupec 3 kostek zůstal stát, horní dvě se naklopily přes hranu, rozdělily a spadly (sekvence 150–700 ms).

## 20:55 — popularizační stránka
Hra přesunuta do `docs/hra.html` (záhlaví „Domů“ + model, odkaz na výklad). Nová `docs/index.html`: výklad pro zvídavého laika
s živou ukázkou (tažení kostek, verdikt lineárním programem při každém pohybu, pád simulací tuhých těles).
Podklady zkopírovány do `docs/podklady/`, přidán `docs/.nojekyll`. Logika ukázky ověřena v node (18 výchozích věží drží
a po posunu o 0,01 padají), odkazy ověřeny, vzhled zkontrolován na 1280 px a 400 px (světlý i tmavý režim).
