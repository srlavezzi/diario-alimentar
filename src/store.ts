export type Person = "a" | "b";
export type Entry = { date: string; p: Person; m: string; text: string; at: number; time?: string };
export type Names = { a: string; b: string };

export interface Store {
  onUser(cb: (email: string | null) => void): void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  watchDay(date: string, cb: (list: Entry[], fromCache: boolean) => void, err: (e: unknown) => void): () => void;
  put(e: Entry): Promise<void>;
  del(date: string, p: Person, m: string): Promise<void>;
  week(from: string, to: string): Promise<Entry[]>;
  watchNames(cb: (n: Names) => void): void;
  setNames(n: Names): Promise<void>;
}

export const docId = (date: string, p: Person, m: string) => `${date}_${p}_${m}`;
