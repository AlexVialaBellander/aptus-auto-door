import { cn } from "cn"
import { PlusIcon } from "lucide-react"
import { useCallback, useEffect, useState, type FormEvent } from "react"

import { DotButton } from "@/dots"
import { door, words, type Face } from "@/lib/api"
import { feel } from "@/lib/feel"
import { FinalButton, Problem, SavedSwitch, ScreenHeader, Sheet, Tile, Tiles, useLast } from "@/sheet"
import { Input } from "@/components/ui/input"

type Person = { name: string; photos: string[]; opens: boolean }

async function loadPeople(): Promise<Person[]> {
  const load = async ({ name, photos, opens }: Face) => ({
    name,
    opens,
    photos: await Promise.all(Array.from({ length: photos }, (_, photo) => door.facePhoto(name, photo))),
  })
  return Promise.all((await door.faces()).map(load))
}
const count = (photos: number) => `${photos} ${photos === 1 ? "photo" : "photos"}`

export function FacesScreen() {
  const [people, setPeople] = useState<Person[] | null>(null)
  const [adding, setAdding] = useState(false)
  const [opened, setOpened] = useState<string | null>(null)

  const refresh = useCallback(() => loadPeople().then(setPeople), [])
  useEffect(() => void refresh().catch(() => {}), [refresh])

  return (
    <main className="p-6 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <ScreenHeader
        title="Faces"
        line={people ? (people.length ? "Named when they ring" : "Nobody added yet") : ""}
        corner={{ label: "Add a face", press: () => setAdding(true) }}
      />
      <Tiles>
        {people?.map(({ name, photos, opens }) => (
          <Tile
            key={name}
            picture={photos[0] ?? null}
            name={name}
            line={opens ? "Opens the door" : count(photos.length)}
            onPress={() => setOpened(name)}
          />
        ))}
      </Tiles>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a face" text="One clear photo, from the front">
        <AddFaceForm
          onAdded={async () => {
            await refresh()
            setAdding(false)
          }}
        />
      </Sheet>
      <PersonSheet
        person={people?.find(({ name }) => name === opened)}
        onClose={() => setOpened(null)}
        onChanged={refresh}
      />
    </main>
  )
}

/** All the photos of one person. Whoever rings is compared with every one of them. */
function PersonSheet(props: { person: Person | undefined; onClose: () => void; onChanged: () => Promise<void> }) {
  const person = useLast(props.person)
  const [problem, setProblem] = useState("")
  const [chosen, setChosen] = useState<string | null>(null) // the photo to remove
  if (!person) return null
  const photo = person.photos.length > 1 ? person.photos.indexOf(chosen ?? "") : -1
  const add = async (file: File) => {
    setProblem("")
    try {
      await door.addFace(person.name, await asJpeg(file))
      await props.onChanged()
      feel("made")
    } catch (error) {
      setProblem(words(error))
    }
  }
  return (
    <Sheet
      open={props.person !== undefined}
      onClose={() => {
        setChosen(null)
        props.onClose()
      }}
      title={person.name}
      text={
        person.photos.length > 1 ? `${count(person.photos.length)}. Tap one to remove it` : "One photo. More is better"
      }
    >
      <ul className="grid max-h-[45dvh] grid-cols-3 gap-2 overflow-y-auto">
        {person.photos.map((src, index) => (
          <li key={src}>
            <button
              type="button"
              aria-label={`Photo ${index + 1}`}
              aria-pressed={index === photo}
              disabled={person.photos.length === 1}
              onClick={() => setChosen(index === photo ? null : src)}
              className="block w-full"
            >
              <img
                src={src}
                alt=""
                className={cn(
                  "aspect-square w-full rounded-xl object-cover outline-2 -outline-offset-2 outline-transparent transition-[outline-color,opacity] duration-300",
                  photo >= 0 && (index === photo ? "outline-destructive" : "opacity-40")
                )}
              />
            </button>
          </li>
        ))}
        <li>
          <label className="grid aspect-square cursor-pointer place-items-center rounded-xl border has-focus-visible:border-foreground/60">
            <PlusIcon className="size-5" />
            <PhotoInput label="Add a photo" onPhoto={(file) => void add(file)} />
          </label>
        </li>
      </ul>
      <Problem>{problem}</Problem>
      <SavedSwitch
        title="Auto-open"
        line="A photo of them can fool it"
        on={person.opens}
        save={async (opens) => {
          await door.letFaceOpen(person.name, opens)
          await props.onChanged()
        }}
      />
      <FinalButton
        act={async () => {
          if (photo >= 0) await door.removePhoto(person.name, photo)
          else await door.forgetFace(person.name)
          await props.onChanged()
          setChosen(null)
          if (photo < 0) props.onClose()
        }}
      >
        {photo >= 0 ? "Remove photo" : "Forget"}
      </FinalButton>
    </Sheet>
  )
}

function PhotoInput({ label, onPhoto }: { label: string; onPhoto: (file: File) => void }) {
  return (
    <input
      type="file"
      accept="image/*"
      aria-label={label}
      className="sr-only"
      onChange={(event) => {
        const file = event.target.files?.[0]
        if (file) onPhoto(file)
      }}
    />
  )
}

function AddFaceForm({ onAdded }: { onAdded: () => Promise<void> }) {
  const [name, setName] = useState("")
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")

  const add = async (event: FormEvent) => {
    event.preventDefault()
    if (!photo) return setProblem("Choose a photo first.")
    setBusy(true)
    setProblem("")
    try {
      await door.addFace(name.trim(), await asJpeg(photo.file))
      await onAdded()
      feel("made")
    } catch (error) {
      setProblem(words(error))
    }
    setBusy(false)
  }

  return (
    <form className="grid gap-6 [@media(max-height:640px)]:gap-4" onSubmit={(event) => void add(event)}>
      <Input
        aria-label="Who is it?"
        placeholder="Who is it?"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={40}
        autoComplete="off"
        required
      />
      <label className="grid h-55 cursor-pointer place-items-center overflow-hidden rounded-2xl border text-base text-muted-foreground has-focus-visible:border-foreground/60 [@media(max-height:640px)]:h-32">
        {photo ? <img src={photo.preview} alt="" className="size-full min-h-0 object-contain" /> : "Choose a photo"}
        <PhotoInput label="Photo" onPhoto={(file) => setPhoto({ file, preview: URL.createObjectURL(file) })} />
      </label>
      <Problem>{problem}</Problem>
      <DotButton state={busy ? "busy" : "idle"}>Save</DotButton>
    </form>
  )
}

/** Any photo the phone can show, turned the right way up and small enough to send. */
async function asJpeg(file: File): Promise<Blob> {
  const unreadable = new Error("Can't read that photo.")
  const image = await createImageBitmap(file).catch(() => Promise.reject(unreadable))
  const scale = Math.min(1, 1200 / Math.max(image.width, image.height))
  const canvas = new OffscreenCanvas(Math.round(image.width * scale), Math.round(image.height * scale))
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 })
}
