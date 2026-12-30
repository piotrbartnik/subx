#!/bin/bash

# Use a shell glob and sort for natural numeric order
while IFS= read -r file && IFS= read -r line <&3; do
  mv -v "${file}" "${line}"
done < <(ls -v *.srt) 3<fileNames.txt