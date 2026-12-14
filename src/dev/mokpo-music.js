import { Soundtrack } from '../core/soundtrack.js';
import { soundtrackTracks } from '../game/data/soundtrack.js';
import { CassetteDeck } from '../ui/cassette-deck.js';

/** The existing stereo, with a full listening rack and its own remembered tape. */
export function createMokpoMusic({ container, launcher, onToggle, onNotice }) {
  const tracks = soundtrackTracks(import.meta.env.BASE_URL);
  const soundtrack = new Soundtrack(tracks, {
    storagePrefix: 'snack-attack-mokpo',
    unlockedTapes: tracks.map(track => track.file),
  });
  // Soundtrack already handles browser gestures. A deck-only mute adapter keeps
  // this music pass independent of the main game's procedural vehicle audio.
  const audio = {
    get muted() { return soundtrack.muted; },
    toggleMute: () => soundtrack.toggleMute(),
  };
  const hud = {
    englishMode: true,
    _setLocalized(node, _ko, en) { node.textContent = en; },
    toast: (_ko, en) => onNotice?.(en),
  };
  const deck = new CassetteDeck({
    soundtrack, audio, hud, container, launcher,
    rackNote: 'Pick a tape and take the long way home.',
  });
  deck.onToggle = onToggle;
  launcher.addEventListener('click', () => deck.toggle());
  function refreshLauncher() {
    const state = soundtrack.muted ? 'Muted' : !soundtrack.paused ? 'Playing' : soundtrack.wantPlaying ? 'Press play' : 'Paused';
    launcher.querySelector('.cassette-launcher-label').textContent = `${state} · ${soundtrack.currentTrack.title}`;
    launcher.setAttribute('aria-label', `Tape deck · ${soundtrack.currentTrack.title} · ${state}`);
  }
  soundtrack.subscribe(refreshLauncher);
  refreshLauncher();
  let backgroundResume = false;
  function pauseInBackground() {
    if (soundtrack.wantPlaying) {
      backgroundResume = true;
      soundtrack.pause();
    }
  }
  function syncVisibility() {
    if (document.hidden) pauseInBackground();
    else if (backgroundResume) {
      backgroundResume = false;
      soundtrack.resume();
    }
  }
  document.addEventListener('visibilitychange', syncVisibility);
  window.addEventListener('pagehide', pauseInBackground);
  window.addEventListener('pageshow', syncVisibility);
  // Autoplay may be blocked; Soundtrack retries on the next real gesture.
  if (document.hidden) pauseInBackground();
  else soundtrack.play();
  return { soundtrack, deck };
}
