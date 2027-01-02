import { isLiveLinkSupported } from "../../../../../common/live-link.js";

export const canDebug = isLiveLinkSupported();

/** The tooltip of what opens the debug modal: why it is disabled, or null */
export const debugTitle = canDebug ? null : "This browser can debug only on a page with HTTPS, or on localhost";

export const openDebugModal = () => {
  // @ts-ignore - Bootstrap is available globally
  bootstrap.Modal.getOrCreateInstance("#debugModalCanvas").show();
};
