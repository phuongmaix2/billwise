import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Linking,
    Platform,
    Pressable,
    StyleSheet,
    Switch,
    Text,
    View,
} from "react-native";
import * as Haptics from "expo-haptics";

import { apiRequest } from "../../services/api";
import { theme } from "../../theme";
import {
    fetchMyDebts,
    GroupSummary,
    isDebtReminderEnabled,
    sendTestDebtNotification,
    setDebtReminderEnabled,
    syncDebtNotifications,
} from "./debtNotifications";

type UserResponse = {
    username: string;
};

const isSupported = Platform.OS === "ios" || Platform.OS === "android";

async function loadMyDebts(groups: GroupSummary[]) {
    const me = await apiRequest<UserResponse>("/api/v1/auth/me");
    return fetchMyDebts(groups, me.username);
}

/**
 * Setting row for debt notifications. While enabled, it re-checks debts
 * every time the groups list changes (i.e. each time it is loaded).
 */
export function DebtReminderToggle({ groups }: { groups: GroupSummary[] }) {
    const [isEnabled, setIsEnabled] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isTesting, setIsTesting] = useState(false);

    useEffect(() => {
        if (!isSupported) {
            return;
        }

        let isActive = true;

        isDebtReminderEnabled()
            .then((enabled) => {
                if (isActive) {
                    setIsEnabled(enabled);
                }
            })
            .catch(() => undefined);

        return () => {
            isActive = false;
        };
    }, []);

    useEffect(() => {
        if (!isSupported || !isEnabled) {
            return;
        }

        loadMyDebts(groups)
            .then(syncDebtNotifications)
            .catch(() => {
                // Offline or session expired: try again on the next load.
            });
    }, [groups, isEnabled]);

    if (!isSupported) {
        return null;
    }

    const showPermissionAlert = () => {
        Alert.alert(
            "Notifications are off",
            "Allow notifications for BillWise in Settings to get debt reminders.",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Open Settings",
                    onPress: () => {
                        void Linking.openSettings();
                    },
                },
            ]
        );
    };

    const onToggle = async (nextValue: boolean) => {
        setIsSaving(true);

        try {
            const changed = await setDebtReminderEnabled(nextValue);

            if (!changed) {
                showPermissionAlert();
                return;
            }

            setIsEnabled(nextValue);
            await Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success
            );
        } catch (error) {
            Alert.alert(
                "Could not change the setting",
                error instanceof Error ? error.message : "Please try again."
            );
        } finally {
            setIsSaving(false);
        }
    };

    const sendTest = async () => {
        setIsTesting(true);

        try {
            const debts = await loadMyDebts(groups);
            const sent = await sendTestDebtNotification(debts);

            if (!sent) {
                showPermissionAlert();
                return;
            }

            Alert.alert(
                "Test scheduled",
                "A notification will appear in about 5 seconds. Lock your phone or go to the home screen to see it."
            );
        } catch (error) {
            Alert.alert(
                "Could not send test notification",
                error instanceof Error ? error.message : "Please try again."
            );
        } finally {
            setIsTesting(false);
        }
    };

    return (
        <View style={styles.row}>
            <View style={styles.textContainer}>
                <Text style={styles.title}>Debt reminders</Text>
                <Text style={styles.subtitle}>
                    {isEnabled
                        ? "Notify me about new debts and remind me daily at 19:00"
                        : "Get notified when you owe someone money"}
                </Text>

                {isEnabled ? (
                    <Pressable
                        accessibilityRole="button"
                        disabled={isTesting}
                        onPress={() => {
                            void sendTest();
                        }}
                        hitSlop={8}
                        style={styles.testButton}
                    >
                        {isTesting ? (
                            <ActivityIndicator
                                size="small"
                                color={theme.colors.primary}
                            />
                        ) : (
                            <Text style={styles.testButtonText}>
                                Send test notification
                            </Text>
                        )}
                    </Pressable>
                ) : null}
            </View>

            <Switch
                value={isEnabled}
                disabled={isSaving}
                onValueChange={(value) => {
                    void onToggle(value);
                }}
                trackColor={{
                    true: theme.colors.primary,
                    false: theme.colors.border,
                }}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        minHeight: 64,
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surface,
        marginBottom: theme.spacing.md,
    },
    textContainer: {
        flex: 1,
        marginRight: theme.spacing.md,
    },
    title: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    subtitle: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.caption,
        marginTop: 2,
    },
    testButton: {
        alignSelf: "flex-start",
        marginTop: theme.spacing.xs,
        minHeight: 20,
        justifyContent: "center",
    },
    testButtonText: {
        color: theme.colors.primary,
        fontSize: theme.fontSize.small,
        fontWeight: "700",
    },
});
