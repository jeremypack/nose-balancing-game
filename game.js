class Game {
    constructor() {
        // Canvas setup
        this.canvas = document.getElementById('game-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.resizeCanvas();
        
        // Face tracker
        this.faceTracker = new FaceTracker();
        this.cameraInitialized = false;
        
        // Load sea lion image
        this.sealionImage = new Image();
        this.sealionImage.src = 'assets/image/sealion.png';
        this.sealionImageLoaded = false;
        this.sealionImage.onload = () => {
            this.sealionImageLoaded = true;
        };
        
        // Load game over sound
        this.gameOverAudio = new Audio('assets/sfx/gameover.m4a');
        
        // Game state
        this.state = 'start'; // 'start', 'playing', 'gameover'
        this.score = 0;
        this.highScore = parseInt(localStorage.getItem('noseBalanceHighScore')) || 0;
        this.startTime = 0;
        this.elapsedTime = 0;
        
        // Ball properties
        this.ball = {
            x: this.canvas.width / 2,
            y: 100,
            radius: 40,
            vx: 0,
            vy: 0,
            rotation: 0,  // For visual rotation
            gravity: 0.25,  // Realistic gravity - ball should want to fall!
            friction: 0.99,  // High friction - ball slides naturally on platform
            bounceDamping: 0.3,  // Much less bounce to prevent ball from bouncing off
            dangerLevel: 0,  // 0-1 scale for visual feedback
            wasInDanger: false,  // Track if ball was in danger for clutch save bonus
            consecutiveSaves: 0  // Track consecutive clutch saves
        };
        
        // Nose tracking
        this.nosePos = null;
        this.prevNosePos = null;
        this.noseVelocity = { x: 0, y: 0 };
        
        // Difficulty
        this.difficulty = 1;
        this.maxDifficulty = 3;
        
        // Environmental effects (gentle wind)
        this.windForce = { x: 0, y: 0 };
        this.windChangeTimer = 0;
        this.windChangeInterval = 180; // Change wind every 3 seconds (60fps * 3)
        
        // Particle system for visual feedback
        this.particles = [];
        
        // Combo system
        this.comboMultiplier = 1;
        this.lastComboTime = 0;
        
        // Audio context for sea lion sounds
        this.audioContext = null;
        this.lastSealSoundTime = 0;
        this.sealSoundInterval = 3000; // Play sound every 3 seconds while balancing
        
        // UI elements
        this.startScreen = document.getElementById('start-screen');
        this.gameOverScreen = document.getElementById('game-over-screen');
        this.hud = document.getElementById('hud');
        this.loading = document.getElementById('loading');
        
        // Bind event listeners
        document.getElementById('start-btn').addEventListener('click', () => this.startGame());
        document.getElementById('restart-btn').addEventListener('click', () => this.restartGame());
        
        // Update high score display
        document.getElementById('high-score').textContent = this.highScore;
        document.getElementById('high-score-display').textContent = this.highScore;
        
        // Start animation loop
        this.animate();
        
        window.addEventListener('resize', () => this.resizeCanvas());
    }
    
    resizeCanvas() {
        const container = document.getElementById('game-container');
        this.canvas.width = container.clientWidth;
        this.canvas.height = container.clientHeight;
    }
    
    async startGame() {
        this.loading.classList.remove('hidden');
        this.startScreen.classList.add('hidden');
        
        // Initialize face tracker only once
        if (!this.cameraInitialized) {
            const videoElement = document.getElementById('webcam');
            const success = await this.faceTracker.initialize(
                videoElement,
                this.canvas.width,
                this.canvas.height
            );
            
            this.loading.classList.add('hidden');
            
            if (!success) {
                alert('Could not access camera. Please allow camera access and try again.');
                this.startScreen.classList.remove('hidden');
                return;
            }
            
            this.cameraInitialized = true;
        } else {
            this.loading.classList.add('hidden');
        }
        
        // Initialize audio context
        if (!this.audioContext) {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }
        
        // Reset game state
        this.state = 'playing';
        this.score = 0;
        this.startTime = Date.now();
        this.difficulty = 1;
        this.lastSealSoundTime = Date.now();
        
        // Reset ball
        this.ball.x = this.canvas.width / 2;
        this.ball.y = 100;
        this.ball.vx = 0;
        this.ball.vy = 0;
        this.ball.rotation = 0;
        this.ball.dangerLevel = 0;
        this.ball.wasInDanger = false;
        this.ball.consecutiveSaves = 0;
        
        // Reset environmental effects
        this.windForce = { x: 0, y: 0 };
        this.windChangeTimer = 0;
        this.particles = [];
        this.comboMultiplier = 1;
        
        // Show HUD
        this.hud.classList.remove('hidden');
        
        // Set up nose tracking callback
        this.faceTracker.setNoseUpdateCallback((nosePos) => {
            this.prevNosePos = this.nosePos;
            this.nosePos = nosePos;
            
            // Calculate nose velocity
            if (this.prevNosePos && this.nosePos) {
                this.noseVelocity.x = this.nosePos.x - this.prevNosePos.x;
                this.noseVelocity.y = this.nosePos.y - this.prevNosePos.y;
            }
        });
    }
    
    restartGame() {
        this.gameOverScreen.classList.add('hidden');
        this.startGame();
    }
    
    updatePhysics() {
        if (this.state !== 'playing') return;
        
        // Update difficulty based on time
        const timeElapsed = (Date.now() - this.startTime) / 1000;
        this.difficulty = Math.min(1 + timeElapsed / 30, this.maxDifficulty);
        
        // Update wind force (very gentle environmental effect)
        this.windChangeTimer++;
        if (this.windChangeTimer >= this.windChangeInterval) {
            // Gradually change wind direction and strength
            const windStrength = 0.02 + (this.difficulty - 1) * 0.01; // Subtle, increases with difficulty
            this.windForce.x = (Math.random() - 0.5) * windStrength;
            this.windChangeTimer = 0;
        }
        
        // Apply gravity
        this.ball.vy += this.ball.gravity;
        
        // Apply wind force (gentle)
        this.ball.vx += this.windForce.x;
        
        // Check if ball is near nose
        let isBalancing = false;
        if (this.nosePos) {
            const dx = this.ball.x - this.nosePos.x;
            const dy = this.ball.y - this.nosePos.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            // Contact zone - only affects physics when actually touching
            const contactZone = this.ball.radius + 10;
            
            // If ball is touching nose, apply balancing physics
            if (distance < contactZone) {
                isBalancing = true;
                
                // REALISTIC BALANCING: Ball should WANT to fall off!
                // Only apply gentle dampening when in contact, not sticky forces
                
                // Light dampening only - let the ball keep momentum
                const baseDampening = 0.985; // Very light dampening
                const difficultyDampening = baseDampening - (this.difficulty - 1) * 0.005; // Gets slightly harder
                this.ball.vy *= difficultyDampening;
                
                // Apply platform tilt physics - ball naturally rolls away from high side
                // If ball is to the right of nose (dx > 0), it should roll right (away)
                const tiltForce = 0.15 * this.difficulty;  // Stronger tilt for realistic roll-off
                this.ball.vx += dx * tiltForce * 0.01;  // Ball rolls AWAY from center (unstable equilibrium)
                
                // Transfer nose movement to ball - RELATIVE MOTION
                // When head moves LEFT, ball appears to move RIGHT (relative to platform)
                // Like a ball on a moving tray - when you move tray left, ball slides right
                const movementTransfer = 0.08 * this.difficulty;  // Reduced for less sticky feel
                this.ball.vx -= this.noseVelocity.x * movementTransfer;  // OPPOSITE direction (relative motion)
                this.ball.vy -= this.noseVelocity.y * movementTransfer * 0.3;  // OPPOSITE direction
                
                // NO magnetic pull - ball should not be attracted to nose!
                // Only provide soft platform support (prevent clipping through)
                
                // Soft platform support - prevents ball from falling through nose
                if (this.ball.y > this.nosePos.y - this.ball.radius * 0.7) {
                    this.ball.y = this.nosePos.y - this.ball.radius * 0.7;
                    // Add slight upward velocity to simulate platform support
                    if (this.ball.vy > 0) {
                        this.ball.vy = -this.ball.vy * 0.4;  // Soft bounce, loses most energy
                    }
                }
                
                // Check if this was a clutch save
                if (this.ball.wasInDanger) {
                    this.clutchSave();
                    this.ball.wasInDanger = false;
                }
                
                // Increment score while balancing with combo multiplier
                const baseScore = 1;
                this.score += Math.floor(baseScore * this.comboMultiplier);
                this.lastComboTime = Date.now();
                
                // Play seal sound periodically
                if (Date.now() - this.lastSealSoundTime > this.sealSoundInterval) {
                    this.playSealSound();
                    this.lastSealSoundTime = Date.now();
                }
                
                // Reset danger level when successfully balancing
                this.ball.dangerLevel = Math.max(0, this.ball.dangerLevel - 0.05);
            }
        }
        
        // Calculate danger level for visual feedback
        if (!isBalancing) {
            // Ball is not being balanced - increase danger
            const distanceFromCenter = Math.abs(this.ball.x - this.canvas.width / 2);
            const fallSpeed = Math.abs(this.ball.vy);
            
            // Danger increases with horizontal distance and fall speed
            const horizontalDanger = distanceFromCenter / (this.canvas.width / 2);
            const speedDanger = Math.min(fallSpeed / 10, 1);
            this.ball.dangerLevel = Math.min((horizontalDanger + speedDanger) / 2, 1);
            
            // Mark as in danger if danger level is high
            if (this.ball.dangerLevel > 0.6) {
                this.ball.wasInDanger = true;
            }
            
            // Reset combo if too long without balancing
            if (Date.now() - this.lastComboTime > 2000) {
                this.comboMultiplier = 1;
            }
        }
        
        // Apply friction
        this.ball.vx *= this.ball.friction;
        this.ball.vy *= this.ball.friction;
        
        // Update rotation based on horizontal velocity (visual effect)
        // Ball moving right -> spins clockwise (negative rotation in standard orientation)
        this.ball.rotation -= this.ball.vx * 0.05;
        
        // Update position
        this.ball.x += this.ball.vx;
        this.ball.y += this.ball.vy;
        
        // Update particles
        this.updateParticles();
        
        // Check boundaries - game over if ball falls off
        if (this.ball.y > this.canvas.height + this.ball.radius) {
            this.gameOver();
        }
        
        // Bounce off walls
        if (this.ball.x - this.ball.radius < 0) {
            this.ball.x = this.ball.radius;
            this.ball.vx *= -this.ball.bounceDamping;
        }
        if (this.ball.x + this.ball.radius > this.canvas.width) {
            this.ball.x = this.canvas.width - this.ball.radius;
            this.ball.vx *= -this.ball.bounceDamping;
        }
        
        // Bounce off top
        if (this.ball.y - this.ball.radius < 0) {
            this.ball.y = this.ball.radius;
            this.ball.vy *= -this.ball.bounceDamping;
        }
    }
    
    clutchSave() {
        // Reward player for dramatic recovery
        this.ball.consecutiveSaves++;
        const bonusScore = 50 * this.ball.consecutiveSaves;
        this.score += bonusScore;
        
        // Increase combo multiplier
        this.comboMultiplier = Math.min(1 + this.ball.consecutiveSaves * 0.5, 3);
        
        // Create celebration particles
        this.createParticles(this.ball.x, this.ball.y, '#FFD700', 15);
        
        // Play special sound
        this.playClutchSound();
    }
    
    createParticles(x, y, color, count) {
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count;
            const speed = 2 + Math.random() * 3;
            this.particles.push({
                x: x,
                y: y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 1.0,
                color: color,
                size: 3 + Math.random() * 3
            });
        }
    }
    
    updateParticles() {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.2; // Gravity on particles
            p.life -= 0.02;
            
            if (p.life <= 0) {
                this.particles.splice(i, 1);
            }
        }
    }
    
    drawBeachBall() {
        const segments = 6;
        const colors = ['#FF6B6B', '#4ECDC4', '#FFE66D', '#95E1D3', '#F38181', '#AA96DA'];
        
        this.ctx.save();
        this.ctx.translate(this.ball.x, this.ball.y);
        
        // Add danger glow effect
        if (this.ball.dangerLevel > 0.3) {
            const glowIntensity = (this.ball.dangerLevel - 0.3) / 0.7; // 0-1 scale
            const glowSize = this.ball.radius + 10 + glowIntensity * 15;
            
            const gradient = this.ctx.createRadialGradient(0, 0, this.ball.radius, 0, 0, glowSize);
            gradient.addColorStop(0, 'rgba(255, 0, 0, 0)');
            gradient.addColorStop(0.7, `rgba(255, 50, 50, ${glowIntensity * 0.3})`);
            gradient.addColorStop(1, 'rgba(255, 0, 0, 0)');
            
            this.ctx.beginPath();
            this.ctx.arc(0, 0, glowSize, 0, Math.PI * 2);
            this.ctx.fillStyle = gradient;
            this.ctx.fill();
            
            // Pulsing effect for high danger
            if (this.ball.dangerLevel > 0.7) {
                const pulse = Math.sin(Date.now() / 100) * 0.1 + 0.9;
                this.ctx.globalAlpha = pulse;
            }
        }
        
        // Apply rotation
        this.ctx.rotate(this.ball.rotation);
        
        // Draw colored segments
        for (let i = 0; i < segments; i++) {
            this.ctx.beginPath();
            this.ctx.arc(0, 0, this.ball.radius, 
                (i * Math.PI * 2) / segments, 
                ((i + 1) * Math.PI * 2) / segments);
            this.ctx.lineTo(0, 0);
            this.ctx.fillStyle = colors[i];
            this.ctx.fill();
        }
        
        // Draw white center circle
        this.ctx.beginPath();
        this.ctx.arc(0, 0, this.ball.radius * 0.3, 0, Math.PI * 2);
        this.ctx.fillStyle = 'white';
        this.ctx.fill();
        
        // Draw outline
        this.ctx.beginPath();
        this.ctx.arc(0, 0, this.ball.radius, 0, Math.PI * 2);
        this.ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
        this.ctx.lineWidth = 3;
        this.ctx.stroke();
        
        this.ctx.restore();
    }
    
    drawParticles() {
        for (const p of this.particles) {
            this.ctx.save();
            this.ctx.globalAlpha = p.life;
            this.ctx.fillStyle = p.color;
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.restore();
        }
    }
    
    drawNoseIndicator() {
        if (!this.nosePos || !this.sealionImageLoaded) return;
        
        this.ctx.save();
        
        // Draw sea lion image - much bigger and positioned so nose is at the balancing point
        const imageSize = 200; // Much bigger sea lion
        // The sea lion's nose is offset to the left and near the top
        const noseOffsetX = imageSize * 0.20; // Nose is 20% from the left (even further left)
        const noseOffsetY = imageSize * 0.00; // Nose is right at the top edge
        
        // Position the image so the nose tip aligns with the tracking point
        const imageX = this.nosePos.x - noseOffsetX;
        const imageY = this.nosePos.y - noseOffsetY;
        
        this.ctx.drawImage(
            this.sealionImage,
            imageX,
            imageY,
            imageSize,
            imageSize
        );
        
        this.ctx.restore();
    }
    
    updateUI() {
        if (this.state !== 'playing') return;
        
        document.getElementById('score').textContent = this.score;
        
        this.elapsedTime = Math.floor((Date.now() - this.startTime) / 1000);
        document.getElementById('timer').textContent = this.elapsedTime;
        
        // Show combo multiplier if active
        const comboDisplay = document.getElementById('combo-display');
        if (this.comboMultiplier > 1) {
            if (!comboDisplay) {
                const hudElement = document.getElementById('hud');
                const comboDiv = document.createElement('div');
                comboDiv.id = 'combo-display';
                comboDiv.className = 'hud-item combo-indicator';
                comboDiv.innerHTML = '<span class="hud-label">Combo:</span> <span id="combo-value"></span>';
                hudElement.appendChild(comboDiv);
            }
            document.getElementById('combo-value').textContent = `${this.comboMultiplier.toFixed(1)}x`;
        } else if (comboDisplay) {
            comboDisplay.remove();
        }
    }
    
    gameOver() {
        this.state = 'gameover';
        this.hud.classList.add('hidden');
        
        // Update high score
        if (this.score > this.highScore) {
            this.highScore = this.score;
            localStorage.setItem('noseBalanceHighScore', this.highScore);
        }
        
        // Show game over screen
        document.getElementById('final-score').textContent = this.score;
        document.getElementById('final-time').textContent = this.elapsedTime;
        document.getElementById('high-score-display').textContent = this.highScore;
        document.getElementById('high-score').textContent = this.highScore;
        this.gameOverScreen.classList.remove('hidden');
        
        // Play game over sound
        this.playGameOverSound();
    }
    
    playSealSound() {
        if (!this.audioContext) return;
        
        // Create a simple "bark" sound using oscillators
        const now = this.audioContext.currentTime;
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        // Seal bark characteristics
        oscillator.frequency.setValueAtTime(200, now);
        oscillator.frequency.exponentialRampToValueAtTime(150, now + 0.1);
        
        gainNode.gain.setValueAtTime(0.3, now);
        gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
        
        oscillator.start(now);
        oscillator.stop(now + 0.2);
    }
    
    playClutchSound() {
        if (!this.audioContext) return;
        
        // Create an exciting "clutch save" sound
        const now = this.audioContext.currentTime;
        
        // First tone (upward sweep)
        const osc1 = this.audioContext.createOscillator();
        const gain1 = this.audioContext.createGain();
        osc1.connect(gain1);
        gain1.connect(this.audioContext.destination);
        
        osc1.frequency.setValueAtTime(300, now);
        osc1.frequency.exponentialRampToValueAtTime(600, now + 0.1);
        gain1.gain.setValueAtTime(0.2, now);
        gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
        
        osc1.start(now);
        osc1.stop(now + 0.15);
        
        // Second tone (celebration)
        const osc2 = this.audioContext.createOscillator();
        const gain2 = this.audioContext.createGain();
        osc2.connect(gain2);
        gain2.connect(this.audioContext.destination);
        
        osc2.frequency.setValueAtTime(600, now + 0.1);
        osc2.frequency.exponentialRampToValueAtTime(800, now + 0.2);
        gain2.gain.setValueAtTime(0.15, now + 0.1);
        gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
        
        osc2.start(now + 0.1);
        osc2.stop(now + 0.25);
    }
    
    playGameOverSound() {
        // Play the game over audio file
        this.gameOverAudio.currentTime = 0; // Reset to start in case it was played before
        this.gameOverAudio.play().catch(err => {
            console.log('Could not play game over sound:', err);
        });
    }
    
    render() {
        // Clear canvas
        this.ctx.fillStyle = '#B6E7F3';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        if (this.state === 'playing') {
            // Draw particles (behind everything)
            this.drawParticles();
            
            // Draw nose indicator
            this.drawNoseIndicator();
            
            // Draw beach ball
            this.drawBeachBall();
            
            // Draw difficulty indicator
            this.ctx.save();
            this.ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
            this.ctx.font = '14px Arial';
            this.ctx.fillText(`Difficulty: ${this.difficulty.toFixed(1)}x`, this.canvas.width - 120, this.canvas.height - 20);
            this.ctx.restore();
            
            // Draw wind indicator (subtle arrow)
            if (Math.abs(this.windForce.x) > 0.01) {
                this.ctx.save();
                this.ctx.fillStyle = 'rgba(100, 100, 100, 0.3)';
                this.ctx.font = '20px Arial';
                const windDir = this.windForce.x > 0 ? '→' : '←';
                this.ctx.fillText(`Wind ${windDir}`, this.canvas.width - 120, this.canvas.height - 45);
                this.ctx.restore();
            }
            
            // Draw clutch save notification
            if (this.ball.consecutiveSaves > 0 && Date.now() - this.lastComboTime < 1000) {
                this.ctx.save();
                this.ctx.fillStyle = '#FFD700';
                this.ctx.strokeStyle = '#FF8C00';
                this.ctx.lineWidth = 2;
                this.ctx.font = 'bold 24px Arial';
                this.ctx.textAlign = 'center';
                
                const text = this.ball.consecutiveSaves === 1 ? 'CLUTCH SAVE!' : `${this.ball.consecutiveSaves}x COMBO!`;
                const fadeIn = Math.min((Date.now() - this.lastComboTime) / 200, 1);
                this.ctx.globalAlpha = fadeIn;
                
                this.ctx.strokeText(text, this.canvas.width / 2, 100);
                this.ctx.fillText(text, this.canvas.width / 2, 100);
                this.ctx.restore();
            }
        }
    }
    
    animate() {
        this.updatePhysics();
        this.updateUI();
        this.render();
        
        requestAnimationFrame(() => this.animate());
    }
}

// Initialize game when page loads
window.addEventListener('load', () => {
    new Game();
});

