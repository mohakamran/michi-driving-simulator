"""Packs each Rocketbox avatar's body, head and hair textures into one 1024x512 WebP (Pillow needed).

    python scripts/people-textures.py      reads assets-src/people/tex, writes assets-src/people/atlas

Atlas: body (0,0,512,512), head (512,0,512,320), hair with transparency (512,320,512,192).
"""
import glob, os
from PIL import Image, ImageDraw, ImageFilter, ImageOps

SRC, OUT = 'assets-src/people/tex', 'assets-src/people/atlas'
os.makedirs(OUT, exist_ok=True)
# Skin area of the head texture (on a 400 px grid); above and around it is hair. Second item: box of extra hair.
FACE = {
    'Business_Female_02': ([(0,200),(95,200),(88,160),(78,145),(85,120),(110,75),(150,50),(200,42),(245,95),(290,112),(314,135),(302,180),(292,200),(400,205),(400,245),(120,245),(100,400),(0,400)], None),
    'Female_Adult_14': ([(0,180),(80,195),(105,150),(130,80),(160,55),(200,50),(240,90),(305,140),(312,160),(285,180),(400,182),(400,300),(230,300),(230,400),(0,400)], None),
    'Female_Child_01': ([(0,190),(60,200),(85,155),(76,130),(105,112),(130,80),(165,50),(200,35),(250,55),(290,112),(318,125),(312,152),(330,195),(400,190),(400,245),(205,245),(205,400),(0,400)], None),
}
STYLE = {'Business_Female_02': 'grey', 'Female_Adult_14': 'grey', 'Female_Child_01': 'dark'}

def tint(im, kind):
    g = ImageOps.grayscale(im.convert('RGB'))
    if kind == 'grey':
        t = ImageOps.colorize(g, '#4c4b4a', '#f4f2ee', mid='#b5b2ae')
    else:
        t = ImageOps.colorize(g, '#0b0807', '#6b5140', mid='#2a1d16')
    if im.mode == 'RGBA':
        t.putalpha(im.getchannel('A'))
    return t

for f in sorted(glob.glob(f'{SRC}/*_body_color.tga')):
    n = os.path.basename(f).split('__')[0]
    body = Image.open(f).convert('RGB').resize((512, 512), Image.LANCZOS)
    head = Image.open(glob.glob(f'{SRC}/{n}__*_head_color.tga')[0]).convert('RGB')
    if n in FACE:
        k = head.width / 400
        mask = Image.new('L', head.size, 255)
        ImageDraw.Draw(mask).polygon([(x * k, y * k) for x, y in FACE[n][0]], fill=0)
        mask = mask.filter(ImageFilter.GaussianBlur(5 * k))
        head = Image.composite(tint(head, STYLE[n]), head, mask)
    if n == 'Female_Child_01':  # the shirt is a glaring magenta: a softer rose
        r, g, b = body.split()
        hot = Image.eval(r, lambda v: 255 if v > 150 else 0)
        hot = Image.composite(hot, Image.new('L', hot.size), Image.eval(g, lambda v: 255 if v < 90 else 0))
        soft = ImageOps.colorize(ImageOps.grayscale(body), '#5a2530', '#f7c9d2', mid='#d9808f')
        body = Image.composite(soft, body, hot.filter(ImageFilter.GaussianBlur(1)))
    atlas = Image.new('RGBA', (1024, 512), (0, 0, 0, 255))
    atlas.paste(body, (0, 0))
    atlas.paste(head.resize((512, 320), Image.LANCZOS), (512, 0))
    hair = [h for h in glob.glob(f'{SRC}/{n}__*_opacity_color.tga') if 'glasses' not in h]
    if hair:
        h = Image.open(hair[0]).convert('RGBA')
        if n in STYLE:
            h = tint(h, STYLE[n])
        atlas.paste(h.resize((512, 192), Image.LANCZOS), (512, 320))
    atlas.save(f'{OUT}/{n}.webp', quality=74, alpha_quality=70, method=6)
    print(n, os.path.getsize(f'{OUT}/{n}.webp') // 1024, 'KB')

# Your own body, seen close up: the suit's body texture at full size (the head half stays empty).
body = Image.open(glob.glob(f'{SRC}/Business_Male_02__*_body_color.tga')[0]).convert('RGB').resize((1024, 1024), Image.LANCZOS)
atlas = Image.new('RGBA', (2048, 1024), (0, 0, 0, 255))
atlas.paste(body, (0, 0))
atlas.save(f'{OUT}/Driver.webp', quality=78, method=6)
print('Driver', os.path.getsize(f'{OUT}/Driver.webp') // 1024, 'KB')
