// The game's rules and state, with no drawing and no browser in it: ten players, the ball,
// goals, the clock, kickoffs, celebrations and full time. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns, and nothing reads
// Math.random or the clock: the same seed and the same commands give the same match.
import { BALL, FORMATION, GOAL, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAM } from './config.js';

export const EVENT_KICK = 1;
export const EVENT_SHOT = 2;
export const EVENT_GOAL = 4;
export const EVENT_OVER = 8;
export const EVENT_WHISTLE = 16;
export const EVENT_SAVE = 32;
export const EVENT_PASS = 64;

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_OVER = 'over';

const GOAL_TOP = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
const GOAL_BOTTOM = GOAL_TOP + GOAL.mouth;
const KICKOFF_COUNTDOWN = 1.0;
const GOAL_CELEBRATION = 2.6;
const GK_HOLD = 0.7;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < 5; index += 1) {
      const spot = FORMATION[index];
      players.push({
        team, role: spot.role, num: index + 1,
        homeX: 0, homeY: 0, x: 0, y: 0, vx: 0, vy: 0,
        fx: team === 0 ? 1 : -1, fy: 0,
        stamina: 100, tackleCd: 0, holdT: 0,
        cmdX: 0, cmdY: 0, sprint: false, wantShoot: false, wantPass: false,
      });
    }
  }
  const ball = { x: 0, y: 0, vx: 0, vy: 0, owner: -1, lastTouch: -1 };
  const particles = [];
  for (let index = 0; index < 120; index += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, color: '#ffffff', size: 3 });
  }
  const state = {
    players, ball, particles,
    score: [0, 0],
    clock: MATCH_SECONDS,
    phase: PHASE_KICKOFF,
    phaseT: KICKOFF_COUNTDOWN,
    kickoffTeam: 0,
    controlled: 3,
    goalTeam: -1,
    goalScorer: -1,
    shots: [0, 0],
    saves: [0, 0],
    possession: [0, 0],
    elapsed: 0,
    attract: false,
  };

  function formationSpot(player) {
    const spot = FORMATION[player.num - 1];
    const fx = player.team === 0 ? spot.x : 1 - spot.x;
    return { x: PITCH.x + fx * PITCH.width, y: PITCH.y + spot.y * PITCH.height };
  }

  function placePlayers(kickoffTeam) {
    for (const player of players) {
      const spot = formationSpot(player);
      player.x = spot.x;
      player.y = spot.y;
      player.homeX = spot.x;
      player.homeY = spot.y;
      player.vx = 0;
      player.vy = 0;
      player.fx = player.team === 0 ? 1 : -1;
      player.fy = 0;
      player.stamina = 100;
      player.tackleCd = 0;
      player.holdT = 0;
      player.cmdX = 0;
      player.cmdY = 0;
      player.sprint = false;
      player.wantShoot = false;
      player.wantPass = false;
    }
    // The kickoff taker stands over the ball; the other forwards drop back a touch.
    const taker = players[kickoffTeam * 5 + 4];
    taker.x = PITCH.x + PITCH.width / 2 + (kickoffTeam === 0 ? -26 : 26);
    taker.y = PITCH.y + PITCH.height / 2;
    ball.x = PITCH.x + PITCH.width / 2;
    ball.y = PITCH.y + PITCH.height / 2;
    ball.vx = 0;
    ball.vy = 0;
    ball.owner = players.indexOf(taker);
    ball.lastTouch = ball.owner;
  }

  function reset(attract) {
    state.score[0] = 0;
    state.score[1] = 0;
    state.clock = MATCH_SECONDS;
    state.shots[0] = 0;
    state.shots[1] = 0;
    state.saves[0] = 0;
    state.saves[1] = 0;
    state.possession[0] = 0;
    state.possession[1] = 0;
    state.elapsed = 0;
    state.kickoffTeam = 0;
    state.goalTeam = -1;
    state.goalScorer = -1;
    state.attract = attract === true;
    for (const p of particles) p.active = false;
    placePlayers(0);
    state.phase = PHASE_KICKOFF;
    state.phaseT = KICKOFF_COUNTDOWN;
    pickControlled();
  }

  /** The home outfielder nearest the ball is the one the human drives. */
  function pickControlled() {
    let best = -1;
    let bestD = Infinity;
    for (let index = 0; index < 5; index += 1) {
      const player = players[index];
      if (player.role === 'GK') continue;
      if (ball.owner === index) { best = index; bestD = -1; break; }
      const d = dist(player.x, player.y, ball.x, ball.y);
      if (d < bestD) { bestD = d; best = index; }
    }
    state.controlled = best;
  }

  function burst(x, y, colors) {
    let spawned = 0;
    for (const p of particles) {
      if (spawned >= 60) break;
      if (p.active) continue;
      p.active = true;
      p.x = x;
      p.y = y;
      const angle = random() * Math.PI * 2;
      const speed = 60 + random() * 260;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 120;
      p.life = 0.9 + random() * 0.9;
      p.color = colors[Math.floor(random() * colors.length)];
      p.size = 3 + random() * 4;
      spawned += 1;
    }
  }

  function attackGoalX(team) {
    return team === 0 ? PITCH.x + PITCH.width : PITCH.x;
  }

  function shoot(player) {
    const goalX = attackGoalX(player.team);
    // Aim inside the mouth, but long shots spray wide: some miss the target entirely.
    const distToGoal = Math.hypot(goalX - ball.x, PITCH.y + PITCH.height / 2 - ball.y);
    const spread = (GOAL.mouth - 24) / 2 + Math.max(0, distToGoal - 300) * 0.12;
    const goalY = PITCH.y + PITCH.height / 2 + (random() - 0.5) * 2 * spread;
    const dx = goalX - ball.x;
    const dy = goalY - ball.y;
    const len = Math.hypot(dx, dy) || 1;
    const power = 600 + random() * 120;
    ball.vx = (dx / len) * power;
    ball.vy = (dy / len) * power;
    ball.owner = -1;
    ball.lastTouch = players.indexOf(player);
    state.shots[player.team] += 1;
    player.tackleCd = 0.25;
    return EVENT_SHOT;
  }

  function pass(player) {
    // Best teammate: ahead of the ball, in the direction the player faces, not the keeper.
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== player.team || mate === player || mate.role === 'GK') continue;
      const dx = mate.x - ball.x;
      const dy = mate.y - ball.y;
      const d = Math.hypot(dx, dy);
      if (d < 30 || d > 520) continue;
      const align = (dx * player.fx + dy * player.fy) / d;
      const forward = player.team === 0 ? dx : -dx;
      const score = align * 2 + forward / 300 - d / 900;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    if (best === null) return 0;
    const dx = best.x - ball.x;
    const dy = best.y - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = clamp(380 + d * 0.55, 380, 620);
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.owner = -1;
    ball.lastTouch = players.indexOf(player);
    player.tackleCd = 0.25;
    return EVENT_PASS;
  }

  function steal(player) {
    ball.owner = players.indexOf(player);
    ball.lastTouch = ball.owner;
    ball.vx = 0;
    ball.vy = 0;
    player.tackleCd = PLAYER.tackleCooldown;
    return EVENT_KICK;
  }

  function movePlayer(player, dt) {
    const wantSprint = player.sprint && player.stamina > 1 && (player.cmdX !== 0 || player.cmdY !== 0);
    const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.speed;
    if (wantSprint) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    else player.stamina = Math.min(100, player.stamina + PLAYER.staminaRefill * dt);
    const tx = player.cmdX * speed;
    const ty = player.cmdY * speed;
    player.vx += clamp(tx - player.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
    player.vy += clamp(ty - player.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    if (player.cmdX !== 0 || player.cmdY !== 0) {
      const len = Math.hypot(player.cmdX, player.cmdY) || 1;
      player.fx = player.cmdX / len;
      player.fy = player.cmdY / len;
    }
    player.x = clamp(player.x, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    player.y = clamp(player.y, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
    if (player.tackleCd > 0) player.tackleCd -= dt;
  }

  function separatePlayers() {
    for (let a = 0; a < players.length; a += 1) {
      for (let b = a + 1; b < players.length; b += 1) {
        const pa = players[a];
        const pb = players[b];
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          pa.x -= nx * push;
          pa.y -= ny * push;
          pb.x += nx * push;
          pb.y += ny * push;
        }
      }
    }
  }

  function stepBall(dt) {
    if (ball.owner >= 0) {
      const owner = players[ball.owner];
      // Parked just clear of the owner's boots, so the ball never overlaps its carrier
      // and a shot or pass leaves cleanly instead of deflecting off the kicker.
      const gap = PLAYER.radius + BALL.radius + 3;
      ball.x = owner.x + owner.fx * gap;
      ball.y = owner.y + owner.fy * gap;
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      if (owner.role === 'GK') {
        owner.holdT += dt;
        if (owner.holdT > GK_HOLD) {
          owner.holdT = 0;
          return pass(owner);
        }
      }
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.exp(-BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) < 6) { ball.vx = 0; ball.vy = 0; }
    // Top and bottom walls always bounce.
    if (ball.y < PITCH.y + BALL.radius) { ball.y = PITCH.y + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.72; }
    if (ball.y > PITCH.y + PITCH.height - BALL.radius) { ball.y = PITCH.y + PITCH.height - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.72; }
    // Behind the goal line it is either a goal (inside the mouth) or a bounce (outside it).
    const inMouth = ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM;
    if (ball.x < PITCH.x + BALL.radius) {
      if (inMouth) return 'goal-away';
      ball.x = PITCH.x + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.72;
    }
    if (ball.x > PITCH.x + PITCH.width - BALL.radius) {
      if (inMouth) return 'goal-home';
      ball.x = PITCH.x + PITCH.width - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.72;
    }
    return 0;
  }

  function ballTouches(dt) {
    let events = 0;
    if (ball.owner >= 0) return 0;
    const speed = Math.hypot(ball.vx, ball.vy);
    for (let index = 0; index < players.length; index += 1) {
      const player = players[index];
      const d = dist(player.x, player.y, ball.x, ball.y);
      if (d > PLAYER.radius + BALL.radius + 2) continue;
      const headingToGoal = player.team === 0 ? ball.vx > 0 : ball.vx < 0;
      if (player.role === 'GK' && speed > 380 && headingToGoal) {
        state.saves[player.team] += 1;
        events |= EVENT_SAVE;
      }
      // Keepers smother far harder balls than outfielders do.
      const trapSpeed = player.role === 'GK' ? 640 : 420;
      if (speed < trapSpeed && player.tackleCd <= 0) {
        // A slow ball at the feet is controlled; a fast one is trapped only half the time.
        const catchChance = player.role === 'GK' ? 0.8 : 0.6;
        if (speed < 180 || random() < catchChance) {
          events |= steal(player);
          return events;
        }
      }
      // Otherwise the ball deflects softly off the player.
      const nx = (ball.x - player.x) / (d || 1);
      const ny = (ball.y - player.y) / (d || 1);
      ball.vx = nx * Math.max(120, speed * 0.55) + player.vx * 0.4;
      ball.vy = ny * Math.max(120, speed * 0.55) + player.vy * 0.4;
      ball.lastTouch = index;
      events |= EVENT_KICK;
      return events;
    }
    return events;
  }

  function celebrate(team, scorer) {
    state.goalTeam = team;
    state.goalScorer = scorer;
    state.score[team] += 1;
    state.phase = PHASE_GOAL;
    state.phaseT = GOAL_CELEBRATION;
    const goalX = team === 0 ? PITCH.x + PITCH.width : PITCH.x;
    burst(goalX, PITCH.y + PITCH.height / 2, [TEAM.home.color, TEAM.away.color, '#ffd166', '#ffffff', '#7ee081']);
    return EVENT_GOAL | EVENT_WHISTLE;
  }

  function kickoff(team) {
    state.kickoffTeam = team;
    placePlayers(team);
    state.phase = PHASE_KICKOFF;
    state.phaseT = KICKOFF_COUNTDOWN;
    pickControlled();
  }

  /**
   * One fixed step. `human` is the human's command for the controlled player
   * ({mx, my, sprint, shoot, pass}); `ai` is the driver that fills every other player's
   * command before the step runs (ai.js in the browser, a test driver in Node).
   * With `harmless` set (the title screen's backdrop) goals reset silently and nothing scores.
   */
  function step(dt, human, ai, harmless) {
    let events = 0;
    state.elapsed += dt;
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    if (state.phase === PHASE_OVER) return 0;
    if (state.phase === PHASE_GOAL) {
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        if (state.attract || harmless) kickoff(state.kickoffTeam === 0 ? 1 : 0);
        else kickoff(state.goalTeam === 0 ? 1 : 0);
      }
      return 0;
    }
    if (state.phase === PHASE_KICKOFF) {
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        state.phase = PHASE_PLAY;
        ball.owner = -1;
        // A real kickoff goes backwards, to a teammate — not straight at the other goal.
        ball.vx = (state.kickoffTeam === 0 ? -1 : 1) * 150;
        ball.vy = 0;
        events |= EVENT_WHISTLE;
      }
      return events;
    }

    // PHASE_PLAY
    state.clock -= dt;
    if (ball.owner >= 0) state.possession[players[ball.owner].team] += dt;

    const controlled = players[state.controlled];
    if (ai) ai(state, dt);
    if (controlled && !state.attract && human) {
      controlled.cmdX = human.mx;
      controlled.cmdY = human.my;
      controlled.sprint = human.sprint;
      controlled.wantShoot = human.shoot;
      controlled.wantPass = human.pass;
    }
    for (const player of players) {
      if (player.wantShoot && ball.owner === players.indexOf(player)) {
        events |= shoot(player);
        player.wantShoot = false;
      } else if (player.wantPass && ball.owner === players.indexOf(player)) {
        events |= pass(player);
        player.wantPass = false;
      } else {
        player.wantShoot = false;
        player.wantPass = false;
      }
    }
    for (const player of players) movePlayer(player, dt);
    separatePlayers();
    // Tackles: an opponent pressing the dribbler can win the ball or poke it loose.
    if (ball.owner >= 0) {
      const owner = players[ball.owner];
      for (const player of players) {
        if (player.team === owner.team || player.role === 'GK') continue;
        if (player.tackleCd > 0) continue;
        if (dist(player.x, player.y, owner.x, owner.y) > PLAYER.radius * 2 + 4) continue;
        // About one tackle attempt per second of close pressing, not one per step.
        if (random() > dt * 1.0) continue;
        player.tackleCd = PLAYER.tackleCooldown;
        if (random() < 0.4) {
          events |= steal(player);
        } else {
          const angle = Math.atan2(ball.y - player.y, ball.x - player.x) + (random() - 0.5) * 1.2;
          ball.owner = -1;
          ball.vx = Math.cos(angle) * 320;
          ball.vy = Math.sin(angle) * 320;
          ball.lastTouch = players.indexOf(player);
          events |= EVENT_KICK;
        }
        break;
      }
    }
    const ballEvent = stepBall(dt);
    if (ballEvent === 'goal-home' || ballEvent === 'goal-away') {
      const team = ballEvent === 'goal-home' ? 0 : 1;
      if (state.attract || harmless) {
        kickoff(team === 0 ? 1 : 0);
        return events;
      }
      return events | celebrate(team, ball.lastTouch);
    }
    events |= ballTouches(dt);
    pickControlled();

    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = PHASE_OVER;
      state.phaseT = 0;
      ball.vx = 0;
      ball.vy = 0;
      events |= EVENT_OVER | EVENT_WHISTLE;
      // The title screen's attract match never ends: restart it so the backdrop keeps playing.
      if (state.attract) reset(true);
    }
    return events;
  }

  reset(false);
  return { state, reset, step, pickControlled, formationSpot };
}
