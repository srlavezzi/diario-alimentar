// Há quanto tempo estão juntos, em anos, meses e dias de calendário. Datas "AAAA-MM-DD"; "" se a data ainda não chegou.
const utc = (y: number, m: number, d: number) => Date.UTC(y, m, d) / 864e5;
export function together(from: string, to: string): string {
  const [y, m, d] = from.split("-").map(Number), [ty, tm, td] = to.split("-").map(Number), end = utc(ty, tm - 1, td);
  // o mesmo dia, n meses depois; se esse mês for mais curto, conta o último dia dele (31 jan. + 1 mês = 28 fev.)
  const plus = (n: number) => { const k = m - 1 + n; return utc(y, k, Math.min(d, new Date(Date.UTC(y, k + 1, 0)).getUTCDate())); };
  if (!(plus(0) <= end)) return "";
  let n = (ty - y) * 12 + tm - m; if (plus(n) > end) n--;
  const part = (v: number, um: string, mais: string) => (v ? [`${v} ${v === 1 ? um : mais}`] : []);
  const p = [...part(Math.floor(n / 12), "ano", "anos"), ...part(n % 12, "mês", "meses"), ...part(end - plus(n), "dia", "dias")], last = p.pop();
  return !last ? "Juntos desde hoje" : `Juntos há ${p.length ? p.join(", ") + " e " : ""}${last}`;
}
