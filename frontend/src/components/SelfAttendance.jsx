import { useRef, useState, useEffect, useCallback } from 'react';
import Webcam from 'react-webcam';
import * as faceapi from '@vladmandic/face-api';
import { Camera, CameraOff, MapPin, Loader2, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosInstance';

export default function SelfAttendance({ onMarked }) {
  const webcamRef = useRef(null);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [location, setLocation] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Loading face recognition models...');
  const [isCameraOn, setIsCameraOn] = useState(false);

  useEffect(() => {
    // We can load models from a fast CDN since we didn't put them in public
    const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model';
    setStatusMsg('Loading face models...');
    Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
    ]).then(() => {
      setModelsLoaded(true);
      setStatusMsg('Models loaded. Getting location...');
      getLocation();
    }).catch(err => {
      console.error('FaceAPI Error:', err);
      toast.error('Failed to load face recognition models.');
      setStatusMsg('Error loading models.');
    });
  }, []);

  const getLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLocation({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude
          });
          setStatusMsg('Ready to mark attendance.');
        },
        (error) => {
          console.error(error);
          toast.error('Location access denied or failed.');
          setStatusMsg('Ready (Location unavailable)');
        }
      );
    } else {
      toast.error('Geolocation is not supported by this browser.');
      setStatusMsg('Ready (Location unsupported)');
    }
  };

  const captureAndMark = useCallback(async () => {
    if (!modelsLoaded) return toast.error('Models not loaded yet.');
    if (!webcamRef.current) return toast.error('Camera not ready.');

    setProcessing(true);
    setStatusMsg('Capturing image...');

    try {
      const imageSrc = webcamRef.current.getScreenshot();
      if (!imageSrc) throw new Error('Failed to capture image');

      setStatusMsg('Detecting face...');
      const img = new Image();
      img.src = imageSrc;
      await new Promise(resolve => img.onload = resolve);

      const detection = await faceapi.detectSingleFace(img, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks()
        .withFaceDescriptor();

      if (!detection) {
        setProcessing(false);
        setStatusMsg('Ready');
        return toast.error('No face detected. Please ensure your face is clearly visible.');
      }

      setStatusMsg('Verifying with server...');

      const payload = {
        imageBase64: imageSrc,
        faceDescriptor: Array.from(detection.descriptor), // Convert Float32Array to Array
        latitude: location?.latitude,
        longitude: location?.longitude,
        clientDate: new Date().toLocaleDateString('en-CA'), // YYYY-MM-DD local
        clientTime: new Date().toLocaleTimeString('en-GB')  // HH:MM:SS local
      };

      const res = await api.post('/attendance/mark', payload);

      toast.success(res.data.message);
      setStatusMsg('Attendance marked successfully!');
      if (onMarked) onMarked();

      // Keep success message for 3s then reset
      setTimeout(() => {
        setProcessing(false);
        setStatusMsg('Ready');
      }, 3000);

    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || err.message || 'Verification failed');
      setProcessing(false);
      setStatusMsg('Ready');
    }
  }, [webcamRef, modelsLoaded, location, onMarked]);

  return (
    <div className="card" style={{ maxWidth: 400, margin: '0 auto', textAlign: 'center', padding: '1.5rem' }}>
      <h3 style={{ marginBottom: '1rem' }}>Mark My Attendance</h3>

      <div style={{ position: 'relative', width: '100%', aspectRatio: '4/3', backgroundColor: '#000', borderRadius: 8, overflow: 'hidden', marginBottom: '1rem' }}>
        {isCameraOn ? (
          <>
            <Webcam
              audio={false}
              ref={webcamRef}
              screenshotFormat="image/jpeg"
              videoConstraints={{ facingMode: "user" }}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
            <button
              className="btn"
              onClick={() => setIsCameraOn(false)}
              title="Turn Off Camera"
              style={{ position: 'absolute', top: 12, right: 12, background: 'rgba(239,68,68,0.85)', color: '#fff', border: 'none', padding: 6, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 10 }}
            >
              <CameraOff size={18} />
            </button>
            {!modelsLoaded && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.7)', color: 'white' }}>
                <Loader2 className="animate-spin" size={32} style={{ marginBottom: 8 }} />
                <span>Loading...</span>
              </div>
            )}
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>
            <Camera size={40} style={{ opacity: 0.5, marginBottom: 12 }} />
            <button
              className="btn btn-secondary"
              onClick={() => setIsCameraOn(true)}
              style={{ fontSize: 13, gap: 6, display: 'flex', alignItems: 'center' }}
            >
              <Camera size={16} /> Turn On Camera
            </button>
          </div>
        )}
      </div>

      <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        <MapPin size={14} />
        {location ? `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}` : 'Location not available'}
      </div>

      <p style={{ fontSize: '0.875rem', marginBottom: '1.5rem', minHeight: 20 }}>
        {statusMsg}
      </p>

      <button
        className="btn btn-primary"
        style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8 }}
        onClick={captureAndMark}
        disabled={processing || !modelsLoaded || !isCameraOn}
      >
        {processing ? <Loader2 className="animate-spin" size={18} /> :
          statusMsg.includes('success') ? <CheckCircle size={18} /> : <Camera size={18} />}
        {processing ? 'Processing...' : statusMsg.includes('success') ? 'Marked' : 'Capture & Mark'}
      </button>
    </div>
  );
}
