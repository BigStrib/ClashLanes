/**
 * CLASH LANES: COMPREHENSIVE ENGINE
 * Features: 5s Countdown, Tower-to-Tower Spawning, WebRTC, & AI
 */

const PROFILES = {
    1: { emoji: '👺', hp: 160, dmg: 4, range: 45, speed: 2.0, cost: 2, type: 'melee', wt: 1 },
    2: { emoji: '🏹', hp: 110, dmg: 35, range: 240, speed: 1.6, cost: 3, type: 'ranged', color: '#00d2ff', wt: 0.8 },
    3: { emoji: '😈️', hp: 900, dmg: 2, range: 55, speed: 0.9, cost: 5, type: 'melee', wt: 5 },
    4: { emoji: '🧙', hp: 320, dmg: 85, range: 210, speed: 1.2, cost: 7, type: 'ranged', color: '#bc00ff', wt: 1.2 },
    5: { emoji: '🐉', hp: 2200, dmg: 180, range: 160, speed: 0.7, cost: 10, type: 'ranged', color: '#ff3333', wt: 10 }
};

let G = { 
    active: false, 
    paused: true, 
    elixir: 5, 
    aiElixir: 0, 
    units: [], 
    towers: [], 
    proj: [], 
    conn: null, 
    w: window.innerWidth, 
    h: window.innerHeight, 
    mode: 'ai' 
};

// --- SETUP & MULTIPLAYER ---

window.initGameMode = (mode) => {
    G.mode = mode;
    const room = document.getElementById('room-id').value || '1234';
    if (mode === 'ai') {
        triggerStart();
    } else {
        const peer = new Peer('clash-' + room);
        peer.on('open', () => {
            document.getElementById('setup-view').classList.add('hidden');
            document.getElementById('lobby-view').classList.remove('hidden');
            document.getElementById('my-code').innerText = room;
            const conn = peer.connect('clash-' + room);
            if(conn) setupConn(conn);
        });
        peer.on('connection', setupConn);
    }
};

function setupConn(c) {
    G.conn = c;
    G.conn.on('open', () => {
        document.getElementById('status-text').innerText = "OPPONENT READY";
        document.getElementById('start-btn').classList.remove('hidden');
    });
    G.conn.on('data', d => {
        if(d.t === 'start') runCountdown();
        if(d.t === 'spawn') spawn(d.lv, -1);
    });
}

window.triggerStart = () => {
    if(G.conn) G.conn.send({ t: 'start' });
    runCountdown();
};

// --- COUNTDOWN LOGIC ---

function runCountdown() {
    document.getElementById('menu-card').classList.add('hidden');
    const wrap = document.getElementById('countdown-wrap');
    const timerText = document.getElementById('countdown-timer');
    wrap.classList.remove('hidden');
    
    // Initialize the arena but keep it paused
    initArena();

    let count = 5;
    timerText.innerText = count;

    const timer = setInterval(() => {
        count--;
        if (count > 0) {
            timerText.innerText = count;
        } else if (count === 0) {
            timerText.innerText = "BATTLE!";
        } else {
            clearInterval(timer);
            wrap.classList.add('hidden');
            document.getElementById('overlay').classList.add('hidden');
            document.getElementById('hud').classList.remove('hidden');
            G.paused = false; // Physics and Elixir start now
        }
    }, 1000);
}

// --- ENGINE ---

function initArena() {
    const cvs = document.getElementById('gameCanvas');
    G.w = cvs.width = window.innerWidth;
    G.h = cvs.height = window.innerHeight;
    G.towers = [
        { x: 120, hp: 4000, max: 4000, side: 1, color: '#00d2ff' },
        { x: G.w - 120, hp: 4000, max: 4000, side: -1, color: '#ff4b4b' }
    ];
    G.active = true;
    G.paused = true; 
    requestAnimationFrame(gameLoop);
}

window.requestDeploy = (lv) => {
    if(G.active && !G.paused && G.elixir >= PROFILES[lv].cost) {
        G.elixir -= PROFILES[lv].cost;
        spawn(lv, 1);
        if(G.conn) G.conn.send({ t: 'spawn', lv });
    }
};

function spawn(lv, side) {
    const tower = G.towers.find(t => t.side === side);
    G.units.push({ 
        ...PROFILES[lv], mHp: PROFILES[lv].hp, 
        x: tower.x, 
        yO: (Math.random()-0.5)*70, 
        side, lS: 0 
    });
}

function gameLoop() {
    if(!G.active) return;
    const ctx = document.getElementById('gameCanvas').getContext('2d');
    
    // Draw Static World
    ctx.fillStyle = '#2d5a27'; ctx.fillRect(0,0,G.w,G.h);
    ctx.fillStyle = '#3d2b1f'; ctx.fillRect(0, G.h/2-70, G.w, 140);

    G.towers.forEach(t => {
        ctx.fillStyle = t.color; 
        ctx.shadowBlur = 15; ctx.shadowColor = t.color;
        ctx.fillRect(t.x-45, G.h/2-75, 90, 150);
        ctx.shadowBlur = 0;
        drawBar(ctx, t.x, G.h/2-95, t.hp, t.max, 90);
    });

    // Pause Check
    if (G.paused) {
        requestAnimationFrame(gameLoop);
        return;
    }

    // --- Dynamic Logic ---
    if(G.mode === 'ai') runAI();

    G.elixir = Math.min(10, G.elixir + 0.02);
    document.getElementById('elixir-fill').style.width = (G.elixir * 10) + '%';
    document.getElementById('elixir-count').innerText = Math.floor(G.elixir);
    document.querySelectorAll('.card').forEach(c => G.elixir >= c.dataset.cost ? c.classList.remove('locked') : c.classList.add('locked'));

    G.proj = G.proj.filter(p => !p.h);
    G.proj.forEach(p => {
        p.x += p.v;
        ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, G.h/2+p.yO, 6, 0, 7); ctx.fill();
        if(Math.abs(p.x - p.tgt.x) < 35) { p.tgt.hp -= p.d; p.h = true; }
    });

    G.units = G.units.filter(u => u.hp > 0);
    G.units.forEach(u => {
        const enemies = G.units.filter(e => e.side !== u.side);
        const tower = G.towers.find(t => t.side !== u.side);
        const target = enemies.sort((a,b) => Math.abs(u.x-a.x) - Math.abs(u.x-b.x))[0] || tower;

        if(Math.abs(u.x - target.x) < u.range) {
            if(u.type === 'melee') {
                target.hp -= u.dmg;
            } else if(Date.now() - u.lS > 1500) {
                G.proj.push({ x: u.x, yO: u.yO, v: u.side*10, d: u.dmg, tgt: target, c: u.color||'white', h: false });
                u.lS = Date.now();
            }
        } else {
            u.x += u.speed * u.side;
        }
        ctx.font = "40px Arial";
        ctx.textAlign = "center";
        ctx.fillText(u.emoji, u.x, G.h/2+20+u.yO);
        drawBar(ctx, u.x, G.h/2-40+u.yO, u.hp, u.mHp, 45, u.side);
    });

    const pT = G.towers.find(t => t.side === 1);
    const eT = G.towers.find(t => t.side === -1);
    if(eT.hp <= 0 || pT.hp <= 0) {
        G.active = false;
        document.getElementById('result-title').innerText = eT.hp <= 0 ? "VICTORY" : "DEFEAT";
        document.getElementById('result-overlay').classList.remove('hidden');
    } else {
        requestAnimationFrame(gameLoop);
    }
}

function runAI() {
    G.aiElixir += 0.015;
    if(G.aiElixir >= 5) {
        spawn(Math.floor(Math.random()*4)+1, -1);
        G.aiElixir -= 5;
    }
}

function drawBar(ctx, x, y, v, m, w, s) {
    ctx.fillStyle = '#000'; ctx.fillRect(x-w/2, y, w, 8);
    ctx.fillStyle = s ? (s===1?'#00d2ff':'#ff4b4b') : '#2ecc71';
    ctx.fillRect(x-w/2, y, (v/m)*w, 8);
}

window.onresize = () => { G.w = window.innerWidth; G.h = window.innerHeight; };