'use client';
import React, { useRef, useState, useCallback } from 'react';
import { twMerge } from 'tailwind-merge';
import { toast } from "react-toastify";
import { useTranslations } from 'next-intl';
import { validateFileSignature, ACCEPTED_TYPES } from '@/common/upload/acceptedTypes';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import IUploadDropzone from '@/interfaces/IPrimitives/IUploadDropzone/IUploadDropzone';
const ACCEPT_ATTRIBUTE = Object.values(ACCEPTED_TYPES).flat().join(',');

export default function UploadDropzone({
  onFilesSelected,
  accept = ACCEPT_ATTRIBUTE,
  multiple = true,
  className,
  description
}: Readonly<IUploadDropzone>) {
  const tCommon = useTranslations('common');
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const matchesMime = (fileType: string, rule: string) => {
    const ft = (fileType || "").toLowerCase();
    const r = rule.toLowerCase();

    if (r === "*/*") return true;
    if (r.endsWith("/*")) {
      const prefix = r.slice(0, -2);
      return ft.startsWith(prefix + "/");
    }
    return ft === r;
  };
 
  const handleFiles = useCallback(
  async (files: FileList | null) => {
    if (!files) return;
    const selected = Array.from(files);

    const mimeAccepted = selected.filter((file) =>
      Object.values(ACCEPTED_TYPES).some((list) =>
        list.some((rule) => matchesMime(file.type, rule))
      )
    );
    const mimeRejected = selected.filter((f) => !mimeAccepted.includes(f));
    const results = await Promise.all(
      mimeAccepted.map(async (file) => {
        const result = await validateFileSignature(file);
        return { file, ...result };
      })
    );

    const acceptedFiles = results.filter((r) => r.valid).map((r) => r.file);

    const spoofedFiles = results
      .filter((r) => !r.valid && r.reason === 'signature_mismatch')
      .map((r) => r.file);

    const unsupportedFiles = [
      ...mimeRejected,
      ...results
        .filter((r) => !r.valid && r.reason !== 'signature_mismatch')
        .map((r) => r.file),
    ];

    if (unsupportedFiles.length > 0) {
      toast.error(
        tCommon('unsupportedFile', { names: unsupportedFiles.map((f) => f.name).join(', ') }),
        { position: 'top-right' }
      );
    }

    if (spoofedFiles.length > 0) {
      toast.error(
        tCommon('invalidFile', { names: spoofedFiles.map((f) => f.name).join(', ') }),
        { position: 'top-right' }
      );
    }

    if (acceptedFiles.length === 0) return;
    onFilesSelected(acceptedFiles);
  },
  [onFilesSelected, tCommon]
);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };


  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          // So that picking the same file again is noticed.
          e.target.value = '';
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={onDrop}
        className={twMerge(
          'flex w-full flex-col items-center justify-center gap-1 py-8 px-6 rounded-xl border border-dashed border-gray-300 bg-white cursor-pointer transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-primary-500',
          isDragging && 'border-primary-400 bg-primary-50/40',
          className
        )}
      >
        <span className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
          <Icon name={IconComponentsEnum.uplaod} size={ESize.md} color="text-gray-600" />
        </span>
        <Label variant={EVariantLabel.bodySmall} color="text-primary-500" className="cursor-pointer hover:underline text-center">
          {tCommon('browse')}
        </Label>
        {description && (
          <Label variant={EVariantLabel.hint} color="text-gray-600">
            {description}
          </Label>
        )}
      </button>
    </>
  );
}
