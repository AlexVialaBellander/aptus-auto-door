"""Whose face is this, and may it open the door? Runs on this machine."""

import re
import threading
import time
from collections import deque
from dataclasses import dataclass
from pathlib import Path
from statistics import median
from typing import Any, cast

import cv2
import numpy as np
from cv2.typing import MatLike

MODELS = Path(__file__).parent.parent / "models"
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


class Faces:
    """One folder per person, with their photos in it."""

    def __init__(self, folder: Path) -> None:
        self._folder = folder
        self._folder.mkdir(parents=True, exist_ok=True)
        self._detect = cv2.FaceDetectorYN.create(str(MODELS / "detect.onnx"), "", (320, 320), 0.7)
        self._recognise = cv2.dnn.readNetFromONNX(str(MODELS / "recognise.onnx"))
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
        return sorted((self._folder / name).glob("*.jpg")) if name in self._known else []

    def add(self, name: str, photo: bytes) -> None:
        if not NAME.fullmatch(name):
            raise ValueError("use letters, numbers and spaces")
        prints = self._prints(photo)
        if not prints:
            raise NoFace
        person = self._folder / name
        person.mkdir(exist_ok=True)
        (person / f"{len(list(person.glob('*.jpg')))}.jpg").write_bytes(photo)
        self._known.setdefault(name, []).append(prints[0])

    def forget(self, name: str) -> None:
        if name not in self._known:
            return
        for file in (self._folder / name).iterdir():
            file.unlink()
        (self._folder / name).rmdir()
        del self._known[name]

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
