import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { guessMimeType, pickDocument, pickImage, pickPostMedia } from '../src/pickers';

// The pickers are native; the tests answer for them
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Automatic: 'automatic', Compatible: 'compatible', Current: 'current' },
}));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(),
}));

function picked(assets: Partial<ImagePicker.ImagePickerAsset>[]): ImagePicker.ImagePickerResult {
  return { canceled: false, assets: assets.map((asset) => ({ uri: 'file:///x', width: 100, height: 100, ...asset })) };
}

const CANCELED = { canceled: true, assets: null } as const;

beforeEach(() => {
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('guessMimeType', () => {
  it.each<[string, string | null, string, string | null | undefined, string]>([
    ['the type the picker gave', 'a.bin', 'file:///a.bin', 'image/png', 'image/png'],
    ['the non-standard image/jpg as image/jpeg', 'a.jpg', 'file:///a.jpg', 'IMAGE/JPG', 'image/jpeg'],
    ['the type of a data: uri', null, 'data:image/webp;base64,AAAA', null, 'image/webp'],
    ['the extension of the name', 'IMG_0001.HEIC', 'file:///x', null, 'image/heic'],
    ['the extension of the uri, without its query', null, 'https://cdn/clip.mov?token=1', undefined, 'video/quicktime'],
    ['an unknown extension as a generic file', 'notes.txt', 'file:///notes.txt', '', 'application/octet-stream'],
  ])('uses %s', (_case, name, uri, given, mime) => {
    expect(guessMimeType(name, uri, given)).toBe(mime);
  });
});

describe('pickPostMedia (FR-63)', () => {
  it('opens the system picker for photos and videos, up to the room left, without asking for photo access', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue(picked([{ uri: 'file:///a.jpg', fileName: 'a.jpg', mimeType: 'image/jpeg', fileSize: 1000, type: 'image' }]));

    await pickPostMedia(3);

    // The system picker hands over only what the user taps, so no library permission is needed
    expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(
      expect.objectContaining({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, selectionLimit: 3 }),
    );
  });

  it('asks iOS for JPEG copies of HEIC photos, which the server refuses (NFR-21)', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue(CANCELED);

    await pickPostMedia(10);
    await pickImage();

    for (const [options] of jest.mocked(ImagePicker.launchImageLibraryAsync).mock.calls) {
      expect(options).toEqual(
        expect.objectContaining({
          preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        }),
      );
    }
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(2);
  });

  it('gives each file its kind, name, type and size', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue(
      picked([
        { uri: 'file:///cache/IMG_1.jpg', fileName: 'IMG_1.jpg', mimeType: 'image/jpeg', fileSize: 2048, type: 'image' },
        // No name, type or size: the name and type come from the uri
        { uri: 'file:///cache/ABC.mov', type: 'video' },
        // A video recognised by its type alone
        { uri: 'file:///cache/clip', mimeType: 'video/mp4', fileSize: 5000 },
      ]),
    );

    await expect(pickPostMedia(10)).resolves.toEqual([
      { uri: 'file:///cache/IMG_1.jpg', name: 'IMG_1.jpg', mimeType: 'image/jpeg', size: 2048, file: undefined, kind: 'image' },
      { uri: 'file:///cache/ABC.mov', name: 'ABC.mov', mimeType: 'video/quicktime', size: null, file: undefined, kind: 'video' },
      { uri: 'file:///cache/clip', name: 'video-3.mp4', mimeType: 'video/mp4', size: 5000, file: undefined, kind: 'video' },
    ]);
  });

  it('gives every picked file, also past the room left, so the composer can say what did not fit', async () => {
    // Some Android pickers ignore selectionLimit
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue(
      picked([{ uri: 'file:///1.jpg' }, { uri: 'file:///2.jpg' }, { uri: 'file:///3.jpg' }]),
    );

    const files = await pickPostMedia(2);

    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ selectionLimit: 2 }));
    expect(Array.isArray(files) ? files.map((file) => file.name) : files).toEqual(['1.jpg', '2.jpg', '3.jpg']);
  });

  it('gives null when the user cancels', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue(CANCELED);

    await expect(pickPostMedia(10)).resolves.toBeNull();
  });

  it('opens the picker on the web too', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue(CANCELED);

    await pickPostMedia(10);

    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled();
  });
});

describe('pickImage (club logo, FR-42)', () => {
  it('opens the library for one square image', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue(picked([{ uri: 'file:///cache/logo.png', fileSize: 900 }]));

    await expect(pickImage()).resolves.toEqual({ uri: 'file:///cache/logo.png', name: 'logo.png', mimeType: 'image/png', size: 900, file: undefined });

    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1] }));
    expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
  });

  it('gives null when the user cancels', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue(CANCELED);

    await expect(pickImage()).resolves.toBeNull();
  });
});

describe('pickDocument (club proof, FR-23)', () => {
  it('opens the document picker for the given types and gives the file', async () => {
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///cache/approval.pdf', name: 'approval.pdf', mimeType: 'application/pdf', size: 245760, lastModified: 0 }],
    } as DocumentPicker.DocumentPickerResult);

    await expect(pickDocument(['application/pdf', 'image/png'])).resolves.toEqual({
      uri: 'file:///cache/approval.pdf',
      name: 'approval.pdf',
      mimeType: 'application/pdf',
      size: 245760,
      file: undefined,
    });

    expect(DocumentPicker.getDocumentAsync).toHaveBeenCalledWith({ type: ['application/pdf', 'image/png'], copyToCacheDirectory: true, multiple: false });
  });

  it('gives null when the user cancels', async () => {
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({ canceled: true, assets: null } as DocumentPicker.DocumentPickerResult);

    await expect(pickDocument(['application/pdf'])).resolves.toBeNull();
  });
});
