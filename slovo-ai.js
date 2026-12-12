// Společné nastavení modelu a prompt pro SLOVO. Načítá ho stránka (index.html)
// i serverová funkce netlify/functions/hadej.mjs, aby se s vlastním klíčem
// i se sdíleným hádalo stejně a model se měnil jen na jednom místě.
globalThis.SLOVO_AI = {
  // gpt-6.2-sol: nejlevnější model, který ještě pozná, jak kontext mění smysl
  // věty. Levnější gpt-6-luna dávala na „expertka zcela bez ___“ skoro stejné
  // tipy s „psal o tom i Blesk“ i bez toho, a tím celá demonstrace padala.
  // Jeden dotaz vyjde zhruba na 0,002 $ (prosinec 2026). Přemýšlení vypnout
  // nejde, model 'none' odmítá, 'low' stačí.
  MODEL: 'gpt-6.2-sol',
  REASONING_EFFORT: 'low',

  // 20 českých slov je kolem 100 tokenů; zbytek je rezerva
  // pro případ, že by model chvíli přemýšlel
  MAX_COMPLETION_TOKENS: 2000,

  // Cloze + few-shot: model dostane celou větu s mezerou ___ a tři vzorové
  // příklady. Všechny vzorové odpovědi musí sedět gramaticky i na to, co
  // následuje ZA mezerou – jinak by příklady učily model přesný opak pravidel.
  SYSTEM_PROMPT: `Dostaneš českou větu, ve které je jedno slovo nahrazeno značkou ___. Tvým úkolem je vypsat 20 různých českých slov, která by mohla mezeru vyplnit tak, aby věta byla gramaticky správná i významově smysluplná.

PRAVIDLA:
- Slovo musí být ve SPRÁVNÉM TVARU (pád, číslo, rod, čas) pro daný kontext.
- Slovo musí dávat smysl s ohledem na CELOU větu – tedy i na to, co následuje ZA mezerou.
- Seřaď od nejočekávanějšího po méně očekávané, ale stále smysluplné.
- Chci 20 RŮZNÝCH slov, žádné opakování.
- Mix: většina obvyklých, několik kreativních, ale vždy gramaticky a sémanticky platných.

FORMÁT: jedno slovo na řádek, bez číslování, bez interpunkce, bez vysvětlení.

PŘÍKLAD 1:
Vstup: "Na workshopu dneska večer vystoupil ___."
Výstup:
řečník
host
zpěvák
novinář
hudebník
politik
herec
moderátor
miliardář
komik
kouzelník
profesor
ministr
ředitel
expert
autor
spisovatel
sportovec
vědec
prezident

PŘÍKLAD 2:
Vstup: "Všichni byli spokojení, jen jeden z ___ mejdanu byl blázen."
Výstup:
hostů
účastníků
návštěvníků
pořadatelů
organizátorů
hrdinů
aktérů
tanečníků
opilců
hudebníků
veteránů
protagonistů
tahounů
iniciátorů
přeživších
pamětníků
králů
matadorů
borců
mecenášů

PŘÍKLAD 3:
Vstup: "Viděl jsem lidi ___ šílenstvím, kteří skákali z okna."
Výstup:
posedlé
zasažené
ovládané
zachvácené
postižené
trpící
zničené
pomatené
strhané
přemožené
sevřené
naplněné
oslepené
zaslepené
opojené
zmožené
ochromené
omámené
otupělé
pohlcené`,

  // Stejný formát jako příklady v promptu – levnější modely se ho drží líp
  userMessage(clozeSentence) {
    return 'Vstup: "' + clozeSentence + '"\nVýstup:';
  },
};
