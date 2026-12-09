/**
 * Background & Lock-Screen Remote Control Service for React Native Track Player.
 * Audio interruptions (ducking/transient pause) are managed natively by
 * autoHandleInterruptions: true to avoid JS focus race conditions.
 */
let remoteQueueCallbacks = {
  onNext: null,
  onPrevious: null,
};

export function setRemoteQueueCallbacks(callbacks) {
  remoteQueueCallbacks = {
    onNext: callbacks?.onNext || null,
    onPrevious: callbacks?.onPrevious || null,
  };
}

export default async function playbackService() {
  const TrackPlayer = require('react-native-track-player').default;
  const { Event } = require('react-native-track-player');

  TrackPlayer.addEventListener(Event.RemotePlay, () => {
    TrackPlayer.play().catch(() => {});
  });

  TrackPlayer.addEventListener(Event.RemotePause, () => {
    TrackPlayer.pause().catch(() => {});
  });

  TrackPlayer.addEventListener(Event.RemoteStop, () => {
    TrackPlayer.stop().catch(() => {});
  });

  TrackPlayer.addEventListener(Event.RemoteNext, () => {
    if (remoteQueueCallbacks.onNext) {
      remoteQueueCallbacks.onNext();
    } else {
      TrackPlayer.skipToNext().catch(() => {});
    }
  });

  TrackPlayer.addEventListener(Event.RemotePrevious, () => {
    if (remoteQueueCallbacks.onPrevious) {
      remoteQueueCallbacks.onPrevious();
    } else {
      TrackPlayer.skipToPrevious().catch(() => {});
    }
  });

  TrackPlayer.addEventListener(Event.RemoteSeek, (event) => {
    if (typeof event?.position === 'number') {
      TrackPlayer.seekTo(event.position).catch(() => {});
    }
  });
}
