import { html, css, wrapCss, apiPrefix } from "replaywebpage";
import { property } from "lit/decorators.js";
import { pool } from "@nostr/gadgets/global";
import { loadRelayList } from "@nostr/gadgets/lists";
import prettyBytes from "pretty-bytes";

import fasDownload from "@fortawesome/fontawesome-free/svgs/solid/download.svg";
import fasUpload from "@fortawesome/fontawesome-free/svgs/solid/upload.svg";

import { ItemInfo } from "replaywebpage";
import wrRec from "../assets/icons/recLogo.svg";
import { type WrRecItem } from "../types";
import type { NostrEvent } from "@nostr/tools/core";
import { neventEncode } from "@nostr/tools/nip19";

//============================================================================
class WrRecCollInfo extends ItemInfo {
  publishWait = false;

  items?: WrRecItem[];
  item: WrRecItem | null = null;

  @property({ type: String })
  nostrPubKey: string | null = null;

  @property({ type: Object })
  published: NostrEvent | null = null;

  @property({ type: Boolean })
  showRelaySelector = false;

  @property({ type: Array })
  availableRelays: string[] = [];

  @property({ type: Array })
  availableBlossomServers: string[] = [];

  @property({ type: Array })
  selectedRelays: string[] = [];

  @property({ type: Array })
  selectedBlossomServers: string[] = [];

  @property({ type: String })
  publishStatus = "";

  @property({ type: Array })
  publishErrors: string[] = [];

  static get properties() {
    return {
      item: { type: Object },
      detailed: { type: Boolean },
      publishWait: { type: Boolean },
      nostrPubKey: { type: String },
      published: { type: Object },
      showRelaySelector: { type: Boolean },
      availableRelays: { type: Array },
      availableBlossomServers: { type: Array },
      selectedRelays: { type: Array },
      selectedBlossomServers: { type: Array },
      publishStatus: { type: String },
      publishErrors: { type: Array },
    };
  }

  static get styles() {
    return wrapCss(WrRecCollInfo.compStyles);
  }

  static get compStyles() {
    return css`
      :host {
        overflow: visible;
      }

      .columns {
        width: 100%;
      }
      .column {
        word-break: break-word;
        position: relative;
      }

      :host {
        width: 100%;
        height: 100%;
        min-width: 0px;
      }

      :host(.is-list) .columns {
        display: flex !important;
        flex-direction: column;
      }

      :host(.is-list) .column {
        width: 100% !important;
      }

      .minihead {
        font-size: 10px;
        font-weight: bold;
      }

      .button-row {
        align-items: center;
        flex-wrap: wrap;
      }

      .button-row *:not(:last-child) {
        margin-right: 0.5em;
      }

      .progress.is-small.mini {
        height: 2px;
        margin-top: 2px;
        width: calc(100% - 0.5em);
      }

      .relay-selector-modal {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
      }

      .relay-selector-content {
        background: white;
        padding: 2rem;
        border-radius: 8px;
        max-width: 600px;
        max-height: 80vh;
        overflow-y: auto;
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
      }

      .relay-checkbox-group {
        margin-bottom: 1.5rem;
      }

      .relay-checkbox-item {
        display: flex;
        align-items: center;
        padding: 0.5rem;
        border: 1px solid #e0e0e0;
        border-radius: 4px;
        margin-bottom: 0.5rem;
      }

      .relay-checkbox-item input {
        margin-right: 0.75rem;
      }

      .relay-checkbox-item label {
        flex: 1;
        word-break: break-all;
        font-size: 0.9rem;
      }

      .relay-section-title {
        font-weight: bold;
        margin-bottom: 0.75rem;
        color: #333;
      }

      .relay-selector-buttons {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        margin-top: 1.5rem;
      }

      .publish-progress {
        min-width: 120px;
      }

      .publish-progress .progress {
        margin-bottom: 0.25rem;
      }

      ${ItemInfo.compStyles}
    `;
  }

  renderRelaySelector() {
    return html`
      <div class="relay-selector-modal" @click="${this.closeRelaySelector}">
        <div
          class="relay-selector-content"
          @click="${(e: Event) => e.stopPropagation()}"
        >
          <h3 class="title is-4">Select Relays for Publishing</h3>

          <div class="relay-checkbox-group">
            <div class="relay-section-title">
              Nostr Write Relays
              (${this.selectedRelays.length}/${this.availableRelays.length}
              selected)
            </div>
            ${this.availableRelays.length === 0
              ? html`<p class="has-text-grey-light">No relays found</p>`
              : this.availableRelays.map(
                  (relay) => html`
                    <div class="relay-checkbox-item">
                      <input
                        type="checkbox"
                        id="relay-${relay}"
                        .checked="${this.selectedRelays.includes(relay)}"
                        @change="${(e: Event) =>
                          this.toggleRelay(
                            relay,
                            (e.target as HTMLInputElement).checked,
                          )}"
                      />
                      <label for="relay-${relay}">${relay}</label>
                    </div>
                  `,
                )}
          </div>

          <div class="relay-checkbox-group">
            <div class="relay-section-title">
              Blossom Servers
              (${this.selectedBlossomServers.length}/${this
                .availableBlossomServers.length}
              selected)
            </div>
            ${this.availableBlossomServers.length === 0
              ? html`<p class="has-text-grey-light">
                  No blossom servers configured
                </p>`
              : this.availableBlossomServers.map(
                  (server) => html`
                    <div class="relay-checkbox-item">
                      <input
                        type="checkbox"
                        id="blossom-${server}"
                        .checked="${this.selectedBlossomServers.includes(
                          server,
                        )}"
                        @change="${(e: Event) =>
                          this.toggleBlossomServer(
                            server,
                            (e.target as HTMLInputElement).checked,
                          )}"
                      />
                      <label for="blossom-${server}">${server}</label>
                    </div>
                  `,
                )}
          </div>

          <div class="relay-selector-buttons">
            <button class="button" @click="${this.closeRelaySelector}">
              Cancel
            </button>
            <button
              class="button is-primary"
              @click="${this.confirmAndPublish}"
              ?disabled="${this.selectedRelays.length === 0 ||
              this.selectedBlossomServers.length === 0}"
            >
              Publish to Selected Relays
            </button>
          </div>
        </div>
      </div>
    `;
  }

  render() {
    const coll = this.item;
    const detailed = this.detailed;

    return html`
      ${this.showRelaySelector ? this.renderRelaySelector() : ""}
      <div class="columns is-vcentered">
        <div class="column is-5">
          <p class="minihead">Name</p>
          <span class="subtitle has-text-weight-bold">
            ${detailed || coll?.sourceUrl == null
              ? html` ${coll?.title} `
              : html` <a href="?source=${encodeURIComponent(coll.sourceUrl)}"
                  >${coll?.title}</a
                >`}
          </span>
        </div>

        <div class="column is-narrow">
          <p class="minihead">Archived At</p>
          <span class="is-size-7"
            >${coll?.ctime ? new Date(coll.ctime).toLocaleString() : ""}</span
          >
        </div>
        <div class="column is-narrow">
          <p class="minihead">Total Size</p>
          <span class="is-size-7">${prettyBytes(Number(coll?.size || 0))}</span>
        </div>

        <div class="column is-narrow">
          <p class="minihead">Actions</p>
          <div class="button-row is-flex">
            <a
              href="${apiPrefix}/c/${this.item
                ?.id}/dl?format=wacz&amp;pages=all"
              class="button is-small"
              title="Download WACZ"
            >
              <span class="icon is-small">
                <fa-icon aria-hidden="true" .svg="${fasDownload}"></fa-icon>
              </span>
            </a>
            ${this.nostrPubKey && !this.published
              ? html`
                  ${this.publishWait
                    ? html`
                        <div class="publish-progress">
                          <progress
                            class="progress is-small is-primary"
                            max="100"
                          ></progress>
                          <p class="is-size-7 has-text-grey">
                            ${this.publishStatus}
                          </p>
                        </div>
                      `
                    : html`
                        <button
                          class="button is-small"
                          @click="${this.onPublish}"
                        >
                          <span class="icon is-small">
                            <fa-icon .svg="${fasUpload}"></fa-icon>
                          </span>
                          <span>Publish</span>
                        </button>
                      `}
                `
              : html``}
          </div>
        </div>
        <div class="column is-3">
          ${this.published
            ? html`<p class="minihead">Published</p>
                <a
                  class="is-size-7"
                  target="_blank"
                  style="white-space: pre-wrap; word-wrap: break-word; word-break: break-all;"
                  href="https://websitestr.netlify.app/${neventEncode({
                    id: this.published.id,
                    author: this.published.pubkey,
                  })}"
                  >${new Date(
                    this.published.created_at * 1000,
                  ).toLocaleString()}</a
                >`
            : html``}
        </div>
      </div>
    `;
  }

  async onPublish() {
    // Load available relays and blossom servers, then show the selector modal
    this.publishWait = true;
    this.publishStatus = "Loading relays...";

    try {
      // Get the relay list
      const rl = await loadRelayList(this.nostrPubKey!);
      this.availableRelays = rl.items.filter((r) => r.write).map((r) => r.url);

      // Get blossom servers
      const events = await pool.querySync(
        this.availableRelays,
        {
          kinds: [10063],
          authors: [this.nostrPubKey!],
          limit: 1,
        },
        { label: "my-blossom" },
      );

      if (!events?.length) {
        throw new Error("No blossom servers configured");
      }

      this.availableBlossomServers = events[0].tags
        .filter(([name]) => name === "server")
        .map(([_, url]) => url);

      // Select all by default
      this.selectedRelays = [...this.availableRelays];
      this.selectedBlossomServers = [...this.availableBlossomServers];

      // Show the relay selector modal
      this.showRelaySelector = true;
    } catch (e) {
      console.log("Failed to load relays", e);
      alert(`Failed to load relays: ${e}`);
      this.publishStatus = "";
    }

    this.publishWait = false;
  }

  toggleRelay(relay: string, checked: boolean) {
    if (checked) {
      this.selectedRelays = [...this.selectedRelays, relay];
    } else {
      this.selectedRelays = this.selectedRelays.filter((r) => r !== relay);
    }
  }

  toggleBlossomServer(server: string, checked: boolean) {
    if (checked) {
      this.selectedBlossomServers = [...this.selectedBlossomServers, server];
    } else {
      this.selectedBlossomServers = this.selectedBlossomServers.filter(
        (s) => s !== server,
      );
    }
  }

  closeRelaySelector() {
    this.showRelaySelector = false;
  }

  async confirmAndPublish() {
    this.showRelaySelector = false;
    this.publishWait = true;
    this.publishStatus = "Preparing WACZ file...";
    this.publishErrors = [];

    try {
      // First call the backend (service worker) to get the blossom auth event
      const authEvent = await fetch(`${apiPrefix}/c/${this.item!.id}/nostr`, {
        method: "POST",
        body: JSON.stringify({
          command: "prepare",
        }),
        headers: { "Content-Type": "application/json" },
      }).then((r) => r.json());

      // Then get the tags from the service worker backend (they will include metadata and the upload URLs)
      // Use only the selected blossom servers
      this.publishStatus = `Uploading to blossom servers (${this.selectedBlossomServers.length})...`;

      const tags = await fetch(`${apiPrefix}/c/${this.item!.id}/nostr`, {
        method: "POST",
        body: JSON.stringify({
          command: "finish",
          blossomServers: this.selectedBlossomServers,
          authEvent: await window.nostr.signEvent(authEvent),
        }),
        headers: { "Content-Type": "application/json" },
      }).then((r) => r.json());

      this.publishStatus = "Signing announcement event...";

      const event = await window.nostr.signEvent({
        kind: 4554,
        created_at: Math.round(Date.now() / 1000),
        content: "",
        tags,
      });

      // Publish to only the selected relays
      this.publishStatus = `Publishing to ${this.selectedRelays.length} Nostr relay(s)...`;

      await Promise.any(
        pool.publish(this.selectedRelays, event, {
          onauth(evt) {
            return window.nostr.signEvent(evt) as TODOFixMe;
          },
        }),
      );

      // Set the published event so UI updates immediately
      this.published = event;
      this.publishStatus = "";
      this.requestUpdate();

      console.log(
        `Published to ${this.selectedRelays.length} relay(s) and ${this.selectedBlossomServers.length} blossom server(s)`,
      );
      alert("Successfully published to Nostr!");
    } catch (e) {
      console.log("Nostr share failed", e);
      this.publishErrors.push(String(e));
      alert(`Failed to publish: ${e}`);
    }

    this.publishWait = false;
  }

  async doDelete() {
    const resp = await fetch(`${apiPrefix}/c/${this.item!.id}`, {
      method: "DELETE",
    });
    if (resp.status === 200) {
      const json = await resp.json();
      this.items = json.colls;
    }
  }
}

customElements.define("wr-rec-coll-info", WrRecCollInfo);

export { WrRecCollInfo, wrRec };
