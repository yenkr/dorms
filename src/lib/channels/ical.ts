/** Minimal iCalendar (RFC 5545) build/parse for availability feeds. */

export type IcalEvent = { uid: string; start: string; end: string; summary: string };

const compact = (d: string) => d.replace(/-/g, "");
const expand = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;

function stamp(date = new Date()) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function buildCalendar(name: string, events: IcalEvent[]) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Jhanvi Dorms//Availability//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escape(name)}`,
  ];
  const now = stamp();
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${compact(e.start)}`,
      `DTEND;VALUE=DATE:${compact(e.end)}`,
      `SUMMARY:${escape(e.summary)}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

function escape(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

/** Parse VEVENTs with all-day or date-time DTSTART/DTEND. */
export function parseCalendar(text: string): IcalEvent[] {
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const events: IcalEvent[] = [];
  let cur: Partial<IcalEvent> | null = null;
  for (const raw of unfolded.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "BEGIN:VEVENT") cur = {};
    else if (line === "END:VEVENT") {
      if (cur?.uid && cur.start && cur.end) events.push({ summary: "", ...cur } as IcalEvent);
      cur = null;
    } else if (cur) {
      const idx = line.indexOf(":");
      if (idx < 0) continue;
      const key = line.slice(0, idx).split(";")[0].toUpperCase();
      const value = line.slice(idx + 1);
      if (key === "UID") cur.uid = value;
      else if (key === "SUMMARY") cur.summary = value.replace(/\\([,;\\])/g, "$1").replace(/\\n/gi, " ");
      else if (key === "DTSTART" || key === "DTEND") {
        const m = value.match(/^(\d{8})/);
        if (m) cur[key === "DTSTART" ? "start" : "end"] = expand(m[1]);
      }
    }
  }
  return events;
}

/**
 * Platforms echo back the dates we block for them (e.g. Airbnb's
 * "Airbnb (Not available)"). Importing those would create fake bookings, so
 * only real reservations are imported.
 */
export function isBlockOnly(summary: string) {
  return /not available|unavailable|blocked|closed|close[d]? to arrival/i.test(summary);
}
