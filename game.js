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
            gravity: 0.2,  // Reduced gravity for easier balancing
            friction: 0.97,  // Slightly more friction to slow down faster
            bounceDamping: 0.3  // Much less bounce to prevent ball from bouncing off
        };
        
        // Nose tracking
        this.nosePos = null;
        this.prevNosePos = null;
        this.noseVelocity = { x: 0, y: 0 };
        
        // Difficulty
        this.difficulty = 1;
        this.maxDifficulty = 3;
        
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
        
        // Apply gravity
        this.ball.vy += this.ball.gravity;
        
        // Check if ball is near nose
        if (this.nosePos) {
            const dx = this.ball.x - this.nosePos.x;
            const dy = this.ball.y - this.nosePos.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            // If ball is close to nose, apply balancing physics
            if (distance < this.ball.radius + 15) {  // Ball radius + nose indicator radius
                // Dampen gravity when ball is being balanced
                this.ball.vy *= 0.92;  // Less dampening so ball feels heavier
                
                // Apply gentle tilt-based force (like a real balancing platform)
                // The ball should roll based on the horizontal offset from nose
                const tiltForce = 0.10 * this.difficulty;  // Higher tilt sensitivity for more challenge
                this.ball.vx += dx * tiltForce * 0.01;
                
                // Transfer nose movement to ball - OPPOSITE direction for realistic physics
                // When you move head right, ball should roll left (relative motion)
                const movementTransfer = 0.15 * this.difficulty;  // Moderate movement transfer
                this.ball.vx -= this.noseVelocity.x * movementTransfer;  // Reversed!
                this.ball.vy -= this.noseVelocity.y * movementTransfer * 0.35;  // Reversed!
                
                // Very weak constraint - just a slight pull, not sticky
                const constraintStrength = 0.01;  // Minimal magnetic effect
                this.ball.vx += -dx * constraintStrength;
                this.ball.vy += -dy * constraintStrength * 0.2;
                
                // Keep ball above nose with very soft bounce
                if (this.ball.y > this.nosePos.y - this.ball.radius * 0.8) {
                    this.ball.y = this.nosePos.y - this.ball.radius * 0.8;
                    this.ball.vy = Math.min(this.ball.vy, -0.5);  // Gentle upward push instead of bounce
                }
                
                // Increment score while balancing
                this.score += 1;
                
                // Play seal sound periodically
                if (Date.now() - this.lastSealSoundTime > this.sealSoundInterval) {
                    this.playSealSound();
                    this.lastSealSoundTime = Date.now();
                }
            }
        }
        
        // Apply friction
        this.ball.vx *= this.ball.friction;
        this.ball.vy *= this.ball.friction;
        
        // Update position
        this.ball.x += this.ball.vx;
        this.ball.y += this.ball.vy;
        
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
    
    drawBeachBall() {
        const segments = 6;
        const colors = ['#FF6B6B', '#4ECDC4', '#FFE66D', '#95E1D3', '#F38181', '#AA96DA'];
        
        this.ctx.save();
        this.ctx.translate(this.ball.x, this.ball.y);
        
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

