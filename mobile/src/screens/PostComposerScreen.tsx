import { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '../api/client';
import type { ClubCategory, ClubKind } from '../api/discover';
import {
  createPost,
  fetchMyClubRole,
  fetchPost,
  mediaProblem,
  POST_BODY_MAX,
  POST_MEDIA_MAX,
  updatePost,
  uploadPostMedia,
  type MediaItem,
  type MediaKind,
  type PickedMedia,
} from '../api/posts';
import { fetchMyClubs } from '../api/users';
import { ChoiceChips } from '../components/Badges';
import { ClubBadge } from '../components/ClubBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import { FeedbackText, ProgressBar, StateView } from '../components/Feedback';
import ScreenHeader from '../components/ScreenHeader';
import { Button, DecorativeIcon, TextField } from '../components/ui';
import { useLeaveGuard } from '../context/LeaveGuard';
import { useAction } from '../hooks/useAction';
import { useAnnouncement } from '../hooks/useAnnouncement';
import { useRemoteData } from '../hooks/useRemoteData';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { pickPostMedia } from '../pickers';
import { colors, contentMaxWidth, fontSize, fontWeight, radii, scene, spacing } from '../theme';

type Props =
  | { mode: 'create'; clubId?: number; onSaved: (postId: number) => void; onCancel: () => void; onSessionEnded: (message: string) => void }
  | { mode: 'edit'; postId: number; onSaved: (postId: number) => void; onCancel: () => void; onSessionEnded: (message: string) => void };

type PostingClub = { id: number; name: string; logo_url: string | null; category: ClubCategory; kind: ClubKind };

type Loaded = { clubs: PostingClub[]; body: string; media: MediaItem[] };

// A photo or video of the post: already uploaded (`item`), or picked and waiting for Publish
type Entry = { key: string; kind: MediaKind; preview: string; item: MediaItem | null; file: PickedMedia | null };

let nextKey = 0;
const newKey = () => `media-${++nextKey}`;

async function load(props: Props): Promise<Loaded> {
  if (props.mode === 'create') {
    const mine = await fetchMyClubs();
    const clubs = mine.memberships
      .filter((membership) => membership.role === 'captain' || membership.role === 'manager')
      .map((membership) => membership.club);
    return { clubs, body: '', media: [] };
  }
  const post = await fetchPost(props.postId);
  // Without the storage ids, saving would delete the post's files
  if (post.media.some((media) => media.public_id === undefined)) {
    throw new ApiError(502, 'The server sent an unexpected answer. Try again.');
  }
  const role = await fetchMyClubRole(post.club_id);
  const canManage = role === 'captain' || role === 'manager';
  return {
    clubs: canManage && post.club ? [post.club] : [],
    body: post.body ?? '',
    media: [...post.media]
      .sort((a, b) => a.position - b.position)
      .map((media) => ({ media_type: media.media_type, url: media.url, public_id: media.public_id ?? null })),
  };
}

// New post or edit (M-08, FR-63 to FR-66): text, photos and videos, or both, on behalf of a
// club the user is Captain or Manager of. Files go straight to media storage with a progress
// bar each (FR-65) when the post is published; a file of the wrong type or size is refused
// before it uploads (FR-64).
export default function PostComposerScreen(props: Props) {
  const { onSaved, onCancel, onSessionEnded } = props;
  const insets = useSafeInsets();
  const key = props.mode === 'create' ? 'post-new' : `post-edit-${props.postId}`;
  const { state, retry } = useRemoteData<Loaded>(key, () => load(props), onSessionEnded);
  const action = useAction(onSessionEnded);

  const [clubId, setClubId] = useState<number | null>(null);
  const [body, setBody] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [uploading, setUploading] = useState<{ key: string; progress: number } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ body?: string; media?: string }>({});
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // The club choice is only flagged once the user tries to publish, not on arrival
  const [triedPublish, setTriedPublish] = useState(false);
  const filled = useRef(false);

  const loaded = state.status === 'ready' ? state.data : null;

  useEffect(() => {
    if (!loaded || filled.current) return;
    filled.current = true;
    setBody(loaded.body);
    setEntries(
      loaded.media.map((item) => ({ key: newKey(), kind: item.media_type, preview: item.url, item, file: null })),
    );
    const wanted = props.mode === 'create' ? props.clubId : undefined;
    const chosen = loaded.clubs.find((club) => club.id === wanted) ?? (loaded.clubs.length === 1 ? loaded.clubs[0] : null);
    setClubId(chosen?.id ?? null);
  }, [loaded, props]);

  useAnnouncement(errors.body || errors.media);

  const publishing = action.busy === 'publish';
  const room = POST_MEDIA_MAX - entries.length;
  const tooLong = body.trim().length > POST_BODY_MAX;
  const dirty =
    loaded !== null &&
    (body !== loaded.body ||
      entries.length !== loaded.media.length ||
      entries.some((entry, index) => entry.item?.url !== loaded.media[index]?.url));

  // Swiping back, the Android back button or the browser's back cannot drop a draft or stop an
  // upload: while publishing nothing happens, with changes the Discard dialog opens
  const leaveAfterDiscard = useRef<() => void>(onCancel);
  const release = useLeaveGuard(publishing || dirty, (leave) => {
    if (publishing) return;
    leaveAfterDiscard.current = leave;
    setConfirmDiscard(true);
  });

  async function addMedia() {
    if (room <= 0) return;
    let picked: Awaited<ReturnType<typeof pickPostMedia>>;
    try {
      picked = await pickPostMedia(room);
    } catch {
      // The picker itself failed to open (e.g. the photo library is unavailable)
      setErrors((current) => ({ ...current, media: 'Could not open your photos and videos. Try again.' }));
      return;
    }
    if (!picked) return;
    const problems: string[] = [];
    const accepted: Entry[] = [];
    for (const file of picked) {
      const problem = mediaProblem(file);
      if (problem) problems.push(problem);
      else accepted.push({ key: newKey(), kind: file.kind, preview: file.uri, item: null, file });
    }
    const fits = accepted.slice(0, Math.max(0, room));
    const left = accepted.length - fits.length;
    if (left > 0) {
      problems.push(
        `A post holds at most ${POST_MEDIA_MAX} photos and videos: ${left} ${left === 1 ? 'was' : 'were'} not added.`,
      );
    }
    setEntries((current) => [...current, ...fits].slice(0, POST_MEDIA_MAX));
    setErrors((current) => ({ ...current, media: problems.length ? problems.join('\n') : undefined }));
  }

  function removeEntry(key: string) {
    setEntries((current) => current.filter((entry) => entry.key !== key));
    if (failedKey === key) setFailedKey(null);
  }

  function validate() {
    const next: { body?: string; media?: string } = {};
    if (tooLong) next.body = `A post can be at most ${POST_BODY_MAX} characters`;
    if (!body.trim() && entries.length === 0) next.body = 'Write something or add a photo or video';
    if (entries.length > POST_MEDIA_MAX) next.media = `At most ${POST_MEDIA_MAX} photos and videos`;
    return next;
  }

  async function publish() {
    const problems = validate();
    setErrors(problems);
    setTriedPublish(true);
    if (problems.body || problems.media || clubId === null) return;
    setFailedKey(null);
    const result = await action.run('publish', async () => {
      // Uploads the new files one by one; a file that already went up is not sent again
      const items: MediaItem[] = [];
      for (const entry of entries) {
        if (entry.item) {
          items.push(entry.item);
          continue;
        }
        if (!entry.file) continue;
        setUploading({ key: entry.key, progress: 0 });
        try {
          const item = await uploadPostMedia(entry.file, (progress) => setUploading({ key: entry.key, progress }));
          items.push(item);
          setEntries((current) => current.map((each) => (each.key === entry.key ? { ...each, item } : each)));
        } catch (err) {
          if (!(err instanceof ApiError && err.status === 401)) setFailedKey(entry.key);
          throw err;
        } finally {
          setUploading(null);
        }
      }
      const input = { body: body.trim() || null, media: items };
      const post = props.mode === 'create' ? await createPost(clubId, input) : await updatePost(props.postId, input);
      return post.id;
    });
    if (result !== undefined) {
      release();
      onSaved(result);
    }
  }

  function cancel() {
    if (publishing) return;
    if (dirty) {
      leaveAfterDiscard.current = onCancel;
      setConfirmDiscard(true);
    } else onCancel();
  }

  const clubs = loaded?.clubs ?? [];
  const chosenClub = clubs.find((club) => club.id === clubId) ?? null;
  const ready = loaded !== null && clubs.length > 0;

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={props.mode === 'create' ? 'New post' : 'Edit post'}
        onBack={cancel}
        backIcon="x"
        backLabel="Cancel"
        backDisabled={publishing}
        right={
          ready ? (
            <Button
              title={props.mode === 'create' ? 'Publish' : 'Save'}
              variant="sand"
              loading={publishing}
              onPress={() => void publish()}
            />
          ) : null
        }
      />
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
          keyboardShouldPersistTaps="handled"
        >
          <StateView state={state} onRetry={retry} loadingLabel="Loading" missingText="This post does not exist or was deleted." />
          {loaded && clubs.length === 0 ? (
            <Text style={styles.error}>
              {props.mode === 'create'
                ? 'Only the Captain and Managers of a club can post. You do not manage a club yet.'
                : 'Only the Captain and Managers of the club can edit this post.'}
            </Text>
          ) : null}

          {ready ? (
            <>
              {clubs.length > 1 && props.mode === 'create' ? (
                <ChoiceChips
                  label="Posting as"
                  choices={clubs.map((club) => ({ value: String(club.id), label: club.name }))}
                  value={clubId === null ? null : String(clubId)}
                  onChange={(value) => setClubId(Number(value))}
                  error={triedPublish && clubId === null ? 'Choose the club to post as' : undefined}
                  scroll
                />
              ) : chosenClub ? (
                <View style={styles.postingAs}>
                  <ClubBadge club={chosenClub} size={36} />
                  <Text style={styles.postingAsText} numberOfLines={1}>
                    Posting as <Text style={styles.strong}>{chosenClub.name}</Text>
                  </Text>
                </View>
              ) : null}

              <TextField
                label="Text"
                value={body}
                onChangeText={(text) => {
                  setBody(text);
                  if (errors.body) setErrors((current) => ({ ...current, body: undefined }));
                }}
                placeholder="Share news, photos or videos with your members and followers"
                multiline
                textAlignVertical="top"
                style={styles.multiline}
                error={errors.body || (tooLong ? `At most ${POST_BODY_MAX} characters` : undefined)}
                editable={!publishing}
              />
              <Text style={[styles.counter, tooLong && styles.counterOver]}>
                {body.trim().length}/{POST_BODY_MAX}
              </Text>

              <View style={styles.mediaHead}>
                <Text style={styles.label}>Photos and videos</Text>
                <Text style={styles.muted}>
                  {entries.length}/{POST_MEDIA_MAX}
                </Text>
              </View>
              <Text style={styles.hint}>Photos: JPEG, PNG or WebP up to 10 MB. Videos: MP4 or MOV up to 50 MB.</Text>

              {entries.length > 0 ? (
                <View style={styles.grid}>
                  {entries.map((entry, index) => (
                    <MediaTile
                      key={entry.key}
                      entry={entry}
                      number={index + 1}
                      progress={uploading?.key === entry.key ? uploading.progress : null}
                      failed={failedKey === entry.key}
                      disabled={publishing}
                      onRemove={() => removeEntry(entry.key)}
                    />
                  ))}
                </View>
              ) : null}

              {errors.media ? (
                <Text style={styles.error} accessibilityLiveRegion="polite" role="alert">
                  {errors.media}
                </Text>
              ) : null}

              <Button
                title={room > 0 ? 'Add photos or videos' : `You added the most (${POST_MEDIA_MAX})`}
                variant="outline"
                icon="image"
                disabled={room <= 0 || publishing}
                onPress={() => void addMedia()}
              />

              <FeedbackText feedback={action.feedback} />
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmDialog
        visible={confirmDiscard}
        title={props.mode === 'create' ? 'Discard this post?' : 'Discard your changes?'}
        message={props.mode === 'create' ? 'What you wrote and the files you added are not kept.' : 'The post stays as it was.'}
        confirmLabel="Discard"
        destructive
        onConfirm={() => {
          setConfirmDiscard(false);
          release();
          leaveAfterDiscard.current();
        }}
        onCancel={() => setConfirmDiscard(false)}
      />
    </View>
  );
}

function MediaTile({
  entry,
  number,
  progress,
  failed,
  disabled,
  onRemove,
}: {
  entry: Entry;
  number: number;
  progress: number | null;
  failed: boolean;
  disabled: boolean;
  onRemove: () => void;
}) {
  const what = entry.kind === 'image' ? 'photo' : 'video';
  const label = `${entry.kind === 'image' ? 'Photo' : 'Video'} ${number}`;
  // A picked video has no picture to show before it uploads
  const showImage = entry.kind === 'image';
  return (
    <View style={styles.tileWrap}>
      <View style={[styles.tile, failed && styles.tileFailed]}>
        {showImage ? (
          <Image source={{ uri: entry.preview }} style={styles.tileImage} accessibilityLabel={label} />
        ) : (
          <View style={styles.tileVideo} accessible accessibilityLabel={label}>
            <DecorativeIcon name="film" size={28} color={colors.onPrimary} />
          </View>
        )}
        {!disabled ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${what} ${number}`}
            onPress={onRemove}
            hitSlop={8}
            style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
          >
            <DecorativeIcon name="x" size={16} color={colors.onPrimary} />
          </Pressable>
        ) : null}
      </View>
      {progress !== null ? <ProgressBar fraction={progress} label={label} /> : null}
      {failed ? <Text style={styles.tileError}>Upload failed</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center', padding: spacing.md, gap: spacing.sm },
  postingAs: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, marginBottom: spacing.xs },
  postingAsText: { flex: 1, fontSize: fontSize.subtitle, color: colors.muted },
  strong: { fontWeight: fontWeight.bold, color: colors.text },
  multiline: { minHeight: 160, paddingTop: 12 },
  counter: { alignSelf: 'flex-end', marginTop: -spacing.sm, fontSize: fontSize.caption, color: colors.muted },
  counterOver: { color: colors.error, fontWeight: fontWeight.bold },
  mediaHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: spacing.sm },
  label: { fontSize: fontSize.subtitle, fontWeight: fontWeight.bold, color: colors.text },
  muted: { fontSize: fontSize.label, color: colors.muted },
  hint: { fontSize: fontSize.caption, color: colors.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tileWrap: { width: '31%', gap: 4 },
  tile: { aspectRatio: 1, borderRadius: radii.control, overflow: 'hidden', backgroundColor: colors.wash },
  tileFailed: { borderWidth: 2, borderColor: colors.error },
  tileImage: { width: '100%', height: '100%' },
  tileVideo: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: scene.background },
  remove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 42, 40, 0.8)',
  },
  tileError: { fontSize: fontSize.caption, color: colors.error },
  error: { fontSize: fontSize.label, color: colors.error },
  pressed: { opacity: 0.7 },
});
