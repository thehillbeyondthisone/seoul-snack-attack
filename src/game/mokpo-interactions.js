// Mokpo owns E/X dispatch. Shared delivery rules keep their existing defaults.
export function mokpoInteraction({ player, delivery, activities }) {
  if (player.mode !== 'onFoot' || player.isStunting) return null;
  const candidates = [];
  const toy = activities.candidate();
  if (toy) candidates.push({ ...toy, owner: 'activity' });
  const job = delivery.snapshot();
  if (job.canInteract) {
    const dx = job.target.x - player.position.x, dz = job.target.z - player.position.z;
    const length = Math.hypot(dx, dz);
    const facing = length < .15 || (dx * Math.sin(player.heading) + dz * Math.cos(player.heading)) / length > .15;
    if (facing) candidates.push({ id: 'delivery', owner: 'delivery', distance: job.distance,
      point: job.target, action: job.action });
  }
  return candidates.sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id))[0] ?? null;
}

export function useMokpoInteraction(context) {
  const selected = mokpoInteraction(context);
  if (!selected) return false;
  return selected.owner === 'delivery' ? context.delivery.interact() : context.activities.interact(selected.id);
}
