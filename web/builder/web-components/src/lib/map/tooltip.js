// The tooltips of the map and of the directions in the forms, instead of the native ones of "title", whose delay cannot be changed

const DELAY = 500; // ms

/**
 * An attachment which shows a tooltip while the mouse is on an element. It is not the name of the element for the screen
 * readers: a button without a text also needs an aria-label.
 * @param {string|((element: Element) => string)} text - Plain, never HTML. Without a text there is no tooltip
 * @param {Object} [options]
 * @param {boolean} [options.isAtPointer] - Next to the mouse, for what is long or has a hole, such as a line
 * @param {number} [options.delay] - In ms
 */
export function tooltip(text, { isAtPointer = false, delay = DELAY } = {}) {
  return (element) => {
    let timer;
    let shown = null; // the Bootstrap tooltip
    let anchor = null; // what it is next to, if it is not the element
    let pointer = { x: 0, y: 0 };

    const hide = () => {
      clearTimeout(timer);
      shown?.hide(); // removes also aria-describedby
      shown?.dispose();
      anchor?.remove();
      shown = anchor = null;
    };

    const show = () => {
      const title = typeof text === "function" ? text(element) : text;
      if (!title || !element.isConnected) return;
      if (isAtPointer) {
        anchor = document.createElement("div");
        anchor.style.cssText = `position: fixed; left: ${pointer.x}px; top: ${pointer.y}px; width: 0; height: 0`;
        document.body.append(anchor);
      }
      shown = new bootstrap.Tooltip(anchor ?? element, {
        title,
        html: false,
        animation: false,
        container: document.body, // or the map would cut it, and zoom it
        customClass: "pe-none", // the mouse stays on the element
        trigger: "manual",
      });
      shown.show();
    };

    const track = ({ clientX, clientY }) => (pointer = { x: clientX, y: clientY });
    const start = (event) => {
      hide();
      track(event);
      timer = setTimeout(show, delay);
    };

    const listeners = {
      pointerenter: start,
      pointermove: track,
      pointerleave: hide,
      pointerdown: hide, // a click can open something there, or start to drag
      wheel: hide, // the map is zoomed
    };
    for (const [name, listener] of Object.entries(listeners)) {
      element.addEventListener(name, listener, { passive: true });
    }
    return () => {
      hide();
      for (const [name, listener] of Object.entries(listeners)) element.removeEventListener(name, listener);
    };
  };
}

/** The text for an element with the badge of a character or of a thing: its name only if it is cut */
export const getBadgeTooltip =
  ({ name, isInvisible, isProtected }) =>
  ({ firstElementChild: { scrollWidth, clientWidth } }) =>
    [scrollWidth > clientWidth && name, isInvisible && "invisible", isProtected && "protected entity"]
      .filter(Boolean)
      .join(" - ");

/** An attachment which replaces the native tooltips of the buttons in an element, for those of the library of the map */
export function replaceTitles(element) {
  const removers = [...element.querySelectorAll("button[title]")].map((button) => {
    const { title } = button;
    button.removeAttribute("title");
    return tooltip(title)(button);
  });
  return () => removers.forEach((remove) => remove());
}
