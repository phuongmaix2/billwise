import { useCallback, useState } from "react";
import {
    ActivityIndicator,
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
import * as Haptics from "expo-haptics";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { exportGroupReport } from "../../features/group-report/groupReport";
import { GroupReceipts } from "../../features/receipts/GroupReceipts";
import { PaymentReminderButton } from "../../features/calendar-reminder/PaymentReminderButton";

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

type GroupTab = "EXPENSES" | "SUMMARY" | "RECEIPTS";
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
    const [isDeletingGroup, setIsDeletingGroup] =
        useState(false);
    const [settlingDebtKey, setSettlingDebtKey] =
        useState<string | null>(null);
    const [isExportingReport, setIsExportingReport] =
        useState(false);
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
            await Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success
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

    const exportReport = async () => {
        if (isExportingReport) {
            return;
        }

        setIsExportingReport(true);

        try {
            await exportGroupReport({
                groupName: name || "Group",
                currency: currency || "EUR",
                memberNames: members.map((member) => member.username),
                expenses,
                balances,
                debts: calculateDebts(balances),
                spending,
                generatedBy: currentUser?.username,
            });
        } catch (caughtError) {
            Alert.alert(
                "Could not export report",
                caughtError instanceof Error
                    ? caughtError.message
                    : "Please try again."
            );
        } finally {
            setIsExportingReport(false);
        }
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
    const sortedSpending = [...spending].sort(
        (first, second) =>
            Number(second.total) - Number(first.total)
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
                <ActivityIndicator size="large" color={theme.colors.primary} />
                <Text style={styles.loadingText}>Loading group...</Text>
            </View>
        );
    }

    if (error) {
        return (
            <View style={styles.center}>
                <Text style={styles.error}>{error}</Text>
                <Pressable
                    style={({ pressed }) => [
                        styles.retryButton,
                        pressed && styles.retryButtonPressed,
                    ]}
                    onPress={() => {
                        void loadGroupData();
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

                            <Pressable
                                style={[
                                    styles.tab,
                                    activeTab === "RECEIPTS" &&
                                    styles.activeTab,
                                ]}
                                onPress={() =>
                                    setActiveTab("RECEIPTS")
                                }
                            >
                                <Text
                                    style={[
                                        styles.tabText,
                                        activeTab === "RECEIPTS" &&
                                        styles.activeTabText,
                                    ]}
                                >
                                    Receipts
                                </Text>
                            </Pressable>
                        </View>

                        {activeTab === "EXPENSES" ? (
                            <>
                                <Text style={styles.sectionTitle}>Expenses</Text>
                            </>
                        ) : activeTab === "RECEIPTS" ? (
                            <GroupReceipts groupId={id} />
                        ) : (
                            <>
                                <Pressable
                                    accessibilityRole="button"
                                    disabled={isExportingReport}
                                    onPress={() => {
                                        void exportReport();
                                    }}
                                    style={({ pressed }) => [
                                        styles.exportButton,
                                        pressed &&
                                        styles.exportButtonPressed,
                                        isExportingReport &&
                                        styles.settleButtonDisabled,
                                    ]}
                                >
                                    {isExportingReport ? (
                                        <ActivityIndicator
                                            size="small"
                                            color={theme.colors.primary}
                                        />
                                    ) : (
                                        <>
                                            <MaterialCommunityIcons
                                                name="file-pdf-box"
                                                size={22}
                                                color={theme.colors.primary}
                                            />
                                            <Text style={styles.exportButtonText}>
                                                Export & share PDF report
                                            </Text>
                                        </>
                                    )}
                                </Pressable>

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
                                            <View>
                                                <Text style={styles.summaryName}>
                                                    {balance.username}
                                                </Text>

                                                <Text style={styles.balanceStatus}>
                                                    {value > 0
                                                        ? "Gets back"
                                                        : value < 0
                                                            ? "Owes"
                                                            : "Settled"}
                                                </Text>
                                            </View>

                                            <Text
                                                style={[
                                                    styles.balance,
                                                    value > 0
                                                        ? styles.positive
                                                        : value < 0
                                                            ? styles.negative
                                                            : styles.neutral,
                                                ]}
                                            >
                                                {value > 0 ? "+" : ""}
                                                {value.toFixed(2)}{" "}
                                                {currency || "EUR"}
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
                                    debtSuggestions.map((debt, index) => {
                                        const debtKey = `${debt.from}-${debt.to}`;
                                        const isSettling =
                                            settlingDebtKey === debtKey;

                                        const canSettle =
                                            isCurrentUserOwner ||
                                            debt.from === currentUser?.username ||
                                            debt.to === currentUser?.username;

                                        return (
                                            <View
                                                key={`${debtKey}-${index}`}
                                                style={styles.debtCard}
                                            >
                                                <View style={styles.debtHeader}>
                                                    <Text style={styles.debtRoute}>
                                                        <Text style={styles.debtName}>
                                                            {debt.from}
                                                        </Text>
                                                        {"  →  "}
                                                        <Text style={styles.debtName}>
                                                            {debt.to}
                                                        </Text>
                                                    </Text>

                                                    <Text style={styles.debtAmount}>
                                                        {debt.amount.toFixed(2)}{" "}
                                                        {currency || "EUR"}
                                                    </Text>
                                                </View>

                                                <Text style={styles.debtCaption}>
                                                    Payment needed to settle this balance
                                                </Text>

                                                {canSettle ? (
                                                    <Pressable
                                                        disabled={settlingDebtKey !== null}
                                                        style={({ pressed }) => [
                                                            styles.settleButton,
                                                            pressed &&
                                                            styles.settleButtonPressed,
                                                            settlingDebtKey !== null &&
                                                            styles.settleButtonDisabled,
                                                        ]}
                                                        onPress={() =>
                                                            confirmSettleDebt(debt)
                                                        }
                                                    >
                                                        {isSettling ? (
                                                            <ActivityIndicator
                                                                size="small"
                                                                color="#FFFFFF"
                                                            />
                                                        ) : (
                                                            <Text
                                                                style={
                                                                    styles.settleButtonText
                                                                }
                                                            >
                                                                Mark as settled
                                                            </Text>
                                                        )}
                                                    </Pressable>
                                                ) : null}

                                                {debt.from === currentUser?.username ||
                                                debt.to === currentUser?.username ? (
                                                    <PaymentReminderButton
                                                        debt={debt}
                                                        currency={currency || "EUR"}
                                                        groupName={name || "Group"}
                                                        currentUsername={currentUser?.username}
                                                    />
                                                ) : null}
                                            </View>
                                        );
                                    })
                                )}

                                <Text style={styles.sectionTitle}>
                                    Spending by Category
                                </Text>

                                {spending.length === 0 ? (
                                    <Text style={styles.empty}>
                                        No spending data yet.
                                    </Text>
                                ) : (
                                    <View style={styles.spendingCard}>
                                        {sortedSpending.map((item) => {
                                            const itemTotal = Number(item.total);

                                            const percentage =
                                                totalExpenses > 0
                                                    ? Math.min(
                                                        (itemTotal / totalExpenses) * 100,
                                                        100
                                                    )
                                                    : 0;

                                            const barWidth =
                                                `${percentage}%` as `${number}%`;

                                            return (
                                                <View key={item.label}>
                                                    <View style={styles.spendingHeader}>
                                                        <Text style={styles.spendingCategory}>
                                                            {item.label.charAt(0) + item.label.slice(1).toLowerCase()}
                                                        </Text>

                                                        <Text style={styles.spendingAmount}>
                                                            {itemTotal.toFixed(2)}{" "}
                                                            {currency || "EUR"}
                                                        </Text>
                                                    </View>

                                                    <View style={styles.spendingTrack}>
                                                        <View
                                                            style={[
                                                                styles.spendingFill,
                                                                { width: barWidth },
                                                            ]}
                                                        />
                                                    </View>
                                                </View>
                                            );
                                        })}
                                    </View>
                                )}

                                <View style={styles.totalCard}>
                                    <Text style={styles.totalLabel}>
                                        Total expenses
                                    </Text>

                                    <Text style={styles.totalAmount}>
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
                renderItem={({ item }) => (
                    <Pressable
                        style={({ pressed }) => [
                            styles.card,
                            pressed && styles.cardPressed,
                        ]}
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
                                    Paid by {item.payerUsername} ·{" "}
                                    {item.category.charAt(0) +
                                        item.category
                                            .slice(1)
                                            .toLowerCase()}
                                </Text>
                            </View>

                            <View style={styles.expenseRight}>
                                <Text
                                    style={styles.amount}
                                    numberOfLines={1}
                                >
                                    {Number(item.amount).toFixed(2)}{" "}
                                    {item.currency}
                                </Text>
                                <Text style={styles.chevron}>›</Text>
                            </View>
                        </View>
                    </Pressable>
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
                onRequestClose={() => setIsMembersModalVisible(false)}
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
                                onPress={() => setIsMembersModalVisible(false)}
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
                            contentContainerStyle={styles.membersModalContent}
                            keyboardShouldPersistTaps="handled"
                        >
                            {isCurrentUserOwner ? (
                                <View style={styles.memberForm}>
                                    <Text style={styles.label}>
                                        Add a member
                                    </Text>

                                    <Text style={styles.formHelper}>
                                        Invite someone using their username or email.
                                    </Text>

                                    <TextInput
                                        style={styles.input}
                                        placeholder="Username or email"
                                        placeholderTextColor={theme.colors.muted}
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        value={memberIdentifier}
                                        onChangeText={setMemberIdentifier}
                                    />

                                    {memberError ? (
                                        <Text style={styles.memberError}>
                                            {memberError}
                                        </Text>
                                    ) : null}

                                    {isAddingMember ? (
                                        <ActivityIndicator color={theme.colors.primary} />
                                    ) : (
                                        <Pressable
                                            style={styles.modalPrimaryButton}
                                            onPress={() => { void addMember(); }}
                                        >
                                            <Text style={styles.modalPrimaryButtonText}>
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
                                        <View style={styles.roleBadge}>
                                            <Text style={styles.role}>
                                                {member.role === "OWNER"
                                                    ? "Owner"
                                                    : "Member"}
                                            </Text>
                                        </View>

                                        {isCurrentUserOwner &&
                                            member.role !== "OWNER" ? (
                                            <Pressable
                                                disabled={removingMemberId !== null}
                                                style={({ pressed }) => [
                                                    styles.removeMemberButton,
                                                    pressed &&
                                                    styles.removeMemberButtonPressed,
                                                    removingMemberId !== null &&
                                                    styles.removeMemberButtonDisabled,
                                                ]}
                                                onPress={() => confirmRemoveMember(member)}
                                            >
                                                {removingMemberId === member.userId ? (
                                                    <ActivityIndicator
                                                        size="small"
                                                        color={theme.colors.danger}
                                                    />
                                                ) : (
                                                    <Text style={styles.removeMemberButtonText}>
                                                        Remove
                                                    </Text>
                                                )}
                                            </Pressable>
                                        ) : null}
                                    </View>
                                </View>
                            ))}
                            {isCurrentUserOwner ? (
                                <View style={styles.deleteGroupSection}>
                                    <Text style={styles.deleteGroupTitle}>
                                        Delete group
                                    </Text>

                                    <Text style={styles.deleteGroupHelp}>
                                        Permanently delete this group, its expenses,
                                        and settlement history.
                                    </Text>

                                    <Pressable
                                        disabled={isDeletingGroup}
                                        style={({ pressed }) => [
                                            styles.deleteGroupButton,
                                            pressed &&
                                            styles.deleteGroupButtonPressed,
                                            isDeletingGroup &&
                                            styles.deleteGroupButtonDisabled,
                                        ]}
                                        onPress={confirmDeleteGroup}
                                    >
                                        {isDeletingGroup ? (
                                            <ActivityIndicator color={theme.colors.danger} />
                                        ) : (
                                            <Text style={styles.deleteGroupButtonText}>
                                                Delete group
                                            </Text>
                                        )}
                                    </Pressable>
                                </View>
                            ) : null}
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
        backgroundColor: theme.colors.background,
    },
    list: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 24,
    },
    loadingText: {
        color: theme.colors.muted,
        marginTop: theme.spacing.md,
    },
    error: {
        color: theme.colors.danger,
        textAlign: "center",
        marginBottom: theme.spacing.md,
    },
    retryButton: {
        minHeight: 46,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: theme.spacing.xl,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.primary,
    },
    retryButtonPressed: {
        backgroundColor: theme.colors.primaryPressed,
    },
    retryButtonText: {
        color: "#FFFFFF",
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    empty: {
        color: theme.colors.muted,
        textAlign: "center",
        marginTop: theme.spacing.xl,
    },
    sectionTitle: {
        fontSize: 20,
        fontWeight: "bold",
        marginTop: 8,
        marginBottom: 12,
    },
    member: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        padding: theme.spacing.lg,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.lg,
        marginBottom: theme.spacing.sm,
    },
    memberActions: {
        alignItems: "flex-end",
        gap: theme.spacing.sm,
    },
    roleBadge: {
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs,
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.primarySoft,
    },
    role: {
        color: theme.colors.primary,
        fontSize: theme.fontSize.caption,
        fontWeight: "700",
    },
    removeMemberButton: {
        minHeight: 36,
        justifyContent: "center",
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.radius.sm,
        backgroundColor: theme.colors.dangerSoft,
    },
    removeMemberButtonPressed: {
        opacity: 0.7,
    },
    removeMemberButtonDisabled: {
        opacity: 0.5,
    },
    removeMemberButtonText: {
        color: theme.colors.danger,
        fontSize: theme.fontSize.small,
        fontWeight: "700",
    },
    memberName: {
        fontSize: 16,
        fontWeight: "bold",
    },
    memberEmail: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.small,
        marginTop: theme.spacing.xs,
    },
    memberForm: {
        padding: theme.spacing.lg,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.lg,
        marginBottom: theme.spacing.lg,
    },
    input: {
        minHeight: 52,
        paddingHorizontal: theme.spacing.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.background,
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        marginBottom: theme.spacing.md,
    },
    formHelper: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.small,
        marginBottom: theme.spacing.md,
    },
    memberError: {
        color: theme.colors.danger,
        marginBottom: theme.spacing.sm,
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
        minHeight: 68,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.lg,
        marginBottom: theme.spacing.sm,
    },
    summaryName: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    balance: {
        fontSize: theme.fontSize.body,
        fontWeight: "800",
    },
    positive: {
        color: theme.colors.success,
    },
    negative: {
        color: theme.colors.danger,
    },
    totalCard: {
        minHeight: 72,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
        backgroundColor: theme.colors.primarySoft,
        borderRadius: theme.radius.lg,
        marginTop: theme.spacing.md,
    },
    totalLabel: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    totalAmount: {
        color: theme.colors.primary,
        fontSize: theme.fontSize.heading,
        fontWeight: "800",
    },
    debtCard: {
        padding: theme.spacing.lg,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.lg,
        marginBottom: theme.spacing.sm,
    },
    debtHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: theme.spacing.md,
    },
    debtRoute: {
        flex: 1,
        color: theme.colors.muted,
        fontSize: theme.fontSize.body,
    },
    debtName: {
        color: theme.colors.text,
        fontWeight: "700",
    },
    debtAmount: {
        color: theme.colors.danger,
        fontSize: theme.fontSize.body,
        fontWeight: "800",
    },
    debtCaption: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.caption,
        marginTop: theme.spacing.sm,
    },
    exportButton: {
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: theme.spacing.sm,
        borderWidth: 1,
        borderColor: theme.colors.primary,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surface,
        marginTop: theme.spacing.md,
    },
    exportButtonPressed: {
        backgroundColor: theme.colors.primarySoft,
    },
    exportButtonText: {
        color: theme.colors.primary,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    settleButton: {
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.primary,
        marginTop: theme.spacing.md,
    },
    settleButtonPressed: {
        backgroundColor: theme.colors.primaryPressed,
    },
    settleButtonDisabled: {
        opacity: 0.6,
    },
    settleButtonText: {
        color: "#FFFFFF",
        fontWeight: "700",
    },
    deleteGroupSection: {
        paddingTop: theme.spacing.lg,
        marginTop: theme.spacing.lg,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
    },

    deleteGroupTitle: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },

    deleteGroupHelp: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.small,
        lineHeight: 20,
        marginTop: theme.spacing.xs,
        marginBottom: theme.spacing.md,
    },
    deleteGroupButton: {
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.dangerSoft,
    },
    deleteGroupButtonPressed: {
        opacity: 0.7,
    },
    deleteGroupButtonDisabled: {
        opacity: 0.5,
    },
    deleteGroupButtonText: {
        color: theme.colors.danger,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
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
    card: {
        minHeight: 76,
        justifyContent: "center",
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.lg,
        marginBottom: theme.spacing.sm,
    },
    cardPressed: {
        backgroundColor: theme.colors.primarySoft,
    },
    expenseName: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    amount: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
        flexShrink: 0,
    },
    expenseSummary: {
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.md,
    },
    expenseSummaryText: {
        flex: 1,
    },
    expenseMeta: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.small,
        marginTop: theme.spacing.xs,
    },
    expenseRight: {
        flexDirection: "row",
        alignItems: "center",
        flexShrink: 0,
    },
    chevron: {
        color: theme.colors.muted,
        fontSize: 24,
        marginLeft: theme.spacing.sm,
    },
    balanceStatus: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.caption,
        marginTop: theme.spacing.xs,
    },
    neutral: {
        color: theme.colors.muted,
    },
    spendingCard: {
        padding: theme.spacing.lg,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.lg,
        gap: theme.spacing.lg,
    },
    spendingHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: theme.spacing.md,
    },

    spendingCategory: {
        flex: 1,
        color: theme.colors.text,
        fontSize: theme.fontSize.small,
        fontWeight: "700",
    },
    spendingAmount: {
        color: theme.colors.text,
        fontSize: theme.fontSize.small,
        fontWeight: "600",
    },
    spendingTrack: {
        height: 6,
        overflow: "hidden",
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.border,
        marginTop: theme.spacing.sm,
    },
    spendingFill: {
        height: "100%",
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.primary,
    },
});


