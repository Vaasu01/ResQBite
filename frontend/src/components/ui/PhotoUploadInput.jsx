import { useState, useRef } from "react";
import { PhotoIcon, CameraIcon, FolderOpenIcon, XMarkIcon, ArrowPathIcon } from "@heroicons/react/24/outline";
import { Button } from "./Button.jsx";
import { Modal } from "./Modal.jsx";

export function PhotoUploadInput({
  onFileSelect,
  multiple = false,
  label = "Upload Photo",
  hint = "PNG, JPG or WEBP up to 2MB",
  accept = "image/jpeg,image/png,image/webp,image/*",
  className = "",
}) {
  const browseInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const [uploadError, setUploadError] = useState("");

  // Live Camera Modal State
  const [cameraModalOpen, setCameraModalOpen] = useState(null);
  const [stream, setStream] = useState(null);
  const [capturedDataUrl, setCapturedDataUrl] = useState(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  const filterMax2MB = (fileList) => {
    const list = Array.from(fileList);
    const valid = list.filter((f) => {
      if (f.size > 2 * 1024 * 1024) {
        setUploadError(`"${f.name || 'Photo'}" exceeds 2 MB limit (Size: ${(f.size / (1024 * 1024)).toFixed(1)} MB).`);
        return false;
      }
      return true;
    });
    if (valid.length === list.length) {
      setUploadError("");
    }
    return valid;
  };

  const handleInputChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const validFiles = filterMax2MB(e.target.files);
      if (validFiles.length > 0) {
        if (multiple) {
          onFileSelect(validFiles.slice(0, 3));
        } else {
          onFileSelect(validFiles[0]);
        }
      }
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const validFiles = filterMax2MB(e.dataTransfer.files);
      if (validFiles.length > 0) {
        if (multiple) {
          onFileSelect(validFiles.slice(0, 3));
        } else {
          onFileSelect(validFiles[0]);
        }
      }
    }
  };

  // Open camera handler
  const handleTakePhotoClick = async () => {
    // Try native file capture first if on mobile, or try webcam stream
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    
    if (isMobile && cameraInputRef.current) {
      cameraInputRef.current.click();
      return;
    }

    // Try starting webcam for desktop / web app
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        setStream(mediaStream);
        setCapturedDataUrl(null);
        setCameraModalOpen(true);
        setTimeout(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = mediaStream;
          }
        }, 100);
      } catch (err) {
        // Fallback to camera input click if webcam permission denied or unsupported
        if (cameraInputRef.current) {
          cameraInputRef.current.click();
        } else {
          setUploadError("Camera access failed. Please select a photo from files.");
        }
      }
    } else if (cameraInputRef.current) {
      cameraInputRef.current.click();
    }
  };

  const captureSnapshot = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    setCapturedDataUrl(dataUrl);
  };

  const stopCameraStream = () => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }
    setCameraModalOpen(false);
    setCapturedDataUrl(null);
  };

  const confirmCapturedPhoto = () => {
    if (!capturedDataUrl) return;
    // Convert Data URL to File object
    fetch(capturedDataUrl)
      .then((res) => res.blob())
      .then((blob) => {
        const file = new File([blob], `captured_photo_${Date.now()}.jpg`, { type: "image/jpeg" });
        onFileSelect(multiple ? [file] : file);
        stopCameraStream();
        setUploadError("");
      })
      .catch(() => {
        setUploadError("Failed to process captured photo.");
      });
  };

  return (
    <div className={className}>
      {label && <label className="block text-xs font-bold text-gray-700 dark:text-dark-text mb-1.5">{label}</label>}

      {/* Hidden File Inputs */}
      <input
        ref={browseInputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={handleInputChange}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleInputChange}
      />

      {/* Dropzone Box */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        className="border-2 border-dashed border-[#E8E2D8] dark:border-dark-border rounded-2xl p-5 text-center bg-[#FAF7F2] dark:bg-dark-surface/40 hover:bg-white dark:hover:bg-dark-card hover:border-[#173D29] dark:hover:border-[#173D29] transition-all"
      >
        <PhotoIcon className="w-9 h-9 text-[#756F67] dark:text-dark-muted mx-auto mb-2" />
        <p className="text-xs font-semibold text-[#1F2420] dark:text-dark-text">
          Drag & drop photo here, or use options below
        </p>
        {hint && <p className="text-[11px] text-[#756F67] dark:text-dark-muted mt-0.5">{hint}</p>}

        <div className="flex items-center justify-center gap-2.5 mt-3.5 flex-wrap">
          <Button
            type="button"
            size="xs"
            variant="secondary"
            onClick={() => browseInputRef.current?.click()}
            className="font-semibold bg-white border-[#E8E2D8] text-[#1F2420] hover:bg-[#E5ECE7] hover:text-[#173D29] hover:border-[#C2D4C8]"
          >
            <FolderOpenIcon className="w-3.5 h-3.5 mr-1 inline text-[#756F67]" />
            Browse Files
          </Button>

          <button
            type="button"
            onClick={handleTakePhotoClick}
            className="inline-flex items-center justify-center px-3 py-1.5 text-xs rounded-xl bg-[#173D29] hover:bg-[#1E4631] text-white font-semibold shadow-xs transition-all cursor-pointer"
          >
            <CameraIcon className="w-3.5 h-3.5 mr-1 inline" />
            Take Photo
          </button>
        </div>
      </div>
      {uploadError && (
        <p className="mt-1.5 text-xs text-red-600 font-medium">{uploadError}</p>
      )}

      {/* Live Camera Snapshot Modal */}
      <Modal
        isOpen={cameraModalOpen}
        onClose={stopCameraStream}
        title="📷 Take Photo (Camera)"
        size="md"
        footer={
          capturedDataUrl ? (
            <>
              <Button variant="secondary" size="sm" onClick={() => setCapturedDataUrl(null)}>
                <ArrowPathIcon className="w-3.5 h-3.5 mr-1 inline" /> Retake
              </Button>
              <Button variant="primary" size="sm" onClick={confirmCapturedPhoto} className="bg-[#173D29] hover:bg-[#1E4631] text-white font-semibold">
                Use Photo
              </Button>
            </>
          ) : (
            <Button variant="secondary" size="sm" onClick={stopCameraStream}>
              Cancel
            </Button>
          )
        }
      >
        <div className="space-y-3">
          <div className="relative bg-black rounded-xl overflow-hidden aspect-video flex items-center justify-center border border-gray-800">
            {capturedDataUrl ? (
              <img src={capturedDataUrl} alt="Captured Snapshot" className="w-full h-full object-cover" />
            ) : (
              <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {!capturedDataUrl && (
            <div className="text-center pt-1">
              <Button
                type="button"
                variant="primary"
                onClick={captureSnapshot}
                className="bg-[#173D29] hover:bg-[#1E4631] text-white font-semibold rounded-full px-6 py-2 shadow-xs"
              >
                <CameraIcon className="w-4 h-4 mr-1.5 inline" />
                Capture Snapshot
              </Button>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
