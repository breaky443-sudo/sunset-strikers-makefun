// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Every
// sprite is drawn in code — striped grass, chalk lines, nets, shirts, numbers, crowd — so the
// screenshots are the game's own rendering and nothing is loaded over the network.
import { FIELD, FONT, GOAL, MATCH_SECONDS, PALETTE, PITCH, TEAM } from './config.js';
import { createRandom } from './random.js';
import { PHASE_GOAL, PHASE_OVER } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const GOAL_TOP = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
const GOAL_BOTTOM = GOAL_TOP + GOAL.mouth;
const BOARD_TEXTS = ['SUNSET COLA', 'MAKE.FUN CUP', 'HARBOUR FC', 'NEON BOOTS', 'PIZZA CORNER', 'RIVERSIDE BANK'];
const BOARD_COLORS = ['#ff9f1c', '#2e6bff', '#e5534b', '#7ee081', '#ffd166', '#b388ff'];

function clockText(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const mm = Math.floor(total / 60);
  const ss = total % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function roundRect(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  // The crowd never moves seats: one seeded scatter, drawn every frame.
  const crowdRandom = createRandom(20261207);
  const crowd = [];
  for (let index = 0; index < 520; index += 1) {
    const side = Math.floor(crowdRandom() * 4);
    let x;
    let y;
    if (side === 0) { x = 14 + crowdRandom() * (FIELD.width - 28); y = 14 + crowdRandom() * (PITCH.y - 34); }
    else if (side === 1) { x = 14 + crowdRandom() * (FIELD.width - 28); y = PITCH.y + PITCH.height + 20 + crowdRandom() * (FIELD.height - PITCH.y - PITCH.height - 34); }
    else if (side === 2) { x = 14 + crowdRandom() * (PITCH.x - 34); y = PITCH.y + crowdRandom() * PITCH.height; }
    else { x = PITCH.x + PITCH.width + 20 + crowdRandom() * (FIELD.width - PITCH.x - PITCH.width - 34); y = PITCH.y + crowdRandom() * PITCH.height; }
    const colors = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD];
    crowd.push({ x, y, r: 3 + crowdRandom() * 2.2, color: colors[Math.floor(crowdRandom() * colors.length)], phase: crowdRandom() * Math.PI * 2 });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight ?? ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.fillText(value, x, y);
  }

  function drawStands(time) {
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Floodlight glow in the corners.
    for (const [gx, gy] of [[40, 40], [FIELD.width - 40, 40], [40, FIELD.height - 40], [FIELD.width - 40, FIELD.height - 40]]) {
      const glow = context.createRadialGradient(gx, gy, 4, gx, gy, 150);
      glow.addColorStop(0, 'rgba(255,244,200,0.20)');
      glow.addColorStop(1, 'rgba(255,244,200,0)');
      context.fillStyle = glow;
      context.fillRect(gx - 150, gy - 150, 300, 300);
    }
    for (const person of crowd) {
      const bob = Math.sin(time * 2.2 + person.phase) * 1.6;
      context.fillStyle = person.color;
      context.beginPath();
      context.arc(person.x, person.y + bob, person.r, 0, Math.PI * 2);
      context.fill();
    }
    // Advertising boards ringing the pitch.
    const boardH = 16;
    const boardY = PITCH.y - boardH - 4;
    const boardY2 = PITCH.y + PITCH.height + 4;
    const count = 6;
    const bw = PITCH.width / count;
    for (let index = 0; index < count; index += 1) {
      context.fillStyle = BOARD_COLORS[index % BOARD_COLORS.length];
      context.fillRect(PITCH.x + index * bw + 1, boardY, bw - 2, boardH);
      context.fillRect(PITCH.x + index * bw + 1, boardY2, bw - 2, boardH);
      text(BOARD_TEXTS[index % BOARD_TEXTS.length], PITCH.x + index * bw + bw / 2, boardY + 12, 10, '#10160f', 'center', '700');
      text(BOARD_TEXTS[(index + 3) % BOARD_TEXTS.length], PITCH.x + index * bw + bw / 2, boardY2 + 12, 10, '#10160f', 'center', '700');
    }
  }

  function drawPitch() {
    // Mow stripes.
    const stripes = 12;
    for (let index = 0; index < stripes; index += 1) {
      context.fillStyle = index % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x + (index * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    context.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 74, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes, goal boxes, spots and arcs, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(x0, PITCH.y + (PITCH.height - 300) / 2, 150 * dir, 300);
      context.strokeRect(x0, PITCH.y + (PITCH.height - 180) / 2, 64 * dir, 180);
      context.beginPath();
      context.arc(x0 + 108 * dir, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(x0 + 108 * dir, PITCH.y + PITCH.height / 2, 62, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
      context.stroke();
    }
    // Corner arcs.
    context.lineWidth = 2;
    for (const [cx, cy, start] of [
      [PITCH.x, PITCH.y, 0], [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI], [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
    ]) {
      context.beginPath();
      context.arc(cx, cy, 18, start, start + Math.PI / 2);
      context.stroke();
    }
    context.lineWidth = 3;
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      // Net.
      context.fillStyle = 'rgba(255,255,255,0.10)';
      context.fillRect(x0, GOAL_TOP, GOAL.depth, GOAL.mouth);
      context.strokeStyle = PALETTE.net;
      context.lineWidth = 1;
      for (let gx = x0; gx <= x0 + GOAL.depth; gx += 8) {
        context.beginPath();
        context.moveTo(gx, GOAL_TOP);
        context.lineTo(gx, GOAL_BOTTOM);
        context.stroke();
      }
      for (let gy = GOAL_TOP; gy <= GOAL_BOTTOM; gy += 8) {
        context.beginPath();
        context.moveTo(x0, gy);
        context.lineTo(x0 + GOAL.depth, gy);
        context.stroke();
      }
      // Posts and crossbar.
      context.fillStyle = PALETTE.post;
      context.fillRect(side === 0 ? PITCH.x - 4 : PITCH.x + PITCH.width, GOAL_TOP - 4, 4, GOAL.mouth + 8);
      context.fillRect(PITCH.x - GOAL.depth, GOAL_TOP - 4, GOAL.depth + (side === 0 ? 4 : 0), 4);
      context.fillRect(PITCH.x - GOAL.depth, GOAL_BOTTOM, GOAL.depth + (side === 0 ? 4 : 0), 4);
      if (side === 1) {
        context.fillRect(PITCH.x + PITCH.width, GOAL_TOP - 4, 4, GOAL.mouth + 8);
      }
    }
    context.lineWidth = 3;
  }

  function drawPlayer(player, isControlled, time) {
    const team = player.team === 0 ? TEAM.home : TEAM.away;
    const isKeeper = player.role === 'GK';
    const shirt = isKeeper ? (player.team === 0 ? '#ffd60a' : '#ff5d8f') : team.color;
    const dark = isKeeper ? '#8a6d00' : team.dark;
    // Shadow.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(player.x + 3, player.y + 10, 15, 6, 0, 0, Math.PI * 2);
    context.fill();
    // Controlled ring.
    if (isControlled) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(player.x, player.y, 21, 0, Math.PI * 2);
      context.stroke();
      const bob = Math.sin(time * 5) * 3;
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.moveTo(player.x, player.y - 30 + bob);
      context.lineTo(player.x - 7, player.y - 40 + bob);
      context.lineTo(player.x + 7, player.y - 40 + bob);
      context.closePath();
      context.fill();
    }
    // Shirt.
    context.fillStyle = shirt;
    context.beginPath();
    context.arc(player.x, player.y, 14, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = dark;
    context.lineWidth = 2.5;
    context.beginPath();
    context.arc(player.x, player.y, 14, 0, Math.PI * 2);
    context.stroke();
    // Trim and number.
    context.strokeStyle = team.trim;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(player.x, player.y, 9.5, -Math.PI / 2, Math.PI / 2);
    context.stroke();
    text(String(player.num), player.x, player.y + 5, 13, '#ffffff', 'center', '800');
    // Stamina bar under the controlled player.
    if (isControlled) {
      context.fillStyle = 'rgba(0,0,0,0.45)';
      context.fillRect(player.x - 18, player.y + 22, 36, 5);
      context.fillStyle = player.stamina > 30 ? '#7ee081' : '#ff5d5d';
      context.fillRect(player.x - 17, player.y + 23, 34 * (player.stamina / 100), 3);
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    // Shadow trails the ball a little when it is moving fast.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(ball.x + 4, ball.y + 7, 10, 4.5, 0, 0, Math.PI * 2);
    context.fill();
    if (speed > 420) {
      context.strokeStyle = 'rgba(255,255,255,0.45)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(ball.x - (ball.vx / speed) * 26, ball.y - (ball.vy / speed) * 26);
      context.lineTo(ball.x, ball.y);
      context.stroke();
    }
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, ball.y, 9, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(0,0,0,0.35)';
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(ball.x, ball.y, 9, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.ballPatch;
    context.beginPath();
    context.arc(ball.x, ball.y, 3.4, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(ball.x - 6, ball.y - 3, 1.8, 0, Math.PI * 2);
    context.arc(ball.x + 6, ball.y + 2, 1.8, 0, Math.PI * 2);
    context.arc(ball.x - 1, ball.y + 6, 1.8, 0, Math.PI * 2);
    context.fill();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      context.fillStyle = p.color;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.7);
    }
  }

  function drawScoreboard(state) {
    const w = 460;
    const h = 54;
    const x = (FIELD.width - w) / 2;
    const y = 12;
    context.fillStyle = PALETTE.panel;
    roundRect(context, x, y, w, h, 12);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    roundRect(context, x, y, w, h, 12);
    context.stroke();
    context.textBaseline = 'middle';
    // Home chip + name.
    context.fillStyle = TEAM.home.color;
    roundRect(context, x + 12, y + 15, 26, 24, 5);
    context.fill();
    text(TEAM.home.short, x + 25, y + 28, 13, '#10160f', 'center', '800');
    text(String(state.score[0]), x + 108, y + 29, 30, PALETTE.text, 'center', '800');
    text('–', x + w / 2, y + 29, 26, PALETTE.muted, 'center', '700');
    text(String(state.score[1]), x + w - 108, y + 29, 30, PALETTE.text, 'center', '800');
    context.fillStyle = TEAM.away.color;
    roundRect(context, x + w - 38, y + 15, 26, 24, 5);
    context.fill();
    text(TEAM.away.short, x + w - 25, y + 28, 13, '#10160f', 'center', '800');
    // Clock in the middle.
    text(state.phase === PHASE_OVER ? 'FULL TIME' : clockText(state.clock), x + w / 2, y + 47, 13, PALETTE.gold, 'center', '700');
    context.textBaseline = 'alphabetic';
  }

  function drawHints() {
    context.textBaseline = 'alphabetic';
    text('Move  WASD / Arrows      Shoot  Space      Pass  X      Sprint  Shift      Pause  P      Restart  R      Mute  M', FIELD.width / 2, FIELD.height - 12, 14, PALETTE.muted, 'center');
  }

  function drawGoalBanner(state) {
    const team = state.goalTeam === 0 ? TEAM.home : TEAM.away;
    const y = FIELD.height / 2 - 52;
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.fillRect(0, y - 18, FIELD.width, 150);
    context.fillStyle = PALETTE.banner;
    context.fillRect(0, y, FIELD.width, 84);
    context.textBaseline = 'middle';
    text('GOAL!', FIELD.width / 2, y + 34, 52, PALETTE.bannerText, 'center', '900');
    text(`${team.name}  ${state.score[0]} – ${state.score[1]}`, FIELD.width / 2, y + 66, 20, PALETTE.bannerText, 'center', '700');
    context.textBaseline = 'alphabetic';
  }

  function drawCountdown(state) {
    if (state.phase !== 'kickoff') return;
    const n = Math.ceil(state.phaseT / (1 / 3));
    context.textBaseline = 'middle';
    text(n > 1 ? 'READY…' : 'KICK OFF!', FIELD.width / 2, FIELD.height / 2 - 130, 44, PALETTE.gold, 'center', '900');
    context.textBaseline = 'alphabetic';
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 32;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(context, x, y, width, height, 18);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    roundRect(context, x, y, width, height, 18);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 72, 46, accent ?? PALETTE.text, 'center', '900');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 118 + index * 32, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 21, PALETTE.gold, 'center', '700');
  }

  function resultLine(best) {
    if (!best) return 'No full-time result yet — be the first to finish a match.';
    return `Best result: ${best}`;
  }

  function draw(state, screen, best) {
    const time = state.elapsed;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(time);
    drawPitch();
    drawGoals();
    // Players, far side first so nearer shirts overlap.
    const ordered = [...state.players].sort((a, b) => a.y - b.y);
    for (const player of ordered) {
      const index = state.players.indexOf(player);
      drawPlayer(player, screen === SCREEN_PLAY && index === state.controlled && state.phase !== PHASE_OVER, time);
    }
    drawBall(state);
    drawParticles(state);
    if (screen === SCREEN_TITLE) {
      drawScoreboard(state);
      drawPanel('SUNSET STRIKERS', [
        'Five-a-side football under the lights. Sunset Strikers vs Harbour Blues.',
        'Two minutes, one winner. Dribble, pass, shoot — and mind the keeper.',
        'First to the final whistle takes the match.',
        resultLine(best),
      ], 'Press Space or click to kick off');
      return;
    }
    drawScoreboard(state);
    drawHints();
    if (state.phase === PHASE_GOAL) drawGoalBanner(state);
    drawCountdown(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The clock is stopped. The crowd waits.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const home = state.score[0];
      const away = state.score[1];
      const verdict = home > away ? 'Sunset Strikers win!' : away > home ? 'Harbour Blues win!' : 'A draw under the lights.';
      const totalPoss = state.possession[0] + state.possession[1];
      const possPct = totalPoss > 0 ? Math.round((state.possession[0] / totalPoss) * 100) : 50;
      drawPanel('FULL TIME', [
        `${verdict}   ${TEAM.home.short} ${home} – ${away} ${TEAM.away.short}`,
        `Shots  ${state.shots[0]} – ${state.shots[1]}      Saves  ${state.saves[0]} – ${state.saves[1]}`,
        `Possession  ${possPct}% – ${100 - possPct}%      Match length  ${clockText(MATCH_SECONDS)}`,
        resultLine(best),
      ], 'Press Space or click to play again', home > away ? PALETTE.gold : PALETTE.text);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
