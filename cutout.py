# Removes the background from one picture (used by server.js for the "Remove NFT background" option).
# Usage: python cutout.py input.png output.png [model]
import sys
from PIL import Image
from rembg import remove, new_session

model = sys.argv[3] if len(sys.argv) > 3 else "isnet-general-use"
try:
    session = new_session(model)
except Exception:
    session = new_session("silueta")
img = Image.open(sys.argv[1]).convert("RGBA")
if max(img.size) > 1024:
    img.thumbnail((1024, 1024))
out = remove(img, session=session, post_process_mask=True)
out.save(sys.argv[2])
