/**
 * Data model of a Complication (p. 74–75). It has only a name and the player's notes: the Story Points
 * it gives are in the Story Points dialog. Only Cast Characters have Complications.
 * @module data/complication
 */

export default class ComplicationData extends foundry.abstract.TypeDataModel {
  /** @override */
  static defineSchema() {
    return { notes: new foundry.data.fields.StringField({ required: true, blank: true }) };
  }
}
