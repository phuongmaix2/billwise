import { useCallback, useState } from "react";
import {
    ActivityIndicator,
    Button,
    ScrollView,
    StyleSheet,
    Text,
    View,
    Alert,
} from "react-native";
import {
    Stack,
    useFocusEffect,
    useLocalSearchParams,
    router,
} from "expo-router";
import { apiRequest } from "../../../../services/api";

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
                <Stack.Screen
                    options={{ title: "Expense details" }}
                />
                <ActivityIndicator size="large" />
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
                <Button title="Try again" onPress={loadExpense} />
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
                <Text style={styles.title}>
                    {expense.description}
                </Text>

                <Text style={styles.amount}>
                    {Number(expense.amount).toFixed(2)}{" "}
                    {expense.currency}
                </Text>

                <Text>Paid by: {expense.payerUsername}</Text>
                <Text>Category: {expense.category}</Text>
                <Text>Date: {expense.expenseDate}</Text>
                <Text>Created by: {expense.creatorUsername}</Text>
            </View>

            {expense.canEdit && (
                <View style={styles.actions}>
                    <Button
                        title="Edit Expense"
                        disabled={isDeleting}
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
                    />

                    {isDeleting ? (
                        <ActivityIndicator color="#dc2626" />
                    ) : (
                        <Button
                            title="Delete Expense"
                            color="#dc2626"
                            onPress={confirmDeleteExpense}
                        />
                    )}
                </View>
            )}

            <Text style={styles.sectionTitle}>
                Split details
            </Text>

            {expense.shares.map((share) => (
                <View
                    key={share.participantUsername}
                    style={styles.shareRow}
                >
                    <Text>{share.participantUsername}</Text>

                    <Text style={styles.shareAmount}>
                        {Number(share.shareAmount).toFixed(2)}{" "}
                        {expense.currency}
                    </Text>
                </View>
            ))}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        padding: 16,
        gap: 12,
    },
    center: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        gap: 12,
    },
    card: {
        backgroundColor: "#f3f4f6",
        borderRadius: 12,
        padding: 16,
        gap: 6,
    },
    title: {
        fontSize: 22,
        fontWeight: "700",
    },
    amount: {
        fontSize: 20,
        fontWeight: "700",
        marginBottom: 8,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: "700",
        marginTop: 8,
    },
    shareRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        backgroundColor: "#f3f4f6",
        borderRadius: 10,
        padding: 14,
    },
    shareAmount: {
        fontWeight: "700",
    },
    error: {
        color: "#b91c1c",
        textAlign: "center",
    },
    actions: {
        gap: 8,
    },
});