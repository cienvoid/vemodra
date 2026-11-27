import { Track } from '../../types/music';
import { MMKVService, StorageKeys } from '../storage/mmkvStorage';
import { DatabaseService } from '../storage/database';
import { PRODUCTION_CLOUD_API_URL } from '../metadata/musicSearchService';

// Dynamically resolve modern Expo Audio (Expo SDK 58+)
let ExpoAudioModule: any = null;
try {
  ExpoAudioModule = require('expo-audio');
} catch {
  ExpoAudioModule = null;
}

let isPlayerInitialized = false;
let expoAudioPlayerInstance: any = null;
let onStatusUpdateCallback: ((status: { isPlaying: boolean; position: number; duration: number; isBuffering?: boolean }) => void) | null = null;
let onPlaybackFinishedCallback: (() => void) | null = null;
let lastTrackFinishedTimestamp = 0;
let currentPlayRequestId = 0;

export const PlayerManager = {
  isUsingExpoGo: false,

  setOnStatusUpdate(cb: (status: { isPlaying: boolean; position: number; duration: number; isBuffering?: boolean }) => void) {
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
          interruptionMode: 'doNotMixPersistent',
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

    let finalPlayUrl = track.url || '';

    // Route remote tracks through active high-speed backend (resolves Spotify imports & dead tunnel URLs)
    if (!finalPlayUrl.startsWith('file://')) {
      const activeBase = PRODUCTION_CLOUD_API_URL;
      if (track.id?.startsWith('sp_') || track.source === 'spotify_import' || (!track.id?.startsWith('yt_') && track.title)) {
        const qStr = `${track.title} ${track.artist || ''}`.trim();
        finalPlayUrl = `${activeBase}/api/stream?id=${encodeURIComponent(track.id || '')}&q=${encodeURIComponent(qStr)}&title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist || '')}`;
      } else if (finalPlayUrl.includes('/api/stream')) {
        const streamPath = finalPlayUrl.substring(finalPlayUrl.indexOf('/api/stream'));
        finalPlayUrl = `${activeBase}${streamPath}`;
        if (!finalPlayUrl.includes('q=') && track.title) {
          finalPlayUrl += `&q=${encodeURIComponent(`${track.title} ${track.artist || ''}`.trim())}&title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist || '')}`;
        }
      } else if (track.id) {
        const cleanVid = track.id.replace(/^yt_/, '');
        finalPlayUrl = `${activeBase}/api/stream?id=${encodeURIComponent(cleanVid)}`;
      }

      // Universal legacy fallback: if no URL or ID, resolve by song title and artist
      if (!finalPlayUrl && track.title) {
        const query = track.artist ? `${track.title} ${track.artist}` : track.title;
        finalPlayUrl = `${activeBase}/api/stream?q=${encodeURIComponent(query)}&title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist || '')}`;
      }
    }

    // If user tapped a different track while this was resolving, cancel immediately!
    if (requestId !== currentPlayRequestId) {
      return;
    }

    // Modern Expo Audio (Universal: works on both standalone APK & dev environments)
    if (ExpoAudioModule?.createAudioPlayer) {
      if (requestId !== currentPlayRequestId) return;
      try {
        const player = ExpoAudioModule.createAudioPlayer(finalPlayUrl, {
          updateInterval: 250,
          keepAudioSessionActive: true,
        });
        if (requestId !== currentPlayRequestId) {
          try {
            player.pause();
            if (typeof player.release === 'function') player.release();
          } catch {}
          return;
        }

        // Lock volume at 100% full gain to prevent Bluetooth audio attenuation
        player.volume = 1.0;
        player.muted = false;

        // Immediately start playback on native thread with zero delay
        player.play();
        player.volume = 1.0;

        // Notify store immediately that track playback has begun
        onStatusUpdateCallback?.({
          isPlaying: true,
          position: 0,
          duration: track.duration || 0,
          isBuffering: false,
        });

        // Android & iOS Lockscreen Media Notification (configured right after play)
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
            // Anti-ducking guard: maintain balanced full volume continuously from start to finish
            if (player.volume !== undefined && player.volume < 1.0) {
              try { player.volume = 1.0; } catch {}
            }

            const currentTime = status.currentTime || 0;
            const trackDuration = status.duration || track.duration;
            onStatusUpdateCallback?.({
              isPlaying: Boolean(status.playing),
              position: currentTime,
              duration: trackDuration,
              isBuffering: Boolean(status.isBuffering),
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
          expoAudioPlayerInstance.volume = 1.0;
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
          expoAudioPlayerInstance.volume = 1.0;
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
   * Safe on-demand streaming: prewarming disabled to prevent server CPU spikes and save mobile data.
   */
  prewarmTrack(_track?: Track | null): void {
    // Pure no-op: on-demand stream resolution protects server resources and user battery
  },

  prewarmTracks(_tracks: Track[]): void {
    // Pure no-op
  },
};
