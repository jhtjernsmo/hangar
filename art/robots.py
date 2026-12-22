import bpy, math, sys, os
from mathutils import Vector

OUT = sys.argv[sys.argv.index("--") + 1]
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

sc.render.engine = "CYCLES"
sc.cycles.samples = 48
sc.cycles.use_denoising = True
sc.cycles.device = "CPU"
sc.cycles.max_bounces = 4
print("ENGINE", sc.render.engine, flush=True)
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = 640
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGBA"
try:
    sc.view_settings.view_transform = "Standard"
except Exception:
    pass

world = bpy.data.worlds.new("w"); sc.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.06, 0.055, 0.05, 1); bg.inputs[1].default_value = 0.8


def mat(name, color, metal=0.0, rough=0.35, emit=None, strength=0.0, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if "Coat Weight" in p.inputs:
        p.inputs["Coat Weight"].default_value = coat
    if emit:
        p.inputs["Emission Color"].default_value = (*emit, 1)
        p.inputs["Emission Strength"].default_value = strength
    return m


def coll(name):
    c = bpy.data.collections.new(name); sc.collection.children.link(c); return c


def put(obj, c, m=None, smooth=True, bevel=0, sub=0):
    for uc in obj.users_collection: uc.objects.unlink(obj)
    c.objects.link(obj)
    if m: obj.data.materials.append(m)
    if smooth and obj.type == "MESH":
        for poly in obj.data.polygons: poly.use_smooth = True
    if bevel:
        b = obj.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 4
    if sub:
        s = obj.modifiers.new("s", "SUBSURF"); s.levels = s.render_levels = sub
    return obj


def cyl(c, m, r, d, loc, rot=(0, 0, 0), **k):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=r, depth=d, location=loc, rotation=rot)
    return put(bpy.context.object, c, m, **k)


def sph(c, m, r, loc, scale=(1, 1, 1), **k):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=loc)
    o = bpy.context.object; o.scale = scale
    return put(o, c, m, **k)


def box(c, m, size, loc, rot=(0, 0, 0), bevel=0.08, **k):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return put(o, c, m, bevel=bevel, **k)


def torus(c, m, R, r, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=96, minor_segments=16, location=loc, rotation=rot)
    return put(bpy.context.object, c, m)


def base(c, glow):
    cyl(c, mat("plinth", (0.045, 0.043, 0.04), 0.0, 0.7), 1.15, 0.12, (0, 0, -0.06), bevel=0.03)
    torus(c, mat("ring", glow, 0.0, 0.5), 1.1, 0.02, (0, 0, 0.005))


# palette
SHELL = (0.86, 0.84, 0.80)
DARK = (0.09, 0.085, 0.08)
VIOLET = (0.85, 0.36, 0.22)
CYAN = (0.30, 0.52, 0.72)
AMBER = (0.92, 0.90, 0.85)

# ---------- 1. Claude Code agent: friendly upright bot ----------
A = coll("agent")
shell = mat("shell", SHELL, 0.0, 0.42, coat=0.2)
dark = mat("dark", DARK, 0.5, 0.25)
vis = mat("visor", VIOLET, emit=VIOLET, strength=0.9)
base(A, VIOLET)
sph(A, shell, 0.42, (0, 0, 0.72), scale=(1, 0.85, 1.15))          # torso
cyl(A, dark, 0.2, 0.1, (0, 0, 1.22))                               # neck
sph(A, shell, 0.4, (0, 0, 1.55), scale=(1.15, 1.0, 0.9))          # head
box(A, dark, (0.62, 0.2, 0.3), (0, -0.33, 1.56), bevel=0.12, sub=2)  # face plate
for x in (-0.13, 0.13):
    box(A, vis, (0.11, 0.06, 0.07), (x, -0.43, 1.57), bevel=0.03, sub=1)  # eyes
sph(A, vis, 0.07, (0, -0.37, 0.8))                                 # chest core
for s in (-1, 1):
    sph(A, shell, 0.12, (s * 0.47, 0, 0.98))                       # shoulder
    cyl(A, shell, 0.07, 0.42, (s * 0.53, -0.02, 0.72), rot=(0, s * 0.18, 0))
    sph(A, dark, 0.09, (s * 0.57, -0.03, 0.48))                    # hand
    cyl(A, dark, 0.09, 0.28, (s * 0.17, 0, 0.22))                  # legs
    sph(A, shell, 0.13, (s * 0.17, -0.04, 0.08), scale=(1, 1.3, 0.55))  # feet
cyl(A, dark, 0.015, 0.25, (0.22, 0, 1.98), rot=(0, 0.3, 0))        # antenna
sph(A, vis, 0.045, (0.26, 0, 2.1))

# ---------- 2. npm install drone: hovering quad ----------
D = coll("drone")
dshell = mat("dshell", (0.82, 0.81, 0.78), 0.1, 0.4, coat=0.2)
cy = mat("cyan", CYAN, emit=CYAN, strength=0.6)
base(D, CYAN)
sph(D, dshell, 0.42, (0, 0, 1.0), scale=(1, 1, 0.7))
sph(D, dark, 0.22, (0, 0, 1.27), scale=(1, 1, 0.35))
sph(D, dark, 0.2, (0, -0.33, 0.98), scale=(1.2, 0.6, 0.9))
sph(D, cy, 0.09, (0, -0.44, 0.99))                                 # eye
for i in range(4):
    a = math.pi / 4 + i * math.pi / 2
    x, y = math.cos(a) * 0.78, math.sin(a) * 0.78
    box(D, dark, (0.62, 0.08, 0.06), (x / 2, y / 2, 1.08), rot=(0, 0, a), bevel=0.02)
    cyl(D, dshell, 0.07, 0.12, (x, y, 1.1))
    torus(D, cy, 0.24, 0.012, (x, y, 1.18))
    for bb in (0, math.pi / 2):
        box(D, dark, (0.44, 0.05, 0.012), (x, y, 1.19), rot=(0, 0, a + bb + 0.4), bevel=0.005)
for k in range(3):                                                 # package crate under it
    pass
box(D, mat("crate", (0.55, 0.42, 0.28), 0.0, 0.8), (0.34, 0.34, 0.34), (0, 0, 0.17), bevel=0.03)
cyl(D, dark, 0.008, 0.45, (0, 0, 0.55))

# ---------- 3. unknown process: plain unmarked bot, ? for a face ----------
U = coll("unknown")
gshell = mat("gshell", (0.20, 0.195, 0.185), 0.0, 0.55)
gdark = mat("gdark", (0.06, 0.058, 0.055), 0.3, 0.35)
qm = mat("qmark", AMBER, emit=AMBER, strength=1.4)
cyl(U, mat("plinth_u", (0.045, 0.043, 0.04), 0.0, 0.7), 1.15, 0.12, (0, 0, -0.06), bevel=0.03)
for i in range(28):                                                 # dashed ring
    ang = i / 28 * 2 * math.pi
    box(U, mat("dash%d" % i, AMBER, 0.0, 0.5), (0.13, 0.035, 0.02), (math.cos(ang) * 1.1, math.sin(ang) * 1.1, 0.005), rot=(0, 0, ang + math.pi / 2), bevel=0.008)
sph(U, gshell, 0.42, (0, 0, 0.72), scale=(1, 0.85, 1.15))
cyl(U, gdark, 0.2, 0.1, (0, 0, 1.22))
sph(U, gshell, 0.4, (0, 0, 1.55), scale=(1.15, 1.0, 0.9))
box(U, gdark, (0.62, 0.2, 0.3), (0, -0.33, 1.56), bevel=0.12, sub=2)
for s_ in (-1, 1):
    sph(U, gshell, 0.12, (s_ * 0.47, 0, 0.98))
    cyl(U, gshell, 0.07, 0.42, (s_ * 0.5, -0.02, 0.72), rot=(0, s_ * 0.08, 0))
    sph(U, gdark, 0.09, (s_ * 0.52, -0.03, 0.48))
    cyl(U, gdark, 0.09, 0.28, (s_ * 0.17, 0, 0.22))
    sph(U, gshell, 0.13, (s_ * 0.17, -0.04, 0.08), scale=(1, 1.3, 0.55))
bpy.ops.object.text_add(location=(0, -0.445, 1.56), rotation=(math.pi / 2, 0, 0))
t = bpy.context.object
t.data.body = "?"; t.data.align_x = "CENTER"; t.data.align_y = "CENTER"; t.data.extrude = 0.01; t.data.size = 0.3
put(t, U, qm, smooth=False)

# ---------- 4. Codex: boxy bot on treads ----------
SAGE = (0.45, 0.66, 0.42)
X = coll("codex")
xs = mat("xshell", (0.84, 0.83, 0.80), 0.0, 0.45, coat=0.2)
xg = mat("xsage", SAGE, emit=SAGE, strength=0.8)
base(X, SAGE)
for s_ in (-1, 1):
    box(X, dark, (0.22, 0.75, 0.26), (s_ * 0.36, 0, 0.14), bevel=0.11, sub=1)       # treads
    for k in (-0.24, 0, 0.24):
        cyl(X, xs, 0.07, 0.24, (s_ * 0.36, k, 0.14), rot=(0, math.pi / 2, 0))
box(X, xs, (0.66, 0.5, 0.56), (0, 0, 0.6), bevel=0.1)                            # body
box(X, dark, (0.4, 0.04, 0.16), (0, -0.25, 0.66), bevel=0.02)                     # chest slot
box(X, xg, (0.26, 0.02, 0.03), (0, -0.27, 0.66), bevel=0.008)
cyl(X, dark, 0.09, 0.14, (0, 0, 0.94))
box(X, xs, (0.62, 0.48, 0.42), (0, 0, 1.18), bevel=0.12)                          # head
box(X, dark, (0.5, 0.06, 0.16), (0, -0.23, 1.2), bevel=0.05)                      # visor
box(X, xg, (0.36, 0.02, 0.035), (0, -0.265, 1.2), bevel=0.01)                     # single eye line
for s_ in (-1, 1):
    cyl(X, xs, 0.06, 0.38, (s_ * 0.4, 0, 0.62), rot=(0, 0, 0))
    box(X, dark, (0.12, 0.12, 0.12), (s_ * 0.4, -0.02, 0.4), bevel=0.04)
cyl(X, dark, 0.012, 0.2, (-0.2, 0, 1.48)); sph(X, xg, 0.035, (-0.2, 0, 1.59))

# ---------- 5. Gemini CLI: round bot on one wheel ----------
GOLD = (0.86, 0.68, 0.30)
G = coll("gemini")
gs = mat("gs", (0.85, 0.84, 0.81), 0.0, 0.38, coat=0.3)
gg = mat("gg", GOLD, emit=GOLD, strength=0.8)
base(G, GOLD)
torus(G, dark, 0.16, 0.07, (0, 0, 0.23), rot=(math.pi / 2, 0, math.pi / 2))         # wheel
cyl(G, gs, 0.07, 0.16, (0, 0, 0.23), rot=(0, math.pi / 2, 0))
cyl(G, dark, 0.05, 0.25, (0, 0, 0.42))
sph(G, gs, 0.5, (0, 0, 0.98))                                                      # round body
box(G, dark, (0.58, 0.16, 0.26), (0, -0.42, 1.06), bevel=0.11, sub=2)            # visor
for x in (-0.12, 0.12):
    box(G, gg, (0.1, 0.04, 0.07), (x, -0.505, 1.07), bevel=0.03, sub=1)                                             # eyes
for s_ in (-1, 1):
    cyl(G, dark, 0.02, 0.22, (s_ * 0.28, 0, 1.5), rot=(0, s_ * 0.5, 0))           # ear sensors
    sph(G, gg, 0.05, (s_ * 0.34, 0, 1.6))
    sph(G, gs, 0.11, (s_ * 0.52, -0.02, 0.86))                                      # stub arms

# ---------- 6. Fable: tall floating bot with an orbit ring ----------
SKY = (0.42, 0.62, 0.82)
FB = coll("fable")
fs = mat("fs", (0.86, 0.85, 0.82), 0.0, 0.35, coat=0.3)
fk = mat("fk", SKY, emit=SKY, strength=0.9)
base(FB, SKY)
cyl(FB, dark, 0.22, 0.05, (0, 0, 0.3))                                             # hover pad
cyl(FB, fk, 0.14, 0.02, (0, 0, 0.27))
bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=0.22, radius2=0.36, depth=0.9, location=(0, 0, 0.8))
put(bpy.context.object, FB, fs, bevel=0.05)                                        # tapered body
sph(FB, fs, 0.36, (0, 0, 1.25), scale=(1, 1, 0.35))                                # shoulders cap
cyl(FB, dark, 0.1, 0.12, (0, 0, 1.42))
sph(FB, fs, 0.3, (0, 0, 1.78), scale=(0.95, 0.9, 1.25))                            # tall head
box(FB, dark, (0.42, 0.14, 0.2), (0, -0.23, 1.8), bevel=0.09, sub=2)               # visor
box(FB, fk, (0.26, 0.02, 0.03), (0, -0.305, 1.8), bevel=0.01)
torus(FB, dark, 0.52, 0.025, (0, 0, 1.72), rot=(0.35, 0.2, 0))                     # orbit ring
sph(FB, fk, 0.05, (0.5, -0.14, 1.88))
for s_ in (-1, 1):
    cyl(FB, fs, 0.055, 0.5, (s_ * 0.4, 0, 0.98), rot=(0, s_ * 0.12, 0))
    sph(FB, dark, 0.07, (s_ * 0.43, -0.02, 0.7))

# ---------- lights + camera ----------
L = coll("light")
def light(kind, loc, energy, color, size=2):
    d = bpy.data.lights.new(kind, kind); d.energy = energy; d.color = color
    if kind == "AREA": d.size = size
    o = bpy.data.objects.new(kind, d); o.location = loc; L.objects.link(o)
    o.rotation_euler = (Vector((0, 0, 1.0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
light("AREA", (-3, -4, 5), 1000, (1.0, 0.97, 0.92), 3)
light("AREA", (4, 3, 3), 500, (1.0, 0.95, 0.9), 2)
light("AREA", (0, -3, -1), 80, (1.0, 0.95, 0.9), 2)

cam_d = bpy.data.cameras.new("cam"); cam_d.type = "ORTHO"; cam_d.ortho_scale = 3.0
cam = bpy.data.objects.new("cam", cam_d); L.objects.link(cam); sc.camera = cam
cam.location = (2.2, -7.4, 3.9)
cam.rotation_euler = (Vector((0, 0, 0.95)) - cam.location).to_track_quat("-Z", "Y").to_euler()

groups = {"agent": A, "drone": D, "unknown": U, "codex": X, "gemini": G, "fable": FB}
ONLY = sys.argv[sys.argv.index("--") + 2].split(",") if len(sys.argv) > sys.argv.index("--") + 2 else list(groups)
for name, c in groups.items():
    if name not in ONLY: continue
    for n2, c2 in groups.items():
        c2.hide_render = n2 != name
    sc.render.filepath = os.path.join(OUT, name + ".png")
    print("RENDER", name, flush=True); bpy.ops.render.render(write_still=True); print("SAVED", name, flush=True)
print("DONE")
