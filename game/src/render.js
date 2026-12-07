// Everything drawn on the canvas: pitch, players, ball, scoreboard and the
// title, goal and full-time screens. Drawing only — no simulation here.

import { VIEW, SCOREBAR, STANDS, PITCH, GOAL, PLAYER, BALL, TEAMS, COLOURS, FONT } from './config.js';
import { mulberry32 } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_OVER = 'over';

// The crowd: fixed dots from a fixed seed, so every render looks the same.
const CROWD = (() => {
  const rng = mulberry32(20261207);
  const dots = [];
  const palette = ['#e8b4a0', '#f2d8a7', '#a7c8e8', '#e8e8e8', '#c9a7e8', '#f2a7a7'];
  for (let i = 0; i < 420; i += 1) {
    dots.push({
      x: 24 + rng() * (VIEW.width - 48),
      y: STANDS.y + 6 + rng() * (STANDS.height - 12),
      r: 2.5 + rng() * 2.5,
      colour: palette[Math.floor(rng() * palette.length)],
      bounce: rng() * Math.PI * 2,
    });
  }
  return dots;
})();

function clockText(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCrowd(ctx, excited) {
  ctx.fillStyle = COLOURS.stand;
  ctx.fillRect(0, STANDS.y, VIEW.width, STANDS.height);
  const t = Date.now() / 1000;
  for (const d of CROWD) {
    const lift = excited ? Math.abs(Math.sin(t * 6 + d.bounce)) * 5 : 0;
    ctx.fillStyle = d.colour;
    ctx.beginPath();
    ctx.arc(d.x, d.y - lift, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, STANDS.y + STANDS.height - 4, VIEW.width, 4);
}

function drawPitch(ctx) {
  // Mown stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? COLOURS.pitchA : COLOURS.pitchB;
    ctx.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes, PITCH.height);
  }
  ctx.strokeStyle = COLOURS.line;
  ctx.lineWidth = 3;
  // Boundary.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLOURS.line;
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes and arcs, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(
      side === 0 ? x0 : x0 - 168,
      PITCH.y + PITCH.height / 2 - 165,
      168,
      330,
    );
    ctx.strokeRect(
      side === 0 ? x0 : x0 - 62,
      PITCH.y + PITCH.height / 2 - 96,
      62,
      192,
    );
    ctx.beginPath();
    ctx.arc(x0 + dir * 118, PITCH.y + PITCH.height / 2, 76, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
    ctx.stroke();
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(x0 + dir * 118, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
      ctx.beginPath();
      ctx.arc(x0, cy, 16, side === 0 ? (cy === PITCH.y ? 0 : -Math.PI / 2) : (cy === PITCH.y ? Math.PI / 2 : Math.PI), side === 0 ? (cy === PITCH.y ? Math.PI / 2 : 0) : (cy === PITCH.y ? Math.PI : Math.PI / 2));
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  const centre = PITCH.y + PITCH.height / 2;
  for (const side of [0, 1]) {
    const x = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
    const y = centre - GOAL.mouth / 2;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x, y, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = COLOURS.net;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + (i * GOAL.depth) / 4, y);
      ctx.lineTo(x + (i * GOAL.depth) / 4, y + GOAL.mouth);
      ctx.stroke();
    }
    for (let i = 0; i <= 7; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x, y + (i * GOAL.mouth) / 7);
      ctx.lineTo(x + GOAL.depth, y + (i * GOAL.mouth) / 7);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + GOAL.mouth);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side === 0 ? x : x + GOAL.depth, y);
    ctx.lineTo(side === 0 ? x + GOAL.depth : x, y);
    ctx.stroke();
  }
}

function drawPlayer(ctx, p, isControlled) {
  const team = TEAMS[p.team];
  const shirt = p.role === 'GK' ? team.keeper : team.shirt;
  // Shadow.
  ctx.fillStyle = COLOURS.shadow;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER.radius * 0.85, PLAYER.radius * 0.9, PLAYER.radius * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled player's gold ring and marker.
  if (isControlled) {
    ctx.strokeStyle = COLOURS.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLOURS.gold;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER.radius - 16);
    ctx.lineTo(p.x - 6, p.y - PLAYER.radius - 26);
    ctx.lineTo(p.x + 6, p.y - PLAYER.radius - 26);
    ctx.closePath();
    ctx.fill();
  }
  // Body.
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + p.faceX * (PLAYER.radius + 3), p.y + p.faceY * (PLAYER.radius + 3));
  ctx.stroke();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 11px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  // Tackle wind-up ring.
  if (p.tackle > 0.1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius + 9, -Math.PI / 2, -Math.PI / 2 + (p.tackle / PLAYER.tackleSeconds) * Math.PI * 2);
    ctx.stroke();
  }
}

function drawBall(ctx, ball) {
  const groundY = ball.y;
  const lift = ball.z;
  // Shadow stays on the grass.
  ctx.fillStyle = COLOURS.shadow;
  ctx.beginPath();
  ctx.ellipse(ball.x, groundY + BALL.radius * 0.8, BALL.radius * 0.95, BALL.radius * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball itself rides above the shadow while it flies.
  ctx.fillStyle = COLOURS.ball;
  ctx.beginPath();
  ctx.arc(ball.x, groundY - lift, BALL.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(ball.x, groundY - lift, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // Motion streak when it is travelling fast.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 420) {
    const len = Math.hypot(ball.vx, ball.vy) || 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / len) * 22, groundY - lift - (ball.vy / len) * 22);
    ctx.lineTo(ball.x - (ball.vx / len) * 4, groundY - lift - (ball.vy / len) * 4);
    ctx.stroke();
  }
}

function drawConfetti(ctx, pieces) {
  for (const c of pieces) {
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
    ctx.fillStyle = c.colour;
    ctx.fillRect(c.x - c.size / 2, c.y - c.size / 2, c.size, c.size * 0.7);
  }
  ctx.globalAlpha = 1;
}

function drawScoreboard(ctx, state) {
  const cx = VIEW.width / 2;
  ctx.fillStyle = COLOURS.panel;
  roundRect(ctx, cx - 300, 8, 600, SCOREBAR.height - 16, 10);
  ctx.fill();
  ctx.strokeStyle = COLOURS.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  // Home on the left, away on the right, score and clock in the middle.
  ctx.font = `bold 20px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = TEAMS.home.shirt;
  ctx.fillText('EMBER FC', cx - 118, 26);
  ctx.textAlign = 'left';
  ctx.fillStyle = TEAMS.away.shirt;
  ctx.fillText('AZURE FC', cx + 118, 26);
  ctx.font = `bold 34px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.text;
  ctx.fillText(`${state.score.home}  :  ${state.score.away}`, cx, 28);
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = COLOURS.muted;
  ctx.fillText(clockText(state.clock), cx, 50);
  // Shots under each name.
  ctx.font = `12px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = COLOURS.muted;
  ctx.fillText(`Shots ${state.stats.shots.home}`, cx - 118, 48);
  ctx.textAlign = 'left';
  ctx.fillText(`Shots ${state.stats.shots.away}`, cx + 118, 48);
}

function drawPowerBar(ctx, charge, stamina) {
  const w = 260;
  const x = (VIEW.width - w) / 2;
  // Sit in the dark strip below the pitch, clear of the hints line at
  // VIEW.height - 22: the bar, its labels and its stamina pips used to
  // overlap the hints text.
  const y = VIEW.height - 60;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, x - 8, y - 8, w + 16, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#2a3644';
  roundRect(ctx, x, y, w, 10, 5);
  ctx.fill();
  if (charge > 0.01) {
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#ffd166');
    grad.addColorStop(1, '#e8542f');
    ctx.fillStyle = grad;
    roundRect(ctx, x, y, w * charge, 10, 5);
    ctx.fill();
  }
  ctx.fillStyle = COLOURS.muted;
  ctx.font = `11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('SHOT POWER', x, y - 12 + 2);
  ctx.textAlign = 'right';
  ctx.fillText(`STAMINA ${Math.round(stamina)}`, x + w, y - 12 + 2);
  // Stamina pips under the bar.
  ctx.fillStyle = '#2a3644';
  roundRect(ctx, x, y + 14, w, 5, 2.5);
  ctx.fill();
  ctx.fillStyle = stamina < 20 ? '#e8542f' : '#7ee081';
  roundRect(ctx, x, y + 14, w * (stamina / 100), 5, 2.5);
  ctx.fill();
}

function drawHints(ctx) {
  ctx.fillStyle = COLOURS.muted;
  ctx.font = `13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Move  WASD / Arrows      Shoot  hold + release SPACE      Pass  click      Sprint  SHIFT      Switch  TAB      Pause  P', 16, VIEW.height - 22);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,18,14,0.88)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = COLOURS.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawTitle(ctx, state, best) {
  ctx.fillStyle = 'rgba(6,14,9,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  panel(ctx, cx - 360, 130, 720, 440);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOURS.banner;
  ctx.font = `bold 64px ${FONT}`;
  ctx.fillText('SOCCER SHOWDOWN', cx, 200);
  ctx.fillStyle = COLOURS.text;
  ctx.font = `600 22px ${FONT}`;
  ctx.fillText('Ember FC  vs  Azure FC  ·  a two-minute match', cx, 252);
  ctx.fillStyle = COLOURS.muted;
  ctx.font = `16px ${FONT}`;
  const lines = [
    'Move with WASD or the arrow keys — control passes to the teammate nearest the ball.',
    'Hold SPACE to charge a shot, release to shoot. Click the pitch to pass there.',
    'SHIFT sprints (watch stamina), TAB switches player, P pauses.',
    'Outscore Azure FC before the clock runs out.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, cx, 302 + i * 28));
  ctx.fillStyle = COLOURS.gold;
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillText('Press ENTER or click to kick off', cx, 452);
  if (best) {
    ctx.fillStyle = COLOURS.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText(`Best result so far: Ember ${best.home} – ${best.away} Azure`, cx, 500);
  }
}

function drawGoalBanner(ctx, state) {
  const team = TEAMS[state.lastGoal];
  const cx = VIEW.width / 2;
  ctx.fillStyle = 'rgba(6,14,9,0.35)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, cx - 300, 220, 600, 190);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOURS.banner;
  ctx.font = `bold 84px ${FONT}`;
  ctx.fillText('GOAL!', cx, 285);
  ctx.fillStyle = team.shirt;
  ctx.font = `bold 28px ${FONT}`;
  ctx.fillText(team.name, cx, 345);
  ctx.fillStyle = COLOURS.text;
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillText(`Ember ${state.score.home}  –  ${state.score.away} Azure`, cx, 382);
}

function drawFullTime(ctx, state, best) {
  const cx = VIEW.width / 2;
  ctx.fillStyle = 'rgba(6,14,9,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, cx - 330, 120, 660, 470);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOURS.banner;
  ctx.font = `bold 56px ${FONT}`;
  ctx.fillText('FULL TIME', cx, 178);
  ctx.fillStyle = COLOURS.text;
  ctx.font = `bold 44px ${FONT}`;
  ctx.fillText(`Ember ${state.score.home}  –  ${state.score.away} Azure`, cx, 240);
  const winner =
    state.score.home > state.score.away ? 'Ember FC take the match!'
    : state.score.home < state.score.away ? 'Azure FC take the match.'
    : 'All square — a hard-fought draw.';
  ctx.fillStyle = COLOURS.muted;
  ctx.font = `20px ${FONT}`;
  ctx.fillText(winner, cx, 282);
  // Stats table.
  const rows = [
    ['Shots', state.stats.shots.home, state.stats.shots.away],
    ['Passes', state.stats.passes.home, state.stats.passes.away],
    ['Saves', state.stats.saves.home, state.stats.saves.away],
    ['Possession', `${possPct(state, 'home')}%`, `${possPct(state, 'away')}%`],
  ];
  ctx.font = `17px ${FONT}`;
  rows.forEach((row, i) => {
    const y = 330 + i * 32;
    ctx.fillStyle = COLOURS.muted;
    ctx.fillText(row[0], cx, y);
    ctx.fillStyle = COLOURS.text;
    ctx.textAlign = 'right';
    ctx.fillText(String(row[1]), cx - 90, y);
    ctx.textAlign = 'left';
    ctx.fillText(String(row[2]), cx + 90, y);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = COLOURS.gold;
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText('Press R for a rematch', cx, 480);
  if (best) {
    ctx.fillStyle = COLOURS.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText(`Best result so far: Ember ${best.home} – ${best.away} Azure`, cx, 530);
  }
}

function possPct(state, team) {
  const total = state.stats.poss.home + state.stats.poss.away;
  if (total <= 0) return 50;
  return Math.round((state.stats.poss[team] / total) * 100);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(6,14,9,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOURS.text;
  ctx.font = `bold 48px ${FONT}`;
  ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
  ctx.fillStyle = COLOURS.muted;
  ctx.font = `18px ${FONT}`;
  ctx.fillText('Press P to resume', VIEW.width / 2, VIEW.height / 2 + 48);
}

/**
 * Draw the whole scene. `screen` is one of title/play/goal/over; `ui` carries
 * the charge and stamina of the controlled player, the saved best, and
 * whether the game is paused.
 */
export function drawScene(ctx, world, screen, ui) {
  const state = world.state;
  ctx.fillStyle = COLOURS.backdrop;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const excited = screen === SCREEN_GOAL;
  drawCrowd(ctx, excited);
  drawPitch(ctx);
  drawGoals(ctx);
  for (const p of state.players) {
    drawPlayer(ctx, p, state.players[state.controlled] === p && screen !== SCREEN_TITLE);
  }
  drawBall(ctx, state.ball);
  drawConfetti(ctx, state.confetti);
  drawScoreboard(ctx, state);
  if (screen === SCREEN_PLAY) {
    drawPowerBar(ctx, ui.charge, ui.stamina);
    drawHints(ctx);
  }
  if (screen === SCREEN_TITLE) drawTitle(ctx, state, ui.best);
  if (screen === SCREEN_GOAL) drawGoalBanner(ctx, state);
  if (screen === SCREEN_OVER) drawFullTime(ctx, state, ui.best);
  if (ui.paused) drawPaused(ctx);
}
