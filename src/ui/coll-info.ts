import { html, css, wrapCss, apiPrefix } from "replaywebpage";

import prettyBytes from "pretty-bytes";

import fasDownload from "@fortawesome/fontawesome-free/svgs/solid/download.svg";
import fasUpload from "@fortawesome/fontawesome-free/svgs/solid/upload.svg";
import fasCopy from "@fortawesome/fontawesome-free/svgs/regular/copy.svg";
import fasShare from "@fortawesome/fontawesome-free/svgs/solid/share.svg";

import { ItemInfo } from "replaywebpage";
import wrRec from "../assets/icons/recLogo.svg";
import { type WrRecItem } from "../types";

//============================================================================
class WrRecCollInfo extends ItemInfo {
  shareWait = false;
  showShareMenu = false;
  shareWarn = false;
  shareProgressSize = 0;
  shareProgressTotalSize = 0;

  items?: WrRecItem[];
  item: WrRecItem | null = null;
  isUploadNeeded?: boolean;
  shareOpts: TODOFixMe;

  static get properties() {
    return {
      item: { type: Object },
      detailed: { type: Boolean },
      shareWait: { type: Boolean },
      showShareMenu: { type: Boolean },
      shareWarn: { type: Boolean },
      shareProgressSize: { type: Number },
      shareProgressTotalSize: { type: Number },

      isUploadNeeded: { type: Boolean },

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

  firstUpdated() {
    this.renderRoot.addEventListener(
      "click",
      () => (this.showShareMenu = false),
    );

    this.isUploadNeeded = Boolean(
      this.item?.uploadTime && this.item.mtime > this.item.uploadTime,
    );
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

      this.isUploadNeeded = Boolean(
        this.item?.uploadTime && this.item.mtime > this.item.uploadTime,
      );
    }
  }

  render() {
    const coll = this.item;
    const detailed = this.detailed;

    const hasNostr = !!this.shareOpts?.nostrPubKey;

    return html`
      <div class="columns">
        <div class="column is-2">
          <p class="minihead">Name</p>
          <span class="subtitle has-text-weight-bold">
            ${detailed || coll?.sourceUrl == null
              ? html` ${coll?.title} `
              : html` <a href="?source=${encodeURIComponent(coll.sourceUrl)}"
                  >${coll?.title}</a
                >`}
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
              href="${apiPrefix}/c/${this.item
                ?.id}/dl?format=wacz&amp;pages=all"
              class="button is-small"
              title="Download WACZ"
            >
              <span class="icon is-small">
                <fa-icon aria-hidden="true" .svg="${fasDownload}"></fa-icon>
              </span>
            </a>
            <button
              @click="${this.onShowImport}"
              class="button is-small"
              title="Import File"
            >
              <span class="icon">
                <fa-icon aria-hidden="true" .svg="${fasUpload}"></fa-icon>
              </span>
            </button>
            <button
              @click="${this.onShowStart}"
              class="button is-small"
              title="Start Archiving"
            >
              <span class="icon">
                <fa-icon aria-hidden="true" .svg="${wrRec}"></fa-icon>
              </span>
            </button>
          </div>
        </div>

        ${hasNostr
          ? html`
              <div class="column">
                <p class="minihead">Share (via Nostr)</p>
                <div class="button-row is-flex">
                  ${hasNostr ? this.renderNostrSharing() : ""}
                </div>
              </div>
            `
          : ""}
        ${coll?.loadUrl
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
          : ""}
      </div>
    `;
  }

  onShowImport() {
    const coll = this.item?.id;
    const title = this.item?.title;
    this.dispatchEvent(
      new CustomEvent("show-import", {
        bubbles: true,
        composed: true,
        detail: { coll, title },
      }),
    );
  }

  // @ts-expect-error - TS7006 - Parameter 'event' implicitly has an 'any' type.
  onShowShareMenu(event) {
    event.preventDefault();
    event.stopPropagation();
    this.showShareMenu = !this.showShareMenu;
  }

  onShowStart() {
    const coll = this.item?.id;
    const title = this.item?.title;
    this.dispatchEvent(
      new CustomEvent("show-start", {
        bubbles: true,
        composed: true,
        detail: { coll, title },
      }),
    );
  }

  // @ts-expect-error - TS7006 - Parameter 'event' implicitly has an 'any' type.
  toggleShareWarn(event) {
    localStorage.setItem(
      "nosharewarn",
      event.currentTarget.checked ? "1" : "0",
    );
  }

  renderShareWarn() {
    return html` <wr-modal
      bgClass="has-background-warning"
      @modal-closed="${() => (this.shareWarn = false)}"
      title="Share to Nostr?"
    >
      <div class="content is-size-7">
        <p>
          Do you want to share all the content in "<i>${this.item?.title}</i>"
          via Nostr?
        </p>
        <p>Your archiving session will be published as a Nostr event.</p>
        <p>You can unshare at any time.</p>
        <p>
          <b>Once shared, this data is public on Nostr.</b>
        </p>
        <p>If you do not wish to share this data, click Cancel.</p>
      </div>
      <div class="content">
        <label class="checkbox" for="sharewarn">
          <input @change="${this.toggleShareWarn}" type="checkbox" />
          Don't show this message again
        </label>
      </div>
      <button @click="${this.onShare}" class="button is-primary">Share</button>
      <button @click="${() => (this.shareWarn = false)}" class="button">
        Cancel
      </button>
    </wr-modal>`;
  }

  onPinOrWarn() {
    if (localStorage.getItem("nosharewarn") === "1") {
      this.onShare();
    } else {
      this.shareWarn = true;
    }
  }

  async onShare() {
    this.shareWarn = false;
    this.shareWait = true;

    try {
      const resp = await fetch(`${apiPrefix}/c/${this.item!.id}/nostr`, {
        method: "POST",
        body: JSON.stringify({
          nostrPubKey: this.shareOpts?.nostrPubKey,
        }),
      });
      if (!resp.ok) {
        throw new Error("Share failed");
      }
      console.log("Shared to nostr");
    } catch (e) {
      console.log("Nostr share failed", e);
    }

    this.shareWait = false;
  }

  renderNostrSharing() {
    return html`
      <div class="is-flex is-flex-direction-column">
        <button
          class="button is-small ${this.shareWait ? "is-loading" : ""}"
          @click="${this.onPinOrWarn}"
        >
          <span class="icon is-small">
            <fa-icon .svg="${fasShare}"></fa-icon>
          </span>
          <span>Share</span>
        </button>
        <progress
          value="${this.shareProgressSize}"
          max="${this.shareProgressTotalSize}"
          class="progress is-small ${this.shareProgressTotalSize
            ? "mini"
            : "is-hidden"}"
        ></progress>
      </div>
    `;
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
