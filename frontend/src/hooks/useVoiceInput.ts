import { useState, useRef, useCallback, useEffect } from "react";

// Web Speech API type declarations
interface SpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  readonly transcript: string;
  readonly confidence: number;
}

interface SpeechRecognitionErrorEvent extends Event {
  readonly error: string;
  readonly message: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface UseVoiceInputOptions {
  onTranscript?: (text: string) => void;
  backendUrl?: string;
  lang?: string;
}

interface UseVoiceInputReturn {
  isListening: boolean;
  isProcessing: boolean;
  transcript: string;
  startListening: () => void;
  stopListening: () => void;
  resetTranscript: () => void;
  isSupported: boolean;
}

// Web Speech API type support
const getSpeechRecognitionAPI = (): SpeechRecognitionConstructor | null => {
  if (typeof window === "undefined") return null;
  return (
    (window as unknown as Record<string, unknown>).SpeechRecognition ||
    (window as unknown as Record<string, unknown>).webkitSpeechRecognition
  ) as SpeechRecognitionConstructor | null;
};

export function useVoiceInput(
  options: UseVoiceInputOptions = {}
): UseVoiceInputReturn {
  const {
    onTranscript,
    backendUrl = import.meta.env.VITE_BACKEND_URL || `http://${window.location.hostname}:8000`,
    lang = "en-US",
  } = options;

  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState("");

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const finalTranscriptRef = useRef("");
  const onTranscriptRef = useRef(onTranscript);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  const SpeechRecognitionAPI = getSpeechRecognitionAPI();
  const hasSpeechAPI = !!SpeechRecognitionAPI;

  const isSupported =
    hasSpeechAPI ||
    (typeof navigator !== "undefined" &&
      !!navigator.mediaDevices?.getUserMedia);

  const resetTranscript = useCallback(() => {
    setTranscript("");
    finalTranscriptRef.current = "";
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
      // Stream tracks are cleaned up in onstop handler
    }
    setIsListening(false);
  }, []);

  const startWithSpeechAPI = useCallback(() => {
    if (!SpeechRecognitionAPI) return false;

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = lang;

      finalTranscriptRef.current = "";

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let interimTranscript = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) {
            finalTranscriptRef.current += result[0].transcript + " ";
          } else {
            interimTranscript += result[0].transcript;
          }
        }

        const fullTranscript = (
          finalTranscriptRef.current + interimTranscript
        ).trim();
        setTranscript(fullTranscript);
        onTranscriptRef.current?.(fullTranscript);
      };

      recognition.onerror = (event) => {
        // Don't treat 'no-speech' or 'aborted' as real errors
        if (event.error !== "no-speech" && event.error !== "aborted") {
          console.error("Speech recognition error:", event.error);
        }
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognition.start();
      recognitionRef.current = recognition;
      setIsListening(true);
      return true;
    } catch (error) {
      console.error("Failed to start speech recognition:", error);
      return false;
    }
  }, [SpeechRecognitionAPI, lang]);

  const startWithMediaRecorder = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : "audio/webm",
      });

      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        // Clean up the media stream
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;

        if (audioChunksRef.current.length === 0) {
          setIsProcessing(false);
          return;
        }

        setIsProcessing(true);

        const audioBlob = new Blob(audioChunksRef.current, {
          type: "audio/webm",
        });
        const formData = new FormData();
        formData.append("audio", audioBlob, "recording.webm");

        try {
          const response = await fetch(`${backendUrl}/stt`, {
            method: "POST",
            body: formData,
          });

          if (!response.ok) throw new Error("STT request failed");

          const data = await response.json();
          const text =
            typeof data.transcription === "string"
              ? data.transcription
              : data.transcription?.text || "";

          setTranscript(text);
          onTranscriptRef.current?.(text);
        } catch (error) {
          console.error("Failed to transcribe audio:", error);
        } finally {
          setIsProcessing(false);
        }
      };

      mediaRecorder.start(250); // Collect data every 250ms
      mediaRecorderRef.current = mediaRecorder;
      setIsListening(true);
    } catch (error) {
      console.error("Failed to access microphone:", error);
    }
  }, [backendUrl]);

  const startListening = useCallback(() => {
    // Stop any current session first
    if (isListening) {
      stopListening();
      return;
    }

    resetTranscript();

    // Try Web Speech API first, fall back to MediaRecorder + backend STT
    if (!startWithSpeechAPI()) {
      startWithMediaRecorder();
    }
  }, [
    isListening,
    stopListening,
    resetTranscript,
    startWithSpeechAPI,
    startWithMediaRecorder,
  ]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return {
    isListening,
    isProcessing,
    transcript,
    startListening,
    stopListening,
    resetTranscript,
    isSupported,
  };
}
