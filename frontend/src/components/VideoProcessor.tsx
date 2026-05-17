import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { loadWasmModule, applyFilter, releaseWasmResources } from '../services/wasm';
import { FilterFunction } from '../types';

interface VideoProcessorProps {
  selectedFilter: FilterFunction;
}

const VideoProcessor: React.FC<VideoProcessorProps> = ({ selectedFilter }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>();
  const frameCountRef = useRef(0);
  const lastFrameTimeRef = useRef(0);
  const [isStreaming, setIsStreaming] = useState(false);
  const [wasmLoaded, setWasmLoaded] = useState(false);
  const [wasmModule, setWasmModule] = useState<any>(null);
  const [error, setError] = useState<string>('');
  const [processingResolution, setProcessingResolution] = useState<'high' | 'medium' | 'low'>('medium');
  const [frameSkip, setFrameSkip] = useState(1);

  const scaleFactor = useMemo(() => {
    switch (processingResolution) {
      case 'high': return 1;
      case 'medium': return 0.75;
      case 'low': return 0.5;
    }
  }, [processingResolution]);

  useEffect(() => {
    const initWasm = async () => {
      try {
        const wasm = await loadWasmModule();
        setWasmModule(wasm);
        setWasmLoaded(true);
      } catch (err) {
        setError('Failed to load Wasm module');
      }
    };
    initWasm();
  }, []);

  const startCamera = useCallback(async () => {
    try {
      const constraints: MediaStreamConstraints = {
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 }
        }
      };
      
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        setIsStreaming(true);
        setError('');
        frameCountRef.current = 0;
      }
    } catch (err) {
      setError('Failed to access camera');
      console.error('Camera error:', err);
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
      setIsStreaming(false);
    }
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }
    if (wasmModule) {
      releaseWasmResources(wasmModule);
    }
  }, [wasmModule]);

  useEffect(() => {
    if (!isStreaming || !wasmLoaded || !videoRef.current || !canvasRef.current) {
      return;
    }

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const processFrame = () => {
      if (!videoRef.current || !wasmModule) return;

      const now = performance.now();
      frameCountRef.current++;

      if (frameCountRef.current % frameSkip !== 0) {
        animationRef.current = requestAnimationFrame(processFrame);
        return;
      }

      const videoWidth = videoRef.current.videoWidth;
      const videoHeight = videoRef.current.videoHeight;
      
      const processWidth = Math.floor(videoWidth * scaleFactor);
      const processHeight = Math.floor(videoHeight * scaleFactor);

      if (canvas.width !== processWidth || canvas.height !== processHeight) {
        canvas.width = processWidth;
        canvas.height = processHeight;
      }

      ctx.drawImage(videoRef.current, 0, 0, processWidth, processHeight);
      
      if (selectedFilter !== 'none') {
        const imageData = ctx.getImageData(0, 0, processWidth, processHeight);
        const filteredData = applyFilter(wasmModule, imageData, selectedFilter);
        ctx.putImageData(filteredData, 0, 0);
      }

      const frameTime = performance.now() - now;
      if (frameCountRef.current % 60 === 0) {
        if (frameTime > 50) {
          setFrameSkip(prev => Math.min(prev + 1, 5));
        } else if (frameTime < 20 && frameSkip > 1) {
          setFrameSkip(prev => Math.max(prev - 1, 1));
        }
      }

      animationRef.current = requestAnimationFrame(processFrame);
    };

    processFrame();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [isStreaming, wasmLoaded, selectedFilter, wasmModule, scaleFactor, frameSkip]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return (
    <div className="video-processor">
      <h2>实时视频处理</h2>
      
      {error && <div className="error">{error}</div>}
      
      <div className="video-settings">
        <label>
          处理分辨率:
          <select 
            value={processingResolution}
            onChange={(e) => setProcessingResolution(e.target.value as 'high' | 'medium' | 'low')}
          >
            <option value="high">高 (100%)</option>
            <option value="medium">中 (75%)</option>
            <option value="low">低 (50%)</option>
          </select>
        </label>
        <div className="performance-info">
          帧跳过: {frameSkip} | 缩放: {Math.round(scaleFactor * 100)}%
        </div>
      </div>
      
      <div className="video-container">
        <video
          ref={videoRef}
          style={{ display: 'none' }}
          playsInline
          muted
        />
        <canvas
          ref={canvasRef}
          style={{
            border: '2px solid #333',
            borderRadius: '8px',
            maxWidth: '100%'
          }}
        />
      </div>
      
      <div className="controls">
        {!isStreaming ? (
          <button onClick={startCamera} disabled={!wasmLoaded}>
            {wasmLoaded ? '开启摄像头' : '加载 Wasm 中...'}
          </button>
        ) : (
          <button onClick={stopCamera} className="danger">
            关闭摄像头
          </button>
        )}
      </div>

      <style>{`
        .video-settings {
          margin-bottom: 15px;
          padding: 15px;
          background: #f5f5f5;
          border-radius: 8px;
        }
        .video-settings label {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 10px;
        }
        .video-settings select {
          padding: 8px 12px;
          border: 1px solid #ddd;
          border-radius: 4px;
        }
        .performance-info {
          font-size: 0.875rem;
          color: #666;
        }
      `}</style>
    </div>
  );
};

export default VideoProcessor;
