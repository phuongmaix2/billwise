import { useCallback, useEffect, useState } from "react";
import {
    ActivityIndicator,
    Button,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
    Platform,
} from "react-native";
import {
    router,
    Stack,
    useFocusEffect,
    useLocalSearchParams,
} from "expo-router";

import { apiRequest } from "../../services/api";
import DateTimePicker from "@react-native-community/datetimepicker";

type GroupMemberResponse = {
    userId: number;
    username: string;
    email: string;
    role: "OWNER" | "MEMBER";
    joinedAt: string;
};

type ExpenseResponse = {
    id: number;
    groupId: number;
    creatorUsername: string;
    payerUsername: string;
    description: string;
    amount: number;
    currency: string;
    expenseDate: string;
    category: ExpenseCategory;
    createdAt: string;
};

type ExpenseShareResponse = {
    participantUsername: string;
    shareAmount: number;
};

type ExpenseDetailResponse = ExpenseResponse & {
    shares: ExpenseShareResponse[];
};

type ExpenseCategory =
    | "FOOD"
    | "TRANSPORT"
    | "HOUSING"
    | "SHOPPING"
    | "ENTERTAINMENT"
    | "OTHER";

const categories: ExpenseCategory[] = [
    "FOOD",
    "TRANSPORT",
    "HOUSING",
    "SHOPPING",
    "ENTERTAINMENT",
    "OTHER",
];

type SplitMethod = "EQUAL" | "PERCENTAGE" | "CUSTOM";

const splitMethods: SplitMethod[] = ["EQUAL", "PERCENTAGE", "CUSTOM"];

function formatExpenseDate(date: Date) {
    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
    ].join("-");
}

function parseExpenseDate(value: string) {
    const [year, month, day] = value
        .split("-")
        .map(Number);

    return new Date(year, month - 1, day);
}

export default function AddExpenseScreen() {
    const { id, name, currency, expenseId } =
        useLocalSearchParams<{
            id: string;
            name?: string;
            currency?: string;
            expenseId?: string;
        }>();

    const isEditing = Boolean(expenseId);

    const [members, setMembers] = useState<GroupMemberResponse[]>([]);
    const [description, setDescription] = useState("");
    const [amount, setAmount] = useState("");
    const [payerUsername, setPayerUsername] = useState("");
    const [participants, setParticipants] = useState<string[]>([]);
    const [category, setCategory] =
        useState<ExpenseCategory>("OTHER");
    const [isLoading, setIsLoading] = useState(true);
    const [isCreating, setIsCreating] = useState(false);
    const [error, setError] = useState("");
    const [splitMethod, setSplitMethod] =
        useState<SplitMethod>("EQUAL");
    const [splitValues, setSplitValues] =
        useState<Record<string, string>>({});

    const [expenseDate, setExpenseDate] = useState(new Date());
    const [showDatePicker, setShowDatePicker] =
        useState(false);

    const loadMembers = useCallback(async () => {
        if (!id) {
            setError("Group ID is missing.");
            setIsLoading(false);
            return;
        }

        setError("");
        setIsLoading(true);

        try {
            const memberData =
                await apiRequest<GroupMemberResponse[]>(
                    `/api/v1/groups/${id}/members`
                );

            setMembers(memberData);

            if (!isEditing || !expenseId) {
                setPayerUsername(
                    memberData[0]?.username || ""
                );
                setParticipants(
                    memberData.map((member) => member.username)
                );
                return;
            }

            const expense =
                await apiRequest<ExpenseDetailResponse>(
                    `/api/v1/groups/${id}/expenses/${expenseId}`
                );

            setDescription(expense.description);
            setAmount(String(expense.amount));
            setPayerUsername(expense.payerUsername);
            setParticipants(
                expense.shares.map(
                    (share) => share.participantUsername
                )
            );
            setCategory(expense.category);
            setExpenseDate(
                parseExpenseDate(expense.expenseDate)
            );

            /*
             * Backend stores the final share amounts rather than
             * the original percentage inputs. Loading them as CUSTOM
             * preserves exactly what every participant currently owes.
             */
            setSplitMethod("CUSTOM");
            setSplitValues(
                Object.fromEntries(
                    expense.shares.map((share) => [
                        share.participantUsername,
                        String(share.shareAmount),
                    ])
                )
            );
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "Could not load members."
            );
        } finally {
            setIsLoading(false);
        }
    }, [id, expenseId, isEditing]);

    useFocusEffect(
        useCallback(() => {
            void loadMembers();
        }, [loadMembers])
    );

    const toggleParticipant = (username: string) => {
        setParticipants((currentParticipants) =>
            currentParticipants.includes(username)
                ? currentParticipants.filter(
                    (participant) => participant !== username
                )
                : [...currentParticipants, username]
        );
    };

    const saveExpense = async () => {
        const trimmedDescription = description.trim();
        const numericAmount = Number(amount.replace(",", "."));

        if (!trimmedDescription) {
            setError("Enter an expense description.");
            return;
        }

        if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
            setError("Enter a valid amount.");
            return;
        }

        if (!payerUsername) {
            setError("Select who paid.");
            return;
        }

        if (participants.length === 0) {
            setError("Select at least one participant.");
            return;
        }

        if (!id) {
            setError("Group ID is missing.");
            return;
        }

        const numericSplitValues: Record<string, number> = {};

        if (splitMethod !== "EQUAL") {
            let total = 0;

            for (const username of participants) {
                const value = Number(
                    (splitValues[username] ?? "").replace(",", ".")
                );

                if (!Number.isFinite(value) || value <= 0) {
                    setError(`Enter a valid value for ${username}.`);
                    return;
                }

                numericSplitValues[username] = value;
                total += value;
            }

            const expected =
                splitMethod === "PERCENTAGE" ? 100 : numericAmount;

            if (Math.abs(total - expected) > 0.001) {
                setError(
                    splitMethod === "PERCENTAGE"
                        ? "Percentages must total 100."
                        : "Amounts must total the expense amount."
                );
                return;
            }
        }

        setError("");
        setIsCreating(true);

        try {
            await apiRequest<ExpenseResponse>(
                isEditing
                    ? `/api/v1/groups/${id}/expenses/${expenseId}`
                    : `/api/v1/groups/${id}/expenses`,
                {
                    method: isEditing ? "PUT" : "POST",
                    body: JSON.stringify({
                        payerUsernameOrEmail: payerUsername,
                        participantUsernamesOrEmails: participants,
                        description: trimmedDescription,
                        amount: numericAmount,
                        currency: currency || "EUR",
                        expenseDate: formatExpenseDate(expenseDate),
                        category,
                        splitMethod,
                        splitValues: numericSplitValues,
                    }),
                }
            );

            router.back();
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "Could not create expense."
            );
        } finally {
            setIsCreating(false);
        }
    };

    if (isLoading) {
        return (
            <View style={styles.center}>
                <Stack.Screen
                    options={{
                        title: isEditing
                            ? "Edit Expense"
                            : "Add Expense",
                    }}
                />
                <ActivityIndicator size="large" color="#2563eb" />
                <Text style={styles.loadingText}>Loading members...</Text>
            </View>
        );
    }

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            contentInsetAdjustmentBehavior="automatic"
            keyboardShouldPersistTaps="handled"
        >
            <Stack.Screen options={{ title: "Add Expense" }} />

            <Text style={styles.groupName}>{name}</Text>
            <Text style={styles.currency}>
                Currency: {currency || "EUR"}
            </Text>

            <TextInput
                style={styles.input}
                placeholder="Description"
                value={description}
                onChangeText={setDescription}
            />

            <TextInput
                style={styles.input}
                placeholder={`Amount (${currency || "EUR"})`}
                keyboardType="decimal-pad"
                value={amount}
                onChangeText={setAmount}
            />

            <Text style={styles.label}>Expense date</Text>

            {Platform.OS === "android" && (
                <Button
                    title={formatExpenseDate(expenseDate)}
                    onPress={() => setShowDatePicker(true)}
                />
            )}

            {(showDatePicker || Platform.OS === "ios") && (
                <DateTimePicker
                    value={expenseDate}
                    mode="date"
                    display={
                        Platform.OS === "ios" ? "compact" : "default"
                    }
                    maximumDate={new Date()}
                    onChange={(_, selectedDate) => {
                        setShowDatePicker(false);

                        if (selectedDate) {
                            setExpenseDate(selectedDate);
                        }
                    }}
                />
            )}

            <Text style={styles.label}>Paid by</Text>

            {members.map((member) => (
                <View key={member.userId} style={styles.option}>
                    <Button
                        title={`${payerUsername === member.username ? "✓ " : ""}${member.username}`}
                        onPress={() => setPayerUsername(member.username)}
                    />
                </View>
            ))}

            <Text style={styles.label}>Category</Text>

            {categories.map((item) => (
                <View key={item} style={styles.option}>
                    <Button
                        title={`${category === item ? "✓ " : ""}${item}`}
                        onPress={() => setCategory(item)}
                    />
                </View>
            ))}

            <Text style={styles.label}>Split between</Text>

            {members.map((member) => (
                <View key={member.userId} style={styles.option}>
                    <Button
                        title={`${participants.includes(member.username) ? "✓ " : ""}${member.username}`}
                        onPress={() => toggleParticipant(member.username)}
                    />
                </View>
            ))}

            <Text style={styles.helper}>
                {participants.length} of {members.length} selected
            </Text>

            <Text style={styles.label}>Split method</Text>

            {splitMethods.map((item) => (
                <View key={item} style={styles.option}>
                    <Button
                        title={`${splitMethod === item ? "✓ " : ""}${item}`}
                        onPress={() => setSplitMethod(item)}
                    />
                </View>
            ))}

            {splitMethod !== "EQUAL" &&
                participants.map((username) => (
                    <TextInput
                        key={username}
                        style={styles.input}
                        placeholder={`${username} (${splitMethod === "PERCENTAGE" ? "%" : currency || "EUR"})`}
                        keyboardType="decimal-pad"
                        value={splitValues[username] ?? ""}
                        onChangeText={(text) =>
                            setSplitValues((current) => ({
                                ...current,
                                [username]: text,
                            }))
                        }
                    />
                ))}

            {error ? <Text style={styles.error}>{error}</Text> : null}

            {isCreating ? (
                <ActivityIndicator size="large" color="#2563eb" />
            ) : (
                <Button
                    title={
                        isEditing
                            ? "Save Changes"
                            : "Create Expense"
                    }
                    onPress={saveExpense}
                />
            )}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#fff",
    },
    content: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 40,
    },
    center: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#fff",
    },
    loadingText: {
        marginTop: 12,
    },
    groupName: {
        fontSize: 22,
        fontWeight: "bold",
        marginBottom: 4,
    },
    currency: {
        color: "#666",
        marginBottom: 20,
    },
    input: {
        borderWidth: 1,
        borderColor: "#ccc",
        borderRadius: 8,
        padding: 12,
        marginBottom: 12,
        backgroundColor: "#fff",
    },
    label: {
        fontSize: 17,
        fontWeight: "bold",
        marginTop: 12,
        marginBottom: 8,
    },
    option: {
        marginBottom: 6,
    },
    helper: {
        color: "#666",
        marginTop: 4,
        marginBottom: 12,
    },
    error: {
        color: "red",
        marginBottom: 12,
    },
});