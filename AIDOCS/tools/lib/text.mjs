// text.mjs - counting, cutting and dating the text the commands read and print.

export const plural = (n, one, many) => (n === 1 ? one : many);

export const clip = (text, limit) => (text.length > limit ? `${text.slice(0, limit - 3)}...` : text);

export const wordCount = (text) => text.split(/\s+/).filter(Boolean).length;

// A text past the limit keeps its opening and its end, and says how much is gone from the middle.
export function shorten(text, limit) {
  const total = wordCount(text);
  if (total <= limit) return text;
  const parts = text.trim().split(/(\s+)/);
  const opening = Math.ceil((limit * 2) / 3);
  const end = limit - opening;
  return `${parts.slice(0, opening * 2 - 1).join("")} [... ${total - limit} words left out ...] ${parts.slice(1 - end * 2).join("")}`;
}

const pad = (n) => String(n).padStart(2, "0");

// Local time, since people read it: "2026-12-24 14:05".
export function localTime(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// The same moment as a dated file name opens with it: "20261224-1405". One pass shares one stamp,
// so the files it writes pair up by name.
export const fileStamp = () => localTime(Date.now()).replace(/[-:]/g, "").replace(" ", "-");
