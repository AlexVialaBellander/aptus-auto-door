"""Makes the shortcut that lets Siri open the door. The page names the file what you say to Siri.
Only a Mac can sign one. Elsewhere it is made by hand: docs/iphone.md"""

import plistlib
import subprocess
import tempfile
from pathlib import Path

CAN_SIGN = Path("/usr/bin/shortcuts").exists()
ANSWER = "0D0044B1-0000-4000-8000-000000000001"
WORDS = "0D0044B1-0000-4000-8000-000000000002"


def make_shortcut(url: str, secret: str) -> bytes:
    """Signed as whoever uses this Mac, so it can be added by anyone who has them in their contacts."""
    actions = [
        _action(
            "downloadurl",
            UUID=ANSWER,
            WFURL=f"{url}/open",
            WFHTTPMethod="POST",
            ShowHeaders=True,
            WFHTTPHeaders={
                "Value": {
                    "WFDictionaryFieldValueItems": [
                        {"WFItemType": 0, "WFKey": _text("x-door-key"), "WFValue": _text(secret)}
                    ]
                },
                "WFSerializationType": "WFDictionaryFieldValue",
            },
        ),
        _action(
            "getvalueforkey", UUID=WORDS, WFDictionaryKey="said", WFInput=_result(ANSWER, "Contents of URL")
        ),
        _action(
            "showresult",
            Text={
                "Value": {
                    "string": "\ufffc",
                    "attachmentsByRange": {"{0, 1}": _result(WORDS, "Dictionary Value")["Value"]},
                },
                "WFSerializationType": "WFTextTokenString",
            },
        ),
    ]
    shortcut = {
        "WFWorkflowActions": actions,
        "WFWorkflowClientVersion": "1200",
        "WFWorkflowMinimumClientVersion": 900,
        "WFWorkflowMinimumClientVersionString": "900",
        "WFWorkflowIcon": {"WFWorkflowIconStartColor": 255, "WFWorkflowIconGlyphNumber": 59470},
        "WFWorkflowImportQuestions": [],
        "WFWorkflowInputContentItemClasses": [],
        "WFWorkflowTypes": [],
    }
    with tempfile.TemporaryDirectory() as folder:
        plain, signed = Path(folder) / "plain.shortcut", Path(folder) / "signed.shortcut"
        plain.write_bytes(plistlib.dumps(shortcut, fmt=plistlib.FMT_BINARY))
        command = [
            "/usr/bin/shortcuts",
            "sign",
            "--mode",
            "people-who-know-me",
            "-i",
            str(plain),
            "-o",
            str(signed),
        ]
        subprocess.run(command, check=True, capture_output=True)  # noqa: S603
        return signed.read_bytes()


def _action(name: str, **parameters: object) -> dict[str, object]:
    return {
        "WFWorkflowActionIdentifier": f"is.workflow.actions.{name}",
        "WFWorkflowActionParameters": parameters,
    }


def _text(text: str) -> dict[str, object]:
    return {"Value": {"string": text}, "WFSerializationType": "WFTextTokenString"}


def _result(uuid: str, name: str) -> dict[str, object]:
    return {
        "Value": {"OutputUUID": uuid, "OutputName": name, "Type": "ActionOutput"},
        "WFSerializationType": "WFTextTokenAttachment",
    }
