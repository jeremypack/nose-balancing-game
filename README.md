# 🏖️ Nose Balancing Game 🦭

A fun browser-based game where you balance a beach ball on your nose using your webcam and face tracking!

## Features

- Real-time nose tracking using MediaPipe Face Mesh
- Physics-based beach ball balancing mechanics
- Score system with increasing difficulty
- Sea lion sound effects
- High score tracking (saved locally)
- Responsive design

## How to Play

1. Open `index.html` in a modern web browser (Chrome, Firefox, Edge, or Safari)
2. Allow camera access when prompted
3. Click "Start Game"
4. Move your head to keep the beach ball balanced on your nose
5. The longer you balance, the higher your score!
6. The game gets progressively harder as you play

## Technical Details

### Tech Stack
- **HTML5 Canvas** for game rendering
- **MediaPipe Face Mesh** for real-time face tracking
- **Web Audio API** for sound effects
- **Vanilla JavaScript** - no build process required

### Browser Requirements
- Modern browser with WebRTC support
- Webcam access
- JavaScript enabled

### Files
- `index.html` - Main game page
- `game.js` - Game logic, physics, and rendering
- `face-tracker.js` - MediaPipe integration for nose tracking
- `styles.css` - Game styling
- `README.md` - This file

## Deployment

### Local Testing
Simply open `index.html` in your browser. No server required!

### Deploy to GitHub Pages
1. Create a new GitHub repository
2. Push all files to the repository
3. Go to Settings → Pages
4. Select "Deploy from a branch" and choose your main branch
5. Your game will be available at `https://yourusername.github.io/repository-name/`

### Deploy to Netlify
1. Drag and drop the project folder to [Netlify Drop](https://app.netlify.com/drop)
2. Your game will be instantly deployed with a unique URL

## Game Mechanics

- **Balancing**: Keep your nose under the ball to prevent it from falling
- **Scoring**: Points accumulate continuously while balancing
- **Difficulty**: Increases over time, making the ball more sensitive to movement
- **Physics**: Realistic gravity, velocity, and friction simulation

## Credits

Built with:
- [MediaPipe Face Mesh](https://google.github.io/mediapipe/solutions/face_mesh.html)
- HTML5 Canvas API
- Web Audio API

## License

Free to use and modify for personal and educational purposes.

Enjoy balancing! 🎉

