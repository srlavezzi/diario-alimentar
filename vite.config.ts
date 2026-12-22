import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

// Escreve dist/sw.js com a lista de ficheiros a guardar no telemóvel (a parte do PDF fica de fora: só se guarda se for usada).
const offline = (): Plugin => ({
  name: "offline",
  apply: "build",
  writeBundle(opts, bundle) {
    const files = ["./", "manifest.webmanifest", "icon-180.png", "icon-192.png"], hash = createHash("sha256").update(readFileSync("src/sw.js"));
    const add = (f: string) => {
      if (files.includes(f)) return;
      files.push(f);
      const c = bundle[f]; if (c?.type === "chunk") c.imports.forEach(add);
    };
    for (const [f, c] of Object.entries(bundle)) {
      hash.update(f);
      if (f === "index.html" && c.type === "asset") hash.update(c.source);
      if ((c.type === "chunk" && c.isEntry) || f.endsWith(".css")) add(f);
    }
    writeFileSync(`${opts.dir}/sw.js`, readFileSync("src/sw.js", "utf8").replace('diario-__VERSION__', "diario-" + hash.digest("hex").slice(0, 12)).replace("FILES = __FILES__", "FILES = " + JSON.stringify(files)));
  },
});
export default defineConfig({ base: "/diario-alimentar/", plugins: [offline()] });
