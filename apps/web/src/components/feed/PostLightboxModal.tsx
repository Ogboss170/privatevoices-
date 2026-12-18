'use client'

import React from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

interface PostLightboxModalProps {
  imageUrls: string[]
  index: number
  onClose: () => void
  onChangeIndex: React.Dispatch<React.SetStateAction<number | null>>
}

export default function PostLightboxModal({
  imageUrls,
  index,
  onClose,
  onChangeIndex,
}: PostLightboxModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <button
        onClick={onClose}
        className="absolute top-4 right-4 p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors z-50"
        title="Close"
      >
        <X size={24} />
      </button>

      {imageUrls.length > 1 && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            onChangeIndex((prev) => (prev! > 0 ? prev! - 1 : imageUrls.length - 1))
          }}
          className="absolute left-4 p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors z-50"
          title="Previous"
        >
          <ChevronLeft size={28} />
        </button>
      )}

      <div
        className="relative max-w-4xl max-h-[85vh] w-full h-full flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={imageUrls[index]}
          alt={`Full size attachment ${index + 1}`}
          className="max-h-[85vh] max-w-full object-contain rounded-lg"
        />
      </div>

      {imageUrls.length > 1 && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            onChangeIndex((prev) => (prev! < imageUrls.length - 1 ? prev! + 1 : 0))
          }}
          className="absolute right-4 p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors z-50"
          title="Next"
        >
          <ChevronRight size={28} />
        </button>
      )}

      {imageUrls.length > 1 && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-black/60 px-3 py-1 rounded-full text-white text-xs font-medium">
          {index + 1} / {imageUrls.length}
        </div>
      )}
    </div>
  )
}
