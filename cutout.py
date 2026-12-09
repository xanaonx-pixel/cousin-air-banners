# Removes the background from pictures (used by server.js for the "Remove NFT background" option).
# One picture:   python cutout.py input.png output.png [model]
# Worker mode:   python cutout.py --serve [model]   (reads "input<TAB>output" lines, answers "ok" or "err ...")
import sys
from PIL import Image
from rembg import remove, new_session


def load(model):
    try:
        return new_session(model)
    except Exception:
        return new_session("silueta")


def cut(session, src, dst):
    img = Image.open(src).convert("RGBA")
    if max(img.size) > 1024:
        img.thumbnail((1024, 1024))
    remove(img, session=session, post_process_mask=True).save(dst)


if len(sys.argv) > 1 and sys.argv[1] == "--serve":
    session = load(sys.argv[2] if len(sys.argv) > 2 else "isnet-general-use")
    for line in sys.stdin:
        try:
            src, dst = line.rstrip("\n").split("\t")
            cut(session, src, dst)
            print("ok", flush=True)
        except Exception as e:
            print("err", str(e).replace("\n", " ")[:200], flush=True)
else:
    cut(load(sys.argv[3] if len(sys.argv) > 3 else "isnet-general-use"), sys.argv[1], sys.argv[2])
