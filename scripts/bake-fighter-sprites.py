#!/usr/bin/env python3
"""
Headless Blender 5.x + Pillow 2.5D Fighting-Game Sprite Sheet Baker.

Usage:
  blender --background --python scripts/bake-fighter-sprites.py -- \
    --clips-dir /path/to/assets-source/characters/kael/clips \
    --out-dir /path/to/apps/web/public/assets/characters/kael \
    --portrait-src /path/to/assets-source/characters/kael/reference.png \
    --rim-color 1.0,0.45,0.12
"""

import argparse
import json
import math
import os
import sys
import tempfile

import bpy
import mathutils

# Ordered clips packed into the unified sprite sheet
CLIP_SPECS = [
    {"key": "idle", "file": "idle.glb", "frames": 6, "fps": 8, "repeat": -1},
    {"key": "walk", "file": "walk.glb", "frames": 6, "fps": 11, "repeat": -1},
    {"key": "jump", "file": "jump.glb", "frames": 6, "fps": 10, "repeat": 0},
    {"key": "light", "file": "light.glb", "frames": 5, "fps": 16, "repeat": 0},
    {"key": "heavy", "file": "heavy.glb", "frames": 6, "fps": 13, "repeat": 0},
    {"key": "special", "file": "special.glb", "frames": 6, "fps": 13, "repeat": 0},
    {"key": "block", "file": "block.glb", "frames": 4, "fps": 10, "repeat": 0},
    {"key": "hit", "file": "hit.glb", "frames": 4, "fps": 12, "repeat": 0},
    {"key": "ko", "file": "ko.glb", "frames": 6, "fps": 10, "repeat": 0},
]

CELL_SIZE = 256
GRID_COLS = 8


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []

    parser = argparse.ArgumentParser()
    parser.add_argument("--clips-dir", required=True)
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--portrait-src", required=False)
    parser.add_argument("--rim-color", default="1.0,0.55,0.2")
    parser.add_argument("--yaw-deg", type=float, default=68.0)
    parser.add_argument("--ortho-scale", type=float, default=2.65)
    return parser.parse_args(argv)


def setup_scene(rim_rgb, ortho_scale):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = CELL_SIZE
    scene.render.resolution_y = CELL_SIZE
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.compression = 15

    # Fast crisp sampling for 256x256 sprites
    if hasattr(scene, "eevee"):
        if hasattr(scene.eevee, "taa_render_samples"):
            scene.eevee.taa_render_samples = 16
        if hasattr(scene.eevee, "use_shadows"):
            scene.eevee.use_shadows = True

    # Color management for vivid game sprites
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 0.25

    # Subtle ambient world light so shadows never crush to black
    world = bpy.data.worlds.new("SpriteWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.38, 0.42, 0.52, 1.0)
        bg.inputs[1].default_value = 0.75

    # Orthographic camera looking straight along +Y at character center
    cam_data = bpy.data.cameras.new("SpriteCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    cam_data.clip_start = 0.1
    cam_data.clip_end = 50.0
    cam_obj = bpy.data.objects.new("SpriteCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, -5.0, 1.05)
    cam_obj.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    scene.camera = cam_obj

    # 3-point fighting-game studio lighting + elemental rim light
    def add_sun(name, energy, color, rot_deg):
        ldata = bpy.data.lights.new(name, type="SUN")
        ldata.energy = energy
        ldata.color = color
        lobj = bpy.data.objects.new(name, ldata)
        scene.collection.objects.link(lobj)
        lobj.rotation_euler = tuple(math.radians(a) for a in rot_deg)

    # Warm front-top key light
    add_sun("KeyLight", 2.8, (1.0, 0.96, 0.9), (52, 0, -28))
    # Cool side fill light
    add_sun("FillLight", 1.1, (0.78, 0.88, 1.0), (65, 0, 55))
    # Elemental back-rim light
    add_sun("RimLight", 2.4, rim_rgb, (42, 0, 155))


def import_and_clean_character(glb_path, yaw_deg):
    bpy.ops.import_scene.gltf(filepath=glb_path)

    armature = None
    character_meshes = []
    junk_objects = []

    for obj in list(bpy.data.objects):
        if obj.type == "ARMATURE":
            armature = obj
        elif obj.type == "MESH":
            has_armature = any(m.type == "ARMATURE" for m in obj.modifiers) or (
                obj.parent and obj.parent.type == "ARMATURE"
            )
            if has_armature and "icosphere" not in obj.name.lower():
                character_meshes.append(obj)
            else:
                junk_objects.append(obj)

    for junk in junk_objects:
        bpy.data.objects.remove(junk, do_unlink=True)

    if armature:
        armature.rotation_mode = "XYZ"
        armature.rotation_euler = (0.0, 0.0, math.radians(yaw_deg))
    else:
        for mesh in character_meshes:
            mesh.rotation_euler = (0.0, 0.0, math.radians(yaw_deg))

    # Determine animation frame range
    f_start, f_end = 0.0, 30.0
    if bpy.data.actions:
        best_action = max(bpy.data.actions, key=lambda a: a.frame_range[1] - a.frame_range[0])
        f_start, f_end = float(best_action.frame_range[0]), float(best_action.frame_range[1])

    return armature, character_meshes, f_start, f_end


def center_armature_horizontally(armature, meshes):
    if not armature or not meshes:
        return
    depsgraph = bpy.context.evaluated_depsgraph_get()
    xs = []
    zs = []
    for mesh in meshes:
        eval_obj = mesh.evaluated_get(depsgraph)
        me = eval_obj.to_mesh()
        if not me:
            continue
        mw = eval_obj.matrix_world
        step = max(1, len(me.vertices) // 400)
        for idx in range(0, len(me.vertices), step):
            co = mw @ me.vertices[idx].co
            xs.append(co.x)
            zs.append(co.z)
        eval_obj.to_mesh_clear()

    if xs:
        center_x = (min(xs) + max(xs)) / 2.0
        armature.location.x -= center_x
    if zs:
        min_z = min(zs)
        # Keep feet cleanly planted on Z=0 baseline so Phaser jumpHeight controls altitude
        if abs(min_z) > 0.02:
            armature.location.z -= min_z


def render_clip(glb_path, frame_count, yaw_deg, rim_rgb, ortho_scale, out_dir, prefix):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    setup_scene(rim_rgb, ortho_scale)
    armature, meshes, f_start, f_end = import_and_clean_character(glb_path, yaw_deg)

    scene = bpy.context.scene
    rendered_paths = []

    span = max(1.0, f_end - f_start)
    for idx in range(frame_count):
        t = idx / max(1, frame_count - 1) if frame_count > 1 else 0.0
        # For looping clips (idle/walk), avoid duplicating exact first & last frame
        if prefix in ("idle", "walk"):
            t = idx / frame_count
        frame_num = f_start + span * t
        scene.frame_set(int(round(frame_num)))
        if armature:
            armature.location = (0.0, 0.0, 0.0)
        bpy.context.view_layer.update()
        center_armature_horizontally(armature, meshes)
        bpy.context.view_layer.update()

        out_png = os.path.join(out_dir, f"{prefix}_{idx:02d}.png")
        scene.render.filepath = out_png
        bpy.ops.render.render(write_still=True)
        rendered_paths.append(out_png)

    return rendered_paths


def main():
    args = parse_args()
    rim_rgb = tuple(float(c) for c in args.rim_color.split(","))
    os.makedirs(args.out_dir, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="ec_bake_") as tmp_dir:
        all_frames = []
        manifest_clips = {}

        for spec in CLIP_SPECS:
            glb_path = os.path.join(args.clips_dir, spec["file"])
            if not os.path.exists(glb_path):
                print(f"WARN: Missing clip {glb_path}, skipping.")
                continue
            start_idx = len(all_frames)
            paths = render_clip(
                glb_path=glb_path,
                frame_count=spec["frames"],
                yaw_deg=args.yaw_deg,
                rim_rgb=rim_rgb,
                ortho_scale=args.ortho_scale,
                out_dir=tmp_dir,
                prefix=spec["key"],
            )
            all_frames.extend(paths)
            manifest_clips[spec["key"]] = {
                "start": start_idx,
                "end": start_idx + len(paths) - 1,
                "fps": spec["fps"],
                "repeat": spec["repeat"],
            }
            print(f"BAKED {spec['key']}: {len(paths)} frames (indices {start_idx}..{start_idx + len(paths) - 1})")

        # Stitch frames into a single grid spritesheet via Blender's native Image API (no external PIL needed inside Blender's Python!)
        total = len(all_frames)
        cols = GRID_COLS
        rows = math.ceil(total / cols)
        sheet_w = cols * CELL_SIZE
        sheet_h = rows * CELL_SIZE

        sheet = bpy.data.images.new("SpriteSheet", width=sheet_w, height=sheet_h, alpha=True)
        pixels = [0.0] * (sheet_w * sheet_h * 4)

        for idx, path in enumerate(all_frames):
            img = bpy.data.images.load(path)
            src = list(img.pixels)
            col = idx % cols
            row_from_top = idx // cols
            # Blender image pixels are bottom-up!
            row_from_bottom = (rows - 1) - row_from_top
            dst_x0 = col * CELL_SIZE
            dst_y0 = row_from_bottom * CELL_SIZE

            for y in range(CELL_SIZE):
                src_row_start = y * CELL_SIZE * 4
                dst_row_start = ((dst_y0 + y) * sheet_w + dst_x0) * 4
                pixels[dst_row_start : dst_row_start + CELL_SIZE * 4] = src[
                    src_row_start : src_row_start + CELL_SIZE * 4
                ]

            bpy.data.images.remove(img)

        sheet.pixels.foreach_set(pixels)
        out_png = os.path.join(args.out_dir, "spritesheet.png")
        sheet.filepath_raw = out_png
        sheet.file_format = "PNG"
        sheet.save()

        manifest = {
            "frameWidth": CELL_SIZE,
            "frameHeight": CELL_SIZE,
            "columns": cols,
            "rows": rows,
            "totalFrames": total,
            "originX": 0.5,
            "originY": 0.895,
            "clips": manifest_clips,
        }
        manifest_path = os.path.join(args.out_dir, "spritesheet.json")
        with open(manifest_path, "w", encoding="utf-8") as f:
            json.dump(manifest, f, indent=2)

        print(f"DONE: Saved {out_png} ({sheet_w}x{sheet_h}, {total} frames) and {manifest_path}")


if __name__ == "__main__":
    main()
