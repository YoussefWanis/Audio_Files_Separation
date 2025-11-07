import os

basedir = os.path.abspath(os.path.dirname(__file__))

class Config:
    # File upload settings
    UPLOAD_FOLDER = os.path.join(basedir, 'uploads')
    MUSIC_OUTPUT_FOLDER = os.path.join(basedir, 'music_outputs')
    SPEECH_OUTPUT_FOLDER = os.path.join(basedir, 'speech_outputs')
    ALLOWED_EXTENSIONS = {'wav', 'mp3', 'flac', 'ogg', 'm4a', 'aac'}
    
    # Maximum file size (100MB)
    MAX_CONTENT_LENGTH = 100 * 1024 * 1024
    
    # Virtual environment paths - Windows specific
    MUSIC_VENV_PYTHON = os.path.join(basedir, 'spleetervenv', 'Scripts', 'python.exe')
    SPEECH_VENV_PYTHON = os.path.join(basedir, 'speechreq', 'Scripts', 'python.exe')
    
    # Script paths
    MUSIC_SEPARATION_SCRIPT = os.path.join(basedir, 'music_separation.py')
    SPEECH_SEPARATION_SCRIPT = os.path.join(basedir, 'separate.py')