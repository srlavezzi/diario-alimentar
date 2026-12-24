export type Person = "a" | "b";
export type Entry = { date: string; p: Person; m: string; text: string; at: number; time?: string; skip?: boolean; out?: boolean }; // out = fora de casa
export type Names = { a: string; b: string; cat?: string }; // cat = nome do gato do céu, o mesmo para os dois
export type Goals = { a: number; b: number };
export type React = { date: string; p: Person; m: string; e: string; at: number }; // p = dono da refeição; quem reage é o outro
// d = "MM-DD", repete todos os anos. k = data fixa: anos da pessoa a, da b, ou namoro (n), com o ano y para fazer as contas.
export type Special = { d: string; t: string; k?: "a" | "b" | "n"; y?: number };
export type Look = { a: string; b: string }; // cor de cada pessoa ("" = preto e branco)
export type Next = { date: string; time: string }; // date vazia = sem consulta marcada
export type Water = { date: string; p: Person; ml: number; goal: number; at: number };
export const BODY_FIELDS = ["kg", "waist", "bmi", "fat", "muscle", "visceral", "chest", "belly", "hip"] as const;
export type BodyField = (typeof BODY_FIELDS)[number];
export type Body = { date: string; p: Person; at: number; home?: boolean } & Partial<Record<BodyField, number>>;
export type Photo = { date: string; p: Person; m: string; data: string; at: number }; // data = JPEG pequeno em data URL
export type HealthDoc = { date: string; p: Person; raw: string }; // date = dia em que o atalho correu
export type ShopItem = { id: string; text: string; done: boolean; at: number; note?: string };
// Pílula: start = 1.º dia de uma cartela de 28 (len comprimidos e o resto pausa); nextAt vale a partir de nextFrom; since = dia em que se ligou.
export type PillPlan = { on: boolean; start: string; len: number; at: string; every: number; show: boolean; since: string; nextAt?: string; nextFrom?: string };
export type PillDay = { t?: string; p?: boolean }; // t = "21:04", "sim" (sem hora), "no" (não tomou) ou "" ; p = período
type Unsub = () => void;

export interface Store {
  onUser(cb: (email: string | null) => void): void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  idToken(): Promise<string | null>; // prova de quem está a usar a app, para o programa das notificações
  // refeições
  watchDay(date: string, cb: (list: Entry[], fromCache: boolean) => void, err: (e: unknown) => void): Unsub;
  put(e: Entry): Promise<void>;
  del(date: string, p: Person, m: string): Promise<void>;
  range(from: string, to: string): Promise<Entry[]>;
  // fotos (opcionais), uma por refeição
  watchPhotos(date: string, cb: (list: Photo[]) => void): Unsub;
  putPhoto(ph: Photo): Promise<void>;
  delPhoto(date: string, p: Person, m: string): Promise<void>;
  photoRange(from: string, to: string): Promise<Photo[]>;
  watchReacts(date: string, cb: (list: React[]) => void): Unsub;
  putReact(r: React): Promise<void>;
  delReact(date: string, p: Person, m: string): Promise<void>;
  watchDates(cb: (l: Special[]) => void): void;
  setDates(l: Special[]): Promise<void>;
  // nomes e metas
  getPeople(): Promise<{ a?: string; b?: string }>;
  watchNames(cb: (n: Names) => void): void;
  setNames(n: Names): Promise<void>;
  setCat(name: string): Promise<void>;
  watchNext(cb: (n: Next) => void): void; // próxima consulta, partilhada
  setNext(n: Next): Promise<void>;
  watchGoals(cb: (g: Goals) => void): void;
  setGoals(g: Goals): Promise<void>;
  watchLook(cb: (l: Look) => void): void;
  setLook(l: Look): Promise<void>;
  // água
  watchWater(date: string, cb: (list: Water[]) => void): Unsub;
  putWater(w: Water): Promise<void>;
  waterRange(from: string, to: string): Promise<Water[]>;
  // peso e medidas
  watchBody(cb: (list: Body[]) => void): Unsub;
  putBody(b: Body): Promise<void>;
  delBody(date: string, p: Person): Promise<void>;
  // relógio (escrito pelo atalho do iPhone)
  watchHealth(from: string, cb: (list: HealthDoc[]) => void): Unsub;
  healthRange(from: string, to: string): Promise<HealthDoc[]>;
  getHealthKey(): Promise<{ a?: string; b?: string }>;
  // compras
  watchShop(cb: (list: ShopItem[]) => void): Unsub;
  addShop(text: string, at: number): Promise<void>;
  setShopDone(id: string, done: boolean): Promise<void>;
  setShopText(id: string, text: string): Promise<void>;
  setShopNote(id: string, note: string): Promise<void>;
  setShopOrder(l: { id: string; at: number }[]): Promise<void>; // "at" é também o lugar na lista
  delShop(id: string): Promise<void>;
  putShop(it: ShopItem): Promise<void>; // repor um item apagado
  // pílula e período (só a própria pessoa escreve; as regras da base de dados também o garantem). Fica fora da cópia de segurança.
  watchPill(cb: (x: { plan: PillPlan | null; days: Record<string, PillDay> }) => void): Unsub;
  setPillPlan(p: PillPlan): Promise<void>;
  setPillDay(date: string, x: PillDay): Promise<void>;
  // cópia de segurança: tudo, lido do servidor (falha sem internet, para nunca sair incompleta)
  addMissing(col: string, id: string, data: object): Promise<void>; // repor um registo de uma cópia
  exportAll(): Promise<Record<string, Record<string, unknown>>>;
}

export const docId = (date: string, p: Person, m: string) => `${date}_${p}_${m}`;
