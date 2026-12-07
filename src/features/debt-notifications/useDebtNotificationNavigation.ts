import { useEffect } from "react";
import { router } from "expo-router";
import * as Notifications from "expo-notifications";

import type { DebtNotificationData } from "./debtNotifications";

/**
 * Opens the related group when a debt notification is tapped, also when the
 * tap launched the app. Used on the groups screen, so it only runs after the
 * user is logged in.
 */
export function useDebtNotificationNavigation() {
    const response = Notifications.useLastNotificationResponse();

    useEffect(() => {
        if (
            !response ||
            response.actionIdentifier !==
                Notifications.DEFAULT_ACTION_IDENTIFIER
        ) {
            return;
        }

        const data = response.notification.request.content
            .data as Partial<DebtNotificationData> | null;

        if (data?.type !== "debt") {
            return;
        }

        // Handle each tap only once.
        Notifications.clearLastNotificationResponse();

        if (data.groupId) {
            router.push({
                pathname: "/groups/[id]",
                params: {
                    id: data.groupId,
                    name: data.groupName ?? "Group",
                    currency: data.currency ?? "EUR",
                },
            });
        }
        // Without a single group, the groups list (current screen) is shown.
    }, [response]);
}
