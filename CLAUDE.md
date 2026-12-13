# SLOVO

Webová aplikace, která ukazuje, **jak velký jazykový model vidí češtinu**. Uživatel napíše českou větu (max 40 slov), označí jedno slovo, a aplikace ukáže žebříček 20 alternativních slov, která by AI v daném kontextu na to místo napsala.

Používá se jako interaktivní demo na AI workshopech a přednáškách Miloše Čermáka.

## Účel

Demonstrovat, **že AI v jádru dělá jedinou věc: hádá další slovo na základě pravděpodobnosti**. Aplikace dává účastníkovi okno do toho, jak model „vidí" češtinu — co považuje za běžné, co za vzácné, co vůbec nečeká.

## Architektura

- **Stránka** (`index.html`) — vzhled, styly i logika. Model, prompt a formát dotazu jsou zvlášť ve `slovo-ai.js`, protože je sdílí se serverovou funkcí.
- **Dvě cesty k modelu:**
  - **Bez klíče (výchozí na webu):** stránka pošle jen větu s mezerou na `/api/hadej`, serverovou funkci na Netlify (`netlify/functions/hadej.mjs`). Ta se zeptá OpenRouteru se sdíleným klíčem. Prompt a model drží server, takže funkce neumí nic než vrátit 20 slov.
  - **Vlastní klíč:** kdo si ho zadá (tlačítko „vlastní klíč“ vpravo nahoře), jde z prohlížeče rovnou do OpenAI nebo OpenRouteru jako dřív. Klíč zůstává v `localStorage` a nikam jinam se neposílá. Hodí se na workshopy, kde celý sál sdílí jednu IP adresu.
- **Žádná databáze.** Po otevření přímo z disku funkce neexistuje, appka pak chce vlastní klíč.

### Sdílený klíč a příspěvky

- Klíč od OpenRouteru je na Netlify v proměnné prostředí **`OPENROUTER_API_KEY`** (prosinec 2026, limit útraty asi 5 $ nastavený přímo u klíče na OpenRouteru). Do prohlížeče se nedostane.
- **Ochrana kreditu:** pevný limit u klíče (po vyčerpání OpenRouter vrací 402/403, funkce z toho udělá 402 a appka nabídne vlastní klíč nebo příspěvek), limit 20 dotazů za minutu z jedné IP (`config.rateLimit` ve funkci, Netlify ho umí na všech tarifech) a kontrola vstupu (jedna mezera `___`, nejvýš 620 znaků).
- Funkce posílá OpenRouteru hlavičky `HTTP-Referer` a `X-Title: SLOVO`, takže v přehledu útraty je SLOVO pod svým jménem.
- **Příspěvek:** pod žebříčkem (jen při hádání bez vlastního klíče) je prosba o příspěvek a odkaz na Stripe Payment Link (`DONATE_URL` ve stránce). Stejný odkaz „Přispět na provoz“ je natrvalo v patičce, takže ho vidí každý, i s vlastním klíčem. Peníze jdou na Stripe účet, kredit na OpenRouteru se nedobíjí sám.

## Použitý model

**`gpt-6.2-sol`** (OpenAI Chat Completions API), nastavený v `MODEL` ve `slovo-ai.js` (platí pro obě cesty, s vlastním klíčem i bez něj). Cena 2 $ za milion vstupních a 10 $ za milion výstupních tokenů, jeden dotaz vyjde zhruba na **0,002 $** (asi 500 dotazů za dolar) a odpověď přijde za 2–4 s.

### Proč ne nejlevnější model

Celé demo stojí na tom, že **kontext změní tipy**. Testovací dvojice z workshopů:
- *„Na workshopu AI přednášela expertka zcela bez ___.“* → přípravy, poznámek, prezentace…
- *„Naprostý šok, psal o tom i Blesk. Na workshopu AI přednášela expertka zcela bez ___.“* → oblečení, šatů, prádla…

Tohle umí jen dost velký model: musí vědět, že „psal o tom Blesk“ znamená skandál. Test z 12. 12. 2026 (přes OpenRouter, stejný prompt):

| Model | Cena za dotaz | Pozná Blesk? |
|---|---|---|
| `gpt-6-luna` (none / low / medium) | 0,0001–0,0005 $ | ne, obě věty dávají přípravy, ostychu, zábran |
| `gpt-5.6-luna` | 0,0005 $ | ne |
| `gpt-6.1-terra` (s přemýšlením i bez) | 0,001–0,0025 $ | jen občas |
| **`gpt-6.2-sol` (low)** | **0,002 $** | **ano, 4× z 5** |
| `gpt-6-sol` (medium) | 0,006 $ | ano, 2× ze 2 |
| `gpt-5.5` (none i medium) | 0,006–0,02 $ | ano, pokaždé |

V prosinci 2026 jsme kvůli ceně na pár dní přešli na `gpt-6-luna` s vypnutým přemýšlením a demo přestalo fungovat. **Na levnější model nepřecházej, dokud na něm neprojde tahle dvojice vět.**

Nastavení volání:
- **`reasoning_effort: 'low'`** (`REASONING_EFFORT` ve `slovo-ai.js`) — gpt-6.2-sol hodnotu `'none'` odmítá s chybou. Na `'low'` v testu skoro nepřemýšlel a odpověď nezdržel.
- **`max_completion_tokens: 2000`** — 20 slov je kolem 100 tokenů, zbytek je rezerva pro přemýšlení.
- `temperature` neposíláme.
- Časový limit 30 s (`REQUEST_TIMEOUT_MS`), aby appka při výpadku API nevisela na načítání.

**OpenRouter:** appka bere i klíč od OpenRouteru (začíná `sk-or-`, rozhoduje `getProvider()`). Dotaz pak jde na `openrouter.ai/api/v1` s modelem `openai/gpt-6.2-sol` za stejnou cenu. V prosinci 2026 ověřeno naživo: OpenRouter přijímá `reasoning_effort` i `max_completion_tokens`.

Starší levné modely (`gpt-4.1-mini`, `gpt-4o-mini`, `gpt-5.4-nano`) OpenAI vede jako deprecated, `gpt-4.1-nano` už je vypnutý.

## Algoritmus — cesta od slabého řešení k funkčnímu

Při vývoji jsme procházeli třemi pokusy, než jsme dospěli k použitelnému řešení.

### Pokus 1: Logprobs + prefix completion (NEFUNGOVALO)

První verze používala `gpt-4o-mini` s parametry `logprobs: true` a `top_logprobs: 20`. Model dostal text **před** vybraným slovem a my jsme dostali pravděpodobnostní distribuci pro **další jeden token**.

**Proč to nefungovalo:**
1. GPT tokenizer rozkládá česká slova na víc subword tokenů (např. *„řečník"* = *„řeč"* + *„ník"*). Vrácené alternativy byly proto **začátky slov** (*bě*, *hr*, *sm*, *zp*), ne celá slova.
2. Model viděl jen prefix, ne kontext **za** mezerou — pro větu *„Všichni byli spokojení, jen ___ odvedle se pozvracel"* tedy nevěděl, že potřebuje substantivum mužského rodu, a vracel zájmena (*on, ona, někteří*).

### Pokus 2: Sampling celých slov + prefix (LEPŠÍ, ALE STÁLE ŠPATNĚ)

Druhá verze zavedla **empirické vzorkování**: jeden API call s `n: 50`, `temperature: 1.3`, který vrátil 50 různých dokončení. Z každého jsme extrahovali první celé slovo a spočítali frekvence.

**Co tím vyřešili:**
- Vrácené hodnoty jsou **celá česká slova** (ne tokeny)
- Procenta jsou empirická („AI tento návrh volila 12× z 50")

**Co stále nefungovalo:**
- Model pořád viděl jen prefix → pro slovo uprostřed věty navrhoval gramaticky/sémanticky špatné varianty (např. pro *„jeden z ___ mejdanu byl blázen"* vracel jako 88% návrh *„mejdanu"* — slovo, které je hned za mezerou)

### Pokus 3: Cloze + few-shot + jeden call (FUNGUJE)

Aktuální verze používá čtyři klíčové změny:

**a) Cloze místo prefix completion**
Místo aby AI dostala jen text před mezerou, dostane **celou větu s označenou mezerou** (vybrané slovo je nahrazeno značkou `___`, stejnou, jakou používají few-shot příklady v system promptu). Tím model vidí kontext **před i za** mezerou a může navrhnout slovo, které sedí gramaticky (správný pád, číslo, rod, čas) i významově.

**b) Few-shot prompting**
Systémový prompt obsahuje **tři detailní příklady** vzorových vstupů a výstupů (v různých gramatických polohách: nominativ, genitiv plurál, příčestí trpné). Model tedy přesně ví, jaký formát výstupu chceme.

**c) Jedno chytré volání místo 50 vzorků**
Místo opakovaného vzorkování AI **najednou vygeneruje žebříček 20 slov** seřazený od nejočekávanějšího po nejméně očekávané. Jeden API call, rychlejší a koherentnější.

**d) Upgrade modelu**
Z `gpt-4o-mini` jsme přešli nejprve na `gpt-4o` (řádově lepší česky), pak na `gpt-5.5-2026-04-23` a v prosinci 2026 na levnější `gpt-6.2-sol`. Pokus s ještě levnější `gpt-6-luna` nevyšel (viz Použitý model).

**e) Vstup ve stejném formátu jako příklady**
Uživatelská zpráva má tvar `Vstup: "…věta s ___…"` + `Výstup:`, přesně jako few-shot příklady. Levnější modely se takového vzoru drží spolehlivěji.

### Zacházení s interpunkcí

Věta se dělí na slova jen podle mezer, takže token může nést interpunkci („řečník."). Funkce `splitWord()` rozloží token na tři části: interpunkci před slovem, jádro a interpunkci za ním. Z toho plyne:

- **Do cloze věty jde `___` jen místo jádra**, interpunkce zůstává: `Na workshopu dneska večer vystoupil ___.` Model tak vidí, že věta v tom místě končí.
- **Porovnání uživatelova slova s žebříčkem** běží přes `normalizeWord()` (jádro slova malými písmeny), takže tečka nebo uvozovka za slovem neshodí shodu.
- **Token bez písmen a číslic** (typicky samostatná pomlčka „–“) není slovo: nepočítá se do limitu 40 slov a nejde vybrat (`isWord()`).
- **Odpověď modelu** čte `extractWord()`: umaže případné číslování nebo odrážky („1. řečník“, „- host“), které levnější modely občas přidají, a nechá velikost písmen, jak ji model napsal (kvůli vlastním jménům). Duplicity se vyřazují bez ohledu na velikost písmen.

### Aktuální system prompt

```
Dostaneš českou větu, ve které je jedno slovo nahrazeno značkou ___.
Tvým úkolem je vypsat 20 různých českých slov, která by mohla mezeru
vyplnit tak, aby věta byla gramaticky správná i významově smysluplná.

PRAVIDLA:
- Slovo musí být ve SPRÁVNÉM TVARU (pád, číslo, rod, čas) pro daný kontext.
- Slovo musí dávat smysl s ohledem na CELOU větu – tedy i na to, co
  následuje ZA mezerou.
- Seřaď od nejočekávanějšího po méně očekávané, ale stále smysluplné.
- Chci 20 RŮZNÝCH slov, žádné opakování.
- Mix: většina obvyklých, několik kreativních, ale vždy gramaticky
  a sémanticky platných.

FORMÁT: jedno slovo na řádek, bez číslování, bez interpunkce,
bez vysvětlení.

[+ tři podrobné příklady vstupu a výstupu]
```

Příklady musí samy dodržovat pravidla, jinak model učí opak. V prosinci 2026 jsme z nich vyhodili chyby: *„vystoupil kapela“* (špatný rod), *„lidi zbavené šílenstvím“* (špatný pád) a v příkladu s *„jeden z ___ mejdanu“* slova, která nesedí k *mejdanu* (*sousedů, spolužáků*), nemají mužský rod (*hvězd*) nebo by potřebovala předložku *ze* (*svědků*).

## UI a vizualizace

- Swiss minimalist styl + JetBrains Mono v žebříčku
- Béžové pozadí (`#f4f1ec`), černý text, červený akcent (`#c8392c`)
- **Sloupce v žebříčku jsou rank-based, ne procentuální** — protože jednorázový výstup z modelu nemá reálné pravděpodobnosti. Lineární decay od 100 % šířky na ~10 % šířky, aby vizualizace zůstala čitelná. Procenta jsme vyhodili záměrně — bývalo by zavádějící je ukazovat.
- Pokud je slovo uživatele v žebříčku, je jeho sloupec **červený** a callout pod žebříčkem to oznámí. Pokud není, callout řekne: *„AI tohle slovo nečekala."*
- Ze stejného důvodu (žádné skutečné pravděpodobnosti) se načítání jmenuje „AI hádá“, ne „Počítám pravděpodobnosti“, a poznámka pod žebříčkem říká, že délka sloupce ukazuje jen pořadí.
- Věta se píše do víceřádkového pole s počítadlem slov (`0 / 40 slov`); Enter ji odešle. Slova se pak zobrazí jako menší dlaždice, aby i 40slovná věta zůstala čitelná na mobilu.
- Patička nese podpis AIdventu 2026 (den 13) podle `snippety/aidvent-podpis.html` z projektu advent26.
- Chyby API se ukazují přímo na stránce (ne v `alert()`), u chyby 401 s radou zkontrolovat klíč.

## Známá omezení

1. **Velmi krátká funkční slova** (*jen, a, i, že, ne*) občas vrátí nesmysluplné varianty, protože v dané pozici je v češtině extrémní variabilita.
2. **Slang a regionalismy** model může označit za negramatické.
3. **Věty nad 40 slov** nejsou podporované (konstanta `MAX_WORDS`) — delší věta se už nevejde na obrazovku mobilu.
4. **Sdílený kredit je konečný** — po vyčerpání limitu u klíče hádání bez klíče přestane fungovat, dokud se limit na OpenRouteru nezvedne. Kdo zadá vlastní klíč, hádá dál.

## Diagnostika

V kódu jsou v `fetchPredictions()` ponechány `console.log` výpisy (`[SLOVO]` prefix), které ukazují:
- model, který API skutečně použilo
- `finish_reason` z API
- `usage` (kolik tokenů model spotřeboval celkem vs. reasoning vs. completion)
- Surový text odpovědi

Pokud appka selhává, otevři DevTools (Cmd+Option+I, záložka Console) a uvidíš, co model vrátil.

**Pozor na chyby OpenAI:** u chybové odpovědi na `/chat/completions` (špatný klíč, nedostupný model, špatný parametr) OpenAI neposílá hlavičku CORS. Prohlížeč chybu schová a `fetch` spadne, jako by nešel internet. Proto `explainFetchFailure()` v tu chvíli zkusí `/models`, kde hlavička je, a podle odpovědi napíše, jestli je špatně klíč, model, nebo spojení. Na tohle se přišlo, když appka s klíčem od OpenRouteru hlásila „Jsi online?“.

## Deploy

Repozitář: [github.com/miloscermak/slovo](https://github.com/miloscermak/slovo)

Publikuje se přes **Netlify** napojený na GitHub — push do `main` spustí nasazení. Žádný build step, publish directory je kořen repozitáře. Funkci z `netlify/functions/` Netlify při nasazení zabalí sám. Místně jde zabalit příkazem `netlify build --offline` (výstup v `.netlify/`, je v `.gitignore`).

## Zrušené pokusy

**DALŠÍ SLOVO** (prosinec 2026): sesterská appka ve složce `dalsislovo/`, která tipovala další slovo po napsaném textu místo doplnění mezery. Fungovala špatně, a tak jsme ji zrušili. Kód zůstal v historii gitu (commit `6be676a` a oprava `76791a4`).

## Soubory

- `index.html` — stránka: vzhled, styly a logika
- `slovo-ai.js` — model, prompt a formát dotazu, společné pro stránku i funkci
- `netlify/functions/hadej.mjs` — serverová funkce pro hádání se sdíleným klíčem (`/api/hadej`)
- `netlify.toml` — bezpečnostní hlavičky, vypnutá cache (účastníci vždy dostanou nejnovější verzi) a balení funkce přes esbuild
- `CLAUDE.md` — tento dokument

## Autorství

Miloš Čermák, postaveno s asistencí Claude (Anthropic). Kód, vizuál i model lze libovolně upravovat.
