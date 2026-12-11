# DALŠÍ SLOVO

Sesterská appka ke SLOVU (o složku výš). Uživatel napíše začátek textu (max 40 slov) a AI tipne, **jaké slovo přijde hned po něm**: nejpravděpodobnější slovo plus deset dalších. Klepnutím se tip přijme, připíše se na konec textu a AI hned tipuje další. Když uživatel přepíše něco dřív v textu, AI po krátké pauze tipne znovu a ukáže, co čekala před úpravou.

## Proč vznikla

SLOVO ukazuje doplňování mezery uprostřed věty: model vidí text **před i za** mezerou. Tak ale jazykový model text nepíše. Při generování vidí jen to, co už je napsané, a hádá další kousek. DALŠÍ SLOVO dělá přesně tohle, takže na workshopu jde ukázat:
- že model píše slovo po slově a každé přijaté slovo se stává kontextem pro další tip,
- jak změna dřívějšího slova změní tip na konci (srovnání „Před úpravou textu AI čekala: …“),
- že další slovo často není podstatné jméno, ale předložka, spojka nebo čárka,
- že stejný text dá při opakovaném tipu jiný výsledek (srovnání „Minule na stejný text AI tipla: …“).

## Model a prompt

Stejný model a nastavení jako SLOVO (`gpt-6-luna`, `reasoning_effort: 'none'`, viz `../CLAUDE.md`), jen `max_completion_tokens: 600` a `RESULT_COUNT = 11`.

Prompt je **prefix + few-shot**: model dostane `Vstup: "začátek textu"` + `Výstup:` a čtyři vzorové příklady. Ty záměrně ukazují, že:
1. další slovo může být i příslovce nebo zájmeno (*„vystoupil“ → řečník, známý, také, …*),
2. tipem může být samotná interpunkce (*„byt voněl“ → vanilkou, skořicí, `.`, …*),
3. krátký kontext dává obecná funkční slova (*„Myslím si, že“ → to, je, by, se, …*),
4. po tečce začíná nová věta velkým písmenem (*„Venku celý den pršelo.“ → Večer, Děti, Proto, …*). Bez tohohle příkladu a pravidla model s vypnutým přemýšlením tipoval po tečce malé „a“ a další tečku.

Žebříček je **odhad modelu, ne změřená pravděpodobnost** (stejně jako ve SLOVU). Skutečná čísla by šla vzít z `logprobs`, jenže ty dávají tokeny, ne slova – česká slova se dělí na víc tokenů (viz Pokus 1 v `../CLAUDE.md`).

## Interpunkce

- AI smí tipnout `. , ? ! : ;` (`PUNCTUATION_NAMES`). V žebříčku se k znaménku píše jeho název („tečka“), aby bylo vidět i na projektoru.
- Přijatá interpunkce se přilepí k poslednímu slovu, slovo jde za mezeru (`acceptCandidate()`).
- „O krok zpět“ (`stepBack()`) postupuje po stejných krocích: nejdřív umaže interpunkci na konci, pak celé slovo.
- Samostatná pomlčka a jiné tokeny bez písmen se nepočítají do limitu 40 slov.

## Tok a souběh dotazů

- První tip spustí tlačítko nebo Enter. Potom appka tipuje sama: po každé změně textu výsledky zešednou (`isStale`) a po 900 ms bez psaní (`AUTO_PREDICT_DELAY_MS`) přijde nový tip. Když se text vrátí do původní podoby, starý tip znovu platí.
- Nový dotaz zruší rozběhnutý starý (`AbortController`), aby se neplatilo za zbytečné odpovědi. Pořadové číslo `requestSeq` zajistí, že se nikdy nezobrazí starší odpověď přes novější.
- Během dotazu jsou výsledky zešedlé a nejdou přijmout.
- Při 40 slovech AI ještě tipne, ale tipy nejde přijmout.

## Známá omezení

1. Srovnání s předchozím tipem se ukáže jen tehdy, když má text stejný počet slov (jinak by se srovnávaly tipy pro jiné místo v textu).
2. Když uživatel uprostřed psaní slova udělá pauzu, AI tipne pokračování po nedopsaném slově.
3. Velikost písmen nechává appka na modelu. Výjimka: když text končí `.`, `?` nebo `!`, kód tipům zvětší první písmeno a interpunkci zahodí (pojistka v `fetchPredictions()`, kdyby model pravidlo z promptu přehlédl).

## Diagnostika

Stejně jako ve SLOVU vypisuje `fetchPredictions()` do konzole prohlížeče model, `finish_reason`, `usage` a surovou odpověď, tady s prefixem `[DALŠÍ SLOVO]`.

## Deploy

Leží ve stejném repozitáři jako SLOVO, takže ji Netlify nasadí na adresu `/dalsislovo/`. Obě appky běží na stejné doméně a sdílejí API klíč v `localStorage` (`openai_api_key`): účastník ho zadá jen jednou. Funguje klíč od OpenAI i od OpenRouteru, stejně jako ve SLOVU.
