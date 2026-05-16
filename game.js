/**
 * Neon Horizon - Core Game Engine
 * Uses HTML5 Canvas, Web Audio API, and custom physics.
 */

// --- AUDIO SYNTHESIS SYSTEM ---
class AudioSynth {
    constructor() {
        this.ctx = null;
        this.masterVolume = null;
        this.enabled = true;
    }

    init() {
        if (this.ctx) return;
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.masterVolume = this.ctx.createGain();
            this.masterVolume.gain.value = 0.4;
            this.masterVolume.connect(this.ctx.destination);
        } catch (e) {
            console.warn("Web Audio API not supported", e);
        }
    }

    toggle() {
        this.enabled = !this.enabled;
        if (this.masterVolume) {
            this.masterVolume.gain.value = this.enabled ? 0.4 : 0;
        }
        return this.enabled;
    }

    playThrust() {
        if (!this.enabled || !this.ctx) return null;
        // Create a low rumbling filter noise
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 60;
        
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 200;

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterVolume);

        gain.gain.setValueAtTime(0, this.ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.15, this.ctx.currentTime + 0.1);
        
        osc.start();
        return { osc, gain, filter };
    }

    playCollect() {
        if (!this.enabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, now); // D5
        osc.frequency.exponentialRampToValueAtTime(880.00, now + 0.1); // A5
        
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
        
        osc.connect(gain);
        gain.connect(this.masterVolume);
        osc.start(now);
        osc.stop(now + 0.3);
    }

    playShieldUp() {
        if (!this.enabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(200, now);
        osc.frequency.exponentialRampToValueAtTime(1000, now + 0.4);
        
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.3, now + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
        
        osc.connect(gain);
        gain.connect(this.masterVolume);
        osc.start(now);
        osc.stop(now + 0.4);
    }

    playExplosion() {
        if (!this.enabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        // Low thud
        const osc = this.ctx.createOscillator();
        const oscGain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(120, now);
        osc.frequency.linearRampToValueAtTime(30, now + 0.5);
        
        oscGain.gain.setValueAtTime(0.6, now);
        oscGain.gain.exponentialRampToValueAtTime(0.01, now + 0.6);
        
        osc.connect(oscGain);
        oscGain.connect(this.masterVolume);
        osc.start(now);
        osc.stop(now + 0.6);

        // Noise burst for debris crunch
        const bufferSize = this.ctx.sampleRate * 0.8;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;
        
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1000, now);
        filter.frequency.exponentialRampToValueAtTime(50, now + 0.8);
        
        const noiseGain = this.ctx.createGain();
        noiseGain.gain.setValueAtTime(0.5, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.8);
        
        noise.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(this.masterVolume);
        
        noise.start(now);
        noise.stop(now + 0.8);
    }


}

const audio = new AudioSynth();

// --- PARTICLE SYSTEM ---
class Particle {
    constructor(x, y, color, speedX, speedY, size, life, type = 'spark') {
        this.x = x;
        this.y = y;
        this.color = color;
        this.vx = speedX;
        this.vy = speedY;
        this.size = size;
        this.maxLife = life;
        this.life = life;
        this.type = type; // 'spark', 'smoke', 'jet'
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.life -= dt;
        
        if (this.type === 'smoke') {
            this.size += 0.5 * dt;
            this.vy -= 0.1 * dt;
        } else if (this.type === 'jet') {
            this.size *= 0.97;
        }
    }

    draw(ctx) {
        const alpha = Math.max(0, this.life / this.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = this.color;
        
        if (this.type === 'spark') {
            ctx.shadowBlur = this.size * 2;
            ctx.shadowColor = this.color;
        }

        ctx.beginPath();
        ctx.arc(this.x, this.y, Math.max(0.1, this.size), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

class ParticleSystem {
    constructor() {
        this.particles = [];
    }

    add(p) {
        if (this.particles.length < 600) {
            this.particles.push(p);
        }
    }

    createExplosion(x, y, color, count = 30) {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 150 + 50;
            this.add(new Particle(
                x, y, 
                color, 
                Math.cos(angle) * speed, 
                Math.sin(angle) * speed, 
                Math.random() * 4 + 2, 
                Math.random() * 0.5 + 0.3,
                'spark'
            ));
        }
        // Smoke
        for (let i = 0; i < count / 3; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 50 + 10;
            this.add(new Particle(
                x, y, 
                'rgba(80, 60, 80, 0.5)', 
                Math.cos(angle) * speed, 
                Math.sin(angle) * speed, 
                Math.random() * 10 + 5, 
                Math.random() * 1.0 + 0.5,
                'smoke'
            ));
        }
    }

    createJetTrail(x, y, speedX) {
        // Blue/Pink jet flames
        const isPink = Math.random() > 0.7;
        const color = isPink ? '#ff007f' : '#00f3ff';
        this.add(new Particle(
            x, y,
            color,
            -speedX - (Math.random() * 100 + 100), // Spit backwards
            (Math.random() * 40 - 20),
            Math.random() * 3 + 2,
            Math.random() * 0.3 + 0.1,
            'jet'
        ));
    }

    update(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            this.particles[i].update(dt);
            if (this.particles[i].life <= 0) {
                this.particles.splice(i, 1);
            }
        }
    }

    draw(ctx) {
        this.particles.forEach(p => p.draw(ctx));
    }
}

// --- ENTITIES ---
class Player {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.baseY = y;
        this.width = 45;
        this.height = 25;
        
        this.vy = 0;
        this.gravity = 800; // px per sec^2
        this.thrustPower = -1600;
        this.maxVy = 500;
        
        this.rotation = 0;
        this.isThrusting = false;
        this.shield = 0; // 0 to 100
        this.shieldActive = false;
        this.damageTime = 0; // timestamp
        
        // For procedural synth loop
        this.thrustSoundInstance = null;
    }

    update(dt, isThrustInput, canvasHeight) {
        this.isThrusting = isThrustInput;

        // Physics update
        let accel = this.gravity;
        if (this.isThrusting) {
            accel += this.thrustPower;
            // Handle thrust sound
            if (!this.thrustSoundInstance && audio.ctx) {
                this.thrustSoundInstance = audio.playThrust();
            } else if (this.thrustSoundInstance) {
                // Modulate filter frequency slightly
                if (this.thrustSoundInstance.filter) {
                    this.thrustSoundInstance.filter.frequency.setValueAtTime(
                        200 + Math.random() * 100, audio.ctx.currentTime
                    );
                }
            }
        } else {
            // Ramp down thrust sound
            if (this.thrustSoundInstance) {
                try {
                    const t = audio.ctx.currentTime;
                    this.thrustSoundInstance.gain.gain.cancelScheduledValues(t);
                    this.thrustSoundInstance.gain.gain.setValueAtTime(this.thrustSoundInstance.gain.gain.value, t);
                    this.thrustSoundInstance.gain.gain.linearRampToValueAtTime(0, t + 0.15);
                    const osc = this.thrustSoundInstance.osc;
                    setTimeout(() => {
                        try { osc.stop(); } catch(e){}
                    }, 200);
                } catch(e){}
                this.thrustSoundInstance = null;
            }
        }

        this.vy += accel * dt;
        
        // Cap vertical velocity
        if (this.vy > this.maxVy) this.vy = this.maxVy;
        if (this.vy < -this.maxVy) this.vy = -this.maxVy;
        
        this.y += this.vy * dt;

        // Boundaries
        const padding = 20;
        if (this.y < padding) {
            this.y = padding;
            this.vy = 0;
        }
        if (this.y > canvasHeight - padding - this.height) {
            this.y = canvasHeight - padding - this.height;
            this.vy = 0;
        }

        // Ship Rotation based on vertical velocity
        const targetRot = (this.vy / this.maxVy) * (Math.PI / 8);
        this.rotation += (targetRot - this.rotation) * 10 * dt;
        
        // Update shield visual
        if (this.shield > 0) {
            this.shieldActive = true;
        } else {
            this.shieldActive = false;
        }
    }

    stopSound() {
        if (this.thrustSoundInstance) {
            try { this.thrustSoundInstance.osc.stop(); } catch(e) {}
            this.thrustSoundInstance = null;
        }
    }

    draw(ctx, tick) {
        ctx.save();
        ctx.translate(this.x + this.width/2, this.y + this.height/2);
        ctx.rotate(this.rotation);

        const hitFlash = (Date.now() - this.damageTime) < 150;
        
        // Ship Color
        const mainColor = hitFlash ? '#ffffff' : '#00f3ff';
        const accentColor = '#ff007f';

        // Neon Glow
        ctx.shadowBlur = 15;
        ctx.shadowColor = mainColor;

        // Drawing a sleek vector ship
        ctx.strokeStyle = mainColor;
        ctx.lineWidth = 2;
        ctx.fillStyle = 'rgba(0, 243, 255, 0.1)';

        ctx.beginPath();
        // Nose
        ctx.moveTo(this.width / 2, 0);
        // Top body
        ctx.lineTo(-this.width / 3, -this.height / 2);
        // Tail top wing
        ctx.lineTo(-this.width / 2, -this.height / 1.5);
        ctx.lineTo(-this.width / 2.5, -this.height / 6);
        // Rear Thruster port
        ctx.lineTo(-this.width / 2.5, this.height / 6);
        // Tail bottom wing
        ctx.lineTo(-this.width / 2, this.height / 1.5);
        // Bottom body
        ctx.lineTo(-this.width / 3, this.height / 2);
        ctx.closePath();
        
        ctx.fill();
        ctx.stroke();

        // Energy Core / Cabin
        ctx.fillStyle = accentColor;
        ctx.shadowColor = accentColor;
        ctx.beginPath();
        ctx.ellipse(this.width / 8, 0, this.width / 6, this.height / 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Shield Effect
        if (this.shieldActive) {
            const shieldAlpha = (this.shield / 100) * 0.3 + Math.sin(tick * 0.1) * 0.1;
            ctx.strokeStyle = `rgba(0, 243, 255, ${shieldAlpha + 0.2})`;
            ctx.fillStyle = `rgba(0, 243, 255, ${shieldAlpha})`;
            ctx.shadowBlur = 20;
            ctx.shadowColor = '#00f3ff';
            ctx.lineWidth = 2;
            
            ctx.beginPath();
            ctx.arc(0, 0, this.width * 0.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }

        ctx.restore();
    }

    getBounds() {
        // Keep collision box slightly tighter than visual asset
        const insetW = this.width * 0.15;
        const insetH = this.height * 0.15;
        return {
            x: this.x + insetW,
            y: this.y + insetH,
            width: this.width - insetW * 2,
            height: this.height - insetH * 2
        };
    }
}

class Obstacle {
    constructor(x, canvasHeight, gameSpeed, difficulty) {
        this.x = x;
        this.width = 60 + Math.random() * 40;
        this.type = Math.random() > 0.6 ? 'laser' : 'pillar';
        this.active = true;
        this.hue = 290; // Purple neon default
        
        if (this.type === 'pillar') {
            // Top or Bottom pillar
            this.isTop = Math.random() > 0.5;
            this.height = 100 + Math.random() * (canvasHeight * 0.4 + difficulty * 10);
            if (this.height > canvasHeight * 0.65) this.height = canvasHeight * 0.65;
            this.y = this.isTop ? 0 : canvasHeight - this.height;
        } else {
            // Laser gate
            this.height = 120 + Math.random() * 60; // The actual gap height
            this.gapTop = 100 + Math.random() * (canvasHeight - 200 - this.height);
            this.y = this.gapTop;
            this.laserState = 0; // for pulsing animation
        }
    }

    update(dt, speed) {
        this.x -= speed * dt;
        if (this.x + this.width < -100) {
            this.active = false;
        }
    }

    draw(ctx, tick) {
        ctx.save();
        
        if (this.type === 'pillar') {
            // Glow effect
            ctx.shadowBlur = 15;
            ctx.shadowColor = `hsl(${this.hue}, 100%, 50%)`;
            ctx.strokeStyle = `hsl(${this.hue}, 100%, 60%)`;
            ctx.fillStyle = `hsla(${this.hue}, 100%, 30%, 0.15)`;
            ctx.lineWidth = 3;

            ctx.beginPath();
            if (this.isTop) {
                // Top pillar tapering down
                ctx.moveTo(this.x, 0);
                ctx.lineTo(this.x + this.width, 0);
                ctx.lineTo(this.x + this.width * 0.8, this.height);
                ctx.lineTo(this.x + this.width * 0.2, this.height);
            } else {
                // Bottom pillar tapering up
                ctx.moveTo(this.x + this.width * 0.2, this.y);
                ctx.lineTo(this.x + this.width * 0.8, this.y);
                ctx.lineTo(this.x + this.width, this.y + this.height);
                ctx.lineTo(this.x, this.y + this.height);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Detail Lines inside
            ctx.strokeStyle = `hsla(${this.hue}, 100%, 70%, 0.3)`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            for(let i = 20; i < this.height; i += 30) {
                const py = this.isTop ? i : this.y + i;
                ctx.moveTo(this.x, py);
                ctx.lineTo(this.x + this.width, py);
            }
            ctx.stroke();
        } else {
            // Laser Gate - top and bottom emitters
            ctx.fillStyle = '#333';
            ctx.strokeStyle = '#bd00ff';
            ctx.shadowBlur = 5;
            ctx.shadowColor = '#bd00ff';
            ctx.lineWidth = 2;

            // Emitter top
            ctx.fillRect(this.x + 15, this.y - 25, this.width - 30, 25);
            ctx.strokeRect(this.x + 15, this.y - 25, this.width - 30, 25);
            // Emitter bottom
            ctx.fillRect(this.x + 15, this.y + this.height, this.width - 30, 25);
            ctx.strokeRect(this.x + 15, this.y + this.height, this.width - 30, 25);

            // The Laser Beam
            const intensity = Math.sin(tick * 0.2) * 0.3 + 0.7;
            ctx.shadowBlur = 20 * intensity;
            ctx.shadowColor = '#bd00ff';
            ctx.strokeStyle = `rgba(189, 0, 255, ${intensity})`;
            ctx.lineWidth = 4 + Math.sin(tick * 0.5) * 2;

            ctx.beginPath();
            ctx.moveTo(this.x + this.width / 2, this.y);
            ctx.lineTo(this.x + this.width / 2, this.y + this.height);
            ctx.stroke();

            // Core hot beam
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(this.x + this.width / 2, this.y);
            ctx.lineTo(this.x + this.width / 2, this.y + this.height);
            ctx.stroke();
        }

        ctx.restore();
    }

    collidesWith(playerBounds) {
        if (this.type === 'pillar') {
            return (
                playerBounds.x < this.x + this.width &&
                playerBounds.x + playerBounds.width > this.x &&
                playerBounds.y < this.y + this.height &&
                playerBounds.y + playerBounds.height > this.y
            );
        } else {
            // Laser gate collision with the central beam
            const beamX = this.x + this.width / 2;
            const inX = playerBounds.x < beamX + 5 && playerBounds.x + playerBounds.width > beamX - 5;
            const inY = playerBounds.y < this.y + this.height && playerBounds.y + playerBounds.height > this.y;
            return inX && inY;
        }
    }
}

class Collectible {
    constructor(x, y, type = 'orb') {
        this.x = x;
        this.y = y;
        this.type = type; // 'orb', 'shield'
        this.size = type === 'orb' ? 12 : 15;
        this.active = true;
        this.floatOffset = Math.random() * Math.PI * 2;
    }

    update(dt, speed, tick) {
        this.x -= speed * dt;
        this.currentY = this.y + Math.sin(tick * 0.1 + this.floatOffset) * 15;
        
        if (this.x + this.size < -50) {
            this.active = false;
        }
    }

    draw(ctx) {
        ctx.save();
        const cy = this.currentY || this.y;

        if (this.type === 'orb') {
            ctx.shadowBlur = 15;
            ctx.shadowColor = '#ffe600';
            ctx.fillStyle = '#ffe600';
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;

            ctx.beginPath();
            ctx.arc(this.x, cy, this.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            
            // Inner ring
            ctx.beginPath();
            ctx.arc(this.x, cy, this.size * 0.5, 0, Math.PI * 2);
            ctx.stroke();
        } else if (this.type === 'shield') {
            ctx.shadowBlur = 20;
            ctx.shadowColor = '#00f3ff';
            ctx.fillStyle = 'rgba(0, 243, 255, 0.2)';
            ctx.strokeStyle = '#00f3ff';
            ctx.lineWidth = 2;

            // Draw hexagon shield icon
            ctx.beginPath();
            for(let i = 0; i < 6; i++) {
                const angle = (Math.PI / 3) * i;
                const px = this.x + Math.cos(angle) * this.size;
                const py = cy + Math.sin(angle) * this.size;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Small internal icon (cross or S)
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 12px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('S', this.x, cy);
        }

        ctx.restore();
    }

    collidesWith(playerBounds) {
        const cy = this.currentY || this.y;
        // Simple circular to AABB approximation
        const closestX = Math.max(playerBounds.x, Math.min(this.x, playerBounds.x + playerBounds.width));
        const closestY = Math.max(playerBounds.y, Math.min(cy, playerBounds.y + playerBounds.height));
        
        const dx = this.x - closestX;
        const dy = cy - closestY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        return distance < this.size + 5;
    }
}

// --- MAIN GAME ENGINE ---
class GameEngine {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.container = document.getElementById('gameContainer');
        
        this.particles = new ParticleSystem();
        this.player = null;
        
        // Game States: 'MENU', 'PLAYING', 'PAUSED', 'GAMEOVER'
        this.state = 'MENU';
        
        // Settings & Variables
        this.baseSpeed = 250;
        this.gameSpeed = this.baseSpeed;
        this.difficulty = 1;
        this.tick = 0;
        
        this.score = 0;
        this.displayScore = 0;
        this.distance = 0;
        this.multiplier = 1.0;
        this.highScore = parseInt(localStorage.getItem('neon_highscore') || '0');

        this.obstacles = [];
        this.collectibles = [];
        this.parallaxLayers = [];

        this.keys = {};
        this.isPointerDown = false;
        
        this.lastTime = 0;
        this.screenShake = 0;
        
        this.spawnTimer = 0;
        this.collectibleTimer = 0;



        // UI Bindings
        this.ui = {
            score: document.getElementById('scoreDisplay'),
            multiplier: document.getElementById('multiplierDisplay'),
            shieldIndicator: document.getElementById('shieldIndicator'),
            shieldBar: document.getElementById('shieldBar'),

            distance: document.getElementById('distanceDisplay'),
            startOverlay: document.getElementById('startOverlay'),
            gameOverOverlay: document.getElementById('gameOverOverlay'),
            pauseOverlay: document.getElementById('pauseOverlay'),
            splashOverlay: document.getElementById('splashOverlay'),
            splashLoadingBar: document.getElementById('splashLoadingBar'),
            finalScore: document.getElementById('finalScore'),
            finalDistance: document.getElementById('finalDistance'),
            bestScore: document.getElementById('menuBestScore'),
            newBestBadge: document.getElementById('newBestBadge'),
            toast: document.getElementById('toastMessage'),
            audioToggle: document.getElementById('audioToggle')
        };

        this.resize();
        this.setupInput();
        this.setupStars();
        this.setupUI();
        
        // Load initial Best Score
        this.ui.bestScore.textContent = this.highScore.toLocaleString();

        // Start with Splash Screen
        this.initSplash();

        // Start Game Loop
        requestAnimationFrame((time) => this.loop(time));
    }

    initSplash(callback) {
        this.changeState('SPLASH');
        let progress = 0;
        this.ui.splashLoadingBar.style.width = '0%';
        const interval = setInterval(() => {
            progress += 2;
            this.ui.splashLoadingBar.style.width = `${progress}%`;
            if (progress >= 100) {
                clearInterval(interval);
                setTimeout(() => {
                    if (callback) {
                        callback();
                    } else {
                        this.changeState('MENU');
                    }
                }, 600);
            }
        }, 20);
    }

    resize() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
        
        // Update parallax layer dimensions
        if (this.parallaxLayers.length > 0) {
            this.setupStars();
        }
    }

    setupInput() {
        // Keyboard
        window.addEventListener('keydown', (e) => {
            this.keys[e.code] = true;
            


            if (e.code === 'Escape' || e.code === 'KeyP') {
                this.togglePause();
            }
            if (e.code === 'Space' && this.state === 'PLAYING') {
                e.preventDefault(); // Prevent page scrolling
            }
        });
        
        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
        });

        // Mouse / Touch
        this.canvas.addEventListener('mousedown', (e) => {
            this.isPointerDown = true;
            audio.init(); // Resume/Start context on interaction
        });
        this.canvas.addEventListener('mouseup', () => {
            this.isPointerDown = false;
        });
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.isPointerDown = true;
            audio.init();
        }, { passive: false });
        this.canvas.addEventListener('touchend', () => {
            this.isPointerDown = false;
        });

        // Window Resize
        window.addEventListener('resize', () => this.resize());
    }

    setupUI() {
        document.getElementById('startBtn').addEventListener('click', () => {
            audio.init();
            this.startGame();
        });
        document.getElementById('restartBtn').addEventListener('click', () => {
            this.startGame();
        });
        document.getElementById('resumeBtn').addEventListener('click', () => {
            this.togglePause();
        });
        document.getElementById('backToMenuBtn').addEventListener('click', () => {
            this.changeState('MENU');
        });
        document.getElementById('pauseQuitBtn').addEventListener('click', () => {
            this.changeState('MENU');
        });
        
        this.ui.audioToggle.addEventListener('click', () => {
            audio.init();
            const active = audio.toggle();
            const icon = this.ui.audioToggle.querySelector('i');
            if (active) {
                icon.className = 'fa-solid fa-volume-high';
                this.ui.audioToggle.classList.remove('muted');
            } else {
                icon.className = 'fa-solid fa-volume-xmark';
                this.ui.audioToggle.classList.add('muted');
            }
        });
    }

    setupStars() {
        this.parallaxLayers = [
            { speed: 0.05, stars: [] }, // Far starfield
            { speed: 0.15, stars: [] }, // Mid starfield
            { speed: 0.4, buildings: [] } // Parallax Skyline silhouette
        ];

        // Generate stars
        for (let i = 0; i < 150; i++) {
            this.parallaxLayers[0].stars.push({
                x: Math.random() * this.width,
                y: Math.random() * this.height,
                size: Math.random() * 1.5 + 0.5,
                color: 'rgba(255,255,255,0.4)'
            });
        }
        for (let i = 0; i < 50; i++) {
            this.parallaxLayers[1].stars.push({
                x: Math.random() * this.width,
                y: Math.random() * this.height,
                size: Math.random() * 2.5 + 1,
                color: Math.random() > 0.5 ? 'rgba(0,243,255,0.6)' : 'rgba(255,0,127,0.6)'
            });
        }

        // Generate Skyline (geometric rectangles)
        let curX = 0;
        while (curX < this.width * 1.5) {
            const w = 60 + Math.random() * 120;
            const h = 100 + Math.random() * (this.height * 0.3);
            this.parallaxLayers[2].buildings.push({
                x: curX,
                width: w,
                height: h,
                color: `rgba(15, 12, 35, ${0.2 + Math.random()*0.2})`
            });
            curX += w + (Math.random() * 40 - 20);
        }
    }

    showToast(msg, duration = 2000) {
        this.ui.toast.textContent = msg;
        this.ui.toast.classList.add('active');
        clearTimeout(this.toastTimeout);
        this.toastTimeout = setTimeout(() => {
            this.ui.toast.classList.remove('active');
        }, duration);
    }

    startGame() {
        this.player = new Player(this.width * 0.15, this.height / 2);
        this.obstacles = [];
        this.collectibles = [];
        this.particles.particles = [];
        
        this.score = 0;
        this.displayScore = 0;
        this.distance = 0;
        this.multiplier = 1.0;
        this.gameSpeed = this.baseSpeed;
        this.difficulty = 1;
        
        this.spawnTimer = 1; // Spawn first hurdle soon
        this.collectibleTimer = 2;
        this.screenShake = 0;



        this.ui.shieldBar.style.width = '0%';
        this.ui.shieldIndicator.querySelector('i').className = 'fa-solid fa-shield-halved icon-inactive';
        
        // Show Splash again on restart as requested
        this.initSplash(() => {
            this.changeState('PLAYING');
            this.showToast("SYSTEMS REBOOTED. ENGAGING THRUSTERS.");
        });
    }



    togglePause() {
        if (this.state === 'PLAYING') {
            this.changeState('PAUSED');
            if (this.player) this.player.stopSound();
        } else if (this.state === 'PAUSED') {
            this.changeState('PLAYING');
        }
    }

    triggerGameOver() {
        this.changeState('GAMEOVER');
        if (this.player) {
            this.player.stopSound();
            this.particles.createExplosion(
                this.player.x + this.player.width/2,
                this.player.y + this.player.height/2,
                '#ff007f',
                60
            );
            audio.playExplosion();
            this.screenShake = 30;
        }

        // Display Results
        this.ui.finalScore.textContent = Math.floor(this.score).toLocaleString();
        this.ui.finalDistance.textContent = Math.floor(this.distance) + 'm';

        // Check High Score
        if (this.score > this.highScore) {
            this.highScore = Math.floor(this.score);
            localStorage.setItem('neon_highscore', this.highScore);
            this.ui.newBestBadge.classList.remove('hidden');
            this.ui.bestScore.textContent = this.highScore.toLocaleString();
        } else {
            this.ui.newBestBadge.classList.add('hidden');
        }
    }

    changeState(newState) {
        this.state = newState;
        
        // Hide all overlays
        this.ui.startOverlay.classList.remove('active');
        this.ui.gameOverOverlay.classList.remove('active');
        this.ui.pauseOverlay.classList.remove('active');
        this.ui.splashOverlay.classList.remove('active');
        
        if (newState === 'MENU') {
            this.ui.startOverlay.classList.add('active');
            if (this.player) this.player.stopSound();
            this.ui.bestScore.textContent = this.highScore.toLocaleString();
        } else if (newState === 'GAMEOVER') {
            this.ui.gameOverOverlay.classList.add('active');
        } else if (newState === 'PAUSED') {
            this.ui.pauseOverlay.classList.add('active');
        } else if (newState === 'SPLASH') {
            this.ui.splashOverlay.classList.add('active');
        }
    }

    // --- GAME UPDATE & RENDER LOOP ---
    loop(time) {
        const dt = Math.min((time - this.lastTime) / 1000, 0.1); // Cap to 100ms steps
        this.lastTime = time;

        this.update(dt);
        this.draw();

        requestAnimationFrame((time) => this.loop(time));
    }

    update(dt) {
        this.tick++;

        // Background logic runs always
        this.updateParallax(dt);

        if (this.state === 'PLAYING') {
            // Handle User Thrust Inputs
            const isThrust = this.keys['Space'] || this.keys['ArrowUp'] || this.keys['KeyW'] || this.isPointerDown;
            
            this.player.update(dt, isThrust, this.height);

            // Spawn Thruster Particles
            if (this.player.isThrusting) {
                this.particles.createJetTrail(this.player.x, this.player.y + this.player.height/2, this.gameSpeed);
            } else if (Math.random() > 0.5) {
                // Minimal trail
                this.particles.add(new Particle(
                    this.player.x, this.player.y + this.player.height/2,
                    'rgba(0, 243, 255, 0.3)',
                    -this.gameSpeed - 50,
                    (Math.random()*10 - 5),
                    1.5,
                    0.2,
                    'jet'
                ));
            }

            // Difficulty Scaling over time
            this.difficulty += dt * 0.02; // scale difficulty
            
            this.gameSpeed = this.baseSpeed + (this.difficulty - 1) * 45;
            
            // Distance & Score Tracking
            this.distance += (this.gameSpeed * dt) * 0.1; // visual scale
            this.score += (this.gameSpeed * dt) * 0.05 * this.multiplier;
            
            // Smooth scoreboard interpolation
            this.displayScore += (this.score - this.displayScore) * 5 * dt;

            // Spawner Timers
            this.spawnTimer -= dt;
            if (this.spawnTimer <= 0) {
                this.obstacles.push(new Obstacle(this.width + 50, this.height, this.gameSpeed, this.difficulty));
                // Space obstacles closer as speed increases
                this.spawnTimer = Math.max(1.2, 2.8 - (this.difficulty * 0.15)) + Math.random() * 1.5;
            }

            this.collectibleTimer -= dt;
            if (this.collectibleTimer <= 0) {
                // 20% chance of shield if no shield, otherwise energy orb
                const type = (Math.random() > 0.8 && this.player.shield < 50) ? 'shield' : 'orb';
                const cy = 100 + Math.random() * (this.height - 200);
                this.collectibles.push(new Collectible(this.width + 50, cy, type));
                this.collectibleTimer = 1.5 + Math.random() * 3;
            }

            // Update Entities
            this.obstacles.forEach(obs => obs.update(dt, this.gameSpeed));
            this.collectibles.forEach(col => col.update(dt, this.gameSpeed, this.tick));

            // Collision Detection
            const pBounds = this.player.getBounds();

            // 1. Obstacle Collision
            for (let i = 0; i < this.obstacles.length; i++) {
                const obs = this.obstacles[i];
                if (obs.active && obs.collidesWith(pBounds)) {
                    if (this.player.shieldActive) {
                        // Shield absorbs damage
                        this.player.shield = 0;
                        this.player.damageTime = Date.now();
                        this.screenShake = 12;
                        obs.active = false;
                        audio.playExplosion(); // Dampened noise ideally, using explosion for now
                        this.particles.createExplosion(obs.x, this.player.y, '#00f3ff', 25);
                        this.showToast("SHIELD DEPLETED!");
                        this.multiplier = 1.0; // Reset multiplier on impact
                    } else {
                        this.triggerGameOver();
                        break;
                    }
                }
            }

            // 2. Collectibles Collision
            for (let i = 0; i < this.collectibles.length; i++) {
                const col = this.collectibles[i];
                if (col.active && col.collidesWith(pBounds)) {
                    col.active = false;
                    
                    if (col.type === 'orb') {
                        audio.playCollect();
                        this.score += 500 * this.multiplier;
                        
                        this.multiplier += 0.1;
                        if (this.multiplier > 4.0) this.multiplier = 4.0; // Cap
                        
                        this.particles.createExplosion(col.x, col.currentY, '#ffe600', 15);
                    } else if (col.type === 'shield') {
                        audio.playShieldUp();
                        this.player.shield = 100;
                        this.particles.createExplosion(col.x, col.currentY, '#00f3ff', 20);
                        this.showToast("DEFENSIVE SYSTEMS ENGAGED", 2500);
                    }
                }
            }

            // Clean up inactive
            this.obstacles = this.obstacles.filter(o => o.active);
            this.collectibles = this.collectibles.filter(c => c.active);

            // Update HUD Displays
            this.updateHUD();
        }

        // Particle system updates in all active states
        this.particles.update(dt);

        // Handle Screen Shake Decay
        if (this.screenShake > 0) {
            this.screenShake *= 0.9;
            if (this.screenShake < 0.5) this.screenShake = 0;
        }
    }

    updateParallax(dt) {
        const moveSpeed = (this.state === 'PLAYING' ? this.gameSpeed : this.baseSpeed * 0.2) * dt;

        // Move far stars
        this.parallaxLayers[0].stars.forEach(star => {
            star.x -= moveSpeed * this.parallaxLayers[0].speed;
            if (star.x < 0) star.x = this.width;
        });

        // Move mid stars
        this.parallaxLayers[1].stars.forEach(star => {
            star.x -= moveSpeed * this.parallaxLayers[1].speed;
            if (star.x < 0) star.x = this.width;
        });

        // Move skyline buildings
        const bgLayer = this.parallaxLayers[2];
        bgLayer.buildings.forEach(b => {
            b.x -= moveSpeed * bgLayer.speed;
        });

        // Manage infinite generation of background skyline buildings
        bgLayer.buildings = bgLayer.buildings.filter(b => b.x + b.width > -100);
        
        // Check if we need to append a new building at the right edge
        let rightmostX = 0;
        bgLayer.buildings.forEach(b => {
            if (b.x + b.width > rightmostX) rightmostX = b.x + b.width;
        });

        if (rightmostX < this.width * 1.5) {
            const w = 60 + Math.random() * 120;
            const h = 100 + Math.random() * (this.height * 0.3);
            bgLayer.buildings.push({
                x: rightmostX + (Math.random() * 40 - 20),
                width: w,
                height: h,
                color: `rgba(15, 12, 35, ${0.2 + Math.random()*0.2})`
            });
        }
    }

    updateHUD() {
        // Standard numeric formatter
        this.ui.score.textContent = Math.floor(this.displayScore).toString().padStart(5, '0');
        this.ui.multiplier.textContent = this.multiplier.toFixed(1) + 'x';
        this.ui.distance.textContent = Math.floor(this.distance) + 'm';
        
        // Shield HUD styling
        this.ui.shieldBar.style.width = `${this.player.shield}%`;
        const icon = this.ui.shieldIndicator.querySelector('i');
        if (this.player.shield > 0) {
            icon.className = 'fa-solid fa-shield-halved active';
        } else {
            icon.className = 'fa-solid fa-shield-halved icon-inactive';
        }


    }

    draw() {
        // Clear Canvas
        this.ctx.clearRect(0, 0, this.width, this.height);

        this.ctx.save();
        
        // Apply Screen Shake
        if (this.screenShake > 0) {
            const dx = (Math.random() - 0.5) * this.screenShake;
            const dy = (Math.random() - 0.5) * this.screenShake;
            this.ctx.translate(dx, dy);
        }

        // 1. Draw Background Layers
        // Far Star Layer
        this.parallaxLayers[0].stars.forEach(star => {
            this.ctx.fillStyle = star.color;
            this.ctx.fillRect(star.x, star.y, star.size, star.size);
        });

        // Mid Star Layer
        this.parallaxLayers[1].stars.forEach(star => {
            this.ctx.fillStyle = star.color;
            this.ctx.beginPath();
            this.ctx.arc(star.x, star.y, star.size, 0, Math.PI*2);
            this.ctx.fill();
        });

        // City Skyline Layer
        this.parallaxLayers[2].buildings.forEach(b => {
            this.ctx.fillStyle = b.color;
            this.ctx.strokeStyle = 'rgba(255, 0, 127, 0.05)'; // faint glow top
            this.ctx.lineWidth = 1;
            
            this.ctx.fillRect(b.x, this.height - b.height, b.width, b.height);
            this.ctx.beginPath();
            this.ctx.moveTo(b.x, this.height - b.height);
            this.ctx.lineTo(b.x + b.width, this.height - b.height);
            this.ctx.stroke();
        });

        // 2. Draw Game Entities if not in start menu
        if (this.state !== 'MENU' && this.player) {
            this.obstacles.forEach(obs => obs.draw(this.ctx, this.tick));
            this.collectibles.forEach(col => col.draw(this.ctx));
            
            if (this.state !== 'GAMEOVER') {
                this.player.draw(this.ctx, this.tick);
            }
        }

        // 3. Draw Particle Overlay
        this.particles.draw(this.ctx);

        this.ctx.restore();
    }
}

// Initialize game engine on boot
window.addEventListener('DOMContentLoaded', () => {
    window.engine = new GameEngine();
});
