export function boundaries(ctx, world, project, span, camera, latAt) {
  const north = latAt(100),
    south = latAt(640);
  const radius = span / Math.max(0.28, Math.cos((camera.lat * Math.PI) / 180));
  function line(coords) {
    let last;
    for (let j = 0; j < coords.length; j += 2) {
      const [x, y] = project({ lng: coords[j], lat: coords[j + 1] });
      if (!last || Math.abs(x - last[0]) > 190 || Math.abs(y - last[1]) > 600) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      last = [x, y];
    }
  }
  function layer(data, land) {
    ctx.beginPath();
    for (const [[west, bottom, east, top], points] of data) {
      if (bottom > north || top < south) continue;
      const delta = Math.abs((west + east) / 2 - camera.lng);
      if (Math.min(delta, 360 - delta) > (east - west) / 2 + radius) continue;
      if (land) points.forEach(line);
      else line(points);
    }
    ctx.strokeStyle = land ? '#102839be' : '#1733419c';
    ctx.lineWidth = land ? 1.85 : 1.35;
    ctx.stroke();
    ctx.strokeStyle = land ? '#fffad2ad' : '#fffde6a8';
    ctx.lineWidth = land ? 0.79 : 0.55;
    ctx.stroke();
  }
  ctx.save();
  if (span < 65) {
    ctx.globalAlpha = Math.min(1, (65 - span) / 32);
    layer(world.states, false);
  }
  ctx.globalAlpha = Math.min(1, 100 / span);
  layer(world.land, true);
  ctx.restore();
}

export function contextCities(ctx, world, project, span, used, plan) {
  if (span >= 85) return;
  ctx.save();
  ctx.font = '600 10px Arial';
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#081f31cd';
  ctx.fillStyle = '#f1f7f8';
  let remaining = span < 32 ? 7 : 4;
  for (const [lng, lat, name, pop] of world.cities) {
    if (pop < span * span * 260) continue;
    const [x, y] = project({ lng, lat });
    if (y < 155 || y > 503 || x < 10 || x > 350) continue;
    if (plan.some((p) => p.stay.placeName === name)) continue;
    const width = ctx.measureText(name).width + 16;
    if (
      x < width / 2 ||
      x > 360 - width / 2 ||
      used.some((a) => Math.abs(x - a.x) < (width + a.width) / 2 + 6 && Math.abs(y - a.y) < 32)
    )
      continue;
    used.push({ x, y, width });
    ctx.strokeText(name, x, y);
    ctx.fillText(name, x, y);
    if (!--remaining) break;
  }
  ctx.restore();
}
