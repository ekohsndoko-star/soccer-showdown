// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh match for a fixed stretch, steered by an
// autopilot that plays the human side the way a decent player would — chase
// the ball, dribble at the goal, shoot in range — so every frame is what a
// real match looks like, and the same seed always gives the same frame.

import { PITCH, STEP } from './config.js';
import { GOAL_HOME, GOAL_AWAY, attackX, mouthCentre, advance, resetMatch } from './world.js';

const START_SECONDS = 0;
const PLAY_SECONDS = 25;
const GOAL_LIMIT_SECONDS = 150;
const END_LIMIT_SECONDS = 320;

// The end scene is staged as a close match: the AI shoots rarely and the
// casual autopilot only shoots on a fraction of its chances, the way a
// casual match plays. Same engine, same rules — the full-time score and
// stats are the genuine result of that match, nothing is set by hand.
// (Tuned by a multi-seed sweep: at the live shooting rates the staged
// match ends in a blowout in most seeds, and merely shortening the
// autopilot's shooting range does not help — from close range it converts
// nearly every shot.)
const END_AI_SHOOT = 0.04;
const END_CASUAL_SHOOT = 0.35;

function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/**
 * The autopilot's command for one step, plus the shot charge it is holding.
 * `shootRange` is how close to the goal it must be before it shoots (260 in
 * a live-style scene). `casual` ({ inRange, willShoot, p }) is the end
 * scene's casual player: on entering range it rolls once, with the match's
 * own seeded stream, whether this attack ends in a shot — a casual player
 * does not shoot at every chance — and lays the ball off instead when it
 * does not. Null in every other scene, where the autopilot shoots at each
 * chance.
 */
export function drivePilot(world, hold, shootRange = 260, casual = null) {
  const state = world.state;
  const controlled = state.players[state.controlled];
  const ball = state.ball;
  const cmd = { mx: 0, my: 0, sprint: false, shootHeld: false, shootUp: false, passTo: null, switchPlayer: false, aimY: 0 };

  if (!controlled || state.phase !== 'play') return { cmd, hold: 0 };

  const gx = attackX('home');
  const gy = mouthCentre('home');

  if (ball.owner === controlled) {
    const goalDist = distance(controlled.x, controlled.y, gx, gy);
    const foe = state.players
      .filter((p) => p.team === 'away')
      .reduce((best, p) => {
        const d = distance(p.x, p.y, controlled.x, controlled.y);
        return best === null || d < best.d ? { p, d } : best;
      }, null);
    // Casual gate: one roll per attack, decided on entering range.
    let heldBack = false;
    if (casual !== null) {
      const inRangeNow = goalDist < shootRange && controlled.shotCd <= 0.2;
      if (inRangeNow && !casual.inRange) {
        casual.inRange = true;
        casual.willShoot = world.rng() < casual.p;
      } else if (!inRangeNow) {
        casual.inRange = false;
        casual.willShoot = false;
      }
      heldBack = inRangeNow && !casual.willShoot;
    }
    // In range: charge, then let fly — at the far corner, away from the
    // keeper who has been tracking the carrier. Only from a real chance,
    // not the first sight of the goal — a shot from distance is a gift to
    // the keeper, and a match of forty pot-shots is not a match.
    if (goalDist < shootRange && controlled.shotCd <= 0.2 && !heldBack) {
      if (hold < 0.5) return { cmd: { ...cmd, shootHeld: true }, hold: hold + STEP };
      // Aim for the corner opposite the side the carrier attacked from.
      const corner = controlled.y < gy ? 1 : -1;
      return { cmd: { ...cmd, shootUp: true, aimY: corner }, hold: 0 };
    }
    // Pressed hard: lay it off to a teammate upfield — but only once the
    // tackle is half wound up, so the ball can actually be won back.
    // Light pressure is dribbled through. A casual attack that decided
    // not to shoot lays it off the same way.
    // Pick the open shirt, not just the furthest one, who is usually marked.
    if ((foe !== null && foe.d < 26 && foe.p.tackle > 0.6) || heldBack) {
      const mates = state.players.filter((m) => m.team === 'home' && m !== controlled && m.role !== 'GK');
      const spaceOf = (m) => {
        let best = Infinity;
        for (const p of state.players) {
          if (p.team === 'home') continue;
          best = Math.min(best, distance(p.x, p.y, m.x, m.y));
        }
        return best;
      };
      let bestMate = mates[0];
      for (const mate of mates) {
        // Upfield first: a pass should move the attack toward their goal,
        // not backwards into space the keeper would have wanted.
        const upfield = mate.x - controlled.x;
        if (upfield < -120) continue;
        if (spaceOf(mate) + upfield * 0.6 > spaceOf(bestMate) + (bestMate.x - controlled.x) * 0.6) bestMate = mate;
      }
      return { cmd: { ...cmd, passTo: { x: bestMate.x, y: bestMate.y } }, hold: 0 };
    }
    // Dribble at the goal, veering to the open side — but never into the
    // goalmouth: if the shot is still cooling down, check back out to a
    // shooting position instead of running onto the goal line and shooting
    // from point-blank, where no keeper has a chance.
    if (goalDist < 180) {
      const bx = controlled.x - gx;
      const by = controlled.y - gy;
      const blen = Math.hypot(bx, by) || 1;
      cmd.mx = bx / blen;
      cmd.my = by / blen;
      cmd.sprint = false;
      return { cmd, hold: 0 };
    }
    const aimY = gy + (controlled.y < gy ? -40 : 40);
    const dx = gx - controlled.x;
    const dy = aimY - controlled.y;
    const len = Math.hypot(dx, dy) || 1;
    cmd.mx = dx / len;
    cmd.my = dy / len;
    cmd.aimY = dy / len;
    cmd.sprint = goalDist > 220;
    return { cmd, hold: 0 };
  }

  // Chase the ball's near future, sprinting until right on top of it: a
  // chaser who stops sprinting a hundred pixels out never closes the gap.
  const tx = ball.x + ball.vx * 0.3;
  const ty = ball.y + ball.vy * 0.3;
  const dx = tx - controlled.x;
  const dy = ty - controlled.y;
  const len = Math.hypot(dx, dy) || 1;
  cmd.mx = dx / len;
  cmd.my = dy / len;
  cmd.sprint = len > 40;
  return { cmd, hold: 0 };
}

/** Run the match forward for a stretch of seconds. */
export function fastForward(world, seconds, pilot, shootRange = 260, casual = null) {
  let hold = 0;
  let events = 0;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    let cmd = { mx: 0, my: 0, sprint: false, shootHeld: false, shootUp: false, passTo: null, switchPlayer: false, aimY: 0 };
    if (pilot) {
      const out = drivePilot(world, hold, shootRange, casual);
      cmd = out.cmd;
      hold = out.hold;
    }
    events |= advance(world, STEP, cmd, pilot);
    if (world.state.phase === 'over') break;
  }
  return events;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name
 * is start) and return the screen to draw over it.
 */
export function stageScene(name, world) {
  resetMatch(world, 'home');
  // Staging plays the match forward, so the sim must be running even for
  // the title shot — except the title shot is the kickoff frame itself:
  // 2:00 on the clock, 0–0, no shots yet, matching "press ENTER to kick off".
  world.state.phase = 'play';
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    fastForward(world, START_SECONDS, false);
    return 'title';
  }
  if (name === 'play') {
    fastForward(world, PLAY_SECONDS, true);
    // A goal mid-scene leaves a celebration behind: play on until the match
    // is running again, and if the last stretch ends in another goal, wait
    // that one out too, so the frame is plain open play.
    for (let round = 0; round < 4; round += 1) {
      let guard = 0;
      while (world.state.phase !== 'play' && guard < 300) {
        fastForward(world, 0.5, true);
        guard += 1;
      }
      if (world.state.phase === 'play') break;
      fastForward(world, 2, true);
    }
    return 'play';
  }
  if (name === 'goal') {
    let events = 0;
    const steps = Math.round(GOAL_LIMIT_SECONDS / STEP);
    let hold = 0;
    for (let i = 0; i < steps; i += 1) {
      const out = drivePilot(world, hold);
      hold = out.hold;
      events |= advance(world, STEP, out.cmd, true);
      if (events & (GOAL_HOME | GOAL_AWAY)) break;
      if (world.state.phase === 'over') break;
    }
    // If nobody scored in the whole stretch, set one up: the ball with a
    // striker in range, and the rules still decide the shot and the goal
    // from there. The frame must show a goal either way, so try up to four
    // set-ups — near the goal, at different heights — until one goes in.
    // (A reset is only needed if the match already ended; otherwise the
    // goal is staged inside the match that is running.)
    for (let attempt = 0; attempt < 4 && !(events & (GOAL_HOME | GOAL_AWAY)); attempt += 1) {
      if (world.state.phase === 'over') resetMatch(world, 'home');
      const state = world.state;
      const striker = state.players.find((p) => p.team === 'home' && p.role === 'FW');
      const mouth = mouthCentre('home');
      striker.x = PITCH.x + PITCH.width - 150;
      striker.y = mouth + (attempt - 1) * 55;
      state.ball.owner = striker;
      state.ball.x = striker.x + 20;
      state.ball.y = striker.y;
      state.ball.vx = 0;
      state.ball.vy = 0;
      state.phase = 'play';
      state.phaseT = 0;
      let shotEvents = 0;
      let shotHold = 0;
      for (let i = 0; i < Math.round(5 / STEP) && !(shotEvents & (GOAL_HOME | GOAL_AWAY)); i += 1) {
        const out = drivePilot(world, shotHold);
        shotHold = out.hold;
        shotEvents |= advance(world, STEP, out.cmd, true);
      }
      events |= shotEvents;
    }
    // Let the celebration breathe for a beat so the banner and confetti read.
    fastForward(world, 0.6, false);
    return 'goal';
  }
  // end: play the whole match out as a close one (see END_AI_SHOOT above).
  world.state.shootP.home = END_AI_SHOOT;
  world.state.shootP.away = END_AI_SHOOT;
  const casual = { inRange: false, willShoot: false, p: END_CASUAL_SHOOT };
  fastForward(world, END_LIMIT_SECONDS, true, 260, casual);
  return 'over';
}
