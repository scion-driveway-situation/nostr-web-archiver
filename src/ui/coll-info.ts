import { html, css, wrapCss, apiPrefix } from "replaywebpage";
import { pool } from "@nostr/gadgets/global";
import { loadRelayList } from "@nostr/gadgets/lists";
import prettyBytes from "pretty-bytes";

import fasDownload from "@fortawesome/fontawesome-free/svgs/solid/download.svg";
import fasUpload from "@fortawesome/fontawesome-free/svgs/solid/upload.svg";
import fasCopy from "@fortawesome/fontawesome-free/svgs/regular/copy.svg";

import { ItemInfo } from "replaywebpage";
import wrRec from "../assets/icons/recLogo.svg";
import { type WrRecItem } from "../types";

//============================================================================
class WrRecCollInfo extends ItemInfo {
  shareWait = false;

  items?: WrRecItem[];
  item: WrRecItem | null = null;
  shareOpts: TODOFixMe;

  static get properties() {
    return {
      item: { type: Object },
      detailed: { type: Boolean },
      shareWait: { type: Boolean },
      shareOpts: { type: Object },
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

  // @ts-expect-error - TS7006 - Parameter 'changedProps' implicitly has an 'any' type.
  updated(changedProps) {
    if (changedProps.has("shareOpts") && this.shareOpts) {
      // shareOpts updated
    }

    if (changedProps.has("coll") && this.item) {
      // Fix for loading single collection from previous versions
      if (
        this.item.id === "main.archive" &&
        this.item.sourceUrl !== "local://main.archive"
      ) {
        this.item = { ...this.item, sourceUrl: "local://main.archive" };
      }
    }
  }

  render() {
    const coll = this.item;
    const detailed = this.detailed;
    const hasNostr = !!this.shareOpts?.nostrPubKey;

    return html`
      <div class="columns is-vcentered">
        <div class="column is-2">
          <p class="minihead">Name</p>
          <span class="subtitle has-text-weight-bold">
            ${
              detailed || coll?.sourceUrl == null
                ? html` ${coll?.title} `
                : html` <a href="?source=${encodeURIComponent(coll.sourceUrl)}"
                    >${coll?.title}</a
                  >`
            }
          </span>
        </div>

        <div class="column is-2">
          <p class="minihead">Date Created</p>
          ${coll?.ctime ? new Date(coll.ctime).toLocaleString() : ""}
        </div>
        <div class="column is-1">
          <p class="minihead">Total Size</p>
          ${prettyBytes(Number(coll?.size || 0))}
        </div>

        <div class="column is-2">
          <p class="minihead">Actions</p>
          <div class="button-row is-flex">
            <a
              href="${apiPrefix}/c/${
                this.item?.id
              }/dl?format=wacz&amp;pages=all"
              class="button is-small"
              title="Download WACZ"
            >
              <span class="icon is-small">
                <fa-icon aria-hidden="true" .svg="${fasDownload}"></fa-icon>
              </span>
            </a>
              ${
                hasNostr
                  ? html`
                      <button
                        class="button is-small ${this.shareWait
                          ? "is-loading"
                          : ""}"
                        @click="${this.onShare}"
                      >
                        <span class="icon is-small">
                          <fa-icon .svg="${fasUpload}"></fa-icon>
                        </span>
                        <span>Publish</span>
                      </button>
                    `
                  : html``
              }
            </div>
          </div>
        </div>

        ${
          coll?.loadUrl
            ? html` <div class="column is-3">
                <p class="minihead">Imported From</p>
                ${coll.loadUrl}
                <a
                  @click="${
                    // @ts-expect-error - TS7006 - Parameter 'e' implicitly has an 'any' type.
                    (e) => this.onCopy(e, coll.loadUrl)
                  }"
                  class="copy"
                  ><fa-icon .svg="${fasCopy}"></fa-icon
                ></a>
              </div>`
            : ""
        }
      </div>
    `;
  }

  async onShare() {
    this.shareWait = true;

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
      const rl = await loadRelayList(this.shareOpts.nostrPubKey);

      // gather the blossom server URLs here
      const events = await pool.querySync(
        rl.items.filter((r) => r.write).map((r) => r.url),
        {
          kinds: [10063],
          authors: [this.shareOpts!.nostrPubKey],
          limit: 1,
        },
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

    this.shareWait = false;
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
