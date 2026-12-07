import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";

/**
 * expo-calendar is not available in Expo Go, so reminders are exported as a
 * standard iCalendar (.ics) event and opened with the system file preview.
 * If no app can preview it, the share sheet is shown instead.
 */

export type PaymentReminder = {
    title: string;
    notes: string;
    start: Date;
    durationMinutes?: number;
};

const ICS_MIME_TYPE = "text/calendar";

function pad(value: number) {
    return String(value).padStart(2, "0");
}

/** 20261207T090000Z */
function formatUtc(date: Date) {
    return (
        `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
        `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
    );
}

/** RFC 5545 text escaping. */
function escapeText(value: string) {
    return value
        .replace(/\\/g, "\\\\")
        .replace(/;/g, "\\;")
        .replace(/,/g, "\\,")
        .replace(/\r?\n/g, "\\n");
}

/** RFC 5545 line folding: lines longer than 75 characters continue with a space. */
function foldLine(line: string) {
    if (line.length <= 75) {
        return line;
    }

    const parts: string[] = [];
    let rest = line;

    parts.push(rest.slice(0, 75));
    rest = rest.slice(75);

    while (rest.length > 0) {
        parts.push(` ${rest.slice(0, 74)}`);
        rest = rest.slice(74);
    }

    return parts.join("\r\n");
}

export function buildReminderIcs(reminder: PaymentReminder) {
    const end = new Date(
        reminder.start.getTime() + (reminder.durationMinutes ?? 30) * 60_000
    );
    const uid = `${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 10)}@billwise.app`;

    const lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//BillWise//Payment reminder//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        `UID:${uid}`,
        `DTSTAMP:${formatUtc(new Date())}`,
        `DTSTART:${formatUtc(reminder.start)}`,
        `DTEND:${formatUtc(end)}`,
        `SUMMARY:${escapeText(reminder.title)}`,
        `DESCRIPTION:${escapeText(reminder.notes)}`,
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escapeText(reminder.title)}`,
        "TRIGGER:-PT0M",
        "END:VALARM",
        "END:VEVENT",
        "END:VCALENDAR",
    ];

    return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

/** Writes the .ics file and opens it so the user can add it to a calendar. */
export async function addPaymentReminderToCalendar(reminder: PaymentReminder) {
    const file = new File(Paths.cache, `BillWise-reminder-${Date.now()}.ics`);

    file.create({ overwrite: true });
    await file.write(buildReminderIcs(reminder));

    // iOS: Quick Look shows the event with an "Add to Calendar" button.
    // Android: opens the file in a calendar app that handles .ics files.
    if (typeof file.canPreview === "function") {
        try {
            if (await file.canPreview({ mimeType: ICS_MIME_TYPE })) {
                await file.preview({
                    title: reminder.title,
                    mimeType: ICS_MIME_TYPE,
                });
                return;
            }
        } catch {
            // Fall back to the share sheet below.
        }
    }

    if (!(await Sharing.isAvailableAsync())) {
        throw new Error("No app on this device can open calendar files.");
    }

    await Sharing.shareAsync(file.uri, {
        mimeType: ICS_MIME_TYPE,
        UTI: "com.apple.ical.ics",
        dialogTitle: "Add reminder to calendar",
    });
}
