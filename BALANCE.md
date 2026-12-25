# Balans otwarcia gry w 0.65.0

## Decyzja

Przez pierwsze trzy minuty Endless strzelcy mają mniejszą wagę w losowaniu zwykłych fal.
Waga rośnie liniowo od 0,4 do 1. Przykładowo w 60. sekundzie wynosi 0,6.
To względna waga w puli, więc liczba strzelców zależy też od pozostałych wrogów.
Liczebność fal, zdarzenia specjalne, statystyki postaci i Ekspedycja pozostają bez zmian.

W 28 powtórzonych próbach kontrolnych na 0.64.1 (ziarna 1–2) Oko odpowiadało za 53% sumy otrzymanych obrażeń.
Oba warianty wydłużyły typową próbę. Wybraliśmy łagodniejszą korektę 0,4, ponieważ silniejsze ograniczenie
strzelców nie dało dalszej poprawy mediany ani liczby prób trwających co najmniej 90 s.

| Wariant Endless | Mediana czasu | Co najmniej 90 s | Osiągnięty limit 120 s | Średni poziom końcowy |
|---|---:|---:|---:|---:|
| 0.64.1 | 72 s | 15/70 | 3/70 | 7,4 |
| 0.65.0, waga od 0,4 | 86,5 s | 29/70 | 2/70 | 8,9 |
| Wariant od 0,2 | 85 s | 26/70 | 3/70 | 8,7 |

Mediana dla ruchu na dystans wzrosła z 71 do 90 s, a dla ruchu w zwarciu z 73 do 84 s.
Nie ma dowodu poprawy przeżywalności po dwóch minutach. Szczególnie warto sprawdzić Kestrę i Ignarę z ludźmi.
Morwen szybko zabija zwykłych wrogów, ale w Ekspedycji przy limicie 120 s osiąga podobny poziom jak inni.
Same zabójstwa nie uzasadniają osłabienia jej sług.

## Porównanie postaci

Każda komórka pokazuje wynik z 10 prób. DPS to suma obrażeń podzielona przez sumę sekund gry.
Poziom to średnia w chwili śmierci albo po osiągnięciu limitu. Czas to mediana w sekundach.

| Postać | Endless 0.64.1 czas | Endless 0.65 czas | DPS | Poziom | Ekspedycja czas | DPS | Poziom |
|---|---:|---:|---:|---:|---:|---:|---:|
| Kestra | 67,5 | 68,0 | 92 | 7 | 120,0 | 132 | 12,3 |
| Borgun | 108,5 | 109,5 | 144 | 11,5 | 120,0 | 153 | 12,7 |
| Ignara | 63,0 | 72,0 | 76 | 7,3 | 120,0 | 107 | 11,7 |
| Morwen | 67,5 | 88,0 | 241 | 10,4 | 120,0 | 163 | 11,9 |
| Vesper | 74,0 | 94,5 | 130 | 9,6 | 120,0 | 105 | 12,4 |
| Aurel | 71,0 | 91,0 | 127 | 8,4 | 120,0 | 133 | 12,1 |
| Takezo | 77,0 | 87,5 | 104 | 7,8 | 120,0 | 116 | 11,8 |

## Odtwarzanie pomiaru

Uruchom `npm run dev`, a w drugim terminalu z dostępnym Playwright i Chromium wykonaj

```sh
node scripts/balance.cjs endless 5 120 > endless.jsonl
node scripts/balance.cjs expedition 5 120 > expedition.jsonl
```

Skrypt działa w osobnym kontekście Chromium. Opcjonalne zmienne środowiskowe to `CHROMIUM` (ścieżka do przeglądarki),
`URL_GAME` (adres lokalnego serwera Vite) i `HERO` (identyfikator jednej postaci).
Każdy wiersz JSON zawiera wynik jednej próby. Ziarna 1–5, siedem postaci i oba style ruchu bota
(`kite` i `melee`) dają 70 prób na tryb. Bazowa superumiejętność, pełna pula odblokowań, bez rozwoju trwałego,
bez nietykalności, pierwszy stopień Ekspedycji. Symulacja pomija renderowanie i zapis na dysk.
Próby mierzą początek rozgrywki. Nie obejmują całej wyprawy ani oceny przyjemności przez graczy.

# Typy graczy w Ekspedycji (0.65.1, punkt odniesienia)

`node scripts/players.cjs seeds=6` (ziarna 1-6, Kestra, Borgun i Takezo, zapis nowego gracza, najniższa trudność): 18 wypraw na typ.
Pełna wyprawa bez aktu 4 to 21 map, boss aktu 1 jest siódmą.

| Typ | Wygrane | Pokonany boss aktu 1 | Mapy (mediana) | Czas (mediana) |
|---|---:|---:|---:|---:|
| Początkujący | 0 | 0 | 4 | 2:58 |
| Niedzielny | 2 | 5 | 6 | 4:23 |
| Ekspert | 2 | 11 | 20 | 14:41 |
| Kombinator (964 wczytania gry) | 5 | 10 | 13 | 11:42 |
| Kombinator bez wczytywania (`scum=0`) | 3 | 9 | 10 | 5:16 |
| AFK | 0 | 0 | 1 | 1:03 |
| Speedrunner | 1 | 6 | 6 | 4:18 |
| Pechowiec | 0 | 5 | 6 | 5:16 |
| Kolekcjoner | 4 | 11 | 13 | 13:45 |
| Ekspert, wszystko odblokowane (`save=open`) | 6 | 12 | 21 | 14:39 |

Bohaterowie w tych samych próbach, bez AFK (po 42 wyprawy):

| Bohater | Doszedł do bossa aktu 1 | Pokonał go | Bez utraty HP | Wygrane wyprawy |
|---|---:|---:|---:|---:|
| Kestra | 26 | 9 | 2 | 2 |
| Takezo | 34 | 14 | 4 | 1 |
| Borgun | 32 | 25 | 15 | 11 |

Wnioski i ograniczenia:

- Kolejność typów jest zgodna z oczekiwaniem: refleks i dobór ulepszeń decydują, stanie w miejscu nie działa.
- Różnice 1-3 wygranych przy 18 próbach to szum. Pewne są tylko duże: Borgun wobec Kestry i Takezo oraz Początkujący wobec Eksperta.
- Kolekcjoner w 3 seriach po 8 wypraw wygrał 6 z 24. Po pierwszej wygranej zostawały mu 2-4 odblokowania.
- To modele ruchu i wyborów, nie ludzie. Nie pokazują, czy gra bawi, ani jak trudna jest dla żywego gracza.

# Ekspedycja 0.67: serie wypraw i cele

Serie na jednym zapisie, z Rozwojem kupowanym między wyprawami, 7 bohaterów, najniższa trudność.
Ekspert: `type=expert seeds=4 first=60 runs=8`, Niedzielny: `type=casual seeds=2 first=60 runs=15`. „Wygrana” to ukończony akt 3 (21 map).

| Cel | Wynik 0.67 | Ocena |
|---|---|---|
| Ekspert: pierwsza wygrana po 5-8 wyprawach | mediana 5; 21 z 28 serii w 8 wyprawach | trafiony, poza Kestrą i Ignarą (po 1 z 4 serii) |
| Pierwsza wyprawa wygrana najwyżej w 2% | 9 z 84 (11%, przedział wg ziaren 1-24%) | nietrafiony |
| Niedzielny: pierwsza wygrana po 10-15 wyprawach | 1 z 14 serii w 15 wyprawach | nietrafiony |
| Start: bohaterowie różnią się najwyżej o 15 punktów | 19 punktów (Borgun 46%, Kestra 26%) | blisko, nietrafiony |

Start to pokonany boss aktu 1 w pierwszej wyprawie (Niedzielny, Ekspert, Pechowiec, Speedrunner; 36 ziaren, 144 wyprawy na bohatera):
Borgun 46%, Morwen 39%, Ignara 38%, Aurel 38%, Vesper 34%, Takezo 33%, Kestra 26%. Przy równych bohaterach sam przypadek dawałby ok. 10
punktów rozstępu (95% przypadków do 15), więc pewna jest tylko różnica między Borgunem a Kestrą.

Wygrane Eksperta według numeru wyprawy (na 28): 7, 3, 5, 2, 4, 6, 9, 11.
Niedzielny kończy akt 1 w 128 z 210 wypraw, akt 2 w 32, akt 3 w 3. Akt 2 na 30 wypraw: Borgun 11, Takezo i Vesper po 7, Morwen i Aurel po 3,
Kestra 1, Ignara 0. Model Niedzielnego nie uczy się i nie włącza Trybu łatwego, więc zaniża wynik człowieka.

Rozwój w pierwszej wyprawie Eksperta (te same ziarna 100-107, 56 wypraw na wiersz):

| Esencja na start | Akt 3 przed sufitem HP bossa | Akt 3 w 0.67 |
|---:|---:|---:|
| 0 | 4 | 2 |
| 2500 | 17 | 23 |
| 12000 | 15 | 20 |

Wnioski:

- O finale decydują obrażenia w jeden cel. Gdy walka z bossem aktu 3 wymagała do 2 min, Ekspert wygrał 31 z 38, a powyżej 3 min 5 z 26.
- Ziarno daje podobne szczęście wszystkim bohaterom, więc jeden zestaw ziaren nie wystarcza do porównania (MISTAKES.md).
- Powyżej 2500 esencji Rozwój nie zwiększa już szansy na finał w sposób widoczny na 56 próbach.
- Akt 4 sprawdzał tylko nietykalny bot (czas walk), więc jego trudność dla gracza jest niezmierzona.

# Ekspedycja 0.69: więcej dróg do aktu 3

**Tych liczb nie porównuj z tabelami 0.67 i starszymi.** Od 0.69 modele graczy widzą też ataki po linii i na obszarze (`lanes` w
`src/dev/players.ts`), więc 0.68 zmierzono od nowa. 7 bohaterów, ziarna 100-107 (Ekspert także 200-207), jedna wyprawa na zapis:

| 0.68 → 0.69 | Wypraw | Przechodzi akt 1 | Przechodzi akt 2 | Kończy akt 3 |
|---|---:|---:|---:|---:|
| Ekspert bez Rozwoju | 112 | 82 → 86 | 44 → 56 | 15 → 16 |
| Ekspert, 2500 esencji | 112 | 107 → 109 | 72 → 82 | 27 → 31 |
| Niedzielny, 2500 esencji | 56 | 32 → 33 | 4 → 6 | 1 → 0 |
| Niedzielny, 2500 esencji, w 0.69 z trybem łatwym | 56 | 32 → 51 | 4 → 27 | 1 → 3 |

Wiersze Niedzielnego mierzono przy `actDmg` aktu 3 = 1.0 (zwykły) i 1.4 (łatwy) zamiast 0.6, więc w wydanej wersji akt 3 jest dla niego łagodniejszy.
Pewny jest wzrost przejść aktu 2 (różnica na 112 parach, 95%: 1 do 22 bez Rozwoju, 1 do 19 z Rozwojem). Różnice w akcie 3 mieszczą się w przypadku.

- **Start:** boss aktu 1 w pierwszej wyprawie, 336 wypraw na wersję (ziarna 300-311, cztery typy graczy): rozstęp między bohaterami spadł
  z 31 do 17 punktów (Kestra 23% → 38%, Borgun 42%, Takezo 38%, Morwen 54%). Przy równych bohaterach sam przypadek daje na tej próbie ok. 19 punktów
  (95%: do 29), więc 17 to już tyle, ile da się zmierzyć. Cel 15 punktów wymagałby kilku razy większej próby.
- **Kwas Ropuchy** (`leapLife`) trafia o ok. 45% rzadziej i Ropucha wypadła z czołówki zabójców Niedzielnego. Topielec bez zmian: Ekspert obrywa
  od niego kilka razy rzadziej niż Początkujący, czyli nagradza uniki.
- **Tryb łatwy** to dla Niedzielnego właściwa droga przez akt 2. Gra proponuje go po dwóch wczesnych porażkach.
- **Pierwsza wyprawa Eksperta** kończy akt 3 za często: 16 ze 112, cel to najwyżej 2%. Obrażenia aktu 3 tym nie sterują: 0.6, 1.0, 1.4 i 2.0 dały
  9, 10, 6 i 8 wygranych z 56. Trafienie ma limit 40% maks. HP (`hitCap`). Mocniejszy akt 3 szkodził za to Borgunowi, więc zostało 0.6.
  Skuteczne ograniczenie wymaga zmiany zasad (np. akt 3 otwierany po pierwszym bossie aktu 2). To decyzja o produkcie.
- **Kestra nie kończy aktu 3:** wygrane / wejścia w obu próbach Eksperta: Kestra 1/18, Borgun 10/26, Ignara 3/16, Morwen 7/19, Vesper 16/27, Aurel 5/12, Takezo 5/20.
  Jako jedyna nie ma tarczy, leczenia ani sług.
- **Akt 4** na śmiertelnych graczach (pierwszy pomiar, przy `actDmg` 1.4): z 10 wejść Eksperta 7 ukończonych, boss 13-70 s.

# Ekspedycja 0.73: tarcza Kestry

Pełna Celność daje Kestrze tarczę 6% maks. HP, łącznie do 18% (`BAL.resource.focus`). Ekspert, ziarna 100-107 i 200-207, bez Rozwoju i z 2500 esencji,
32 pary wypraw Kestry. Liczby pozostałych bohaterów w tabelach niżej są z 0.69:
0.70-0.72 nie zmieniły zasad ani balansu, tylko poprawka kamery z 0.72 zmienia przebieg pojedynczych wypraw.

| Kestra 0.69 → 0.73 | Przechodzi akt 1 | Przechodzi akt 2 | Kończy akt 3 |
|---|---:|---:|---:|
| 32 wyprawy | 26 → 29 | 18 → 21 | 1 → 6 |

Pewny jest wzrost w akcie 3 (95%: 2 do 9). Start się nie zmienił: boss aktu 1 w 17 z 48 pierwszych wypraw, wcześniej w 18.

Porównanie z 0.66 **tymi samymi modelami graczy** (0.66 uruchomiona z `src/dev/players.ts` z 0.69):

| | 0.66 | 0.73 |
|---|---:|---:|
| Rozstęp bohaterów na bossie aktu 1 (336 wypraw) | 33 pkt (Ignara 23%, Aurel 56%) | 19 pkt (Kestra 35%, Morwen 54%) |
| Ekspert kończy akt 3 w pierwszej wyprawie (112 wypraw) | 40 (36%) | 17 (15%) |

Wcześniejsze „62 → 19 punktów” pochodziło z 24 wypraw na bohatera i modeli, które nie widziały części ataków. Nie używaj go do porównań.

# Serie wypraw 0.73 i bossowie w trybie łatwym (0.73.1)

Jeden zapis na serię, esencja z każdej wyprawy wydawana na Rozwój.

- **Ekspert**, 28 serii po 8 wypraw (ziarna 300-303): pierwsza wygrana do danej wyprawy: 1, 7, 11, 12, 16, 19, 21, 22 z 28. Połowa serii wygrywa
  najpóźniej w piątej. Cel 5-8: trafiony.
- **Niedzielny w trybie łatwym**, 28 serii po 15 wypraw (ziarna 300-303). Zatrzymywał go boss aktu 3, więc w trybie łatwym boss bije dodatkowo
  o 35% słabiej (`BAL.easy.boss`). Normalna trudność bez zmian.

| Niedzielny, tryb łatwy | 0.73.0 | 0.73.1 |
|---|---:|---:|
| Serie z wygraną w 15 wyprawach | 14 z 28 | 19 z 28 |
| Połowa serii wygrywa najpóźniej w wyprawie nr | 14 | 10 |
| Wyprawy: przechodzi akt 2 | 245 z 420 | 285 z 420 |
| Wyprawy: kończy akt 3 | 28 z 420 | 40 z 420 |

Pewny jest wzrost w akcie 2 (95%: 10 do 70 wypraw). W akcie 3 kierunek jest dobry, ale przypadek nie jest wykluczony (95%: -8 do 30).
Boss aktu 3 nadal jest najtrudniejszym miejscem: 198 walk, 40 wygranych. Cel 10-15 wypraw trafiony tylko z trybem łatwym, który gra sama
proponuje po dwóch wczesnych porażkach. Bez niego Niedzielny w 0.67 wygrywał 1 z 14 serii.

# Zasadzka i areny w akcie 1 (0.74.1)

Powód: dwa dzienniki autora (Borgun zginął w Skarbcu na 3. mapie po 20 s, Kestra w Zasadzce 2.4). Model Niedzielnego, 3. mapa aktu 1 wymuszona
na dany rodzaj, ziarna 800-817, 7 bohaterów, 126 wypraw na wiersz (Loch: ziarna 800-811, 84 wyprawy):

| 3. mapa | Śmierci w 0.74.0 | Śmierci w 0.74.1 | Najniższe HP (mediana) |
|---|---:|---:|---:|
| Zwykła walka | 7 (6%) | bez zmian | 79% |
| Skarbiec | 37 (29%) | 21 (17%) | 58% → 73% |
| Zasadzka | 36 (29%) | 22 (17%) | 37% → 48% |
| Loch | 24 (29%) | 15 (18%) | 36% → 60% |
| Polowanie | 31 (25%) | bez zmian | 43% |

- Pierścienie Zasadzki omijały rampę aktu 1 (mniej strzelców i mniejszy tłum). Teraz ją uwzględniają (`rampMix`), rosną wolniej i mają jedną
  elitę zamiast dwóch (`ambushGrow`, `ambushElites`, `ambushCrowd`).
- W Skarbcu i Lochu zabijał wyłącznie strażnik. W akcie 1 bije o 35% słabiej (`secretsMap.guardDmg`), dalsze akty bez zmian.
- Polowanie: jedna elita eskorty zamiast dwóch nic nie zmieniła (31 → 30 śmierci), więc zmianę wycofano. Zabija sam Król Dzików.
- Akt 2: próba za mała na wnioski (Ekspert w Zasadzce 2.4 zginął 1 raz na 10, na zwykłej mapie 1 na 11).

# Jak daleko dochodzi pierwsza wyprawa (0.74.1)

Powód: autor doszedł Takezo do aktu 3 (14 map, 66 kart) i uznał, że to za daleko. Ekspert, świeży zapis, ziarna 900-907, próba przerwana na 56 wyprawach
(25 na 0.74.0 i 31 na 0.74.1 z wariantem niżej):

- Do aktu 3 wchodzi 20 z 56 (36%). Giną głównie na bossach: 10 na bossie aktu 2, 6 na bossie aktu 1.
- Zwykłe mapy prawie nie grożą: na mapach 2.1-2.4 najniższe HP to co najmniej 90% w 60-80% ukończonych map.
- Siła (`Run.dpsEma`, mediana) rośnie z ok. 2 tys. przy bossie aktu 1 do ok. 77 tys. na mapie 2.3.
- Kart jest 34-41 do końca aktu 2, najwięcej za poziomy (13) i elity (9-11).
- **Sprawdzone i odrzucone:** karta za Mistrza kombo raz na akt zamiast raz na mapę. Kart za kombo ubyło (5,8 → 1,5 na wyprawę), a do aktu 3 wchodziło
  12 z 31 zamiast 8 z 25, czyli bez spadku.

# Pełnia mocy i trudniejszy akt 2 (0.75.0)

**Siła mocy.** Ten sam tłum, 20 s stania w miejscu na 1. poziomie, start z pełnym zasobem, z mocą i bez niej:

| Bohater | Obrażenia z mocą |
|---|---:|
| Kestra | x2,0 |
| Borgun | x2,0 |
| Aurel | x1,6 |
| Takezo | x1,5 (wrogowie z 400 HP) |
| Ignara | x1,4 |
| Morwen | x1,4 |
| Vesper | x1,4 (x2,1 na wrogach z 400 HP) |

Wrogowie mieli 40 HP, a u Takezo 400: słabszych zabija jednym cięciem i test nie widzi mocniejszych ciosów.

**Akt 2 trudniejszy o 25%** (Ekspert, świeży zapis, 5 bohaterów, ziarna 900-909, 40 wypraw; porównanie z tabelą 0.74.1 wyżej ma inny skład bohaterów):

- Mapy 2.2-2.4 bez zadraśnięcia (najniższe HP co najmniej 90%): 35-47% zamiast 60-80%. Mapa 2.1 bez wyraźnej zmiany (70%).
- Bossa aktu 2 pokonuje 16 z 40 (40%), wcześniej 20 z 56 (36%). Mapy bolą bardziej, ale zasięg pierwszej wyprawy się nie skrócił:
  o końcu dalej decyduje boss (9 z 14 śmierci w akcie 2).

**Akt 1 z Pełnią mocy** (świeży zapis, bez innego rozwoju):

| Gracz | Bez mocy | Z mocą |
|---|---:|---:|
| Ekspert, 7 bohaterów: przechodzi akt 1 | 20 z 21 | 14 z 14 |
| Ekspert: czas walki (mediana) | 7,0 min | 4,0-4,7 min |
| Niedzielny (Kestra, Borgun, Takezo): przechodzi akt 1 | 5 z 12 | 13 z 16 |
| Aurel, Ekspert: ginie w akcie 1 | 5 z 14 | 2 z 14 |
| Aurel: walka z bossem aktu 1 (mediana) | 288 s | 144 s |
| AFK: przechodzi akt 1 | - | 0 z 8 |

- Bez niższego życia bossa i z wyższym sufitem obrażeń także na bossie Niedzielny przechodził akt 1 rzadziej niż bez mocy (3 z 12).
- Aurel traci za trafienie 15 Wiary. Przy 30 ginął w 4 z 14, bo z Wiary także się leczy.

**Druga wyprawa z Pełnią mocy** (Ekspert, bez innego rozwoju, po 2 na bohatera): boss aktu 1 13 z 14, boss aktu 2 6 z 14, najdalej 28 map.
Moc nie wygrywa gry za gracza.

# Loch i wejście w akt 3 (0.75.1)

**Loch na mapie 1.3** (autor kończył go w 4 i 5 s bez trafienia):

| Gracz | Przed | Po |
|---|---:|---:|
| Ekspert, 24 próby: czas mediana (najkrótszy) | 24 s (11 s) | 26 s (14 s) |
| Zestawy, które czyszczą fale w 7 s lub szybciej (7 par na tych samych ziarnach) | 11-19 s | 19-48 s |
| Niedzielny, 104 próby: śmierci | 21 (20%) | 20 (19%) |
| Niedzielny: najniższe HP (mediana) | 74% | 64% |

- Śmierci i HP Niedzielnego zmierzone przy `guardExp` 1,5. Końcowe 2,5 sprawdzone na 24 próbach (4 śmierci, 56% HP): zmienia tylko strażnika po
  falach szybszych niż 10 s, a tam wcześniej zginęło 4 z 48.
- Odrzucone: podłoga HP strażnika w sekundach DPS (`Run.dpsEma`). Karała słabszych, Niedzielny ginął w 18 z 48 prób.
- `dpsEma` zaniża DPS w jeden cel ok. 4 razy, więc nie nadaje się do liczenia HP pojedynczego wroga bez poprawki.

**Pierwsza mapa aktu 3** (akty 1-2 bez śmierci, 4 bohaterów, ziarna 800-803). Punkt odniesienia to 0.74.1, bo akt 3 był w niej taki sam jak w 0.75.0:

| Gracz | Przed: najniższe HP (mediana), śmierci | Po |
|---|---:|---:|
| Ekspert | 100%, 0 z 16 | 100%, 0 z 16 |
| Niedzielny | 4%, 5 z 16 | 62%, 4 z 16 |

Między mapą 2.6 a 3.1 obrażenia wrogów skakały o 55-100%, a ich HP prawie dwukrotnie.

# Znaki drogi (0.76)

Jaki wpływ ma bonus jednej drogi na akt 2. Akt 1 bez śmierci, potem wymuszona droga na poziomie 2 (mocna wersja) albo bez drogi. Ekspert, 7 bohaterów × 3 ziarna
(1000-1002), te same próby dla każdego wariantu:

| Droga | Boss aktu 2 pokonany | Śmierci przed bossem | Najniższe HP na mapach (mediana) | Mapa bossa |
|---|---:|---:|---:|---:|
| bez drogi | 14 z 21 | 5 | 84% | 331 s |
| Walka | 13 z 21 | 3 | 83% | 311 s |
| Skarby | 12 z 21 | 7 | 83% | 330 s |
| Spokój | 12 z 21 | 5 | 92% | 350 s |
| Szlak | 15 z 21 | 3 | 91% | 350 s |

- Różnica 3 prób z 21 mieści się w szumie: żadna droga nie jest wyraźnie najlepsza ani najgorsza dla przeżycia. Walka skraca bossa o ok. 6%.
- Bot nie planuje trasy pod bonus i nie zmienia stylu (Walka nagradza szukanie elit, Skarby wymagają mądrych zakupów), więc zysk dobrego gracza jest większy
  niż w tabeli. To trzeba ocenić po dziennikach autora.

**Pierwsza wyprawa po zmianach (0.77, świeży zapis, Ekspert, akty 1-2, te same 40 prób co przy 0.75.0):**

| | 0.75.0 | 0.77.0 |
|---|---:|---:|
| Boss aktu 1 pokonany | 30 z 40 | 27 z 40 |
| Boss aktu 2 pokonany | 16 z 40 | 15 z 40 |

- Pierwsza wyprawa nie sięga dalej niż wcześniej, a brak losowych bonusów map i auto-ekwipunku nie zrobił z niej wyraźnie trudniejszej.
- Kestra wypadła w tej serii gorzej (9 → 4 z 10), ale na 24 nowych ziarnach (940-963) to 17 → 18 z 24, czyli szum.
