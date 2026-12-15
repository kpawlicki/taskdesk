---
paths:
  - "web/App.tsx"
  - "web/Chat.tsx"
  - "web/Panel.tsx"
  - "web/NewSession.tsx"
  - "web/dialogs.tsx"
  - "web/SideHide.tsx"
  - "web/sidehide.ts"
  - "web/css/side-hide.css"
  - "web/newdraft.ts"
  - "ios/Taskdesk/NewTaskDrafts.swift"
---

New tasks that did not start (a failed start, maybe long after the next New task opened) wait in a list and never replace the text being typed: web `web/newdraft.ts` (localStorage, without the error; tests `web/newdraft.test.ts`), iPhone `WaitingDraft` in `ios/Taskdesk/NewTaskDrafts.swift` (`Store.waitingDrafts`, saved in UserDefaults `newTask.waiting` without the error). An empty New task opens with the first of them (the project's own first); on the iPhone it stays on the list until New task starts it (a failed start puts it back) or its text is cleared, so Cancel or a swipe down loses nothing (#3123, tests `NewTaskDraftsTests`, `WaitingDraftsKeptTests`). Android keeps its list (`Store.waitingDrafts`) in memory and takes the draft off it on opening.

The desktop sidebar saves hidden rows on this device (`web/sidehide.ts`). The Hidden rows bar above the account row appears when that list is nonempty and expands to restore rows one at a time. Settings › App › Sidebar always lists all five rows with switches. The switches, bar and command palette use the same hide and restore action.

`web/App.tsx` (shell, keys, footer), `Chat.tsx`, `Panel.tsx`, `NewSession.tsx` (New task: folder chips, the Repeat chip, the composer), `Models.tsx` (the model list cache and labels), `ModelPicker.tsx` (the model picker for all providers: a bar of provider icons on top, search, favourites (the ♥ tab also lists each ready provider's last used model, kept on this device, and its recommended one; the phone apps have the same picker: iOS `ModelPicker.swift` + `ModelRows.swift`, Android `ui/ModelSheet.kt` + `ModelRows.kt`, all three run `web/modelpicker.cases.json`; their logos are made from `web/Logo.tsx` by `scripts/phone-logos.mjs`, checked in `pnpm test`; the phone reads and saves the favourites through `/api/settings/favorites`; the phones show the picked model's options as chips under the list (iOS `ModelOptions.swift`, Android `ModelOptions.kt`, the rules of `modeloptions.ts` with `nextTraits`, all three run `web/modeloptions.cases.json`; the phone sets them with the task action `traits`; New task on both phones opens the same picker from its Model row (Android `ui/NewTaskScreen.kt` `ModelField`, iOS `NewTaskView.swift` `modelField`: Default, Automatic or a model with its options) and starts the task with `provider`, `model` and `traits`, a voice task too (`VoiceOutbox.Item.NewTask`); shots `SHOTS_ONLY=models` 87/88), ⌘1–9, the Reasoning column and Speed/Ultracode for the picked model; the reply box's model button `ModelTrigger`, ⌘⇧M / ⌘⇧E; rules in `modelpicker.ts`, the options per model in `modeloptions.ts`, a task's picks in `Task.traits`, tested), `dialogs.tsx` (also ⇧A accounts and providers), `Onboarding.tsx` (welcome tour), `styles.css`.

On the web and in the desktop app, opening a preview from chat adds a new tab to the right panel and selects it. Opening the same link again adds another tab with its own page state. Picking a page from inside a Preview tab opens it in that tab.
