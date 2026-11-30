import { useCallback, useState } from "react";
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
    Platform,
    KeyboardAvoidingView,
    Pressable,
} from "react-native";
import {
    router,
    Stack,
    useFocusEffect,
    useLocalSearchParams,
} from "expo-router";

import { apiRequest } from "../../services/api";
import DateTimePicker from "@react-native-community/datetimepicker";
import { theme } from "../../theme";
import * as Haptics from "expo-haptics";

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

function formatOptionLabel(value: string) {
    return (
        value.charAt(0) +
        value.slice(1).toLowerCase()
    );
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
            await Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success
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

    const numericDisplayAmount = Number(
        amount.replace(",", ".")
    );

    const equalShare =
        Number.isFinite(numericDisplayAmount) &&
            participants.length > 0
            ? numericDisplayAmount / participants.length
            : 0;

    if (isLoading) {
        return (
            <View style={styles.center}>
                <Stack.Screen
                    options={{
                        title: isEditing
                            ? "Edit expense"
                            : "Add expense",
                        headerShadowVisible: false,
                        headerStyle: {
                            backgroundColor:
                                theme.colors.background,
                        },
                    }}
                />

                <ActivityIndicator
                    size="large"
                    color={theme.colors.primary}
                />
                <Text style={styles.loadingText}>
                    Loading expense...
                </Text>
            </View>
        );
    }

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={
                Platform.OS === "ios"
                    ? "padding"
                    : undefined
            }
        >
            <Stack.Screen
                options={{
                    title: isEditing
                        ? "Edit expense"
                        : "Add expense",
                    headerShadowVisible: false,
                    headerStyle: {
                        backgroundColor:
                            theme.colors.background,
                    },
                }}
            />

            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.content}
                contentInsetAdjustmentBehavior="automatic"
                keyboardShouldPersistTaps="handled"
            >
                {name ? (
                    <Text style={styles.groupName}>
                        {name}
                    </Text>
                ) : null}

                <Text style={styles.label}>Title</Text>
                <TextInput
                    style={styles.input}
                    placeholder="For example: Pizza lunch"
                    placeholderTextColor={theme.colors.muted}
                    value={description}
                    onChangeText={setDescription}
                />

                <Text style={styles.label}>Amount</Text>
                <View style={styles.amountInputContainer}>
                    <TextInput
                        style={styles.amountInput}
                        placeholder="0.00"
                        placeholderTextColor={theme.colors.muted}
                        keyboardType="decimal-pad"
                        value={amount}
                        onChangeText={setAmount}
                    />

                    <Text style={styles.currencyText}>
                        {currency || "EUR"}
                    </Text>
                </View>

                <Text style={styles.label}>Expense date</Text>

                {Platform.OS === "android" ? (
                    <Pressable
                        style={styles.dateButton}
                        onPress={() =>
                            setShowDatePicker(true)
                        }
                    >
                        <Text style={styles.dateButtonText}>
                            {formatExpenseDate(expenseDate)}
                        </Text>
                    </Pressable>
                ) : null}

                {(showDatePicker ||
                    Platform.OS === "ios") && (
                        <View style={styles.datePicker}>
                            <DateTimePicker
                                value={expenseDate}
                                mode="date"
                                display={
                                    Platform.OS === "ios"
                                        ? "compact"
                                        : "default"
                                }
                                maximumDate={new Date()}
                                onChange={(_, selectedDate) => {
                                    setShowDatePicker(false);

                                    if (selectedDate) {
                                        setExpenseDate(
                                            selectedDate
                                        );
                                    }
                                }}
                            />
                        </View>
                    )}

                <Text style={styles.label}>Paid by</Text>
                <View style={styles.chipGroup}>
                    {members.map((member) => {
                        const selected =
                            payerUsername === member.username;

                        return (
                            <Pressable
                                key={member.userId}
                                style={[
                                    styles.chip,
                                    selected &&
                                    styles.selectedChip,
                                ]}
                                onPress={() =>
                                    setPayerUsername(
                                        member.username
                                    )
                                }
                            >
                                <Text
                                    style={[
                                        styles.chipText,
                                        selected &&
                                        styles.selectedChipText,
                                    ]}
                                >
                                    {member.username}
                                </Text>
                            </Pressable>
                        );
                    })}
                </View>

                <Text style={styles.label}>Category</Text>
                <View style={styles.chipGroup}>
                    {categories.map((item) => {
                        const selected = category === item;

                        return (
                            <Pressable
                                key={item}
                                style={[
                                    styles.chip,
                                    selected &&
                                    styles.selectedChip,
                                ]}
                                onPress={() =>
                                    setCategory(item)
                                }
                            >
                                <Text
                                    style={[
                                        styles.chipText,
                                        selected &&
                                        styles.selectedChipText,
                                    ]}
                                >
                                    {formatOptionLabel(item)}
                                </Text>
                            </Pressable>
                        );
                    })}
                </View>

                <Text style={styles.label}>Split method</Text>
                <View style={styles.segmentedControl}>
                    {splitMethods.map((item) => {
                        const selected =
                            splitMethod === item;

                        const label =
                            item === "EQUAL"
                                ? "Equally"
                                : item === "PERCENTAGE"
                                    ? "Percent"
                                    : "Amount";

                        return (
                            <Pressable
                                key={item}
                                style={[
                                    styles.segment,
                                    selected &&
                                    styles.selectedSegment,
                                ]}
                                onPress={() =>
                                    setSplitMethod(item)
                                }
                            >
                                <Text
                                    style={[
                                        styles.segmentText,
                                        selected &&
                                        styles.selectedSegmentText,
                                    ]}
                                >
                                    {label}
                                </Text>
                            </Pressable>
                        );
                    })}
                </View>

                <View style={styles.splitHeader}>
                    <Text style={styles.splitHeaderTitle}>
                        Split between
                    </Text>

                    <Text style={styles.selectionCount}>
                        {participants.length} of {members.length} selected
                    </Text>
                </View>

                <View style={styles.participantList}>
                    {members.map((member, index) => {
                        const selected =
                            participants.includes(
                                member.username
                            );

                        return (
                            <View
                                key={member.userId}
                                style={[
                                    styles.participantRow,
                                    index === members.length - 1 &&
                                    styles.lastParticipantRow,
                                ]}
                            >
                                <Pressable
                                    style={
                                        styles.participantIdentity
                                    }
                                    onPress={() =>
                                        toggleParticipant(
                                            member.username
                                        )
                                    }
                                >
                                    <View
                                        style={[
                                            styles.checkbox,
                                            selected &&
                                            styles.checkedBox,
                                        ]}
                                    >
                                        {selected ? (
                                            <Text
                                                style={
                                                    styles.checkmark
                                                }
                                            >
                                                ✓
                                            </Text>
                                        ) : null}
                                    </View>

                                    <Text
                                        style={
                                            styles.participantName
                                        }
                                    >
                                        {member.username}
                                    </Text>
                                </Pressable>

                                {selected &&
                                    splitMethod === "EQUAL" ? (
                                    <Text
                                        style={
                                            styles.shareAmount
                                        }
                                    >
                                        {equalShare.toFixed(2)}{" "}
                                        {currency || "EUR"}
                                    </Text>
                                ) : null}

                                {selected &&
                                    splitMethod !== "EQUAL" ? (
                                    <TextInput
                                        style={
                                            styles.shareInput
                                        }
                                        placeholder={
                                            splitMethod ===
                                                "PERCENTAGE"
                                                ? "%"
                                                : currency ||
                                                "EUR"
                                        }
                                        placeholderTextColor={
                                            theme.colors.muted
                                        }
                                        keyboardType="decimal-pad"
                                        value={
                                            splitValues[
                                            member.username
                                            ] ?? ""
                                        }
                                        onChangeText={(text) =>
                                            setSplitValues(
                                                (current) => ({
                                                    ...current,
                                                    [member.username]:
                                                        text,
                                                })
                                            )
                                        }
                                    />
                                ) : null}
                            </View>
                        );
                    })}
                </View>

                {error ? (
                    <View style={styles.errorCard}>
                        <Text style={styles.error}>
                            {error}
                        </Text>
                    </View>
                ) : null}
            </ScrollView>

            <View style={styles.bottomAction}>
                <Pressable
                    disabled={isCreating}
                    style={({ pressed }) => [
                        styles.saveButton,
                        pressed &&
                        styles.saveButtonPressed,
                        isCreating &&
                        styles.disabledButton,
                    ]}
                    onPress={() => {
                        void saveExpense();
                    }}
                >
                    {isCreating ? (
                        <ActivityIndicator color="#FFFFFF" />
                    ) : (
                        <Text style={styles.saveButtonText}>
                            {isEditing
                                ? "Save changes"
                                : "Save expense"}
                        </Text>
                    )}
                </Pressable>
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.background,
    },
    scroll: {
        flex: 1,
    },
    content: {
        padding: theme.spacing.lg,
        paddingBottom: theme.spacing.xl,
    },
    center: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: theme.colors.background,
    },
    loadingText: {
        color: theme.colors.muted,
        marginTop: theme.spacing.md,
    },
    groupName: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.small,
        marginBottom: theme.spacing.lg,
    },
    label: {
        color: theme.colors.text,
        fontSize: theme.fontSize.small,
        fontWeight: "700",
        marginBottom: theme.spacing.sm,
        marginTop: theme.spacing.md,
    },
    input: {
        minHeight: 52,
        paddingHorizontal: theme.spacing.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surface,
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
    },
    dateButton: {
        minHeight: 52,
        justifyContent: "center",
        paddingHorizontal: theme.spacing.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surface,
    },
    dateButtonText: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
    },
    datePicker: {
        alignItems: "flex-start",
        minHeight: 44,
    },
    chipGroup: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: theme.spacing.sm,
    },
    chip: {
        minHeight: 40,
        justifyContent: "center",
        paddingHorizontal: theme.spacing.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.surface,
    },
    selectedChip: {
        borderColor: theme.colors.primary,
        backgroundColor: theme.colors.primary,
    },
    chipText: {
        color: theme.colors.text,
        fontWeight: "600",
    },
    selectedChipText: {
        color: "#FFFFFF",
    },
    segmentedControl: {
        flexDirection: "row",
        padding: 4,
        borderRadius: theme.radius.md,
        backgroundColor: "#E9EDF5",
    },
    segment: {
        flex: 1,
        minHeight: 40,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.sm,
    },
    selectedSegment: {
        backgroundColor: theme.colors.surface,
    },
    segmentText: {
        color: theme.colors.muted,
        fontWeight: "600",
    },
    selectedSegmentText: {
        color: theme.colors.text,
        fontWeight: "700",
    },
    participantList: {
        overflow: "hidden",
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.lg,
        backgroundColor: theme.colors.surface,
    },
    participantRow: {
        minHeight: 58,
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: theme.spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
    },
    participantIdentity: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
    },
    checkbox: {
        width: 22,
        height: 22,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: 4,
        marginRight: theme.spacing.md,
    },
    checkedBox: {
        borderColor: theme.colors.primary,
        backgroundColor: theme.colors.primary,
    },
    checkmark: {
        color: "#FFFFFF",
        fontSize: 14,
        fontWeight: "800",
    },
    participantName: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        fontWeight: "600",
    },
    shareAmount: {
        color: theme.colors.text,
        fontWeight: "700",
    },
    shareInput: {
        width: 90,
        minHeight: 40,
        paddingHorizontal: theme.spacing.sm,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.sm,
        backgroundColor: theme.colors.background,
        color: theme.colors.text,
        textAlign: "right",
    },
    errorCard: {
        padding: theme.spacing.md,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.dangerSoft,
        marginTop: theme.spacing.lg,
    },
    error: {
        color: theme.colors.danger,
    },
    bottomAction: {
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.sm,
        paddingBottom: theme.spacing.lg,
        backgroundColor: theme.colors.background,
    },
    saveButton: {
        minHeight: 52,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.primary,
    },
    saveButtonPressed: {
        backgroundColor: theme.colors.primaryPressed,
    },
    disabledButton: {
        opacity: 0.6,
    },
    saveButtonText: {
        color: "#FFFFFF",
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    amountInputContainer: {
        minHeight: 52,
        flexDirection: "row",
        alignItems: "center",
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surface,
    },
    amountInput: {
        flex: 1,
        minHeight: 52,
        paddingHorizontal: theme.spacing.md,
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
    },
    currencyText: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.small,
        fontWeight: "700",
        paddingHorizontal: theme.spacing.md,
    },
    splitHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: theme.spacing.lg,
        marginBottom: theme.spacing.sm,
    },
    splitHeaderTitle: {
        color: theme.colors.text,
        fontSize: theme.fontSize.small,
        fontWeight: "700",
    },
    selectionCount: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.caption,
    },
    lastParticipantRow: {
        borderBottomWidth: 0,
    },
});