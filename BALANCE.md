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
