import { DEFAULT_SETTINGS, type Settings } from "../types";
import { COLLECTIONS, keyOf, type CollectionName, type Collections, type Store } from "./store";

const clone = <T>(v: T): T => structuredClone(v);

/** In-memory store, used in tests and as a fallback when IndexedDB is unavailable. */
export class MemoryStore implements Store {
  private data = new Map<CollectionName, Map<string, unknown>>(COLLECTIONS.map((c) => [c, new Map()]));
  private settings: Settings = { ...DEFAULT_SETTINGS };

  async get<K extends CollectionName>(collection: K, key: string): Promise<Collections[K] | undefined> {
    const v = this.data.get(collection)!.get(key) as Collections[K] | undefined;
    return v === undefined ? undefined : clone(v);
  }

  async getAll<K extends CollectionName>(collection: K): Promise<Collections[K][]> {
    return [...this.data.get(collection)!.values()].map((v) => clone(v as Collections[K]));
  }

  async put<K extends CollectionName>(collection: K, value: Collections[K]): Promise<void> {
    this.data.get(collection)!.set(keyOf(collection, value), clone(value));
  }

  async putMany<K extends CollectionName>(collection: K, values: readonly Collections[K][]): Promise<void> {
    for (const v of values) await this.put(collection, v);
  }

  async delete<K extends CollectionName>(collection: K, key: string): Promise<void> {
    this.data.get(collection)!.delete(key);
  }

  async getSettings(): Promise<Settings> {
    return { ...this.settings };
  }

  async putSettings(settings: Settings): Promise<void> {
    this.settings = { ...settings };
  }

  async clear(): Promise<void> {
    for (const m of this.data.values()) m.clear();
    this.settings = { ...DEFAULT_SETTINGS };
  }
}
