/** Opens the panel of the themes over the form which has its button: see ThemesModal.svelte */
class ThemeManager {
  #request = $state.raw(null);

  get request() {
    return this.#request;
  }

  /**
   * @param {Object} request - What the panel needs from the form
   * @param {HTMLElement} request.opener - The button, which gets the focus again
   * @param {() => Object} request.getStyle - The one in the form, to start from its theme and its font
   * @param {() => Array<Object>} [request.getStoryThemes] - The themes which are only in the story
   * @param {string} [request.title] - For the preview
   * @param {string} request.useLabel - The button which chooses a theme for the form
   * @param {() => boolean} [request.canUse]
   * @param {(theme: string|Object) => void} request.onUse - With an id if the theme is ready-made
   * @param {(before: Object, after: Object|null) => void} request.onChange - A theme of the author was changed, or deleted
   */
  open(request) {
    this.#request = request;
    // @ts-ignore - Bootstrap is available globally
    bootstrap.Offcanvas.getOrCreateInstance("#themesModalCanvas").show();
  }
}

export const themeManager = new ThemeManager();
