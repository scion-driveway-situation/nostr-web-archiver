import { NostrEvent } from "@nostr/tools/core";
import { type ItemType } from "replaywebpage";

type Identity<T extends object> = { [k in keyof T]: T[k] };

export type WrRecItem = Identity<
  ItemType & {
    mtime: number;
    ctime: number;
    sourceUrl?: string;
    published?: NostrEvent;
  }
>;
