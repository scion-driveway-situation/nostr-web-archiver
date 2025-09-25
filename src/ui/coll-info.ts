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

  static get properties() {
    return {
      item: { type: Object },
      detailed: { type: Boolean },
      publishWait: { type: Boolean },
      nostrPubKey: { type: String },
      published: { type: Object },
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

      ${ItemInfo.compStyles}
    `;
  }

  render() {
    const coll = this.item;
    const detailed = this.detailed;

    return html`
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
                  <button
                    class="button is-small ${this.publishWait
                      ? "is-loading"
                      : ""}"
                    @click="${this.onPublish}"
                  >
                    <span class="icon is-small">
                      <fa-icon .svg="${fasUpload}"></fa-icon>
                    </span>
                    <span>Publish</span>
                  </button>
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
    this.publishWait = true;

    try {
      // first call the backend (service worker) to get the blossom auth event
      const authEvent = await fetch(`${apiPrefix}/c/${this.item!.id}/nostr`, {
        method: "POST",
        body: JSON.stringify({
          command: "prepare",
        }),
        headers: { "Content-Type": "application/json" },
      }).then((r) => r.json());

      // get this relay list as we'll use it
      const rl = await loadRelayList(this.nostrPubKey!);

      // gather the blossom server URLs here
      const events = await pool.querySync(
        rl.items.filter((r) => r.write).map((r) => r.url),
        {
          kinds: [10063],
          authors: [this.nostrPubKey!],
          limit: 1,
        },
        { label: "my-blossom" },
      );
      if (!events?.length) {
        throw new Error("no blossom servers configured");
      }
      const blossomServers = events[0].tags
        .filter(([name]) => name === "server")
        .map(([_, url]) => url);

      // then get the tags from the service worker backend (they will include metadata and the upload URLs)
      const tags = await fetch(`${apiPrefix}/c/${this.item!.id}/nostr`, {
        method: "POST",
        body: JSON.stringify({
          command: "finish",
          blossomServers,
          authEvent: await window.nostr.signEvent(authEvent),
        }),
        headers: { "Content-Type": "application/json" },
      }).then((r) => r.json());

      const event = await window.nostr.signEvent({
        kind: 4554,
        created_at: Math.round(Date.now() / 1000),
        content: "",
        tags,
      });

      await Promise.any(
        pool.publish(
          rl.items.filter((r) => r.write).map((r) => r.url),
          event,
          {
            onauth(evt) {
              return window.nostr.signEvent(evt);
            },
          },
        ),
      );

      console.log("published to nostr");
    } catch (e) {
      console.log("nostr share failed", e);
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
