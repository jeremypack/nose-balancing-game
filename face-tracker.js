class FaceTracker {
    constructor() {
        this.noseTip = null;
        this.videoElement = null;
        this.faceMesh = null;
        this.camera = null;
        this.isInitialized = false;
        this.canvasWidth = 0;
        this.canvasHeight = 0;
        this.onNoseUpdate = null;
    }

    async initialize(videoElement, canvasWidth, canvasHeight) {
        this.videoElement = videoElement;
        this.canvasWidth = canvasWidth;
        this.canvasHeight = canvasHeight;

        try {
            // Initialize MediaPipe Face Mesh
            this.faceMesh = new FaceMesh({
                locateFile: (file) => {
                    return `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`;
                }
            });

            this.faceMesh.setOptions({
                maxNumFaces: 1,
                refineLandmarks: true,
                minDetectionConfidence: 0.5,
                minTrackingConfidence: 0.5
            });

            this.faceMesh.onResults((results) => this.onResults(results));

            // Start camera
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 640 },
                    height: { ideal: 480 }
                }
            });

            this.videoElement.srcObject = stream;
            
            // Wait for video to be ready
            await new Promise((resolve) => {
                this.videoElement.onloadedmetadata = () => {
                    resolve();
                };
            });

            // Initialize camera utils
            this.camera = new Camera(this.videoElement, {
                onFrame: async () => {
                    await this.faceMesh.send({ image: this.videoElement });
                },
                width: 640,
                height: 480
            });

            await this.camera.start();
            this.isInitialized = true;
            
            return true;
        } catch (error) {
            console.error('Error initializing face tracker:', error);
            return false;
        }
    }

    onResults(results) {
        if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
            const landmarks = results.multiFaceLandmarks[0];
            
            // Nose tip is landmark index 1
            const noseTipLandmark = landmarks[1];
            
            // Convert normalized coordinates to canvas coordinates
            // Flip X coordinate to mirror the video
            const x = (1 - noseTipLandmark.x) * this.canvasWidth;
            const y = noseTipLandmark.y * this.canvasHeight;
            
            this.noseTip = { x, y };
            
            // Call callback if set
            if (this.onNoseUpdate) {
                this.onNoseUpdate(this.noseTip);
            }
        } else {
            this.noseTip = null;
            if (this.onNoseUpdate) {
                this.onNoseUpdate(null);
            }
        }
    }

    getNosePosition() {
        return this.noseTip;
    }

    setNoseUpdateCallback(callback) {
        this.onNoseUpdate = callback;
    }

    stop() {
        if (this.camera) {
            this.camera.stop();
        }
        if (this.videoElement && this.videoElement.srcObject) {
            const tracks = this.videoElement.srcObject.getTracks();
            tracks.forEach(track => track.stop());
        }
    }
}

