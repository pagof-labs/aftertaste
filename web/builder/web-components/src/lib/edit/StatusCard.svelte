<script>
import { onDestroy, untrack } from "svelte";
import { cubicInOut } from "svelte/easing";
import { prefersReducedMotion } from "svelte/motion";
import { slide } from "svelte/transition";
import { liveMode } from "../../../../core/live-mode.svelte.js";
import { isUnsavedStatusId } from "./form-utils.js";

// The card of a status, closed by default unless it is the current one. The mouse opens it only while it is over it, unless the user opens one of its
// sections. A click on its title keeps it open too, and the next one closes it

let {
  statusId = null,
  label = "",
  labelError = "", // what is wrong with the label, if anything
  isCurrent = false, // whether it is the one selected in the form
  onClose = () => {}, // called when it has closed, or when it shows another status
  onDelete = () => {},
  children
} = $props();

// So that the cards do not open and close while the mouse only crosses them
const OPEN_DELAY = 100;
const CLOSE_DELAY = 400;
const SLIDE_DURATION = 200;

// An unsaved status was just added by the user, who must write its label
const isOpenByDefault = () => isCurrent || isUnsavedStatusId(statusId);
let isKeptOpen = $state(untrack(isOpenByDefault));
let isHovered = $state(false);
let hasOpenSection = $state(false);
let staysOpen = $derived(isKeptOpen || hasOpenSection);
let isOpen = $derived(staysOpen || isHovered);
let hoverTimer = null;

const setHovered = (value, delay = 0) => {
  clearTimeout(hoverTimer);
  if (delay) hoverTimer = setTimeout(() => (isHovered = value), delay);
  else isHovered = value;
};

onDestroy(() => clearTimeout(hoverTimer));

// The forms reuse the cards for other statuses, e.g. when another entity is opened. A new status which was saved is the same
let lastStatusId = untrack(() => statusId);
$effect.pre(() => {
  const newStatusId = statusId;
  untrack(() => {
    if (newStatusId === lastStatusId) return;
    const wasSaved = isUnsavedStatusId(lastStatusId) && !isUnsavedStatusId(newStatusId);
    lastStatusId = newStatusId;
    if (wasSaved) return;
    close();
    onClose();
    isKeptOpen = isOpenByDefault();
  });
});

// The current status can change while the form is open: the user chooses another one, or the game which is debugged does
let wasCurrent = untrack(() => isCurrent);
$effect.pre(() => {
  const isNowCurrent = isCurrent;
  untrack(() => {
    if (isNowCurrent === wasCurrent) return;
    wasCurrent = isNowCurrent;
    isKeptOpen = isOpenByDefault();
  });
});

const close = () => {
  isKeptOpen = false;
  hasOpenSection = false;
  setHovered(false);
};

const toggle = () => {
  if (staysOpen) close();
  else isKeptOpen = true;
};

const findOpenSection = (node) => !!node.querySelector(".accordion-button:not(.collapsed)");

// Opened again before the end of the animation, it still has the section which was open
const handleIntroStart = (event) => {
  hasOpenSection = findOpenSection(event.currentTarget);
};

// Bootstrap opens and closes the sections. When another one is opened, "hidden" comes while that is already open
const watchSections = (node) => {
  const handleShow = () => (hasOpenSection = true);
  const handleHidden = () => (hasOpenSection = findOpenSection(node));
  node.addEventListener("show.bs.collapse", handleShow);
  node.addEventListener("hidden.bs.collapse", handleHidden);
  return {
    destroy() {
      node.removeEventListener("show.bs.collapse", handleShow);
      node.removeEventListener("hidden.bs.collapse", handleHidden);
    }
  };
};

// A touch has no hover: it only clicks
const handlePointerEnter = (event) => {
  if (event.pointerType === "mouse") setHovered(true, OPEN_DELAY);
};
</script>

<style>
.chevron {
  transition: transform var(--duration) ease-in-out;
}
.chevron.open {
  transform: rotate(90deg);
}
@media (prefers-reduced-motion: reduce) {
  .chevron {
    transition: none;
  }
}
</style>

<div
    class="mb-3 border rounded p-2"
    role="presentation"
    onpointerenter={handlePointerEnter}
    onpointerleave={() => setHovered(false, CLOSE_DELAY)}>
    <input type="hidden" value={statusId} />
    <div class="d-flex justify-content-between align-items-center">
        <button
            type="button"
            class="me-2 d-flex align-items-center btn btn-link p-0 border-0 text-decoration-none text-light"
            style="cursor: pointer; background: none; color: inherit;"
            onclick={toggle}
            aria-expanded={isOpen}
            aria-label={staysOpen ? 'Collapse status' : 'Expand status'}>
            <i class="chevron mx-1 bi bi-chevron-right" class:open={isOpen} style:--duration="{SLIDE_DURATION}ms"></i>
            <h6 class="mb-0">{label || '(No label)'}</h6>
            {#if isCurrent}
                <span class="badge text-bg-info ms-2">Current</span>
            {/if}
            {#if labelError && !isOpen}
                <span class="badge bg-danger ms-2">{labelError}</span>
            {/if}
        </button>
        {#if !liveMode.isOn && (label != "initial" || isUnsavedStatusId(statusId))}
        <button
            type="button"
            class="btn btn-sm btn-outline-danger"
            onclick={() => onDelete()}>
            Delete
        </button>
        {/if}
    </div>
    {#if isOpen}
    <div
        class="mt-2"
        use:watchSections
        transition:slide={{ duration: prefersReducedMotion.current ? 0 : SLIDE_DURATION, easing: cubicInOut }}
        onintrostart={handleIntroStart}
        onoutroend={() => onClose()}>
        {@render children()}
    </div>
    {/if}
</div>
