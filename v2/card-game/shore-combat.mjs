const stances = {
  ready: [6,-8, 2, 26,112, 18, 89, 9],
  threaten: [-4,-29, 9, -18,137, 43,117,32],
  attack: [23,28,-19, 86,105, -4, 80,52],
  guard: [12, 2, 7, 39,152, 38,141,21],
  hit: [-23,-19,-13,  8, 49,  4, 42,43],
  beaten: [38, 1,32,  3, 17,  4, 24,-8],
};

export function combatJoints(id, stance, held) {
  const [lean, twist, nod, upper, lower, off, elbow, wings] = stances[stance];
  const pip = id === "moth";
  const strike = stance === "attack";
  return {
    Chest: [lean, twist, 0],
    Head: [nod, -twist * .63, 0],
    "UpperArm.R": [-upper - lean, 0, strike ? 14 : -6],
    "Forearm.R": [upper - lower + (pip ? 132 : id === "vale" ? 27 : 10), pip ? 42 : 0, 0],
    "UpperArm.L": [held ? -lean : -off - lean, 0, 0],
    "Forearm.L": [held ? 0 : off - elbow + (pip ? 77 : 38), 0, 0],
    "Wing.L": [0, -wings, wings * .31],
    "Wing.R": [0, wings, -wings * .31],
    "Feeler.L": [nod, 0, -wings * .33],
    "Feeler.R": [nod, 0, wings * .33],
  };
}

export function bendJoint(m, [pitch, yaw, roll]) {
  function turn(a, b, degrees) {
    if (!degrees) return;
    const angle = degrees * Math.PI / 180;
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let i = 0; i < 12; i += 4) {
      const x = m[i+a], y = m[i+b];
      m[i+a] = c*x - s*y;
      m[i+b] = s*x + c*y;
    }
  }
  turn(2, 0, yaw);
  turn(1, 2, pitch);
  turn(0, 1, roll);
}
