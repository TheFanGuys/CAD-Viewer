// The Transit camper, built in stages in Learn. All positions are inches from the cargo bulkhead (0) back to the rear doors,
// across from the middle of the van (driver side is minus, passenger side is plus), and up from the metal floor.
const mm = v => +(v * 25.4).toFixed(3), S = (id, label, v, min, max) => ({ id, label, v: mm(v), min: mm(min), max: mm(max) });
const VAN = '#dfe5f2', WOOD = '#e8b86d', TOP = '#8a5a3b', GEAR = '#ff8a3d', WATER = '#4aa8ff', SOFT = '#b9a4ff', DARK = '#3b4663';
export const STAGES = [
  ['The empty van', 'Floor, passenger wall, slider opening and wheel wells. The driver side stays open so you can see in.'], ['Galley side', 'Cabinets, fridge, counter, sink, water tank and uppers.'], ['Garage and bed', 'Cabinet fronts, bed, heater, conduit tube and overheads.'],
  ['Driver side', 'Packout bay, wet bath, toilet, bench and batteries.'], ['Outside', 'Driver wall, roof, flares, solar, fan, A/C, Starlink, rack, cab and wheels.']];
export const VANPLAN = { id: 'van', title: 'Transit camper', icon: 'parts', stages: STAGES, about: 'These start at the build plan’s numbers for a Transit 350HD high roof extended, dual rear wheels. Change any of them and the whole van moves to match.', start: 'Wheel wells and the slider start are estimates. Tape them on the real van before you cut or order.',
  sizes: [S('L', 'Inside length', 172.2, 120, 200), S('W', 'Wall to wall', 70.2, 60, 80), S('H', 'Floor to roof', 81.5, 60, 90), S('build', 'Wall build-up', 1.6, .5, 4), S('well', 'Wheel wells start (estimate)', 80, 40, 130), S('wellL', 'Wheel well length (estimate)', 40, 20, 60), S('gap', 'Between wheel wells', 45.4, 35, 60), S('door', 'Slider starts (estimate)', 2, 0, 20), S('doorW', 'Slider width', 51.2, 40, 60), S('entry', 'Galley starts', 26, 4, 50), S('end', 'Galley ends', 95, 84, 120), S('bay', 'Packout bay', 22, 12, 40), S('bath', 'Bath length', 34, 24, 48), S('top', 'Counter height', 36, 30, 42), S('bed', 'Garage height', 38, 24, 52)],
  check(v) { const q = k => v[k] / 25.4; return q('entry') >= q('door') + q('doorW') - 4 ? 'The galley has to start inside the slider opening.' : q('end') < q('door') + q('doorW') + 2 + 21 + 12 ? 'The galley is too short for the fridge and drawers.' : q('L') - q('end') < 60 ? 'That leaves less than 60 inches for the bed.' : q('bay') + q('bath') + 24 > q('end') ? 'The packout bay and bath leave no room for the bench.' : q('gap') > q('W') - 2 * q('build') - 4 ? 'The space between the wheel wells is too wide for that van.' : q('well') + q('wellL') > q('L') ? 'The wheel wells run past the back of the van.' : ''; },
  make(v) {
    const q = Object.fromEntries(Object.entries(v).map(([k, n]) => [k, n / 25.4])), w = q.W / 2, f = w - q.build, D = q.door + q.doorW + 2.1, F = D + 20.7, G = q.end + 1, B = q.bay + q.bath, out = []; let stage = 0;
    const put = (name, color, x, y, z, why, more = {}) => out.push([{ op: 'block', name, color, w: mm(x[1] - x[0]), d: mm(y[1] - y[0]), h: mm(z[1] - z[0]), r: 0, wall: 0, at: [mm((x[0] + x[1]) / 2), mm((y[0] + y[1]) / 2), mm(z[0])], spot: 'corner', mode: 'new', ...more }, why, stage]);
    // 1. the empty van
    put('Floor', VAN, [0, q.L], [-w, w], [0, 1], 'Everything is measured from the bulkhead, so the front of the floor sits at 0. Side to side, 0 is the middle of the van: minus is toward the driver side, plus is toward the passenger side. “By its corner” means the front, driver-side, bottom corner, just like hooking a tape on it.');
    put('Passenger wall', VAN, [0, q.L], [f, w], [1, q.H], 'This is the metal plus insulation and panel, so what is left inside is the real space you have.');
    put('Slider opening', VAN, [q.door, q.door + q.doorW], [f - .5, w + .5], [1, 63], 'It runs a half inch past both faces of the wall so the cut is clean.', { mode: 'cut' });
    put('Wheel well', DARK, [q.well, q.well + q.wellL], [q.gap / 2, f], [1, 11], 'Front + back copies it to the other side, mirrored across the middle of the van. Where it starts is an estimate until you tape it.', { copies: 'y' });
    stage = 1;
    put('Sink cabinet', WOOD, [q.entry, D], [w - 21.1, w - 3.5], [1, q.top - 1], 'It sits in the doorway, so it is shallow and stays 3.5 inches off the body line for the slider to close. Check that gap on the van.');
    put('Fridge', GEAR, [D, F], [f - 23, f - 3.6], [1, 30.6], 'The front is flush with the cabinets. The space behind it is for air and the wire raceway.');
    put('Drawers over tank', WOOD, [F, q.end], [f - 23, f], [22, q.top - 1], 'These start high because the water tank runs underneath.');
    put('Countertop', TOP, [q.entry, D], [w - 21.1, w - 3.5], [q.top - 1, q.top], 'The first half of the counter, over the sink cabinet.');
    put('Countertop, back', TOP, [D, q.end], [f - 23, f], [q.top - 1, q.top], 'Join makes both halves one L-shaped top, which is how you would order it.', { mode: 'add' });
    put('Sink', TOP, [q.entry + 5, q.entry + 20], [w - 19.1, w - 6.1], [q.top - 8, q.top + .5], 'One cut goes through the top and down into the cabinet. Now you can see what is left for plumbing.', { mode: 'cut' });
    put('Fresh water, 30 gal', WATER, [F, F + 48], [f - 14, f], [1, 21], 'It overlaps the wheel well on purpose. The real tank is shaped to sit around it, so match this to the maker’s drawing when you pick one.');
    put('Galley uppers', WOOD, [D + .7, q.end], [f - 16, f], [q.top + 24, 79], 'Leaves 24 inches above the counter. The plan’s drawing shows these from 60 inches up, but its table says 67. Pick one.');
    stage = 2;
    put('Garage cabinet front', WOOD, [G, q.L], [f - 16.75, f - 16], [1, q.bed], 'Just the front panels, so you can still see the gear behind them. One for each side. Electrical goes behind the driver one, water and heat behind the other.', { copies: 'y' });
    put('Bed platform', WOOD, [G, q.L], [-30, 30], [q.bed, q.bed + 1.5], 'Sixty inches wide. The lift bed in the plan stops here at night.');
    put('Mattress', SOFT, [G, q.L], [-30, 30], [q.bed + 1.5, q.bed + 9.5], 'Eight inches thick. Check sit-up room from the top of this to the ceiling.');
    put('Rixens heater', GEAR, [G + 2, G + 26], [f - 14, f], [22, 37], 'It sits on top of the tank. Leave yourself a way to get a hand in there.');
    put('Conduit tube', DARK, [G, q.L], [.9, 5.9], [2, 6], 'Loads from the rear doors. This is the length on the drawing, 76 inches. A 10 foot stick needs 120, and that would run up the aisle.');
    put('Bed overhead', WOOD, [G, q.L], [f - 12, f], [67, 79], 'Twelve inches deep on both sides.', { copies: 'y' });
    stage = 3;
    put('Packout bay', WOOD, [0, q.bay], [-f, -f + 24], [1, 52], 'Right behind the driver seat. The stack is 22 by 19, so the bay needs a little more than that inside.');
    put('Wet bath', SOFT, [q.bay, B], [-f, -f + 28], [1, 79], 'A half inch wall keeps the inside open. Thick walls eat a small bath fast.', { wall: mm(.5) });
    put('Bath door', SOFT, [q.bay + 2, q.bay + 24], [-f + 27, -f + 28.5], [2, 74], 'A 22 inch doorway facing the aisle.', { mode: 'cut' });
    put('Toilet', VAN, [B - 16.1, B - .6], [-f + .5, -f + 26.9], [1.5, 20], 'The C402 is 26.4 inches wide and the bath is only 27 inside. That is a tight fit, and thicker walls would not work.');
    put('Bench', WOOD, [B, q.end], [-f, -f + 20], [1, 18], 'An open box, so you can see how the batteries sit.', { wall: mm(.75) });
    put('Batteries', GEAR, [B + 2, B + 24], [-f + 1, -f + 19], [2, 16], 'Low and ahead of the axle, which is where you want the heavy stuff.');
    put('Driver uppers', WOOD, [B, q.end], [-f, -f + 12], [64, 79], 'The plan does not give a depth here, so 12 inches is a placeholder.');
    stage = 4;
    put('Driver wall', VAN, [0, q.L], [-w, -f], [1, q.H], 'Closes in the driver side. To see in later, tap Parts and hide it.');
    put('Roof', VAN, [0, q.L], [-w, w], [q.H, q.H + 1], 'A flat stand-in. The real roof is curved and has bows, and every cutout has to land between them.');
    put('A/C cutout', VAN, [G + 31.75, G + 45.75], [-6.6, 7.4], [q.H - 1, q.H + 2], 'Fourteen by fourteen, over the bed.', { mode: 'cut' });
    put('Flare', SOFT, [G + 16, G + 71], [w, w + 3], [44, 71.5], 'These hold the awning windows. The position is an estimate.', { copies: 'y' });
    put('Solar, front', DARK, [8, 58], [-27, 27], [q.H + 3, q.H + 4.5], 'Held up off the roof so air can get under it.');
    put('Maxxair fan', GEAR, [68, 84], [-8, 8], [q.H + 1, q.H + 6], 'Over the galley. The height is a rough stand-in.');
    put('Solar, rear', DARK, [88, 110], [-27, 27], [q.H + 3, q.H + 4.5], 'Same height as the front panel.');
    put('Nomadic X3', GEAR, [G + 23, G + 54.5], [-15.3, 16], [q.H + 1, q.H + 9], 'Covers its cutout with room all the way around. The height is a rough stand-in.');
    put('Starlink', VAN, [q.L - 20.2, q.L - 2.2], [-25, -5], [q.H + 3, q.H + 5], 'Out at the back, clear of the A/C.');
    put('Roof rack', DARK, [2, 170 / 172.2 * q.L], [w - 5.2, w - 2.2], [q.H + 1, q.H + 3], 'One rail on each side.', { copies: 'y' });
    put('Cab, stand-in', VAN, [-45, 0], [-w, w], [1, q.H - 6], 'Only here so it looks like a van. Do not measure from it.');
    put('Hood, stand-in', VAN, [-88, -45], [-w + 2, w - 2], [1, 38], 'Join it to the cab.', { mode: 'add' });
    const wheel = (name, x, wide, why) => out.push([{ op: 'cylinder', name, color: DARK, dia: mm(29), h: mm(wide), axis: 'y', at: [mm(x), mm(w - wide - 1), mm(-13.5)], mode: 'new', copies: 'y' }, why, stage]); wheel('Front wheel', -48, 9, 'The front axle is 48 inches ahead of the bulkhead. That number is an estimate from VanBuilder.'); wheel('Rear dual', 99.6, 17, 'The wheelbase is 147.6, so the rear axle lands about 100 inches behind the bulkhead. It should line up with the wheel well.');
    return out; } };

export const CABINET = { id: 'cabinet', title: 'Plywood base cabinet', icon: 'block', mins: 15, inches: true, about: 'A real van cabinet, one panel at a time, so the model gives you a cut list. It starts at the size of the plan’s sink cabinet.', start: 'Measure your plywood. Most “3/4” sheets are really about 0.71.', tip: 'Tap Parts, then Cut list, for every panel and its size. Add your saw blade width when you lay it out on a sheet.', sizes: [S('w', 'Width', 29.3, 10, 60), S('d', 'Depth', 17.6, 8, 36), S('h', 'Height, no top', 34, 12, 84), S('t', 'Plywood thickness', .71, .2, 1.25), S('kick', 'Toe kick height', 3.5, 0, 8)], check: v => v.h - v.kick < 8 * 25.4 ? 'That toe kick leaves too little cabinet.' : v.kick > 0 && v.kick < 25.4 ? 'Make the toe kick at least 1 inch, or 0 for none.' : '',
  make(v) {
    const { w, d, h, t, kick } = Object.fromEntries(Object.entries(v).map(([k, n]) => [k, n / 25.4])), out = [], put = (name, x, y, z, why, more = {}) => out.push([{ op: 'block', name, color: WOOD, w: mm(x[1] - x[0]), d: mm(y[1] - y[0]), h: mm(z[1] - z[0]), r: 0, wall: 0, at: [mm((x[0] + x[1]) / 2), mm((y[0] + y[1]) / 2), mm(z[0])], spot: 'corner', mode: 'new', ...more }, why]), X = w / 2, Y = d / 2, i = [-X + t, X - t];
    put('Side', [X - t, X], [-Y, Y], [0, h], 'The sides run full height and carry the weight. Left + right makes both.', { copies: 'x' });
    put('Bottom', i, [-Y, Y], [kick, kick + t], 'Fits between the sides, so it is the full width less two plywood thicknesses.');
    if (kick) put('Toe kick', i, [-Y + 3, -Y + 3 + t], [0, kick], 'Set back 3 inches so your toes fit under.');
    put('Back', i, [Y - t, Y], [kick + t, h], 'This keeps the box square and gives you something to bolt to the wall.');
    put('Top rail, front', i, [-Y, -Y + 3.5], [h - t, h], 'Holds the sides together. The counter screws down to it.');
    put('Top rail, back', i, [Y - t - 3.5, Y - t], [h - t, h], 'Same piece, moved to the back.');
    const s = kick + t + (h - kick - 2 * t) / 2; put('Shelf', i, [-Y + 1, Y - t], [s - t / 2, s + t / 2], 'Stops an inch short of the front so the doors can close.');
    put('Door', [1 / 16, X - 1 / 16], [-Y - t, -Y], [kick + 1 / 16, h - 1 / 16], 'A sixteenth of space all around, so they never rub. In a van, use latches that lock.', { copies: 'x' });
    return out; } };
