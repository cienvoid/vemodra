/**
 * Background Service handler for react-native-track-player
 * Controls Android Lock Screen & Notification media actions in standalone build
 */
export async function PlaybackService() {
  try {
    const RNTP = require('react-native-track-player');
    const TrackPlayer = RNTP.default || RNTP;
    const { Event } = RNTP;

    if (TrackPlayer && TrackPlayer.addEventListener) {
      TrackPlayer.addEventListener(Event.RemotePlay, () => TrackPlayer.play());
      TrackPlayer.addEventListener(Event.RemotePause, () => TrackPlayer.pause());
      TrackPlayer.addEventListener(Event.RemoteNext, () => TrackPlayer.skipToNext());
      TrackPlayer.addEventListener(Event.RemotePrevious, () => TrackPlayer.skipToPrevious());
      TrackPlayer.addEventListener(Event.RemoteSeek, (event: any) => TrackPlayer.seekTo(event.position));
      TrackPlayer.addEventListener(Event.RemoteStop, () => TrackPlayer.stop());
    }
  } catch (e) {
    // Expo Go safe
  }
}
