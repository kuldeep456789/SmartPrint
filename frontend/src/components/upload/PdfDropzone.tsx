"use client";

import React, { useRef, useState } from "react";
import { FileText, Upload } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

interface PdfDropzoneProps {
  maxSizeMb: number;
  disabled?: boolean;
  hasExistingFile?: boolean;
  onFileSelected: (file: File) => void;
}

export function PdfDropzone({
  maxSizeMb,
  disabled = false,
  hasExistingFile = false,
  onFileSelected,
}: PdfDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0 || disabled) return;
    onFileSelected(files[0]);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className={cn(
        "rounded-2xl border-2 border-dashed bg-white p-6 sm:p-8 text-center transition-colors",
        isDragging
          ? "border-[#155EEF] bg-[#EFF4FF]/60"
          : "border-slate-300 hover:border-[#155EEF]/60",
        disabled && "opacity-60 pointer-events-none"
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="sr-only"
        aria-label="Choose a PDF document"
        onChange={(e) => {
          handleFiles(e.target.files);
          // Allow re-selecting the same file after removal or error
          e.target.value = "";
        }}
      />

      <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF4FF] text-[#155EEF]">
        <FileText className="h-7 w-7" />
      </div>

      <h2 className="text-base font-semibold text-[#0F172A]">
        {hasExistingFile ? "Replace PDF Document" : "Select or Drop PDF Here"}
      </h2>
      <p className="mt-1 text-xs text-slate-500">
        PDF only • Max {maxSizeMb} MB • Parsed locally in your browser
      </p>

      <div className="mt-4 flex justify-center">
        <Button
          type="button"
          variant="primary"
          size="md"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="h-4 w-4" />
          {hasExistingFile ? "Choose Different PDF" : "Choose File"}
        </Button>
      </div>
    </div>
  );
}
