import { API, type SWCollections, tsToDate } from "@webrecorder/wabac/swlib";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";

import { Downloader } from "./downloader";
import { RecProxy } from "./recproxy";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RouteMatch = Record<string, any>;

const DEFAULT_SOFTWARE_STRING = `Nostr Web Archiver ${__AWP_VERSION__}, using warcio.js ${__WARCIO_VERSION__}`;

// ===========================================================================
class ExtAPI extends API {
  softwareString = "";

  constructor(
    collections: SWCollections,
    { softwareString = "", replaceSoftwareString = false } = {},
  ) {
    super(collections);
    this.softwareString = replaceSoftwareString
      ? softwareString
      : softwareString + DEFAULT_SOFTWARE_STRING;
  }

  override get routes(): Record<string, string | [string, string]> {
    return {
      ...super.routes,
      nostr: ["c/:coll/nostr", "POST"],
      downloadPages: "c/:coll/dl",
      recPending: "c/:coll/recPending",
      pageTitle: ["c/:coll/pageTitle", "POST"],
      publicKey: "publicKey",
    };
  }

  downloaderOpts() {
    const softwareString = this.softwareString;
    return { softwareString };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  override async handleApi(request: Request, params: any, event: FetchEvent) {
    switch (params._route) {
      case "nostr":
        return await this.handleNostr(params, request);

      case "downloadPages":
        return await this.handleDownload(params);

      case "recPending":
        return await this.recordingPending(params);

      case "pageTitle":
        return await this.updatePageTitle(params.coll, request);

      default:
        return await super.handleApi(request, params, event);
    }
  }

  // this endpoint is called 2 times
  async handleNostr(params: RouteMatch, request: Request) {
    // parse POST body
    const data = await request.json();

    // ensure the archive is built correctly by the Downloader
    params._query.set("format", "wacz");
    params._query.set("pages", "all");

    // when it is first called it's with a command to "prepare", so we prepare the upload
    if (data.command === "prepare") {
      const { dl, error } = await this.getDownloader(params);
      if (error) {
        throw error;
      }
      const wacz = new Uint8Array(
        await (await dl.downloadWACZ("wacz", null)).arrayBuffer(),
      );
      const hash = bytesToHex(sha256(wacz));

      const now = Math.round(Date.now() / 1000);
      const authEvent = {
        content: "blossom stuff",
        created_at: now,
        kind: 24242,
        tags: [
          ["expiration", String(now + 60)],
          ["t", "upload"],
          ["x", hash],
        ],
      };

      return authEvent;
    }

    // later it is called with the signed upload authorization and the list of blossom servers
    // then we perform the upload and get the metadata for the wacz, put everything in tags and return the array
    if (data.command === "finish") {
      const { dl, error } = await this.getDownloader(params);
      if (error) {
        throw error;
      }
      const file = await (await dl.downloadWACZ("wacz", null)).arrayBuffer();

      const results = await Promise.allSettled(
        data.blossomServers.map(async (server: string) => {
          const response = await fetch(
            server + (server.endsWith("/") ? "" : "/") + "upload",
            {
              method: "PUT",
              body: file,
              headers: {
                "Content-Type": "application/wacz",
                Authorization: "Nostr " + btoa(JSON.stringify(data.authEvent)),
              },
            },
          );

          if (response.status < 300) {
            return await response.json().then((j) => j.url);
          }

          const reason =
            response.headers.get("X-Reason") || response.statusText;
          throw new Error(
            `${server} returned an error (${response.status}): ${reason}`,
          );
        }),
      );

      const urls = results
        .filter((r) => r.status === "fulfilled")
        .map((r) => r.value);
      if (urls.length === 0) {
        throw (
          "failed to upload to blossom: [ " +
          results
            .filter((r) => r.status === "rejected")
            .map((r) => r.reason)
            .join("; ") +
          " ]"
        );
      }

      const tags: string[][] = [];
      for (const url of urls) {
        tags.push(["url", url]);
      }

      const coll = await this.collections.loadColl(params.coll);
      const pages = await coll.store.getAllPages();

      const domains = new Map();
      for (const page of pages) {
        try {
          const url = new URL(page.url);
          domains.set(url.host, (domains.get(url.host) || 0) + 1);
          tags.push(["page", page.url]);
        } catch (_) {
          /***/
        }
      }

      // if the archive title has a domain-like name use it as the first "r" value
      try {
        const main = new URL("https://" + coll.title).host;
        tags.push(["r", main]);
        domains.delete(main);
      } catch (_) {
        /***/
      }

      // then add other domains if they are relevant
      for (const [host, score] of domains) {
        if (score > pages.length / 10) {
          tags.push(["r", host]);
        }
      }

      return tags;
    }

    // if we get here something went wrong
    throw new Error("unexpected /nostr endpoint called with", params);
  }

  async handleDownload(params: RouteMatch) {
    const { dl, error } = await this.getDownloader(params);
    if (error) {
      return error;
    }
    return dl.download();
  }

  async getDownloader(params: RouteMatch) {
    const coll = await this.collections.loadColl(params.coll);
    if (!coll) {
      return { error: { error: "collection_not_found" } };
    }

    const pageQ = params["_query"].get("pages");
    const pageList = pageQ === "all" ? null : pageQ.split(",");

    const format = params["_query"].get("format") || "wacz";
    const filename = params["_query"].get("filename");

    return {
      dl: new Downloader({
        ...this.downloaderOpts(),
        coll,
        format,
        filename,
        pageList,
      }),
    };
  }

  async recordingPending(params: RouteMatch) {
    const coll = await this.collections.loadColl(params.coll);
    if (!coll) {
      return { error: "collection_not_found" };
    }

    if (!(coll.store instanceof RecProxy)) {
      return { error: "invalid_collection" };
    }

    const numPending = await coll.store.getCounter();

    return { numPending };
  }

  async updatePageTitle(collId: string, request: Request) {
    const json = await request.json();
    const { url, title } = json;
    let { ts } = json;

    ts = tsToDate(ts).getTime();

    const coll = await this.collections.loadColl(collId);
    if (!coll) {
      return { error: "collection_not_found" };
    }

    //await coll.store.db.init();

    const result = await coll.store.lookupUrl(url, ts);

    if (!result) {
      return { error: "page_not_found" };
    }

    // drop to second precision for comparison
    const roundedTs = Math.floor(result.ts / 1000) * 1000;
    if (url !== result.url || ts !== roundedTs) {
      return { error: "no_exact_match" };
    }

    const page = await coll.store.db.getFromIndex("pages", "url", url);
    if (!page) {
      return { error: "page_not_found" };
    }
    page.title = title;
    await coll.store.db.put("pages", page);

    return { added: true };
  }
}

export { ExtAPI };
