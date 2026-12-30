"""Whose face is this, and may it open the door? Runs on this machine."""

import os
import re
import threading
import time
from collections import deque
from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path
from statistics import median
from typing import Any, cast

import cv2
import httpx
import numpy as np
from cv2.typing import MatLike

ROOT = Path(__file__).parent.parent
DATA = Path(os.environ.get("DOOR_DATA", ROOT / "data"))  # keys, faces and calls. The one folder to keep
DETECT = ROOT / "models" / "detect.onnx"
# LVFace-T. Its makers only allow non-commercial research, so it isn't in this repo.
RECOGNISE = DATA / "recognise.onnx"
MAKERS = "https://huggingface.co/bytedance-research/LVFace/resolve/b12702ab1f5c721748e054a66dc90e1edd1f0724"
FILE = f"{MAKERS}/LVFace-T_Glint360K/LVFace-T_Glint360K.onnx"
SHA256 = "bf8da0e1e93c432d9a1d874a9ba0990f5859f970e8864b3990f2f33d11f9cdb3"
# How alike two faces are, from tests/measure_faces.py. Another recogniser needs other limits.
SAME_PERSON = 0.22  # to say a name. 1 stranger in 800 gets this far
CERTAIN = 0.32  # to open the door. 1 stranger in 110,000
OPENS = "opens"  # an empty file with this name next to someone's photos: their face opens the door
# Where the recogniser wants the eyes, the nose and the corners of the mouth in its 112 x 112 picture.
SPOTS = np.array(
    [(38.2946, 51.6963), (73.5318, 51.5014), (56.0252, 71.7366), (41.5493, 92.3655), (70.7299, 92.2041)]
)
NAME = re.compile(r"[\w][\w \-]{0,39}")
cv2.utils.logging.setLogLevel(cv2.utils.logging.LOG_LEVEL_ERROR)  # it warns about nothing at every start

type Print = np.ndarray[Any, np.dtype[np.float32]]


@dataclass(frozen=True)
class Seen:
    name: str
    certain: bool  # sure enough to open the door


class NoFace(Exception):
    """There is no face in the picture."""


def recogniser() -> Path:
    """The model that tells faces apart. The first start gets it from its makers, 77 MB."""
    if not RECOGNISE.exists():
        print("Getting the face model from its makers, this once: 77 MB", flush=True)
        model = httpx.get(FILE, follow_redirects=True, timeout=60).raise_for_status().content
        if sha256(model).hexdigest() != SHA256:
            raise ValueError(f"{FILE} isn't the file it was")
        RECOGNISE.parent.mkdir(mode=0o700, exist_ok=True)
        half = RECOGNISE.with_suffix(".part")
        half.write_bytes(model)
        half.replace(RECOGNISE)
    return RECOGNISE


class Faces:
    """One folder per person, with their photos in it."""

    def __init__(self, folder: Path) -> None:
        self._folder = folder
        self._folder.mkdir(parents=True, exist_ok=True)
        self._detect = cv2.FaceDetectorYN.create(str(DETECT), "", (320, 320), 0.7)
        self._recognise = cv2.dnn.readNetFromONNX(str(recogniser()))
        self._one_at_a_time = threading.Lock()
        self._known: dict[str, list[Print]] = {}
        self._took: deque[float] = deque(maxlen=100)  # seconds for each of the last pictures with a face
        for photo in sorted(self._folder.glob("*/*.jpg")):
            for face in self._prints(photo.read_bytes())[:1]:
                self._known.setdefault(photo.parent.name, []).append(face)

    def speed(self) -> float | None:
        """Seconds it usually takes to find and match the faces in a picture."""
        return median(self._took) if self._took else None

    def names(self) -> list[str]:
        return sorted(self._known)

    def photos(self, name: str) -> list[Path]:
        """In the order they were added."""
        if name not in self._known:
            return []
        return sorted((self._folder / name).glob("*.jpg"), key=lambda photo: int(photo.stem))

    def add(self, name: str, photo: bytes) -> None:
        if not NAME.fullmatch(name):
            raise ValueError("use letters, numbers and spaces")
        prints = self._prints(photo)
        if not prints:
            raise NoFace
        # Maja and maja are the same person: the page shows capitals, and a Mac keeps them in one folder.
        name = next((known for known in self._known if known.casefold() == name.casefold()), name)
        person = self._folder / name
        person.mkdir(exist_ok=True)
        number = 1 + max((int(old.stem) for old in person.glob("*.jpg")), default=-1)
        (person / f"{number}.jpg").write_bytes(photo)
        self._known = {
            **self._known,
            name: [*self._known.get(name, []), prints[0]],
        }  # who() may be reading it

    def remove(self, name: str, photo: Path) -> None:
        """One photo of someone with more of them."""
        photo.unlink()
        prints = [face for left in self.photos(name) for face in self._prints(left.read_bytes())[:1]]
        self._known = {**self._known, name: prints}

    def forget(self, name: str) -> None:
        if name not in self._known:
            return
        for file in (self._folder / name).iterdir():
            file.unlink()
        (self._folder / name).rmdir()
        self._known = {known: prints for known, prints in self._known.items() if known != name}

    def opens(self, name: str) -> bool:
        return name in self._known and (self._folder / name / OPENS).exists()

    def let_open(self, name: str, on: bool) -> None:
        if name not in self._known:
            return
        if on:
            (self._folder / name / OPENS).touch()
        else:
            (self._folder / name / OPENS).unlink(missing_ok=True)

    def who(self, picture: bytes) -> list[Seen | None]:
        """One for every face in the picture. None is someone we don't know."""
        return [self._name(face) for face in self._prints(picture)]

    def _name(self, face: Print) -> Seen | None:
        scores = {name: max(float(face @ one) for one in prints) for name, prints in self._known.items()}
        best = max(scores, key=lambda name: scores[name], default=None)
        if best is None or scores[best] < SAME_PERSON:
            return None
        return Seen(best, scores[best] >= CERTAIN)

    def _prints(self, data: bytes) -> list[Print]:
        """One unit vector per face, biggest face first."""
        image = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR) if data else None
        if image is None:
            return []
        scale = min(1.0, 1000 / max(image.shape[:2]))
        image = cv2.resize(image, None, fx=scale, fy=scale)
        with self._one_at_a_time:
            start = time.perf_counter()
            self._detect.setInputSize((image.shape[1], image.shape[0]))
            # The stubs promise an array here. Without a face it is None.
            boxes = cast("Print | None", self._detect.detect(image)[1])
            if boxes is None:
                return []
            prints = [
                self._print(_upright(image, box)) for box in sorted(boxes, key=lambda b: -float(b[2] * b[3]))
            ]
            self._took.append(time.perf_counter() - start)
            return prints

    def _print(self, face: MatLike) -> Print:
        self._recognise.setInput(
            cv2.dnn.blobFromImage(face, 1 / 127.5, mean=(127.5, 127.5, 127.5), swapRB=True)
        )
        vector = self._recognise.forward().flatten()
        return (vector / np.linalg.norm(vector)).astype(np.float32)


def _upright(image: MatLike, box: Print) -> MatLike:
    """The face, turned and scaled so its eyes, nose and mouth land as near to SPOTS as they can."""
    found = box[4:14].reshape(5, 2)
    turned = np.stack([-found[:, 1], found[:, 0]], axis=1)
    rows = np.stack([found, turned], axis=2).reshape(10, 2)
    a, b, x, y = np.linalg.lstsq(np.hstack([rows, np.tile(np.eye(2), (5, 1))]), SPOTS.flatten())[0]
    return cv2.warpAffine(image, np.array([[a, -b, x], [b, a, y]]), (112, 112))
