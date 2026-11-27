import { useState, useEffect, useCallback } from 'react';
import { Track, RepeatMode } from '../types/music';
import { PlayerManager } from '../services/audio/playerManager';
import { MMKVService, StorageKeys } from '../services/storage/mmkvStorage';
import { DatabaseService } from '../services/storage/database';
import { MusicSearchService } from '../services/metadata/musicSearchService';

export type PlayContext = 'catalog' | 'liked' | 'playlist' | 'album' | 'offline' | 'profile_favorites';

export interface PlayerStoreState {
  currentTrack: Track | null;
  isPlaying: boolean;
  isLoadingTrack: boolean;
  position: number;
  duration: number;
  repeatMode: RepeatMode;
  isNowPlayingModalVisible: boolean;
  isLiked: boolean;
  queue: Track[];
  playContext: PlayContext;
  playTrack: (track: Track, queue?: Track[], context?: PlayContext) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  skipNext: () => Promise<void>;
  skipPrevious: () => Promise<void>;
  seekTo: (position: number) => Promise<void>;
  toggleRepeat: () => Promise<void>;
  toggleLikeCurrentTrack: () => Promise<void>;
  openNowPlaying: () => void;
  closeNowPlaying: () => void;
  dismissPlayer: () => Promise<void>;
}

let globalCurrentTrack: Track | null = MMKVService.getObject<Track>(StorageKeys.LAST_PLAYED_TRACK, null);
let globalIsModalVisible = false;
let globalRepeatMode: RepeatMode = (MMKVService.getString(StorageKeys.REPEAT_MODE, 'off') as RepeatMode) || 'off';
let globalQueue: Track[] = [];
let globalPlayContext: PlayContext = 'catalog';
let globalIsLiked = false;
let globalIsPlaying = false;
let globalIsLoadingTrack = false;
let globalPosition = 0;
let globalDuration = 0;

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

const positionListeners = new Set<() => void>();
const notifyPosition = () => positionListeners.forEach((fn) => fn());

/**
 * Dedicated high-performance hook for seekbar & lyrics in NowPlayingModal.
 * Isolates progress updates so HomeScreen, SearchScreen, and LibraryScreen
 * NEVER re-render on position ticks, eliminating 100% of UI freeze and audio stutter!
 */
export const usePlaybackPosition = () => {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((t) => t + 1);
    positionListeners.add(fn);
    return () => {
      positionListeners.delete(fn);
    };
  }, []);
  return { position: globalPosition, duration: globalDuration };
};

// Listen to universal PlayerManager status updates
PlayerManager.setOnStatusUpdate((status) => {
  const prevLoading = globalIsLoadingTrack;
  const prevPlaying = globalIsPlaying;

  // Once audio is playing or has elapsed time or finished buffering, clear loading state immediately!
  if (status.isPlaying || status.position > 0 || !status.isBuffering) {
    globalIsLoadingTrack = false;
  }

  globalIsPlaying = status.isPlaying;
  globalPosition = status.position;
  globalDuration = status.duration;

  // 1. Only update seekbar & lyrics inside NowPlayingModal
  if (globalIsModalVisible) {
    notifyPosition();
  }

  // 2. Notify the full app whenever playing state OR loading spinner state changes!
  if (prevPlaying !== globalIsPlaying || prevLoading !== globalIsLoadingTrack) {
    notify();
  }
});

/**
 * Smart Auto-Play & Queue Handler:
 * 1. If playing from Liked songs or a Playlist ("1 kubu"):
 *    - Play strictly in sequential order (queue[idx + 1]).
 *    - When the LAST song in the playlist finishes (e.g. 60th song in 60 songs):
 *      Automatically switch to a RANDOM song outside the playlist from trending recommendations.
 * 2. If playing from Catalog / Search / Recommendations:
 *    - Automatically switch to a RANDOM song when current track ends.
 */
const autoAdvancePlayback = async () => {
  // If repeat mode is single track, replay from beginning
  if (globalRepeatMode === 'track' && globalCurrentTrack) {
    await PlayerManager.seekTo(0);
    await PlayerManager.togglePlayPause(false);
    return;
  }

  // A0. Playing from Profile Favorites Carousel ("Lagu Favorit di Profil")
  // Rule:
  // - When played from beginning/middle: advance strictly sequentially according to profile favorites list.
  // - When the 10th (last) song finishes: pick randomly from favorite songs.
  if (globalPlayContext === 'profile_favorites') {
    if (globalQueue.length > 0 && globalCurrentTrack) {
      const currentIdx = globalQueue.findIndex((t) => t.id === globalCurrentTrack?.id);

      // Still more songs in the sequential favorites queue: Play next in sequence
      if (currentIdx !== -1 && currentIdx < globalQueue.length - 1) {
        const nextTrack = globalQueue[currentIdx + 1];
        await playTrackInternal(nextTrack, globalQueue, 'profile_favorites');
        return;
      }

      // Reached the LAST (10th) song in profile favorites!
      // Requirement: Automatically pick a random track from the favorites
      const otherFavorites = globalQueue.filter((t) => t.id !== globalCurrentTrack?.id);
      const pool = otherFavorites.length > 0 ? otherFavorites : globalQueue;
      if (pool.length > 0) {
        const randomIndex = Math.floor(Math.random() * pool.length);
        const randomTrack = pool[randomIndex];
        const shuffledQueue = [...pool].sort(() => 0.5 - Math.random());
        await playTrackInternal(randomTrack, [randomTrack, ...shuffledQueue.filter((t) => t.id !== randomTrack.id)], 'profile_favorites');
        return;
      }
    }
  }

  // A. Playing from a User Collection ("1 kubu": playlist, liked, album, or offline)
  if (globalPlayContext === 'liked' || globalPlayContext === 'playlist' || globalPlayContext === 'album' || globalPlayContext === 'offline') {
    if (globalQueue.length > 0 && globalCurrentTrack) {
      const currentIdx = globalQueue.findIndex((t) => t.id === globalCurrentTrack?.id);

      // Still more songs in the collection: Play next in sequence
      if (currentIdx !== -1 && currentIdx < globalQueue.length - 1) {
        const nextTrack = globalQueue[currentIdx + 1];
        await playTrackInternal(nextTrack, globalQueue, globalPlayContext);
        return;
      }

      // Reached the LAST song in the playlist/liked collection!
      // Requirement: Switch to a random song OUTSIDE the playlist
      try {
        const trending = await MusicSearchService.getTrendingTracks();
        const playlistTrackIds = new Set(globalQueue.map((t) => t.id));
        const outsideTracks = trending.filter((t) => !playlistTrackIds.has(t.id));
        const pool = outsideTracks.length > 0 ? outsideTracks : trending;

        if (pool.length > 0) {
          const randomIndex = Math.floor(Math.random() * pool.length);
          const randomTrack = pool[randomIndex];
          await playTrackInternal(randomTrack, pool, 'catalog');
          return;
        }
      } catch (err) {
        console.warn('[PlayerStore] Auto-play outside playlist error:', err);
      }
    }
  }

  // B. Playing from Catalog / Search / Recommendations:
  // Requirement: "ngeganti lagu otomatis dengan random"
  try {
    const candidateTracks = globalQueue.filter((t) => t.id !== globalCurrentTrack?.id);
    if (candidateTracks.length > 0) {
      const randomIndex = Math.floor(Math.random() * candidateTracks.length);
      const randomTrack = candidateTracks[randomIndex];
      await playTrackInternal(randomTrack, globalQueue, 'catalog');
      return;
    }

    const trending = await MusicSearchService.getTrendingTracks();
    const candidatePool = trending.filter((t) => t.id !== globalCurrentTrack?.id);
    const pool = candidatePool.length > 0 ? candidatePool : trending;
    if (pool.length > 0) {
      const randomIndex = Math.floor(Math.random() * pool.length);
      const randomTrack = pool[randomIndex];
      await playTrackInternal(randomTrack, pool, 'catalog');
    }
  } catch (err) {
    console.warn('[PlayerStore] Auto-play random catalog error:', err);
  }
};

const playTrackInternal = async (track: Track, queue?: Track[], context: PlayContext = 'catalog') => {
  globalCurrentTrack = track;
  globalIsPlaying = true;
  globalIsLoadingTrack = true;
  globalPosition = 0; // Instantly reset seekbar to 0:00 for the new song!
  globalDuration = track.duration || 0;
  globalPlayContext = context;
  if (queue && queue.length > 0) {
    globalQueue = queue;
  }
  notify();
  await PlayerManager.playTrack(track, queue);
};

// Wire the auto-advance callback into PlayerManager
PlayerManager.setOnPlaybackFinished(() => {
  autoAdvancePlayback();
});

export const usePlayerStore = (): PlayerStoreState => {
  const [, setTick] = useState(0);

  useEffect(() => {
    const rerender = () => setTick((t) => t + 1);
    listeners.add(rerender);
    return () => {
      listeners.delete(rerender);
    };
  }, []);

  // Sync liked state when track changes
  useEffect(() => {
    if (globalCurrentTrack) {
      DatabaseService.isSongLiked(globalCurrentTrack.id).then((liked) => {
        globalIsLiked = liked;
        notify();
      });
    }
  }, [globalCurrentTrack?.id]);

  const playTrack = useCallback(async (track: Track, queue?: Track[], context: PlayContext = 'catalog') => {
    await playTrackInternal(track, queue, context);
  }, []);

  const togglePlayPause = useCallback(async () => {
    globalIsLoadingTrack = false;
    const nextState = !globalIsPlaying;
    globalIsPlaying = nextState;
    notify();
    await PlayerManager.togglePlayPause(!nextState);
  }, []);

  const skipNext = useCallback(async () => {
    globalIsLoadingTrack = true;
    notify();
    await PlayerManager.skipToNext();
    await autoAdvancePlayback();
  }, []);

  const skipPrevious = useCallback(async () => {
    globalIsLoadingTrack = true;
    notify();
    await PlayerManager.skipToPrevious();
    if (globalQueue.length > 0 && globalCurrentTrack) {
      const idx = globalQueue.findIndex((t) => t.id === globalCurrentTrack?.id);
      if (idx > 0) {
        const prevTrack = globalQueue[idx - 1];
        await playTrackInternal(prevTrack, globalQueue, globalPlayContext);
        return;
      }
    }
    // Return to start of current song if at beginning
    await PlayerManager.seekTo(0);
  }, []);

  const seekTo = useCallback(async (pos: number) => {
    globalPosition = pos;
    notify();
    await PlayerManager.seekTo(pos);
  }, []);

  const toggleRepeat = useCallback(async () => {
    const nextMode: RepeatMode =
      globalRepeatMode === 'off' ? 'track' : globalRepeatMode === 'track' ? 'queue' : 'off';
    globalRepeatMode = nextMode;
    notify();
    await PlayerManager.setRepeatMode(nextMode);
  }, []);

  const toggleLikeCurrentTrack = useCallback(async () => {
    if (!globalCurrentTrack) return;
    if (globalIsLiked) {
      await DatabaseService.removeLikedSong(globalCurrentTrack.id);
      globalIsLiked = false;
    } else {
      await DatabaseService.addLikedSong(globalCurrentTrack);
      globalIsLiked = true;
    }
    notify();
  }, []);

  const openNowPlaying = useCallback(() => {
    globalIsModalVisible = true;
    notify();
  }, []);

  const closeNowPlaying = useCallback(() => {
    globalIsModalVisible = false;
    notify();
  }, []);

  const dismissPlayer = useCallback(async () => {
    globalIsLoadingTrack = false;
    globalIsPlaying = false;
    globalCurrentTrack = null;
    notify();
    await PlayerManager.stop();
  }, []);

  return {
    currentTrack: globalCurrentTrack,
    isPlaying: globalIsPlaying,
    isLoadingTrack: globalIsLoadingTrack,
    position: globalPosition,
    duration: globalDuration || globalCurrentTrack?.duration || 0,
    repeatMode: globalRepeatMode,
    isNowPlayingModalVisible: globalIsModalVisible,
    isLiked: globalIsLiked,
    queue: globalQueue,
    playContext: globalPlayContext,
    playTrack,
    togglePlayPause,
    skipNext,
    skipPrevious,
    seekTo,
    toggleRepeat,
    toggleLikeCurrentTrack,
    openNowPlaying,
    closeNowPlaying,
    dismissPlayer,
  };
};
