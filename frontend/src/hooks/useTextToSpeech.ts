import { useState, useRef, useCallback, useEffect } from "react";

interface UseTextToSpeechOptions {
  backendUrl?: string;
  voice?: string;
}

interface UseTextToSpeechReturn {
  /** ID of the message currently being spoken, null if idle */
  speakingId: string | null;
  /** Whether audio is being fetched from backend */
  isLoadingAudio: boolean;
  /** Start speaking text, optionally tagged with a message ID */
  speak: (text: string, messageId?: string) => void;
  /** Stop all audio playback */
  stop: () => void;
}

export function useTextToSpeech(
  options: UseTextToSpeechOptions = {}
): UseTextToSpeechReturn {
  const {
    backendUrl = import.meta.env.VITE_BACKEND_URL || `http://${window.location.hostname}:8000`,
    voice = "coral",
  } = options;

  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const cleanupAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    cleanupAudio();
    window.speechSynthesis?.cancel();
    setSpeakingId(null);
    setIsLoadingAudio(false);
  }, [cleanupAudio]);

  const speakWithBrowser = useCallback(
    (text: string, messageId?: string) => {
      if (!("speechSynthesis" in window)) return;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.onend = () => setSpeakingId(null);
      utterance.onerror = () => setSpeakingId(null);
      setSpeakingId(messageId || "_browser");
      window.speechSynthesis.speak(utterance);
    },
    []
  );

  const speak = useCallback(
    async (text: string, messageId?: string) => {
      // Stop any current playback
      stop();

      if (!text.trim()) return;

      const id = messageId || "_default";
      setSpeakingId(id);
      setIsLoadingAudio(true);

      try {
        abortRef.current = new AbortController();

        const response = await fetch(`${backendUrl}/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, voice }),
          signal: abortRef.current.signal,
        });

        if (!response.ok) {
          throw new Error(`TTS request failed: ${response.status}`);
        }

        const audioBlob = await response.blob();
        const audioUrl = URL.createObjectURL(audioBlob);
        objectUrlRef.current = audioUrl;

        const audio = new Audio(audioUrl);
        audioRef.current = audio;

        audio.onended = () => {
          cleanupAudio();
          setSpeakingId(null);
        };

        audio.onerror = () => {
          cleanupAudio();
          setSpeakingId(null);
        };

        setIsLoadingAudio(false);
        await audio.play();
      } catch (error) {
        setIsLoadingAudio(false);
        cleanupAudio();

        if ((error as Error).name === "AbortError") {
          setSpeakingId(null);
          return;
        }

        // Fallback to browser TTS
        console.warn("Backend TTS failed, falling back to browser:", error);
        speakWithBrowser(text, messageId);
      }
    },
    [backendUrl, voice, stop, cleanupAudio, speakWithBrowser]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      window.speechSynthesis?.cancel();
    };
  }, []);

  return {
    speakingId,
    isLoadingAudio,
    speak,
    stop,
  };
}
