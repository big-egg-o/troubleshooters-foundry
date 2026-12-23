/** Chat cards may be open in the sidebar and a pop-out at the same time. */
const pending = new WeakSet();

/**
 * Lock competing actions on the same message in this client until the dialog or update finishes.
 * A cancelled dialog must leave the action available for another try.
 * @param {HTMLButtonElement} button
 * @param {ChatMessage} message
 * @param {Function} action
 */
export function onCardAction(button, message, action) {
  button.addEventListener("click", async () => {
    if ( button.disabled || pending.has(message) ) return;
    pending.add(message);
    button.disabled = true;
    try {
      await action();
    } finally {
      pending.delete(message);
      button.disabled = false;
    }
  });
}

/**
 * An element with plain text, for the parts added to chat cards.
 * @param {string} tag
 * @param {string} [text]
 * @param {string} [className]
 * @returns {HTMLElement}
 */
export function element(tag, text = "", className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if ( className ) el.className = className;
  if ( tag === "button" ) el.type = "button";
  return el;
}

/** Turn localized plain text, including character and token names, into chat paragraphs. */
export function paragraphs(...lines) {
  return lines.map(line => `<p>${foundry.utils.escapeHTML(line)}</p>`).join("");
}
