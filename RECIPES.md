# Recipes

A recipe is a list of steps in JSON. Paste one into **Tell it** and the app builds it, with every step still editable. The app's own steps use the same format.

Format: {"name":"...","units":"mm" or "in","steps":[...]}
X is right, Y is away from me, Z is up. Parts sit on Z=0, centered on X=0 Y=0. "at" for a block or cylinder is the center of its bottom. Angles are degrees. Use plain numbers, no math. Work out every position so features really touch and nothing floats.

Steps, in order:

    {"op":"block","as":"base","w":80,"d":50,"h":10,"r":5,"at":[0,0,0],"mode":"new"}  r = corner radius. "wall":2 makes an open-top box. mode: new, add (join) or cut. For add or cut, "b":"base" names the part.

    {"op":"cylinder","dia":20,"h":30,"top":20,"axis":"z","at":[0,0,10],"mode":"add","b":"base"}  top = top diameter, for cones.

    {"op":"sphere","dia":20,"at":[0,0,0],"mode":"new"}

    {"op":"hole","b":"base","face":"top","at":[[30,15],[-30,15]],"dia":4.5,"deep":5,"head":9,"sink":90}  at counts from the middle of the part. Leave out deep to go through. sink = countersink angle, or use "bore":4 for a flat recess.

    {"op":"stamp","b":"base","face":"front","at":[0,0],"shape":{"t":"rect","w":20,"h":10,"r":2,"a":0},"h":3,"cut":true,"through":true}  raises a shape from a face, or cuts it. Shapes: rect, circle (d), slot (w,h), hex (d), text (text,h). Faces: top bottom front back left right.

    {"op":"sketch","o":[0,0,0],"n":[0,0,1],"x":[1,0,0],"shapes":[{"t":"path","pts":[[0,0],[40,0],[40,10,0.5],[0,20]],"r":2}],"h":5,"mode":"new"}  pulls an outline along n. A third number bends the line to the next point (1 = half circle). Shapes inside a shape become openings. "do":"spin","about":{"p":[0,0],"d":[0,1]},"angle":360 spins it instead.

    {"op":"edges","b":"base","edges":"vertical","r":3,"bevel":false}  edges: all, top, bottom, vertical. Keep r under half the thickness.

    {"op":"hollow","b":"base","t":2,"open":"top"}

    {"op":"move","ids":["base"],"by":[10,0,0],"axis":"z","angle":90,"copy":false}

    {"op":"pattern","ids":["base"],"n":4,"by":[20,0,0],"join":true}  or "kind":"ring","axis":"z","at":[0,0,0]

    {"op":"mirror","ids":["base"],"axis":"x","at":0,"join":true}

    {"op":"combine","ids":["a","b"],"kind":"join"}  kind: join, cut, common

Round or bevel edges last.
