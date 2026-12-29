<svelte:options customElement="{{
  tag: "bwc-about-modal",
  shadow: "none"
}}" />

<script>
import { version, license } from "../../../../../package.json";
import changelog from "../../../../../CHANGELOG.md?raw";
import licenseText from "../../../../../LICENSE?raw";
import { parseChangelog, splitInline } from "./changelog.js";

// Application information
const appName = "Aftertaste Builder";
const description = "A browserified editor for the Aftertaste text adventure game web app";
const author = "Riccardo Mazzei";
const versions = parseChangelog(changelog);
// the lines of the file are wider than the panel, which wraps the paragraphs by itself
const licenseParagraphs = licenseText.trim().split(/\n\s*\n/);
</script>

<style>
#aboutModalCanvas.sm {
  width: 25vw;
}

.changelog,
.license {
  overflow-wrap: anywhere;
}
</style>

<div class="offcanvas offcanvas-end sm" tabindex="-1" id="aboutModalCanvas" aria-labelledby="aboutModalCanvasLabel">
  <div class="offcanvas-header">
    <div class="d-flex justify-content-start align-items-center flex-grow-1">
      <h5 class="offcanvas-title" id="aboutModalCanvasLabel">
        <span class="text-light">{appName}</span>
      </h5>
    </div>
    <button type="button" class="ms-3 btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
  </div>
  <div class="offcanvas-body pt-0 px-1">
    <div class="bwc-edit-form">
      <div class="mb-4">
        <p class="text-muted mb-4">{description}</p>
      </div>
      
      <div class="mb-3">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <span class="text-muted">Version:</span>
          <span class="text-light fw-bold">{version}</span>
        </div>
        <div class="accordion accordion-flush mb-2">
          <div class="accordion-item">
            <h2 class="accordion-header">
              <button
                class="accordion-button collapsed p-2"
                type="button"
                data-bs-toggle="collapse"
                data-bs-target="#about-changelog"
                aria-expanded="false"
                aria-controls="about-changelog"
              >
                Changelog
              </button>
            </h2>
            <div id="about-changelog" class="accordion-collapse collapse">
              <div class="accordion-body changelog small p-2">
                {#each versions as { version, date, sections }, index (version)}
                  <details class="mb-2" open={index === 0}>
                    <summary>
                      <span class="text-light fw-bold">{version}</span>
                      {#if date}<span class="text-muted ms-1">{date}</span>{/if}
                    </summary>
                    {#each sections as { title, items }}
                      {#if title}<h3 class="fs-6 mt-2 mb-1">{title}</h3>{/if}
                      <ul class="ps-3 mb-2">
                        {#each items as item}
                          <li>
                            {#each splitInline(item) as { type, text }}
                              {#if type === "code"}<code>{text}</code>{:else if type === "bold"}<strong>{text}</strong
                                >{:else}{text}{/if}
                            {/each}
                          </li>
                        {/each}
                      </ul>
                    {/each}
                  </details>
                {/each}
              </div>
            </div>
          </div>
        </div>
        <div class="d-flex justify-content-between align-items-center mb-2">
          <span class="text-muted">Author:</span>
          <span class="text-light">{author}</span>
        </div>
        <div class="d-flex justify-content-between align-items-center">
          <span class="text-muted">License:</span>
          <span class="text-light">{license}</span>
        </div>
        <p class="text-muted small mt-2 mb-0">
          The license does not cover the stories which you create.
        </p>
      </div>
      
      <div class="accordion accordion-flush">
        <div class="accordion-item">
          <h2 class="accordion-header">
            <button
              class="accordion-button collapsed p-2"
              type="button"
              data-bs-toggle="collapse"
              data-bs-target="#about-license"
              aria-expanded="false"
              aria-controls="about-license"
            >
              License
            </button>
          </h2>
          <div id="about-license" class="accordion-collapse collapse">
            <div class="accordion-body license small p-2">
              {#each licenseParagraphs as paragraph}
                <p class="mb-2">{paragraph}</p>
              {/each}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>

