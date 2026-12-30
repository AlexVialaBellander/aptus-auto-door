/** Snow and rain with real distance: they pass behind the tree, and land on the ground, the rails and the window sills. */
import { HIGH, street, WIDE } from "@/street"
import { FOOT, HORIZON } from "@/swing"

// Everything is in the painting's own pixels. Distance is a part of the way from the painter to the wall, which is 1.
// The ground at a distance is at HORIZON + GROUND / distance.
const GROUND = FOOT - HORIZON
const CLOSEST = 0.15
const { tree, entrance } = street
const TREE = tree ? Math.min(0.98, GROUND / (tree.foot[1] - HORIZON)) : 0
// How many, and how much of the air near us they fill: 3 would be as much as far away, less shows more close ones.
const KINDS = { snow: { many: 3200, spread: 1.7 }, rain: { many: 1800, spread: 2.6 } }
const LEDGES = [
  ...street.ledges.map((line) => ({ line, away: 0.95 })),
  ...(tree?.ledges ?? []).map((line) => ({ line, away: TREE })),
]
// The lamp and the hall light up what falls close by.
const LAMP = [(entrance[0] + entrance[2]) / 2, entrance[1] + (entrance[3] - entrance[1]) * 0.62] as const
const GLOW = [(entrance[2] - entrance[0]) * 0.8, (entrance[3] - entrance[1]) * 0.47] as const

const VERTEX = `
precision highp float;
attribute vec2 corner;
attribute vec3 land;   // where it lands: x, y, distance
attribute vec4 luck;
uniform vec4 view;
uniform vec2 size;
uniform float seconds, wet;
varying vec2 at, spot;
varying vec4 own;      // how strong, how far through its landing, distance, luck

void main() {
  float near = 1. / land.z;
  float speed = mix(85. * (.6 + .8 * luck.x), 1000. * (.85 + .3 * luck.x), wet) * near;
  float falls = (land.y + 60.) / speed;
  float rests = mix(1.5 + 3. * luck.z, .3, wet);
  float now = mod(seconds + luck.y * 977., falls + rests);
  float left = max(falls - now, 0.);  // seconds until it lands
  float landed = clamp((now - falls) / rests, 0., 1.);
  float wind = mix(13., 70., wet) * near * (1. + .5 * sin(seconds * .19) + .35 * sin(seconds * .43 + 1.));
  float sway = (7. * sin(left * (.5 + luck.z) + luck.w * 6.3) + 3. * sin(left * (1.7 + luck.x) + luck.y * 6.3)) * near;
  spot = vec2(land.x + left * wind + (1. - wet) * sway * min(left, 1.), land.y - left * speed);

  vec2 half_, along = vec2(0., 1.);
  float strong;
  if (wet > .5 && landed > 0.) {         // a splash: a flat ring that grows
    half_ = vec2(1., .38) * (2. + 7. * landed) * (.5 + luck.z) * near;
    strong = .5 * (1. - landed);
  } else if (wet > .5) {                 // a drop, as long as it moves while the eye looks
    half_ = vec2(.55 + .25 * near, speed * .012 * (.6 + .8 * luck.z));
    along = normalize(vec2(-wind, speed));
    strong = (.16 + .3 * luck.w) * min(1., 1.6 / near);
  } else {                               // a flake: most are tiny, near ones are out of focus
    half_ = vec2(.95 + 2.1 * luck.z * luck.z * luck.z + .5 * luck.w) * near;
    half_ *= vec2(1., 1. - .55 * min(landed * 6., 1.));
    strong = (.55 + .45 * luck.w) * min(1., 2. / near) * (1. - landed * landed);
  }
  float dot_ = size.x / (view.z * ${WIDE}.);  // screen pixels per painted pixel
  vec2 least = max(half_, 1.1 / dot_);        // never thinner than the screen can show, only fainter
  strong *= min(1., half_.x / least.x);
  spot += (along * corner.y * least.y + vec2(along.y, -along.x) * corner.x * least.x);
  at = corner;
  own = vec4(strong, landed, land.z, luck.w);
  vec2 screen = (spot / vec2(${WIDE}., ${HIGH}.) - view.xy) / view.zw;
  gl_Position = vec4(screen.x * 2. - 1., 1. - screen.y * 2., 0., 1.);
}`

const FRAGMENT = `
precision highp float;
uniform sampler2D near;  // white where the tree and its frame are
uniform float wet, night, lit;
varying vec2 at, spot;
varying vec4 own;

void main() {
  float far = length(at);
  float shape;
  if (wet > .5) shape = own.y > 0. ? smoothstep(.35, .1, abs(far - .75)) : (1. - at.x * at.x) * smoothstep(1., .2, abs(at.y));
  else {
    float turn = atan(at.y, at.x);
    float edge = .78 + .1 * sin(turn * 3. + own.w * 40.) + .09 * sin(turn * 5. - own.w * 70.);  // no two are round
    shape = smoothstep(edge, edge * (own.z < .41 ? .1 : .45), far);
  }
  float behind = step(${(TREE + 0.01).toFixed(3)}, own.z) * texture2D(near, spot / vec2(${WIDE}., ${HIGH}.)).r;
  // Only what is close to the wall is lit by the lamp and the lobby.
  vec2 lamp = (spot - vec2(${LAMP.map((at) => at.toFixed(1)).join()})) / vec2(${GLOW.map((far) => far.toFixed(1)).join()});
  float warm = exp(-dot(lamp, lamp)) * smoothstep(.65, .88, own.z) * max(night, .6 * lit);
  vec3 color = mix(mix(vec3(.97, .98, 1.), vec3(.74, .79, .96), night), vec3(1., .84, .58), warm);
  if (wet > .5) color = mix(color, vec3(.86, .9, .96), .5 * (1. - warm));
  gl_FragColor = vec4(color, shape * own.x * (1. - behind) * (1. - .25 * night + .9 * warm));
}`

/** Where one of them lands, and how far away that is. */
function landing(spread: number): [x: number, y: number, away: number] {
  const ledge = Math.random() < 0.07 ? LEDGES[Math.floor(Math.random() * LEDGES.length)] : undefined
  if (ledge) {
    const [x, y, toX, toY] = ledge.line
    const along = Math.random()
    return [x + (toX - x) * along, y + (toY - y) * along, ledge.away]
  }
  const away = (CLOSEST ** spread + Math.random() * (1 - CLOSEST ** spread)) ** (1 / spread)
  return [Math.random() * (WIDE + 200) - 100, HORIZON + GROUND / away, away]
}

const CORNERS = [-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1] as const
const FLOATS = 9

export function buildProgram(gl: WebGLRenderingContext, vertex: string, fragment: string): WebGLProgram {
  const program = gl.createProgram()
  for (const [kind, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)
    if (!shader) throw new Error("no shader")
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "shader")
  return program
}

export type Air = { view: readonly [number, number, number, number]; seconds: number; lit: number }

/** Draws what falls over the painting. `near` is the texture slot with the tree in it. */
export function weather(gl: WebGLRenderingContext, falling: "rain" | "snow", night: boolean, near: number) {
  const program = buildProgram(gl, VERTEX, FRAGMENT)
  const { many: count, spread } = KINDS[falling]
  const all = new Float32Array(count * 6 * FLOATS)
  for (let one = 0; one < count; one++) {
    const same = [...landing(spread), Math.random(), Math.random(), Math.random(), Math.random()]
    for (let corner = 0; corner < 6; corner++) {
      all.set([CORNERS[corner * 2] ?? 0, CORNERS[corner * 2 + 1] ?? 0, ...same], (one * 6 + corner) * FLOATS)
    }
  }
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW)
  const parts = (["corner", "land", "luck"] as const).map((name) => gl.getAttribLocation(program, name))
  const set = (name: string) => gl.getUniformLocation(program, name)
  const [view, size, seconds, lit] = [set("view"), set("size"), set("seconds"), set("lit")]
  gl.useProgram(program)
  gl.uniform1i(set("near"), near)
  gl.uniform1f(set("wet"), falling === "rain" ? 1 : 0)
  gl.uniform1f(set("night"), night ? 1 : 0)

  return (air: Air) => {
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    let from = 0
    for (const [part, long] of [2, 3, 4].entries()) {
      gl.enableVertexAttribArray(parts[part] ?? 0)
      gl.vertexAttribPointer(parts[part] ?? 0, long, gl.FLOAT, false, FLOATS * 4, from * 4)
      from += long
    }
    gl.uniform4f(view, ...air.view)
    gl.uniform2f(size, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.uniform1f(seconds, air.seconds)
    gl.uniform1f(lit, air.lit)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.drawArrays(gl.TRIANGLES, 0, count * 6)
    gl.disable(gl.BLEND)
  }
}
