import { useCallback, useState } from "react";
import {
    ActivityIndicator,
    FlatList,
    StyleSheet,
    Text,
    View,
    TextInput,
    Pressable,
    Alert,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
} from "react-native";

import { apiRequest } from "../../services/api";
import { router, Stack, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../../theme";
import * as Haptics from "expo-haptics";
import { BiometricLoginToggle } from "../../features/biometric-login/BiometricLoginToggle";
import { DebtReminderToggle } from "../../features/debt-notifications/DebtReminderToggle";
import { useDebtNotificationNavigation } from "../../features/debt-notifications/useDebtNotificationNavigation";

type GroupResponse = {
    id: number;
    name: string;
    description: string | null;
    baseCurrency: string;
    ownerId: number;
    ownerUsername: string;
    createdAt: string;
};

export default function GroupsScreen() {
    const [groups, setGroups] = useState<GroupResponse[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");
    const [groupName, setGroupName] = useState("");
    const [description, setDescription] = useState("");
    const [formError, setFormError] = useState("");
    const [isCreating, setIsCreating] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [isCreateModalVisible, setIsCreateModalVisible] = useState(false);

    useDebtNotificationNavigation();

    const loadGroups = useCallback(async () => {
        setError("");
        setIsLoading(true);

        try {
            const data = await apiRequest<GroupResponse[]>(
                "/api/v1/groups"
            );

            setGroups(data);
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "Could not load groups."
            );
        } finally {
            setIsLoading(false);
        }
    }, []);

    const createGroup = async () => {
        const name = groupName.trim();

        if (!name) {
            setFormError("Enter a group name.");
            return;
        }

        setFormError("");
        setIsCreating(true);

        try {
            const createdGroup = await apiRequest<GroupResponse>(
                "/api/v1/groups",
                {
                    method: "POST",
                    body: JSON.stringify({
                        name,
                        description: description.trim(),
                        baseCurrency: "EUR",
                    }),
                }
            );

            setGroups((currentGroups) => [
                createdGroup,
                ...currentGroups,
            ]);
            
            await Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success
            );

            setGroupName("");
            setDescription("");
            setIsCreateModalVisible(false);
        } catch (error) {
            setFormError(
                error instanceof Error
                    ? error.message
                    : "Could not create the group."
            );
        } finally {
            setIsCreating(false);
        }
    };

    const logout = async () => {
        setIsLoggingOut(true);

        try {
            await apiRequest<void>(
                "/api/v1/auth/logout",
                {
                    method: "POST",
                }
            );

            router.replace("/");
        } catch (error) {
            Alert.alert(
                "Logout failed",
                error instanceof Error
                    ? error.message
                    : "Could not log out."
            );
        } finally {
            setIsLoggingOut(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            void loadGroups();
        }, [loadGroups])
    );

    if (isLoading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
                <Text style={styles.loadingText}>Loading groups...</Text>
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
                        void loadGroups();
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
        <SafeAreaView
            style={styles.screen}
            edges={["top", "left", "right"]}
        >
            <Stack.Screen
                options={{ headerShown: false }}
            />

            <View style={styles.header}>
                <Text style={styles.title}>My groups</Text>

                <View style={styles.headerActions}>
                    <Pressable
                        accessibilityRole="button"
                        style={({ pressed }) => [
                            styles.addButton,
                            pressed && styles.addButtonPressed,
                        ]}
                        onPress={() =>
                            setIsCreateModalVisible(true)
                        }
                    >
                        <Text style={styles.addButtonText}>+</Text>
                    </Pressable>
                </View>
            </View>

            <FlatList
                data={groups}
                keyExtractor={(item) => String(item.id)}
                contentContainerStyle={styles.list}
                contentInsetAdjustmentBehavior="automatic"
                ListEmptyComponent={
                    <View style={styles.emptyCard}>
                        <Text style={styles.emptyTitle}>
                            No groups yet
                        </Text>
                        <Text style={styles.emptyText}>
                            Create your first group to start
                            sharing expenses.
                        </Text>
                    </View>
                }
                renderItem={({ item }) => (
                    <Pressable
                        style={({ pressed }) => [
                            styles.card,
                            pressed && styles.cardPressed,
                        ]}
                        onPress={() =>
                            router.push({
                                pathname: "/groups/[id]",
                                params: {
                                    id: String(item.id),
                                    name: item.name,
                                    currency: item.baseCurrency,
                                },
                            })
                        }
                    >
                        <View style={styles.groupInfo}>
                            <Text
                                style={styles.groupName}
                                numberOfLines={1}
                            >
                                {item.name}
                            </Text>

                            <Text
                                style={styles.description}
                                numberOfLines={1}
                            >
                                {item.description ||
                                    `Owned by ${item.ownerUsername}`}
                            </Text>
                        </View>

                        <View style={styles.currencyBadge}>
                            <Text style={styles.currencyBadgeText}>
                                {item.baseCurrency}
                            </Text>
                        </View>
                    </Pressable>
                )}
            />
            <View style={styles.footer}>
                <DebtReminderToggle groups={groups} />
                <BiometricLoginToggle />

                <Pressable
                    disabled={isLoggingOut}
                    style={styles.logoutButton}
                    onPress={() => {
                        void logout();
                    }}
                >
                    {isLoggingOut ? (
                        <ActivityIndicator
                            size="small"
                            color={theme.colors.danger}
                        />
                    ) : (
                        <Text style={styles.logoutText}>
                            Log out
                        </Text>
                    )}
                </Pressable>
            </View>

            <Modal
                visible={isCreateModalVisible}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => {
                    if (!isCreating) {
                        setIsCreateModalVisible(false);
                    }
                }}
            >
                <SafeAreaView style={styles.modalScreen}>
                    <KeyboardAvoidingView
                        style={styles.modalKeyboardView}
                        behavior={
                            Platform.OS === "ios"
                                ? "padding"
                                : undefined
                        }
                    >
                        <View style={styles.modalHeader}>
                            <Pressable
                                disabled={isCreating}
                                onPress={() =>
                                    setIsCreateModalVisible(false)
                                }
                                style={styles.closeButton}
                            >
                                <Text style={styles.closeButtonText}>
                                    ×
                                </Text>
                            </Pressable>

                            <Text style={styles.modalTitle}>
                                New group
                            </Text>

                            <View style={styles.headerPlaceholder} />
                        </View>

                        <ScrollView
                            contentContainerStyle={
                                styles.modalContent
                            }
                            keyboardShouldPersistTaps="handled"
                        >
                            <Text style={styles.label}>
                                Group name
                            </Text>
                            <TextInput
                                style={styles.input}
                                placeholder="For example: Rome trip"
                                placeholderTextColor={
                                    theme.colors.muted
                                }
                                value={groupName}
                                onChangeText={setGroupName}
                                editable={!isCreating}
                            />

                            <Text style={styles.label}>
                                Description
                            </Text>
                            <TextInput
                                style={[
                                    styles.input,
                                    styles.descriptionInput,
                                ]}
                                placeholder="Optional description"
                                placeholderTextColor={
                                    theme.colors.muted
                                }
                                multiline
                                value={description}
                                onChangeText={setDescription}
                                editable={!isCreating}
                            />

                            <Text style={styles.label}>
                                Currency
                            </Text>
                            <View style={styles.readonlyField}>
                                <Text style={styles.readonlyText}>
                                    EUR
                                </Text>
                            </View>

                            {formError ? (
                                <Text style={styles.formError}>
                                    {formError}
                                </Text>
                            ) : null}

                            <Pressable
                                disabled={isCreating}
                                onPress={() => {
                                    void createGroup();
                                }}
                                style={({ pressed }) => [
                                    styles.primaryButton,
                                    pressed &&
                                    styles.primaryButtonPressed,
                                    isCreating &&
                                    styles.disabledButton,
                                ]}
                            >
                                {isCreating ? (
                                    <ActivityIndicator
                                        color="#FFFFFF"
                                    />
                                ) : (
                                    <Text
                                        style={
                                            styles.primaryButtonText
                                        }
                                    >
                                        Create group
                                    </Text>
                                )}
                            </Pressable>
                        </ScrollView>
                    </KeyboardAvoidingView>
                </SafeAreaView>
            </Modal>
        </SafeAreaView>
    );
}
const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: theme.colors.background,
    },
    center: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: theme.spacing.xl,
        backgroundColor: theme.colors.background,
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
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
    },
    title: {
        color: theme.colors.text,
        fontSize: theme.fontSize.title,
        fontWeight: "800",
    },
    headerActions: {
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.md,
    },
    addButton: {
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.primary,
    },
    addButtonPressed: {
        backgroundColor: theme.colors.primaryPressed,
    },
    addButtonText: {
        color: "#FFFFFF",
        fontSize: 28,
        lineHeight: 30,
        fontWeight: "400",
    },
    list: {
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.sm,
        paddingBottom: theme.spacing.xxl,
        gap: theme.spacing.md,
    },
    card: {
        minHeight: 76,
        flexDirection: "row",
        alignItems: "center",
        padding: theme.spacing.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.lg,
        backgroundColor: theme.colors.surface,
    },
    cardPressed: {
        opacity: 0.7,
    },
    groupInfo: {
        flex: 1,
        marginRight: theme.spacing.md,
    },
    groupName: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    description: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.small,
        marginTop: theme.spacing.xs,
    },
    currencyBadge: {
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs,
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.primarySoft,
    },
    currencyBadgeText: {
        color: theme.colors.primary,
        fontSize: theme.fontSize.caption,
        fontWeight: "700",
    },
    emptyCard: {
        alignItems: "center",
        padding: theme.spacing.xl,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.lg,
        backgroundColor: theme.colors.surface,
    },
    emptyTitle: {
        color: theme.colors.text,
        fontSize: theme.fontSize.heading,
        fontWeight: "700",
    },
    emptyText: {
        color: theme.colors.muted,
        textAlign: "center",
        marginTop: theme.spacing.sm,
    },
    modalScreen: {
        flex: 1,
        backgroundColor: theme.colors.background,
    },
    modalKeyboardView: {
        flex: 1,
    },
    modalHeader: {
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
    modalTitle: {
        color: theme.colors.text,
        fontSize: theme.fontSize.heading,
        fontWeight: "800",
    },
    headerPlaceholder: {
        width: 40,
    },
    modalContent: {
        padding: theme.spacing.lg,
    },
    label: {
        color: theme.colors.text,
        fontSize: theme.fontSize.small,
        fontWeight: "600",
        marginBottom: theme.spacing.sm,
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
        marginBottom: theme.spacing.lg,
    },
    descriptionInput: {
        minHeight: 100,
        paddingTop: theme.spacing.md,
        textAlignVertical: "top",
    },
    readonlyField: {
        minHeight: 52,
        justifyContent: "center",
        paddingHorizontal: theme.spacing.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.primarySoft,
        marginBottom: theme.spacing.lg,
    },
    readonlyText: {
        color: theme.colors.primary,
        fontWeight: "700",
    },
    formError: {
        color: theme.colors.danger,
        marginBottom: theme.spacing.md,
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
    disabledButton: {
        opacity: 0.6,
    },
    primaryButtonText: {
        color: "#FFFFFF",
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    footer: {
        paddingHorizontal: theme.spacing.lg,
        paddingBottom: theme.spacing.lg,
    },
    logoutButton: {
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surface,
    },
    logoutText: {
        color: theme.colors.danger,
        fontWeight: "700",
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
});