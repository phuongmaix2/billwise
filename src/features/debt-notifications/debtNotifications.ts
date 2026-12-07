import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { File, Paths } from "expo-file-system";

import { apiRequest } from "../../services/api";
import { calculateDebts } from "../debts/calculateDebts";

/**
 * Local (on-device) notifications about money the user owes.
 *
 * There is no push backend, so debts are checked whenever the groups list is
 * loaded. Then:
 * - a notification is shown right away for debts not seen before;
 * - a daily reminder is scheduled while any debt is still open.
 */

const ANDROID_CHANNEL_ID = "debt-reminders";
const DAILY_REMINDER_ID = "billwise-debt-daily-reminder";
const DAILY_REMINDER_HOUR = 19;

type StoredState = {
    enabled: boolean;
    /** Debts the user was already notified about. */
    notifiedKeys: string[];
};

export type UserDebt = {
    groupId: number;
    groupName: string;
    currency: string;
    to: string;
    amount: number;
};

export type GroupSummary = {
    id: number;
    name: string;
    baseCurrency: string;
};

type BalanceResponse = {
    userId: number;
    username: string;
    balance: number;
};

export type DebtNotificationData = {
    type: "debt";
    groupId?: string;
    groupName?: string;
    currency?: string;
};

const stateFile = () => new File(Paths.document, "debt-notifications.json");

async function readState(): Promise<StoredState> {
    const file = stateFile();

    if (!file.exists) {
        return { enabled: false, notifiedKeys: [] };
    }

    try {
        const parsed = JSON.parse(await file.text()) as Partial<StoredState>;

        return {
            enabled: parsed.enabled === true,
            notifiedKeys: Array.isArray(parsed.notifiedKeys)
                ? parsed.notifiedKeys
                : [],
        };
    } catch {
        return { enabled: false, notifiedKeys: [] };
    }
}

async function writeState(state: StoredState) {
    const file = stateFile();

    if (!file.exists) {
        file.create();
    }

    await file.write(JSON.stringify(state));
}

/** Call once at startup: show banners even while the app is open. */
export function configureNotificationHandler() {
    Notifications.setNotificationHandler({
        handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
        }),
    });
}

async function ensureAndroidChannel() {
    if (Platform.OS !== "android") {
        return;
    }

    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
        name: "Debt reminders",
        importance: AndroidImportance.HIGH,
    });
}

async function ensurePermission() {
    // Android 13+ only shows the permission prompt once a channel exists.
    await ensureAndroidChannel();

    const current = await Notifications.getPermissionsAsync();

    if (current.granted) {
        return true;
    }

    if (!current.canAskAgain) {
        return false;
    }

    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
}

export async function isDebtReminderEnabled() {
    return (await readState()).enabled;
}

/**
 * Returns false if notifications are not allowed (the setting stays off).
 */
export async function setDebtReminderEnabled(enabled: boolean) {
    if (enabled && !(await ensurePermission())) {
        return false;
    }

    // Start fresh, so current debts are announced again after enabling.
    await writeState({ enabled, notifiedKeys: [] });

    if (!enabled) {
        await Notifications.cancelScheduledNotificationAsync(
            DAILY_REMINDER_ID
        ).catch(() => undefined);
    }

    return true;
}

/** Fetches balances of every group and returns what the user owes. */
export async function fetchMyDebts(
    groups: GroupSummary[],
    username: string
): Promise<UserDebt[]> {
    const results = await Promise.all(
        groups.map(async (group) => {
            try {
                const balances = await apiRequest<BalanceResponse[]>(
                    `/api/v1/groups/${group.id}/balances`
                );

                return calculateDebts(balances)
                    .filter((debt) => debt.from === username)
                    .map<UserDebt>((debt) => ({
                        groupId: group.id,
                        groupName: group.name,
                        currency: group.baseCurrency,
                        to: debt.to,
                        amount: debt.amount,
                    }));
            } catch {
                // Skip groups that fail to load; try again next time.
                return [];
            }
        })
    );

    return results.flat();
}

function debtKey(debt: UserDebt) {
    return `${debt.groupId}:${debt.to}:${debt.amount.toFixed(2)}`;
}

function formatAmount(amount: number, currency: string) {
    return `${amount.toFixed(2)} ${currency}`;
}

function totalsByCurrency(debts: UserDebt[]) {
    const totals = new Map<string, number>();

    for (const debt of debts) {
        totals.set(debt.currency, (totals.get(debt.currency) ?? 0) + debt.amount);
    }

    return [...totals.entries()]
        .map(([currency, amount]) => formatAmount(amount, currency))
        .join(" + ");
}

function dataFor(debts: UserDebt[]): DebtNotificationData {
    const groupIds = new Set(debts.map((debt) => debt.groupId));

    if (groupIds.size !== 1) {
        return { type: "debt" };
    }

    return {
        type: "debt",
        groupId: String(debts[0].groupId),
        groupName: debts[0].groupName,
        currency: debts[0].currency,
    };
}

/**
 * Shows notifications for new debts and keeps the daily reminder in sync
 * with the current list of debts.
 */
export async function syncDebtNotifications(debts: UserDebt[]) {
    const state = await readState();

    if (!state.enabled) {
        return;
    }

    const permission = await Notifications.getPermissionsAsync();

    if (!permission.granted) {
        return;
    }

    await ensureAndroidChannel();

    const currentKeys = debts.map(debtKey);
    const newDebts = debts.filter(
        (debt) => !state.notifiedKeys.includes(debtKey(debt))
    );

    if (newDebts.length > 0) {
        const first = newDebts[0];

        await Notifications.scheduleNotificationAsync({
            content: {
                title:
                    newDebts.length === 1
                        ? `You owe ${first.to} ${formatAmount(first.amount, first.currency)}`
                        : `You have ${newDebts.length} payments to make`,
                body:
                    newDebts.length === 1
                        ? `In ${first.groupName}. Tap to view and settle up.`
                        : `${newDebts
                              .map(
                                  (debt) =>
                                      `${debt.to} ${formatAmount(debt.amount, debt.currency)}`
                              )
                              .join(", ")}`,
                data: dataFor(newDebts),
                sound: true,
            },
            // null = show immediately.
            trigger: null,
        });
    }

    // Remember current debts only, so a settled debt that comes back is
    // announced again.
    await writeState({ enabled: true, notifiedKeys: currentKeys });

    await Notifications.cancelScheduledNotificationAsync(
        DAILY_REMINDER_ID
    ).catch(() => undefined);

    if (debts.length === 0) {
        return;
    }

    const groupCount = new Set(debts.map((debt) => debt.groupId)).size;

    await Notifications.scheduleNotificationAsync({
        identifier: DAILY_REMINDER_ID,
        content: {
            title: "Payment reminder",
            body:
                groupCount === 1
                    ? `You still owe ${totalsByCurrency(debts)} in ${debts[0].groupName}.`
                    : `You still owe ${totalsByCurrency(debts)} across ${groupCount} groups.`,
            data: dataFor(debts),
            sound: true,
        },
        trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: DAILY_REMINDER_HOUR,
            minute: 0,
            channelId: ANDROID_CHANNEL_ID,
        },
    });
}

/** For testing: send the current debt summary right now. */
export async function sendTestDebtNotification(debts: UserDebt[]) {
    if (!(await ensurePermission())) {
        return false;
    }

    await Notifications.scheduleNotificationAsync({
        content: {
            title: debts.length > 0 ? "Payment reminder" : "All settled up",
            body:
                debts.length > 0
                    ? `You still owe ${totalsByCurrency(debts)}.`
                    : "You don't owe anyone right now.",
            data: dataFor(debts),
            sound: true,
        },
        trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: 5,
            channelId: ANDROID_CHANNEL_ID,
        },
    });

    return true;
}
