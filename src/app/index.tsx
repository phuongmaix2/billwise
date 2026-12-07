import { useState, useEffect, useRef } from "react";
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
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { apiRequest } from "../services/api";
import { theme } from "../theme";
import {
    authenticate,
    BiometricInfo,
    getBiometricInfo,
    getSavedUsername,
    hasDeclinedSetup,
    isBiometricPlatform,
    loginWithBiometrics,
    saveCredentials,
    setDeclinedSetup,
} from "../features/biometric-login/biometricLogin";

type UserResponse = {
    id: number;
    username: string;
    email: string;
    role: string;
    preferredCurrency: string;
    enabled: boolean;
    createdAt: string;
};

function requestLogin(username: string, password: string) {
    return apiRequest<UserResponse>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
    });
}

function askYesNo(title: string, message: string, yesLabel: string) {
    return new Promise<boolean>((resolve) => {
        Alert.alert(
            title,
            message,
            [
                {
                    text: "Not now",
                    style: "cancel",
                    onPress: () => resolve(false),
                },
                { text: yesLabel, onPress: () => resolve(true) },
            ],
            { cancelable: true, onDismiss: () => resolve(false) }
        );
    });
}

// After a password login, offer to remember it for Face ID login.
async function offerBiometricSetup(username: string, password: string) {
    if (!isBiometricPlatform) {
        return;
    }

    try {
        const info = await getBiometricInfo();

        if (!info.isAvailable) {
            return;
        }

        const currentSaved = await getSavedUsername();

        if (currentSaved === username) {
            // Keep the stored password in sync if it was changed.
            await saveCredentials({ username, password });
            return;
        }

        if (currentSaved === null && (await hasDeclinedSetup())) {
            return;
        }

        const wantsSetup = await askYesNo(
            `Use ${info.label} to log in?`,
            `Next time you can log in as ${username} with ${info.label} instead of typing your password.`,
            "Enable"
        );

        if (!wantsSetup) {
            if (currentSaved === null) {
                await setDeclinedSetup(true);
            }
            return;
        }

        const result = await authenticate(
            `Confirm to enable ${info.label} login`
        );

        if (result.success) {
            await saveCredentials({ username, password });
        }
    } catch {
        // Biometric setup is optional; never block a successful login.
    }
}

export default function LoginScreen() {
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [isCheckingSession, setIsCheckingSession] =
        useState(true);
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    const [biometric, setBiometric] = useState<BiometricInfo>({
        isAvailable: false,
        label: "Face ID",
    });
    const [savedUsername, setSavedUsername] = useState<string | null>(
        null
    );
    const [isBiometricLoading, setIsBiometricLoading] = useState(false);
    const hasAutoPromptedRef = useRef(false);

    const canUseBiometricLogin =
        biometric.isAvailable && savedUsername !== null;
    const isBusy = isLoading || isBiometricLoading;

    const login = async () => {
        const trimmedUsername = username.trim();

        if (!trimmedUsername || !password) {
            setError("Enter your username and password.");
            return;
        }

        setError("");
        setIsLoading(true);

        try {
            await requestLogin(trimmedUsername, password);
            await offerBiometricSetup(trimmedUsername, password);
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

    const loginWithFaceId = async () => {
        setError("");
        setIsBiometricLoading(true);

        try {
            const result = await loginWithBiometrics(biometric.label);

            if (result.status === "missing") {
                setSavedUsername(null);
                return;
            }

            if (result.status === "cancelled") {
                return;
            }

            if (result.status === "failed") {
                setError(result.message);
                return;
            }

            try {
                await requestLogin(
                    result.credentials.username,
                    result.credentials.password
                );
            } catch (caughtError) {
                const message =
                    caughtError instanceof Error
                        ? caughtError.message
                        : "Login failed.";

                setError(
                    `${message}\nIf you changed your password, log in with it once to update ${biometric.label} login.`
                );
                return;
            }

            router.replace("/groups");
        } catch (caughtError) {
            setError(
                caughtError instanceof Error
                    ? caughtError.message
                    : "Login failed. Please try again."
            );
        } finally {
            setIsBiometricLoading(false);
        }
    };

    const onBiometricButtonPress = () => {
        if (!biometric.isAvailable) {
            Alert.alert(
                `${biometric.label} is not set up`,
                "Set up Face ID, Touch ID or fingerprint in your device settings first."
            );
            return;
        }

        if (!canUseBiometricLogin) {
            // Make sure the "enable" question is shown after the next login,
            // even if the user previously chose "Not now".
            void setDeclinedSetup(false).catch(() => undefined);
            Alert.alert(
                `${biometric.label} login is off`,
                `Log in with your username and password, then choose "Enable" when asked to use ${biometric.label}.`
            );
            return;
        }

        void loginWithFaceId();
    };

    useEffect(() => {
        const checkSession = async () => {
            try {
                await apiRequest<UserResponse>("/api/v1/auth/me");
                router.replace("/groups");
                return;
            } catch {
                // No active session.
            }

            try {
                const [info, saved] = await Promise.all([
                    getBiometricInfo(),
                    getSavedUsername(),
                ]);

                setBiometric(info);
                setSavedUsername(saved);

                if (saved) {
                    setUsername(saved);
                }
            } catch {
                // Biometric login unavailable; password login still works.
            } finally {
                setIsCheckingSession(false);
            }
        };

        void checkSession();
    }, []);

    // Show the Face ID prompt automatically once when it is available.
    useEffect(() => {
        if (
            isCheckingSession ||
            !canUseBiometricLogin ||
            hasAutoPromptedRef.current
        ) {
            return;
        }

        hasAutoPromptedRef.current = true;
        void loginWithFaceId();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isCheckingSession, canUseBiometricLogin]);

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

                        <View style={styles.loginRow}>
                            <Pressable
                                accessibilityRole="button"
                                disabled={isBusy}
                                onPress={() => {
                                    void login();
                                }}
                                style={({ pressed }) => [
                                    styles.primaryButton,
                                    pressed &&
                                    styles.primaryButtonPressed,
                                    isBusy &&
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

                            {isBiometricPlatform ? (
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`Log in with ${biometric.label}`}
                                    disabled={isBusy}
                                    onPress={onBiometricButtonPress}
                                    style={({ pressed }) => [
                                        styles.biometricButton,
                                        pressed &&
                                        styles.biometricButtonPressed,
                                        isBusy &&
                                        styles.disabledButton,
                                    ]}
                                >
                                    {isBiometricLoading ? (
                                        <ActivityIndicator
                                            color={theme.colors.primary}
                                        />
                                    ) : (
                                        <MaterialCommunityIcons
                                            name={
                                                biometric.label ===
                                                    "Touch ID" ||
                                                biometric.label ===
                                                    "Fingerprint"
                                                    ? "fingerprint"
                                                    : "face-recognition"
                                            }
                                            size={28}
                                            color={
                                                canUseBiometricLogin
                                                    ? theme.colors.primary
                                                    : theme.colors.muted
                                            }
                                        />
                                    )}
                                </Pressable>
                            ) : null}
                        </View>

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
    loginRow: {
        flexDirection: "row",
        gap: theme.spacing.md,
        marginTop: theme.spacing.sm,
    },
    primaryButton: {
        flex: 1,
        minHeight: 52,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.primary,
    },
    biometricButton: {
        width: 52,
        height: 52,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: theme.colors.primary,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surface,
    },
    biometricButtonPressed: {
        backgroundColor: theme.colors.primarySoft,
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
