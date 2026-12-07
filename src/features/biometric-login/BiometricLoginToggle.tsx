import { useCallback, useState } from "react";
import { Alert, StyleSheet, Switch, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import * as Haptics from "expo-haptics";

import { theme } from "../../theme";
import {
    BiometricInfo,
    clearCredentials,
    getBiometricInfo,
    getSavedUsername,
    isBiometricPlatform,
    setDeclinedSetup,
} from "./biometricLogin";

export function BiometricLoginToggle() {
    const [biometric, setBiometric] = useState<BiometricInfo | null>(null);
    const [savedUsername, setSavedUsername] = useState<string | null>(null);

    useFocusEffect(
        useCallback(() => {
            if (!isBiometricPlatform) {
                return;
            }

            let isActive = true;

            void Promise.all([getBiometricInfo(), getSavedUsername()])
                .then(([info, saved]) => {
                    if (isActive) {
                        setBiometric(info);
                        setSavedUsername(saved);
                    }
                })
                .catch(() => {
                    // Leave the toggle hidden if biometrics can't be read.
                });

            return () => {
                isActive = false;
            };
        }, [])
    );

    if (!biometric?.isAvailable) {
        return null;
    }

    const isEnabled = savedUsername !== null;

    const onToggle = async (nextValue: boolean) => {
        try {
            if (nextValue) {
                // The password is needed to enable it, so it can only be
                // turned on from the login screen.
                await setDeclinedSetup(false);
                Alert.alert(
                    `Turn on ${biometric.label} login`,
                    `Log out, then log in with your password. BillWise will offer to enable ${biometric.label} login.`
                );
                return;
            }

            await clearCredentials();
            await setDeclinedSetup(true);
            setSavedUsername(null);
            await Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success
            );
        } catch (error) {
            Alert.alert(
                "Could not change the setting",
                error instanceof Error ? error.message : "Please try again."
            );
        }
    };

    return (
        <View style={styles.row}>
            <View style={styles.textContainer}>
                <Text style={styles.title}>
                    Log in with {biometric.label}
                </Text>
                <Text style={styles.subtitle}>
                    {isEnabled
                        ? `On for ${savedUsername}`
                        : "Off – type your password to log in"}
                </Text>
            </View>

            <Switch
                value={isEnabled}
                onValueChange={(value) => {
                    void onToggle(value);
                }}
                trackColor={{
                    true: theme.colors.primary,
                    false: theme.colors.border,
                }}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        minHeight: 64,
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surface,
        marginBottom: theme.spacing.md,
    },
    textContainer: {
        flex: 1,
        marginRight: theme.spacing.md,
    },
    title: {
        color: theme.colors.text,
        fontSize: theme.fontSize.body,
        fontWeight: "700",
    },
    subtitle: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.caption,
        marginTop: 2,
    },
});
