import { type ItemType } from "replaywebpage";

type Identity<T extends object> = { [k in keyof T]: T[k] };

export type WrRecItem = Identity<
  ItemType & {
    uploadTime?: number;
    mtime: number;
    sourceUrl?: string;
    uploadId: string;
  }
>;
