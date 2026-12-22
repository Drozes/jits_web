import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { labDir } from "./lab-log";

/**
 * Files the background upload lab uploads (bead jits-oibe.4): a video picked
 * from the photo library, copied into `Documents/bg-upload-lab/` (the
 * picker's copy sits in the purgeable cache, which a background transfer
 * must not depend on), or a generated test file of a fixed size.
 *
 * Only native modules already in App Store build 1.1 (29) are used:
 * `expo-file-system` 19.0.22 and `expo-image-picker` 17.0.11.
 */

export interface LabFile {
  uri: string;
  name: string;
  bytes: number;
  source: "picked" | "generated";
}

export const TEST_FILE_SIZES_MB = [75, 400] as const;
export type TestFileSizeMb = (typeof TEST_FILE_SIZES_MB)[number];

const MIB = 1024 * 1024;
/** One write per MiB: the JS heap never holds more than this of the file. */
export const TEST_FILE_CHUNK_BYTES = MIB;

/**
 * The bytes of chunk `index`: a fixed pattern seeded by the index, so the
 * same size always produces the same file (byte-for-byte comparable with
 * what lands in the bucket) and no two chunks are identical.
 */
export function testFileChunk(index: number, length: number = TEST_FILE_CHUNK_BYTES): Uint8Array {
  // `length` is a multiple of 4 for every real chunk; round up and trim.
  const words = new Uint32Array(Math.ceil(length / 4));
  let x = (Math.imul(index + 1, 2654435761) >>> 0) || 1;
  for (let i = 0; i < words.length; i++) {
    // xorshift32, one word at a time: cheap, deterministic, not compressible to nothing.
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    words[i] = x >>> 0;
  }
  return new Uint8Array(words.buffer, 0, length);
}

export function testFileName(sizeMb: number): string {
  return `test-${sizeMb}mb.bin`;
}

/** The generated file of this size, if it is already on disk at full size. */
export function existingTestFile(sizeMb: number): LabFile | null {
  const file = new File(labDir(), testFileName(sizeMb));
  if (!file.exists || file.size !== sizeMb * MIB) return null;
  return { uri: file.uri, name: file.name, bytes: sizeMb * MIB, source: "generated" };
}

/**
 * Write `Documents/bg-upload-lab/test-<size>mb.bin` in 1 MiB chunks,
 * yielding to the event loop between chunks so the screen keeps drawing.
 * Reuses a complete file already on disk.
 */
export async function generateTestFile(
  sizeMb: number,
  onProgress?: (writtenMb: number) => void,
  yieldEvery: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 0)),
): Promise<LabFile> {
  const existing = existingTestFile(sizeMb);
  if (existing) return existing;
  const file = new File(labDir(), testFileName(sizeMb));
  if (file.exists) file.delete();
  file.create();
  const handle = file.open();
  try {
    for (let i = 0; i < sizeMb; i++) {
      handle.writeBytes(testFileChunk(i));
      onProgress?.(i + 1);
      await yieldEvery();
    }
  } finally {
    handle.close();
  }
  return { uri: file.uri, name: file.name, bytes: sizeMb * MIB, source: "generated" };
}

/**
 * Library picker options: one video, the original representation where iOS
 * can give it (no transcode, so a 1 GB clip stays 1 GB), no editing. The
 * system picker (PHPicker) needs no photo library permission.
 */
export const LAB_VIDEO_PICK_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["videos"],
  allowsEditing: false,
  allowsMultipleSelection: false,
  preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
  videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
  quality: 1,
};

/** Pick one video and copy it into the lab folder. Null when the picker was cancelled. */
export async function pickLabVideo(now: number = Date.now()): Promise<LabFile | null> {
  const result = await ImagePicker.launchImageLibraryAsync(LAB_VIDEO_PICK_OPTIONS);
  const asset = result.canceled ? null : (result.assets?.[0] ?? null);
  if (!asset) return null;
  const source = new File(asset.uri);
  const ext = (asset.uri.split("?")[0].split(".").pop() ?? "mov").toLowerCase();
  const dest = new File(labDir(), `picked-${now}.${ext}`);
  if (dest.exists) dest.delete();
  source.copy(dest);
  return { uri: dest.uri, name: dest.name, bytes: dest.size ?? 0, source: "picked" };
}

/** Delete every picked copy and generated test file (the log stays). */
export function deleteLabFiles(): number {
  let removed = 0;
  for (const entry of labDir().list()) {
    if (entry instanceof File && (entry.name.startsWith("picked-") || entry.name.startsWith("test-"))) {
      entry.delete();
      removed++;
    }
  }
  return removed;
}
