import {renderKaraokeSamples} from './karaoke-mix.js';

// Render once during asset loading. Transfer the stereo channels themselves
// so the browser doesn't have to clone the whole song on the game thread.
const samples=renderKaraokeSamples();
const channels=[samples.backing,...samples.replies.flat(),samples.miss].flat();
self.postMessage(samples,channels.map(channel=>channel.buffer));
self.close();
