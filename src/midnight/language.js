// Language is a presentation preference. Never serialize display strings in
// a save or use a translated label as a job, recipe or achievement key.
let korean=false;
export function isKorean() { return korean; }
export function setKorean(value) { korean=!!value; }
export function t(en,ko) { return korean?ko:en; }

// Existing courtyard and gear systems emit English instructions. Keep their
// public API and other games unchanged, and translate at this HUD boundary.
const legacy=new Map([
  ['Collect order','음식 받기'],['Deliver order','음식 건네기'],
  ['Watering… move to stop','물 주는 중… 움직이면 멈춰요'],['Water the plant','물 주기'],
  ['Return the crate','상자 되돌리기'],
  ['You found the harbor view. Stay as long as you like.','항구 전망대를 찾았어요. 쉬었다 가세요.'],
  ['Crate returned. Another throw whenever you like.','상자가 돌아왔어요. 한 번 더 던져 보세요.'],
  ['Give the crate and its resting place a little room.','상자와 받침대 주변을 비워 주세요.'],
  ['A little water. The shop plants perk up.','물 한 모금에 깻잎이 기운을 차렸어요.'],
  ['Right on the mark! Pick it up for another go.','명중! 다시 주워서 한 번 더!'],
  ['Spring Serving Tray equipped.','스프링 쟁반 장착'],['Festival Umbrella equipped.','축제 우산 장착'],
  ['Harbor Tow Reel equipped.','견인 릴 장착'],
  ['Tray is already down. Recall it with L / LB.','이미 쟁반을 놓았어요. L / LB로 회수하세요.'],
  ['Place the tray in a side pocket, clear of the road.','도로 옆 빈터에 쟁반을 놓으세요.'],
  ['Give the shop door a little room.','가게 문 앞을 비워 주세요.'],
  ['Give the tray some clear space.','쟁반 놓을 자리를 비워 주세요.'],
  ['Choose somewhere with room above.','머리 위가 트인 곳을 찾으세요.'],
  ['Choose a flatter patch.','더 평평한 곳을 찾으세요.'],
  ['The whole tray needs solid ground.','쟁반 전체가 땅에 닿아야 해요.'],
  ['Stand on clear ground and face a place for the tray.','빈터에 서서 쟁반 놓을 곳을 바라보세요.'],
  ['Hold J / LT while airborne to glide. Space / A jumps.','Space / A로 뛰고 공중에서 J / LT를 꾹 누르면 활공해요.'],
  ['Tray is already packed.','쟁반은 이미 챙겼어요.'],
  ['Step clear of the tray and move loose objects before recalling it.','쟁반에서 내려와 위에 놓인 물건을 치운 뒤 회수하세요.'],
  ['Park and step out to use your gear.','트럭을 세우고 내려서 장비를 쓰세요.'],
  ['Line on rear hitch · drive to tow, L / LB releases.','상자 연결 완료 · 출발하면 견인, L / LB로 해제'],
  ['Tray stays placed when you switch. Step on it or drop a crate onto it.','장비를 바꿔도 쟁반은 그대로예요. 밟거나 위에 상자를 떨어뜨려 보세요.'],
  ['Face a clear side apron, then place your tray.','길가의 빈터를 바라보고 쟁반을 놓으세요.'],
  ['Jump or bounce, then hold J / LT and steer your glide.','공중에서 J / LT를 꾹 누른 채 날아갈 방향을 조절하세요.'],
  ['Tap J / LT to clip the line to the rear hitch.','J / LT로 트럭 뒤 견인 고리에 줄을 거세요.'],
  ['Line on rear hitch. Enter the truck to tow.','줄을 걸었어요. 트럭에 타서 상자를 끌어 보세요.'],
  ['Hold J / LT to reel. Bring the line to the rear hitch to tow.','J / LT를 꾹 눌러 줄을 감으세요. 견인하려면 트럭 뒤 고리에 거세요.'],
  ['Face this crate and tap J / LT to attach.','상자를 바라보고 J / LT로 줄을 거세요.'],
  ['Face a loose crate within reach.','가까이 있는 상자를 바라보세요.'],
  ['Festival umbrella open · steer your descent.','우산이 펴졌어요. 내려갈 방향을 조절하세요.'],
  ['The tow line caught an obstacle and released.','줄이 장애물에 걸려 풀렸어요.'],
  ['The line reached its limit and released.','줄이 끝까지 늘어나 풀렸어요.'],
  ['Clip the line to the rear truck hitch before driving.','출발하기 전에 트럭 뒤 견인 고리에 줄을 거세요.'],
  ['Tow line released.','견인 줄을 풀었어요.'],
  ['Face a loose crate within reach of the tow reel.','줄이 닿는 거리에 있는 상자를 바라보세요.'],
  ['Line attached. Hold to reel, or clip it to the truck’s rear hitch.','연결 완료! 꾹 눌러 줄을 감거나 트럭 뒤 고리에 거세요.'],
  ['Move the crate behind the truck so the hitch line is clear.','줄이 걸리지 않도록 상자를 트럭 뒤로 옮기세요.'],
  ['Clipped to the rear hitch. You can drive and tow the crate.','견인 고리에 걸었어요. 출발하세요!'],
  ['Spring tray down. Step onto it or drop a crate on top.','쟁반 설치 완료! 밟거나 위에 상자를 떨어뜨려 보세요.'],
  ['Spring tray folded.','쟁반을 접었어요.'],
  ['Boing! Hold your umbrella to glide.','뿅! 우산을 펴서 활공하세요.'],
  ['steady','안정'],['airborne','공중'],['tilt','기울어짐'],
]);
export const sharedText=text=>korean?(legacy.get(text)??text):text;
