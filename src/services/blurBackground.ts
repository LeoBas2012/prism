import type { ProcessorOptions, Track, TrackProcessor } from "livekit-client";

/**
 * Sfondo sfocato senza modelli né servizi esterni: resta nitida un'ellisse al centro (dove sta il viso),
 * con il bordo sfumato, e il resto è sfocato.
 * shortcut: non riconosce la persona, se ti sposti dal centro sfoca anche te; upgrade: segmentazione vera (MediaPipe).
 */
export function blurProcessor(): TrackProcessor<Track.Kind.Video, ProcessorOptions<Track.Kind.Video>> {
  let video: HTMLVideoElement | null = null;
  let timer = 0;
  let out: HTMLCanvasElement | null = null;
  let processed: MediaStreamTrack | undefined;

  const start = (track: MediaStreamTrack) => {
    video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = new MediaStream([track]);
    void video.play();
    const { width = 960, height = 540 } = track.getSettings();
    out!.width = width;
    out!.height = height;
    const front = document.createElement("canvas");
    front.width = width;
    front.height = height;
    const ctx = out!.getContext("2d")!;
    const fctx = front.getContext("2d")!;
    const gradient = fctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, "rgba(0,0,0,1)");
    gradient.addColorStop(0.7, "rgba(0,0,0,1)");
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    timer = window.setInterval(() => {
      if (!video || video.readyState < 2) return;
      ctx.filter = "blur(10px)";
      ctx.drawImage(video, 0, 0, width, height);
      ctx.filter = "none";
      fctx.globalCompositeOperation = "source-over";
      fctx.clearRect(0, 0, width, height);
      fctx.drawImage(video, 0, 0, width, height);
      fctx.globalCompositeOperation = "destination-in";
      fctx.save();
      fctx.translate(width / 2, height * 0.46);
      fctx.scale(width * 0.3, height * 0.5);
      fctx.fillStyle = gradient;
      fctx.fillRect(-2, -2, 4, 4);
      fctx.restore();
      ctx.drawImage(front, 0, 0);
    }, 33);
    processed = out!.captureStream(30).getVideoTracks()[0];
  };
  const stop = () => {
    clearInterval(timer);
    video?.pause();
    video = null;
  };

  const processor = {
    name: "prism-blur",
    async init({ track }: ProcessorOptions<Track.Kind.Video>) {
      out = document.createElement("canvas");
      start(track);
      processor.processedTrack = processed;
    },
    async restart({ track }: ProcessorOptions<Track.Kind.Video>) {
      stop();
      start(track);
      processor.processedTrack = processed;
    },
    async destroy() {
      stop();
      processed?.stop();
    },
    processedTrack: undefined as MediaStreamTrack | undefined,
  };
  return processor;
}
