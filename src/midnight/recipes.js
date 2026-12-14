import { t } from './language.js';

// The cassette label sets the bell response. Tie it to the file, so playlist
// order, listening position, browser autoplay and volume never change a throw.
function style(label, title, hint, clue) {
  return { get label() { return t(label, title); }, get hint() { return t(hint, clue); } };
}
export const RECIPES = {
  house: style('House toss', '밥상 뒤집기', 'Lob a whole table down the road.', '한 상을 통째로 저 멀리 날려요.'),
  tide: style('Moon tide', '달빛 밀물', 'The snacks hang in the air like lanterns.', '간식이 등불처럼 공중에 둥실 떠요.'),
  spin: style('Wok spin', '웍 돌리기', 'Curve the snacks back toward you.', '간식이 큰 호를 그리며 돌아와요.'),
  rush: style('Express', '쾌속 배달', 'Skim the road in a low, fast line.', '길바닥을 스치듯 낮고 빠르게 날려요.'),
};
export function recipe(file) {
  switch(file) {
    case 'crown-step.mp3': case 'abyssal-ramen-submarine.mp3': case 'dive.mp3': return 'tide';
    case 'drop-it-red-remix.mp3': case 'sizzle.mp3': case 'blade-of-hatred.mp3': return 'spin';
    case 'countdown.mp3': case 'rapid-fire.mp3': case 'supersonic.mp3': return 'rush';
    default:return 'house';
  }
}
