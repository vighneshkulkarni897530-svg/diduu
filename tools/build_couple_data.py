import os, json, math
from PIL import Image, ImageEnhance, ImageFilter
import numpy as np

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_DIR = os.path.join(BASE_DIR, 'assets')
OUT_JS = os.path.join(BASE_DIR, 'portrait-data.js')

# High-fidelity 144x144 grid (20,736 cells) - 44% higher resolution & crystal clarity
COLS = 144
ROWS = 144
RAMP = ' .,:;~=+*!#%@08&$'
RAMP_LEN = len(RAMP)

# Region IDs
R_WOMAN_HAIR = 1
R_WOMAN_FACE = 2
R_WOMAN_EYES = 3
R_MAN_FACE   = 4
R_MAN_EYES   = 5
R_MAN_HAIR   = 6
R_MAN_BODY   = 7
R_WOMAN_BODY = 8
R_BG         = 9
R_ACCENT     = 10

def process_portrait(cfg):
    img_path = os.path.join(ASSETS_DIR, cfg['file'])
    im = Image.open(img_path).convert('RGB')
    W_src, H_src = im.size

    enh_col = ImageEnhance.Color(im).enhance(cfg.get('color_enh', 1.28))
    enh_con = ImageEnhance.Contrast(enh_col).enhance(cfg.get('contrast_enh', 1.18))
    sharp = enh_con.filter(ImageFilter.UnsharpMask(radius=2.0, percent=175, threshold=1))
    im_small = sharp.resize((COLS, ROWS), Image.Resampling.LANCZOS)
    px = np.array(im_small, dtype=np.float32)

    lum_raw = (0.299 * px[:, :, 0] + 0.587 * px[:, :, 1] + 0.114 * px[:, :, 2]) / 255.0

    man_fc = cfg['manFace']
    woman_fc = cfg['womanFace']
    man_eye_l = man_fc['eyeL']
    man_eye_r = man_fc['eyeR']
    woman_eye_l = woman_fc['eyeL']
    woman_eye_r = woman_fc['eyeR']

    cells = []

    for r in range(ROWS):
        ny = r / float(ROWS)
        for c in range(COLS):
            nx = c / float(COLS)
            reg = cfg['classify'](nx, ny, px[r, c], lum_raw[r, c])

            R = px[r, c, 0]
            G = px[r, c, 1]
            B = px[r, c, 2]
            L = lum_raw[r, c]

            # Universal skin detection
            is_skin = (R > G and R > B and (R - min(G, B)) >= 8 and R > 55 and abs(G - B) < 52)
            in_woman_face = (reg == R_WOMAN_FACE)
            in_man_face   = (reg == R_MAN_FACE)

            # -------------------------------------------------------------
            # ADAPTIVE DYNAMIC RANGE & HIGH-DEFINITION SHADOW RECOVERY
            # -------------------------------------------------------------
            if in_woman_face:
                scale = cfg.get('woman_skin_boost', 1.48)
                R_out = min(255.0, R * scale + 35.0)
                G_out = min(242.0, G * scale + 26.0)
                B_out = min(225.0, B * scale + 22.0)
                if (R > G + 36 and R > 130) or (R > 175 and G < 140): # Defined rosy lips
                    R_out = min(255.0, R_out + 25.0); G_out = max(60.0, G_out * 0.85); B_out = max(80.0, B_out * 0.90)
                    idx = min(RAMP_LEN - 1, max(8, int(L * (RAMP_LEN - 1))))
                elif L > 0.65 and abs(R - G) < 22 and abs(G - B) < 22: # Teeth / bright smile
                    R_out = 255.0; G_out = 252.0; B_out = 248.0
                    idx = min(RAMP_LEN - 1, max(13, int(L * (RAMP_LEN - 1))))
                else:
                    L_disp = (0.299 * R_out + 0.587 * G_out + 0.114 * B_out) / 255.0
                    idx = min(RAMP_LEN - 1, max(6, int((L_disp ** 0.72) * (RAMP_LEN - 1))))

            elif in_man_face or (is_skin and cfg.get('skin_zone', lambda x, y: True)(nx, ny)):
                scale = cfg.get('skin_boost', 1.42)
                R_out = min(255.0, R * scale + 35.0)
                G_out = min(240.0, G * scale + 24.0)
                B_out = min(220.0, B * scale + 18.0)
                if L > 0.62 and abs(R - G) < 22 and abs(G - B) < 22: # Radiant smile / teeth
                    R_out = 255.0; G_out = 252.0; B_out = 248.0
                    idx = min(RAMP_LEN - 1, max(13, int(L * (RAMP_LEN - 1))))
                elif L < 0.28: # Mustache / beard shadow
                    R_out = max(R, 70.0); G_out = max(G, 55.0); B_out = max(B, 50.0)
                    idx = min(RAMP_LEN - 1, max(4, int(L * (RAMP_LEN - 1))))
                else:
                    L_disp = (0.299 * R_out + 0.587 * G_out + 0.114 * B_out) / 255.0
                    idx = min(RAMP_LEN - 1, max(6, int((L_disp ** 0.74) * (RAMP_LEN - 1))))

            # -------------------------------------------------------------
            # PORTRAIT SPECIFIC CLOTHING & TEXTURES
            # -------------------------------------------------------------
            elif cfg['id'] == 0 and ny > 0.58 and G > R and G > B:
                # P1: Vibrant green park lawn
                R_out = min(255.0, R * 0.90 + 15.0)
                G_out = min(255.0, G * 1.35 + 38.0)
                B_out = min(255.0, B * 0.85 + 10.0)
                L_disp = (0.299 * R_out + 0.587 * G_out + 0.114 * B_out) / 255.0
                idx = min(RAMP_LEN - 1, max(4, int((L_disp ** 0.82) * (RAMP_LEN - 1))))

            elif cfg['id'] == 0 and reg == R_WOMAN_BODY and (R > 120 and B > 95):
                # P1: Pink floral dress
                if L > 0.60:
                    R_out = 255.0; G_out = min(255.0, G * 1.15 + 30.0); B_out = min(255.0, B * 1.15 + 35.0)
                    idx = min(RAMP_LEN - 1, max(9, int(L * (RAMP_LEN - 1))))
                else:
                    R_out = min(255.0, R * 1.25 + 32.0)
                    G_out = min(240.0, G * 1.05 + 15.0)
                    B_out = min(250.0, B * 1.18 + 28.0)
                    L_disp = (0.299 * R_out + 0.587 * G_out + 0.114 * B_out) / 255.0
                    idx = min(RAMP_LEN - 1, max(6, int((L_disp ** 0.80) * (RAMP_LEN - 1))))

            elif cfg['id'] == 0 and reg == R_MAN_BODY and B > 50 and R < 90:
                # P1: Deep navy shirt
                R_out = max(R, 38.0)
                G_out = max(G, 68.0)
                B_out = min(255.0, max(B * 1.50, 180.0))
                idx = 5 if L > 0.15 else 4

            elif cfg['id'] == 0 and reg == R_MAN_BODY and ny > 0.60:
                # P1: Light beige trousers
                R_out = min(255.0, R * 1.12 + 20.0)
                G_out = min(245.0, G * 1.10 + 18.0)
                B_out = min(235.0, B * 1.05 + 15.0)
                L_disp = (0.299 * R_out + 0.587 * G_out + 0.114 * B_out) / 255.0
                idx = min(RAMP_LEN - 1, max(5, int((L_disp ** 0.84) * (RAMP_LEN - 1))))

            elif cfg['id'] == 1 and reg == R_ACCENT:
                # P2: Dark matte headphones around neck
                R_out = max(R * 0.9, 45.0)
                G_out = max(G * 0.9, 50.0)
                B_out = max(B * 1.0, 68.0)
                idx = 5

            elif cfg['id'] == 1 and 0.54 <= ny <= 0.72 and 0.12 <= nx <= 0.32 and (R > 175 and G < 95):
                # P2: Bright red sacred thread on wrist
                R_out = 255.0; G_out = 65.0; B_out = 30.0; idx = 9

            elif cfg['id'] == 2 and reg == R_MAN_BODY and 0.44 <= ny <= 0.74 and nx <= 0.48 and (R > G + 10):
                # P3: Boy Peach Shirt (crisp cloth folds & buttons)
                R_out = min(255.0, R * 1.08 + 15.0)
                G_out = min(235.0, G * 1.04 + 10.0)
                B_out = min(225.0, B * 1.04 + 8.0)
                L_disp = (0.299 * R_out + 0.587 * G_out + 0.114 * B_out) / 255.0
                idx = min(RAMP_LEN - 1, max(6, int((L_disp ** 0.80) * (RAMP_LEN - 1))))

            elif cfg['id'] == 2 and reg == R_MAN_BODY and ny > 0.70 and nx <= 0.48:
                # P3: Boy Trousers & Legs (100% full visibility all the way to bottom)
                R_out = min(230.0, max(R * 1.15, 168.0))
                G_out = min(225.0, max(G * 1.15, 162.0))
                B_out = min(235.0, max(B * 1.15, 178.0))
                L_disp = (0.299 * R_out + 0.587 * G_out + 0.114 * B_out) / 255.0
                idx = min(RAMP_LEN - 1, max(5, int((L_disp ** 0.82) * (RAMP_LEN - 1))))

            elif cfg['id'] == 2 and reg == R_WOMAN_BODY and nx > 0.44 and ny > 0.54:
                # P3: Royal Purple Dress with Shimmering Silver/Gold Zari Embroidery
                if L > 0.45 or (abs(R - B) < 28 and G > 100):
                    # Shimmering Zari embroidery motifs
                    R_out = min(255.0, R * 1.30 + 35.0)
                    G_out = min(255.0, G * 1.30 + 35.0)
                    B_out = min(255.0, B * 1.35 + 45.0)
                    idx = min(RAMP_LEN - 1, max(9, int(L * (RAMP_LEN - 1))))
                else:
                    R_out = max(R * 1.20, 138.0)
                    G_out = max(G * 0.95, 55.0)
                    B_out = max(B * 1.30, 195.0)
                    idx = min(RAMP_LEN - 1, max(5, int((L ** 0.80) * (RAMP_LEN - 1))))

            elif cfg['id'] == 2 and reg == R_BG:
                # P3: Sconce lamp and warm halo ambient wall
                d_lamp = math.hypot((nx - 0.49) * 0.95, (ny - 0.18) * 1.15)
                if d_lamp < 0.10:
                    # Warm glowing wall sconce fixture
                    R_out = min(255.0, R * 1.10 + 30.0)
                    G_out = min(240.0, G * 1.05 + 15.0)
                    B_out = min(200.0, B * 0.90 + 5.0)
                    idx = min(RAMP_LEN - 1, max(8, int(L * (RAMP_LEN - 1))))
                elif d_lamp < 0.28:
                    # Smooth radiant amber halo fading into ambient room wall
                    falloff = (0.28 - d_lamp) / 0.18
                    R_out = min(255.0, 32.0 * (1 - falloff) + 185.0 * falloff)
                    G_out = min(255.0, 36.0 * (1 - falloff) + 145.0 * falloff)
                    B_out = min(255.0, 50.0 * (1 - falloff) + 80.0 * falloff)
                    idx = 2 + int(falloff * 4)
                else:
                    # Elegant soft slate/charcoal room wall
                    R_out = 32.0; G_out = 36.0; B_out = 50.0; idx = 2

            elif cfg['id'] == 3 and nx < 0.48 and ny > 0.38 and (R > 130 and G > 110 and B < 135):
                # P4: Radiant Canary Yellow Kurti
                R_out = min(255.0, R * 1.25 + 20.0)
                G_out = min(248.0, G * 1.22 + 15.0)
                B_out = min(140.0, B * 0.70 + 5.0)
                L_disp = (0.299 * R_out + 0.587 * G_out + 0.114 * B_out) / 255.0
                idx = min(RAMP_LEN - 1, max(7, int((L_disp ** 0.78) * (RAMP_LEN - 1))))

            elif cfg['id'] == 3 and (ny > 0.55 and nx > 0.30) and (R > G + 15 and R > B):
                # P4: Rich Plum/Maroon Shirt
                R_out = min(255.0, max(R * 1.25, 178.0))
                G_out = max(G * 0.85, 45.0)
                B_out = max(B * 0.95, 75.0)
                L_disp = (0.299 * R_out + 0.587 * G_out + 0.114 * B_out) / 255.0
                idx = min(RAMP_LEN - 1, max(6, int((L_disp ** 0.80) * (RAMP_LEN - 1))))

            elif cfg['id'] == 3 and 0.58 <= ny <= 0.78 and 0.56 <= nx <= 0.76 and (R > 200 and G < 120 and B < 90):
                # P4: Sacred red/orange thread on wrist
                R_out = 255.0; G_out = 85.0; B_out = 30.0; idx = 9

            elif cfg['id'] == 3 and reg == R_BG:
                # P4: Train interior & window (cool metallic travel ambiance)
                R_out = min(110.0, max(R * 0.45, 38.0))
                G_out = min(130.0, max(G * 0.50, 48.0))
                B_out = min(160.0, max(B * 0.65, 68.0))
                idx = min(5, max(2, int(L * 6)))

            elif L < 0.28:
                # Deep glossy hair & dark shadows
                if B > R + 10 and B > G:
                    R_out = max(R, 45.0); G_out = max(G, 65.0); B_out = max(B, 180.0); idx = 5
                else:
                    R_out = max(R, 55.0); G_out = max(G, 52.0); B_out = max(B, 65.0); idx = 4
            else:
                # Soft ambient background
                R_out = min(140.0, max(R * 0.50, 32.0))
                G_out = min(145.0, max(G * 0.50, 36.0))
                B_out = min(165.0, max(B * 0.55, 50.0))
                idx = min(5, max(2, int(L * 6)))

            # -------------------------------------------------------------
            # LIVING EYE OVERRIDE
            # -------------------------------------------------------------
            d_mel = math.hypot(nx - man_eye_l[0], (ny - man_eye_l[1]) * 1.3)
            d_mer = math.hypot(nx - man_eye_r[0], (ny - man_eye_r[1]) * 1.3)
            d_wel = math.hypot(nx - woman_eye_l[0], (ny - woman_eye_l[1]) * 1.3)
            d_wer = math.hypot(nx - woman_eye_r[0], (ny - woman_eye_r[1]) * 1.3)

            if d_mel < 0.020 or d_mer < 0.020:
                reg = R_MAN_EYES
            elif d_wel < 0.020 or d_wer < 0.020:
                reg = R_WOMAN_EYES

            # Hair weight
            hw = 0.0
            if reg == R_WOMAN_HAIR:
                hw = cfg.get('woman_hair_weight', lambda x, y: 0.35)(nx, ny)
            elif reg == R_MAN_HAIR:
                hw = cfg.get('man_hair_weight', lambda x, y: 0.15)(nx, ny)

            # Radial bloom delay radiating outward from faces
            d_man = math.hypot((nx - man_fc['cx']) / 0.23, (ny - man_fc['cy']) / 0.20)
            d_woman = math.hypot((nx - woman_fc['cx']) / 0.23, (ny - woman_fc['cy']) / 0.20)
            d_face = min(d_man, d_woman)
            h_rand = (math.sin(c * 127.1 + r * 311.7) * 43758.5453) % 1.0
            delay = 0.20 + min(1.0, d_face / 3.0) * 3.6 + h_rand * 0.45

            cells.append([c, r, idx, int(L * 255), reg, int(R_out), int(G_out), int(B_out), int(hw * 100), round(delay, 2)])

    center_x = (man_fc['cx'] + woman_fc['cx']) * 0.5
    center_y = (man_fc['cy'] + woman_fc['cy']) * 0.5

    return {
        'id': cfg['id'],
        'title': cfg['title'],
        'subtitle': cfg['subtitle'],
        'animType': cfg['animType'],
        'animName': cfg['animName'],
        'cols': COLS,
        'rows': ROWS,
        'srcW': W_src,
        'srcH': H_src,
        'ramp': RAMP,
        'manFace': {
            'cx': man_fc['cx'],
            'cy': man_fc['cy'],
            'eyeL': [int(man_eye_l[0] * COLS), int(man_eye_l[1] * ROWS)],
            'eyeR': [int(man_eye_r[0] * COLS), int(man_eye_r[1] * ROWS)]
        },
        'womanFace': {
            'cx': woman_fc['cx'],
            'cy': woman_fc['cy'],
            'eyeL': [int(woman_eye_l[0] * COLS), int(woman_eye_l[1] * ROWS)],
            'eyeR': [int(woman_eye_r[0] * COLS), int(woman_eye_r[1] * ROWS)]
        },
        'center': [center_x, center_y],
        'cells': cells
    }

# =============================================================================
# PORTRAIT CONFIGURATIONS - 100% Full Uncropped Photographs (Normalized Coordinates)
# =============================================================================

# Portrait 1: Park Sunlight
def classify_p1(nx, ny, rgb, lum):
    if ny <= 0.24 and 0.20 <= nx <= 0.46:
        return R_MAN_HAIR
    elif 0.23 <= ny <= 0.38 and 0.20 <= nx <= 0.48:
        return R_MAN_FACE
    elif (ny <= 0.30 and 0.54 <= nx <= 0.88) or (0.33 <= ny <= 0.73 and 0.61 <= nx <= 0.82 and rgb[0] < 120 and rgb[1] < 90):
        return R_WOMAN_HAIR
    elif 0.27 <= ny <= 0.42 and 0.54 <= nx <= 0.79:
        return R_WOMAN_FACE
    elif nx <= 0.50 and ny > 0.38:
        return R_MAN_BODY
    elif nx > 0.50 and ny > 0.42:
        return R_WOMAN_BODY
    return R_BG

p1_cfg = {
    'id': 0,
    'title': 'Park Sunlight',
    'subtitle': 'Pink floral dress, navy shirt & fresh lawn',
    'animType': 'bloom',
    'animName': 'Solar Radial Bloom',
    'file': 'couple_1_park.jpg',
    'skin_boost': 1.38,
    'woman_skin_boost': 1.44,
    'manFace': {'cx': 0.37, 'cy': 0.32, 'eyeL': (0.32, 0.29), 'eyeR': (0.40, 0.31)},
    'womanFace': {'cx': 0.65, 'cy': 0.37, 'eyeL': (0.58, 0.34), 'eyeR': (0.70, 0.33)},
    'classify': classify_p1,
    'woman_hair_weight': lambda nx, ny: min(1.0, 0.25 + (ny - 0.33) / 0.38) if ny > 0.33 else 0.18,
    'man_hair_weight': lambda nx, ny: 0.12
}

# Portrait 2: Cozy Close-up
def classify_p2(nx, ny, rgb, lum):
    if nx <= 0.50:
        if ny <= 0.24 and 0.15 <= nx <= 0.50:
            return R_WOMAN_HAIR
        elif ny <= 0.47 and 0.12 <= nx <= 0.50:
            return R_WOMAN_FACE
        else:
            return R_WOMAN_BODY
    else:
        if ny <= 0.24 and 0.48 <= nx <= 0.97:
            return R_MAN_HAIR
        elif ny <= 0.47 and 0.48 <= nx <= 0.94:
            return R_MAN_FACE
        elif 0.45 <= ny <= 0.65 and 0.46 <= nx <= 0.94 and rgb[0] < 80 and rgb[1] < 80 and rgb[2] < 90:
            return R_ACCENT
        else:
            return R_MAN_BODY

p2_cfg = {
    'id': 1,
    'title': 'Cozy Close-up',
    'subtitle': 'Warm smile, headphones & gentle chin rest',
    'animType': 'matrix',
    'animName': 'Matrix Rain Stream',
    'file': 'couple_2_closeup.jpg',
    'skin_boost': 1.35,
    'woman_skin_boost': 1.42,
    'manFace': {'cx': 0.65, 'cy': 0.37, 'eyeL': (0.55, 0.32), 'eyeR': (0.73, 0.35)},
    'womanFace': {'cx': 0.30, 'cy': 0.37, 'eyeL': (0.23, 0.34), 'eyeR': (0.38, 0.36)},
    'classify': classify_p2,
    'woman_hair_weight': lambda nx, ny: 0.22,
    'man_hair_weight': lambda nx, ny: 0.14
}

# Portrait 3: Grace & Glow (Full Standing Couple with Sconce Light & Whole Room)
def classify_p3(nx, ny, rgb, lum):
    if nx <= 0.48:
        if 0.30 <= ny <= 0.38 and 0.29 <= nx <= 0.48 and rgb[0] < 120 and rgb[1] < 110:
            return R_MAN_HAIR
        elif 0.37 <= ny <= 0.47 and 0.29 <= nx <= 0.50:
            return R_MAN_FACE
        elif ny > 0.46:
            if (lum < 0.85 or rgb[0] > rgb[1] + 12) and (0.12 <= nx <= 0.48):
                return R_MAN_BODY
    else:
        if 0.38 <= ny <= 0.47 and 0.52 <= nx <= 0.72 and (rgb[0] < 95 and rgb[1] < 85):
            return R_WOMAN_HAIR
        elif 0.42 <= ny <= 0.57 and 0.50 <= nx <= 0.73:
            return R_WOMAN_FACE
        elif ny > 0.53 and (0.43 <= nx <= 0.88):
            if lum < 0.86 or rgb[2] > 70 or (rgb[0] > 100 and rgb[2] > 100):
                return R_WOMAN_BODY
    return R_BG

p3_cfg = {
    'id': 2,
    'title': 'Grace & Glow',
    'subtitle': 'Embroidered royal purple & peach, standing full length',
    'animType': 'spiral',
    'animName': 'Constellation Spiral',
    'file': 'couple_3_standing.jpg',
    'skin_boost': 1.48,
    'woman_skin_boost': 1.54,
    'skin_zone': lambda nx, ny: (0.33 <= ny <= 0.71),
    'manFace': {'cx': 0.40, 'cy': 0.40, 'eyeL': (0.37, 0.38), 'eyeR': (0.43, 0.39)},
    'womanFace': {'cx': 0.62, 'cy': 0.50, 'eyeL': (0.55, 0.50), 'eyeR': (0.68, 0.49)},
    'classify': classify_p3,
    'woman_hair_weight': lambda nx, ny: 0.25,
    'man_hair_weight': lambda nx, ny: 0.12
}

# Portrait 4: Golden Hour Ride (Full Train Scene, Radiant Faces & Flowing Braid)
def classify_p4(nx, ny, rgb, lum):
    is_braid = (0.35 <= ny <= 0.79 and 0.06 <= nx <= 0.43 and (rgb[0] < 105 and rgb[1] < 95 and rgb[2] < 110))
    if is_braid:
        return R_WOMAN_HAIR

    if nx >= 0.52:
        if 0.30 <= ny <= 0.40 and 0.53 <= nx <= 0.98 and rgb[0] < 110 and rgb[1] < 100:
            return R_MAN_HAIR
        elif 0.38 <= ny <= 0.60 and 0.54 <= nx <= 0.90:
            return R_MAN_FACE
        elif ny > 0.57:
            return R_MAN_BODY
    else:
        if 0.27 <= ny <= 0.35 and 0.33 <= nx <= 0.62:
            return R_WOMAN_HAIR
        elif 0.32 <= ny <= 0.47 and 0.35 <= nx <= 0.60:
            return R_WOMAN_FACE
        elif ny > 0.42:
            return R_WOMAN_BODY
    return R_BG

p4_cfg = {
    'id': 3,
    'title': 'Golden Hour Ride',
    'subtitle': 'Canary yellow kurti, plum shirt & flowing braid in train',
    'animType': 'velocity',
    'animName': 'Kinetic Velocity Sweep',
    'file': 'couple_4_train.jpg',
    'skin_boost': 1.45,
    'woman_skin_boost': 1.55,
    'skin_zone': lambda nx, ny: (ny > 0.29),
    'manFace': {'cx': 0.72, 'cy': 0.49, 'eyeL': (0.67, 0.43), 'eyeR': (0.78, 0.48)},
    'womanFace': {'cx': 0.47, 'cy': 0.42, 'eyeL': (0.42, 0.39), 'eyeR': (0.52, 0.42)},
    'classify': classify_p4,
    'woman_hair_weight': lambda nx, ny: min(1.0, 0.3 + (ny - 0.35) / 0.42) if 0.35 <= ny <= 0.79 and nx <= 0.43 else 0.20,
    'man_hair_weight': lambda nx, ny: 0.14
}

def main():
    configs = [p1_cfg, p2_cfg, p3_cfg, p4_cfg]
    portraits = []

    for cfg in configs:
        print(f"Processing Portrait {cfg['id'] + 1}: {cfg['title']}...")
        p_data = process_portrait(cfg)
        print(f"  -> Generated {len(p_data['cells'])} ASCII cells (100% full uncropped image)")
        portraits.append(p_data)

    out_obj = {
        'activeId': 0,
        'portraits': portraits,
        'cols': portraits[0]['cols'],
        'rows': portraits[0]['rows'],
        'srcW': portraits[0]['srcW'],
        'srcH': portraits[0]['srcH'],
        'ramp': portraits[0]['ramp'],
        'manFace': portraits[0]['manFace'],
        'womanFace': portraits[0]['womanFace'],
        'center': portraits[0]['center'],
        'cells': portraits[0]['cells']
    }

    with open(OUT_JS, 'w', encoding='utf-8') as f:
        f.write('// Living ASCII Portrait Data - Calibrated Monospace Collection (Full Images)\n')
        f.write('window.PORTRAIT_DATA = ')
        json.dump(out_obj, f, separators=(',', ':'))
        f.write(';\n')

    print(f"\nAll 4 portraits exported successfully to {OUT_JS}!")
    print(f"File size: {os.path.getsize(OUT_JS) / 1024:.1f} KB")

if __name__ == '__main__':
    main()
