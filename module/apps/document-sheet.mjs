/** Common Foundry form behavior for character and item sheets. */
export function systemSheet(Base) {
  return class extends foundry.applications.api.HandlebarsApplicationMixin(Base) {
    /** @override */
    static DEFAULT_OPTIONS = {
      classes: ["troubleshooters"],
      viewPermission: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER,
      window: { resizable: true },
      form: { submitOnChange: true }
    };

    /** Foundry skips the update render if a clamped value equals the stored one. @override */
    async _processSubmitData(event, form, submitData, options) {
      const result = await super._processSubmitData(event, form, submitData, options);
      if ( !result?.updated && !result?.created ) this.render();
      return result;
    }
  };
}
