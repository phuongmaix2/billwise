import { useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Modal,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import DateTimePicker from "@react-native-community/datetimepicker";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { theme } from "../../theme";
import {
    addPaymentReminderToCalendar,
    PaymentReminder,
} from "./paymentReminder";

type Debt = {
    from: string;
    to: string;
    amount: number;
};

type PaymentReminderButtonProps = {
    debt: Debt;
    currency: string;
    groupName: string;
    currentUsername?: string;
};

type QuickOption = {
    label: string;
    days: number;
};

const QUICK_OPTIONS: QuickOption[] = [
    { label: "Tomorrow", days: 1 },
    { label: "In 3 days", days: 3 },
    { label: "Next week", days: 7 },
];

const DEFAULT_HOUR = 9;

function atDefaultTime(daysFromNow: number) {
    const date = new Date();
    date.setDate(date.getDate() + daysFromNow);
    date.setHours(DEFAULT_HOUR, 0, 0, 0);
    return date;
}

function isSameMinute(first: Date, second: Date) {
    return Math.abs(first.getTime() - second.getTime()) < 60_000;
}

function buildTitle(debt: Debt, amount: string, currentUsername?: string) {
    if (debt.from === currentUsername) {
        return `Pay ${debt.to} ${amount}`;
    }

    if (debt.to === currentUsername) {
        return `Ask ${debt.from} to pay you ${amount}`;
    }

    return `${debt.from} pays ${debt.to} ${amount}`;
}

export function PaymentReminderButton({
    debt,
    currency,
    groupName,
    currentUsername,
}: PaymentReminderButtonProps) {
    const [isVisible, setIsVisible] = useState(false);
    const [reminderDate, setReminderDate] = useState(() => atDefaultTime(1));
    const [androidPicker, setAndroidPicker] = useState<"date" | "time" | null>(
        null
    );
    const [isAdding, setIsAdding] = useState(false);
    // iOS can't present Quick Look / share sheet on top of this modal, so the
    // reminder is opened after the modal has finished closing.
    const pendingReminderRef = useRef<PaymentReminder | null>(null);

    const amount = `${debt.amount.toFixed(2)} ${currency}`;
    const title = buildTitle(debt, amount, currentUsername);

    const open = () => {
        setReminderDate(atDefaultTime(1));
        setIsVisible(true);
    };

    const updateDate = (selected: Date | undefined) => {
        setAndroidPicker(null);

        if (selected) {
            setReminderDate(selected);
        }
    };

    const openPendingReminder = async () => {
        const reminder = pendingReminderRef.current;
        pendingReminderRef.current = null;

        if (!reminder) {
            return;
        }

        try {
            await addPaymentReminderToCalendar(reminder);
            await Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success
            );
        } catch (error) {
            Alert.alert(
                "Could not create reminder",
                error instanceof Error ? error.message : "Please try again."
            );
        } finally {
            setIsAdding(false);
        }
    };

    const addReminder = () => {
        if (reminderDate.getTime() <= Date.now()) {
            Alert.alert("Pick a time in the future");
            return;
        }

        setIsAdding(true);
        pendingReminderRef.current = {
            title: `${title} (BillWise)`,
            notes: [
                `Group: ${groupName}`,
                `${debt.from} → ${debt.to}: ${amount}`,
                "",
                "Mark it as settled in BillWise after paying.",
            ].join("\n"),
            start: reminderDate,
        };
        setIsVisible(false);

        // Modal's onDismiss only fires on iOS.
        if (Platform.OS !== "ios") {
            void openPendingReminder();
        }
    };

    return (
        <>
            <Pressable
                accessibilityRole="button"
                onPress={open}
                style={({ pressed }) => [
                    styles.triggerButton,
                    pressed && styles.triggerButtonPressed,
                ]}
            >
                <MaterialCommunityIcons
                    name="calendar-clock"
                    size={18}
                    color={theme.colors.primary}
                />
                <Text style={styles.triggerButtonText}>Add reminder</Text>
            </Pressable>

            <Modal
                visible={isVisible}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => {
                    if (!isAdding) {
                        setIsVisible(false);
                    }
                }}
                onDismiss={() => {
                    void openPendingReminder();
                }}
            >
                <SafeAreaView style={styles.sheet}>
                    <View style={styles.sheetHeader}>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Close"
                            disabled={isAdding}
                            onPress={() => setIsVisible(false)}
                            style={styles.closeButton}
                        >
                            <Text style={styles.closeButtonText}>×</Text>
                        </Pressable>
                        <Text style={styles.sheetTitle}>Payment reminder</Text>
                        <View style={styles.headerPlaceholder} />
                    </View>

                    <View style={styles.sheetContent}>
                        <View style={styles.previewCard}>
                            <MaterialCommunityIcons
                                name="calendar-month"
                                size={28}
                                color={theme.colors.primary}
                            />
                            <View style={styles.previewText}>
                                <Text style={styles.previewTitle}>{title}</Text>
                                <Text style={styles.previewSubtitle}>
                                    {groupName}
                                </Text>
                            </View>
                        </View>

                        <Text style={styles.label}>When?</Text>
                        <View style={styles.quickOptions}>
                            {QUICK_OPTIONS.map((option) => {
                                const date = atDefaultTime(option.days);
                                const isSelected = isSameMinute(
                                    date,
                                    reminderDate
                                );

                                return (
                                    <Pressable
                                        key={option.label}
                                        onPress={() => setReminderDate(date)}
                                        style={[
                                            styles.chip,
                                            isSelected && styles.chipSelected,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.chipText,
                                                isSelected &&
                                                styles.chipTextSelected,
                                            ]}
                                        >
                                            {option.label}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>

                        <Text style={styles.label}>Date & time</Text>
                        {Platform.OS === "ios" ? (
                            <DateTimePicker
                                value={reminderDate}
                                mode="datetime"
                                display="compact"
                                minimumDate={new Date()}
                                onChange={(_, selected) => updateDate(selected)}
                                style={styles.iosPicker}
                            />
                        ) : (
                            <View style={styles.androidPickerRow}>
                                <Pressable
                                    onPress={() => setAndroidPicker("date")}
                                    style={styles.androidPickerButton}
                                >
                                    <Text style={styles.androidPickerText}>
                                        {reminderDate.toLocaleDateString()}
                                    </Text>
                                </Pressable>
                                <Pressable
                                    onPress={() => setAndroidPicker("time")}
                                    style={styles.androidPickerButton}
                                >
                                    <Text style={styles.androidPickerText}>
                                        {reminderDate.toLocaleTimeString([], {
                                            hour: "2-digit",
                                            minute: "2-digit",
                                        })}
                                    </Text>
                                </Pressable>
                            </View>
                        )}

                        {androidPicker ? (
                            <DateTimePicker
                                value={reminderDate}
                                mode={androidPicker}
                                minimumDate={new Date()}
                                onChange={(_, selected) => updateDate(selected)}
                            />
                        ) : null}

                        <Text style={styles.hint}>
                            Your calendar will alert you at this time. You
                            confirm the event in the next step.
                        </Text>

                        <Pressable
                            accessibilityRole="button"
                            disabled={isAdding}
                            onPress={addReminder}
                            style={({ pressed }) => [
                                styles.primaryButton,
                                pressed && styles.primaryButtonPressed,
                                isAdding && styles.disabled,
                            ]}
                        >
                            {isAdding ? (
                                <ActivityIndicator color="#FFFFFF" />
                            ) : (
                                <Text style={styles.primaryButtonText}>
                                    Add to Calendar
                                </Text>
                            )}
                        </Pressable>
                    </View>
                </SafeAreaView>
            </Modal>
        </>
    );
}

const styles = StyleSheet.create({
    triggerButton: {
        minHeight: 40,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: theme.spacing.xs,
        borderWidth: 1,
        borderColor: theme.colors.primary,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surface,
        marginTop: theme.spacing.sm,
    },
    triggerButtonPressed: {
        backgroundColor: theme.colors.primarySoft,
    },
    triggerButtonText: {
        color: theme.colors.primary,
        fontWeight: "700",
    },
    sheet: {
        flex: 1,
        backgroundColor: theme.colors.background,
    },
    sheetHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        padding: theme.spacing.lg,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
    },
    closeButton: {
        width: 40,
        height: 40,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surface,
    },
    closeButtonText: {
        color: theme.colors.text,
        fontSize: 26,
        lineHeight: 28,
    },
    sheetTitle: {
        color: theme.colors.text,
        fontSize: theme.fontSize.heading,
        fontWeight: "800",
    },
    headerPlaceholder: {
        width: 40,
    },
    sheetContent: {
        padding: theme.spacing.lg,
    },
    previewCard: {
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.md,
        padding: theme.spacing.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.lg,
        backgroundColor: theme.colors.surface,
        marginBottom: theme.spacing.lg,
    },
    previewText: {
        flex: 1,
    },
    previewTitle: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    previewSubtitle: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.small,
        marginTop: 2,
    },
    label: {
        color: theme.colors.text,
        fontSize: theme.fontSize.small,
        fontWeight: "600",
        marginBottom: theme.spacing.sm,
    },
    quickOptions: {
        flexDirection: "row",
        gap: theme.spacing.sm,
        marginBottom: theme.spacing.lg,
    },
    chip: {
        flex: 1,
        minHeight: 40,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.surface,
    },
    chipSelected: {
        borderColor: theme.colors.primary,
        backgroundColor: theme.colors.primarySoft,
    },
    chipText: {
        color: theme.colors.text,
        fontWeight: "600",
    },
    chipTextSelected: {
        color: theme.colors.primary,
    },
    iosPicker: {
        alignSelf: "flex-start",
        marginBottom: theme.spacing.lg,
    },
    androidPickerRow: {
        flexDirection: "row",
        gap: theme.spacing.sm,
        marginBottom: theme.spacing.lg,
    },
    androidPickerButton: {
        flex: 1,
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surface,
    },
    androidPickerText: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
    },
    hint: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.small,
        marginBottom: theme.spacing.lg,
    },
    primaryButton: {
        minHeight: 52,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.primary,
    },
    primaryButtonPressed: {
        backgroundColor: theme.colors.primaryPressed,
    },
    primaryButtonText: {
        color: "#FFFFFF",
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    disabled: {
        opacity: 0.6,
    },
});
