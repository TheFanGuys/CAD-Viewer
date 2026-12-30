// The course: short lessons where you make a real part. The coach says what to do next, points at it, and checks the result.
// Each lesson is a list of goals. A goal is met by the part itself, so there is no wrong order inside it and undoing is fine.
const near = (a, b, e = .02) => Number.isFinite(a) && Math.abs(a - b) <= e;

// ---------- building blocks for lessons ----------
const pick = (say, aim, ok) => ({ say, aim, ok: s => !!s.tool || (s.sel && (!ok || ok(s.sel))) });
const flat = q => q.kind === 'flat', up = q => q.kind === 'flat' && q.n.z > .9, front = q => q.kind === 'flat' && q.n.y < -.9;
const key = (id, name) => ({ say: `Tap *${name}* in the row of tools.`, glow: `#dock [data-t="${id}"]`, ok: s => s.tool?.id === id });
const same = (v, want) => Object.entries(want).every(([k, w]) => typeof w === 'number' ? near(v[k], w) : v[k] === w);
const set = (say, want) => ({ say, set: want, glow: Object.keys(want).map(k => '#e-' + k).join(','), ok: s => s.tool && same(s.tool.v, want) });
const go = { say: 'Looks right. Tap the orange check mark.', glow: '#cyes', ok: () => false };
const has = (op, test = () => true) => s => s.steps.some(q => q.op === op && test(q, q.v?.vals || {}));
const act = (name, done, pieces, why) => ({ name, done, pieces: [...pieces, go], why });
const PLATE = { op: 'block', w: 80, d: 50, h: 10, r: 5 };

const UNITS = [
  ['Unit 1: The basics', [
    { id: 'around', title: 'Getting around', mins: 3, icon: 'look', start: [{ op: 'block', w: 80, d: 50, h: 20, r: 5 }, { op: 'hole', face: 'top', at: [[0, 0]], dia: 22 }],
      idea: ['CAD is building with exact sizes. The part on the mat is a real solid, so every face, edge and hole can be tapped, measured and changed.', 'The grid is real size too. The numbers along its edge are millimeters, or inches if you tap mm at the top.'],
      goals: [
        { name: 'Pick a face', done: s => s.sel?.kind === 'flat', pieces: [{ say: 'Tap the *flat top* of the part. It turns yellow, and its size shows at the top.', aim: [28, 16, 20], ok: () => false }] },
        { name: 'Pick a hole', done: s => s.sel?.kind === 'hole', pieces: [{ say: 'Now tap *inside the hole*. The tools change to match what you picked.', aim: [-6.6, 8.8, 15], ok: () => false }] },
        { name: 'Spin the view', done: (s, b) => s.eye.angleTo(b.eye) > .25, pieces: [{ say: 'Drag *one finger* on the empty blue part to spin around it.', drag: [120, 30], ok: () => false }] },
        { name: 'Zoom', done: (s, b) => Math.abs(Math.log(s.far / b.far)) > .08, pieces: [{ say: '*Pinch* with two fingers to zoom. On a computer, scroll.', wheel: 1, ok: () => false }] },
        { name: 'Use the cube', done: s => s.eye.z > .99, pieces: [{ say: 'Tap *Top* on the cube in the corner to look straight down.', cube: 'Top', ok: () => false }], why: 'Straight-on views are best for lining things up.' },
        { name: 'Get it back in view', done: s => s.events.has('fit'), pieces: [{ say: 'Lost your part? The *square button* under the cube always brings it back. Tap it.', glow: '#fit', ok: () => false }] }],
      quiz: ['Your part slid off the screen. What gets it back fastest?', ['The square button under the cube', 'Starting a new part over again', 'Turning the phone off and on'], 0, 'Fit to screen centers whatever is on the mat, at any time.'] },
    { id: 'first', title: 'Your first part', mins: 4, icon: 'block', start: null,
      idea: ['Most parts start as a plain shape you trim and add to, like cutting a bracket from flat stock.', 'You can drag the orange arrows to get close, then type the exact number. Drag for the feel, type for the fit.'],
      goals: [
        act('Make a plate', has('block', q => near(q.w, 80) && near(q.d, 50) && near(q.h, 10)), [key('block', 'Block'), set('Try dragging an orange arrow. Then type *Width 80*, *Depth 50* and *Height 10*.', { w: 80, d: 50, h: 10 })], 'Every size you type can be changed later.'),
        { name: 'Paint it', done: (s, b) => s.color !== b.color, pieces: [pick('Tap the plate.', [0, 0, 10]), { say: 'Slide the tools sideways and tap *Color*.', glow: '#dock [data-t="paint"]', ok: s => s.panel === 'paint' }, { say: 'Pick *any color* you like.', glow: '.dots button:not(.on)', ok: () => false }], why: 'Colors carry over when you save a 3MF for a color printer.' }],
      quiz: ['You need a plate exactly 80 mm wide. What do you do?', ['Type 80 in the Width box', 'Drag until it looks about right', 'Count the squares by eye'], 0, 'Dragging gets you close. Typing makes it exact.'] },
    { id: 'holes', title: 'Holes that fit screws', mins: 5, icon: 'hole', start: [PLATE],
      idea: ['A screw needs a hole a bit bigger than the screw. That is a clearance hole. An M4 screw is 4 mm, so its hole is about 4.5 mm.', 'A countersink is the cone that lets a flat-head screw sit flush. Metric screws use 90 degrees and inch screws use 82.'],
      goals: [
        act('A clearance hole', has('hole', q => near(q.dia, 4.5) && !q.head), [pick('Tap the *top* of the plate.', [0, 0, 10], flat), key('hole', 'Hole'), set('Tap *M4* for the size. Then set *From left 10* and *From bottom 40*.', { dia: 4.5, u: 10, v: 40, headType: '', through: true })], '“From left” is measured to the center of the hole, same as on a shop drawing.'),
        act('A countersunk hole', has('hole', q => near(q.head, 9) && near(q.dia, 4.5)), [pick('Tap the *top* again.', [0, 0, 10], flat), key('hole', 'Hole'), set('Size *4.5*, tap *Sink 90°*, head *9*, *From left 70*, *From bottom 40*.', { dia: 4.5, headType: '90', head: 9, u: 70, v: 40, through: true })], 'Now a flat-head screw sits flush with the top.'),
        act('Change a hole', has('resize', q => near(q.dia, 5.5)), [pick('Tap *inside the plain hole* you made first.', [-30, 15, 10], q => q.kind === 'hole'), key('resize', 'Resize'), set('Tap *M5*, which is 5.5 mm.', { dia: 5.5 })], 'Bought the wrong screws? This is a two-tap fix.')],
      quiz: ['What size hole lets an M4 screw drop through?', ['About 4.5 mm', 'Exactly 4.0 mm', 'About 3.3 mm'], 0, 'It needs a little room. 3.3 mm is the size you would drill to cut threads for M4.'] },
    { id: 'steps', title: 'Changing your mind', mins: 4, icon: 'undo', start: [PLATE, { op: 'hole', face: 'top', at: [[30, 15], [-30, 15], [30, -15], [-30, -15]], dia: 4.5 }, { op: 'edges', edges: 'top', r: 1.5 }],
      idea: ['The row of buttons above the tools is your history. Each one is a step you took, in order.', 'Change an early step and everything after it rebuilds itself. This is what people pay for in big CAD programs.'],
      goals: [
        { name: 'Edit an early step', done: s => near(s.steps[0]?.h, 20), pieces: [{ say: 'Tap *Block*, the first step in the row.', glow: '#time button:first-child', ok: s => s.tool?.index === 0 }, { say: 'Change *Height* to *20*. Watch the holes go deeper by themselves.', generic: true, set: { h: 20 }, glow: '#e-h,#e-_h', ok: s => s.tool && near(s.tool.v.h ?? s.tool.v._h, 20) }, go], why: 'The holes were told to go all the way through, so they still do.' },
        { name: 'Undo', done: s => s.can.redo > 0, pieces: [{ say: 'Tap *Undo* at the top. Nothing you try is permanent.', glow: '#undo', ok: () => false }] },
        { name: 'Take a step out', done: s => !s.steps.some(q => q.op === 'edges'), pieces: [{ say: 'Tap *Round*, the last step in the row.', glow: '#time button:last-child', ok: s => s.tool && s.steps[s.tool.index]?.op === 'edges' }, { say: 'Scroll the card down and tap *Take this step out*.', glow: '#dropstep', ok: () => false }], why: 'The rest of the part stays just as it was.' }],
      quiz: ['The plate has to be thicker, after all the holes are done. What is the smart way?', ['Change the height in the Block step', 'Start a new plate from scratch', 'Stack a second plate on top'], 0, 'Fix it where it was decided. The later steps follow along.'] }]],
  ['Unit 2: Shaping', [
    { id: 'push', title: 'Push, pull, add and cut', mins: 5, icon: 'push', start: [{ op: 'block', w: 60, d: 40, h: 20 }],
      idea: ['Any flat face can be pulled out to add material or pushed in to remove it.', 'You can also stamp a shape or words on a face. A plus number raises it. A minus number cuts it in.'],
      goals: [
        act('Pull the top up', has('push', q => near(q.by, 10)), [pick('Tap the *top*.', [-20, 12, 20], up), key('push', 'Push, pull'), set('Drag the arrow up, or type *10*.', { by: 10 })]),
        act('Cut a pocket', has('stamp', q => q.cut && q.shape.t === 'rect' && near(q.h, 5)), [pick('Tap the *top* again.', [-20, 12, 30], up), key('shape', 'Shape'), set('*Up −5*, *Width 30*, *Height 20*, *From left 30*, *From bottom 20*.', { t: 'rect', h: -5, w: 30, l: 20, u: 30, v: 20 })], 'Minus goes into the part. Use “All the way through” for a window.'),
        act('Add your name', has('stamp', q => q.shape.t === 'text'), [pick('Tap the *front* face.', [0, -20, 15], front), key('words', 'Words'), set('Type any words you like. Then *Letter height 8*, *Up 1*, *From left 30*, *From bottom 15*.', { l: 8, h: 1, u: 30, v: 15 })], 'Raised letters print best about 1 mm tall, with strokes at least 1 mm wide.')],
      quiz: ['You type −3 in “Up” for a circle. What happens?', ['It cuts a 3 mm deep recess', 'It raises a 3 mm tall post', 'It shrinks the circle by 3 mm'], 0, 'Minus goes in, plus comes out.'] },
    { id: 'edges', title: 'Rounds and bevels', mins: 4, icon: 'round', start: [{ op: 'block', w: 60, d: 40, h: 20 }],
      idea: ['Sharp corners cut hands, chip and crack. A round spreads the load. A bevel is a flat slant that helps parts slide together.', 'Do edges last. They are the easiest thing to break when you change the shape later.'],
      goals: [
        act('Bevel the corners', has('edges', q => q.bevel && q.edges === 'vertical'), [pick('Tap the *upright corner edge* nearest you.', [30, -20, 9], q => q.type === 'edges'), key('bevel', 'Bevel'), set('Size *4*, then tap *All corners*.', { r: 4, all: 'vertical' })], 'One tap did all four corners.'),
        act('Round the top rim', has('edges', q => !q.bevel && near(q.r, 2)), [pick('Tap the *top* face.', [0, 0, 20], up), key('round', 'Round rim'), set('Size *2*.', { r: 2, all: '' })])],
      quiz: ['When should you usually add rounds?', ['Near the end', 'Before anything else', 'Only after printing'], 0, 'Later changes are less likely to break them.'] },
    { id: 'sketch', title: 'Sketch it, then pull it', mins: 6, icon: 'sketch', start: null,
      idea: ['When a block will not do, draw the outline flat and pull it up into a solid. Any shape inside another becomes an opening.', 'Two fingers move and zoom while you draw. Lines makes any outline, and dragging a purple dot bends a side into a curve.'],
      goals: [{ name: 'Draw a plate with a hole', done: has('sketch', q => q.shapes.length === 2 && near(q.h, 10)), pieces: [
        { say: 'Tap *Sketch*.', glow: '#dock [data-t="sketch"]', ok: s => s.sketch || s.tool?.id === 'sketch' },
        { say: '*Drag* from one corner to the other to draw a box.', draw: [[-28, 20], [28, -18]], glow: '[data-sk="rect"]:not(.on)', ok: s => s.tool || s.shapes.some(q => q.t === 'rect' && q.w > 0 && q.h > 0) && !s.drawing },
        { say: 'Make it exact: *Width 60*, *Height 40*, and *0* for both *Left, right* and *Up, down*.', set: { w: 60, h: 40, x: 0, y: 0 }, glow: '#e-w,#e-h,#e-x,#e-y', ok: s => s.tool || s.shapes.some(q => q.t === 'rect' && near(q.w, 60) && near(q.h, 40) && near(q.x, 0) && near(q.y, 0)) },
        { say: 'Tap *Circle*, then *drag* from the middle outward.', glow: '[data-sk="circle"]:not(.on)', click: '[data-sk="circle"]', draw: [[0, 0], [8, 0]], ok: s => s.tool || s.shapes.some(q => q.t === 'circle' && q.d > 0) && !s.drawing },
        { say: 'Set *Diameter 20*, and *0* for both positions.', set: { d: 20, x: 0, y: 0 }, glow: '#e-d,#e-x,#e-y', ok: s => s.tool || s.shapes.some(q => q.t === 'circle' && near(q.d, 20) && near(q.x, 0) && near(q.y, 0)) },
        { say: 'Tap the *orange check mark* to finish drawing.', glow: '#skyes', ok: s => s.tool?.id === 'sketch' },
        { say: 'Pull it up: set *How far* to *10*.', set: { h: 10 }, glow: '#e-h', ok: s => s.tool && near(s.tool.v.h, 10) }, go], why: 'To redraw it later, tap the Sketch step, then Change the drawing.' }],
      quiz: ['You draw a small circle inside a big square, then pull it up. What do you get?', ['A square block with a round hole', 'A square block with a round post', 'Two separate parts'], 0, 'Shapes inside shapes become openings.'] },
    { id: 'spin', title: 'Spin a shape', mins: 4, icon: 'turn', start: null,
      idea: ['Round parts like knobs, pulleys and spacers are half a profile spun around a line, the way a lathe works.', 'How far the shape sits from the line sets the hole. Touching the line makes it solid.'],
      goals: [{ name: 'Make a ring', done: has('sketch', q => q.do === 'spin'), pieces: [
        { say: 'Tap *Sketch*.', glow: '#dock [data-t="sketch"]', ok: s => s.sketch || s.tool?.id === 'sketch' },
        { say: '*Drag* out a tall, thin box to the right of the center cross.', draw: [[9, 14], [19, -12]], ok: s => s.tool || s.shapes.some(q => q.t === 'rect' && q.w > 0 && q.h > 0) && !s.drawing },
        { say: 'Set *Width 10*, *Height 30*, *Left, right 15*, *Up, down 0*.', set: { w: 10, h: 30, x: 15, y: 0 }, glow: '#e-w,#e-h,#e-x,#e-y', ok: s => s.tool || s.shapes.some(q => near(q.w, 10) && near(q.h, 30) && near(q.x, 15) && near(q.y, 0)) },
        { say: 'Tap the *orange check mark*.', glow: '#skyes', ok: s => s.tool?.id === 'sketch' },
        { say: 'Tap *Spin it around*. The yellow line is what it spins on.', set: { do: 'spin' }, glow: '#e-do [data-k="spin"]', ok: s => s.tool?.v.do === 'spin' }, go], why: 'The box started 10 mm from the line, so the hole is 20 mm across.' }],
      quiz: ['How do you make a spun part solid, with no hole?', ['Draw the shape touching the line', 'Draw the shape far from the line', 'Spin it only half way around'], 0, 'The gap to the line is what becomes the hole.'] }]],
  ['Unit 3: Working smart', [
    { id: 'repeat', title: 'Bolt circles', mins: 5, icon: 'repeat', start: [{ op: 'cylinder', dia: 80, h: 6 }, { op: 'cylinder', dia: 7, h: 14, at: [30, 0, -4], mode: 'new' }],
      idea: ['Never make the same thing twice. Make one, then repeat it in a row or around a circle. Mirror does the same for left and right halves.', 'Here is a pro trick: make pegs, repeat them, then cut them all away at once.'],
      goals: [
        act('Repeat in a circle', has('pattern', q => q.kind === 'ring' && q.n === 6 && q.join), [pick('Tap the *peg*.', [30, 0, 10], q => q.size.x < 20), key('repeat', 'Repeat'), set('Tap *In a circle*, set *6*, and turn on *Make it one part*.', { kind: 'ring', n: 6, join: true })], 'It goes around the 0, 0 point on the mat, so build round things there.'),
        act('Cut them away', has('combine', q => q.kind === 'cut'), [{ say: 'Tap the *disc*.', aim: [0, 0, 6], ok: s => !!s.tool || (s.sel && s.sel.size.z < 8) }, key('combine', 'Combine'), set('Tap *Cut away*.', { kind: 'cut' })], 'Six perfect holes, evenly spaced, from one peg.')],
      quiz: ['You need 8 holes instead of 6. What do you change?', ['The number in the Repeat step', 'Every hole, one at a time', 'The size of the disc'], 0, 'Tap Repeat, type 8, and the cut follows.'] },
    { id: 'box', title: 'Boxes and posts', mins: 6, icon: 'hollow', start: null,
      idea: ['A box is a solid block, hollowed out. For printed parts, start with walls about 2 mm thick. Under about 1.2 mm gets flimsy.', 'Posts hold screws or heat-set inserts. Join them to the box so it all prints as one piece.'],
      goals: [
        act('Start solid', has('block', q => near(q.w, 100) && near(q.d, 60) && near(q.h, 40)), [key('block', 'Block'), set('*Width 100*, *Depth 60*, *Height 40*.', { w: 100, d: 60, h: 40, wall: 0 })]),
        act('Hollow it out', has('hollow', q => near(q.t, 2)), [pick('Tap the *top*, the side that will be open.', [0, 0, 40], up), key('hollow', 'Hollow'), set('*Wall thickness 2*.', { t: 2, open: true })], 'The face you tapped is the one left open.'),
        act('Add a screw post', has('cylinder', q => q.mode === 'add' && near(q.dia, 10)), [{ say: 'Tap an *empty spot* on the mat first if a face is yellow. Then tap *Cylinder*.', glow: '#dock [data-t="cylinder"]', ok: s => s.tool?.id === 'cylinder', off: true }, set('Tap *Join*. *Diameter 10*, *Height 40*, then *Right 40*, *Back 20*, *Off the mat 0*.', { mode: 'add', dia: 10, h: 40, x: 40, y: 20, z: 0 })], 'Join melts it into the box. New part would leave it loose.'),
        act('Drill the post', has('hole', q => near(q.deep, 10)), [pick('Tap the *top of the post*.', [40, 20, 40], q => q.kind === 'flat' && q.w < 12), key('hole', 'Hole'), set('*Diameter 5.6*, turn off *All the way through*, *How deep 10*, *From left 5*, *From bottom 5*.', { dia: 5.6, through: false, deep: 10, u: 5, v: 5, headType: '' })], '5.6 mm suits many M4 heat-set inserts. Check the size printed on your pack.')],
      quiz: ['Your printed box flexes when you squeeze it. What is the first fix?', ['Thicker walls', 'A brighter color', 'A taller box'], 0, 'Tap the Hollow step and try 2.5 or 3 mm.'] },
    { id: 'fit', title: 'Parts that fit together', mins: 6, icon: 'combine', start: [{ op: 'block', w: 60, d: 40, h: 20, wall: 2 }, { op: 'block', w: 60, d: 40, h: 3, at: [80, 0, 0], mode: 'new' }],
      idea: ['Two parts the exact same size will not go together. You have to leave a gap, called clearance.', 'For 3D printing, start with about 0.3 mm on every side for a snug lid. Printers differ, so print a small test piece first.'],
      goals: [
        act('Give the lid a lip', has('stamp', q => near(q.shape.w, 55.4) && near(q.shape.h, 35.4)), [pick('Tap the *lid*, the thin plate on the right.', [80, 0, 3], q => up(q) && q.max.x > 100), key('shape', 'Shape'), set('The box opening is 56 by 36. Take 0.3 off each side: *Width 55.4*, *Height 35.4*, *Up 4*, *From left 30*, *From bottom 20*.', { t: 'rect', w: 55.4, l: 35.4, h: 4, u: 30, v: 20 })], '56 minus 0.3 on each side is 55.4.'),
        act('Put the lid on', has('move', q => near(q.by[0], -80) && near(Math.abs(q.angle), 180)), [pick('Tap the *lid* again.', [80, 0, 7], q => q.max.x > 100), key('move', 'Move'), set('Flip it over and set it on: tap *Tip sideways*, *Turn 180*, *Right −80*, *Up 16*.', { axis: 'y', angle: 180, x: -80, z: 16 })]),
        { name: 'Look inside', done: s => s.cut, pieces: [{ say: 'Tap the *Look* tab.', glow: '#tab-look', ok: s => s.tab === 'look' }, { say: 'Under “Cut it open”, tap *Side*.', glow: '#axes [data-a="x"]', ok: () => false }], why: 'See the thin gap between the lip and the wall? That is your clearance.' }],
      quiz: ['A 20 mm post has to slide into a printed hole. What size hole?', ['About 20.6 mm', 'Exactly 20 mm', 'About 19.5 mm'], 0, 'About 0.3 mm of room all the way around adds up to 0.6 mm on the diameter.'] }]],
  ['Unit 4: Making it real', [
    { id: 'print', title: 'Ready to 3D print', mins: 4, icon: 'solid', start: [{ op: 'block', w: 60, d: 40, h: 20, wall: 2, r: 4 }, { op: 'edges', edges: 'bottom', r: 1, bevel: true }],
      idea: ['Printers build up in layers. A slope steeper than about 45 degrees from upright sags without support, so put a big flat side on the bed.', 'Layers split apart easier than they snap across. Lay the part down so the load does not pull layers apart. Printed holes also come out a little small, so add 0.2 to 0.4 mm.'],
      goals: [
        { name: 'Check the part', done: s => s.tab === 'parts', pieces: [{ say: 'Tap the *Parts* tab. It shows the size, the weight, and whether it is a closed solid.', glow: '#tab-parts', ok: () => false }], why: '“No gaps found” means the slicer can read it. The weight is for a solid part, so a normal print is lighter.' },
        { name: 'Save it for the printer', done: s => s.events.has('stl') || s.events.has('3mf'), pieces: [{ say: 'Tap the *orange share button* at the top.', glow: '#share', ok: s => s.panel === 'share' }, { say: 'Tap *STL, to print*. Your slicer opens that file.', glow: '.tiles button:first-child', ok: () => false }], why: 'Use 3MF instead when the part has colors.' }],
      quiz: ['Which way should a flat plate sit on the printer?', ['Lying flat on its biggest side', 'Standing up on its thin edge', 'Balanced on one corner'], 0, 'It is stronger, sticks better and needs no support.'] },
    { id: 'measure', title: 'Measure and draw it up', mins: 4, icon: 'measure', start: [PLATE, { op: 'hole', face: 'top', at: [[-30, 0], [30, 0]], dia: 12 }],
      idea: ['Check the numbers that matter before you make anything. Hole spacing is the one that ruins parts most often.', 'A shop drawing puts the sizes on paper, so someone else can make or check the part without the CAD file.'],
      goals: [
        { name: 'Center to center', done: s => s.lines > 0, pieces: [{ say: 'Tap the *Measure* tab.', glow: '#tab-measure', ok: s => s.tab === 'measure' }, { say: 'Tap *inside one hole*.', aim: [-33.6, 4.8, 6.5], ok: s => s.picks > 0 }, { say: 'Now tap *inside the other one*.', aim: [26.4, 4.8, 6.5], ok: () => false }], why: 'It should say 60 mm center to center.' },
        { name: 'Print a drawing', done: s => s.events.has('pdf'), pieces: [{ say: 'Tap the *orange share button*.', glow: '#share', ok: s => s.panel === 'share' }, { say: 'Tap *Drawing, PDF*.', glow: '.tiles button:nth-child(4)', ok: () => false }], why: 'It has three views, overall sizes and a list of the holes.' }],
      quiz: ['Two holes must line up with studs in a wall. What do you measure?', ['Center to center', 'Edge to edge of the plate', 'The depth of the holes'], 0, 'Centers have to match, whatever size the holes are.'] }]],
  ['Final project', [
    { id: 'final', title: 'Keypad wall plate', mins: 15, icon: 'starters', start: null, keep: true,
      idea: ['Time to build one on your own. Make the plate on this list any way you like, in any order. The app ticks each line off as your part meets it.', 'Build it centered on 0, 0. Positions are measured from the middle of the plate.'],
      spec: [
        ['Plate 120 × 120 mm, 4 mm thick, centered on 0, 0', s => near(s.box.max.x - s.box.min.x, 120, .1) && near(s.box.max.y - s.box.min.y, 120, .1) && near((s.box.max.x + s.box.min.x) / 2, 0, .1) && s.solid(56, 0) && near(s.thick(56, 0), 4, .05)],
        ['Window 60 wide × 80 tall, through the middle', s => [[0, 0], [29, 39], [-29, 39], [-29, -39], [29, -39]].every(p => !s.solid(...p)) && [[32, 0], [-32, 0], [0, 42], [0, -42]].every(p => s.solid(...p))],
        ['Four 4.5 mm holes, 50 mm left and right and 50 mm up and down from center', s => [[50, 50], [-50, 50], [-50, -50], [50, -50]].every(p => s.holes.some(h => near(h.r, 2.25, .06) && Math.hypot(h.c[0] - p[0], h.c[1] - p[1]) < .3))],
        ['Rounded or beveled edges', has('edges')], ['Your words on the front', has('stamp', q => q.shape.t === 'text')], ['All one part', s => s.bodies === 1]],
      quiz: ['The keypad you bought is 2 mm wider than the window. What now?', ['Change the window step to 62', 'Throw the plate away', 'File the keypad down'], 0, 'That is the whole point of steps. Change one number and print again.'] }]],
];
const ALL = UNITS.flatMap(u => u[1]);

export function course(app, kit) {
  const { $, V, T, el: S } = app, { el, icon } = kit;
  let view = 'home', L = null, live = false, at = 0, base = null, shownKey = '', events = new Set(), unitWas = '', picked = -1, pending = false;
  const css = document.head.appendChild(document.createElement('style')), done = () => { try { const d = JSON.parse(app.store.get('course', '[]')); return Array.isArray(d) ? d : []; } catch { return []; } };
  const rich = t => { const s = el('span'); String(t).split(/\*([^*]+)\*/).forEach((q, i) => s.append(i % 2 ? el('b', { textContent: q }) : q)); return s; };

  function state() { // everything a goal can look at
    const s = kit.state(), eye = app.cam().position.clone().sub(app.ctl.target), parts = app.parts().filter(p => p.body), sel = s.sel, bb = sel?.p?.geo?.boundingBox, ray = (x, y) => { const r = new T.Raycaster(V(x, y, 1e4), V(0, 0, -1)); return parts.flatMap(p => r.intersectObject(p.mesh, false)).map(h => h.point.z).sort((a, b) => a - b); };
    return { ...s, eye: eye.clone().normalize(), far: app.isFlat() ? 1 / app.cam().zoom : eye.length(), sel: sel && sel.p ? { type: sel.type, kind: sel.kind, n: sel.n || V(), w: sel.w, size: bb.getSize(V()), max: bb.max } : null, shapes: s.shapes || [], events, cut: !$('cutc').hidden, tab: app.tab(), ...app.measured(), color: parts[0] ? parts[0].mesh.material.color.getHexString() : '', box: app.box(), bodies: parts.length, holes: parts.flatMap(p => p.holes || []), solid: (x, y) => ray(x, y).length > 0, thick: (x, y) => { const z = ray(x, y); return z.length ? z.at(-1) - z[0] : 0; } }; }
  const mark = () => { base = null; };
  const piece = s => { const g = L.goals[at]; return g.pieces.find(p => !p.ok(s)) || g.pieces.at(-1); };

  // ---------- the coach ----------
  function update() {
    if (!live || pending) return; const s = state(); if (!base) base = { eye: s.eye.clone(), far: s.far, color: s.color };
    if (L.spec) { const ok = L.spec.map(q => { try { return s.bodies > 0 && !s.tool && !s.sketch ? !!q[1](s) : null; } catch { return false; } }); if (ok.includes(null)) return paint('spec' + (shownKey.startsWith('spec') ? shownKey.slice(4) : ''), null); if (ok.every(Boolean)) return finish(); return paint('spec' + ok.map(Number).join(''), ok); }
    let moved = false; while (at < L.goals.length && L.goals[at].done(s, base) && !s.tool && !s.sketch) { const g = L.goals[at]; at++; moved = true; events.delete('fit'); base = { eye: s.eye.clone(), far: s.far, color: s.color }; if (g.why) setTimeout(() => app.toast(g.why, 5200), 80); }
    if (at >= L.goals.length) return finish(); const p = piece(s); paint(at + ':' + L.goals[at].pieces.indexOf(p), null, p); }
  function paint(k, ok, p) {
    if (k === shownKey) return; const first = shownKey.split(':')[0] !== k.split(':')[0]; shownKey = k; const box = $('coach'), n = L.spec ? L.spec.length : L.goals.length, now = L.spec ? (ok || []).filter(Boolean).length : at;
    const dots = el('div', { className: 'dotsrow' }, ...Array.from({ length: n }, (_, i) => el('i', { className: L.spec ? (ok?.[i] ? 'did' : '') : i < at ? 'did' : i === at ? 'now' : '' }))), out = el('button', { innerHTML: icon('no', 16) }); out.setAttribute('aria-label', 'Leave the lesson'); out.onclick = () => stop(true); dots.append(out);
    if (L.spec) { if (!ok && box.childElementCount) return; const list = el('ul', {}, ...L.spec.map((q, i) => el('li', { className: ok?.[i] ? 'did' : '' }, q[0]))); box.replaceChildren(dots, list); box.classList.toggle('mini', box.classList.contains('mini')); css.textContent = ''; }
    else { const skip = el('button', { textContent: 'Skip', className: 'skip' }); skip.onclick = () => { at++; mark(); shownKey = ''; if (at >= L.goals.length) finish(); else update(); }; box.replaceChildren(dots, el('p', {}, rich(p.say)), skip); css.textContent = p.glow ? `:is(${p.glow}){animation:glow 1.1s ease-in-out infinite alternate!important}` : ''; if (p.glow) setTimeout(() => document.querySelector(p.glow)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }), 60); if (first) { box.classList.remove('hop'); void box.offsetWidth; box.classList.add('hop'); } }
    box.hidden = false; app.resize(); }
  function overlay(svg) { // a pulsing ring on the spot to tap
    update(); if (!live || L.spec || pending) return; const s = state(), p = piece(s); if (!p?.aim || s.tool || s.panel) return; const q = app.at(V(...p.aim)); svg.append(S('circle', { cx: q[0], cy: q[1], r: 15, class: 'aim' }), S('circle', { cx: q[0], cy: q[1], r: 5, fill: '#ff6b1a', stroke: '#fff', 'stroke-width': 2 })); }
  function finish() { pending = true; css.textContent = ''; $('coach').hidden = true; setTimeout(() => { pending = false; live = false; view = 'quiz'; picked = -1; app.toast('Lesson work done'); kit.open(); }, 500); }
  async function begin(l) { if (!unitWas) { unitWas = app.unit(); app.store.set('course-unit', unitWas); } if (app.unit() !== 'mm') $('unit').click(); L = l; events = new Set(); at = 0; base = null; shownKey = ''; pending = true; const ok = await kit.run(l.start, l.title); pending = false; if (!ok) return; live = true; $('coach').replaceChildren(); if ($('cutc').hidden === false) document.querySelector('#axes [data-a=""]').click(); setTimeout(() => { base = null; update(); app.redraw(); }, 60); }
  function stop(ask) { live = false; css.textContent = ''; $('coach').hidden = true; if (unitWas && unitWas !== app.unit()) $('unit').click(); unitWas = ''; app.store.set('course-unit', ''); if (ask) { view = 'home'; app.toast('Lesson closed. Pick it up again any time.'); } app.resize(); app.redraw(); }

  // ---------- the course pages ----------
  const btn = (t, ic, fn, cls = '') => { const b = el('button', { innerHTML: ic ? icon(ic, 22) : '', className: cls }, t); b.onclick = fn; return b; }, para = (t, c = 'wide') => el('p', { className: c }, rich(t));
  function pages(close) {
    const d = done(); if (view === 'intro') return [kit.head(L.title, L.icon, null, () => { view = 'home'; kit.open(); }), el('div', { className: 'body tall read' }, ...L.idea.map(t => para(t)), ...(L.spec ? [el('ul', { className: 'wide list' }, ...L.spec.map(q => el('li', { textContent: q[0] })))] : [el('ul', { className: 'wide list' }, ...L.goals.map(g => el('li', { textContent: g.name })))]), btn(L.spec ? 'Start the project' : 'Start building', 'build', () => { kit.close(); begin(L); }, 'hot wide'))];
    if (view === 'quiz') { const [q, opts, right, why] = L.quiz, spin = ALL.indexOf(L) % opts.length, order = opts.map((_, i) => (i + spin) % opts.length), body = el('div', { className: 'body tall read' }, el('p', { className: 'wide ask', textContent: q }), ...order.map(i => { const b = btn(opts[i], '', () => { if (picked === right) return; picked = i; if (i === right && !d.includes(L.id)) app.store.set('course', JSON.stringify([...d, L.id])); kit.open(); }, 'wide opt' + (picked === i ? (i === right ? ' right' : ' wrong') : '')); b.dataset.right = i === right ? 1 : 0; return b; }));
      if (picked === right) { const n = ALL[ALL.indexOf(L) + 1]; body.append(para(why), btn('Keep this part', 'files', () => { kit.keep(L.title); app.toast('Saved in Recent work'); }), n ? btn('Next lesson', 'yes', () => { L = n; view = 'intro'; kit.open(); }, 'hot') : btn('Finish', 'yes', () => { view = 'home'; stop(); kit.open(); }, 'hot')); } else if (picked >= 0) body.append(para('Not that one. Try again.'));
      return [kit.head('Quick check', 'learn', null, () => { view = 'home'; stop(); kit.open(); }), body]; }
    const next = ALL.find(l => !d.includes(l.id)), all = !next, bar = el('div', { className: 'bar wide' }, el('i')); bar.firstChild.style.width = d.length / ALL.length * 100 + '%';
    return [kit.head('CAD 101', 'learn', null, close), el('div', { className: 'body tall' }, para(all ? 'You finished the course. Go make something. You can redo any lesson below.' : d.length ? `${d.length} of ${ALL.length} done. Each lesson makes a real part.` : `${ALL.length} short lessons, about an hour in all. No CAD experience needed. You learn by making real parts, and the app shows you where to tap.`, 'sub wide'), bar, ...(next ? [btn(d.length ? 'Next: ' + next.title : 'Start the course', next.icon, () => { L = next; view = 'intro'; kit.open(); }, 'hot wide')] : []),
      ...UNITS.flatMap(([name, list]) => [el('p', { className: 'wide unit', textContent: name }), ...list.map(l => { const b = btn('', d.includes(l.id) ? 'yes' : l.icon, () => { L = l; view = 'intro'; kit.open(); }, 'wide les' + (d.includes(l.id) ? ' did' : '')); b.append(el('span', { textContent: l.title }), el('small', { textContent: l.mins + ' min' })); return b; })]))]; }
  setTimeout(() => { const u = app.store.get('course-unit', ''); if (u && !live && !unitWas) { app.store.set('course-unit', ''); if (u !== app.unit()) $('unit').click(); } }, 0); // closed the app in the middle of a lesson
  $('fit').addEventListener('click', () => { events.add('fit'); update(); });
  return { live: () => live, pages, overlay, update, stop, saved: name => { events.add(name.split('.').pop().toLowerCase()); setTimeout(update, 50); }, now: () => live && !pending && !L.spec ? piece(state()) : null, lessons: ALL, begin, view: v => { view = v; }, where: () => ({ view, id: L?.id, at, live, pending }) };
}
