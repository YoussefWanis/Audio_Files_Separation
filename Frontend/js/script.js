class AudioSeparator {
    constructor() {
        this.backendUrl = 'http://localhost:5000';
        this.currentJobId = null;
        this.maxFileSize = 100 * 1024 * 1024;
        this.audioPlayers = new Map(); // Store all audio players
        this.masterPlayPauseBtn = null;
        this.masterVolumeControl = null;
        this.isPlaying = false;
        this.currentTime = 0;
        this.originalAudioUrl = null;
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.checkBackendHealth();
        this.createMasterControls();
    }

    setupEventListeners() {
        const uploadArea = document.getElementById('uploadArea');
        const fileInput = document.getElementById('fileInput');
        const processBtn = document.getElementById('processBtn');
        const separationType = document.getElementById('separationType');

        // File upload handling
        uploadArea.addEventListener('click', () => fileInput.click());
        uploadArea.addEventListener('dragover', this.handleDragOver.bind(this));
        uploadArea.addEventListener('dragleave', this.handleDragLeave.bind(this));
        uploadArea.addEventListener('drop', this.handleDrop.bind(this));
        
        fileInput.addEventListener('change', this.handleFileSelect.bind(this));

        // Process button
        processBtn.addEventListener('click', this.processAudio.bind(this));

        // Separation type change
        separationType.addEventListener('change', this.toggleStemsVisibility.bind(this));
        
        // Initial setup
        this.toggleStemsVisibility();
    }

    createMasterControls() {
        // Create master controls container
        const resultsSection = document.getElementById('resultsSection');
        const masterControls = document.createElement('div');
        masterControls.className = 'master-controls';
        masterControls.innerHTML = `
            <h3>Master Controls</h3>
            <div class="master-controls-row">
                <button id="masterPlayPause" class="master-play-pause">▶ Play All</button>
                <div class="master-volume-control">
                    <span>Master Volume: </span>
                    <input type="range" id="masterVolume" min="0" max="200" value="100" class="volume-slider">
                    <span id="masterVolumeValue">100%</span>
                </div>
                <div class="time-controls">
                    <span id="currentTime">0:00</span> / <span id="duration">0:00</span>
                </div>
            </div>
            <div class="progress-controls">
                <input type="range" id="masterProgress" min="0" max="100" value="0" class="progress-slider">
            </div>
        `;
        resultsSection.appendChild(masterControls);

        // Setup master control event listeners
        this.masterPlayPauseBtn = document.getElementById('masterPlayPause');
        this.masterVolumeControl = document.getElementById('masterVolume');
        const masterProgress = document.getElementById('masterProgress');
        const masterVolumeValue = document.getElementById('masterVolumeValue');

        this.masterPlayPauseBtn.addEventListener('click', this.toggleMasterPlayback.bind(this));
        
        this.masterVolumeControl.addEventListener('input', (e) => {
            const volume = e.target.value / 100;
            this.setMasterVolume(volume);
            masterVolumeValue.textContent = `${e.target.value}%`;
        });

        masterProgress.addEventListener('input', (e) => {
            this.seekAll(parseFloat(e.target.value));
        });
    }

    handleDragOver(e) {
        e.preventDefault();
        document.getElementById('uploadArea').classList.add('dragover');
    }

    handleDragLeave(e) {
        e.preventDefault();
        document.getElementById('uploadArea').classList.remove('dragover');
    }

    handleDrop(e) {
        e.preventDefault();
        document.getElementById('uploadArea').classList.remove('dragover');
        
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            this.handleFile(files[0]);
        }
    }

    handleFileSelect(e) {
        const file = e.target.files[0];
        if (file) {
            this.handleFile(file);
        }
    }

    handleFile(file) {
        // Validate file
        if (!this.isValidFile(file)) {
            let errorMessage = 'Please select a valid audio file (WAV, MP3, FLAC, OGG, M4A, AAC)';
            
            if (file.size > this.maxFileSize) {
                const fileSizeMB = (file.size / (1024 * 1024)).toFixed(2);
                const maxSizeMB = (this.maxFileSize / (1024 * 1024)).toFixed(0);
                errorMessage = `File too large: ${fileSizeMB}MB. Maximum size is ${maxSizeMB}MB`;
            }
            
            alert(errorMessage);
            return;
        }

        // Create object URL for the original file
        this.originalAudioUrl = URL.createObjectURL(file);

        // Update UI
        const uploadArea = document.getElementById('uploadArea');
        const fileSizeMB = (file.size / (1024 * 1024)).toFixed(2);
        
        uploadArea.innerHTML = `
            <div class="upload-content">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                    <polyline points="14 2 14 8 20 8"></polyline>
                    <path d="M16 13H8"></path>
                    <path d="M16 17H8"></path>
                    <path d="M10 9H8"></path>
                </svg>
                <h3>${file.name}</h3>
                <p>${this.formatFileSize(file.size)} (${fileSizeMB} MB) • Ready to process</p>
            </div>
        `;

        // Enable process button
        document.getElementById('processBtn').disabled = false;
        this.currentFile = file;
    }

    isValidFile(file) {
        const allowedTypes = [
            'audio/wav', 'audio/mp3', 'audio/flac', 'audio/ogg', 
            'audio/m4a', 'audio/aac', 'audio/x-m4a', 'audio/aac'
        ];
        
        // Check file type
        const isTypeValid = allowedTypes.some(type => {
            if (file.type) {
                return file.type.includes(type.replace('audio/', ''));
            }
            // Fallback for file extension
            const extension = file.name.split('.').pop().toLowerCase();
            return ['wav', 'mp3', 'flac', 'ogg', 'm4a', 'aac'].includes(extension);
        });
        
        // Check file size
        const isSizeValid = file.size <= this.maxFileSize;
        
        return isTypeValid && isSizeValid;
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    toggleStemsVisibility() {
        const separationType = document.getElementById('separationType').value;
        const stemsGroup = document.getElementById('stemsGroup');
        
        if (separationType === 'music') {
            stemsGroup.style.display = 'block';
        } else {
            stemsGroup.style.display = 'none';
        }
    }

    async processAudio() {
        if (!this.currentFile) return;

        const separationType = document.getElementById('separationType').value;
        const stems = document.getElementById('stems').value;

        // Show loading section
        this.showLoading();

        try {
            const formData = new FormData();
            formData.append('file', this.currentFile);
            formData.append('type', separationType);
            formData.append('stems', stems);

            const response = await fetch(`${this.backendUrl}/api/separate`, {
                method: 'POST',
                body: formData
            });

            const result = await response.json();

            if (response.ok) {
                this.currentJobId = result.job_id;
                this.showResults(result);
            } else {
                throw new Error(result.error || 'Separation failed');
            }
        } catch (error) {
            this.showError(error.message);
        } finally {
            this.hideLoading();
        }
    }

    showLoading() {
        document.getElementById('loadingSection').style.display = 'block';
        document.getElementById('processBtn').disabled = true;
        
        // Simulate progress animation
        let progress = 0;
        const progressBar = document.getElementById('progressBar');
        const interval = setInterval(() => {
            progress += Math.random() * 10;
            if (progress >= 90) {
                progress = 90; // Cap at 90% until actual completion
            }
            progressBar.style.width = progress + '%';
        }, 500);
        
        this.progressInterval = interval;
    }

    hideLoading() {
        document.getElementById('loadingSection').style.display = 'none';
        if (this.progressInterval) {
            clearInterval(this.progressInterval);
        }
        document.getElementById('progressBar').style.width = '0%';
    }

    showResults(result) {
    const resultsSection = document.getElementById('resultsSection');
    const resultsContainer = document.getElementById('resultsContainer');
    
    resultsContainer.innerHTML = '';
    this.audioPlayers.clear(); // Clear previous players
    
    // Create original audio section (standalone)
    const originalSection = document.createElement('div');
    originalSection.className = 'original-audio-section';
    originalSection.innerHTML = '<h3>Original Audio</h3>';
    
    // Add original audio player (standalone)
    if (this.originalAudioUrl) {
        const originalPlayer = this.createAudioPlayer(
            { 
                name: 'Original Audio', 
                url: this.originalAudioUrl,
                isOriginal: true 
            }, 
            'original'
        );
        originalSection.appendChild(originalPlayer);
    }
    resultsContainer.appendChild(originalSection);
    
    // Create separated tracks section (with master controls)
    const separatedSection = document.createElement('div');
    separatedSection.className = 'separated-tracks-section';
    separatedSection.innerHTML = '<h3>Separated Tracks</h3>';
    
    // Add separated audio players
    result.output_files.forEach((file, index) => {
        const audioPlayer = this.createAudioPlayer(file, index + 1);
        separatedSection.appendChild(audioPlayer);
    });
    
    resultsContainer.appendChild(separatedSection);
    
    resultsSection.style.display = 'block';
    resultsSection.scrollIntoView({ behavior: 'smooth' });

    // Initialize master controls and setup original audio sync
    this.initializeMasterControls();
    this.setupOriginalAudioSync(); // Add this line
}

createAudioPlayer(file, index) {
    const playerDiv = document.createElement('div');
    playerDiv.className = 'audio-player';
    
    const audioUrl = file.isOriginal ? file.url : `${this.backendUrl}${file.url}`;
    const fileName = file.isOriginal ? file.name : file.name.replace(/_/g, ' ').replace('.wav', '');
    const playerId = file.isOriginal ? 'original' : `separated-${index}`;
    
    playerDiv.innerHTML = `
        <h3>${fileName}</h3>
        <div class="audio-controls">
            <audio id="${playerId}" controls>
                <source src="${audioUrl}" type="audio/wav">
                Your browser does not support the audio element.
            </audio>
            <div class="volume-control">
                <span>🔊</span>
                <input type="range" min="0" max="200" value="100" class="volume-slider" data-player="${playerId}">
                <span class="volume-value">100%</span>
            </div>
            ${!file.isOriginal ? `<a href="${audioUrl}" class="download-btn" download="${file.name}">Download</a>` : ''}
        </div>
    `;
    
    // Get audio element and set up event listeners
    const audioElement = playerDiv.querySelector('audio');
    const volumeSlider = playerDiv.querySelector('.volume-slider');
    const volumeValue = playerDiv.querySelector('.volume-value');
    
    // Only store separated tracks in audioPlayers Map for master control
    if (!file.isOriginal) {
        this.audioPlayers.set(playerId, {
            element: audioElement,
            volume: 1.0,
            isPlaying: false
        });
    }
    
    // Set up volume control (0-200% range) for all players
    volumeSlider.addEventListener('input', (e) => {
        const volume = e.target.value / 100; // Convert to 0.0-2.0 range
        audioElement.volume = volume;
        volumeValue.textContent = `${e.target.value}%`;
        
        // Update stored volume for separated tracks
        if (!file.isOriginal) {
            const player = this.audioPlayers.get(playerId);
            if (player) {
                player.volume = volume;
            }
        }
    });
    
    // Set up playback synchronization only for separated tracks
    if (!file.isOriginal) {
        audioElement.addEventListener('play', () => {
            this.syncPlayback(playerId);
        });
        
        audioElement.addEventListener('pause', () => {
            this.syncPlayback(playerId);
        });
        
        audioElement.addEventListener('seeked', () => {
            this.syncSeek(playerId);
        });
    }
    
    // Only use original audio for master progress updates
    if (file.isOriginal) {
        audioElement.addEventListener('timeupdate', () => {
            this.updateMasterProgress(audioElement);
        });
        
        audioElement.addEventListener('seeked', () => {
            this.updateMasterProgress(audioElement);
        });
        
        audioElement.addEventListener('loadedmetadata', () => {
            this.updateDurationDisplay(audioElement);
        });
    }
    
    return playerDiv;
}

    initializeMasterControls() {
        // Set up initial state
        this.isPlaying = false;
        this.currentTime = 0;
        
        // Update master volume to match first audio player
        if (this.audioPlayers.size > 0) {
            const firstPlayer = this.audioPlayers.values().next().value;
            if (firstPlayer) {
                this.masterVolumeControl.value = firstPlayer.volume * 100;
                document.getElementById('masterVolumeValue').textContent = `${this.masterVolumeControl.value}%`;
            }
        }
    }

  toggleMasterPlayback() {
    const originalAudio = document.getElementById('original');
    
    if (this.isPlaying) {
        // Pause original and all separated tracks
        if (originalAudio) {
            originalAudio.pause();
        }
        this.pauseAll();
    } else {
        // Play original and all separated tracks
        if (originalAudio) {
            originalAudio.play().catch(e => {
                console.error('Error playing original audio:', e);
            });
        }
        this.playAll();
    }
}
    playAll() {
        this.audioPlayers.forEach((player, playerId) => {
            // Only play separated tracks (skip original)
            if (playerId !== 'original' && player.element.paused) {
                player.element.play().catch(e => {
                    console.error(`Error playing ${playerId}:`, e);
                });
            }
        });
        this.isPlaying = true;
        this.masterPlayPauseBtn.textContent = '⏸ Pause All';
    }

    pauseAll() {
        this.audioPlayers.forEach((player, playerId) => {
            // Only pause separated tracks (skip original)
            if (playerId !== 'original' && !player.element.paused) {
                player.element.pause();
            }
        });
        this.isPlaying = false;
        this.masterPlayPauseBtn.textContent = '▶ Play All';
    }

    setMasterVolume(volume) {
    // Volume range: 0.0 to 2.0 (0% to 200%)
    this.audioPlayers.forEach((player, playerId) => {
        // Only adjust volume for separated tracks (skip original)
        if (playerId !== 'original') {
            player.element.volume = volume;
            
            // Update individual volume sliders
            const volumeSlider = document.querySelector(`[data-player="${playerId}"]`);
            const volumeValue = volumeSlider?.parentElement.querySelector('.volume-value');
            if (volumeSlider && volumeValue) {
                volumeSlider.value = volume * 100;
                volumeValue.textContent = `${Math.round(volume * 100)}%`;
            }
            
            player.volume = volume;
        }
    });
}
       seekAll(progress) {
    // Progress is 0-100, convert to time
    const originalAudio = document.getElementById('original');
    
    if (originalAudio && originalAudio.duration) {
        const newTime = (progress / 100) * originalAudio.duration;
        
        // Update original audio position
        originalAudio.currentTime = newTime;
        
        // Sync all separated tracks to the same time
        this.audioPlayers.forEach((player, playerId) => {
            if (playerId !== 'original' && player.element.duration) {
                player.element.currentTime = newTime;
            }
        });
    }
    
    this.currentTime = progress;
}

        syncPlayback(triggeredPlayerId) {
        // Skip if this is called for original audio (shouldn't happen but safety check)
        if (triggeredPlayerId === 'original') return;
        
        const triggeredPlayer = this.audioPlayers.get(triggeredPlayerId);
        if (!triggeredPlayer) return;

        if (!triggeredPlayer.element.paused) {
            // If triggered player started playing, play all other separated tracks
            this.audioPlayers.forEach((player, playerId) => {
                if (playerId !== triggeredPlayerId && playerId !== 'original' && player.element.paused) {
                    player.element.play().catch(e => {
                        console.error(`Error syncing playback for ${playerId}:`, e);
                    });
                }
            });
            this.isPlaying = true;
            this.masterPlayPauseBtn.textContent = '⏸ Pause All';
        } else {
            // If triggered player paused, check if all separated tracks are paused
            let allPaused = true;
            this.audioPlayers.forEach((player, playerId) => {
                // Only check separated tracks (skip original)
                if (playerId !== 'original' && !player.element.paused) {
                    allPaused = false;
                }
            });
            
            if (allPaused) {
                this.isPlaying = false;
                this.masterPlayPauseBtn.textContent = '▶ Play All';
            }
        }
    }
    syncSeek(triggeredPlayerId) {
    // Skip if this is called for original audio
    if (triggeredPlayerId === 'original') return;

    const triggeredPlayer = this.audioPlayers.get(triggeredPlayerId);
    if (!triggeredPlayer) return;

    const currentTime = triggeredPlayer.element.currentTime;
    
    // Sync all other separated tracks to the same time (skip original)
    this.audioPlayers.forEach((player, playerId) => {
        if (playerId !== triggeredPlayerId && playerId !== 'original' && Math.abs(player.element.currentTime - currentTime) > 0.1) {
            player.element.currentTime = currentTime;
        }
    });
}

    updateMasterProgress(audioElement) {
        const progress = document.getElementById('masterProgress');
        const currentTimeDisplay = document.getElementById('currentTime');
        
        if (audioElement.duration) {
            const progressPercent = (audioElement.currentTime / audioElement.duration) * 100;
            progress.value = progressPercent;
            
            // Update time display
            currentTimeDisplay.textContent = this.formatTime(audioElement.currentTime);
        }
    }
    // Add this new function to sync separated tracks when original audio is manually seeked
setupOriginalAudioSync() {
    const originalAudio = document.getElementById('original');
    if (originalAudio) {
        originalAudio.addEventListener('seeked', () => {
            // When original audio is seeked manually, sync all separated tracks
            const currentTime = originalAudio.currentTime;
            this.audioPlayers.forEach((player, playerId) => {
                if (playerId !== 'original' && Math.abs(player.element.currentTime - currentTime) > 0.1) {
                    player.element.currentTime = currentTime;
                }
            });
            this.updateMasterProgress(originalAudio);
        });
        
        originalAudio.addEventListener('play', () => {
            // When original audio plays, update master play button state
            this.isPlaying = true;
            this.masterPlayPauseBtn.textContent = '⏸ Pause All';
        });
        
        originalAudio.addEventListener('pause', () => {
            // When original audio pauses, update master play button state
            this.isPlaying = false;
            this.masterPlayPauseBtn.textContent = '▶ Play All';
        });
    }
}

    updateDurationDisplay(audioElement) {
        const durationDisplay = document.getElementById('duration');
        if (audioElement.duration) {
            durationDisplay.textContent = this.formatTime(audioElement.duration);
        }
    }

    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }

    showError(message) {
        alert(`Error: ${message}`);
    }

    async checkBackendHealth() {
        try {
            const response = await fetch(`${this.backendUrl}/api/health`);
            const health = await response.json();
            
            if (health.status !== 'healthy') {
                console.warn('Backend health check failed:', health);
            }
        } catch (error) {
            console.error('Cannot connect to backend:', error);
        }
    }

    // Clean up object URLs when done
    cleanup() {
        if (this.originalAudioUrl) {
            URL.revokeObjectURL(this.originalAudioUrl);
        }
    }
}

// Initialize the application when the page loads
document.addEventListener('DOMContentLoaded', () => {
    window.audioSeparator = new AudioSeparator();
});

// Clean up when page is unloaded
window.addEventListener('beforeunload', () => {
    if (window.audioSeparator) {
        window.audioSeparator.cleanup();
    }
});