import { Directory, File, Paths } from "expo-file-system";

/**
 * Receipt photos are stored only on this device, in the app's document
 * directory (not cache, so the OS will not clean them up):
 *
 *   <document>/receipts/group-<id>/index.json
 *   <document>/receipts/group-<id>/<receiptId>.jpg
 */

export type Receipt = {
    id: string;
    fileName: string;
    createdAt: string;
    note: string;
    /** Local file:// URI, ready for <Image source={{ uri }} />. */
    uri: string;
};

type StoredReceipt = Omit<Receipt, "uri">;

function groupDirectory(groupId: string) {
    return new Directory(Paths.document, "receipts", `group-${groupId}`);
}

function indexFile(groupId: string) {
    return new File(groupDirectory(groupId), "index.json");
}

function ensureGroupDirectory(groupId: string) {
    groupDirectory(groupId).create({
        intermediates: true,
        idempotent: true,
    });
}

async function readIndex(groupId: string): Promise<StoredReceipt[]> {
    const file = indexFile(groupId);

    if (!file.exists) {
        return [];
    }

    try {
        const parsed = JSON.parse(await file.text()) as unknown;
        return Array.isArray(parsed) ? (parsed as StoredReceipt[]) : [];
    } catch {
        return [];
    }
}

async function writeIndex(groupId: string, receipts: StoredReceipt[]) {
    ensureGroupDirectory(groupId);

    const file = indexFile(groupId);

    if (!file.exists) {
        file.create();
    }

    await file.write(JSON.stringify(receipts));
}

function toReceipt(groupId: string, stored: StoredReceipt): Receipt {
    return {
        ...stored,
        uri: new File(groupDirectory(groupId), stored.fileName).uri,
    };
}

function getExtension(uri: string, mimeType?: string | null) {
    if (mimeType === "image/png") {
        return "png";
    }

    if (mimeType === "image/heic") {
        return "heic";
    }

    const match = /\.([a-zA-Z0-9]{2,5})(?:\?.*)?$/.exec(uri);
    return match ? match[1].toLowerCase() : "jpg";
}

/** Newest first. Entries whose image file has gone missing are skipped. */
export async function listReceipts(groupId: string): Promise<Receipt[]> {
    const stored = await readIndex(groupId);
    const directory = groupDirectory(groupId);

    return stored
        .filter((item) => new File(directory, item.fileName).exists)
        .sort(
            (first, second) =>
                new Date(second.createdAt).getTime() -
                new Date(first.createdAt).getTime()
        )
        .map((item) => toReceipt(groupId, item));
}

/**
 * Copies picked/captured images into permanent app storage.
 * The picker returns files in a temporary cache folder.
 */
export async function addReceipts(
    groupId: string,
    images: { uri: string; mimeType?: string | null }[]
): Promise<Receipt[]> {
    ensureGroupDirectory(groupId);

    const directory = groupDirectory(groupId);
    const stored = await readIndex(groupId);
    const added: StoredReceipt[] = [];

    for (const [index, image] of images.entries()) {
        const id = `${Date.now().toString(36)}-${index}-${Math.random()
            .toString(36)
            .slice(2, 8)}`;
        const fileName = `${id}.${getExtension(image.uri, image.mimeType)}`;

        await new File(image.uri).copy(new File(directory, fileName));

        added.push({
            id,
            fileName,
            createdAt: new Date().toISOString(),
            note: "",
        });
    }

    await writeIndex(groupId, [...stored, ...added]);

    return added.map((item) => toReceipt(groupId, item));
}

export async function updateReceiptNote(
    groupId: string,
    receiptId: string,
    note: string
) {
    const stored = await readIndex(groupId);

    await writeIndex(
        groupId,
        stored.map((item) =>
            item.id === receiptId ? { ...item, note } : item
        )
    );
}

export async function deleteReceipt(groupId: string, receiptId: string) {
    const stored = await readIndex(groupId);
    const target = stored.find((item) => item.id === receiptId);

    if (target) {
        const file = new File(groupDirectory(groupId), target.fileName);

        if (file.exists) {
            file.delete();
        }
    }

    await writeIndex(
        groupId,
        stored.filter((item) => item.id !== receiptId)
    );
}
