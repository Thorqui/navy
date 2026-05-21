export class Vector2D {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }

  set(x, y) {
    this.x = x;
    this.y = y;
    return this;
  }

  clone() {
    return new Vector2D(this.x, this.y);
  }

  add(v) {
    this.x += v.x;
    this.y += v.y;
    return this;
  }

  subtract(v) {
    this.x -= v.x;
    this.y -= v.y;
    return this;
  }

  multiply(scalar) {
    this.x *= scalar;
    this.y *= scalar;
    return this;
  }

  divide(scalar) {
    if (scalar !== 0) {
      this.x /= scalar;
      this.y /= scalar;
    }
    return this;
  }

  magnitude() {
    return Math.sqrt(this.x * this.x + this.y * this.y);
  }

  normalize() {
    const m = this.magnitude();
    if (m !== 0) {
      this.divide(m);
    }
    return this;
  }

  limit(max) {
    const m = this.magnitude();
    if (m > max) {
      this.normalize().multiply(max);
    }
    return this;
  }

  distance(v) {
    const dx = this.x - v.x;
    const dy = this.y - v.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  angle() {
    return Math.atan2(this.y, this.x);
  }
}

// Gravity attraction formula helper
export function calculateGravity(bodyPos, bodyMass, shipPos, gravityRadius) {
  const force = new Vector2D(0, 0);
  const dist = shipPos.distance(bodyPos);

  // Apply gravity only if inside the planet's gravitational pull radius
  if (dist < gravityRadius && dist > 15) {
    const G = 0.3; // Slightly reduced gravity constant
    let strength = (G * bodyMass) / (dist * dist);
    
    // Cap maximum gravity pull strength so the ship can always break free using its engines
    strength = Math.min(0.045, strength);
    
    // Direction vector pointing from ship to planet center
    force.set(bodyPos.x - shipPos.x, bodyPos.y - shipPos.y);
    force.normalize().multiply(strength);
  }
  
  return force;
}

// Circle to circle collision check
export function checkCircleCollision(p1, r1, p2, r2) {
  const dist = p1.distance(p2);
  return dist < (r1 + r2);
}
