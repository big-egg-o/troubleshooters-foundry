# The Troubleshooters for Foundry VTT

An unofficial, fan-made game system for playing The Troubleshooters in Foundry Virtual Tabletop
**V14**, tested on build **371**.

The rules are not included: you need your own copy of The Troubleshooters core rulebook to play.

## Installation

In Foundry's Setup screen, open Game Systems, choose Install System and paste this manifest URL:

```
https://github.com/big-egg-o/troubleshooters-foundry/releases/latest/download/system.json
```

## At the table

* **Cast Characters** open on Skills. Click a skill name to roll, or edit the number to change it. Rolling a
  Skill ticks it for experience, also for Initiative and defences. Click the box to remove a tick or to add one for a
  Skill used without a roll.
  Gear & Traits holds gear kits, abilities and complications. Details & Notes holds plot hooks,
  languages and notes.
* **After the session** on the Skills page leads through experience in three steps; its number counts the ticked Skills.
  First use the ticks for Experience checks or an Ability being learned. Then pick the free improvement ticks, one per
  Skill or Ability. Last come the rewards the Director names. Closing the window keeps your place until you press
  Finish or roll the next Skill. Note ticks for a language by hand.
* **Gear & Traits** shows selected weapon tags and the skills used to learn each unfinished
  Ability. Check the weapon tags that should apply automatically. Non-lethal, Paralytic and Snaring
  change the choices for taking a hit. Gear kits, Abilities and
  Complications have a Notes field for what they do, in your own words.
* **Max Vitality** of a Cast Character follows Agility and the Combat Skills. Each
  Exhausted halves it, rounding down.
* **Exhausted and Intoxicated** have counters on the Cast Character sheet, up to 3. The token shows
  one icon for each. Clicking that icon adds the first one or removes them all. Set Out Cold by hand
  when the sheet says so. **Good night's sleep** removes one of each and restores Vitality. Removing
  an Exhausted any other way only raises Max Vitality.
  Both sheets list the other active Conditions; click one to remove it.
* **In Cover** is a marker among the token's Conditions. It changes no numbers, but while Smart
  buttons are on, only a character who has it is offered Agility as a defence. Whether the attack comes from another zone is up to you.
* **Director Characters** open on Skills & Attacks, with their tags at the top. When someone attacks them, only the
  Director sees these tags on the attack card. Click the die beside an attack to make
  the check, or the burst icon to roll damage directly. Leave Defence blank for a character
  who cannot defend. A blank Initiative rolls Alertness if it is in the Skills list, otherwise
  the Basic Skill.
* **Combat** links the attack, defence and damage cards when you target one token before
  attacking. The defender can expand **Which skill applies?** before choosing a defence.
  On a hit, the damage button shows the dice after weapon bonuses when the amount is known.
  The target's owner takes the hit with one button for Vitality loss and one for each available Condition.
  If there is no choice, the result applies immediately.
  Pick the weapon in the dialog when a Cast Character attacks. The only slotted weapon set to that Combat Skill is
  already picked. Only slotted gear kits for that Combat Skill are listed, and only slotted ones give the Long Reach bonus to Initiative. Extra damage dice there adds dice
  from attack options and Abilities to the damage button.
  A Recovery roll goes to the character who rolled it, whoever is targeted.
  When Initiative changes during a round, the tracker shows the new number at once. Anyone who has started their
  turn keeps their place until the round ends, and anyone raised above the current character before their turn acts
  right after them, so everyone gets one turn per round.
  **Aimed shot** adds 2 pips and 1 damage die to a ranged attack and lowers Initiative by 2 in the tracker.
  A weapon with a tag written like Reload (9–0) shows on the attack card when it is empty or jammed. Keep track of reloading yourself.
  Surprised ends by itself at the end of the character's turn.
  Without a target, Melee asks whether the check is an attack or a defence.
* **Flips** show the number the roll would become and whether it succeeds. A Flip costs 2 SP, or 1 SP
  with an Ability. The card only offers a Flip that turns a failure into a success or gives a
  higher success, which matters in opposed checks. A Flip that would turn a success into a failure is only offered to the Director, for
  a character with a Complication named Unlucky. An Initiative card offers a Flip that raises Initiative
  and updates the combat tracker. For a Director Character with a Flips number, the button shows how many are left and
  counts them down. Attacks in Mortal Peril stay free, and ending the fight restores the number. An Initiative Flip closes when the next turn starts, including the first turn of the fight.
* **Abilities**: click an Ability on the sheet, or drag it to the macro bar and click it there, to put its button on the
  character's newest check card. You decide whether the Ability fits. The button shows the Ability's notes when you
  point at it. An Ability that helps someone else, such as Cheerful, asks whose check it is for, rolls that check
  again and takes the Story Points from the helper. On your own Abilities, tick what they do under "Used on a check".
  A check can be rerolled once, and the new roll can be flipped.
* **Smart buttons** can be turned off in the game settings. New check cards then show every Flip and reroll
  option, whatever Abilities the character has, and every attack offers every defence, even when it missed.
* **Story Points** can be adjusted one at a time with the minus and plus buttons. Use Gain
  or spend to preview the new balance and post the reason to chat.
* **Directors** can start a session or post a challenge outcome from the Actors sidebar.
  Starting a session resets Story Points for all Cast Characters after confirmation. Skip it after a cliffhanger, and add
  the extra points for Socialise or Travel afterwards.

The sheets save changes as you edit. After updating the system, reload any open game tabs.

## Fan content notice

*This product is unofficial Fan Content for The Troubleshooters permitted under the Helmgast Fan Content Policy: https://helmgast.se/meta/fan-content-policy*

This project is not affiliated with, sponsored by or endorsed by Helmgast AB. The Troubleshooters,
its names, logos and other intellectual property belong to Helmgast AB.

## License

The code in this repository is released under the [MIT License](LICENSE). The license covers only
the code written for this project. It does not cover Helmgast AB's property (names, trademarks,
logos, rules text, illustrations or graphic design), which remains theirs and is used only as
permitted by the Helmgast Fan Content Policy.

## Development

Needs Node.js 24.22.3 or newer within Node 24.

```bash
npm ci
npm run check      # lint, rules, sheets, chat, translations and installer tests
npm run foundry    # start a local dev Foundry (see scripts/dev-foundry.mjs)
```

See `docs/design.md` in the source repository for design decisions, Foundry checks and release steps.
