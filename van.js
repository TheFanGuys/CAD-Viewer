// The Transit camper, built in stages in Learn. All positions are inches from the cargo bulkhead (0) back to the rear doors,
// across from the middle of the van (driver side is minus, passenger side is plus), and up from the metal floor.
const mm = v => +(v * 25.4).toFixed(3), S = (id, label, v, min, max) => ({ id, label, v: mm(v), min: mm(min), max: mm(max) });
const VAN = '#dfe5f2', WOOD = '#e8b86d', TOP = '#8a5a3b', GEAR = '#ff8a3d', WATER = '#4aa8ff', SOFT = '#b9a4ff', DARK = '#3b4663';
const n = v => String(+v.toFixed(2)), FORD = 'Ford’s published size', PLAN = 'The build plan’s drawing', GUESS = 'An estimate. Tape it on the van', PICK = 'A choice you can change';
// Where each piece's edges come from: [source, how you would work it out].
const HOW = {
  Floor: q => [FORD, `The cargo floor is ${n(q.L)} long and ${n(q.W)} wall to wall. Half of ${n(q.W)} is ${n(q.W / 2)}, so it starts ${n(q.W / 2)} toward the driver side of the middle. One inch thick is the plan’s floor build-up.`],
  'Passenger wall': q => [FORD, `Half the van’s width is ${n(q.W)} ÷ 2 = ${n(q.W / 2)}. That is the bare metal. Take off ${n(q.build)} for insulation and panel, and the inside face lands at ${n(q.W / 2 - q.build)}. So the wall fills from ${n(q.W / 2 - q.build)} to ${n(q.W / 2)}. It stands on the 1 inch floor and stops at the roof, ${n(q.H)}.`],
  'Slider opening': q => [GUESS, `Ford lists the opening as ${n(q.doorW)} wide and 63 tall. Where it starts, ${n(q.door)} behind the bulkhead, is the estimate. It is cut a half inch deeper than the wall on each face.`],
  'Wheel well': q => [GUESS, `Ford gives ${n(q.gap)} between the wells. Half of that is ${n(q.gap / 2)}, so that is where the well starts, and it runs out to the wall. The start at ${n(q.well)}, the ${n(q.wellL)} length and the height still need a tape measure.`],
  'Sink cabinet': q => [PLAN, `The plan starts the galley ${n(q.entry)} back, which leaves you room to step in. It ends just past the slider opening: ${n(q.door)} + ${n(q.doorW)} + about 2. The counter is ${n(q.top)} high and 1 thick, so the cabinet stops at ${n(q.top - 1)}.`],
  Fridge: q => [PLAN, 'It starts where the sink cabinet ends. The width, depth and height are the fridge’s own size plus air space, as drawn. Check them against the spec sheet for the one you buy.'],
  'Drawers over tank': q => [PLAN, `It starts where the fridge ends and runs to the end of the galley at ${n(q.end)}. The tank below is 20 tall and sits on the 1 inch floor, so its top is at 21. The drawers start at 22 to clear it.`],
  Countertop: q => [PLAN, `Same footprint as the sink cabinet, 1 inch thick, on top of it. ${n(q.top - 1)} + 1 = ${n(q.top)}, your counter height.`],
  'Countertop, back': q => [PLAN, `Covers the fridge and drawers, so it starts where the first half ends and stops at ${n(q.end)}.`],
  Sink: q => [PICK, `Set 5 inches in from the front end of the counter. The cut is 15 by 13 and 8 deep. Use the cutout size printed in your sink’s instructions.`],
  'Fresh water, 30 gal': q => [PLAN, 'It starts behind the fridge and is centered near the rear axle, where the weight belongs. The 48 by 14 by 20 size is from the drawing, not from a tank maker.'],
  'Galley uppers': q => [PICK, `The counter is at ${n(q.top)}. Add 24 of working room and the uppers start at ${n(q.top + 24)}. They stop at 79, the finished ceiling in the plan.`],
  'Garage cabinet front': q => [PLAN, `The garage starts 1 inch behind the galley, at ${n(q.end + 1)}, and runs to the rear doors. The cabinet is 16 deep from the finished wall, and the panel is 3/4 thick. It stops at ${n(q.bed)}, under the bed.`],
  'Bed platform': q => [PLAN, `The bed is 60 wide, so it goes 30 each way from the middle. The bottom is at ${n(q.bed)}, which is the garage height you set.`],
  Mattress: q => [PLAN, `Sits on the platform: ${n(q.bed)} + 1.5 thick = ${n(q.bed + 1.5)}. Then 8 inches of mattress.`],
  'Rixens heater': q => [PLAN, 'The tank top is at 21, so this sits at 22. The size is from the drawing. Check the maker’s sheet, and the clearance it asks for.'],
  'Conduit tube': q => [PLAN, 'Just off the floor and near the middle, so it slides out between the cabinets.'],
  'Bed overhead': q => [PLAN, 'Twelve inches out from the finished wall on each side. The bottom at 67 and the top at 79 are the plan’s numbers.'],
  'Packout bay': q => [PLAN, `Starts at the bulkhead and is ${n(q.bay)} long. It backs up to the finished driver wall, ${n(q.W / 2 - q.build)} from the middle.`],
  'Wet bath': q => [PLAN, `Starts where the Packout bay ends, at ${n(q.bay)}, and is ${n(q.bath)} long. ${n(q.bay)} + ${n(q.bath)} = ${n(q.bay + q.bath)}. It is 28 deep and goes from the floor to the ceiling.`],
  'Bath door': q => [PLAN, `Two inches back from the front corner of the bath, and 22 wide. The cut only needs to pass through the wall that faces the aisle.`],
  Toilet: q => [PLAN, 'The width, depth and height come from the plan’s C402 numbers. It sits against the back wall of the bath.'],
  Bench: q => [PLAN, `Starts where the bath ends, ${n(q.bay + q.bath)}, and stops even with the galley at ${n(q.end)}. The seat is 18 high.`],
  Batteries: q => [PLAN, 'They have to fit inside the bench with room to get a hand in. The size is a stand-in until you pick batteries.'],
  'Driver uppers': q => [PICK, 'Right above the bench. The plan gives the height, 64 to 79, but not the depth. Twelve inches is a placeholder.'],
  'Driver wall': q => [FORD, `The passenger wall again, on the minus side. It fills from -${n(q.W / 2)} to -${n(q.W / 2 - q.build)}.`],
  Roof: q => [FORD, `The inside height is ${n(q.H)}, so the roof sits right on that number.`],
  'A/C cutout': q => [PLAN, 'A 14 by 14 hole near the middle, over the bed, where the plan’s roof drawing puts it. Move it if it lands on a roof bow.'],
  Flare: q => [GUESS, `Starts at the outside of the metal, ${n(q.W / 2)}, and sticks out 3. The plan marks the position as an estimate.`],
  'Solar, front': q => [PLAN, 'The roof drawing puts it from 8 to 58 back. It is 54 wide, so 27 each way from the middle.'],
  'Maxxair fan': q => [PLAN, 'The roof drawing puts it from 68 to 84 back, in the middle. The 5 inch height is a stand-in.'],
  'Solar, rear': q => [PLAN, 'The roof drawing puts it from 88 to 110 back, the same width as the front one.'],
  'Nomadic X3': q => [PLAN, 'The unit is about 31.5 by 31.3, centered over its cutout. The height is a stand-in.'],
  Starlink: q => [PLAN, 'About 2 inches in from the back edge of the roof, on the driver side. The thickness is a stand-in.'],
  'Roof rack': q => [PLAN, 'One 3 inch rail near each edge of the roof. The height is a stand-in.'],
  'Cab, stand-in': q => [PICK, 'Everything ahead of the bulkhead is a minus number. It is only for looks.'],
  'Hood, stand-in': q => [PICK, 'Keeps going forward from the cab. It is only for looks.'],
  'Front wheel': q => [GUESS, 'VanBuilder puts the front axle 48 ahead of the bulkhead. The tire size is a stand-in.'],
  'Rear dual': q => [FORD, 'Ford’s wheelbase is 147.6. Start 48 ahead of the bulkhead and go back 147.6, and you land at 99.6. The tire size is a stand-in.'],
};
const HOWC = {
  Side: q => [PICK, `The cabinet is ${n(q.w)} wide, so half is ${n(q.w / 2)}. One side sits with its outside face there. It is one sheet thick, ${n(q.t)}.`],
  Bottom: q => [PICK, `It fits between the sides: ${n(q.w)} − 2 × ${n(q.t)} = ${n(q.w - 2 * q.t)}. It sits on top of the ${n(q.kick)} toe kick.`],
  'Toe kick': q => [PICK, `Same width as the bottom, ${n(q.kick)} tall, set back 3 inches for your toes.`],
  Back: q => [PICK, `Sits on the bottom and runs to the top: ${n(q.h)} − ${n(q.kick)} − ${n(q.t)} = ${n(q.h - q.kick - q.t)}.`],
  'Top rail, front': q => [PICK, 'Same width as the bottom. 3 1/2 is wide enough to screw a counter to.'], 'Top rail, back': q => [PICK, 'The front rail again, pushed up against the back panel.'],
  Shelf: q => [PICK, 'Halfway between the bottom and the top rails, and an inch short of the front.'], Door: q => [PICK, `Half the cabinet width, ${n(q.w / 2)}, less a sixteenth at each edge.`],
};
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
    return out.map(o => [...o, HOW[o[0].name]?.(q)]); } };

// ---------- the two custom cabinets ----------
const HARD = '#5b6b8c', panel = (out, color = WOOD) => (name, x, y, z, why, how, more = {}) => out.push([{ op: 'block', name, color, w: mm(x[1] - x[0]), d: mm(y[1] - y[0]), h: mm(z[1] - z[0]), r: 0, wall: 0, at: [mm((x[0] + x[1]) / 2), mm((y[0] + y[1]) / 2), mm(z[0])], spot: 'corner', mode: 'new', ...more }, why, undefined, how && [how[0], how[1]]]), inches = v => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x / 25.4]));
const drill = out => (name, color, x, y, z, dia, len, why, how, more = {}) => out.push([{ op: 'cylinder', name, color, dia: mm(dia), h: mm(len), axis: 'y', at: [mm(x), mm(y), mm(z)], mode: 'new', ...more }, why, undefined, how]);
const TAPE = 'Measure this on your van', YOURS = 'A size you picked', MATH = 'Works out from your sizes', MAKER = 'From the hardware you buy';

export const OVERHEAD = { id: 'overhead', title: 'Overhead cabinet, lift-up doors', icon: 'hollow', mins: 20, inches: true, about: 'For a 2020 Transit high roof. Lift-up canopy doors, latch holes, and a slanted back to follow the wall.', start: 'The van’s wall leans in, so the cabinet is shallower at the top. The 10 is a guess. Hold a level straight up against your wall and measure the gap.',
  tip: 'Build it square, then cut the ends to fit with a cardboard template. Bolt through the back rails into the van’s steel ribs with plus nuts, never into the wall panel alone, and load test it before you drive or sleep under it. Pick the gas struts by the door’s weight. Check for a side curtain airbag before you drill.',
  sizes: [S('L', 'Length', 48, 16, 96), S('D', 'Depth at the bottom', 12, 7, 20), S('U', 'Depth at the top', 10, 5, 20), S('H', 'Height', 12, 8, 24), S('t', 'Plywood thickness', .47, .2, 1), { id: 'n', label: 'Doors', v: 2, min: 1, max: 3, count: true }, S('hole', 'Latch hole', 1, .3, 2)],
  check: v => v.U > v.D ? 'The top cannot be deeper than the bottom.' : v.U < v.D * .5 ? 'That is too much slant. Check the two depths.' : v.L / v.n < 10 * 25.4 ? 'Those doors would be under 10 inches wide. Use fewer.' : v.L / v.n > 40 * 25.4 ? 'Those doors would sag. Add another.' : '',
  make(v) {
    const n = v.n, { L, D, U, H, t, hole } = inches(v), out = [], put = panel(out), X = L / 2, F = -D / 2, i = [-X + t, X - t], back = z => F + D - (D - U) * z / H, f = q => String(+q.toFixed(2));
    put('End panel', [X - t, X], [F, F + D], [0, H], 'Start with both ends. Everything else hangs between them.', [YOURS, `Full depth, ${f(D)}, and full height, ${f(H)}. One sheet thick. The outside faces are ${f(L)} apart, so each sits ${f(X)} from the middle.`], { copies: 'x' });
    if (D - U > .02) out.push([{ op: 'sketch', name: 'Wall angle', face: { at: [mm(X), 0, mm(H / 2)], n: [1, 0, 0] }, o: [mm(X), mm(F), 0], n: [1, 0, 0], x: [0, 1, 0], shapes: [{ t: 'path', pts: [[mm(D), 0], [mm(D), mm(H)], [mm(U), mm(H)]] }], h: -mm(L), mode: 'cut' }, 'This is what makes it fit a van and not a kitchen. You draw a thin triangle on one end and cut it through both ends at once.', undefined, [TAPE, `The bottom is ${f(D)} deep and the top is ${f(U)}. The triangle is the ${f(D - U)} that has to go.`]]);
    put('Bottom', i, [F, back(t)], [0, t], 'The shelf your gear sits on. It is also what the latches grab.', [MATH, `Fits between the ends: ${f(L)} − 2 × ${f(t)} = ${f(L - 2 * t)}.`]);
    put('Top', i, [F, F + U], [H - t, H], 'Shorter front to back than the bottom, because of the slant.', [MATH, `Same length as the bottom, but only ${f(U)} deep.`]);
    put('Back rail, bottom', i, [back(t + 3) - t, back(t + 3)], [t, t + 3], 'There is no full back. The wall is the back, which saves weight and leaves room for wires. These rails are what you bolt through.', [MATH, 'Three inches tall. It sits just inside the slanted line, so it will not hit the wall.']);
    put('Back rail, top', i, [back(H - t) - t, back(H - t)], [H - t - 3, H - t], 'This one carries most of the load. Line it up with the van’s steel ribs.', [MATH, 'The same rail, moved up under the top.']);
    put('Hinge rail', i, [F, F + 2.5], [H - 2 * t, H - t], 'Doubles up the front edge so the hinge screws have something to bite.', [MATH, 'Glued right under the top, along the front.']);
    const bay = L / n, div = (x, more, why) => put('Divider', [x - t / 2, x + t / 2], [F, F + U - t - .75], [t, H - 2 * t], why, [MATH, 'It stops short of the back rails, so they can run full length in one piece.'], more); if (n === 2) div(0, {}, 'Stops the bottom from sagging in the middle.'); if (n === 3) div(bay / 2, { copies: 'x' }, 'One between each pair of doors.');
    const g = 1 / 16, door = (a, b, more, why) => put('Canopy door', [a + g, b - g], [F - t, F], [g, H - g], why, [MATH, `${f(L)} ÷ ${n} = ${f(bay)} for each door, less a sixteenth at every edge. Open, it sticks out about ${f(H)} into the aisle, so check your head.`], more), lift = 'It hinges at the top and lifts up like a canopy. A gas strut or lift hinge inside each bay holds it open.';
    if (n === 1) door(-X, X, {}, lift); if (n === 2) door(0, X, { copies: 'x' }, lift); if (n === 3) { door(-bay / 2, bay / 2, {}, lift); door(bay / 2, X, { copies: 'x' }, 'The two outside doors match, so one step makes both.'); }
    const d = drill(out), z = Math.max(1.75, t + hole / 2 + .5), at = n === 1 ? [[0, {}]] : n === 2 ? [[bay / 2, { copies: 'x' }]] : [[0, {}], [bay, { copies: 'x' }]], src = [MAKER, 'Centered on the door, near the bottom edge where your hand goes. Use the hole size and edge distance printed in your latch’s instructions.'];
    for (const [x, more] of at) { d('Latch hole', WOOD, x, F - t - .2, z, hole, t + .7, 'It goes in the front and out the back of the door.', src, { ...more, mode: 'cut' }); d('Latch (hardware)', HARD, x, F - t - .15, z, hole - .04, t + 1, 'A stand-in for the real push-button latch. It has to lock, or the doors will pop open on the first bump.', src, more); }
    return out; } };

export const GALLEY = { id: 'galley', title: 'Galley cabinet, sink, drawers, fridge', icon: 'block', mins: 30, inches: true, about: 'For a 2020 Transit. A sink bay, a stack of drawers and a fridge opening, with latch holes in every front.', start: 'Have the sink, fridge and drawer slides picked first. Their sizes decide the cabinet, not the other way around.',
  tip: 'Dry fit it in the van before any finish. The wall is not flat, so leave a gap behind it and cover it with the countertop. If it sits over a wheel well, cut a notch from a cardboard template. Bolt it to the floor and to the wall ribs: a loose cabinet is a flying one in a crash.',
  sizes: [S('L', 'Length', 62, 40, 96), S('D', 'Depth', 22, 15, 30), S('H', 'Height, no top', 35, 28, 42), S('t', 'Plywood thickness', .71, .4, 1), S('kick', 'Toe kick height', 3.5, 1, 6), S('sink', 'Sink bay, inside', 22, 12, 40), S('draw', 'Drawer bay, inside', 16, 8, 36), { id: 'n', label: 'Drawers', v: 3, min: 2, max: 5, count: true }, S('sw', 'Sink cutout, side to side', 15, 6, 36), S('sd', 'Sink cutout, front to back', 13, 6, 22), S('top', 'Countertop thickness', 1, .4, 2), S('hole', 'Latch hole', 1, .3, 2)],
  check(v) { const q = inches(v), left = q.L - 4 * q.t - q.sink - q.draw; return left < 12 ? `That leaves only ${Math.max(0, left).toFixed(1)} inches for the fridge. Make it longer or shrink a bay.` : q.sw > q.sink - 1 ? 'The sink cutout is too wide for its bay.' : q.sd > q.D - 4.5 - q.t ? 'The sink cutout is too deep, front to back. It would cut the rails.' : (q.H - q.kick) / v.n < 5 ? 'Those drawers are too short. Use fewer.' : ''; },
  make(v) {
    const n = v.n, { L, D, H, t, kick, sink, draw, sw, sd, top, hole } = inches(v), out = [], put = panel(out), d = drill(out), X = L / 2, F = -D / 2, B = D / 2, i = [-X + t, X - t], g = 1 / 16, f = q => String(+q.toFixed(2)), a = -X + t + sink, b = a + t + draw, m1 = a + t / 2, m2 = b + t / 2, s = -X + t + sink / 2, floor = kick + t, fridge = X - t - (b + t);
    put('End panel', [X - t, X], [F, B], [0, H], 'Both ends, full height. They carry the counter.', [YOURS, `Your depth, ${f(D)}, and height, ${f(H)}. The outside faces are ${f(L)} apart.`], { copies: 'x' });
    put('Bottom', i, [F, B], [kick, floor], 'One long piece ties the whole cabinet together.', [MATH, `${f(L)} − 2 × ${f(t)} = ${f(L - 2 * t)} long, sitting on top of the ${f(kick)} toe kick.`]);
    put('Toe kick', i, [F + 3, F + 3 + t], [0, kick], 'Set back 3 inches so your toes fit under.', [YOURS, 'Same length as the bottom.']);
    put('Divider, sink side', [a, a + t], [F, B - t], [floor, H - t], 'The sink bay is on the left of this.', [MATH, `Go in one panel thickness, then the ${f(sink)} sink bay. That is where this panel starts.`]);
    put('Divider, fridge side', [b, b + t], [F, B - t], [floor, H - t], 'Drawers on the left of it, fridge on the right.', [MATH, `Past the first divider, plus the ${f(draw)} drawer bay. That leaves ${f(fridge)} for the fridge.`]);
    put('Front rail', i, [F, F + 3.5], [H - t, H], 'The counter screws down to this from underneath.', [MATH, 'Lies flat on top of the dividers, 3 1/2 wide.']);
    put('Back rail, top', i, [B - t, B], [H - 4, H], 'Bolt through this into the van’s wall ribs.', [MATH, 'Stands on edge behind the dividers, 4 inches tall.']);
    put('Back rail, bottom', i, [B - t, B], [floor, floor + 3.5], 'Keeps the back square. The open space above it is for plumbing and wires.', [MATH, 'Stands on the bottom panel, behind the dividers.']);
    const lo = kick + g, hi = H - g, all = hi - lo, front = (name, x0, x1, z0, z1, why, how) => put(name, [x0 + g, x1 - g], [F - t, F], [z0, z1], why, how), cover = 'It covers half of each panel beside it, less a sixteenth so nothing rubs.';
    if (sink > 18) { const c = (-X + m1) / 2; front('Sink door, left', -X, c, lo, hi, 'Two doors, because one this wide would hit you in the aisle.', [MATH, cover]); front('Sink door, right', c, m1, lo, hi, 'The matching door.', [MATH, cover]); } else front('Sink door', -X, m1, lo, hi, 'One door over the sink bay.', [MATH, cover]);
    const fh = (all - (n - 1) / 8) / n, z = k => lo + k * (fh + 1 / 8);
    for (let k = 0; k < n; k++) put(n > 1 ? `Drawer box ${k + 1}` : 'Drawer box', [a + t + .5, b - .5], [F, B - t - 2], [z(k) + 1, z(k) + fh - 1.5], k ? 'The same box, one space up.' : 'A box in one step. In real life it is five pieces of 1/2 inch plywood.', [MAKER, `Most side-mount slides need 1/2 inch on each side, so the box is 1 inch narrower than the ${f(draw)} bay. Check your slides. In a van, buy the kind that lock shut.`], { wall: mm(.47), color: '#f3d6a0' });
    for (let k = 0; k < n; k++) front(`Drawer front ${k + 1}`, m1, m2, z(k), z(k) + fh, k ? 'Same size, one space up.' : 'Screws on from inside the drawer, so you can line it up last.', [MATH, `${f(all)} of height, less an eighth between fronts, split ${n} ways is ${f(fh)} each.`]);
    put('Countertop', [-X, X], [F - t - .5, B], [H, H + top], 'Hangs a half inch past the doors in front.', [MATH, `Full length. ${f(H)} + ${f(top)} puts the counter at ${f(H + top)}.`], { color: TOP });
    put('Sink cutout', [s - sw / 2, s + sw / 2], [F + 3.75, F + 3.75 + sd], [H - .5, H + top + .5], 'Centered in the sink bay, just behind the front rail.', [MAKER, 'Use the paper template that comes with your sink. Do not trust the outside size on the box.'], { mode: 'cut', color: TOP });
    put('Fridge (stand-in)', [b + t + .5, X - t - .5], [F, B - 2.5], [floor + .25, H - t - 1.25], 'Only a block, to check the fit. Many fridge makers have a CAD file you can open here with Files, Add to this one.', [MAKER, `A half inch on each side in the ${f(fridge)} opening, and 2 1/2 behind for air. Your fridge’s manual has the real numbers.`], { color: GEAR });
    const len = t + .9, y = F - t - .2, pull = [MAKER, 'Use the hole size and edge distance in your latch’s instructions.'], doorZ = hi - 2.5;
    if (sink > 18) { const c = (-X + m1) / 2; d('Latch hole, left door', WOOD, c - 2, y, doorZ, hole, len, 'Near the top, on the side away from the hinges.', pull, { mode: 'cut' }); d('Latch hole, right door', WOOD, c + 2, y, doorZ, hole, len, 'Matches the left one.', pull, { mode: 'cut' }); } else d('Latch hole, door', WOOD, m1 - 2.5, y, doorZ, hole, len, 'Near the top, on the side away from the hinges.', pull, { mode: 'cut' });
    for (let k = 0; k < n; k++) d(`Latch hole, drawer ${k + 1}`, WOOD, (m1 + m2) / 2, y, z(k) + fh / 2, hole, len, k ? 'Same spot on the next one.' : 'Centered. It goes through the front and the box behind it. Every drawer in a van needs to lock.', pull, { mode: 'cut' });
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
    return out.map(o => [...o, undefined, HOWC[o[0].name]?.({ w, d, h, t, kick })]); } };
