#!/usr/bin/env python3
import argparse
import os
import sys
from spleeter.separator import Separator

def main():
    parser = argparse.ArgumentParser(description='Music separation using Spleeter')
    parser.add_argument('input_file', type=str, help='Path to input audio file')
    parser.add_argument('--stems', type=int, default=5, help='Number of stems to separate (2, 4, or 5)')
    parser.add_argument('--output-dir', type=str, required=True, help='Directory to save output files')
    
    args = parser.parse_args()
    
    # Validate input file exists
    if not os.path.exists(args.input_file):
        print(f"Error: Input file {args.input_file} does not exist")
        sys.exit(1)
    
    # Validate stems parameter
    if args.stems not in [2, 4, 5]:
        print(f"Error: Stems must be 2, 4, or 5, got {args.stems}")
        sys.exit(1)
    
    # Create output directory if it doesn't exist
    os.makedirs(args.output_dir, exist_ok=True)
    
    print(f"Starting music separation with {args.stems} stems")
    print(f"Input: {args.input_file}")
    print(f"Output directory: {args.output_dir}")
    
    try:
        # Initialize separator based on stems
        if args.stems == 2:
            separator = Separator('spleeter:2stems')
        elif args.stems == 4:
            separator = Separator('spleeter:4stems')
        else:  # 5 stems
            separator = Separator('spleeter:5stems')
        
        # Perform separation
        print("Separating audio...")
        separator.separate_to_file(args.input_file, args.output_dir)
        
        print("Music separation completed successfully!")
        
    except Exception as e:
        print(f"Error during music separation: {str(e)}")
        sys.exit(1)

if __name__ == "__main__":
    main()