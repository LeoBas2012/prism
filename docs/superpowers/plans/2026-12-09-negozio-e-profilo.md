# Negozio e profilo (0.9.0, parte 3) — piano

> Esecuzione: nativa, in questa sessione (l'utente ha detto "inizia"). Spec: `docs/superpowers/specs/2026-12-09-0.9.0-design.md`.

**Goal:** negozio gratuito di temi e cornici fatti di soli dati, import colori da BetterDiscord, CSS locale filtrato, profilo con stato a scadenza, pronomi e distintivi guadagnati.
**Architecture:** un modulo puro `src/services/shop.ts` (formato, validazione, import, filtro CSS) con test node; una migrazione; funzioni in `stores/manage.ts`; UI in un nuovo `Shop.tsx` e ritocchi a Appearance, ProfileSettings, Avatar, ProfileHeader.

## Global Constraints
- Nessuna chiave pubblica; tutto passa da RLS. Un item non contiene mai CSS né URL: solo `#rrggbb`, numeri, booleani.
- Chiavi `decoration` esistenti restano; la cornice del negozio sta in `profiles.frame` (`#rrggbb,#rrggbb[,#rrggbb[,#rrggbb]][,spin]`).

## Review Focus
- Tema BetterDiscord senza variabili riconoscibili → errore chiaro, niente tema vuoto.
- CSS con `url(`, `@import`, commenti che nascondono `url(` → rifiutato.
- Stato scaduto non si mostra più, anche con l'app aperta.
- Installare due volte lo stesso oggetto non raddoppia il contatore.
- Un item di un altro non si può modificare né cancellare.

### Task 1: modulo puro e test
**Files:** Create `src/services/shop.ts`, `src/services/shop.test.mjs`.
**Produces:** `parseTheme(data): Theme | null`, `parseFrame(data): Frame | null`, `frameCss(frame: string): {background; animation?}`, `fromBetterDiscord(css: string): {name; author; theme: Theme} | null`, `safeCss(css: string): string | null` (null = rifiutato), `untilFor(choice)`, `statusActive(text, until)`.
- [ ] Test: tema valido/non valido; cornice 2..4 colori; `fromBetterDiscord` con `--brand-experiment`, `--background-primary`, `@name`; senza variabili → null; `safeCss` rifiuta `@import`, `url(`, `/**/u/**/rl`; accetta `:root{--glass:1}`.
- [ ] Implementa; esegui `node src/services/shop.test.mjs`.

### Task 2: migrazione
**Files:** Create `supabase/migrations/20261231000000_negozio_profilo.sql`.
- `shop_items`, `shop_installs`, funzione `shop_valid`, RPC `shop_install`, `badges_of`, colonne `profiles.frame`, `pronouns`, `custom_status_until`; semi di temi/cornici (autore null).
- [ ] `supabase db push`, poi verifica con lo script e2e.

### Task 3: dati e UI
**Files:** Modify `types/index.ts`, `stores/data.ts`, `stores/manage.ts`, `components/Avatar.tsx`, `ProfileHeader.tsx`, `ProfileSettings.tsx`, `Appearance.tsx`, `SettingsDialog.tsx`, `MemberList.tsx`; Create `components/Shop.tsx`.
- [ ] `tsc --noEmit`, prove e2e (scratchpad `shopE2E.mjs`), README, `prism.ts` PRISM_HELP.
