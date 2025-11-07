import os
import uuid
import subprocess
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from werkzeug.utils import secure_filename
import time
import traceback
from config import Config

app = Flask(__name__)
app.config.from_object(Config)
CORS(app)

# Create directories if they don't exist
os.makedirs(Config.UPLOAD_FOLDER, exist_ok=True)
os.makedirs(Config.MUSIC_OUTPUT_FOLDER, exist_ok=True)
os.makedirs(Config.SPEECH_OUTPUT_FOLDER, exist_ok=True)

def allowed_file(filename):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in Config.ALLOWED_EXTENSIONS

def check_file_size(file):
    """Check if file size is within limits"""
    file.seek(0, os.SEEK_END)
    file_size = file.tell()
    file.seek(0)  # Reset file pointer
    return file_size <= Config.MAX_CONTENT_LENGTH

def run_speech_separation(input_path, output_dir, job_id):
    """Run speech separation using SpeechBrain model"""
    try:
        cmd = [
            Config.SPEECH_VENV_PYTHON,
            Config.SPEECH_SEPARATION_SCRIPT,
            input_path,
            output_dir,
            job_id
        ]
        
        print(f"Running speech separation: {' '.join(cmd)}")
        
        result = subprocess.run(
            cmd, 
            capture_output=True, 
            text=True, 
            timeout=300,  # 5 minute timeout
            cwd=os.path.dirname(Config.SPEECH_SEPARATION_SCRIPT)  # Run from script directory
        )
        
        print(f"Speech separation return code: {result.returncode}")
        print(f"Speech separation stdout: {result.stdout}")
        if result.stderr:
            print(f"Speech separation stderr: {result.stderr}")
        
        return {
            'success': result.returncode == 0,
            'stdout': result.stdout,
            'stderr': result.stderr,
            'returncode': result.returncode
        }
    except subprocess.TimeoutExpired:
        return {'success': False, 'error': 'Process timeout'}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def run_music_separation(input_path, output_dir, job_id, stems=5):
    """Run music separation using Spleeter"""
    try:
        cmd = [
            Config.MUSIC_VENV_PYTHON,
            Config.MUSIC_SEPARATION_SCRIPT,
            input_path,
            '--stems', str(stems),
            '--output-dir', output_dir
        ]
        
        print(f"Running music separation: {' '.join(cmd)}")
        
        result = subprocess.run(
            cmd, 
            capture_output=True, 
            text=True, 
            timeout=600  # 10 minute timeout for music separation
        )
        
        print(f"Music separation return code: {result.returncode}")
        if result.stdout:
            print(f"Music separation stdout: {result.stdout}")
        if result.stderr:
            print(f"Music separation stderr: {result.stderr}")
        
        return {
            'success': result.returncode == 0,
            'stdout': result.stdout,
            'stderr': result.stderr,
            'returncode': result.returncode
        }
    except subprocess.TimeoutExpired:
        return {'success': False, 'error': 'Process timeout'}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@app.route('/api/separate', methods=['POST'])
def separate_audio():
    """Main separation endpoint - handles both music and speech"""
    try:
        # Check if file is present
        if 'file' not in request.files:
            return jsonify({'error': 'No file provided'}), 400
        
        file = request.files['file']
        if file.filename == '':
            return jsonify({'error': 'No file selected'}), 400
        
        # Check file size
        if not check_file_size(file):
            return jsonify({
                'error': f'File too large. Maximum size is {Config.MAX_CONTENT_LENGTH // (1024*1024)}MB'
            }), 413
        
        # Check separation type
        separation_type = request.form.get('type', 'music')
        if separation_type not in ['music', 'speech']:
            return jsonify({'error': 'Invalid separation type. Use "music" or "speech"'}), 400
        
        # For music separation, get stems parameter
        stems = int(request.form.get('stems', 5))
        
        if file and allowed_file(file.filename):
            # Generate unique job ID
            job_id = str(uuid.uuid4())
            original_filename = secure_filename(file.filename)
            file_extension = os.path.splitext(original_filename)[1]
            
            # Save uploaded file
            input_filename = f"{job_id}{file_extension}"
            input_path = os.path.join(Config.UPLOAD_FOLDER, input_filename)
            file.save(input_path)
            
            print(f"Processing {separation_type} separation for {original_filename} (job: {job_id})")
            print(f"File size: {os.path.getsize(input_path) / (1024*1024):.2f}MB")
            
            # Run separation based on type
            if separation_type == 'music':
                output_dir = os.path.join(Config.MUSIC_OUTPUT_FOLDER, job_id)
                os.makedirs(output_dir, exist_ok=True)
                result = run_music_separation(input_path, output_dir, job_id, stems)
            else:  # speech
                output_dir = Config.SPEECH_OUTPUT_FOLDER
                os.makedirs(output_dir, exist_ok=True)
                result = run_speech_separation(input_path, output_dir, job_id)
            
            if result['success']:
                # Find output files
                output_files = find_output_files(separation_type, job_id, output_dir)
                
                response = {
                    'job_id': job_id,
                    'status': 'completed',
                    'separation_type': separation_type,
                    'original_file': original_filename,
                    'output_files': output_files,
                    'message': f'{separation_type.capitalize()} separation completed successfully'
                }
                
                return jsonify(response), 200
            else:
                # Clean up on failure
                if os.path.exists(input_path):
                    os.remove(input_path)
                
                error_msg = result.get('error', 'Separation failed')
                print(f"Separation failed for job {job_id}: {error_msg}")
                print(f"STDERR: {result.get('stderr', 'None')}")
                print(f"STDOUT: {result.get('stdout', 'None')}")
                
                return jsonify({
                    'job_id': job_id,
                    'status': 'failed',
                    'error': error_msg,
                    'stderr': result.get('stderr', ''),
                    'stdout': result.get('stdout', '')
                }), 500
                
        else:
            return jsonify({'error': 'Invalid file type'}), 400
            
    except Exception as e:
        print(f"Server error in separate_audio: {str(e)}")
        traceback.print_exc()
        return jsonify({'error': f'Server error: {str(e)}'}), 500

def find_output_files(separation_type, job_id, output_dir):
    """Find output files based on separation type"""
    output_files = []
    
    if separation_type == 'music':
        # Spleeter creates a folder with the input filename (without extension)
        input_files = [f for f in os.listdir(Config.UPLOAD_FOLDER) if job_id in f]
        if input_files:
            original_name = input_files[0]
            song_name = os.path.splitext(original_name)[0]
            expected_dir = os.path.join(output_dir, song_name)
            
            if os.path.exists(expected_dir):
                for file in os.listdir(expected_dir):
                    if file.endswith('.wav'):
                        output_files.append({
                            'name': file,
                            'path': os.path.join(expected_dir, file),
                            'url': f'/api/download/music/{job_id}/{file}'
                        })
    else:  # speech
        # Speech separation output files are directly in the output directory
        if os.path.exists(output_dir):
            for file in os.listdir(output_dir):
                if file.startswith(f'speech_source_') and file.endswith('.wav') and job_id in file:
                    output_files.append({
                        'name': file,
                        'path': os.path.join(output_dir, file),
                        'url': f'/api/download/speech/{job_id}/{file}'
                    })
    
    return output_files

# ... rest of your routes remain the same
@app.route('/api/download/<separation_type>/<job_id>/<filename>', methods=['GET'])
def download_file(separation_type, job_id, filename):
    """Download separated files"""
    try:
        if separation_type == 'music':
            base_dir = Config.MUSIC_OUTPUT_FOLDER
            # Find the original uploaded file to get the song name
            input_files = [f for f in os.listdir(Config.UPLOAD_FOLDER) if job_id in f]
            if not input_files:
                return jsonify({'error': 'Job not found'}), 404
                
            song_name = os.path.splitext(input_files[0])[0]
            file_path = os.path.join(base_dir, job_id, song_name, filename)
        else:  # speech
            base_dir = Config.SPEECH_OUTPUT_FOLDER
            file_path = os.path.join(base_dir, filename)
        
        if os.path.exists(file_path):
            return send_file(file_path, as_attachment=True)
        else:
            return jsonify({'error': 'File not found'}), 404
            
    except Exception as e:
        return jsonify({'error': f'Download error: {str(e)}'}), 500

@app.route('/api/jobs/<job_id>', methods=['GET'])
def get_job_status(job_id):
    """Check job status and get output files"""
    try:
        # Check for music outputs
        music_dir = os.path.join(Config.MUSIC_OUTPUT_FOLDER, job_id)
        if os.path.exists(music_dir):
            output_files = find_output_files('music', job_id, music_dir)
            if output_files:
                return jsonify({
                    'job_id': job_id,
                    'status': 'completed',
                    'separation_type': 'music',
                    'output_files': output_files
                })
        
        # Check for speech outputs
        speech_files = []
        if os.path.exists(Config.SPEECH_OUTPUT_FOLDER):
            for file in os.listdir(Config.SPEECH_OUTPUT_FOLDER):
                if job_id in file and file.endswith('.wav'):
                    speech_files.append(file)
        
        if speech_files:
            output_files = find_output_files('speech', job_id, Config.SPEECH_OUTPUT_FOLDER)
            return jsonify({
                'job_id': job_id,
                'status': 'completed', 
                'separation_type': 'speech',
                'output_files': output_files
            })
        
        return jsonify({
            'job_id': job_id,
            'status': 'not_found',
            'message': 'Job not found or still processing'
        }), 404
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'timestamp': time.time(),
        'music_venv_exists': os.path.exists(Config.MUSIC_VENV_PYTHON),
        'speech_venv_exists': os.path.exists(Config.SPEECH_VENV_PYTHON),
        'music_script_exists': os.path.exists(Config.MUSIC_SEPARATION_SCRIPT),
        'speech_script_exists': os.path.exists(Config.SPEECH_SEPARATION_SCRIPT),
        'upload_folder_exists': os.path.exists(Config.UPLOAD_FOLDER),
        'music_output_folder_exists': os.path.exists(Config.MUSIC_OUTPUT_FOLDER),
        'speech_output_folder_exists': os.path.exists(Config.SPEECH_OUTPUT_FOLDER)
    })

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)