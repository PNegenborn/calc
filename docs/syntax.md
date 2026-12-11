# Syntax-specificatie

Dit document legt vast hoe invoer eruitziet. De tokenizer en parser (`src/core`)
volgen dit document; de tests in `tests/` zijn de uitvoerbare versie ervan.

Alles in dit document wordt geparsed én uitgerekend, behalve wat met ⏳ gemarkeerd is
(geparsed, uitrekenen volgt in een latere fase) en plotten (§7, volgt).

De rekenkern staat in `src/core`: tokenizer → parser → evaluator (`Engine`).

## 1. Getallen

| Invoer | Betekenis |
|---|---|
| `42` `3.14` `.5` `1.` | decimale getallen (intern decimaal, geen floats) |
| `1.5e-3` `2E10` | wetenschappelijke notatie |
| `0x1F` `0b101` `0o17` | hex / binair / octaal, alleen gehele getallen (de programmeursmodus volgt in fase 3) |

- Het decimaalteken is altijd een **punt**. (Een komma als weergave komt later als instelling.)
- `e` direct na een getal is een exponent als er een cijfer volgt (eventueel met `+`/`-`):
  `2e3` = 2000. Anders is het de constante: `2e` = 2·e, `2e-x` = 2·e − x.
- Twee getallen direct na elkaar zijn een fout: `2 3` (bedoeld als 23 of 2·3?).
- `1.2.3` is een fout.

## 2. Constanten

`pi` `π` · `e` · `phi` `φ` · `inf` `∞` · `ans` (laatste resultaat) · `i` ⏳ (fase 2)

## 3. Operatoren

Van laag naar hoog:

| Prio | Operator | Opmerking |
|---|---|---|
| 1 | `=` `:=` | alleen bovenaan een regel: definitie (zie §5) |
| 2 | `==` `!=` `<` `<=` `>` `>=` | niet te rijgen: `a < b < c` is een fout |
| 3 | `+` `-` | links-associatief |
| 4 | `*` `/` `mod` | links-associatief |
| 5 | impliciete vermenigvuldiging | `2x`, `3(x+1)`, `(a)(b)`, `2sin(x)`, `x y` |
| 6 | prefix `-` `+` `√` | `-2^2` = −4 · `√2x` = √2·x |
| 7 | `^` | rechts-associatief: `2^3^2` = 2^9 · `2^-3` mag |
| 8 | postfix `!` `%` `°` `²` `³` | `5!` · `20%` = 0.2 · `30°` · `x²` |

- **Impliciete vermenigvuldiging gaat vóór `/`**: `1/2x` = 1/(2x).
- Rechts van een impliciete vermenigvuldiging mag geen getal staan: `(1+2)3` en `x 2`
  zijn fouten (schrijf `*`).
- `!` op een niet-geheel getal gebruikt de gammafunctie: `0.5!` = √π/2.
- `!=` wordt altijd als "ongelijk" gelezen: `5!=3` is 5 ≠ 3, niet 5! = 3.

Unicode-varianten (handig voor de toetsen en voor plakken):
`×` `·` `∗` → `*` · `÷` → `/` · `−` → `-` · `≤` `≥` `≠` → `<=` `>=` `!=`

## 4. Namen

- Een ASCII-naam is een letter of `_`, gevolgd door letters, cijfers of `_`:
  `x`, `x2`, `rate_1`, `xy` (= één naam, níét x·y).
- Een niet-ASCII-letter (Grieks e.d.) is altijd een naam van één teken:
  `πr²` = π·r², `2πr` = 2·π·r, `αβ` = α·β.
- `naam(...)` is **altijd een functieaanroep**, ook met een spatie ertussen.
  Is `a` een variabele, dan geeft `a(2)` een fout met de hint "bedoel je a*(2)?".
- Gereserveerde woorden: `mod`, `plot`, `cobweb`. Ingebouwde functies en
  constanten kun je niet herdefiniëren.

## 5. Definities

```
k = 2.5                  // variabele: slaat de WAARDE op (eager)
y := 2*k                 // variabele: slaat de FORMULE op (live, beweegt mee met k)
f(x) = k*x^2 + 1         // functie
g(x, y) = sqrt(x^2+y^2)  // meerdere parameters
```

- Functies zijn altijd live (**late binding**): `k` wordt pas bij aanroep opgezocht.
  Bij een functie maakt `=` of `:=` dus geen verschil.
- Links van `=` mag alleen een naam of `naam(parameters)` staan.

## 6. Recursieve reeksen

Basisgevallen zijn definities met een vast geheel getal als argument; het algemene
geval gebruikt een parameter, eventueel verschoven:

```
a(0) = 1
a(n) = 0.5*a(n-1) + 2

fib(0) = 0
fib(1) = 1
fib(n) = fib(n-1) + fib(n-2)

x(0) = 0.2
x(n+1) = r*x(n)*(1-x(n))     // vooruit-notatie: gelijk aan x(n) = r*x(n-1)*(1-x(n-1))
```

Een parameter is dus één van: `naam`, `naam+k` / `naam-k` (k geheel getal),
of een geheel getal (eventueel negatief). Alternatief op één regel:

```
fac(n) = if(n <= 1, 1, n*fac(n-1))
```

Evaluatie:
- Een functie met minstens één basisgeval is een **reeks**. Het domein is de gehele
  getallen vanaf het kleinste basisgeval: `a(-1)` en `a(1.5)` geven een fout.
- Het meest specifieke geval wint: `a(0)` gaat vóór `a(n)`. Een geval opnieuw
  definiëren vervangt alleen dat geval.
- Termen worden onthouden (memoization). Bij elke wijziging van een definitie of de
  hoekmodus wordt alles opnieuw berekend.
- Reeksen met één parameter worden van onderaf opgebouwd, dus `s(20000)` werkt zonder
  diepe recursie. Grens: 100 000 termen per keer.
- Andere recursie (zoals `fac` met `if`) heeft een dieptelimiet van 1000, met een hint
  om basisgevallen te gebruiken.

Sommen en producten: `sum(k, 1, 100, 1/k^2)` · `prod(k, 1, 10, k)`

## 7. Plotten

```
plot f                       // functie, standaardbereik x ∈ [-10, 10]
plot sin(x), x^2, -5..5      // meerdere grafieken, eigen bereik
plot a, 0..50                // reeks als punten
plot x, 0..100, cobweb       // iteratie als cobweb-diagram
```

`plot` aan het begin van een regel is een opdracht. Daarna volgt een lijst,
gescheiden door komma's, van: uitdrukkingen, hooguit één bereik `van..tot`, en
opties (`cobweb`).

## 8. Historie (notebook)

- De historie is een lijst cellen. Pas je een cel aan, dan worden alle cellen die
  ervan afhangen opnieuw berekend (zoals in een spreadsheet).
- `ans` = resultaat van de vorige cel, `#7` = resultaat van cel 7.
- `//` begint commentaar tot het einde van de regel. Een regel met alleen
  commentaar is een lege cel (handig als kopje).

## 9. Rekenen

**Precisie.** Intern 40 significante cijfers (decimal.js), dus `0.1 + 0.2` = `0.3`.
De weergave toont 15 cijfers; gehele getallen tot 21 cijfers worden volledig getoond
(`20!`, `2^64`). Daarbuiten wetenschappelijke notatie: `1.26765060022823e30`.

**Hoeken.** Standaard graden (DEG), verder RAD en GRAD. In DEG en GRAD zijn
kwartslagen exact: `sin(180)` = 0, `tan(90)` geeft een fout. Inverse functies geven
een hoek in de huidige modus. `x°` zet graden om naar de huidige modus.

**Vergelijkingen** geven 1 (waar) of 0 (onwaar). `==` negeert verschillen in de
laatste 6 interne cijfers, zodat `1/3*3 == 1` en `sin(30) == 0.5` waar zijn.
`if(c, a, b)` rekent alleen de gekozen tak uit.

**Overig.** `a mod b` heeft het teken van b (`-7 mod 3` = 2). `x%` = x/100.
`x!` is exact voor gehele x ≤ 1000, daarboven en voor gebroken x via de gammafunctie.

**Functies**

| Groep | Functies |
|---|---|
| Wortels, machten | `sqrt` `√` `cbrt` `root(x, n)` `exp` |
| Logaritmen | `ln` `log(x)` (grondtal 10) `log(x, b)` `log10` `log2` |
| Goniometrie | `sin` `cos` `tan` `asin` `acos` `atan` `atan2(y, x)` |
| Hyperbolisch | `sinh` `cosh` `tanh` `asinh` `acosh` `atanh` |
| Afronden | `abs` `sign` `floor` `ceil` `trunc` `frac` `round(x)` `round(x, n)` |
| Meerdere argumenten | `min` `max` `gcd` `lcm` |
| Combinatoriek | `nCr` `nPr` `fact` `gamma` |
| Speciaal | `if` `sum` `prod` `rand()` |

**Namen.** Ingebouwde namen (functies, constanten, `ans`, `i`) en gereserveerde woorden
kun je niet definiëren. Een naam is óf een variabele óf een functie, niet allebei.
Formules (`:=`) die van zichzelf afhangen geven een fout ("kringverwijzing").

## 10. Gereserveerd voor latere fases ⏳

- Matrices en vectoren: `[1, 2; 3, 4]` (rijen gescheiden door `;`, alle rijen even lang)
- Lijsten: `{1, 2, 3}`
