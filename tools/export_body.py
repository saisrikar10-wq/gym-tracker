# Builds public/body.glb from Z-Anatomy Startup.blend (CC BY-SA 4.0). Run with Blender 3.1+:
#   Blender -b Startup.blend --python tools/export_body.py -- public/body.glb 0.25 0.04 0.06
import bpy, bmesh, re, sys, json

OUT = sys.argv[sys.argv.index('--') + 1]
MUSCLE_RATIO = float(sys.argv[sys.argv.index('--') + 2])
BONE_RATIO = float(sys.argv[sys.argv.index('--') + 3])
OTHER_RATIO = float(sys.argv[sys.argv.index('--') + 4])

GROUPS = [
    ('Chest', ['pectoralis major', 'pectoralis minor']),
    ('Shoulders', ['deltoid']),
    ('Traps', ['trapezius']),
    ('Lats', ['latissimus dorsi']),
    ('Upper back', ['rhomboid', 'infraspinatus', 'teres major', 'teres minor', 'supraspinatus']),
    ('Lower back', ['iliocostalis', 'longissimus', 'spinalis', 'erector spinae', 'quadratus lumborum', 'multifidus']),
    ('Biceps', ['biceps brachii', 'brachialis', 'coracobrachialis']),
    ('Triceps', ['triceps brachii', 'anconeus']),
    ('Shins', ['tibialis anterior', 'extensor digitorum longus', 'extensor hallucis longus', 'fibularis', 'peroneus']),
    ('Forearms', ['brachioradialis', 'flexor carpi', 'extensor carpi', 'palmaris longus', 'flexor digitorum superficialis',
                  'flexor digitorum profundus', 'extensor digitorum', 'extensor digiti minimi', 'pronator', 'supinator',
                  'abductor pollicis longus', 'extensor pollicis', 'flexor pollicis longus', 'extensor indicis']),
    ('Abs', ['rectus abdominis', 'pyramidalis']),
    ('Obliques', ['external oblique', 'internal oblique', 'serratus anterior', 'abdominal oblique']),
    ('Glutes', ['gluteus', 'tensor fasciae latae', 'piriformis']),
    ('Quads', ['rectus femoris', 'vastus', 'sartorius', 'iliotibial']),
    ('Hamstrings', ['biceps femoris', 'semitendinosus', 'semimembranosus']),
    ('Adductors', ['adductor longus', 'adductor brevis', 'adductor magnus', 'gracilis', 'pectineus']),
    ('Calves', ['gastrocnemius', 'soleus', 'plantaris', 'flexor digitorum longus', 'flexor hallucis longus', 'tibialis posterior']),
    ('Neck', ['sternocleidomastoid', 'splenius', 'scalen', 'levator scapulae']),
]
SKIP = re.compile(r'platysma|fascia|linea alba|aponeurosis|retinaculum|sheath|bursa|ligament|transversus abdominis', re.I)

# Deep muscles that sit under a bigger one. Lit, they only poke through as blobs and strips,
# so they stay in the untappable "Other" layer.
DEEP = ['rhomboid', 'supraspinatus', 'pectoralis minor', 'coracobrachialis', 'gluteus minimus', 'piriformis',
        'plantaris', 'flexor digitorum longus', 'flexor hallucis longus', 'tibialis posterior',
        'quadratus lumborum', 'multifidus', 'semispinalis', 'colli', 'capitis',
        'iliocostalis', 'longissimus', 'spinalis']

# "Under": muscles drawn in the normal muscle colour but never lit or tapped.
def group_of(name):
    n = name.lower()
    if (any(k in n for k in DEEP) and 'splenius capitis' not in n) or 'splenius' in n and 'colli' in n:
        return 'Under'
    if 'adductor pollicis' in n or 'adductor hallucis' in n or 'extensor digitorum brevis' in n:
        return 'Other'
    for g, keys in GROUPS:
        for k in keys:
            if k in n:
                return g
    return 'Other'

def side_of(name):
    m = re.search(r'\.([lr])$', name)
    return m.group(1) if m else 'c'

def collect(colname):
    c = bpy.data.collections.get(colname)
    seen, res = set(), []
    def walk(col):
        for o in col.objects:
            if o.type == 'MESH' and not o.name.endswith('.g') and o.name not in seen and len(o.data.polygons) > 0:
                seen.add(o.name); res.append(o)
        for ch in col.children:
            walk(ch)
    walk(c)
    return res

muscles = collect('4: Muscular system')
bones = collect('1: Skeletal system')
print('muscles', len(muscles), 'bones', len(bones))

dg = bpy.context.evaluated_depsgraph_get()
scn = bpy.context.scene
holder = bpy.data.collections.new('ExportTmp')
scn.collection.children.link(holder)
buckets = {}
stats = {}

# Outer edge (|x|) of the rectus abdominis at each 1 cm of height, so the oblique sheets
# that wrap over the six-pack can be cut back to it (otherwise they hide and block the abs).
RECTUS_EDGE = {}
for o in muscles:
    if 'rectus abdominis muscle' in o.name.lower():
        for v in o.data.vertices:
            w = o.matrix_world @ v.co
            k = round(w.z * 100)
            RECTUS_EDGE[k] = max(RECTUS_EDGE.get(k, 0), abs(w.x))

def cut_over_abs(me):
    bm = bmesh.new(); bm.from_mesh(me)
    kill = []
    for f in bm.faces:
        c = f.calc_center_median()
        edge = max(RECTUS_EDGE.get(round(c.z * 100) + d, 0) for d in (-1, 0, 1))
        if edge and abs(c.x) < edge - 0.004 and c.y < -0.03:
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(me); bm.free()
    return len(kill)

ERECTOR_EDGE = {}
for o in muscles:
    if re.search(r'iliocostalis lumborum|longissimus thoracis', o.name, re.I) and not o.name.endswith('.g'):
        for v in o.data.vertices:
            w = o.matrix_world @ v.co
            k = round(w.z * 100)
            ERECTOR_EDGE[k] = max(ERECTOR_EDGE.get(k, 0), abs(w.x))

def trim(me, kill_if, keep=False):
    bm = bmesh.new(); bm.from_mesh(me)
    kill = [f for f in bm.faces if (not kill_if(f.calc_center_median())) == keep]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(me); bm.free()
    return len(kill)

LUMBAR_W = max(v for k, v in ERECTOR_EDGE.items() if 95 <= k <= 105)

def over_erectors(c):
    # The lat's flat lower sheet over the spine muscles, with a smooth diagonal top edge.
    f = 1.0 if c.z < 1.0 else max(0.0, 1 - (c.z - 1.0) / 0.17)
    f = f * f * (3 - 2 * f)
    return c.y > 0.02 and abs(c.x) < LUMBAR_W * f

# Faces split off a group, and where they go: hands below the wrist, feet below the ankle and
# the knee below the femur become plain "Under"; the lat's lumbar sheet becomes Lower back.
CUTS = {
    'Forearms': (lambda c: c.z < 0.87, 'Under'),
    'Shins': (lambda c: c.z < 0.10, 'Under'),
    'Hamstrings': (lambda c: c.z < 0.47, 'Under'),
    'Biceps': (lambda c: c.z > 1.38, 'Under'),
    # The serratus part that wraps behind the ribs under the shoulder blade.
    'Obliques': (lambda c: c.y > 0.03 and c.z > 1.1, 'Under'),
    # Neck muscles running down under the traps to the upper back.
    'Neck': (lambda c: c.y > 0.04 and c.z < 1.46, 'Under'),
    'Lats': (over_erectors, 'Lower back'),
}

def add(obj, key, ratio):
    ev = obj.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev)
    me.transform(obj.matrix_world)
    if 'abdominal oblique' in obj.name.lower():
        print('cut', obj.name, cut_over_abs(me))
    g = key.split('|')[0]
    if g in CUTS:
        pred, dest = CUTS[g]
        rest = me.copy()
        trim(rest, pred, keep=True)
        t2 = bpy.data.objects.new('tmp', rest)
        holder.objects.link(t2)
        m2 = t2.modifiers.new('d', 'DECIMATE'); m2.ratio = ratio
        buckets.setdefault(dest if dest == 'Under' else dest + '|' + key.split('|')[1], []).append(t2)
        print('split', obj.name, trim(me, pred), '->', dest)
    tmp = bpy.data.objects.new('tmp', me)
    holder.objects.link(tmp)
    mod = tmp.modifiers.new('d', 'DECIMATE')
    mod.ratio = ratio
    buckets.setdefault(key, []).append(tmp)

for o in muscles:
    if SKIP.search(o.name):
        continue
    g = group_of(o.name)
    key = g if g in ('Other', 'Under') else g + '|' + side_of(o.name)
    add(o, key, OTHER_RATIO if g == 'Other' else MUSCLE_RATIO * 0.6 if g == 'Under' else MUSCLE_RATIO)
    stats.setdefault(g, []).append(o.name)
for o in bones:
    add(o, 'Bones', BONE_RATIO)

bpy.context.view_layer.update()
final = []
for key, objs in buckets.items():
    bm = bmesh.new()
    deps = bpy.context.evaluated_depsgraph_get()
    for t in objs:
        ev = t.evaluated_get(deps)
        m = bpy.data.meshes.new_from_object(ev)
        bm.from_mesh(m)
        bpy.data.meshes.remove(m)
    for t in objs:
        bpy.data.objects.remove(t)
    me = bpy.data.meshes.new(key)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(key, me)
    holder.objects.link(ob)
    final.append(ob)
    print(key, len(me.polygons))

json.dump({k: sorted(v) for k, v in stats.items()}, open(OUT + '.groups.json', 'w'), indent=1)

for o in scn.objects:
    o.select_set(False)
for o in final:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True,
                          export_normals=True, export_materials='NONE', export_texcoords=False,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                          export_draco_position_quantization=12, export_draco_normal_quantization=8)
print('DONE')
