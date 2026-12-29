<script>
const ICONS = {
  folder: "folder",
  location: "door-open",
  thing: "box",
  character: "person-fill",
  word: "chat-dots",
  "text-group": "card-text",
  variable: "123",
};

// The type can have spaces instead of dashes, as in the modal of the forms
let { type, isMain = false } = $props(); // isMain: the main character has its own icon

const icon = $derived(type === "character" && isMain ? "person-arms-up" : ICONS[type?.replace(/ /g, "-")]);
</script>

{#if icon}<i class="bi bi-{icon} me-2" aria-hidden="true"></i>{/if}
