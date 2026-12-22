// Fotos das refeições, grátis: a foto é encolhida no telemóvel (JPEG pequeno) e guardada no Firestore.
// Um documento do Firestore aceita até 1 MB; ficamos abaixo de ~350 KB por foto.
const MAX_CHARS = 350_000;

async function load(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

// Foto aberta num canvas, com 1600 px no máximo (as do iPhone são enormes e o zoom ficava lento).
export async function bitmap(file: File): Promise<HTMLCanvasElement> {
  const img = await load(file), k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

export async function shrink(file: File): Promise<string> {
  const img = await load(file);
  for (const [side, q] of [[1000, 0.62], [800, 0.55], [640, 0.5], [480, 0.45]] as const) {
    const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const data = c.toDataURL("image/jpeg", q);
    if (data.length < MAX_CHARS) return data;
  }
  throw new Error("foto grande demais");
}
