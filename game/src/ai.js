// The brains: every player the human is not driving, plus the autopilot that drives the
// human's player for the screenshot scenes (and the title screen's attract mode). No drawing
// and no browser in here either, so the same code can stage screenshots in Node.
import { BALL, FORMATION, GOAL, PITCH, PLAYER } from './config.js';

const GOAL_TOP = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
const GOAL_BOTTOM = GOAL_TOP + GOAL.mouth;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function toward(player, tx, ty, sprint) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 10) {
    player.cmdX = 0;
    player.cmdY = 0;
  } else {
    player.cmdX = dx / d;
    player.cmdY = dy / d;
  }
  player.sprint = sprint === true && d > 180 && player.stamina > 25;
}

function ownGoal(state, team) {
  return { x: team === 0 ? PITCH.x : PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 };
}

function attackGoal(state, team) {
  return { x: team === 0 ? PITCH.x + PITCH.width : PITCH.x, y: PITCH.y + PITCH.height / 2 };
}

function ballOwnerTeam(state) {
  return state.ball.owner >= 0 ? state.players[state.ball.owner].team : -1;
}

function nearestOutfielder(state, team, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const player of state.players) {
    if (player.team !== team || player.role === 'GK') continue;
    const d = Math.hypot(player.x - x, player.y - y);
    if (d < bestD) { bestD = d; best = player; }
  }
  return best;
}

function nearestOpponent(state, player, maxD) {
  let bestD = maxD;
  let best = null;
  for (const other of state.players) {
    if (other.team === player.team) continue;
    const d = Math.hypot(other.x - player.x, other.y - player.y);
    if (d < bestD) { bestD = d; best = other; }
  }
  return best;
}

function supportSpot(state, player) {
  const spot = FORMATION[player.num - 1];
  const fx = player.team === 0 ? spot.x : 1 - spot.x;
  const cx = PITCH.x + PITCH.width / 2;
  const cy = PITCH.y + PITCH.height / 2;
  // Drift the formation toward the ball and up the pitch when attacking.
  const shiftX = (state.ball.x - cx) * 0.22;
  const shiftY = (state.ball.y - cy) * 0.18;
  return {
    x: clamp(PITCH.x + fx * PITCH.width + shiftX, PITCH.x + 40, PITCH.x + PITCH.width - 40),
    y: clamp(PITCH.y + spot.y * PITCH.height + shiftY, PITCH.y + 40, PITCH.y + PITCH.height - 40),
  };
}

function driveKeeper(state, player, dt, random) {
  const goal = ownGoal(state, player.team);
  const ball = state.ball;
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const goalDist = Math.hypot(ball.x - goal.x, ball.y - goal.y);
  // Dive: a fast ball heading for the goal gets an interception run at its crossing point.
  if (ball.owner < 0 && ballSpeed > 300) {
    const towardGoal = player.team === 0 ? ball.vx < 0 : ball.vx > 0;
    if (towardGoal) {
      const t = (goal.x - ball.x) / ball.vx;
      if (t > 0 && t < 0.7) {
        const crossY = clamp(ball.y + ball.vy * t, GOAL_TOP + 10, GOAL_BOTTOM - 10);
        toward(player, goal.x + (player.team === 0 ? 22 : -22), crossY, true);
        return;
      }
    }
  }
  // A slow loose ball near the goal is the keeper's to collect.
  if (ball.owner < 0 && ballSpeed < 320 && goalDist < 230) {
    toward(player, ball.x, ball.y, false);
    return;
  }
  // Otherwise guard the line, tracking the ball's height.
  const gx = goal.x + (player.team === 0 ? 30 : -30);
  const gy = clamp(ball.y, GOAL_TOP + 34, GOAL_BOTTOM - 34);
  toward(player, gx, gy, false);
}

function driveOutfielder(state, player, dt, random) {
  const ball = state.ball;
  const ownerTeam = ballOwnerTeam(state);
  const goal = attackGoal(state, player.team);
  const goalDist = Math.hypot(goal.x - ball.x, goal.y - ball.y);

  if (ball.owner >= 0 && state.players[ball.owner] === player) {
    // With the ball: run at the goal, shoot from range, pass when pressed.
    const pressed = nearestOpponent(state, player, 58);
    if (goalDist < 320 && player.tackleCd <= 0) {
      player.wantShoot = true;
      toward(player, goal.x, goal.y, false);
      return;
    }
    if (pressed && random() < dt * 2.2) {
      player.wantPass = true;
      return;
    }
    // Dribble toward the goal, but swing wide of the nearest defender.
    let tx = goal.x;
    let ty = goal.y;
    if (pressed) {
      const away = Math.atan2(player.y - pressed.y, player.x - pressed.x);
      tx = player.x + Math.cos(away) * 90;
      ty = player.y + Math.sin(away) * 90;
    }
    toward(player, tx, ty, goalDist > 240);
    return;
  }

  if (ownerTeam === player.team) {
    // A teammate has it: get open.
    const spot = supportSpot(state, player);
    toward(player, spot.x, spot.y, false);
    return;
  }

  // Defending or loose ball: the nearest outfielder presses, the rest hold shape.
  const presser = nearestOutfielder(state, player.team, ball.x, ball.y);
  if (presser === player) {
    // Chase where the ball will be, not where it is.
    const tx = ball.x + ball.vx * 0.22;
    const ty = ball.y + ball.vy * 0.22;
    toward(player, tx, ty, true);
    return;
  }
  const spot = supportSpot(state, player);
  // Drop a little deeper when the other team has the ball.
  const own = ownGoal(state, player.team);
  const dx = own.x - spot.x;
  toward(player, spot.x + dx * 0.12, spot.y, false);
}

/**
 * Drive one player (keeper or outfielder). Exported so tests can run a pure AI-vs-AI match.
 */
export function drivePlayer(state, player, dt, random) {
  player.wantShoot = false;
  player.wantPass = false;
  if (player.role === 'GK') driveKeeper(state, player, dt, random);
  else driveOutfielder(state, player, dt, random);
}

/**
 * Fill every player's command for this step. `controlledIndex` is the human's player, or -1
 * when nobody is human (attract mode / screenshots drive everybody through this same code,
 * except the shot autopilot which overrides the controlled player afterwards).
 */
export function drive(state, dt, random, controlledIndex) {
  for (let index = 0; index < state.players.length; index += 1) {
    if (index === controlledIndex) {
      state.players[index].wantShoot = false;
      state.players[index].wantPass = false;
      continue;
    }
    drivePlayer(state, state.players[index], dt, random);
  }
}

/**
 * The human's command for the controlled player, as the screenshot autopilot plays it:
 * chase the ball, dribble at the goal, shoot from range, pass when pressed.
 */
export function autopilotCmd(state, dt, random) {
  const player = state.players[state.controlled];
  if (!player) return { mx: 0, my: 0, sprint: false, shoot: false, pass: false };
  const ball = state.ball;
  const goal = attackGoal(state, player.team);
  const goalDist = Math.hypot(goal.x - ball.x, goal.y - ball.y);
  const cmd = { mx: 0, my: 0, sprint: false, shoot: false, pass: false };

  if (ball.owner === state.controlled) {
    const pressed = nearestOpponent(state, player, 58);
    if (goalDist < 320) {
      cmd.shoot = true;
      cmd.mx = goal.x > player.x ? 1 : -1;
      return cmd;
    }
    if (pressed && random() < dt * 2.5) {
      cmd.pass = true;
      return cmd;
    }
    const dx = goal.x - player.x;
    const dy = goal.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    cmd.mx = dx / d;
    cmd.my = dy / d;
    cmd.sprint = goalDist > 240 && player.stamina > 25;
    return cmd;
  }

  const ownerTeam = ballOwnerTeam(state);
  if (ownerTeam === 0) {
    // A teammate has it: move into space up the pitch.
    const spot = supportSpot(state, player);
    const dx = spot.x - player.x;
    const dy = spot.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > 12) {
      cmd.mx = dx / d;
      cmd.my = dy / d;
    }
    return cmd;
  }

  // Chase the ball, aiming slightly ahead of it.
  const tx = ball.x + ball.vx * 0.22;
  const ty = ball.y + ball.vy * 0.22;
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d > 8) {
    cmd.mx = dx / d;
    cmd.my = dy / d;
    cmd.sprint = d > 160 && player.stamina > 25;
  }
  return cmd;
}
