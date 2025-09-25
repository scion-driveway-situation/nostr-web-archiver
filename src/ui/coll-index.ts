import type { PropertyValues } from "lit";
import type { NostrEvent } from "@nostr/tools/core";
import { ItemIndex, apiPrefix, html } from "replaywebpage";
import { property } from "lit/decorators.js";

import prettyBytes from "pretty-bytes";
import { type WrRecCollInfo } from "./coll-info";
import { type WrRecItem } from "../types";
import { loadRelayList } from "@nostr/gadgets/lists";
import { pool } from "@nostr/gadgets/global";

//============================================================================
export class WrRecCollIndex extends ItemIndex {
  @property({ type: Object })
  deleteConfirm: WrRecItem | null = null;
  sortedItems: WrRecItem[] = [];

  @property({ type: String })
  nostrPubKey: string | null = null;

  get sortKeys() {
    return [
      { key: "title", name: "Title" },
      { key: "ctime", name: "Archival Date" },
      { key: "size", name: "Total Size" },
    ];
  }

  async firstUpdated() {
    await this.loadItems();
  }

  updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);

    if (changedProperties.has("sortedItems") && this.sortedItems?.length) {
      this.dispatchEvent(
        new CustomEvent("colls-updated", {
          detail: { colls: this.sortedItems },
        }),
      );

      if (this.nostrPubKey) {
        loadRelayList(this.nostrPubKey).then(async (rl) => {
          const oldest =
            Math.floor(
              this.sortedItems.reduce(
                (oldest, curr) => (curr.ctime < oldest ? curr.ctime : oldest),
                Date.now(),
              ) / 1000,
            ) - 1;

          const events = await pool.querySync(
            rl.items.filter((r) => r.write).map((r) => r.url),
            {
              authors: [this.nostrPubKey!],
              kinds: [4554],
              since: oldest,
            },
            { label: "earlier-events" },
          );

          for (const item of this.sortedItems) {
            // get the blossom hash for this
            fetch(`${apiPrefix}/c/${item.id}/nostr`, {
              method: "POST",
              body: JSON.stringify({
                command: "prepare",
              }),
              headers: { "Content-Type": "application/json" },
            })
              .then((r) => r.json())
              .then((authEvent: NostrEvent) => {
                const blossomHash = authEvent.tags.find(
                  ([name]) => name === "x",
                )![1];

                // check if it matches any of the events we had published before
                for (const event of events) {
                  if (
                    event.tags.find(
                      ([name, url]) =>
                        name === "url" && url.includes("/" + blossomHash),
                    )
                  ) {
                    item.published = event;
                    this.requestUpdate();
                    break;
                  }
                }
              });
          }
        });
      }
    }
  }

  renderItemInfo(item: WrRecItem) {
    console.log("rendering", item, "published?", item.published);

    return html` <wr-rec-coll-info
      style="overflow: visible"
      data-coll="${item.id!}"
      .item=${item}
      .nostrPubKey=${this.nostrPubKey}
      .published=${item.published}
    >
    </wr-rec-coll-info>`;
  }

  render() {
    return html` ${super.render()} ${this.renderDeleteConfirm()} `;
  }

  renderDeleteConfirm() {
    if (!this.deleteConfirm) {
      return null;
    }

    return html` <wr-modal
      bgClass="has-background-grey-lighter"
      @modal-closed="${() => (this.deleteConfirm = null)}"
      title="Confirm Delete"
    >
      <p>
        Are you sure you want to permanentely delete the archive
        <b>${this.deleteConfirm.title}</b>
        (Size:
        <b>${prettyBytes(Number(this.deleteConfirm.size))}</b>)
      </p>
      <button @click="${this.doDelete}" class="button is-danger">Delete</button>
      <button @click="${() => (this.deleteConfirm = null)}" class="button">
        Cancel
      </button>
    </wr-modal>`;
  }

  // @ts-expect-error - TS7006 - Parameter 'event' implicitly has an 'any' type.
  onDeleteColl(event) {
    event.preventDefault();
    event.stopPropagation();

    if (!this.sortedItems) {
      return;
    }

    const index = Number(event.currentTarget.getAttribute("data-coll-index"));

    this.deleteConfirm = this.sortedItems[index];
  }

  async doDelete() {
    if (!this.deleteConfirm) {
      return;
    }

    this._deleting[this.deleteConfirm.sourceUrl] = true;
    this.requestUpdate();

    const info = this.renderRoot.querySelector<WrRecCollInfo>(
      `wr-rec-coll-info[data-coll="${this.deleteConfirm.id}"]`,
    );

    if (info) {
      await info.doDelete();
    }

    this.deleteConfirm = null;
  }

  renderEmpty() {
    return html`No archived items.`;
  }
}

customElements.define("wr-rec-coll-index", WrRecCollIndex);
