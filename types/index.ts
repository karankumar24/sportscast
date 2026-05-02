export interface Commentary {
  id: string;
  text: string;
  timestamp: number;
}

export interface CaptureState {
  isCapturing: boolean;
  stream: MediaStream | null;
  error: string | null;
}

export interface CommentaryState {
  isLoading: boolean;
  current: string;
  history: Commentary[];
  error: string | null;
}
