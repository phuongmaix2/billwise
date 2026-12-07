import { Platform } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";

const CREDENTIALS_KEY = "billwise.biometricLogin.credentials";
const DECLINED_KEY = "billwise.biometricLogin.declined";

const storeOptions: SecureStore.SecureStoreOptions = {
    // Never leaves this device (no iCloud Keychain / backup restore).
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const isBiometricPlatform =
    Platform.OS === "ios" || Platform.OS === "android";

export type BiometricInfo = {
    isAvailable: boolean;
    label: string;
};

export type SavedCredentials = {
    username: string;
    password: string;
};

export type BiometricLoginResult =
    | { status: "success"; credentials: SavedCredentials }
    | { status: "cancelled" }
    | { status: "failed"; message: string }
    | { status: "missing" };

export async function getBiometricInfo(): Promise<BiometricInfo> {
    if (!isBiometricPlatform) {
        return { isAvailable: false, label: "Biometrics" };
    }

    const [hasHardware, isEnrolled, types] = await Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
        LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);

    let label = "Biometrics";

    if (
        types.includes(
            LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION
        )
    ) {
        label = Platform.OS === "ios" ? "Face ID" : "Face unlock";
    } else if (
        types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
    ) {
        label = Platform.OS === "ios" ? "Touch ID" : "Fingerprint";
    }

    return { isAvailable: hasHardware && isEnrolled, label };
}

async function readCredentials(): Promise<SavedCredentials | null> {
    const raw = await SecureStore.getItemAsync(CREDENTIALS_KEY, storeOptions);

    if (!raw) {
        return null;
    }

    try {
        const parsed = JSON.parse(raw) as Partial<SavedCredentials>;

        if (
            typeof parsed.username === "string" &&
            typeof parsed.password === "string"
        ) {
            return {
                username: parsed.username,
                password: parsed.password,
            };
        }
    } catch {
        // Corrupt entry: fall through and treat as missing.
    }

    return null;
}

/** Username of the saved login, without asking for biometrics. */
export async function getSavedUsername(): Promise<string | null> {
    if (!isBiometricPlatform) {
        return null;
    }

    const credentials = await readCredentials();
    return credentials?.username ?? null;
}

export async function authenticate(promptMessage: string) {
    return LocalAuthentication.authenticateAsync({
        promptMessage,
        cancelLabel: "Cancel",
    });
}

/** Asks for Face ID / fingerprint, then returns the saved login. */
export async function loginWithBiometrics(
    label: string
): Promise<BiometricLoginResult> {
    const credentials = await readCredentials();

    if (!credentials) {
        return { status: "missing" };
    }

    const result = await authenticate(`Log in to BillWise with ${label}`);

    if (result.success) {
        return { status: "success", credentials };
    }

    if (
        result.error === "user_cancel" ||
        result.error === "system_cancel" ||
        result.error === "app_cancel"
    ) {
        return { status: "cancelled" };
    }

    return {
        status: "failed",
        message:
            result.error === "lockout"
                ? `Too many attempts. Log in with your password.`
                : `${label} failed. Try again or use your password.`,
    };
}

export async function saveCredentials(credentials: SavedCredentials) {
    await SecureStore.setItemAsync(
        CREDENTIALS_KEY,
        JSON.stringify(credentials),
        storeOptions
    );
    await SecureStore.deleteItemAsync(DECLINED_KEY);
}

export async function clearCredentials() {
    await SecureStore.deleteItemAsync(CREDENTIALS_KEY, storeOptions);
}

export async function hasDeclinedSetup() {
    return (await SecureStore.getItemAsync(DECLINED_KEY)) === "true";
}

export async function setDeclinedSetup(declined: boolean) {
    if (declined) {
        await SecureStore.setItemAsync(DECLINED_KEY, "true");
    } else {
        await SecureStore.deleteItemAsync(DECLINED_KEY);
    }
}
