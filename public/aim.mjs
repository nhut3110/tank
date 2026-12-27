// Angles from the mouse and sticks live in screen space. Physics runs in
// square cells, while the terrain is drawn with vertically compressed cells.
export const tileWidth = 64
export const tileHeight = 56
export const screenAngle = (yaw) =>
  Math.atan2(Math.sin(yaw) * tileHeight, Math.cos(yaw) * tileWidth)
export const worldAngle = (angle) =>
  Math.atan2(Math.sin(angle) * tileWidth, Math.cos(angle) * tileHeight)
export const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle))

export class TurretAim {
  constructor() {
    this.reset()
  }
  reset() {
    this.angle = this.target = null
    this.stickActive = false
    this.response = 1
  }
  point(angle, response = 1) {
    this.target = angle
    this.response = response
  }
  stick(dx, dy, size) {
    const distance = Math.hypot(dx, dy)
    // Different engage/release radii prevent a resting thumb from toggling
    // aim. Keep the last good heading while crossing the centre.
    const dead = Math.max(7, size * 0.092)
    this.stickActive = distance >= dead * (this.stickActive ? 0.72 : 1)
    if (this.stickActive)
      this.point(
        Math.atan2(dy, dx),
        Math.min(1, 0.46 + distance / (size * 0.5)),
      )
  }
  advance(yaw, dt, sensitivity, trim = 0) {
    const current = this.angle ?? screenAngle(yaw)
    if (trim) {
      this.angle = wrap(current + trim * dt * 1.65 * sensitivity)
      this.point(this.angle)
    } else if (this.target != null) {
      const delta = wrap(this.target - current)
      // Filter only once per display frame. Large turns accelerate while
      // small corrections stay steady. Always cross +/- pi on the short arc.
      const rate =
        (31 + Math.min(18, Math.abs(delta) * 20)) * this.response * sensitivity
      this.angle =
        Math.abs(delta) < 0.002
          ? this.target
          : wrap(current + delta * (1 - Math.exp(-dt * rate)))
    }
  }
  get yaw() {
    return this.angle == null ? null : worldAngle(this.angle)
  }
  get aligned() {
    return (
      this.target == null ||
      (this.angle != null && Math.abs(wrap(this.target - this.angle)) < 0.035)
    )
  }
}
