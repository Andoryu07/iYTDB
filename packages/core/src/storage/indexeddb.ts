import type { Settings } from "../types";
import { COLLECTIONS, withDefaultSettings, type CollectionName, type Collections, type Store } from "./store";

/** 1: initial collections. 2: lists. */
const DB_VERSION = 2;
const META = "meta";

function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Transaction aborted"));
  });
}

export function openDatabase(name: string, factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(name, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      if (event.oldVersion < 1) {
        db.createObjectStore("channels", { keyPath: "id" });
        const videos = db.createObjectStore("videos", { keyPath: "id" });
        videos.createIndex("channelId", "channelId");
        const sessions = db.createObjectStore("sessions", { keyPath: "id" });
        sessions.createIndex("videoId", "videoId");
        sessions.createIndex("startedAt", "startedAt");
        db.createObjectStore("progress", { keyPath: "videoId" });
        const diary = db.createObjectStore("diary", { keyPath: "id" });
        diary.createIndex("videoId", "videoId");
        diary.createIndex("watchedOn", "watchedOn");
        db.createObjectStore(META);
      }
      if (event.oldVersion < 2) db.createObjectStore("lists", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** IndexedDB backed store, shared by the extension background and the app. */
export class IndexedDBStore implements Store {
  private dbPromise: Promise<IDBDatabase> | null = null;

  constructor(
    private readonly name = "iytdb",
    private readonly factory?: IDBFactory,
  ) {}

  private db(): Promise<IDBDatabase> {
    this.dbPromise ??= openDatabase(this.name, this.factory ?? indexedDB);
    return this.dbPromise;
  }

  async get<K extends CollectionName>(collection: K, key: string): Promise<Collections[K] | undefined> {
    const db = await this.db();
    return promisify(db.transaction(collection).objectStore(collection).get(key));
  }

  async getAll<K extends CollectionName>(collection: K): Promise<Collections[K][]> {
    const db = await this.db();
    return promisify(db.transaction(collection).objectStore(collection).getAll());
  }

  async put<K extends CollectionName>(collection: K, value: Collections[K]): Promise<void> {
    await this.putMany(collection, [value]);
  }

  async putMany<K extends CollectionName>(collection: K, values: readonly Collections[K][]): Promise<void> {
    if (values.length === 0) return;
    const db = await this.db();
    const tx = db.transaction(collection, "readwrite");
    const os = tx.objectStore(collection);
    for (const v of values) os.put(v);
    await done(tx);
  }

  async delete<K extends CollectionName>(collection: K, key: string): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(collection, "readwrite");
    tx.objectStore(collection).delete(key);
    await done(tx);
  }

  async getSettings(): Promise<Settings> {
    const db = await this.db();
    const stored = await promisify(db.transaction(META).objectStore(META).get("settings"));
    return withDefaultSettings(stored as Partial<Settings> | undefined);
  }

  async putSettings(settings: Settings): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(META, "readwrite");
    tx.objectStore(META).put(settings, "settings");
    await done(tx);
  }

  async clear(): Promise<void> {
    const db = await this.db();
    const tx = db.transaction([...COLLECTIONS, META], "readwrite");
    for (const name of [...COLLECTIONS, META]) tx.objectStore(name).clear();
    await done(tx);
  }

  close(): void {
    void this.dbPromise?.then((db) => db.close());
    this.dbPromise = null;
  }
}
