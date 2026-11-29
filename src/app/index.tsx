import { useState, useEffect } from "react";
import {
    ActivityIndicator,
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
import { SafeAreaView } from "react-native-safe-area-context";

import { apiRequest } from "../services/api";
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

export default function LoginScreen() {
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [isCheckingSession, setIsCheckingSession] =
        useState(true);
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    const login = async () => {
        if (!username.trim() || !password) {
            setError("Enter your username and password.");
            return;
        }

        setError("");
        setIsLoading(true);

        try {
            await apiRequest<UserResponse>(
                "/api/v1/auth/login",
                {
                    method: "POST",
                    body: JSON.stringify({
                        username: username.trim(),
                        password,
                    }),
                }
            );
            setPassword("");
            router.replace("/groups");
        } catch (caughtError) {
            setError(
                caughtError instanceof Error
                    ? caughtError.message
                    : "Login failed. Please try again."
            );
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        const checkSession = async () => {
            try {
                await apiRequest<UserResponse>("/api/v1/auth/me");
                router.replace("/groups");
            } catch {
                // No active session.
            } finally {
                setIsCheckingSession(false);
            }
        };

        void checkSession();
    }, []);

    if (isCheckingSession) {
        return (
            <SafeAreaView style={styles.screen}>
                <Stack.Screen
                    options={{ headerShown: false }}
                />

                <View style={styles.loadingContainer}>
                    <ActivityIndicator
                        size="large"
                        color={theme.colors.primary}
                    />
                    <Text style={styles.mutedText}>
                        Checking your session...
                    </Text>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.screen}>
            <Stack.Screen
                options={{ headerShown: false }}
            />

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
                        <View style={styles.logoRow}>
                            <View style={styles.logoMark}>
                                <View style={styles.logoBlue} />
                                <View style={styles.logoYellow} />
                            </View>

                            <Text style={styles.logoText}>
                                Billwise
                            </Text>
                        </View>

                        <Text style={styles.subtitle}>
                            Track your expenses, alone or with
                            friends.
                        </Text>

                        <Text style={styles.label}>
                            Username
                        </Text>
                        <TextInput
                            style={styles.input}
                            placeholder="Your username"
                            placeholderTextColor={
                                theme.colors.muted
                            }
                            autoCapitalize="none"
                            autoCorrect={false}
                            autoComplete="username"
                            value={username}
                            onChangeText={setUsername}
                        />

                        <Text style={styles.label}>
                            Password
                        </Text>
                        <TextInput
                            style={styles.input}
                            placeholder="Your password"
                            placeholderTextColor={
                                theme.colors.muted
                            }
                            secureTextEntry
                            autoComplete="current-password"
                            returnKeyType="done"
                            value={password}
                            onChangeText={setPassword}
                            onSubmitEditing={() => {
                                void login();
                            }}
                        />

                        {error ? (
                            <Text style={styles.error}>
                                {error}
                            </Text>
                        ) : null}

                        <Pressable
                            accessibilityRole="button"
                            disabled={isLoading}
                            onPress={() => {
                                void login();
                            }}
                            style={({ pressed }) => [
                                styles.primaryButton,
                                pressed &&
                                styles.primaryButtonPressed,
                                isLoading &&
                                styles.disabledButton,
                            ]}
                        >
                            {isLoading ? (
                                <ActivityIndicator
                                    color="#FFFFFF"
                                />
                            ) : (
                                <Text
                                    style={
                                        styles.primaryButtonText
                                    }
                                >
                                    Log in
                                </Text>
                            )}
                        </Pressable>

                        <View style={styles.signupRow}>
                            <Text style={styles.mutedText}>
                                No account yet?
                            </Text>

                            <Pressable
                                onPress={() =>
                                    router.push("/register")
                                }
                            >
                                <Text style={styles.signupLink}>
                                    Sign up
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
    keyboardView: {
        flex: 1,
    },
    content: {
        flexGrow: 1,
        justifyContent: "center",
        padding: theme.spacing.lg,
    },
    form: {
        width: "100%",
        maxWidth: 420,
        alignSelf: "center",
    },
    loadingContainer: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: theme.spacing.md,
    },
    logoRow: {
        flexDirection: "row",
        alignItems: "center",
        marginBottom: theme.spacing.sm,
    },
    logoMark: {
        width: 24,
        height: 20,
        marginRight: theme.spacing.sm,
    },
    logoBlue: {
        position: "absolute",
        left: 0,
        top: 3,
        width: 14,
        height: 14,
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.primary,
    },
    logoYellow: {
        position: "absolute",
        right: 0,
        top: 3,
        width: 14,
        height: 14,
        borderRadius: theme.radius.pill,
        backgroundColor: "#F7C948",
        borderWidth: 2,
        borderColor: theme.colors.background,
    },
    logoText: {
        color: theme.colors.text,
        fontSize: 26,
        fontWeight: "800",
    },
    subtitle: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.body,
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
    signupRow: {
        flexDirection: "row",
        justifyContent: "center",
        gap: theme.spacing.xs,
        marginTop: theme.spacing.lg,
    },
    signupLink: {
        color: theme.colors.primary,
        fontWeight: "700",
    },
    mutedText: {
        color: theme.colors.muted,
    },
    error: {
        color: theme.colors.danger,
        marginBottom: theme.spacing.md,
    },
});