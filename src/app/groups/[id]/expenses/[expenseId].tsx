import { useCallback, useState } from "react";
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    View,
    Alert,
    Pressable,
} from "react-native";
import {
    Stack,
    useFocusEffect,
    useLocalSearchParams,
    router,
} from "expo-router";
import { apiRequest } from "../../../../services/api";
import { theme } from "../../../../theme";

type ExpenseShareResponse = {
    participantUsername: string;
    shareAmount: number;
};

type ExpenseDetailResponse = {
    id: number;
    groupId: number;
    creatorUsername: string;
    payerUsername: string;
    description: string;
    amount: number;
    currency: string;
    expenseDate: string;
    category: string;
    createdAt: string;
    shares: ExpenseShareResponse[];
    canEdit: boolean;
};

export default function ExpenseDetailScreen() {
    const { id, expenseId } = useLocalSearchParams<{
        id: string;
        expenseId: string;
    }>();

    const [expense, setExpense] =
        useState<ExpenseDetailResponse | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");
    const [isDeleting, setIsDeleting] = useState(false);

    const loadExpense = useCallback(async () => {
        if (!id || !expenseId) {
            setError("Expense information is missing.");
            setIsLoading(false);
            return;
        }

        setIsLoading(true);
        setError("");

        try {
            const data = await apiRequest<ExpenseDetailResponse>(
                `/api/v1/groups/${id}/expenses/${expenseId}`
            );

            setExpense(data);
        } catch (caughtError) {
            setError(
                caughtError instanceof Error
                    ? caughtError.message
                    : "Could not load expense details."
            );
        } finally {
            setIsLoading(false);
        }
    }, [id, expenseId]);

    const deleteExpense = async () => {
        if (!id || !expenseId) {
            Alert.alert(
                "Error",
                "Expense information is missing."
            );
            return;
        }

        setIsDeleting(true);

        try {
            await apiRequest<void>(
                `/api/v1/groups/${id}/expenses/${expenseId}`,
                {
                    method: "DELETE",
                }
            );

            router.back();
        } catch (caughtError) {
            Alert.alert(
                "Could not delete expense",
                caughtError instanceof Error
                    ? caughtError.message
                    : "Please try again."
            );
        } finally {
            setIsDeleting(false);
        }
    };

    const confirmDeleteExpense = () => {
        if (!expense) {
            return;
        }

        Alert.alert(
            "Delete expense",
            `Delete "${expense.description}"? This action cannot be undone.`,
            [
                {
                    text: "Cancel",
                    style: "cancel",
                },
                {
                    text: "Delete",
                    style: "destructive",
                    onPress: () => {
                        void deleteExpense();
                    },
                },
            ]
        );
    };

    useFocusEffect(
        useCallback(() => {
            void loadExpense();
        }, [loadExpense])
    );

    if (isLoading) {
        return (
            <View style={styles.center}>
                <Stack.Screen options={{ title: "Expense details" }} />
                <ActivityIndicator size="large" color={theme.colors.primary} />
            </View>
        );
    }

    if (error || !expense) {
        return (
            <View style={styles.center}>
                <Stack.Screen
                    options={{ title: "Expense details" }}
                />
                <Text style={styles.error}>
                    {error || "Expense not found."}
                </Text>
                <Pressable
                    style={({ pressed }) => [
                        styles.retryButton,
                        pressed && styles.buttonPressed,
                    ]}
                    onPress={() => {
                        void loadExpense();
                    }}
                >
                    <Text style={styles.retryButtonText}>
                        Try again
                    </Text>
                </Pressable>
            </View>
        );
    }

    return (
        <ScrollView
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={styles.container}
        >
            <Stack.Screen
                options={{ title: expense.description }}
            />

            <View style={styles.card}>
                <Text
                    style={styles.title}
                    numberOfLines={2}
                >
                    {expense.description}
                </Text>

                <Text style={styles.amount}>
                    {Number(expense.amount).toFixed(2)}{" "}
                    {expense.currency}
                </Text>

                <View style={styles.divider} />

                <View style={styles.details}>
                    <View style={styles.infoRow}>
                        <Text style={styles.infoLabel}>Paid by</Text>
                        <Text style={styles.infoValue}>
                            {expense.payerUsername}
                        </Text>
                    </View>

                    <View style={styles.infoRow}>
                        <Text style={styles.infoLabel}>Category</Text>
                        <Text style={styles.infoValue}>
                            {expense.category.charAt(0) +
                                expense.category
                                    .slice(1)
                                    .toLowerCase()}
                        </Text>
                    </View>

                    <View style={styles.infoRow}>
                        <Text style={styles.infoLabel}>Date</Text>
                        <Text style={styles.infoValue}>
                            {expense.expenseDate}
                        </Text>
                    </View>

                    <View style={styles.infoRow}>
                        <Text style={styles.infoLabel}>
                            Created by
                        </Text>
                        <Text style={styles.infoValue}>
                            {expense.creatorUsername}
                        </Text>
                    </View>
                </View>
            </View>

            {expense.canEdit && (
                <View style={styles.actions}>
                    <Pressable
                        disabled={isDeleting}
                        style={({ pressed }) => [
                            styles.primaryButton,
                            pressed && styles.buttonPressed,
                            isDeleting && styles.buttonDisabled,
                        ]}
                        onPress={() =>
                            router.push({
                                pathname: "/groups/addExpense",
                                params: {
                                    id,
                                    expenseId: String(expense.id),
                                    currency: expense.currency,
                                },
                            })
                        }
                    >
                        <Text style={styles.primaryButtonText}>
                            Edit expense
                        </Text>
                    </Pressable>

                    <Pressable
                        disabled={isDeleting}
                        style={({ pressed }) => [
                            styles.deleteButton,
                            pressed && styles.buttonPressed,
                            isDeleting && styles.buttonDisabled,
                        ]}
                        onPress={confirmDeleteExpense}
                    >
                        {isDeleting ? (
                            <ActivityIndicator
                                color={theme.colors.danger}
                            />
                        ) : (
                            <Text style={styles.deleteButtonText}>
                                Delete expense
                            </Text>
                        )}
                    </Pressable>
                </View>
            )}

            <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>
                    Split details
                </Text>

                <Text style={styles.sectionMeta}>
                    {expense.shares.length}{" "}
                    {expense.shares.length === 1
                        ? "person"
                        : "people"}
                </Text>
            </View>

            <View style={styles.sharesCard}>
                {expense.shares.map((share, index) => (
                    <View key={share.participantUsername}>
                        <View style={styles.shareRow}>
                            <View>
                                <Text style={styles.shareName}>
                                    {share.participantUsername}
                                </Text>
                            </View>

                            <Text style={styles.shareAmount}>
                                {Number(
                                    share.shareAmount
                                ).toFixed(2)}{" "}
                                {expense.currency}
                            </Text>
                        </View>

                        {index < expense.shares.length - 1 ? (
                            <View style={styles.shareDivider} />
                        ) : null}
                    </View>
                ))}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        padding: theme.spacing.lg,
        paddingBottom: theme.spacing.xxl,
        gap: theme.spacing.lg,
        backgroundColor: theme.colors.background,
    },

    card: {
        padding: theme.spacing.lg,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.lg,
    },

    title: {
        color: theme.colors.text,
        fontSize: theme.fontSize.heading,
        fontWeight: "800",
        marginTop: theme.spacing.xs,
    },

    amount: {
        color: theme.colors.primary,
        fontSize: theme.fontSize.title,
        fontWeight: "800",
        marginTop: theme.spacing.md,
    },
    center: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: theme.spacing.xl,
        gap: theme.spacing.md,
        backgroundColor: theme.colors.background,
    },
    error: {
        color: theme.colors.danger,
        textAlign: "center",
    },
    retryButton: {
        minHeight: 46,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: theme.spacing.xl,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.primary,
    },
    retryButtonText: {
        color: "#FFFFFF",
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    actions: {
        gap: theme.spacing.sm,
    },
    primaryButton: {
        minHeight: 50,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.primary,
    },
    primaryButtonText: {
        color: "#FFFFFF",
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    deleteButton: {
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.dangerSoft,
    },
    deleteButtonText: {
        color: theme.colors.danger,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    buttonPressed: {
        opacity: 0.75,
    },
    buttonDisabled: {
        opacity: 0.5,
    },
    divider: {
        height: 1,
        backgroundColor: theme.colors.border,
        marginVertical: theme.spacing.lg,
    },
    details: {
        gap: theme.spacing.md,
    },
    infoRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: theme.spacing.lg,
    },
    infoLabel: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.small,
    },
    infoValue: {
        flex: 1,
        color: theme.colors.text,
        fontSize: theme.fontSize.small,
        fontWeight: "600",
        textAlign: "right",
    },
    sectionHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },

    sectionTitle: {
        color: theme.colors.text,
        fontSize: theme.fontSize.heading,
        fontWeight: "800",
    },
    sectionMeta: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.small,
    },
    sharesCard: {
        overflow: "hidden",
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.lg,
    },
    shareRow: {
        minHeight: 68,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
    },
    shareName: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    shareAmount: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    shareDivider: {
        height: 1,
        marginLeft: theme.spacing.lg,
        backgroundColor: theme.colors.border,
    },

});