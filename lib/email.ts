import { Resend } from "resend";

import type { Booking, Service, TrainerSettings } from "@/lib/db/schema";
import { emailEnabled, env } from "@/lib/env";
import { buildIcs, icsToBase64, type IcsEventInput } from "@/lib/ics";
import { addDaysToIsoDate, formatFullDateTime, localDateString } from "@/lib/time";
import { formatMoney } from "@/lib/utils";

const BRAND = {
  ink: "#0b0b0d",
  paper: "#f3f2ec",
  card: "#ffffff",
  lime: "#d8f84b",
  muted: "#6b6a70",
  border: "#e4e2da",
};

export type EmailAttachment = { filename: string; content: string };

export type SendEmailArgs = {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: EmailAttachment[];
  replyTo?: string;
};

let resendClient: Resend | null = null;

function getResend() {
  if (!resendClient) resendClient = new Resend(env.RESEND_API_KEY!);
  return resendClient;
}

/**
 * Sends through Resend when configured. Without an API key (local dev), the
 * message is printed to the server log so flows remain testable end-to-end.
 */
export async function sendEmail(args: SendEmailArgs): Promise<{
  ok: boolean;
  id?: string;
  skipped?: boolean;
  error?: string;
}> {
  if (!emailEnabled) {
    console.log(
      [
        "\n──────── EMAIL (dev preview) ────────",
        `To:      ${args.to}`,
        `From:    ${env.EMAIL_FROM}`,
        `Subject: ${args.subject}`,
        args.attachments?.length
          ? `Attached: ${args.attachments.map((a) => a.filename).join(", ")}`
          : "Attached: none",
        "",
        args.text,
        "────────────────────────────────────\n",
      ].join("\n"),
    );
    return { ok: true, skipped: true };
  }

  try {
    const { data, error } = await getResend().emails.send({
      from: env.EMAIL_FROM,
      to: [args.to],
      subject: args.subject,
      html: args.html,
      text: args.text,
      replyTo: args.replyTo,
      attachments: args.attachments?.map((attachment) => ({
        filename: attachment.filename,
        content: attachment.content,
      })),
    });

    if (error) {
      console.error("Resend error", error);
      return { ok: false, error: error.message };
    }
    return { ok: true, id: data?.id };
  } catch (error) {
    console.error("sendEmail failed", error);
    return { ok: false, error: error instanceof Error ? error.message : "Unknown email error" };
  }
}

/* -------------------------------------------------------------------------- */
/*                                Rendering                                   */
/* -------------------------------------------------------------------------- */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function emailShell(options: {
  preheader: string;
  eyebrow: string;
  heading: string;
  intro: string;
  body: string;
  footerNote?: string;
  trainerName: string;
}) {
  const { preheader, eyebrow, heading, intro, body, footerNote, trainerName } = options;

  return `<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta charset="utf-8" />
    <title>${escapeHtml(heading)}</title>
  </head>
  <body style="margin:0;padding:0;background:${BRAND.paper};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:${BRAND.ink};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.paper};padding:28px 14px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
            <tr>
              <td style="background:${BRAND.ink};border-radius:18px 18px 0 0;padding:26px 28px;">
                <table role="presentation" width="100%"><tr>
                  <td style="font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:#a8a7b0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">CoachSlot</td>
                  <td align="right"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${BRAND.lime};"></span></td>
                </tr></table>
                <p style="margin:22px 0 0;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:${BRAND.lime};font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(eyebrow)}</p>
                <h1 style="margin:10px 0 0;font-size:30px;line-height:1.1;font-weight:700;letter-spacing:-0.03em;color:#f7f6f2;">${escapeHtml(heading)}</h1>
                <p style="margin:12px 0 0;font-size:14px;line-height:1.6;color:#b9b8c2;">${escapeHtml(intro)}</p>
              </td>
            </tr>
            <tr>
              <td style="background:${BRAND.card};border-radius:0 0 18px 18px;padding:26px 28px;border:1px solid ${BRAND.border};border-top:none;">
                ${body}
                <p style="margin:24px 0 0;padding-top:18px;border-top:1px solid ${BRAND.border};font-size:12px;line-height:1.6;color:${BRAND.muted};">
                  ${footerNote ? `${escapeHtml(footerNote)}<br/><br/>` : ""}
                  ${escapeHtml(trainerName)} · sent by CoachSlot
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function detailRow(label: string, value: string) {
  return `<tr>
    <td style="padding:6px 0;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:${BRAND.muted};font-family:ui-monospace,SFMono-Regular,Menlo,monospace;width:110px;vertical-align:top;">${escapeHtml(label)}</td>
    <td style="padding:6px 0;font-size:15px;color:${BRAND.ink};line-height:1.4;">${value}</td>
  </tr>`;
}

function ctaButton(href: string, label: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 4px;">
    <tr>
      <td style="border-radius:999px;background:${BRAND.ink};">
        <a href="${href}" style="display:inline-block;padding:13px 22px;font-size:14px;font-weight:600;color:#f7f6f2;text-decoration:none;border-radius:999px;">${escapeHtml(label)}</a>
      </td>
    </tr>
  </table>`;
}

type BookingContext = { booking: Booking; service: Service; settings: TrainerSettings };

function manageUrl(token: string) {
  return `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/manage/${token}`;
}

function icsEvent(context: BookingContext, method: "REQUEST" | "CANCEL"): IcsEventInput {
  const { booking, service, settings } = context;
  const trainerEmail = env.TRAINER_NOTIFICATION_EMAIL ?? env.ADMIN_EMAIL;
  return {
    uid: `booking-${booking.id}@coachslot`,
    startUtc: booking.startTimeUtc,
    endUtc: booking.endTimeUtc,
    summary: `${service.title} — ${settings.name}`,
    description: [
      service.description,
      booking.intakeNotes ? `Client notes: ${booking.intakeNotes}` : "",
      `Manage booking: ${manageUrl(booking.manageToken)}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
    location: service.locationDetails ?? undefined,
    organizer: { name: settings.name, email: trainerEmail },
    attendee: { name: booking.clientName, email: booking.clientEmail },
    method,
    status: method === "CANCEL" ? "CANCELLED" : "CONFIRMED",
    sequence: method === "CANCEL" ? 1 : 0,
  };
}

function timeBlock(context: BookingContext) {
  const { booking, service, settings } = context;
  const trainerTime = formatFullDateTime(booking.startTimeUtc, settings.timezone);
  const clientTime =
    booking.clientTimezone && booking.clientTimezone !== settings.timezone
      ? formatFullDateTime(booking.startTimeUtc, booking.clientTimezone)
      : null;

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${detailRow("Session", `${escapeHtml(service.title)} · ${service.durationMins} min`)}
      ${detailRow("When", `${escapeHtml(trainerTime)}${clientTime ? `<br/><span style="color:${BRAND.muted};font-size:13px;">${escapeHtml(clientTime)} your time</span>` : ""}`)}
      ${detailRow("Where", escapeHtml(service.locationDetails ?? (service.locationType === "VIRTUAL" ? "Video call" : "Details to follow")))}
      ${detailRow("Price", service.priceCents === 0 ? "Free" : escapeHtml(formatMoney(service.priceCents, service.currency)))}
    </table>`;
}

/* -------------------------------------------------------------------------- */
/*                              Booking emails                                */
/* -------------------------------------------------------------------------- */

export async function sendBookingConfirmedEmail(
  context: BookingContext,
  kind: "confirmation" | "reminder" | "rescheduled" = "confirmation",
) {
  const { booking, service, settings } = context;
  const trainerTime = formatFullDateTime(booking.startTimeUtc, settings.timezone);
  const manage = manageUrl(booking.manageToken);

  const sessionDate = localDateString(booking.startTimeUtc, settings.timezone);
  const tomorrow = addDaysToIsoDate(localDateString(new Date(), settings.timezone), 1);
  const reminderDay = sessionDate === tomorrow ? "Tomorrow" : "Coming up";

  const subject =
    kind === "reminder"
      ? `${reminderDay}: ${service.title} with ${settings.name}`
      : kind === "rescheduled"
        ? `Moved: ${service.title} is now ${trainerTime}`
        : `You're booked: ${service.title} · ${trainerTime}`;

  const eyebrow = kind === "reminder" ? "Session reminder" : kind === "rescheduled" ? "Booking updated" : "Booking confirmed";
  const heading =
    kind === "reminder"
      ? `See you soon, ${booking.clientName.split(" ")[0]}.`
      : kind === "rescheduled"
        ? `New time, same plan.`
        : `You're in, ${booking.clientName.split(" ")[0]}.`;

  const intro =
    kind === "reminder"
      ? "A quick heads-up about your upcoming session. Bring water, and any questions you've been sitting on."
      : kind === "rescheduled"
        ? "Your session has moved. The calendar invite attached reflects the new time."
        : "Your session is locked in. The calendar invite is attached — it will land in the right local time wherever you open it.";

  const policy = `Need to change it? You can reschedule or cancel from your booking page. Paid sessions are refunded when cancelled at least ${settings.cancellationWindowHours} hours before the start.`;

  const html = emailShell({
    preheader: `${service.title} · ${trainerTime}`,
    eyebrow,
    heading,
    intro,
    body: `
      ${timeBlock(context)}
      ${ctaButton(manage, "Manage this booking")}
      <p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:${BRAND.muted};">${escapeHtml(policy)}</p>
    `,
    footerNote: "You are receiving this because you booked a session.",
    trainerName: settings.name,
  });

  const text = [
    `${heading}`,
    "",
    `${service.title} · ${service.durationMins} min`,
    `When: ${trainerTime} (${settings.timezone})`,
    booking.clientTimezone && booking.clientTimezone !== settings.timezone
      ? `Your time: ${formatFullDateTime(booking.startTimeUtc, booking.clientTimezone)}`
      : "",
    service.locationDetails ? `Where: ${service.locationDetails}` : "",
    "",
    policy,
    "",
    `Manage booking: ${manage}`,
  ]
    .filter(Boolean)
    .join("\n");

  const ics = buildIcs(icsEvent(context, "REQUEST"));

  const result = await sendEmail({
    to: booking.clientEmail,
    subject,
    html,
    text,
    attachments: [{ filename: "coachslot-session.ics", content: icsToBase64(ics) }],
  });

  if (kind === "confirmation" && env.TRAINER_NOTIFICATION_EMAIL) {
    await sendEmail({
      to: env.TRAINER_NOTIFICATION_EMAIL,
      replyTo: booking.clientEmail,
      subject: `New booking: ${booking.clientName} · ${trainerTime}`,
      html: emailShell({
        preheader: `${booking.clientName} booked ${service.title}`,
        eyebrow: "New booking",
        heading: `${booking.clientName} is on the books.`,
        intro: `${service.title} · ${trainerTime} (${settings.timezone}).`,
        body: `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${detailRow("Client", escapeHtml(booking.clientName))}
            ${detailRow("Email", `<a href="mailto:${escapeHtml(booking.clientEmail)}" style="color:${BRAND.ink};">${escapeHtml(booking.clientEmail)}</a>`)}
            ${booking.clientPhone ? detailRow("Phone", escapeHtml(booking.clientPhone)) : ""}
            ${detailRow("Value", service.priceCents === 0 ? "Free" : escapeHtml(formatMoney(service.priceCents, service.currency)))}
          </table>
          ${
            booking.intakeNotes
              ? `<div style="margin-top:16px;padding:14px;background:#f7f6f2;border-radius:10px;font-size:13px;line-height:1.6;color:${BRAND.ink};"><strong style="display:block;font-size:10px;letter-spacing:0.14em;text-transform:uppercase;color:${BRAND.muted};margin-bottom:6px;">Intake notes</strong>${escapeHtml(booking.intakeNotes).replace(/\n/g, "<br/>")}</div>`
              : ""
          }
          ${ctaButton(`${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/admin/bookings`, "Open bookings")}
        `,
        trainerName: settings.name,
      }),
      text: `New booking: ${booking.clientName} — ${service.title} at ${trainerTime}\nEmail: ${booking.clientEmail}\nPhone: ${booking.clientPhone ?? "—"}\nNotes: ${booking.intakeNotes ?? "—"}`,
    });
  }

  return result;
}

export async function sendCancellationEmail(context: BookingContext, refunded: boolean) {
  const { booking, service, settings } = context;
  const trainerTime = formatFullDateTime(booking.startTimeUtc, settings.timezone);

  const html = emailShell({
    preheader: `Cancelled: ${service.title}`,
    eyebrow: "Booking cancelled",
    heading: "Your session is cancelled.",
    intro: refunded
      ? "That's done. Your payment has been refunded in full — it usually lands back within 5–10 business days."
      : "That's done. Because the cancellation fell inside the policy window, no refund was issued. Life happens — you're welcome back any time.",
    body: `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${detailRow("Session", escapeHtml(service.title))}
        ${detailRow("Was", escapeHtml(trainerTime))}
        ${detailRow("Refund", refunded ? "Full refund issued" : "Not eligible")}
      </table>
      ${ctaButton(`${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/`, "Book another session")}
    `,
    footerNote: `Cancellations made less than ${settings.cancellationWindowHours} hours before a paid session are not refunded.`,
    trainerName: settings.name,
  });

  const ics = buildIcs(icsEvent(context, "CANCEL"));

  return sendEmail({
    to: booking.clientEmail,
    subject: `Cancelled: ${service.title} · ${trainerTime}`,
    html,
    text: `Your ${service.title} on ${trainerTime} has been cancelled.\n${refunded ? "A full refund has been issued." : "No refund was issued (inside the cancellation window)."}`,
    attachments: [{ filename: "coachslot-cancelled.ics", content: icsToBase64(ics) }],
  });
}

export async function sendPaymentFailedEmail(context: BookingContext) {
  const { booking, service, settings } = context;
  const trainerTime = formatFullDateTime(booking.startTimeUtc, settings.timezone);

  return sendEmail({
    to: booking.clientEmail,
    subject: `Your hold expired: ${service.title}`,
    html: emailShell({
      preheader: "Your slot was released",
      eyebrow: "Checkout not completed",
      heading: "Your slot was released.",
      intro:
        "The 10-minute checkout window closed before payment completed, so the time is back in the calendar. No charge was made.",
      body: ctaButton(`${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/`, "Pick a new time"),
      trainerName: settings.name,
    }),
    text: `Checkout was not completed for ${service.title} at ${trainerTime}, so the slot was released. No charge was made.`,
  });
}
