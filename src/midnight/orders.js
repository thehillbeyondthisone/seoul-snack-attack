import { ValleyDelivery, createValleyDeliveryVisuals } from '../game/valley-delivery.js';
import { KEEP_LEVEL_DISH_ID } from '../game/data/restaurants.js';
import { ORDERS } from './night.js';
import { t } from './language.js';

export function createOrders({world, player, scene, night, radio, say, notice,cargo,onHandoff=()=>{}}) {
  const harbor = 'mokpo-pickup/patchwork-pocha', upper = 'mokpo-upper/moon-hotteok';
  let order, visuals, seconds = 0, dirty = false;
  function choose(id, restore = false) {
    if (!restore && order?.state === 'delivering') return false;
    if (id === 'return' && !night.has('supper')) return false;
    if (id && !Object.hasOwn(ORDERS,id)) return false;
    visuals?.dispose();
    seconds = 0;
    dirty = false;
    const reverse = id === 'return';
    order = new ValleyDelivery({world, player, duration:150, timing:id==='express' ? 'timed' : 'relaxed',
      dishId:id==='level' ? KEEP_LEVEL_DISH_ID : null,
      job:{pickupEntranceId: reverse ? upper : harbor, dropoffEntranceId:reverse ? harbor : upper}});
    // Use the night menu's labels and platter mesh without changing the
    // shared restaurant catalog or the open-tray mechanics.
    if (id === 'level') order.order.dish = {...order.order.dish, nameKo:'순대 한 쟁반', models:['soondae-platter']};
    else if (id) order.order.dish = {...order.order.dish, nameKo:reverse?'꿀호떡 다섯 개':'매운 컵떡볶이'};
    if (!id) order.freePlay();
    if (restore && id && night.run.carried) {
      order.state = 'delivering'; order.quality = night.run.quality;
    } else if (!restore) {
      night.run.carried = false; night.run.quality = 100; night.run.job = id; night.save();
    }
    visuals = createValleyDeliveryVisuals({scene,delivery:order,compact:true});
    order.subscribe(({type,snapshot:s}) => {
      if (type === 'collected') {
        onHandoff(order.pickup.districtId);
        night.run.carried = true; night.run.checkpoint = order.pickup.districtId;
        night.save(); radio.sound('stamp');
        say('moon',reverse
          ? t('Save one for the cook. Follow the pink marker down to the harbor.',
            '주방장님 몫도 하나 남겨 둬. 분홍색 표시를 따라 항구로 내려가면 돼.')
          : t('Take either road up. Ring at the singing faces on your way to Moon Hotteok.',
            '어느 길로 올라가도 달밤 호떡이 나와. 노래하는 얼굴이 보이면 종을 울려 줘!'));
      }
      if (type === 'delivered') {
        onHandoff(order.dropoff.districtId);
        const job = night.run.job;
        night.sold(job,s.result);
        const msg = job === 'level'
          ? t(`${Math.round(s.condition*100)}% of the tray survived.`, `순대 생존율 ${Math.round(s.condition*100)}%!`)
          : job === 'express'
          ? t(`${s.elapsed.toFixed(1)} seconds. ${s.elapsed<=150?'Steam still rising!':'Late, but delicious.'}`,
            `${s.elapsed.toFixed(1)}초! ${s.elapsed<=150?'아직 김이 모락모락 나네!':'좀 늦어도 맛은 끝내주네.'}`)
          : reverse ? t('A box of hotteok for the night shift. On the moon.', '밤새 일하는 식구들한테 호떡 한 상자! 오늘은 달이 쏜다.')
          : t('My first hot meal in four billion years. You’re a star.', '40억 년 만에 뜨끈한 한 끼라니! 보리야, 오늘 밤은 네가 제일 빛난다.');
        say('moon',msg); radio.sound('sell');
      }
    });
    return true;
  }
  function cancel() {
    if (!order.active) return;
    order.freePlay();
    choose(null);
    notice(t('The kitchen kept your supper warm.', '야식은 주방에서 따뜻하게 데워 둘게요.'));
  }
  function update(dt) {
    order.update(dt);
    visuals.update(dt);
    cargo?.update(dt,order,visuals.food);
    if (night.run.job === 'level' && night.run.carried) {
      // Pagehide, preferences and title transitions can save between the
      // periodic writes. Throttle storage, never the in-memory condition.
      if (night.run.quality !== order.quality) {
        night.run.quality = order.quality;
        dirty = true;
      }
      if (dirty && (seconds+=dt)>.9) {
        seconds=0; dirty=false; night.save();
      }
    }
  }
  return {choose,cancel,update,get delivery() {return order;},get food(){return visuals.food;},
    init() {choose(night.run.job,true);}};
}
