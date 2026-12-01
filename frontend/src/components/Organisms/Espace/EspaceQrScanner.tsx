'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';

type ScanState = 'starting' | 'scanning' | 'denied' | 'unavailable';

interface BarcodeDetectorLike {
    detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]>;
}
type BarcodeDetectorCtor = new (options: { formats: string[] }) => BarcodeDetectorLike;

/**
 * Full-screen camera scanner. Reports the first QR code it reads, then stops the camera.
 * Uses the browser's own detector when it has one (Chrome on Android) and the jsQR library
 * otherwise (iPhone Safari has no detector).
 */
export default function EspaceQrScanner({
    onResult,
    onClose,
}: Readonly<{ onResult: (text: string) => void; onClose: () => void }>) {
    const t = useTranslations('espace.scan');
    const videoRef = useRef<HTMLVideoElement>(null);
    const [state, setState] = useState<ScanState>('starting');
    // The camera loop runs once; it reads the latest callback through this ref.
    const onResultRef = useRef(onResult) as { current: (text: string) => void };
    useEffect(() => {
        onResultRef.current = onResult;
    }, [onResult]);

    useEffect(() => {
        let stream: MediaStream | null = null;
        let frame = 0;
        let stopped = false;
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d', { willReadFrequently: true });

        const stop = () => {
            stopped = true;
            cancelAnimationFrame(frame);
            stream?.getTracks().forEach((track) => track.stop());
        };

        const start = async () => {
            if (!navigator.mediaDevices?.getUserMedia) {
                setState('unavailable');
                return;
            }
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: { ideal: 'environment' } },
                    audio: false,
                });
            } catch (error) {
                const name = error instanceof DOMException ? error.name : '';
                setState(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable');
                return;
            }
            if (stopped) {
                stream.getTracks().forEach((track) => track.stop());
                return;
            }
            const video = videoRef.current;
            if (!video) return;
            video.srcObject = stream;
            await video.play().catch(() => undefined);
            setState('scanning');

            const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
            const detector = Detector ? new Detector({ formats: ['qr_code'] }) : null;
            const jsQR = detector ? null : (await import('jsqr')).default;

            const tick = async () => {
                if (stopped) return;
                if (video.readyState >= video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
                    let text: string | null = null;
                    if (detector) {
                        const codes = await detector.detect(video).catch(() => []);
                        text = codes[0]?.rawValue ?? null;
                    } else if (jsQR && context) {
                        // Scan a downscaled frame: plenty for a QR and far cheaper on phones.
                        const scale = Math.min(1, 640 / video.videoWidth);
                        canvas.width = Math.round(video.videoWidth * scale);
                        canvas.height = Math.round(video.videoHeight * scale);
                        context.drawImage(video, 0, 0, canvas.width, canvas.height);
                        const image = context.getImageData(0, 0, canvas.width, canvas.height);
                        text = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
                    }
                    if (text && !stopped) {
                        stop();
                        onResultRef.current(text);
                        return;
                    }
                }
                frame = requestAnimationFrame(() => void tick());
            };
            void tick();
        };

        void start();
        return stop;
    }, []);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    return createPortal(
        <div role="dialog" aria-modal="true" aria-label={t('title')} className="fixed inset-0 z-[80] flex flex-col bg-[#000]">
            <video ref={videoRef} playsInline muted className="absolute inset-0 size-full object-cover" />

            {/* Viewfinder: a clear square with corner marks over a dimmed frame. */}
            {state === 'scanning' ? (
                <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="relative size-64 rounded-3xl shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]">
                        {['start-0 top-0 border-s-4 border-t-4 rounded-ss-3xl', 'end-0 top-0 border-e-4 border-t-4 rounded-se-3xl', 'bottom-0 start-0 border-b-4 border-s-4 rounded-es-3xl', 'bottom-0 end-0 border-b-4 border-e-4 rounded-ee-3xl'].map((corner) => (
                            <span key={corner} className={`absolute size-10 border-[#fff] ${corner}`} />
                        ))}
                    </div>
                </div>
            ) : null}

            <div className="relative flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))]">
                <span className="text-base font-semibold text-[#fff]">{t('title')}</span>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label={t('close')}
                    className="flex size-11 cursor-pointer items-center justify-center rounded-full bg-[#fff]/15 text-[#fff] backdrop-blur-sm hover:bg-[#fff]/25"
                >
                    <Icon name={IconComponentsEnum.close} size={ESize.md} color="text-white" className="text-[#fff]" />
                </button>
            </div>

            <div className="relative mt-auto px-6 pb-[max(2rem,env(safe-area-inset-bottom))] text-center">
                <p className="mx-auto max-w-xs text-sm font-medium text-[#fff]/90">
                    {state === 'denied'
                        ? t('denied')
                        : state === 'unavailable'
                          ? t('unavailable')
                          : state === 'starting'
                            ? t('starting')
                            : t('hint')}
                </p>
            </div>
        </div>,
        document.body,
    );
}
