import { useState } from "react";
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import { router, Stack } from "expo-router";
import { apiRequest } from "../services/api";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../theme";

type UserResponse = {
    id: number;
    username: string;
    email: string;
    role: string;
    preferredCurrency: string;
    enabled: boolean;
    createdAt: string;
};

export default function RegisterScreen() {
    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [currency, setCurrency] = useState("EUR");
    const [error, setError] = useState("");
    const [isRegistering, setIsRegistering] = useState(false);

    const register = async () => {
        if (
            !username.trim() ||
            !email.trim() ||
            !password ||
            !currency.trim()
        ) {
            setError("Complete all fields.");
            return;
        }

        setError("");
        setIsRegistering(true);

        try {
            await apiRequest<UserResponse>(
                "/api/v1/auth/register",
                {
                    method: "POST",
                    body: JSON.stringify({
                        username: username.trim(),
                        email: email.trim(),
                        password,
                        preferredCurrency: currency
                            .trim()
                            .toUpperCase(),
                    }),
                }
            );

            Alert.alert(
                "Account created",
                "You can now log in.",
                [
                    {
                        text: "OK",
                        onPress: () => router.back(),
                    },
                ]
            );
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "Could not create account."
            );
        } finally {
            setIsRegistering(false);
        }
    };

    return (
        <SafeAreaView style={styles.screen}>
            <Stack.Screen
                options={{ headerShown: false }}
            />

            <View style={styles.header}>
                <Pressable
                    style={({ pressed }) => [
                        styles.backButton,
                        pressed && styles.backButtonPressed,
                    ]}
                    onPress={() => router.back()}
                >
                    <Text style={styles.backIcon}>‹</Text>
                </Pressable>

                <Text style={styles.headerTitle}>
                    Create account
                </Text>

                <View style={styles.headerPlaceholder} />
            </View>

            <KeyboardAvoidingView
                style={styles.keyboardView}
                behavior={
                    Platform.OS === "ios"
                        ? "padding"
                        : undefined
                }
            >
                <ScrollView
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={styles.form}>
                        <Text style={styles.title}>
                            Join Billwise
                        </Text>

                        <Text style={styles.subtitle}>
                            Create an account to start sharing
                            expenses with friends.
                        </Text>

                        <Text style={styles.label}>
                            Username
                        </Text>
                        <TextInput
                            style={styles.input}
                            placeholder="Choose a username"
                            placeholderTextColor={theme.colors.muted}
                            autoCapitalize="none"
                            autoCorrect={false}
                            autoComplete="username-new"
                            value={username}
                            onChangeText={setUsername}
                        />

                        <Text style={styles.label}>
                            Email
                        </Text>
                        <TextInput
                            style={styles.input}
                            placeholder="you@example.com"
                            placeholderTextColor={theme.colors.muted}
                            autoCapitalize="none"
                            autoCorrect={false}
                            keyboardType="email-address"
                            autoComplete="email"
                            value={email}
                            onChangeText={setEmail}
                        />

                        <Text style={styles.label}>
                            Password
                        </Text>
                        <TextInput
                            style={styles.input}
                            placeholder="Create a password"
                            placeholderTextColor={theme.colors.muted}
                            secureTextEntry
                            autoComplete="new-password"
                            value={password}
                            onChangeText={setPassword}
                        />

                        <Text style={styles.helper}>
                            Use at least 12 characters with
                            uppercase, lowercase, a number, and a
                            special character.
                        </Text>

                        <Text style={styles.label}>
                            Preferred currency
                        </Text>
                        <TextInput
                            style={styles.input}
                            placeholder="EUR"
                            placeholderTextColor={theme.colors.muted}
                            autoCapitalize="characters"
                            autoCorrect={false}
                            maxLength={3}
                            value={currency}
                            onChangeText={setCurrency}
                        />

                        {error ? (
                            <View style={styles.errorCard}>
                                <Text style={styles.error}>
                                    {error}
                                </Text>
                            </View>
                        ) : null}

                        <Pressable
                            disabled={isRegistering}
                            style={({ pressed }) => [
                                styles.primaryButton,
                                pressed &&
                                styles.primaryButtonPressed,
                                isRegistering &&
                                styles.disabledButton,
                            ]}
                            onPress={() => { void register(); }}
                        >
                            {isRegistering ? (
                                <ActivityIndicator color="#FFFFFF" />
                            ) : (
                                <Text style={styles.primaryButtonText}>
                                    Create account
                                </Text>
                            )}
                        </Pressable>

                        <View style={styles.loginRow}>
                            <Text style={styles.loginPrompt}>
                                Already have an account?
                            </Text>

                            <Pressable onPress={() => router.back()}>
                                <Text style={styles.loginLink}>
                                    Log in
                                </Text>
                            </Pressable>
                        </View>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: theme.colors.background,
    },
    header: {
        minHeight: 56,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: theme.spacing.lg,
    },
    backButton: {
        width: 40,
        height: 40,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
    },
    backButtonPressed: {
        backgroundColor: theme.colors.primarySoft,
    },
    backIcon: {
        color: theme.colors.text,
        fontSize: 30,
        lineHeight: 32,
    },
    headerTitle: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    headerPlaceholder: {
        width: 40,
    },
    keyboardView: {
        flex: 1,
    },
    content: {
        flexGrow: 1,
        padding: theme.spacing.lg,
        paddingBottom: theme.spacing.xxl,
    },
    form: {
        width: "100%",
        maxWidth: 420,
        alignSelf: "center",
    },
    title: {
        color: theme.colors.text,
        fontSize: theme.fontSize.title,
        fontWeight: "800",
    },
    subtitle: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.body,
        lineHeight: 22,
        marginTop: theme.spacing.sm,
        marginBottom: theme.spacing.xl,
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
    helper: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.caption,
        lineHeight: 18,
        marginTop: -theme.spacing.sm,
        marginBottom: theme.spacing.lg,
    },
    errorCard: {
        padding: theme.spacing.md,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.dangerSoft,
        marginBottom: theme.spacing.md,
    },
    error: {
        color: theme.colors.danger,
        fontSize: theme.fontSize.small,
    },
    primaryButton: {
        minHeight: 52,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.primary,
        marginTop: theme.spacing.sm,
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
    loginRow: {
        flexDirection: "row",
        justifyContent: "center",
        gap: theme.spacing.xs,
        marginTop: theme.spacing.lg,
    },
    loginPrompt: {
        color: theme.colors.muted,
    },
    loginLink: {
        color: theme.colors.primary,
        fontWeight: "700",
    },
});