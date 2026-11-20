import { Track } from '../../types/music';
import { MMKVService, StorageKeys } from '../storage/mmkvStorage';
import { DatabaseService } from '../storage/database';

// Dynamically resolve modern Expo Audio (Expo SDK 58+)
let ExpoAudioModule: any = null;
try {
  ExpoAudioModule = require('expo-audio');
} catch {
  ExpoAudioModule = null;
}

let isPlayerInitialized = false;
let expoAudioPlayerInstance: any = null;
let onStatusUpdateCallback: ((status: { isPlaying: boolean; position: number; duration: number }) => void) | null = null;
let onPlaybackFinishedCallback: (() => void) | null = null;
let lastTrackFinishedTimestamp = 0;
let currentPlayRequestId = 0;

export const PlayerManager = {
  isUsingExpoGo: false,

  setOnStatusUpdate(cb: (status: { isPlaying: boolean; position: number; duration: number }) => void) {
    onStatusUpdateCallback = cb;
  },

  setOnPlaybackFinished(cb: () => void) {
    onPlaybackFinishedCallback = cb;
  },

  async initialize(): Promise<void> {
    if (isPlayerInitialized) return;

    if (ExpoAudioModule?.setAudioModeAsync) {
      try {
        await ExpoAudioModule.setAudioModeAsync({
          playsInSilentMode: true,
          interruptionMode: 'doNotMix',
          shouldPlayInBackground: true,
          shouldRouteThroughEarpiece: false,
        });
      } catch (err) {
        console.warn('setAudioModeAsync warning:', err);
      }
    }

    if (ExpoAudioModule?.setIsAudioActiveAsync) {
      try {
        await ExpoAudioModule.setIsAudioActiveAsync(true);
      } catch {}
    }

    isPlayerInitialized = true;
  },

  async playTrack(track: Track, queueList?: Track[]): Promise<void> {
    const requestId = ++currentPlayRequestId;

    // 1. IMMEDIATELY pause and silence any previously playing audio!
    // Ensures the old song stops instantly the exact millisecond the user taps a new song.
    if (expoAudioPlayerInstance) {
      try {
        if (typeof expoAudioPlayerInstance.clearLockScreenControls === 'function') {
          expoAudioPlayerInstance.clearLockScreenControls();
        }
        expoAudioPlayerInstance.pause();
        if (typeof expoAudioPlayerInstance.release === 'function') {
          expoAudioPlayerInstance.release();
        }
      } catch {}
      expoAudioPlayerInstance = null;
    }

    await this.initialize();

    let finalPlayUrl = track.url;

    // Check if song has been saved offline locally on disk
    if (!finalPlayUrl.startsWith('file://')) {
      try {
        const offlineSong = await DatabaseService.getOfflineSong(track.id);
        if (offlineSong?.url && offlineSong.url.startsWith('file://')) {
          finalPlayUrl = offlineSong.url;
        }
      } catch {}
    }

    // For remote tracks, stream directly through local high-speed proxy (eliminates Google CDN IP throttling)
    if (!finalPlayUrl.startsWith('file://') && track.url.includes('/api/stream')) {
      finalPlayUrl = track.url;
    }

    // If user tapped a different track while this was resolving, cancel immediately!
    if (requestId !== currentPlayRequestId) {
      return;
    }

    // Pre-warm the NEXT 2 tracks in queue for zero-delay instant switching
    if (queueList && queueList.length > 0) {
      const currentIdx = queueList.findIndex((t) => t.id === track.id);
      if (currentIdx !== -1) {
        const prewarmCandidates = [queueList[currentIdx + 1], queueList[currentIdx + 2]].filter(Boolean);
        for (let i = 0; i < prewarmCandidates.length; i++) {
          const nextTrack = prewarmCandidates[i];
          if (nextTrack?.url && nextTrack.url.includes('/api/stream') && !nextTrack.url.startsWith('file://')) {
            const nextResolveEndpoint = nextTrack.url.replace('/api/stream', '/api/resolve');
            setTimeout(() => {
              fetch(nextResolveEndpoint, { headers: { Accept: 'application/json' } }).catch(() => {});
            }, 300 * (i + 1));
          }
        }
      }
    }

    // Modern Expo Audio (Universal: works on both standalone APK & dev environments)
    if (ExpoAudioModule?.createAudioPlayer) {
      if (requestId !== currentPlayRequestId) return;
      try {
        const player = ExpoAudioModule.createAudioPlayer(finalPlayUrl, { updateInterval: 500 });
        if (requestId !== currentPlayRequestId) {
          try {
            player.pause();
            if (typeof player.release === 'function') player.release();
          } catch {}
          return;
        }
        player.play();

        // Android & iOS Lockscreen Media Notification
        if (typeof player.setActiveForLockScreen === 'function') {
          try {
            player.setActiveForLockScreen(
              true,
              {
                title: track.title,
                artist: `${track.artist} • Vemodra`,
                albumTitle: track.album ? `${track.album} • Vemodra` : 'Vemodra Music',
                artworkUrl:
                  track.artwork ||
                  'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=500&q=80',
              },
              {
                showNextTrack: true,
                showPreviousTrack: true,
                showSeekForward: true,
                showSeekBackward: true,
              }
            );
          } catch (e) {
            console.warn('[PlayerManager] setActiveForLockScreen warning:', e);
          }
        }

        // Listen for status updates & auto-advance on track completion
        if (typeof player.addListener === 'function') {
          player.addListener('playbackStatusUpdate', (status: any) => {
            const currentTime = status.currentTime || 0;
            const trackDuration = status.duration || track.duration;
            onStatusUpdateCallback?.({
              isPlaying: Boolean(status.playing),
              position: currentTime,
              duration: trackDuration,
            });

            // Check if audio finished playing
            const isFinished = Boolean(
              status.didJustFinish ||
              (trackDuration > 8 && currentTime >= trackDuration - 0.75)
            );
            if (isFinished) {
              const now = Date.now();
              if (now - lastTrackFinishedTimestamp > 2500) {
                lastTrackFinishedTimestamp = now;
                onPlaybackFinishedCallback?.();
              }
            }
          });
        }

        expoAudioPlayerInstance = player;
      } catch (err) {
        console.warn('Expo Audio playback warning:', err);
      }
    }

    MMKVService.setObject(StorageKeys.LAST_PLAYED_TRACK, track);
    DatabaseService.recordHistory(track).catch(() => {});
  },

  async togglePlayPause(isPlaying: boolean): Promise<void> {
    if (expoAudioPlayerInstance) {
      try {
        if (isPlaying) {
          expoAudioPlayerInstance.pause();
        } else {
          expoAudioPlayerInstance.play();
        }
      } catch {}
    }
  },

  async skipToNext(): Promise<void> {
    // Handled by caller via queue advance
  },

  async skipToPrevious(): Promise<void> {
    // Handled by caller via queue rewind
  },

  async seekTo(position: number): Promise<void> {
    if (expoAudioPlayerInstance) {
      try {
        if (typeof expoAudioPlayerInstance.seekTo === 'function') {
          expoAudioPlayerInstance.seekTo(position);
        }
      } catch {}
    }
  },

  async setRepeatMode(mode: 'off' | 'track' | 'queue'): Promise<void> {
    if (expoAudioPlayerInstance) {
      try {
        if (typeof expoAudioPlayerInstance.setLooping === 'function') {
          expoAudioPlayerInstance.setLooping(mode === 'track');
        }
      } catch {}
    }
    MMKVService.setString(StorageKeys.REPEAT_MODE, mode);
  },

  async stop(): Promise<void> {
    if (expoAudioPlayerInstance) {
      try {
        if (typeof expoAudioPlayerInstance.clearLockScreenControls === 'function') {
          expoAudioPlayerInstance.clearLockScreenControls();
        }
        expoAudioPlayerInstance.pause();
        if (typeof expoAudioPlayerInstance.release === 'function') {
          expoAudioPlayerInstance.release();
        }
      } catch {}
      expoAudioPlayerInstance = null;
    }
  },

  /**
   * Ultra-fast Stream Pre-warming: Resolves the audio format ahead of time
   * so when the user taps play, audio begins streaming with zero delay.
   */
  prewarmTrack(track?: Track | null): void {
    if (!track?.url || !track.url.includes('/api/stream') || track.url.startsWith('file://')) return;
    try {
      const resolveUrl = track.url.replace('/api/stream', '/api/resolve');
      fetch(resolveUrl, { headers: { Accept: 'application/json' } }).catch(() => {});
    } catch {}
  },

  /**
   * Pre-warms an array of displayed tracks (e.g. Favorite Songs carousel, search results, albums)
   */
  prewarmTracks(tracks: Track[]): void {
    if (!Array.isArray(tracks) || tracks.length === 0) return;
    const candidates = tracks.slice(0, 10);
    candidates.forEach((t, index) => {
      if (t.url && t.url.includes('/api/stream') && !t.url.startsWith('file://')) {
        setTimeout(() => {
          this.prewarmTrack(t);
        }, index * 120);
      }
    });
  },
};
