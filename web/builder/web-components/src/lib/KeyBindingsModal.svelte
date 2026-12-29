<svelte:options customElement="{{
  tag: "bwc-key-bindings-modal",
  shadow: "none"
}}" />

<script>
const isMac = /mac/i.test(navigator.platform);
const MOD = isMac ? "Cmd" : "Ctrl";
const ALT = isMac ? "Option" : "Alt";

const SECTIONS = [
  {
    title: "Whole builder",
    bindings: [
      { keys: [MOD, "Z"], description: "Undo the last change" },
      { keys: [MOD, "Shift", "Z"], description: "Redo" },
    ],
  },
  {
    title: "Map",
    bindings: [
      { keys: ["Shift", "Drag"], description: "Select many locations" },
      { keys: ["Esc"], description: "Clear the selection, close what is open" },
    ],
  },
  {
    title: "Folders",
    bindings: [{ keys: ["Esc"], description: "Clear the search" }],
  },
  {
    title: "Debug script",
    bindings: [
      { keys: [ALT, "Enter"], description: "Run the command under the cursor, and go to the next line" },
      { keys: ["Ctrl", "Space"], description: "Show the suggestions" }, // Ctrl on macOS too
      { keys: [MOD, "F"], description: "Search" },
      { keys: [MOD, "/"], description: "Comment the line, or remove the comment" },
      { keys: [ALT, "↑ / ↓"], description: "Move the line" },
    ],
  },
];
</script>

<div class="offcanvas offcanvas-end" tabindex="-1" id="keyBindingsModalCanvas" aria-labelledby="keyBindingsModalCanvasLabel">
  <div class="offcanvas-header">
    <h5 class="offcanvas-title text-light" id="keyBindingsModalCanvasLabel">Key bindings</h5>
    <button type="button" class="ms-3 btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
  </div>
  <div class="offcanvas-body pt-0 px-1">
    <div class="bwc-edit-form">
      {#each SECTIONS as { title, bindings } (title)}
        <h6 class="text-light">{title}</h6>
        <table class="table table-sm mb-4">
          <tbody>
            {#each bindings as { keys, description } (description)}
              <tr>
                <td class="w-50 text-nowrap">
                  {#each keys as key, index (key)}{index ? " + " : ""}<kbd>{key}</kbd>{/each}
                </td>
                <td>{description}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/each}
    </div>
  </div>
</div>
