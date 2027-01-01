<script>
const ICONS = {
  folder: "folder",
  location: "door-open",
  thing: "box",
  character: "person-fill",
  word: "chat-dots",
  "text-group": "card-text",
  variable: "123",
  "automatic-variable": "cpu",
};

// The type can have spaces instead of dashes, as in the modal of the forms
// The main character and the containers have their own icons
let { type, isMain = false, isContainer = false } = $props();

const icon = $derived.by(() => {
  if (type === "character" && isMain) return "person-arms-up";
  if (type === "thing" && isContainer) return "archive";
  return ICONS[type?.replace(/ /g, "-")];
});
</script>

{#if icon}<i class="bi bi-{icon} me-2" aria-hidden="true"></i>{/if}
