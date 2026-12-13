/**
 * Minimal, dependency-free iCalendar (RFC 5545) generator.
 * Every timestamp is emitted in UTC, so invitees in any timezone see the
 * correct local time — including across DST boundaries.
 */

export type IcsAttendee = { name: string; email: string };

export type IcsEventInput = {
  uid: string;
  startUtc: Date;
  endUtc: Date;
  summary: string;
  description?: string;
  location?: string;
  organizer: IcsAttendee;
  attendee: IcsAttendee;
  /** Increment when sending an update for the same UID. */
  sequence?: number;
  status?: "CONFIRMED" | "CANCELLED";
  method?: "REQUEST" | "CANCEL";
  /** Minutes before the start for the in-client alarm. 0 disables the alarm. */
  alarmMinutes?: number;
  now?: Date;
};

function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/** RFC 5545 §3.1: fold lines longer than 75 octets, never inside a UTF-8 char. */
function foldLine(line: string): string {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;

  const chunks: string[] = [];
  let current = Buffer.alloc(0);
  let limit = 75;

  for (const char of line) {
    const charBytes = Buffer.from(char, "utf8");
    if (current.length + charBytes.length > limit) {
      chunks.push(current.toString("utf8"));
      current = Buffer.alloc(0);
      limit = 74; // continuation lines lose one octet to the leading space
    }
    current = Buffer.concat([current, charBytes]);
  }
  if (current.length > 0) chunks.push(current.toString("utf8"));

  return chunks.map((chunk, index) => (index === 0 ? chunk : ` ${chunk}`)).join("\r\n");
}

function icsDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function buildIcs(event: IcsEventInput): string {
  const {
    uid,
    startUtc,
    endUtc,
    summary,
    description,
    location,
    organizer,
    attendee,
    sequence = 0,
    status = "CONFIRMED",
    method = "REQUEST",
    alarmMinutes = 60,
    now = new Date(),
  } = event;

  const isCancelled = status === "CANCELLED";

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CoachSlot//Booking//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
    "BEGIN:VEVENT",
    `UID:${escapeText(uid)}`,
    `DTSTAMP:${icsDate(now)}`,
    `DTSTART:${icsDate(startUtc)}`,
    `DTEND:${icsDate(endUtc)}`,
    `SUMMARY:${escapeText(summary)}`,
  ];

  if (description) lines.push(`DESCRIPTION:${escapeText(description)}`);
  if (location) lines.push(`LOCATION:${escapeText(location)}`);
  lines.push(
    `ORGANIZER;CN=${escapeText(organizer.name)}:mailto:${organizer.email}`,
    `ATTENDEE;CN=${escapeText(attendee.name)};ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:mailto=${attendee.email}`,
    `STATUS:${status}`,
    `SEQUENCE:${sequence}`,
    "TRANSP:OPAQUE",
  );

  if (!isCancelled && alarmMinutes > 0) {
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText(summary)}`,
      `TRIGGER:-PT${alarmMinutes}M`,
      "END:VALARM",
    );
  }

  lines.push("END:VEVENT", "END:VCALENDAR");

  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

export function icsToBase64(ics: string): string {
  return Buffer.from(ics, "utf8").toString("base64");
}
