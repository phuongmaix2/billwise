import { useCallback, useState } from "react";
import {
    ActivityIndicator,
    Button,
    FlatList,
    StyleSheet,
    Text,
    View,
    TextInput,
    Alert,
    Pressable,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
} from "react-native";
import { Stack, useLocalSearchParams, router, useFocusEffect } from "expo-router";
import { apiRequest } from "../../services/api";
import { theme } from "../../theme";
import { SafeAreaView } from "react-native-safe-area-context";

type ExpenseResponse = {
    id: number,
    groupId: number,
    creatorUsername: string,
    payerUsername: string,
    description: string,
    amount: number,
    currency: string,
    expenseDate: string,
    category: string,
    createdAt: string
};
type GroupMemberResponse = {
    userId: number;
    username: string;
    email: string;
    role: "OWNER" | "MEMBER";
    joinedAt: string;
};
type BalanceResponse = {
    userId: number;
    username: string;
    balance: number;
};

type SpendingReportItem = {
    label: string;
    total: number;
};

type GroupTab = "EXPENSES" | "SUMMARY";
type DebtSuggestion = {
    from: string;
    to: string;
    amount: number;
};
type UserResponse = {
    id: number;
    username: string;
    email: string;
};

function calculateDebts(
    balances: BalanceResponse[]
): DebtSuggestion[] {
    const creditors = balances
        .map((item) => ({
            username: item.username,
            amount: Number(item.balance),
        }))
        .filter((item) => item.amount > 0.005);

    const debtors = balances
        .map((item) => ({
            username: item.username,
            amount: -Number(item.balance),
        }))
        .filter((item) => item.amount > 0.005);

    const debts: DebtSuggestion[] = [];

    let debtorIndex = 0;
    let creditorIndex = 0;

    while (
        debtorIndex < debtors.length &&
        creditorIndex < creditors.length
    ) {
        const debtor = debtors[debtorIndex];
        const creditor = creditors[creditorIndex];

        const amount = Math.min(
            debtor.amount,
            creditor.amount
        );

        debts.push({
            from: debtor.username,
            to: creditor.username,
            amount,
        });

        debtor.amount -= amount;
        creditor.amount -= amount;

        if (debtor.amount <= 0.005) {
            debtorIndex += 1;
        }

        if (creditor.amount <= 0.005) {
            creditorIndex += 1;
        }
    }

    return debts;
}

export default function GroupDetailsScreen() {
    const { id, name, currency } = useLocalSearchParams<{
        id: string;
        name?: string;
        currency?: string;
    }>();

    const [expenses, setExpenses] = useState<ExpenseResponse[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");
    const [members, setMembers] = useState<GroupMemberResponse[]>([]);
    const [memberIdentifier, setMemberIdentifier] = useState("");
    const [memberError, setMemberError] = useState("");
    const [isAddingMember, setIsAddingMember] = useState(false);
    const [balances, setBalances] = useState<BalanceResponse[]>([]);
    const [spending, setSpending] = useState<SpendingReportItem[]>([]);
    const [activeTab, setActiveTab] =
        useState<GroupTab>("EXPENSES");
    const [currentUser, setCurrentUser] =
        useState<UserResponse | null>(null);
    const [removingMemberId, setRemovingMemberId] =
        useState<number | null>(null);
    const [removingExpenseId, setRemovingExpenseId] =
        useState<number | null>(null);
    const [isDeletingGroup, setIsDeletingGroup] =
        useState(false);
    const [settlingDebtKey, setSettlingDebtKey] =
        useState<string | null>(null);
    const [
        isMembersModalVisible,
        setIsMembersModalVisible,
    ] = useState(false);

    const loadGroupData = useCallback(async () => {
        if (!id) {
            setError("Group ID is missing.");
            setIsLoading(false);
            return;
        }

        setError("");
        setIsLoading(true);

        try {
            const [
                expenseData,
                memberData,
                balanceData,
                spendingData,
                userData,
            ] = await Promise.all([
                apiRequest<ExpenseResponse[]>(
                    `/api/v1/groups/${id}/expenses`
                ),
                apiRequest<GroupMemberResponse[]>(
                    `/api/v1/groups/${id}/members`
                ),
                apiRequest<BalanceResponse[]>(
                    `/api/v1/groups/${id}/balances`
                ),
                apiRequest<SpendingReportItem[]>(
                    `/api/v1/groups/${id}/reports/spending`
                ),
                apiRequest<UserResponse>(
                    "/api/v1/auth/me"
                ),
            ]);

            setExpenses(expenseData);
            setMembers(memberData);
            setBalances(balanceData);
            setSpending(spendingData);
            setCurrentUser(userData);

        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "Could not load group data."
            );
        } finally {
            setIsLoading(false);
        }
    }, [id]);

    const addMember = async () => {
        const value = memberIdentifier.trim();

        if (!value) {
            setMemberError("Enter a username or email.");
            return;
        }

        if (!id) {
            setMemberError("Group ID is missing.");
            return;
        }

        setMemberError("");
        setIsAddingMember(true);

        try {
            const newMember = await apiRequest<GroupMemberResponse>(
                `/api/v1/groups/${id}/members`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        usernameOrEmail: value,
                    }),
                }
            );

            setMembers((currentMembers) => [
                ...currentMembers,
                newMember,
            ]);

            setMemberIdentifier("");
        } catch (error) {
            setMemberError(
                error instanceof Error
                    ? error.message
                    : "Could not add member."
            );
        } finally {
            setIsAddingMember(false);
        }
    };

    const removeMember = async (
        member: GroupMemberResponse
    ) => {
        if (!id) {
            Alert.alert("Error", "Group ID is missing.");
            return;
        }

        setRemovingMemberId(member.userId);

        try {
            await apiRequest<void>(
                `/api/v1/groups/${id}/members/${member.userId}`,
                {
                    method: "DELETE",
                }
            );

            setMembers((currentMembers) =>
                currentMembers.filter(
                    (item) => item.userId !== member.userId
                )
            );

            setBalances((currentBalances) =>
                currentBalances.filter(
                    (item) => item.userId !== member.userId
                )
            );
        } catch (error) {
            Alert.alert(
                "Could not remove member",
                error instanceof Error
                    ? error.message
                    : "Please try again."
            );
        } finally {
            setRemovingMemberId(null);
        }
    };

    const confirmRemoveMember = (
        member: GroupMemberResponse
    ) => {
        Alert.alert(
            "Remove member",
            `Remove ${member.username} from this group?`,
            [
                {
                    text: "Cancel",
                    style: "cancel",
                },
                {
                    text: "Remove",
                    style: "destructive",
                    onPress: () => {
                        void removeMember(member);
                    },
                },
            ]
        );
    };

    const deleteExpense = async (
        expense: ExpenseResponse
    ) => {
        if (!id) {
            Alert.alert("Error", "Group ID is missing.");
            return;
        }

        setRemovingExpenseId(expense.id);

        try {
            await apiRequest<void>(
                `/api/v1/groups/${id}/expenses/${expense.id}`,
                {
                    method: "DELETE",
                }
            );

            await loadGroupData();
        } catch (error) {
            Alert.alert(
                "Could not delete expense",
                error instanceof Error
                    ? error.message
                    : "Please try again."
            );
        } finally {
            setRemovingExpenseId(null);
        }
    };

    const confirmDeleteExpense = (
        expense: ExpenseResponse
    ) => {
        Alert.alert(
            "Delete expense",
            `Delete ${expense.description}? This action cannot be undone.`,
            [
                {
                    text: "Cancel",
                    style: "cancel",
                },
                {
                    text: "Delete",
                    style: "destructive",
                    onPress: () => {
                        void deleteExpense(expense);
                    },
                },
            ]
        );
    };

    const deleteGroup = async () => {
        if (!id) {
            Alert.alert("Error", "Group ID is missing.");
            return;
        }

        setIsDeletingGroup(true);

        try {
            await apiRequest<void>(
                `/api/v1/groups/${id}`,
                {
                    method: "DELETE",
                }
            );

            router.replace("/groups");
        } catch (error) {
            Alert.alert(
                "Could not delete group",
                error instanceof Error
                    ? error.message
                    : "Please try again."
            );
        } finally {
            setIsDeletingGroup(false);
        }
    };

    const confirmDeleteGroup = () => {
        Alert.alert(
            "Delete group",
            "This will permanently delete the group and all of its expenses. This action cannot be undone.",
            [
                {
                    text: "Cancel",
                    style: "cancel",
                },
                {
                    text: "Delete",
                    style: "destructive",
                    onPress: () => {
                        void deleteGroup();
                    },
                },
            ]
        );
    };

    const settleDebt = async (debt: DebtSuggestion) => {
        if (!id) {
            return;
        }

        const debtKey = `${debt.from}-${debt.to}`;
        setSettlingDebtKey(debtKey);

        try {
            await apiRequest(
                `/api/v1/groups/${id}/settlements`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        payerUsername: debt.from,
                        payeeUsername: debt.to,
                        amount: Number(
                            debt.amount.toFixed(2)
                        ),
                    }),
                }
            );

            await loadGroupData();
        } catch (caughtError) {
            Alert.alert(
                "Could not settle debt",
                caughtError instanceof Error
                    ? caughtError.message
                    : "Please try again."
            );
        } finally {
            setSettlingDebtKey(null);
        }
    };

    const confirmSettleDebt = (
        debt: DebtSuggestion
    ) => {
        Alert.alert(
            "Mark as settled?",
            `${debt.from} paid ${debt.to} ${debt.amount.toFixed(2)} ${currency || "EUR"}.`,
            [
                {
                    text: "Cancel",
                    style: "cancel",
                },
                {
                    text: "Mark as settled",
                    onPress: () => {
                        void settleDebt(debt);
                    },
                },
            ]
        );
    };

    useFocusEffect(
        useCallback(() => {
            void loadGroupData();
        }, [loadGroupData])
    );

    const totalExpenses = expenses.reduce(
        (total, expense) => total + Number(expense.amount),
        0
    );
    const debtSuggestions = calculateDebts(balances);
    const isCurrentUserOwner = members.some(
        (member) =>
            member.userId === currentUser?.id &&
            member.role === "OWNER"
    );

    if (isLoading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color="#2563eb" />
                <Text style={styles.loadingText}>Loading group...</Text>
            </View>
        );
    }

    if (error) {
        return (
            <View style={styles.center}>
                <Text style={styles.error}>{error}</Text>
                <Button title="Try Again" onPress={loadGroupData} />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <Stack.Screen
                options={{
                    title: name || "Group",
                    headerBackTitle: "Groups",
                    headerShadowVisible: false,
                    headerStyle: {
                        backgroundColor: theme.colors.background,
                    },
                    headerRight: () => (
                        <Pressable
                            style={styles.headerMembersButton}
                            onPress={() =>
                                setIsMembersModalVisible(true)
                            }
                        >
                            <Text
                                style={
                                    styles.headerMembersButtonText
                                }
                            >
                                {isCurrentUserOwner
                                    ? "Add friend"
                                    : "Members"}
                            </Text>
                        </Pressable>
                    ),
                }}
            />
            <FlatList
                data={activeTab === "EXPENSES" ? expenses : []}
                contentInsetAdjustmentBehavior="automatic"
                contentContainerStyle={styles.list}
                keyExtractor={(item) => item.id.toString()}
                keyboardShouldPersistTaps="handled"
                style={styles.listContainer}
                ListHeaderComponent={
                    <View>
                        <View style={styles.tabs}>
                            <Pressable
                                style={[
                                    styles.tab,
                                    activeTab === "EXPENSES" &&
                                    styles.activeTab,
                                ]}
                                onPress={() =>
                                    setActiveTab("EXPENSES")
                                }
                            >
                                <Text
                                    style={[
                                        styles.tabText,
                                        activeTab === "EXPENSES" &&
                                        styles.activeTabText,
                                    ]}
                                >
                                    Expenses
                                </Text>
                            </Pressable>

                            <Pressable
                                style={[
                                    styles.tab,
                                    activeTab === "SUMMARY" &&
                                    styles.activeTab,
                                ]}
                                onPress={() =>
                                    setActiveTab("SUMMARY")
                                }
                            >
                                <Text
                                    style={[
                                        styles.tabText,
                                        activeTab === "SUMMARY" &&
                                        styles.activeTabText,
                                    ]}
                                >
                                    Summary
                                </Text>
                            </Pressable>
                        </View>

                        {activeTab === "EXPENSES" ? (
                            <>
                                <Text style={styles.sectionTitle}>Expenses</Text>
                            </>
                        ) : (
                            <>
                                <Text style={styles.sectionTitle}>
                                    Member Balances
                                </Text>

                                {balances.map((balance) => {
                                    const value = Number(balance.balance);

                                    return (
                                        <View
                                            key={balance.userId}
                                            style={styles.summaryCard}
                                        >
                                            <Text style={styles.summaryName}>
                                                {balance.username}
                                            </Text>

                                            <Text
                                                style={[
                                                    styles.balance,
                                                    value < 0
                                                        ? styles.negative
                                                        : styles.positive,
                                                ]}
                                            >
                                                {value > 0 ? "+" : ""}
                                                {value.toFixed(2)} {currency || "EUR"}
                                            </Text>
                                        </View>
                                    );
                                })}

                                <Text style={styles.sectionTitle}>
                                    Who Owes Whom
                                </Text>

                                {debtSuggestions.length === 0 ? (
                                    <View style={styles.settledCard}>
                                        <View style={styles.settledIcon}>
                                            <Text style={styles.settledIconText}>✓</Text>
                                        </View>

                                        <View style={styles.settledContent}>
                                            <Text style={styles.settledTitle}>
                                                All settled up
                                            </Text>
                                            <Text style={styles.settledSubtitle}>
                                                No one owes anything right now.
                                            </Text>
                                        </View>
                                    </View>
                                ) : (
                                    debtSuggestions.map((debt, index) => (
                                        <View
                                            key={`${debt.from}-${debt.to}-${index}`}
                                            style={styles.debtCard}
                                        >
                                            <Text>
                                                <Text style={styles.debtName}>
                                                    {debt.from}
                                                </Text>
                                                {" owes "}
                                                <Text style={styles.debtName}>
                                                    {debt.to}
                                                </Text>
                                            </Text>

                                            <Text style={styles.debtAmount}>
                                                {debt.amount.toFixed(2)}{" "}
                                                {currency || "EUR"}
                                            </Text>
                                            {(
                                                isCurrentUserOwner ||
                                                debt.from === currentUser?.username ||
                                                debt.to === currentUser?.username
                                            ) && (
                                                    <View style={styles.settleButton}>
                                                        {settlingDebtKey ===
                                                            `${debt.from}-${debt.to}` ? (
                                                            <ActivityIndicator
                                                                size="small"
                                                                color="#2563eb"
                                                            />
                                                        ) : (
                                                            <Button
                                                                title="Mark as settled"
                                                                disabled={settlingDebtKey !== null}
                                                                onPress={() =>
                                                                    confirmSettleDebt(debt)
                                                                }
                                                            />
                                                        )}
                                                    </View>
                                                )}
                                        </View>
                                    ))
                                )}

                                <Text style={styles.sectionTitle}>
                                    Spending by Category
                                </Text>

                                {spending.length === 0 ? (
                                    <Text style={styles.empty}>
                                        No spending data yet.
                                    </Text>
                                ) : (
                                    spending.map((item) => (
                                        <View
                                            key={item.label}
                                            style={styles.summaryCard}
                                        >
                                            <Text style={styles.summaryName}>
                                                {item.label}
                                            </Text>

                                            <Text>
                                                {Number(item.total).toFixed(2)}{" "}
                                                {currency || "EUR"}
                                            </Text>
                                        </View>
                                    ))
                                )}

                                <View style={styles.totalCard}>
                                    <Text style={styles.totalText}>
                                        Total Expenses
                                    </Text>
                                    <Text style={styles.totalText}>
                                        {totalExpenses.toFixed(2)}{" "}
                                        {currency || "EUR"}
                                    </Text>
                                </View>
                            </>
                        )}
                    </View>
                }
                ListEmptyComponent={
                    activeTab === "EXPENSES" ? (
                        <Text style={styles.empty}>
                            This group has no expenses yet.
                        </Text>
                    ) : undefined
                }
                ListFooterComponent={
                    isCurrentUserOwner ? (
                        <View style={styles.deleteGroupSection}>
                            {isDeletingGroup ? (
                                <ActivityIndicator
                                    color="#dc2626"
                                />
                            ) : (
                                <Button
                                    title="Delete Group"
                                    color="#dc2626"
                                    onPress={confirmDeleteGroup}
                                />
                            )}
                        </View>
                    ) : undefined
                }
                renderItem={({ item }) => (
                    <View style={styles.card}>
                        <Pressable
                            onPress={() =>
                                router.push({
                                    pathname:
                                        "/groups/[id]/expenses/[expenseId]",
                                    params: {
                                        id,
                                        expenseId: String(item.id),
                                    },
                                })
                            }
                        >
                            <View style={styles.expenseSummary}>
                                <View style={styles.expenseSummaryText}>
                                    <Text
                                        style={styles.expenseName}
                                        numberOfLines={1}
                                    >
                                        {item.description}
                                    </Text>

                                    <Text
                                        style={styles.expenseMeta}
                                        numberOfLines={1}
                                    >
                                        Paid by {item.payerUsername} · {item.category}
                                    </Text>
                                </View>

                                <Text style={styles.amount}>
                                    {item.amount.toFixed(2)} {item.currency}
                                </Text>
                            </View>
                        </Pressable>

                        {isCurrentUserOwner ||
                            item.creatorUsername === currentUser?.username ? (
                            <View style={styles.expenseActions}>
                                {removingExpenseId === item.id ? (
                                    <ActivityIndicator
                                        size="small"
                                        color="#dc2626"
                                    />
                                ) : (
                                    <Button
                                        title="Delete"
                                        color="#dc2626"
                                        disabled={removingExpenseId !== null}
                                        onPress={() =>
                                            confirmDeleteExpense(item)
                                        }
                                    />
                                )}
                            </View>
                        ) : null}
                    </View>
                )}
            />
            {activeTab === "EXPENSES" && (
                <View style={styles.bottomAction}>
                    <Pressable
                        style={({ pressed }) => [
                            styles.addExpenseButton,
                            pressed &&
                            styles.addExpenseButtonPressed,
                        ]}
                        onPress={() =>
                            router.push({
                                pathname: "/groups/addExpense",
                                params: {
                                    id,
                                    name: name || "",
                                    currency: currency || "EUR",
                                },
                            })
                        }
                    >
                        <Text style={styles.addExpenseButtonText}>
                            + Add expense
                        </Text>
                    </Pressable>
                </View>
            )}
            <Modal
                visible={isMembersModalVisible}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() =>
                    setIsMembersModalVisible(false)
                }
            >
                <SafeAreaView style={styles.membersModal}>
                    <KeyboardAvoidingView
                        style={styles.membersModal}
                        behavior={
                            Platform.OS === "ios"
                                ? "padding"
                                : undefined
                        }
                    >
                        <View style={styles.modalHeader}>
                            <Pressable
                                style={styles.modalCloseButton}
                                onPress={() =>
                                    setIsMembersModalVisible(false)
                                }
                            >
                                <Text style={styles.modalCloseText}>
                                    ×
                                </Text>
                            </Pressable>

                            <Text style={styles.modalTitle}>
                                Group members
                            </Text>

                            <View style={styles.modalPlaceholder} />
                        </View>

                        <ScrollView
                            contentContainerStyle={
                                styles.membersModalContent
                            }
                            keyboardShouldPersistTaps="handled"
                        >
                            {isCurrentUserOwner ? (
                                <View style={styles.memberForm}>
                                    <Text style={styles.label}>
                                        Add a member
                                    </Text>

                                    <TextInput
                                        style={styles.input}
                                        placeholder="Username or email"
                                        placeholderTextColor={
                                            theme.colors.muted
                                        }
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        value={memberIdentifier}
                                        onChangeText={
                                            setMemberIdentifier
                                        }
                                    />

                                    {memberError ? (
                                        <Text
                                            style={
                                                styles.memberError
                                            }
                                        >
                                            {memberError}
                                        </Text>
                                    ) : null}

                                    {isAddingMember ? (
                                        <ActivityIndicator
                                            color={
                                                theme.colors.primary
                                            }
                                        />
                                    ) : (
                                        <Pressable
                                            style={
                                                styles.modalPrimaryButton
                                            }
                                            onPress={() => {
                                                void addMember();
                                            }}
                                        >
                                            <Text
                                                style={
                                                    styles.modalPrimaryButtonText
                                                }
                                            >
                                                Add member
                                            </Text>
                                        </Pressable>
                                    )}
                                </View>
                            ) : null}

                            {members.map((member) => (
                                <View
                                    key={member.userId}
                                    style={styles.member}
                                >
                                    <View style={styles.memberInfo}>
                                        <Text style={styles.memberName}>
                                            {member.username}
                                        </Text>
                                        <Text style={styles.memberEmail}>
                                            {member.email}
                                        </Text>
                                    </View>

                                    <View style={styles.memberActions}>
                                        <Text style={styles.role}>
                                            {member.role}
                                        </Text>

                                        {isCurrentUserOwner &&
                                            member.role !== "OWNER" ? (
                                            removingMemberId ===
                                                member.userId ? (
                                                <ActivityIndicator
                                                    size="small"
                                                    color={
                                                        theme.colors.danger
                                                    }
                                                />
                                            ) : (
                                                <Button
                                                    title="Remove"
                                                    color={
                                                        theme.colors.danger
                                                    }
                                                    onPress={() =>
                                                        confirmRemoveMember(
                                                            member
                                                        )
                                                    }
                                                />
                                            )
                                        ) : null}
                                    </View>
                                </View>
                            ))}
                        </ScrollView>
                    </KeyboardAvoidingView>
                </SafeAreaView>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.background,
    },
    center: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        backgroundColor: "#fff",
    },
    list: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 24,
    },
    loadingText: {
        marginTop: 12,
    },
    error: {
        color: "red",
        textAlign: "center",
        marginBottom: 12,
    },
    empty: {
        textAlign: "center",
        color: "#666",
        marginTop: 30,
    },
    card: {
        padding: theme.spacing.lg,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.lg,
        marginBottom: theme.spacing.md,
    },
    expenseName: {
        fontSize: 18,
        fontWeight: "bold",
    },
    amount: {
        fontSize: 16,
        fontWeight: "700",
        color: "#111827",
    },
    expenseActions: {
        alignItems: "flex-end",
        marginTop: 10,
    },
    sectionTitle: {
        fontSize: 20,
        fontWeight: "bold",
        marginTop: 8,
        marginBottom: 12,
    },
    member: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        padding: 14,
        backgroundColor: "#eef4ff",
        borderRadius: 10,
        marginBottom: 10,
    },
    memberName: {
        fontSize: 16,
        fontWeight: "bold",
    },
    role: {
        color: "#2563eb",
        fontWeight: "bold",
    },
    memberEmail: {
        fontSize: 14,
        color: "#666",
        marginTop: 2,
    },
    memberForm: {
        padding: 14,
        backgroundColor: "#f2f2f2",
        borderRadius: 10,
        marginBottom: 16,
    },
    input: {
        borderWidth: 1,
        borderColor: "#ccc",
        borderRadius: 8,
        padding: 12,
        backgroundColor: "#fff",
        marginBottom: 10,
    },
    memberError: {
        color: "red",
        marginBottom: 10,
    },
    tabs: {
        flexDirection: "row",
        padding: 4,
        borderRadius: theme.radius.md,
        backgroundColor: "#E9EDF5",
        marginBottom: theme.spacing.lg,
    },
    tab: {
        flex: 1,
        minHeight: 40,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.sm,
    },
    activeTab: {
        backgroundColor: theme.colors.surface,
    },
    tabText: {
        color: theme.colors.muted,
        fontWeight: "600",
    },
    activeTabText: {
        color: theme.colors.text,
        fontWeight: "700",
    },
    summaryCard: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        padding: 14,
        backgroundColor: "#f2f2f2",
        borderRadius: 10,
        marginBottom: 10,
    },
    summaryName: {
        fontSize: 16,
        fontWeight: "bold",
    },
    balance: {
        fontWeight: "bold",
    },
    positive: {
        color: "green",
    },
    negative: {
        color: "red",
    },
    totalCard: {
        flexDirection: "row",
        justifyContent: "space-between",
        padding: 16,
        backgroundColor: "#dbeafe",
        borderRadius: 10,
        marginTop: 12,
    },
    totalText: {
        fontSize: 17,
        fontWeight: "bold",
    },
    debtCard: {
        padding: 14,
        backgroundColor: "#fff7ed",
        borderRadius: 10,
        marginBottom: 10,
    },
    debtName: {
        fontWeight: "bold",
    },
    debtAmount: {
        color: "#ea580c",
        fontWeight: "bold",
        marginTop: 6,
    },
    memberActions: {
        alignItems: "flex-end",
        gap: 6,
    },
    deleteGroupSection: {
        marginTop: 24,
        paddingTop: 20,
        borderTopWidth: 1,
        borderTopColor: "#ddd",
    },
    expenseSummary: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },
    expenseSummaryText: {
        flex: 1,
    },
    expenseMeta: {
        color: "#6b7280",
        marginTop: 3,
    },
    settleButton: {
        marginTop: 10,
    },
    listContainer: {
        flex: 1,
    },
    bottomAction: {
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.sm,
        paddingBottom: theme.spacing.lg,
        backgroundColor: theme.colors.background,
    },
    addExpenseButton: {
        minHeight: 52,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.primary,
    },
    addExpenseButtonPressed: {
        backgroundColor: theme.colors.primaryPressed,
    },
    addExpenseButtonText: {
        color: "#FFFFFF",
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    settledCard: {
        flexDirection: "row",
        alignItems: "center",
        padding: theme.spacing.lg,
        borderRadius: theme.radius.lg,
        backgroundColor: theme.colors.successSoft,
        marginBottom: theme.spacing.lg,
    },
    settledIcon: {
        width: 36,
        height: 36,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.success,
        marginRight: theme.spacing.md,
    },
    settledIconText: {
        color: "#FFFFFF",
        fontSize: 20,
        fontWeight: "800",
    },
    settledContent: {
        flex: 1,
    },
    settledTitle: {
        color: theme.colors.success,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    settledSubtitle: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.small,
        marginTop: theme.spacing.xs,
    },
    headerMembersButton: {
        paddingHorizontal: theme.spacing.xs,
        paddingVertical: theme.spacing.xs,
    },
    headerMembersButtonText: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        fontWeight: "600",
    },
    membersModal: {
        flex: 1,
        backgroundColor: theme.colors.background,
    },
    modalHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        padding: theme.spacing.lg,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
    },
    modalCloseButton: {
        width: 40,
        height: 40,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surface,
    },
    modalCloseText: {
        color: theme.colors.text,
        fontSize: 26,
    },
    modalTitle: {
        color: theme.colors.text,
        fontSize: theme.fontSize.heading,
        fontWeight: "800",
    },
    modalPlaceholder: {
        width: 40,
    },
    membersModalContent: {
        padding: theme.spacing.lg,
    },
    label: {
        color: theme.colors.text,
        fontSize: theme.fontSize.small,
        fontWeight: "600",
        marginBottom: theme.spacing.sm,
    },
    modalPrimaryButton: {
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.primary,
    },
    modalPrimaryButtonText: {
        color: "#FFFFFF",
        fontWeight: "700",
    },
    memberInfo: {
        flex: 1,
        marginRight: theme.spacing.md,
    },
});


