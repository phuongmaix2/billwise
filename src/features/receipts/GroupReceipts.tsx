import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Image,
    KeyboardAvoidingView,
    Linking,
    Modal,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as Sharing from "expo-sharing";
import * as Haptics from "expo-haptics";

import { theme } from "../../theme";
import {
    addReceipts,
    deleteReceipt,
    listReceipts,
    Receipt,
    updateReceiptNote,
} from "./receiptStorage";

const PICKER_QUALITY = 0.7;

function formatDate(value: string) {
    return new Date(value).toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

export function GroupReceipts({ groupId }: { groupId: string }) {
    const [receipts, setReceipts] = useState<Receipt[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [selected, setSelected] = useState<Receipt | null>(null);
    const [noteDraft, setNoteDraft] = useState("");

    useEffect(() => {
        let isActive = true;

        listReceipts(groupId)
            .then((items) => {
                if (isActive) {
                    setReceipts(items);
                }
            })
            .catch((error: unknown) => {
                Alert.alert(
                    "Could not load receipts",
                    error instanceof Error ? error.message : "Please try again."
                );
            })
            .finally(() => {
                if (isActive) {
                    setIsLoading(false);
                }
            });

        return () => {
            isActive = false;
        };
    }, [groupId]);

    const saveAssets = async (assets: ImagePicker.ImagePickerAsset[]) => {
        setIsSaving(true);

        try {
            const added = await addReceipts(
                groupId,
                assets.map((asset) => ({
                    uri: asset.uri,
                    mimeType: asset.mimeType,
                }))
            );

            setReceipts((current) => [...added.reverse(), ...current]);
            await Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success
            );
        } catch (error) {
            Alert.alert(
                "Could not save receipt",
                error instanceof Error ? error.message : "Please try again."
            );
        } finally {
            setIsSaving(false);
        }
    };

    const takePhoto = async () => {
        const permission = await ImagePicker.requestCameraPermissionsAsync();

        if (!permission.granted) {
            Alert.alert(
                "Camera access needed",
                "Allow camera access in Settings to photograph receipts.",
                [
                    { text: "Cancel", style: "cancel" },
                    {
                        text: "Open Settings",
                        onPress: () => {
                            void Linking.openSettings();
                        },
                    },
                ]
            );
            return;
        }

        const result = await ImagePicker.launchCameraAsync({
            mediaTypes: ["images"],
            quality: PICKER_QUALITY,
        });

        if (!result.canceled) {
            await saveAssets(result.assets);
        }
    };

    const pickFromLibrary = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            quality: PICKER_QUALITY,
            allowsMultipleSelection: true,
            selectionLimit: 10,
        });

        if (!result.canceled) {
            await saveAssets(result.assets);
        }
    };

    const openReceipt = (receipt: Receipt) => {
        setSelected(receipt);
        setNoteDraft(receipt.note);
    };

    const closeViewer = async () => {
        if (selected && noteDraft.trim() !== selected.note) {
            const note = noteDraft.trim();

            try {
                await updateReceiptNote(groupId, selected.id, note);
                setReceipts((current) =>
                    current.map((item) =>
                        item.id === selected.id ? { ...item, note } : item
                    )
                );
            } catch {
                Alert.alert("Could not save the note");
            }
        }

        setSelected(null);
    };

    const shareReceipt = async (receipt: Receipt) => {
        try {
            if (!(await Sharing.isAvailableAsync())) {
                Alert.alert("Sharing is not available on this device.");
                return;
            }

            await Sharing.shareAsync(receipt.uri);
        } catch (error) {
            Alert.alert(
                "Could not share receipt",
                error instanceof Error ? error.message : "Please try again."
            );
        }
    };

    const confirmDelete = (receipt: Receipt) => {
        Alert.alert(
            "Delete receipt?",
            "The photo will be removed from this phone. This cannot be undone.",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Delete",
                    style: "destructive",
                    onPress: () => {
                        void (async () => {
                            try {
                                await deleteReceipt(groupId, receipt.id);
                                setReceipts((current) =>
                                    current.filter(
                                        (item) => item.id !== receipt.id
                                    )
                                );
                                setSelected(null);
                            } catch (error) {
                                Alert.alert(
                                    "Could not delete receipt",
                                    error instanceof Error
                                        ? error.message
                                        : "Please try again."
                                );
                            }
                        })();
                    },
                },
            ]
        );
    };

    return (
        <View>
            <Text style={styles.sectionTitle}>Receipts</Text>
            <Text style={styles.hint}>
                Photos are saved only on this phone and are not shared with
                other members.
            </Text>

            <View style={styles.actions}>
                <Pressable
                    accessibilityRole="button"
                    disabled={isSaving}
                    onPress={() => {
                        void takePhoto();
                    }}
                    style={({ pressed }) => [
                        styles.actionButton,
                        styles.primaryAction,
                        pressed && styles.primaryActionPressed,
                        isSaving && styles.disabled,
                    ]}
                >
                    <MaterialCommunityIcons
                        name="camera"
                        size={20}
                        color="#FFFFFF"
                    />
                    <Text style={styles.primaryActionText}>Take photo</Text>
                </Pressable>

                <Pressable
                    accessibilityRole="button"
                    disabled={isSaving}
                    onPress={() => {
                        void pickFromLibrary();
                    }}
                    style={({ pressed }) => [
                        styles.actionButton,
                        styles.secondaryAction,
                        pressed && styles.secondaryActionPressed,
                        isSaving && styles.disabled,
                    ]}
                >
                    <MaterialCommunityIcons
                        name="image-multiple"
                        size={20}
                        color={theme.colors.primary}
                    />
                    <Text style={styles.secondaryActionText}>Upload</Text>
                </Pressable>
            </View>

            {isLoading || isSaving ? (
                <ActivityIndicator
                    style={styles.loader}
                    color={theme.colors.primary}
                />
            ) : null}

            {!isLoading && receipts.length === 0 ? (
                <View style={styles.emptyCard}>
                    <MaterialCommunityIcons
                        name="receipt"
                        size={32}
                        color={theme.colors.muted}
                    />
                    <Text style={styles.emptyText}>
                        No receipts yet. Take a photo or upload one.
                    </Text>
                </View>
            ) : (
                <View style={styles.grid}>
                    {receipts.map((receipt) => (
                        <Pressable
                            key={receipt.id}
                            accessibilityRole="imagebutton"
                            accessibilityLabel={
                                receipt.note || `Receipt from ${formatDate(receipt.createdAt)}`
                            }
                            onPress={() => openReceipt(receipt)}
                            onLongPress={() => confirmDelete(receipt)}
                            style={({ pressed }) => [
                                styles.thumbWrapper,
                                pressed && styles.pressed,
                            ]}
                        >
                            <Image
                                source={{ uri: receipt.uri }}
                                style={styles.thumb}
                            />
                            {receipt.note ? (
                                <Text
                                    style={styles.thumbNote}
                                    numberOfLines={1}
                                >
                                    {receipt.note}
                                </Text>
                            ) : null}
                        </Pressable>
                    ))}
                </View>
            )}

            <Modal
                visible={selected !== null}
                animationType="slide"
                presentationStyle="fullScreen"
                onRequestClose={() => {
                    void closeViewer();
                }}
            >
                <SafeAreaView style={styles.viewer}>
                    <KeyboardAvoidingView
                        style={styles.viewer}
                        behavior={Platform.OS === "ios" ? "padding" : undefined}
                    >
                        <View style={styles.viewerHeader}>
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Close"
                                onPress={() => {
                                    void closeViewer();
                                }}
                                style={styles.iconButton}
                            >
                                <MaterialCommunityIcons
                                    name="close"
                                    size={24}
                                    color="#FFFFFF"
                                />
                            </Pressable>

                            <Text style={styles.viewerTitle}>
                                {selected ? formatDate(selected.createdAt) : ""}
                            </Text>

                            <View style={styles.viewerActions}>
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel="Share receipt"
                                    onPress={() => {
                                        if (selected) {
                                            void shareReceipt(selected);
                                        }
                                    }}
                                    style={styles.iconButton}
                                >
                                    <MaterialCommunityIcons
                                        name="share-variant"
                                        size={22}
                                        color="#FFFFFF"
                                    />
                                </Pressable>
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel="Delete receipt"
                                    onPress={() => {
                                        if (selected) {
                                            confirmDelete(selected);
                                        }
                                    }}
                                    style={styles.iconButton}
                                >
                                    <MaterialCommunityIcons
                                        name="trash-can-outline"
                                        size={22}
                                        color="#FF8A80"
                                    />
                                </Pressable>
                            </View>
                        </View>

                        {selected ? (
                            <Image
                                source={{ uri: selected.uri }}
                                style={styles.fullImage}
                                resizeMode="contain"
                            />
                        ) : null}

                        <View style={styles.noteContainer}>
                            <TextInput
                                style={styles.noteInput}
                                placeholder="Add a note, e.g. Dinner at Luigi's"
                                placeholderTextColor="#98A2B3"
                                value={noteDraft}
                                onChangeText={setNoteDraft}
                                maxLength={120}
                                returnKeyType="done"
                            />
                        </View>
                    </KeyboardAvoidingView>
                </SafeAreaView>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    sectionTitle: {
        color: theme.colors.text,
        fontSize: theme.fontSize.heading,
        fontWeight: "800",
        marginBottom: theme.spacing.xs,
    },
    hint: {
        color: theme.colors.muted,
        fontSize: theme.fontSize.small,
        marginBottom: theme.spacing.md,
    },
    actions: {
        flexDirection: "row",
        gap: theme.spacing.md,
        marginBottom: theme.spacing.lg,
    },
    actionButton: {
        flex: 1,
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: theme.spacing.sm,
        borderRadius: theme.radius.md,
    },
    primaryAction: {
        backgroundColor: theme.colors.primary,
    },
    primaryActionPressed: {
        backgroundColor: theme.colors.primaryPressed,
    },
    primaryActionText: {
        color: "#FFFFFF",
        fontWeight: "700",
        fontSize: theme.fontSize.body,
    },
    secondaryAction: {
        borderWidth: 1,
        borderColor: theme.colors.primary,
        backgroundColor: theme.colors.surface,
    },
    secondaryActionPressed: {
        backgroundColor: theme.colors.primarySoft,
    },
    secondaryActionText: {
        color: theme.colors.primary,
        fontWeight: "700",
        fontSize: theme.fontSize.body,
    },
    disabled: {
        opacity: 0.6,
    },
    loader: {
        marginBottom: theme.spacing.md,
    },
    emptyCard: {
        alignItems: "center",
        gap: theme.spacing.sm,
        padding: theme.spacing.xl,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.lg,
        backgroundColor: theme.colors.surface,
    },
    emptyText: {
        color: theme.colors.muted,
        textAlign: "center",
    },
    grid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: theme.spacing.sm,
    },
    thumbWrapper: {
        width: "31.5%",
        aspectRatio: 3 / 4,
        borderRadius: theme.radius.md,
        overflow: "hidden",
        backgroundColor: theme.colors.border,
    },
    thumb: {
        width: "100%",
        height: "100%",
    },
    thumbNote: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: 6,
        paddingVertical: 4,
        backgroundColor: "rgba(16, 24, 40, 0.6)",
        color: "#FFFFFF",
        fontSize: theme.fontSize.caption,
    },
    pressed: {
        opacity: 0.7,
    },
    viewer: {
        flex: 1,
        backgroundColor: "#000000",
    },
    viewerHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
    },
    viewerTitle: {
        flex: 1,
        color: "#FFFFFF",
        textAlign: "center",
        fontWeight: "600",
    },
    viewerActions: {
        flexDirection: "row",
    },
    iconButton: {
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
    },
    fullImage: {
        flex: 1,
        width: "100%",
    },
    noteContainer: {
        padding: theme.spacing.md,
    },
    noteInput: {
        minHeight: 48,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.radius.md,
        backgroundColor: "#1D2939",
        color: "#FFFFFF",
        fontSize: theme.fontSize.body,
    },
});
