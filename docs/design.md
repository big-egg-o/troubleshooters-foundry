# Sheet design and release checks

## Character sheets

The Cast sheet opens on Skills. All 28 skills fit in its default window with the default font
settings. Gear & Traits groups the three embedded item types. Details & Notes keeps the
long text fields together. The Director sheet keeps fixed scores, skills and attacks on one
page so the Director can run a turn without switching pages.

Both sheets share `module/apps/actor-sheet.mjs` and `templates/actor-header.hbs`. Use the
shared header for resources and dice pools. Keep type-specific actions on their own sheets.
Foundry owns tab selection, form submission and scroll restoration. The tab buttons stay
available to observers when Foundry disables the form. All pages stay in the same form so
switching pages cannot drop unshown fields from the next update.

The sheet width controls the layout because a small window can sit on a large desktop.
A current and maximum value always travel together. Rollable names use a die icon, checked
skills keep a visible checkmark, and keyboard focus has an outline. Colors follow the
Foundry window's light or dark scheme. Scope styling to the system so other windows are
unaffected.

## Items and autosave

Item sheets scroll, and the weapon tag checkboxes wrap as the window shrinks. The gear
row and the attack and damage cards show selected tags alongside the player's notes. Only
the stored tag IDs affect rolls. A direct damage roll has no attack outcome, so it displays
the tags without adding conditional dice.

The Ability editor shows progress for unfinished Abilities with a positive cost. The
character sheet lists the relevant skills until the player marks the Ability as learned.
Reaching the cost leaves that decision to the player.

`module/apps/document-sheet.mjs` handles autosave for both character and item sheets.
When a field is already at its limit, Foundry can clamp the submitted value and skip
the document update. Refresh the form in that case so the field shows the saved value.

## Rolls and chat

* The After the session window keeps its step and results in the character's `experience` flag. A free
  improvement tick therefore stays used when the window is closed. Finish clears the flag, and so does the
  next rolled Skill, because play has gone on. A Skill ticked during a later step leads back to the first.
  Rewards have no limit per Skill and are a step of their own.
* The roll preview and the submitted check use the same pip calculation. The Story Point
  dialog shows the balance after the cap and lets players correct an unaffordable cost.
  Chat reports the actual gain, including a zero gain at the cap.
* A Flip that would turn a success into a failure is hidden from players. The Director sees it
  on the card of a Cast Character with the Unlucky Complication, and gives the 3 Story Points from
  the sheet. A failure that would stay a failure and a success that would get lower have no Flip
  either. It could still change whether a tag such as Reload applies, because those look at the ones
  digit. That is rare, so the table does it by hand.
* Everyone can flip for 2 Story Points (p. 106). Whether an Ability fits a check often depends on the story, so the
  system only stores what an Ability does to a check, and the player picks it. `module/abilities.mjs` puts it on
  the newest card, where the same rules decide if it can still change the check. Turning a failure into a success
  keeps the number and the Karma as rolled.
* Only a message's author or a Director can change a card. Someone who helps with an Ability therefore asks the
  author's client through a Foundry user query, or the Director's if the author is offline, and pays once it worked.
* The smart buttons setting is read when a card is drawn, so older cards keep their buttons until they change.
* A reroll takes back the combat effects of the replaced roll's Bad Karma, but not its Story Point.
  Prone is only removed if this defence caused it. Initiative cards have no reroll, because the
  Director can roll it again in the tracker.
* An initiative check uses the task check card. Its Flip is open while the tracker still shows the card's
  number, in the turn it was rolled in. After that, a higher number could move the character past
  the current turn and cost them their own. When the Director rolls for a character whose player is
  connected, that player becomes the message's author, because Foundry only lets the author change it.
* Linked cards change height when they render again. The chat log then scrolls back to the
  bottom, unless the player has scrolled up to read.
* Text inserted in chat paragraphs is escaped so names containing markup display as text.
* `attackIdOf` in `module/dice/attack.mjs` tells which attack a defence or damage card belongs
  to. An applied reroll counts even when the first damage roll was discarded.
* Actions on the same message share an in-flight guard in the current client, including
  pop-outs. This prevents a second click while a dialog or update is pending. Separate
  clients still coordinate through Foundry's document updates.
* Director skills and attacks are stored by position. Deletion requires confirmation and
  stops if another edit has replaced the row at that position.

## Targeted combat

The defence controls show the target and available skill scores to its owners. Expanding
the guidance keeps the longer explanation within reach on narrow chat cards. The damage
button uses the same dice count as the roll, including any bonus from Cutting or Precise.
A defence dialog stops if somebody else has already answered that attack.

The damage dialog previews the result for every eligible target, including characters
who have no decision to make. A warning appears when the loss would cause Out Cold or
death in Mortal Peril. Choosing a Condition shows the Vitality that the character keeps.
When nobody can choose a Condition, Apply damage still resolves the hit directly.

* Each automatic Soak roll records the damage message ID and actor UUID. Reopening the
  dialog uses the previous visible roll if the Protection dice still match and its author
  owns the actor. A result of zero counts. A new damage roll has its own Soak.
* Before writing the first change, the dialog checks the roll, Vitality, Protection,
  ownership and selected Conditions again. A stale choice stops the group. Foundry
  updates each actor separately, so simultaneous submissions can still race.
* A roll's owner records application on the original card. A defender who owns the
  target but cannot edit the roll links the result message to the original instead.
  The link counts while the result is visible and its author has ownership of the
  target. Keep the linked chat messages together during play.
* Recovery checks Out Cold at application time too. A previously rolled card cannot
  bypass the restriction on the character sheet.

## Verification

Run `npm ci` and `npm run check` with Node 24.22.3 or a later Node 24 release. The tests
exercise the pure rules, render sheet and dialog templates with small Foundry test doubles,
check translation keys and placeholders, and open a test installer in memory.
For a focused check of the chat controls, run `npm test -- tests/unit/combat-cards.test.mjs`.
The tests simulate separate owners and edits made while a dialog is open.

Use a development world for the checks that need Foundry itself. Link the checkout as
`Data/systems/troubleshooters` in the development data directory. Start it with
`npm run foundry -- --world <world-id>`. Reload the browser after module changes.

| Check | Expected result |
| --- | --- |
| Open both character types and resize down to 416 pixels wide | Resource pairs stay together. The active page scrolls vertically and the other pages remain reachable. |
| Switch pages, edit a field and reopen the sheet | The active page survives the edit. The saved field and values on other pages survive reopening. |
| Open a sheet as an observer | Navigation works. Editing and rolling stay disabled. |
| Resize a gear editor to 320 pixels and select Long Reach | All six options remain visible. Reopening the item preserves the selection. |
| Set damage to 12, enter 15 and leave the field | Both the editor and gear row show 12. |
| Roll an attack with a tagged kit, then roll its damage directly | Both cards show the selected tags. Only the attack outcome can grant conditional bonus dice. |
| Use a free improvement tick, close the window and open it again | The step is the same and the Skill stays locked. A tick added on the sheet leads back to the first step. |
| Roll a Skill, cancel another roll and roll Initiative | The rolled Skill and Alertness are ticked. The cancelled one is not. |
| Combine Hard difficulty with +5 gear pips and no other modifiers | The preview and roll show +3 net pips. |
| Add 9 Story Points at 11, then try spending 6 at 1 | The first gain stops at 12 and reports 1. The second action waits for a correction. |
| Cancel deletion of a Director attack | The row, damage and weapon tags remain unchanged. |
| Target a single token and resolve an attack | A defence links to its attack. Settled cards lose Flip, reroll and bind controls. |
| Reopen a cancelled hit with Protection after a reload | The same Soak result is used. No extra Soak message appears. |
| Preview a hit at 1 Vitality and switch to Wounded | The Out Cold warning gives way to the unchanged Vitality. Confirming applies only Wounded. |
| Apply a targeted hit as the defender on a separate client | The attacker can no longer reroll the damage. Eligible Good Karma Recovery becomes available to the defender. |

## Releases

Run `npm run package -- v1.2.3` with the intended tag to build locally. The script writes
`dist/system.json` and `dist/troubleshooters.zip` and leaves the development manifest untouched.
The ZIP contains a matching manifest at its root, the license, README and runtime files.
Update the file patterns in `scripts/package.mjs` and the installer tests when adding a new
runtime asset type.

Pull requests and pushes to main run the checks with read-only repository access. Publishing
a GitHub release runs those checks again at the release tag. Only the final upload job can
write release assets. If an upload fails, rerun the workflow for that release. Check that the
external manifest's download URL points to the tagged ZIP before announcing the update.
