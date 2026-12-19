/**
 * Data model of a Complication (p. 74–75). It is a name only: the Story Points it gives are in the
 * Story Points dialog. Only Cast Characters have Complications.
 * @module data/complication
 */

import { refuseUnlessCast } from "./cast-only.mjs";

export default class ComplicationData extends foundry.abstract.TypeDataModel {
  /** @override */
  static defineSchema() {
    return {};
  }

  /** @override */
  async _preCreate(data, options, user) {
    if ( (await super._preCreate(data, options, user)) === false ) return false;
    return refuseUnlessCast(this.parent, "TROUBLESHOOTERS.Complication.CastOnly");
  }
}
