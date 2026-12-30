"""How often would a stranger's face open the door? Runs everyone in the public LFW photo set through the same code,
at the size a face has on the door camera. Takes two minutes. Four of the strangers who get in seem to be one face filed
under two names: every recogniser we tried says so (Todd Haynes, Doug Duncan, Carlos Ruckauf, Abdullah Gul).
python tests/measure_faces.py <folder with lfw_funneled.tgz unpacked>"""

import sys
import tempfile
from multiprocessing import Pool
from pathlib import Path

import cv2
import numpy as np

from door.faces import Faces

WIDTH = 200  # pixels
APPROVED = 5  # photos of someone we know, the rest of theirs are them at the door
TRIED = 14  # photos of one person, at most


def prints(files):
    cv2.setNumThreads(1)
    faces, found = Faces(Path(tempfile.mkdtemp())), {}
    for file in files:
        small = cv2.resize(cv2.imread(str(file)), (WIDTH, WIDTH), interpolation=cv2.INTER_AREA)
        for face in faces._prints(cv2.imencode(".jpg", small)[1].tobytes())[:1]:
            found[file] = face
    return found


def main():
    people = [sorted(person.glob("*.jpg"))[:TRIED] for person in Path(sys.argv[1], "lfw_funneled").iterdir()]
    files = [file for photos in people for file in (photos if len(photos) >= 10 else photos[:1])]
    seen = {}
    with Pool(6) as pool:
        for part in pool.imap_unordered(prints, [files[start::60] for start in range(60)]):
            seen |= part
    first = {photos[0]: seen[photos[0]] for photos in people if photos and photos[0] in seen}
    right, wrong = [], []
    for photos in people:
        known = [seen[file] for file in photos if file in seen]
        if len(known) < 8:
            continue
        approved = np.stack(known[:APPROVED]).T
        right.append((np.stack(known[APPROVED:]) @ approved).max(1))
        strangers = [face for file, face in first.items() if file.parent != photos[0].parent]
        wrong.append((np.stack(strangers) @ approved).max(1))
    right, wrong = np.concatenate(right), np.concatenate(wrong)
    print(f"{len(right)} tries by the right person, {len(wrong)} by a stranger")
    for limit in (0.22, 0.25, 0.28, 0.30, 0.32, 0.34, 0.36):
        print(
            f"  {limit:.2f}: {(wrong >= limit).sum():5} strangers get in, {np.mean(right < limit):5.1%} of the right ones don't"
        )


if __name__ == "__main__":
    main()
