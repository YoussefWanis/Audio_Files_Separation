#!/usr/bin/env python3
import argparse
import os
import sys
import traceback

# Add current directory to Python path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# Set environment variables for torchaudio backends at the VERY top
os.environ['TORCHAUDIO_USE_BACKEND_SOX'] = '0'
os.environ['TORCHAUDIO_USE_BACKEND_SOUNDFILE'] = '1'

def main():
    parser = argparse.ArgumentParser(description='Speech separation using SpeechBrain Sepformer')
    parser.add_argument('input_file', type=str, help='Path to input audio file')
    parser.add_argument('output_dir', type=str, help='Directory to save output files')
    parser.add_argument('job_id', type=str, help='Job ID for naming output files')
    
    args = parser.parse_args()
    
    # Validate input file exists
    if not os.path.exists(args.input_file):
        print(f"Error: Input file {args.input_file} does not exist")
        sys.exit(1)
    
    # Create output directory if it doesn't exist
    os.makedirs(args.output_dir, exist_ok=True)
    
    print(f"Starting speech separation for job {args.job_id}")
    print(f"Input: {args.input_file}")
    print(f"Output directory: {args.output_dir}")
    
    try:
        # Import torchaudio with backend configuration
        import torchaudio
        try:
            # Try to set soundfile backend
            torchaudio.set_audio_backend("soundfile")
            print("Using soundfile backend")
        except:
            print("Soundfile backend not available, trying sox")
            try:
                torchaudio.set_audio_backend("sox")
                print("Using sox backend")
            except:
                print("No audio backend available")
        
        # Import SpeechBrain
        from speechbrain.pretrained import SepformerSeparation
        
        print("Loading Sepformer model...")
        model = SepformerSeparation.from_hparams(
            "speechbrain/sepformer-wsj02mix",
            savedir="tmp_pretrained"
        )
        
        # Perform separation
        print("Separating audio...")
        est_sources = model.separate_file(args.input_file)
        
        # Save the separated sources with job ID in filenames
        output_file_1 = os.path.join(args.output_dir, f"speech_source_1_{args.job_id}.wav")
        output_file_2 = os.path.join(args.output_dir, f"speech_source_2_{args.job_id}.wav")
        
        print(f"Saving separated sources...")
        torchaudio.save(output_file_1, est_sources[:, :, 0].detach().cpu(), 8000)
        torchaudio.save(output_file_2, est_sources[:, :, 1].detach().cpu(), 8000)
        
        print(f"Speech separation completed successfully!")
        print(f"Output files: {output_file_1}, {output_file_2}")
        
        # Verify files were created
        if os.path.exists(output_file_1) and os.path.exists(output_file_2):
            print("Output files verified")
            sys.exit(0)
        else:
            print("Error: Output files were not created")
            sys.exit(1)
        
    except Exception as e:
        print(f"Error during speech separation: {str(e)}")
        print("Full traceback:")
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    main()