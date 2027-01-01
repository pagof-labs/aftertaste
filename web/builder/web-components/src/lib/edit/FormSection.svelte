<script>
import { getContext } from "svelte";
import { FORM_SECTIONS } from "./FormSections.svelte";

// A section of a form, which must be in FormSections. Bootstrap opens and closes it. Its title only navigates, so it works also
// while the builder shows a game: the content must have its own ReadOnlyWhileLive
let {
  title,
  isOpen = false, // at the beginning
  error = "", // what is wrong in the section, if anything: the title shows it while the section is closed
  overlay = null, // a snippet shown in the center of the title while the section is closed. It can have buttons
  children
} = $props();

const uid = $props.id();
const id = `form-section-${uid}`;
const parentId = getContext(FORM_SECTIONS);

// Bootstrap changes the classes by itself: this only follows it
let isExpanded = $derived(isOpen);
const watchCollapse = (node) => {
  // not the events of what is inside, which bubble
  const handleShow = (event) => event.target === node && (isExpanded = true);
  const handleHide = (event) => event.target === node && (isExpanded = false);
  node.addEventListener("show.bs.collapse", handleShow);
  node.addEventListener("hide.bs.collapse", handleHide);
  return () => {
    node.removeEventListener("show.bs.collapse", handleShow);
    node.removeEventListener("hide.bs.collapse", handleHide);
  };
};

// The overlay covers the button of the section: a click which is not for one of its own buttons is for that button
let button = $state(null);
const handleOverlayClick = (event) => {
  if (!event.target.closest("button")) button.click();
};
</script>

<style>
/* The overlay is over the button, in its center: a button cannot contain others */
.section-title {
  display: grid;
}
.section-title > * {
  grid-area: 1 / 1;
}
.section-overlay {
  place-self: center;
  z-index: 4; /* Bootstrap gives 3 to the button with the focus */
  cursor: pointer;
  height: 4.1rem;
  overflow: hidden;
  transition: 0.35s ease; /* as the section, which Bootstrap opens */
  transition-property: height, opacity, visibility;
}
/* The title of the open section is as high as the others. Bootstrap changes the class */
.accordion-header:has(> :global(.accordion-button:not(.collapsed))) + .section-overlay {
  height: 2rem; /* less than the button, which decides the height */
  opacity: 0;
  visibility: hidden;
}
@media (prefers-reduced-motion: reduce) {
  .section-overlay {
    transition: none;
  }
}
</style>

<div class="accordion-item">
  <div class="section-title">
    <h2 class="accordion-header d-flex">
      <button
        bind:this={button}
        class="accordion-button {isOpen ? '' : 'collapsed'} p-2"
        type="button"
        data-bs-toggle="collapse"
        data-bs-target="#{id}"
        aria-expanded={isOpen}
        aria-controls={id}>
        {title}
        {#if error && !isExpanded}
          <span class="badge bg-danger ms-2 text-wrap text-start">{error}</span>
        {/if}
      </button>
    </h2>
    {#if overlay}
      <div class="section-overlay py-1" role="presentation" onclick={handleOverlayClick}>{@render overlay()}</div>
    {/if}
  </div>
  <div {id} class="accordion-collapse collapse {isOpen ? 'show' : ''}" data-bs-parent="#{parentId}" {@attach watchCollapse}>
    <div class="accordion-body p-2">{@render children()}</div>
  </div>
</div>
