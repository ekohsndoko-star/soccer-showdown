// The match simulation: players, ball, goals, AI and the clock. Pure logic —
// no canvas, no audio, no DOM — so a staged match can be fast-forwarded
// headlessly and always lands on the same score for the same seed.

import { PITCH, GOAL, STEP, MATCH_SECONDS, CELEBRATION_SECONDS, PLAYER, BALL, TEAMS, LINEUP } from './config.js';
import { mulberry32 } from './random.js';

export const GOAL_HOME = 1;
export const GOAL_AWAY = 2;
export const FULL_TIME = 4;
export const SAVE_MADE = 8;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** The x of the goal line the given team attacks. */
export function attackX(team) {
  return team === 'home' ? PITCH.x + PITCH.width : PITCH.x;
}

/** The x of the goal line the given team defends. */
export function defendX(team) {
  return team === 'home' ? PITCH.x : PITCH.x + PITCH.width;
}

/** The y of the middle of the mouth of the goal the given team attacks. */
export function mouthCentre(team) {
  return PITCH.y + PITCH.height / 2;
}

function makePlayers() {
  const players = [];
  for (const team of ['home', 'away']) {
    LINEUP.forEach((slot, i) => {
      const fx = team === 'home' ? slot.x : 1 - slot.x;
      players.push({
        team,
        role: slot.role,
        num: i + 1,
        x: PITCH.x + fx * PITCH.width,
        y: PITCH.y + slot.y * PITCH.height,
        vx: 0,
        vy: 0,
        faceX: team === 'home' ? 1 : -1,
        faceY: 0,
        stamina: PLAYER.staminaMax,
        charge: 0,
        tackle: 0,
        tackleCd: 0,
        kickCd: 0,
        shotCd: 0,
      });
    });
  }
  return players;
}

export function makeWorld(seed) {
  const world = {
    rng: mulberry32(seed),
    state: null,
  };
  resetMatch(world, 'home');
  return world;
}

/** Put every player on their starting spot and the ball on the centre spot. */
export function placeTeams(state) {
  state.players = makePlayers();
  state.ball = {
    x: PITCH.x + PITCH.width / 2,
    y: PITCH.y + PITCH.height / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null,
  };
}

export function resetMatch(world, kickoffTeam = 'home') {
  const state = {
    phase: 'title',
    phaseT: 0,
    clock: MATCH_SECONDS,
    score: { home: 0, away: 0 },
    players: [],
    ball: null,
    controlled: 3,
    stats: {
      shots: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
      poss: { home: 0, away: 0 },
      saves: { home: 0, away: 0 },
    },
    // Per-step chance an AI carrier in range takes a shot. Shots staging
    // turns these down for the end scene; live play uses the defaults.
    shootP: { home: 0.1, away: 0.15 },
    confetti: [],
    lastGoal: null,
    kickoffTeam,
  };
  placeTeams(state);
  world.state = state;
  return state;
}

/** The kickoff after a goal: the team that conceded restarts with the ball. */
function kickoff(world, team) {
  const state = world.state;
  placeTeams(state);
  const taker = state.players.find((p) => p.team === team && p.role === 'FW');
  state.ball.owner = taker;
  state.ball.x = taker.x + (team === 'home' ? 18 : -18);
  state.ball.y = taker.y;
  state.controlled = state.players.findIndex(
    (p) => p.team === 'home' && p.role === 'FW' && p.num === taker.num,
  );
  state.phase = 'play';
  state.phaseT = 0;
}

function spawnConfetti(world, team) {
  const state = world.state;
  const gx = team === 'home' ? PITCH.x + PITCH.width : PITCH.x;
  const gy = mouthCentre(team);
  const colours = ['#ffd166', '#e8542f', '#2f7fe8', '#f8fafc', '#7ee081'];
  state.confetti = [];
  for (let i = 0; i < 130; i += 1) {
    const angle = world.rng() * Math.PI * 2;
    const speed = 120 + world.rng() * 320;
    state.confetti.push({
      x: gx,
      y: gy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 140,
      size: 3 + world.rng() * 5,
      colour: colours[Math.floor(world.rng() * colours.length)],
      life: 1.6 + world.rng() * 0.8,
    });
  }
}

function updateConfetti(state, dt) {
  for (const c of state.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 520 * dt;
    c.vx *= 1 - 0.6 * dt;
    c.life -= dt;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0 && c.y < PITCH.y + PITCH.height + 40);
}

/** Move a player toward a target velocity, with acceleration and stamina. */
function steerPlayer(p, tx, ty, sprint, dt, carrying, speedMul = 1) {
  let speed = PLAYER.speed * speedMul;
  if (sprint && p.stamina > 0) {
    speed *= PLAYER.sprintBoost;
    p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
  } else {
    p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegain * dt);
  }
  if (p.stamina < PLAYER.tiredBelow) speed *= PLAYER.tiredFactor;
  if (carrying) speed *= PLAYER.dribbleFactor;
  const k = Math.min(1, dt * 11);
  p.vx += (tx * speed - p.vx) * k;
  p.vy += (ty * speed - p.vy) * k;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
  p.y = clamp(p.y, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
  if (Math.hypot(p.vx, p.vy) > 12) {
    const len = Math.hypot(p.vx, p.vy);
    p.faceX = p.vx / len;
    p.faceY = p.vy / len;
  }
}

function nearestOpponent(state, p) {
  let best = null;
  let bestD = Infinity;
  for (const q of state.players) {
    if (q.team === p.team) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return { player: best, d: bestD };
}

function mostOpenMate(world, carrier) {
  const state = world.state;
  // Outfield mates only — a pass back to the keeper is a last resort, not
  // a build-up — and never far backwards: the point of the pass is to move
  // the attack upfield, toward the goal this team attacks.
  const mates = state.players.filter((m) => m.team === carrier.team && m !== carrier && m.role !== 'GK');
  const forward = carrier.team === 'home' ? 1 : -1;
  let best = mates[0];
  let bestScore = -Infinity;
  for (const m of mates) {
    let nearestFoe = Infinity;
    for (const q of state.players) {
      if (q.team === carrier.team) continue;
      nearestFoe = Math.min(nearestFoe, dist(m.x, m.y, q.x, q.y));
    }
    const upfield = forward * (m.x - carrier.x);
    if (upfield < -120) continue;
    const score = nearestFoe + upfield * 0.6;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

function shootBall(world, shooter, power, aimOffset) {
  const state = world.state;
  const gx = attackX(shooter.team);
  // A shot is never perfectly placed: the further out it is taken from,
  // the more it can drift off the intended corner — sometimes wide of the
  // goal altogether, sometimes back toward the keeper.
  const gy = mouthCentre(shooter.team) + aimOffset;
  const dx0 = gx - shooter.x;
  const dy0 = gy - shooter.y;
  const range = Math.hypot(dx0, dy0) || 1;
  const err = (world.rng() - 0.5) * (30 + range * 0.15);
  const dx = gx - shooter.x;
  const dy = gy + err - shooter.y;
  const len = Math.hypot(dx, dy) || 1;
  const speed = BALL.shotSlow + (BALL.shotFast - BALL.shotSlow) * power;
  const ball = state.ball;
  ball.owner = null;
  ball.x = shooter.x + (dx / len) * (PLAYER.radius + BALL.radius + 2);
  ball.y = shooter.y + (dy / len) * (PLAYER.radius + BALL.radius + 2);
  ball.z = 0;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = 120 + power * BALL.riseSpeed;
  shooter.kickCd = 0.3;
  shooter.shotCd = 0.55;
  shooter.charge = 0;
  state.stats.shots[shooter.team] += 1;
}

function passBall(world, passer, tx, ty) {
  const state = world.state;
  const dx = tx - passer.x;
  const dy = ty - passer.y;
  const len = Math.hypot(dx, dy) || 1;
  const ball = state.ball;
  ball.owner = null;
  ball.x = passer.x + (dx / len) * (PLAYER.radius + BALL.radius + 2);
  ball.y = passer.y + (dy / len) * (PLAYER.radius + BALL.radius + 2);
  ball.z = 0;
  ball.vx = (dx / len) * BALL.passSpeed;
  ball.vy = (dy / len) * BALL.passSpeed;
  ball.vz = 0;
  passer.kickCd = 0.25;
  passer.charge = 0;
  state.stats.passes[passer.team] += 1;
}

/** The goalkeeper: hold the line, track the ball, step out when it comes close. */
function keeperTarget(world, keeper) {
  const state = world.state;
  const ball = state.ball;
  const lineX = defendX(keeper.team) + (keeper.team === 'home' ? 10 : -10);
  const centre = mouthCentre(keeper.team);
  let tx = lineX;
  // The keeper shades toward the ball but stays near the middle of the
  // goal: tracking the ball all the way to the edge leaves the far corner
  // wide open, and a placed shot there is unsaveable from the post.
  let ty = clamp(centre + (ball.y - centre) * 0.45, centre - 55, centre + 55);
  if (ball.owner === null) {
    // A loose ball flying at my goal: go to where it will cross the line,
    // not where it is now — that is the only way to meet a shot.
    const towardMe = keeper.team === 'home' ? ball.vx < 0 : ball.vx > 0;
    const fast = Math.hypot(ball.vx, ball.vy) > 400;
    if (towardMe && fast && Math.abs(ball.vx) > 60) {
      const goalX = defendX(keeper.team);
      const t = (goalX - ball.x) / ball.vx;
      if (t > 0 && t < 1.2) {
        ty = clamp(ball.y + ball.vy * t, centre - 66, centre + 66);
        tx = goalX + (keeper.team === 'home' ? 10 : -10);
      }
    } else {
      // A slow loose ball near my goal: step out and claim it.
      const ballNear = keeper.team === 'home'
        ? ball.x < PITCH.x + 230
        : ball.x > PITCH.x + PITCH.width - 230;
      if (ballNear && dist(ball.x, ball.y, keeper.x, keeper.y) < 190) {
        tx = ball.x;
        ty = ball.y;
      }
    }
  }
  return { tx, ty };
}

/** Where an outfield player should stand when their team has the ball. */
function supportSpot(world, p) {
  const state = world.state;
  const ball = state.ball;
  const slot = LINEUP[p.num - 1];
  const baseX = p.team === 'home' ? slot.x : 1 - slot.x;
  const shift = (ball.x - (PITCH.x + PITCH.width / 2)) / PITCH.width;
  const fx = clamp(baseX + shift * 0.3, 0.05, 0.95);
  return {
    tx: PITCH.x + fx * PITCH.width,
    ty: PITCH.y + slot.y * PITCH.height,
  };
}

function aiDrive(world, p, dt) {
  const state = world.state;
  const ball = state.ball;
  const rng = world.rng;

  if (p.role === 'GK') {
    const spot = keeperTarget(world, p);
    const dx = spot.tx - p.x;
    const dy = spot.ty - p.y;
    const len = Math.hypot(dx, dy) || 1;
    // A keeper reads a shot late: against a fast ball flying at his goal
    // he gets there at well under full pace, so a placed shot beats him.
    const shotIncoming =
      ball.owner === null &&
      Math.hypot(ball.vx, ball.vy) > 400 &&
      (p.team === 'home' ? ball.vx < 0 : ball.vx > 0);
    steerPlayer(p, dx / len, dy / len, false, dt, false, shotIncoming ? 0.9 : 1);
    return;
  }

  const carrier = ball.owner;
  const myBall = carrier !== null && carrier.team === p.team;

  if (myBall && carrier === p) {
    // I have it: dribble at their goal, shoot in range, lay it off if pressed.
    const gx = attackX(p.team);
    const gy = mouthCentre(p.team);
    const goalDist = dist(p.x, p.y, gx, gy);
    const foe = nearestOpponent(state, p);
    if (goalDist < 280 && p.shotCd <= 0.2 && rng() < state.shootP[p.team]) {
      // Aim at the far corner, away from the keeper who has been tracking
      // the carrier — a placed shot, not a hopeful one.
      const corner = p.y < gy ? 55 : -55;
      shootBall(world, p, 0.45 + rng() * 0.55, corner);
      return;
    }
    // Pressed hard: lay it off — but only once the tackle is half wound
    // up. Passing at the first sight of a defender means the ball is
    // never won back: the carrier must hold it long enough for a tackle
    // to be a real threat, and the pass is the escape from one.
    if (foe.d < 26 && foe.player.tackle > 0.6) {
      const mate = mostOpenMate(world, p);
      passBall(world, p, mate.x, mate.y);
      return;
    }
    // Too close to shoot cleanly while the shot cools down: check back out
    // to a shooting position instead of running into the goalmouth and
    // shooting from point-blank, where no keeper has a chance.
    if (goalDist < 150) {
      const bx = p.x - gx;
      const by = p.y - gy;
      const blen = Math.hypot(bx, by) || 1;
      steerPlayer(p, bx / blen, by / blen, false, dt, true);
      return;
    }
    const aimY = gy + (p.y < gy ? -42 : 42);
    const dx = gx - p.x;
    const dy = aimY - p.y;
    const len = Math.hypot(dx, dy) || 1;
    steerPlayer(p, dx / len, dy / len, goalDist > 220, dt, true);
    return;
  }

  if (myBall) {
    const spot = supportSpot(world, p);
    const dx = spot.tx - p.x;
    const dy = spot.ty - p.y;
    const len = Math.hypot(dx, dy) || 1;
    if (len > 14) steerPlayer(p, dx / len, dy / len, false, dt, false);
    else steerPlayer(p, 0, 0, false, dt, false);
    return;
  }

  if (carrier !== null) {
    // They have it: the nearest of us presses, and the next nearest cuts
    // the lane to our goal, so a carrier cannot just run straight at it.
    const pressers = state.players
      .filter((q) => q.team === p.team && q.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y));
    if (pressers[0] === p) {
      const dx = carrier.x - p.x;
      const dy = carrier.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      steerPlayer(p, dx / len, dy / len, len > 40, dt, false);
    } else if (pressers[1] === p) {
      const gx = defendX(p.team);
      const gy = mouthCentre(p.team);
      const tx = carrier.x + (gx - carrier.x) * 0.35;
      const ty = carrier.y + (gy - carrier.y) * 0.35;
      const dx = tx - p.x;
      const dy = ty - p.y;
      const len = Math.hypot(dx, dy) || 1;
      if (len > 12) steerPlayer(p, dx / len, dy / len, len > 60, dt, false);
      else steerPlayer(p, 0, 0, false, dt, false);
    } else {
      const spot = supportSpot(world, p);
      const dx = spot.tx - p.x;
      const dy = spot.ty - p.y;
      const len = Math.hypot(dx, dy) || 1;
      if (len > 14) steerPlayer(p, dx / len, dy / len, false, dt, false);
      else steerPlayer(p, 0, 0, false, dt, false);
    }
    return;
  }

  // Loose ball: the nearest of us chases it, the rest hold shape.
  const chasers = state.players
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  if (chasers[0] === p) {
    const tx = ball.x + ball.vx * 0.28;
    const ty = ball.y + ball.vy * 0.28;
    const dx = tx - p.x;
    const dy = ty - p.y;
    const len = Math.hypot(dx, dy) || 1;
    steerPlayer(p, dx / len, dy / len, len > 40, dt, false);
  } else {
    const spot = supportSpot(world, p);
    const dx = spot.tx - p.x;
    const dy = spot.ty - p.y;
    const len = Math.hypot(dx, dy) || 1;
    if (len > 14) steerPlayer(p, dx / len, dy / len, false, dt, false);
    else steerPlayer(p, 0, 0, false, dt, false);
  }
}

function humanDrive(world, cmd, dt) {
  const state = world.state;
  const controlled = state.players[state.controlled];
  if (!controlled) return;

  if (cmd.switchPlayer) {
    const mates = state.players
      .filter((p) => p.team === 'home' && p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, state.ball.x, state.ball.y) - dist(b.x, b.y, state.ball.x, state.ball.y));
    const at = mates.indexOf(controlled);
    const next = mates[(at + 1) % mates.length];
    state.controlled = state.players.indexOf(next);
    return;
  }

  const carrying = state.ball.owner === controlled;
  steerPlayer(controlled, cmd.mx, cmd.my, cmd.sprint, dt, carrying);

  if (carrying) {
    if (cmd.shootHeld) {
      controlled.charge = Math.min(1, controlled.charge + dt / BALL.chargeSeconds);
    }
    if (cmd.shootUp && controlled.charge > 0.04) {
      const aim = (cmd.aimY || 0) * 55;
      shootBall(world, controlled, controlled.charge, aim);
    } else if (cmd.passTo) {
      passBall(world, controlled, cmd.passTo.x, cmd.passTo.y);
    }
  } else if (cmd.passTo) {
    // A click without the ball: send the nearest mate toward the point.
    const mates = state.players.filter((p) => p.team === 'home' && p.role !== 'GK');
    const near = mates.sort((a, b) => dist(a.x, a.y, cmd.passTo.x, cmd.passTo.y) - dist(b.x, b.y, cmd.passTo.x, cmd.passTo.y))[0];
    if (near && near !== controlled) state.controlled = state.players.indexOf(near);
  }
}

function updateBall(world, dt) {
  const state = world.state;
  const ball = state.ball;
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + o.faceX * (PLAYER.radius + BALL.radius + 1);
    ball.y = o.y + o.faceY * (PLAYER.radius + BALL.radius + 1);
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    return 0;
  }

  const prevX = ball.x;
  ball.vx *= Math.exp(-BALL.friction * dt);
  ball.vy *= Math.exp(-BALL.friction * dt);
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  if (Math.hypot(ball.vx, ball.vy) > BALL.topSpeed) {
    const len = Math.hypot(ball.vx, ball.vy);
    ball.vx = (ball.vx / len) * BALL.topSpeed;
    ball.vy = (ball.vy / len) * BALL.topSpeed;
  }

  // Top and bottom boards.
  if (ball.y < PITCH.y + BALL.radius) {
    ball.y = PITCH.y + BALL.radius;
    ball.vy = Math.abs(ball.vy) * 0.6;
  }
  if (ball.y > PITCH.y + PITCH.height - BALL.radius) {
    ball.y = PITCH.y + PITCH.height - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * 0.6;
  }

  // Goal lines: a crossing inside the mouth and under the bar is a goal
  // unless the keeper gets there; anywhere else the boards send it back.
  const centre = PITCH.y + PITCH.height / 2;
  const inMouth = Math.abs(ball.y - centre) < GOAL.mouth / 2;
  const leftLine = PITCH.x;
  const rightLine = PITCH.x + PITCH.width;
  let events = 0;
  if (prevX >= leftLine && ball.x < leftLine) {
    events |= goalLineCross(world, 'away', inMouth, -1);
  } else if (prevX <= rightLine && ball.x > rightLine) {
    events |= goalLineCross(world, 'home', inMouth, 1);
  }
  if (events !== 0) return events;

  // Keep the ball inside the goal depth when it entered the mouth.
  if (ball.x < leftLine - GOAL.depth) {
    ball.x = leftLine - GOAL.depth;
    ball.vx = Math.abs(ball.vx) * 0.5;
  }
  if (ball.x > rightLine + GOAL.depth) {
    ball.x = rightLine + GOAL.depth;
    ball.vx = -Math.abs(ball.vx) * 0.5;
  }
  return 0;
}

/** A ball crossing a goal line: goal, save, crossbar, or boards. */
function goalLineCross(world, attackingTeam, inMouth, dir) {
  const state = world.state;
  const ball = state.ball;
  if (!inMouth) {
    ball.vx = -ball.vx * 0.55;
    ball.x = dir < 0 ? PITCH.x + BALL.radius : PITCH.x + PITCH.width - BALL.radius;
    return 0;
  }
  if (ball.z >= GOAL.barHeight) {
    // Over the bar: it clips the crossbar and drops back.
    ball.vx = -ball.vx * 0.35;
    ball.vz = -Math.abs(ball.vz) * 0.3;
    ball.x = dir < 0 ? PITCH.x + BALL.radius : PITCH.x + PITCH.width - BALL.radius;
    return 0;
  }
  const defending = attackingTeam === 'home' ? 'away' : 'home';
  const keeper = state.players.find((p) => p.team === defending && p.role === 'GK');
  const reach = dist(keeper.x, keeper.y, ball.x, ball.y);
  if (reach < 36) {
    // The keeper gets a glove to it.
    ball.vx = -ball.vx * 0.45 + (world.rng() - 0.5) * 260;
    ball.vy += (world.rng() - 0.5) * 320;
    ball.vz = 170;
    ball.x = dir < 0 ? PITCH.x + BALL.radius : PITCH.x + PITCH.width - BALL.radius;
    state.stats.saves[defending] += 1;
    return SAVE_MADE;
  }
  state.score[attackingTeam] += 1;
  state.lastGoal = attackingTeam;
  state.phase = 'goal';
  state.phaseT = 0;
  spawnConfetti(world, attackingTeam);
  return attackingTeam === 'home' ? GOAL_HOME : GOAL_AWAY;
}

function updateTackles(world, dt) {
  const state = world.state;
  const owner = state.ball.owner;
  if (!owner) return;
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team === owner.team || p.tackleCd > 0) continue;
    const d = dist(p.x, p.y, owner.x, owner.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best && bestD < PLAYER.tackleRadius) {
    best.tackle += dt;
    if (best.tackle >= PLAYER.tackleSeconds) {
      state.ball.owner = best;
      state.ball.x = best.x + best.faceX * (PLAYER.radius + BALL.radius + 1);
      state.ball.y = best.y + best.faceY * (PLAYER.radius + BALL.radius + 1);
      best.tackle = 0;
      best.tackleCd = PLAYER.tackleRest;
      best.kickCd = 0.2;
    }
  } else if (best) {
    best.tackle = Math.max(0, best.tackle - dt * 2);
  }
}

function updatePickups(world) {
  const state = world.state;
  const ball = state.ball;
  if (ball.owner) return;
  if (Math.hypot(ball.vx, ball.vy) > 620) return;
  for (const p of state.players) {
    if (p.kickCd > 0) continue;
    if (dist(p.x, p.y, ball.x, ball.y) < PLAYER.pickupRadius) {
      ball.owner = p;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.z = 0;
      return;
    }
  }
}

/** Hand control to the home player best placed to play the ball. */
function autoSwitch(world) {
  const state = world.state;
  const ball = state.ball;
  if (ball.owner && ball.owner.team === 'home') {
    state.controlled = state.players.indexOf(ball.owner);
    return;
  }
  const mates = state.players.filter((p) => p.team === 'home' && p.role !== 'GK');
  let best = mates[0];
  let bestD = Infinity;
  for (const m of mates) {
    const d = dist(m.x, m.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  // Only switch when the ball is loose or with the other team; never yank
  // control off the carrier mid-dribble.
  if (!ball.owner || ball.owner.team === 'away') {
    state.controlled = state.players.indexOf(best);
  }
}

function tickCooldowns(state, dt) {
  for (const p of state.players) {
    p.tackleCd = Math.max(0, p.tackleCd - dt);
    p.kickCd = Math.max(0, p.kickCd - dt);
    p.shotCd = Math.max(0, p.shotCd - dt);
  }
}

/**
 * Advance the match one fixed step. `cmd` is the human's command (ignored
 * when `human` is false, e.g. in a staged scene). Returns an event bitmask.
 */
export function advance(world, dt, cmd, human = true) {
  const state = world.state;
  if (state.phase === 'goal') {
    state.phaseT += dt;
    updateConfetti(state, dt);
    if (state.phaseT >= CELEBRATION_SECONDS) {
      kickoff(world, state.lastGoal === 'home' ? 'away' : 'home');
    }
    return 0;
  }
  if (state.phase !== 'play') return 0;

  state.clock -= dt;
  if (state.clock <= 0) {
    state.clock = 0;
    state.phase = 'over';
    state.phaseT = 0;
    return FULL_TIME;
  }

  if (state.ball.owner) state.stats.poss[state.ball.owner.team] += dt;

  if (human && cmd) humanDrive(world, cmd, dt);
  for (const p of state.players) {
    const isControlled = human && state.players[state.controlled] === p;
    if (isControlled) continue;
    aiDrive(world, p, dt);
  }
  tickCooldowns(state, dt);
  const events = updateBall(world, dt);
  updateTackles(world, dt);
  updatePickups(world);
  if (human) autoSwitch(world);
  return events;
}

/** Convenience: advance in whole fixed steps for a number of seconds. */
export function advanceSeconds(world, seconds, cmdFn) {
  let events = 0;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const cmd = cmdFn ? cmdFn(world, i) : null;
    events |= advance(world, STEP, cmd, cmd !== null);
    if (world.state.phase === 'over') break;
  }
  return events;
}
