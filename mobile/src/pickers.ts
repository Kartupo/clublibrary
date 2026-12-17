import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import type { PickedMedia } from './api/posts';
import type { PickedFile } from './api/uploads';

// Choosing photos, videos and documents. A picker can be cancelled (null); otherwise it
// gives files with a known type, name and size. The system photo pickers (iOS 11+, Android's
// photo picker) only hand over what the user taps, so no photo-library permission is asked.

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  gif: 'image/gif',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
};

export function guessMimeType(name: string | null | undefined, uri: string, given?: string | null): string {
  const direct = (given ?? '').trim().toLowerCase();
  if (direct) return direct === 'image/jpg' ? 'image/jpeg' : direct;
  const dataMatch = /^data:([a-z]+\/[a-z0-9.+-]+);/i.exec(uri);
  if (dataMatch) return dataMatch[1].toLowerCase();
  const ext = (name || uri).split('?')[0].split('#')[0].split('.').pop()?.toLowerCase() ?? '';
  return EXT_TO_MIME[ext] ?? 'application/octet-stream';
}

function fileNameFor(name: string | null | undefined, uri: string, fallback: string) {
  if (name) return name;
  const last = uri.split('?')[0].split('/').pop();
  return last && last.includes('.') ? last : fallback;
}

// One image, e.g. a club logo (cropped square)
export async function pickImage(): Promise<PickedFile | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.85,
    // iPhones store photos as HEIC, which the server refuses: ask iOS for a JPEG copy instead
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  const asset = result.canceled ? null : result.assets?.[0];
  if (!asset) return null;
  const name = fileNameFor(asset.fileName, asset.uri, 'image.jpg');
  return {
    uri: asset.uri,
    name,
    mimeType: guessMimeType(name, asset.uri, asset.mimeType ?? asset.file?.type),
    size: asset.fileSize ?? asset.file?.size ?? null,
    file: asset.file,
  };
}

// Photos and videos for a post (FR-63): several at once, up to `limit`
export async function pickPostMedia(limit: number): Promise<PickedMedia[] | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images', 'videos'],
    allowsMultipleSelection: true,
    selectionLimit: Math.max(1, limit),
    quality: 0.85,
    // iPhones store photos as HEIC, which the server refuses: ask iOS for a JPEG copy instead
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (result.canceled || !result.assets?.length) return null;
  // The picker keeps to `limit`, but some Android pickers ignore it: every picked file is given
  // back, and the composer says how many did not fit (FR-64)
  return result.assets.map((asset, index) => {
    const isVideo = asset.type === 'video' || (asset.mimeType ?? '').startsWith('video/');
    const name = fileNameFor(asset.fileName, asset.uri, isVideo ? `video-${index + 1}.mp4` : `photo-${index + 1}.jpg`);
    return {
      uri: asset.uri,
      name,
      mimeType: guessMimeType(name, asset.uri, asset.mimeType ?? asset.file?.type),
      size: asset.fileSize ?? asset.file?.size ?? null,
      file: asset.file,
      kind: isVideo ? 'video' : 'image',
    };
  });
}

// One document of the given types, e.g. a club request's proof (FR-23)
export async function pickDocument(types: readonly string[]): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: [...types], copyToCacheDirectory: true, multiple: false });
  const asset = result.canceled ? null : result.assets?.[0];
  if (!asset) return null;
  const name = fileNameFor(asset.name, asset.uri, 'proof');
  return {
    uri: asset.uri,
    name,
    mimeType: guessMimeType(name, asset.uri, asset.mimeType ?? asset.file?.type),
    size: asset.size ?? asset.file?.size ?? null,
    file: asset.file,
  };
}
